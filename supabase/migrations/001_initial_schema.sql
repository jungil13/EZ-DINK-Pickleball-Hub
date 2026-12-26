-- ============================================================================
-- EZ DINK PICKLEBALL HUB - Initial Database Schema, RLS, Storage & Seed Data
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. PROFILES (Admins)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL UNIQUE,
  full_name TEXT NOT NULL DEFAULT 'Administrator',
  role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin', 'super_admin')),
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 2. COURTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.courts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  surface_type TEXT NOT NULL DEFAULT 'Indoor Acrylic',
  is_indoor BOOLEAN NOT NULL DEFAULT true,
  is_active BOOLEAN NOT NULL DEFAULT true,
  max_players INTEGER NOT NULL DEFAULT 4 CHECK (max_players > 0),
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 3. OPERATING HOURS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.operating_hours (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_of_week INTEGER NOT NULL UNIQUE CHECK (day_of_week BETWEEN 0 AND 6), -- 0 = Sunday, 6 = Saturday
  day_name TEXT NOT NULL,
  is_open BOOLEAN NOT NULL DEFAULT true,
  open_time TIME NOT NULL DEFAULT '06:00:00',
  close_time TIME NOT NULL DEFAULT '22:00:00',
  slot_interval_minutes INTEGER NOT NULL DEFAULT 60 CHECK (slot_interval_minutes IN (30, 60, 90, 120)),
  default_duration_minutes INTEGER NOT NULL DEFAULT 60 CHECK (default_duration_minutes IN (60, 90, 120)),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 4. PRICING RULES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.pricing_rules (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  rule_type TEXT NOT NULL CHECK (rule_type IN ('weekday', 'weekend', 'special', 'peak')),
  court_id UUID REFERENCES public.courts(id) ON DELETE CASCADE,
  hourly_rate NUMERIC(10, 2) NOT NULL CHECK (hourly_rate >= 0),
  start_time TIME,
  end_time TIME,
  specific_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 5. BLOCKED SLOTS (Maintenance / Private Events / Holidays)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.blocked_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id UUID REFERENCES public.courts(id) ON DELETE CASCADE, -- NULL means all courts blocked
  blocked_date DATE NOT NULL,
  start_time TIME, -- NULL means entire day blocked
  end_time TIME,
  reason TEXT NOT NULL DEFAULT 'Maintenance',
  created_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_blocked_slots_date ON public.blocked_slots(blocked_date);

-- ----------------------------------------------------------------------------
-- 6. RESERVATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code TEXT NOT NULL UNIQUE,
  court_id UUID NOT NULL REFERENCES public.courts(id) ON DELETE RESTRICT,
  reservation_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  customer_name TEXT NOT NULL,
  customer_mobile TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  number_of_players INTEGER NOT NULL DEFAULT 2 CHECK (number_of_players BETWEEN 1 AND 12),
  hourly_rate NUMERIC(10, 2) NOT NULL CHECK (hourly_rate >= 0),
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount >= 0),
  status TEXT NOT NULL DEFAULT 'pending_verification'
    CHECK (status IN ('pending_verification', 'confirmed', 'rejected', 'cancelled')),
  admin_notes TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_reservations_date_court ON public.reservations(reservation_date, court_id);
CREATE INDEX IF NOT EXISTS idx_reservations_ref_email ON public.reservations(reference_code, lower(customer_email));
CREATE INDEX IF NOT EXISTS idx_reservations_status ON public.reservations(status);

-- ----------------------------------------------------------------------------
-- 7. PAYMENTS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reservation_id UUID NOT NULL REFERENCES public.reservations(id) ON DELETE CASCADE,
  amount NUMERIC(10, 2) NOT NULL CHECK (amount >= 0),
  payment_method TEXT NOT NULL DEFAULT 'GCash',
  receipt_storage_path TEXT NOT NULL,
  receipt_hash TEXT,
  ocr_extracted_amount NUMERIC(10, 2),
  ocr_reference_number TEXT,
  ocr_raw_text TEXT,
  is_duplicate_reference BOOLEAN NOT NULL DEFAULT false,
  is_amount_mismatch BOOLEAN NOT NULL DEFAULT false,
  verification_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (verification_status IN ('pending', 'verified', 'rejected')),
  verified_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  verified_at TIMESTAMPTZ,
  rejection_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payments_reservation ON public.payments(reservation_id);
CREATE INDEX IF NOT EXISTS idx_payments_ocr_ref ON public.payments(ocr_reference_number) WHERE ocr_reference_number IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_payments_receipt_hash ON public.payments(receipt_hash) WHERE receipt_hash IS NOT NULL;

-- ----------------------------------------------------------------------------
-- 8. PAYMENT SETTINGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.payment_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_name TEXT NOT NULL DEFAULT 'GCash',
  account_name TEXT NOT NULL DEFAULT 'EZ DINK Pickleball Hub',
  account_number TEXT NOT NULL DEFAULT '',
  qr_image_url TEXT DEFAULT '',
  qr_storage_path TEXT DEFAULT '',
  instructions TEXT NOT NULL DEFAULT E'1. Scan the GCash QR code using your GCash app.\n2. Pay the exact total amount shown in your summary.\n3. Take a clear screenshot of your GCash receipt showing the Reference Number and Amount.\n4. Upload the screenshot below to submit your reservation.',
  is_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 9. FACILITY IMAGES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.facility_images (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  image_url TEXT NOT NULL,
  storage_path TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Courts'
    CHECK (category IN ('Courts', 'Facilities', 'Events', 'Activities', 'Other')),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_featured BOOLEAN NOT NULL DEFAULT false,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_facility_images_published ON public.facility_images(is_published, display_order);

-- ----------------------------------------------------------------------------
-- 10. FACILITY VIDEOS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.facility_videos (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT DEFAULT '',
  video_url TEXT NOT NULL,
  storage_path TEXT DEFAULT '',
  thumbnail_url TEXT DEFAULT '',
  category TEXT NOT NULL DEFAULT 'Courts'
    CHECK (category IN ('Courts', 'Facilities', 'Events', 'Activities', 'Other')),
  display_order INTEGER NOT NULL DEFAULT 0,
  is_published BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_facility_videos_published ON public.facility_videos(is_published, display_order);

-- ----------------------------------------------------------------------------
-- 11. NOTIFICATIONS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  related_reservation_id UUID REFERENCES public.reservations(id) ON DELETE CASCADE,
  is_read BOOLEAN NOT NULL DEFAULT false,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 12. AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  admin_id UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  admin_email TEXT,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ----------------------------------------------------------------------------
-- 13. SITE SETTINGS (Email & General Hub Settings)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_settings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hub_name TEXT NOT NULL DEFAULT 'EZ DINK Pickleball Hub',
  contact_email TEXT NOT NULL DEFAULT 'hello@ezdink.com',
  contact_phone TEXT NOT NULL DEFAULT '',
  address TEXT NOT NULL DEFAULT '',
  admin_notification_email TEXT NOT NULL DEFAULT '',
  email_notifications_enabled BOOLEAN NOT NULL DEFAULT true,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- ============================================================================
-- HELPER FUNCTIONS & CONCURRENCY-SAFE RESERVATION RPCs
-- ============================================================================

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND is_active = true AND role IN ('admin', 'super_admin')
  );
$$;

-- Public availability lookup (returns NO customer PII)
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
    AND r.status IN ('pending_verification', 'confirmed');
$$;

-- Secure booking reference + email lookup (returns only matching booking)
CREATE OR REPLACE FUNCTION public.lookup_reservation_status(
  p_reference_code TEXT,
  p_email TEXT
)
RETURNS TABLE (
  reference_code TEXT,
  court_name TEXT,
  reservation_date DATE,
  start_time TIME,
  end_time TIME,
  duration_minutes INTEGER,
  number_of_players INTEGER,
  total_amount NUMERIC,
  status TEXT,
  admin_notes TEXT,
  created_at TIMESTAMPTZ
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    r.reference_code,
    c.name AS court_name,
    r.reservation_date,
    r.start_time,
    r.end_time,
    r.duration_minutes,
    r.number_of_players,
    r.total_amount,
    r.status,
    r.admin_notes,
    r.created_at
  FROM public.reservations r
  JOIN public.courts c ON c.id = r.court_id
  WHERE upper(trim(r.reference_code)) = upper(trim(p_reference_code))
    AND lower(trim(r.customer_email)) = lower(trim(p_email))
  LIMIT 1;
$$;

-- Atomic reservation + payment creation with advisory lock against double booking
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
  -- Serialize concurrent bookings for the same court and date
  PERFORM pg_advisory_xact_lock(hashtext(p_court_id::text || ':' || p_reservation_date::text));

  -- Check court exists and is active
  SELECT is_active INTO v_court_active
  FROM public.courts
  WHERE id = p_court_id;

  IF v_court_active IS DISTINCT FROM true THEN
    RAISE EXCEPTION 'Selected court is not available.';
  END IF;

  -- Check blocked slots (entire day or overlapping time)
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

  -- Check overlapping active reservations
  SELECT COUNT(*) INTO v_overlap_count
  FROM public.reservations r
  WHERE r.court_id = p_court_id
    AND r.reservation_date = p_reservation_date
    AND r.status IN ('pending_verification', 'confirmed')
    AND r.start_time < p_end_time
    AND r.end_time > p_start_time;

  IF v_overlap_count > 0 THEN
    RAISE EXCEPTION 'This time slot has just been booked. Please choose another slot.';
  END IF;

  -- Check OCR duplicate reference or amount mismatch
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

-- ============================================================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================================================

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.courts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.operating_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pricing_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.blocked_slots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reservations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.facility_videos ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.site_settings ENABLE ROW LEVEL SECURITY;

-- Profiles: only admins can read/manage
CREATE POLICY "Admins can view profiles" ON public.profiles
  FOR SELECT USING (auth.uid() = id OR public.is_admin());
CREATE POLICY "Admins can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id OR public.is_admin());

-- Courts: public can read active courts; admins can manage all
CREATE POLICY "Public can view active courts" ON public.courts
  FOR SELECT USING (is_active = true OR public.is_admin());
CREATE POLICY "Admins can manage courts" ON public.courts
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Operating Hours: public can read; admins can manage
CREATE POLICY "Public can view operating hours" ON public.operating_hours
  FOR SELECT USING (true);
CREATE POLICY "Admins can manage operating hours" ON public.operating_hours
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Pricing Rules: public can read active rules; admins can manage
CREATE POLICY "Public can view active pricing rules" ON public.pricing_rules
  FOR SELECT USING (is_active = true OR public.is_admin());
CREATE POLICY "Admins can manage pricing rules" ON public.pricing_rules
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Blocked Slots: public can read; admins can manage
CREATE POLICY "Public can view blocked slots" ON public.blocked_slots
  FOR SELECT USING (true);
CREATE POLICY "Admins can manage blocked slots" ON public.blocked_slots
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Reservations: NO public SELECT/INSERT/UPDATE/DELETE (must use RPC / server-side validation)
CREATE POLICY "Admins can manage reservations" ON public.reservations
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Payments: NO public access; admins only
CREATE POLICY "Admins can manage payments" ON public.payments
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Payment Settings: public can read enabled settings; admins can manage
CREATE POLICY "Public can view payment settings" ON public.payment_settings
  FOR SELECT USING (true);
CREATE POLICY "Admins can manage payment settings" ON public.payment_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Facility Images: public can read published; admins can manage all
CREATE POLICY "Public can view published facility images" ON public.facility_images
  FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins can manage facility images" ON public.facility_images
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Facility Videos: public can read published; admins can manage all
CREATE POLICY "Public can view published facility videos" ON public.facility_videos
  FOR SELECT USING (is_published = true OR public.is_admin());
CREATE POLICY "Admins can manage facility videos" ON public.facility_videos
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Notifications: admins only
CREATE POLICY "Admins can manage notifications" ON public.notifications
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Audit Logs: admins only
CREATE POLICY "Admins can view and insert audit logs" ON public.audit_logs
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Site Settings: public can read basic hub info; admins can manage
CREATE POLICY "Public can view site settings" ON public.site_settings
  FOR SELECT USING (true);
CREATE POLICY "Admins can manage site settings" ON public.site_settings
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- ============================================================================
-- STORAGE BUCKETS & POLICIES
-- ============================================================================

INSERT INTO storage.buckets (id, name, public)
VALUES
  ('payment-receipts', 'payment-receipts', false),
  ('payment-qr', 'payment-qr', true),
  ('facility-media', 'facility-media', true)
ON CONFLICT (id) DO NOTHING;

-- Payment receipts: private bucket, only admins can read/delete; server service role uploads
CREATE POLICY "Admins can read payment receipts" ON storage.objects
  FOR SELECT USING (bucket_id = 'payment-receipts' AND public.is_admin());
CREATE POLICY "Admins can delete payment receipts" ON storage.objects
  FOR DELETE USING (bucket_id = 'payment-receipts' AND public.is_admin());

-- Payment QR: public read, admin write
CREATE POLICY "Public can view payment QR" ON storage.objects
  FOR SELECT USING (bucket_id = 'payment-qr');
CREATE POLICY "Admins can manage payment QR" ON storage.objects
  FOR ALL USING (bucket_id = 'payment-qr' AND public.is_admin())
  WITH CHECK (bucket_id = 'payment-qr' AND public.is_admin());

-- Facility Media: public read, admin write
CREATE POLICY "Public can view facility media" ON storage.objects
  FOR SELECT USING (bucket_id = 'facility-media');
CREATE POLICY "Admins can manage facility media" ON storage.objects
  FOR ALL USING (bucket_id = 'facility-media' AND public.is_admin())
  WITH CHECK (bucket_id = 'facility-media' AND public.is_admin());

-- ============================================================================
-- REALTIME PUBLICATION
-- ============================================================================
ALTER PUBLICATION supabase_realtime ADD TABLE
  public.reservations,
  public.courts,
  public.operating_hours,
  public.pricing_rules,
  public.blocked_slots,
  public.payment_settings,
  public.facility_images,
  public.facility_videos,
  public.notifications;

-- ============================================================================
-- SEED DEFAULT DATA
-- ============================================================================

INSERT INTO public.courts (name, description, surface_type, is_indoor, is_active, max_players, display_order)
SELECT * FROM (VALUES
  ('Court 1', 'Tournament-grade cushioned acrylic court with pro LED lighting.', 'Covered Acrylic', true, true, 4, 1),
  ('Court 2', 'Tournament-grade cushioned acrylic court ideal for doubles and clinics.', 'Covered Acrylic', true, true, 4, 2)
) AS v(name, description, surface_type, is_indoor, is_active, max_players, display_order)
WHERE NOT EXISTS (SELECT 1 FROM public.courts);

INSERT INTO public.operating_hours (day_of_week, day_name, is_open, open_time, close_time, slot_interval_minutes, default_duration_minutes)
VALUES
  (0, 'Sunday', true, '06:00:00', '24:00:00', 60, 60),
  (1, 'Monday', true, '06:00:00', '22:00:00', 60, 60),
  (2, 'Tuesday', true, '06:00:00', '22:00:00', 60, 60),
  (3, 'Wednesday', true, '06:00:00', '22:00:00', 60, 60),
  (4, 'Thursday', true, '06:00:00', '22:00:00', 60, 60),
  (5, 'Friday', true, '06:00:00', '24:00:00', 60, 60),
  (6, 'Saturday', true, '06:00:00', '24:00:00', 60, 60)
ON CONFLICT (day_of_week) DO NOTHING;

INSERT INTO public.pricing_rules (name, rule_type, hourly_rate, start_time, end_time, is_active)
SELECT * FROM (VALUES
  ('Standard Weekday Rate (6AM-5PM)', 'weekday', 400.00, NULL::TIME, NULL::TIME, true),
  ('Standard Weekend Rate (6AM-5PM)', 'weekend', 400.00, NULL::TIME, NULL::TIME, true),
  ('Peak Evening Rate (5PM Onwards)', 'peak', 500.00, '17:00:00'::TIME, '24:00:00'::TIME, true)
) AS v(name, rule_type, hourly_rate, start_time, end_time, is_active)
WHERE NOT EXISTS (SELECT 1 FROM public.pricing_rules);

INSERT INTO public.payment_settings (provider_name, account_name, account_number, is_enabled)
SELECT 'GCash', 'EZ DINK Pickleball Hub', '0917 000 0000', true
WHERE NOT EXISTS (SELECT 1 FROM public.payment_settings);

INSERT INTO public.site_settings (hub_name, contact_email, contact_phone, address, admin_notification_email, email_notifications_enabled)
SELECT 'EZ DINK Pickleball Hub', 'hello@ezdink.com', '0969 439 6555', 'Gumamela Street, St. Jude Acres, Bulacao, Cebu City, Philippines, 6000', 'admin@ezdink.com', true
WHERE NOT EXISTS (SELECT 1 FROM public.site_settings);

-- ============================================================================
-- SCHEMA & ROLE GRANTS
-- ============================================================================
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL FUNCTIONS IN SCHEMA public TO service_role;
GRANT SELECT ON public.courts, public.operating_hours, public.pricing_rules, public.blocked_slots, public.payment_settings, public.facility_images, public.facility_videos, public.site_settings TO anon, authenticated;
GRANT ALL ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT EXECUTE ON FUNCTION public.get_court_availability(DATE), public.lookup_reservation_status(TEXT, TEXT) TO anon, authenticated;
