import type { ChannelType, NormalizedInboundMessage } from '../channels/types.ts';

export type OwnershipType =
  | 'poli_flagship'
  | 'poli_managed'
  | 'poli_partner_franchise'
  | 'saas_independent';

export interface SalonOutlet {
  id: number;
  org_id: string;
  name: string;
  city: string;
  area: string;
  ownership_type: OwnershipType;
  timezone: string;
  currency_code: string; // e.g., 'NPR', 'USD', 'AED'
  default_locale: 'en' | 'ne';
  business_hours_open: string;
  business_hours_close: string;
  bot_enabled: boolean;
}

export interface ChannelConnection {
  id: number;
  salon_id: number;
  channel: ChannelType;
  provider: string;
  external_account_id: string;
  display_label: string;
  connection_state: 'open' | 'connecting' | 'close';
  bot_enabled: boolean;
  updated_at: string;
}

export interface ServiceCategoryRecord {
  id: number;
  salon_id: number;
  name: string;
  image_url: string;
  sort_order: number;
}

export interface ServiceOffering {
  id: number;
  salon_id: number;
  category_id: number;
  name: string;
  category: 'nails' | 'hair' | 'skin' | 'lash_brow' | 'bridal';
  description: string;
  image_url: string;
  price_amount: number; // Stored in outlet currency units
  duration_min: number;
  active: boolean;
}

export interface StaffMemberRecord {
  id: number;
  salon_id: number;
  name: string;
  role: string;
  shift_start: string;
  shift_end: string;
  active: boolean;
}

export interface OmniCustomer {
  id: number;
  salon_id: number;
  display_name: string;
  verified_phone: string | null;
  verified_email: string | null;
  preferred_locale: 'en' | 'ne';
  notes: string;
  merged_into_customer_id: number | null;
  created_at: string;
  updated_at: string;
}

export interface ChannelIdentity {
  id: number;
  salon_id: number;
  customer_id: number;
  channel: ChannelType;
  external_user_id: string;
  display_name: string;
  is_verified: boolean;
  verified_at: string | null;
  created_at: string;
}

export type ConversationStatus = 'active' | 'handoff_open' | 'resolved';

export interface ConversationRecord {
  id: number;
  salon_id: number;
  channel: ChannelType;
  customer_id: number;
  identity_id: number;
  status: ConversationStatus;
  paused_by_staff: boolean;
  assigned_staff_id: number | null;
  handoff_reason: string | null;
  last_interaction_id: string | null;
  last_message_preview: string;
  last_message_at: string;
  unread_count: number;
  created_at: string;
  updated_at: string;
}

export interface InboxMessageRecord {
  id: number;
  conversation_id: number;
  salon_id: number;
  channel: ChannelType;
  customer_id: number;
  external_message_id: string | null;
  direction: 'inbound' | 'outbound';
  sender_type: 'customer' | 'bot' | 'staff';
  text: string;
  translated_text: string | null;
  translated_locale: string | null;
  tool_summary: string | null;
  provider_status: number | null;
  envelope: NormalizedInboundMessage | null;
  created_at: string;
}

export type BookingStatus = 'confirmed' | 'rescheduled' | 'cancelled';

export interface BookingRecord {
  id: number;
  salon_id: number;
  customer_id: number;
  service_id: number;
  staff_id: number | null;
  source_channel: ChannelType;
  start_time: string; // ISO-8601
  end_time: string; // ISO-8601
  status: BookingStatus;
  notes: string;
  created_at: string;
  updated_at: string;
}

export interface OtpChallengeRecord {
  id: string;
  salon_id: number;
  source_customer_id: number;
  target_customer_id: number;
  contact_hint: string;
  code: string;
  expires_at: string;
  verified_at: string | null;
}

export interface CustomerMergeAuditRecord {
  id: number;
  salon_id: number;
  source_customer_id: number;
  target_customer_id: number;
  verification_method: 'otp' | 'staff_verified';
  verified_by_staff_name: string;
  reason: string;
  identities_moved: number;
  conversations_moved: number;
  bookings_moved: number;
  created_at: string;
}

export interface EnrichedConversation extends ConversationRecord {
  customer: OmniCustomer;
  identity: ChannelIdentity;
  linked_identities: ChannelIdentity[];
  assigned_staff: StaffMemberRecord | null;
}

export interface EnrichedBooking extends BookingRecord {
  customer_name: string;
  service_name: string;
  price_amount: number;
  currency_code: string;
  staff_name: string | null;
}
