-- ============================================================================
-- EZ DINK PICKLEBALL HUB - Soft Delete / Trash Bin for Reservations
-- ============================================================================

ALTER TABLE public.reservations
  ADD COLUMN IF NOT EXISTS deleted_at TIMESTAMPTZ DEFAULT NULL;

CREATE INDEX IF NOT EXISTS idx_reservations_deleted_at
  ON public.reservations(deleted_at)
  WHERE deleted_at IS NOT NULL;
  
-- Ensure public availability excludes trashed reservations
CREATE OR REPLACE FUNCTION public.get_court_availability(p_date DATE)
RETURNS TABLE (
  court_id UUID,
  start_time TIME,
  end_time TIME,
  status TEXT
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT r.court_id, r.start_time, r.end_time, r.status
  FROM public.reservations r
  WHERE r.reservation_date = p_date
    AND r.deleted_at IS NULL
    AND r.status IN ('pending_verification', 'confirmed');
$$;

-- Ensure double-booking check excludes trashed reservations
CREATE OR REPLACE FUNCTION public.create_reservation_with_payment(
  p_reference_code TEXT,
  p_court_id UUID,
  p_reservation_date DATE,
  p_start_time TIME,
  p_end_time TIME,
  p_duration_minutes INTEGER,
  p_customer_name TEXT,
  p_customer_mobile TEXT,
  p_customer_email TEXT,
  p_number_of_players INTEGER,
  p_hourly_rate NUMERIC,
  p_total_amount NUMERIC,
  p_receipt_storage_path TEXT,
  p_ocr_amount NUMERIC DEFAULT NULL,
  p_ocr_reference TEXT DEFAULT NULL,
  p_ocr_raw_text TEXT DEFAULT NULL
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_reservation_id UUID;
  v_payment_id UUID;
  v_court_active BOOLEAN;
  v_overlap_count INTEGER;
  v_blocked_count INTEGER;
  v_is_duplicate BOOLEAN := false;
  v_is_mismatch BOOLEAN := false;
BEGIN
  PERFORM pg_advisory_xact_lock(hashtext(p_court_id::text || ':' || p_reservation_date::text));

  SELECT is_active INTO v_court_active
  FROM public.courts
  WHERE id = p_court_id;

  IF v_court_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Selected court is not available.';
  END IF;

  SELECT COUNT(*) INTO v_blocked_count
  FROM public.blocked_slots b
  WHERE b.blocked_date = p_reservation_date
    AND (b.court_id IS NULL OR b.court_id = p_court_id)
    AND (
      b.start_time IS NULL
      OR (b.start_time < p_end_time AND b.end_time > p_start_time)
    );

  IF v_blocked_count > 0 THEN
    RAISE EXCEPTION 'This date or time slot is blocked for maintenance or a private event.';
  END IF;

  SELECT COUNT(*) INTO v_overlap_count
  FROM public.reservations r
  WHERE r.court_id = p_court_id
    AND r.reservation_date = p_reservation_date
    AND r.deleted_at IS NULL
    AND r.status IN ('pending_verification', 'confirmed')
    AND r.start_time < p_end_time
    AND r.end_time > p_start_time;

  IF v_overlap_count > 0 THEN
    RAISE EXCEPTION 'This time slot has just been booked. Please choose another slot.';
  END IF;

  IF p_ocr_reference IS NOT NULL AND trim(p_ocr_reference) <> '' THEN
    SELECT EXISTS (
      SELECT 1 FROM public.payments
      WHERE ocr_reference_number = trim(p_ocr_reference)
        AND verification_status IN ('pending', 'verified')
    ) INTO v_is_duplicate;
  END IF;

  IF p_ocr_amount IS NOT NULL AND abs(p_ocr_amount - p_total_amount) > 0.01 THEN
    v_is_mismatch := true;
  END IF;

  INSERT INTO public.reservations (
    reference_code,
    court_id,
    reservation_date,
    start_time,
    end_time,
    duration_minutes,
    customer_name,
    customer_mobile,
    customer_email,
    number_of_players,
    hourly_rate,
    total_amount,
    status
  ) VALUES (
    upper(trim(p_reference_code)),
    p_court_id,
    p_reservation_date,
    p_start_time,
    p_end_time,
    p_duration_minutes,
    trim(p_customer_name),
    trim(p_customer_mobile),
    lower(trim(p_customer_email)),
    p_number_of_players,
    p_hourly_rate,
    p_total_amount,
    'pending_verification'
  )
  RETURNING id INTO v_reservation_id;

  INSERT INTO public.payments (
    reservation_id,
    amount,
    payment_method,
    receipt_storage_path,
    ocr_extracted_amount,
    ocr_reference_number,
    ocr_raw_text,
    is_duplicate_reference,
    is_amount_mismatch,
    verification_status
  ) VALUES (
    v_reservation_id,
    p_total_amount,
    'GCash',
    p_receipt_storage_path,
    p_ocr_amount,
    NULLIF(trim(COALESCE(p_ocr_reference, '')), ''),
    p_ocr_raw_text,
    v_is_duplicate,
    v_is_mismatch,
    'pending'
  )
  RETURNING id INTO v_payment_id;

  INSERT INTO public.notifications (
    type,
    title,
    message,
    related_reservation_id
  ) VALUES (
    'new_reservation',
    'New Reservation Pending Verification',
    format('Booking %s for %s on %s (%s - %s) needs payment verification.',
      upper(trim(p_reference_code)),
      trim(p_customer_name),
      p_reservation_date::text,
      p_start_time::text,
      p_end_time::text
    ),
    v_reservation_id
  );

  RETURN jsonb_build_object(
    'reservation_id', v_reservation_id,
    'payment_id', v_payment_id,
    'reference_code', upper(trim(p_reference_code))
  );
END;
$$;
