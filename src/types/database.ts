export type ReservationStatus =
  | "pending_verification"
  | "confirmed"
  | "rejected"
  | "cancelled";

export type PaymentVerificationStatus = "pending" | "verified" | "rejected";

export type FacilityCategory =
  | "Courts"
  | "Facilities"
  | "Events"
  | "Activities"
  | "Other";

export interface Profile {
  id: string;
  email: string;
  full_name: string;
  role: "admin" | "super_admin";
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface Court {
  id: string;
  name: string;
  description: string;
  surface_type: string;
  is_indoor: boolean;
  is_active: boolean;
  max_players: number;
  display_order: number;
  created_at: string;
  updated_at: string;
}

export interface OperatingHour {
  id: string;
  day_of_week: number; // 0=Sun..6=Sat
  day_name: string;
  is_open: boolean;
  open_time: string; // HH:MM:SS
  close_time: string; // HH:MM:SS
  slot_interval_minutes: number;
  default_duration_minutes: number;
  updated_at: string;
}

export interface PricingRule {
  id: string;
  name: string;
  rule_type: "weekday" | "weekend" | "special" | "peak";
  court_id: string | null;
  hourly_rate: number;
  start_time: string | null;
  end_time: string | null;
  specific_date: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface BlockedSlot {
  id: string;
  court_id: string | null;
  blocked_date: string;
  start_time: string | null;
  end_time: string | null;
  reason: string;
  created_by: string | null;
  created_at: string;
}

export interface Reservation {
  id: string;
  reference_code: string;
  court_id: string;
  reservation_date: string;
  start_time: string;
  end_time: string;
  duration_minutes: number;
  customer_name: string;
  customer_mobile: string;
  customer_email: string;
  number_of_players: number;
  hourly_rate: number;
  total_amount: number;
  status: ReservationStatus;
  admin_notes: string;
  deleted_at?: string | null;
  created_at: string;
  updated_at: string;
  courts?: Pick<Court, "id" | "name" | "surface_type" | "is_indoor">;
  payments?: Payment[];
}

export interface Payment {
  id: string;
  reservation_id: string;
  amount: number;
  payment_method: string;
  receipt_storage_path: string;
  ocr_extracted_amount: number | null;
  ocr_reference_number: string | null;
  ocr_raw_text: string | null;
  is_duplicate_reference: boolean;
  is_amount_mismatch: boolean;
  verification_status: PaymentVerificationStatus;
  verified_by: string | null;
  verified_at: string | null;
  rejection_reason: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentSettings {
  id: string;
  provider_name: string;
  account_name: string;
  account_number: string;
  qr_image_url: string;
  qr_storage_path: string;
  instructions: string;
  is_enabled: boolean;
  updated_at: string;
}

export interface FacilityImage {
  id: string;
  title: string;
  description: string;
  image_url: string;
  storage_path: string;
  category: FacilityCategory;
  display_order: number;
  is_featured: boolean;
  is_published: boolean;
  created_at: string;
}

export interface FacilityVideo {
  id: string;
  title: string;
  description: string;
  video_url: string;
  storage_path: string;
  thumbnail_url: string;
  category: FacilityCategory;
  display_order: number;
  is_published: boolean;
  created_at: string;
}

export interface SiteSettings {
  id: string;
  hub_name: string;
  contact_email: string;
  contact_phone: string;
  address: string;
  admin_notification_email: string;
  email_notifications_enabled: boolean;
  updated_at: string;
}

export interface CourtAvailabilitySlot {
  court_id: string;
  start_time: string;
  end_time: string;
  status: ReservationStatus;
}

export interface SlotHold {
  court_id: string;
  reservation_date?: string;
  start_time: string;
  end_time: string;
  session_id: string;
  expires_at: string;
}
