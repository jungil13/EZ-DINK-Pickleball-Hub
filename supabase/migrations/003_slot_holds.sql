-- ============================================================================
-- EZ DINK PICKLEBALL HUB - Temporary 5-Minute Slot Holds (Anti-Conflict)
-- ============================================================================
-- Tracks slots that a customer has currently selected or is reviewing so a
-- second customer clicking the same court & time gets notified immediately.
-- ============================================================================

CREATE TABLE IF NOT EXISTS public.slot_holds (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  court_id UUID NOT NULL REFERENCES public.courts(id) ON DELETE CASCADE,
  reservation_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  session_id TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (court_id, reservation_date, start_time)
);

CREATE INDEX IF NOT EXISTS idx_slot_holds_date ON public.slot_holds(reservation_date);
CREATE INDEX IF NOT EXISTS idx_slot_holds_expires_at ON public.slot_holds(expires_at);
CREATE INDEX IF NOT EXISTS idx_slot_holds_session ON public.slot_holds(session_id);

ALTER TABLE public.slot_holds ENABLE ROW LEVEL SECURITY;

-- Public can view active holds (no customer PII is stored in this table)
CREATE POLICY "Public can view slot holds" ON public.slot_holds
  FOR SELECT USING (true);

-- Admins can manage slot holds
CREATE POLICY "Admins can manage slot holds" ON public.slot_holds
  FOR ALL USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Grants
GRANT SELECT ON public.slot_holds TO anon, authenticated;
GRANT ALL ON public.slot_holds TO service_role;

-- Realtime updates
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1
    FROM pg_publication_tables
    WHERE pubname = 'supabase_realtime'
      AND schemaname = 'public'
      AND tablename = 'slot_holds'
  ) THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.slot_holds;
  END IF;
END
$$;

