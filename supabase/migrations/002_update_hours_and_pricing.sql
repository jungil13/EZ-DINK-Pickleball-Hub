-- ============================================================================
-- EZ DINK PICKLEBALL HUB - Update Operating Hours & Hourly Pricing Rates
-- ============================================================================
-- Operating Hours:
--   Monday - Thursday: 6:00 AM - 10:00 PM (06:00:00 - 22:00:00)
--   Friday - Sunday:   6:00 AM - 12:00 AM (06:00:00 - 24:00:00)
--
-- Hourly Rates (All Days):
--   6:00 AM - 5:00 PM: ₱400.00 / hr
--   5:00 PM onwards:   ₱500.00 / hr
-- ============================================================================

-- 1. Update Operating Hours
UPDATE public.operating_hours
SET
  is_open = true,
  open_time = '06:00:00',
  close_time = '22:00:00',
  updated_at = now()
WHERE day_of_week IN (1, 2, 3, 4); -- Monday to Thursday

UPDATE public.operating_hours
SET
  is_open = true,
  open_time = '06:00:00',
  close_time = '24:00:00',
  updated_at = now()
WHERE day_of_week IN (0, 5, 6); -- Friday, Saturday, Sunday

-- 2. Update Pricing Rules
UPDATE public.pricing_rules
SET
  name = 'Standard Weekday Rate (6AM-5PM)',
  hourly_rate = 400.00,
  is_active = true,
  updated_at = now()
WHERE rule_type = 'weekday' AND court_id IS NULL;

UPDATE public.pricing_rules
SET
  name = 'Standard Weekend Rate (6AM-5PM)',
  hourly_rate = 400.00,
  is_active = true,
  updated_at = now()
WHERE rule_type = 'weekend' AND court_id IS NULL;

INSERT INTO public.pricing_rules (name, rule_type, court_id, hourly_rate, start_time, end_time, is_active)
SELECT 'Peak Evening Rate (5PM Onwards)', 'peak', NULL, 500.00, '17:00:00', '24:00:00', true
WHERE NOT EXISTS (
  SELECT 1 FROM public.pricing_rules
  WHERE rule_type = 'peak'
    AND court_id IS NULL
    AND start_time = '17:00:00'
    AND end_time = '24:00:00'
);

UPDATE public.pricing_rules
SET
  hourly_rate = 500.00,
  is_active = true,
  updated_at = now()
WHERE rule_type = 'peak'
  AND court_id IS NULL
  AND start_time = '17:00:00'
  AND end_time = '24:00:00';

