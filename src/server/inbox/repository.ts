import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { ChannelType, NormalizedInboundMessage } from '../channels/types.ts';
import type {
  BookingRecord,
  ChannelConnection,
  ChannelIdentity,
  ConversationRecord,
  CustomerMergeAuditRecord,
  EnrichedBooking,
  EnrichedConversation,
  InboxMessageRecord,
  OmniCustomer,
  OtpChallengeRecord,
  SalonOutlet,
  ServiceCategoryRecord,
  ServiceOffering,
  StaffMemberRecord,
} from './types.ts';
import {
  resolveCoreCategory,
  resolveImageForTag,
  type ParsedMenuResult,
} from '../services/menuImporter.ts';

interface OmniStore {
  counters: {
    customer: number;
    identity: number;
    conversation: number;
    message: number;
    booking: number;
    audit: number;
    category: number;
    service: number;
  };
  salons: SalonOutlet[];
  connections: ChannelConnection[];
  serviceCategories: ServiceCategoryRecord[];
  services: ServiceOffering[];
  staff: StaffMemberRecord[];
  customers: OmniCustomer[];
  identities: ChannelIdentity[];
  conversations: ConversationRecord[];
  messages: InboxMessageRecord[];
  bookings: BookingRecord[];
  otpChallenges: OtpChallengeRecord[];
  mergeAudits: CustomerMergeAuditRecord[];
}

const DATA_DIR = path.resolve(process.cwd(), '.data');
const DATA_FILE = path.join(DATA_DIR, 'omni-store.json');

function isoOffsetMinutes(minutesFromNow: number): string {
  return new Date(Date.now() + minutesFromNow * 60_000).toISOString();
}

function isoTomorrowAt(hour: number, minute = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + 1);
  d.setUTCHours(hour - 5, minute - 45, 0, 0); // Approximate Kathmandu UTC+5:45 for neat local preview slots
  return d.toISOString();
}

function buildSeedStore(): OmniStore {
  const now = new Date().toISOString();

  const salons: SalonOutlet[] = [
    {
      id: 1,
      org_id: 'poli-nepal',
      name: 'Poli Studio Thamel',
      city: 'Kathmandu',
      area: 'Thamel Flagship',
      ownership_type: 'poli_flagship',
      timezone: 'Asia/Kathmandu',
      currency_code: 'NPR',
      default_locale: 'en',
      business_hours_open: '09:30',
      business_hours_close: '19:30',
      bot_enabled: true,
    },
    {
      id: 2,
      org_id: 'poli-nepal',
      name: 'Poli Luxe Lazimpat',
      city: 'Kathmandu',
      area: 'Lazimpat Road',
      ownership_type: 'poli_managed',
      timezone: 'Asia/Kathmandu',
      currency_code: 'NPR',
      default_locale: 'en',
      business_hours_open: '10:00',
      business_hours_close: '20:00',
      bot_enabled: true,
    },
    {
      id: 3,
      org_id: 'independent-partner',
      name: 'Velvet Nails Patan',
      city: 'Lalitpur',
      area: 'Jhamsikhel',
      ownership_type: 'saas_independent',
      timezone: 'Asia/Kathmandu',
      currency_code: 'USD',
      default_locale: 'en',
      business_hours_open: '09:00',
      business_hours_close: '19:00',
      bot_enabled: true,
    },
  ];

  const connections: ChannelConnection[] = [
    {
      id: 1,
      salon_id: 1,
      channel: 'whatsapp',
      provider: 'meta_cloud',
      external_account_id: 'poli_thamel_wa',
      display_label: '+977 980-112-4401',
      connection_state: 'open',
      bot_enabled: true,
      updated_at: now,
    },
    {
      id: 2,
      salon_id: 2,
      channel: 'whatsapp',
      provider: 'meta_cloud',
      external_account_id: 'poli_lazimpat_wa',
      display_label: '+977 980-112-4402',
      connection_state: 'open',
      bot_enabled: true,
      updated_at: now,
    },
    {
      id: 3,
      salon_id: 3,
      channel: 'whatsapp',
      provider: 'evolution',
      external_account_id: 'velvet_patan_wa',
      display_label: '+977 985-100-7790',
      connection_state: 'open',
      bot_enabled: true,
      updated_at: now,
    },
  ];

  const serviceCategories: ServiceCategoryRecord[] = [
    { id: 1, salon_id: 1, name: 'Nail Extensions', image_url: '/src/assets/images/nail_extensions_thumb_1798135364827.jpg', sort_order: 1 },
    { id: 2, salon_id: 1, name: 'Manicure & Pedicure', image_url: '/src/assets/images/manicure_pedicure_thumb_1798135364655.jpg', sort_order: 2 },
    { id: 3, salon_id: 1, name: 'Nail Art', image_url: '/src/assets/images/nail_art_thumb_1798135366187.jpg', sort_order: 3 },
    { id: 4, salon_id: 1, name: '3D Nail Art · Flowers', image_url: '/src/assets/images/flower_3d_nails_thumb_1798135366481.jpg', sort_order: 4 },
    { id: 5, salon_id: 1, name: 'Maintenance & Removal', image_url: '/src/assets/images/nail_removal_thumb_1798135366057.jpg', sort_order: 5 },
    { id: 6, salon_id: 1, name: 'Manicures', image_url: '/assets/poli/service_gel_nails.jpg', sort_order: 6 },
    { id: 7, salon_id: 1, name: 'Lashes', image_url: '/assets/poli/service_lash_brow.jpg', sort_order: 7 },
    { id: 8, salon_id: 2, name: 'Manicures', image_url: '/assets/poli/service_gel_nails.jpg', sort_order: 1 },
    { id: 9, salon_id: 2, name: 'Hair Rituals', image_url: '/assets/poli/service_hair_gloss.jpg', sort_order: 2 },
    { id: 10, salon_id: 3, name: 'Nail Extensions', image_url: '/src/assets/images/nail_extensions_thumb_1798135364827.jpg', sort_order: 1 },
    { id: 11, salon_id: 3, name: 'Lashes & Brows', image_url: '/assets/poli/service_lash_brow.jpg', sort_order: 2 },
  ];

  const services: ServiceOffering[] = [
    {
      id: 101, salon_id: 1, category_id: 1, name: 'Soft Gel Extensions (Full Set)', category: 'nails',
      description: 'Lightweight full-cover gel tips shaped and finished with glossy gel color.',
      image_url: '/src/assets/images/nail_extensions_thumb_1798135364827.jpg', price_amount: 2800, duration_min: 90, active: true,
    },
    {
      id: 102, salon_id: 1, category_id: 1, name: 'Hard Gel Sculpted Extensions', category: 'nails',
      description: 'Custom form-sculpted extensions built for strength and crisp almond or coffin silhouettes.',
      image_url: '/src/assets/images/nail_extensions_thumb_1798135364827.jpg', price_amount: 3400, duration_min: 105, active: true,
    },
    {
      id: 103, salon_id: 1, category_id: 2, name: 'Signature Spa Mani + Pedi', category: 'nails',
      description: 'Gentle cuticle care, warm towel exfoliation, massage, and gel polish finish.',
      image_url: '/src/assets/images/manicure_pedicure_thumb_1798135364655.jpg', price_amount: 2900, duration_min: 90, active: true,
    },
    {
      id: 104, salon_id: 1, category_id: 3, name: 'Minimalist Line & Chrome Art', category: 'nails',
      description: 'Custom chrome glaze, French micro-tips, or fine hand-painted linework.',
      image_url: '/src/assets/images/nail_art_thumb_1798135366187.jpg', price_amount: 1200, duration_min: 45, active: true,
    },
    {
      id: 105, salon_id: 1, category_id: 4, name: '3D Floral Charm Set', category: 'nails',
      description: 'Hand-sculpted sheer floral petals and pearl micro-accents over builder base.',
      image_url: '/src/assets/images/flower_3d_nails_thumb_1798135366481.jpg', price_amount: 2200, duration_min: 60, active: true,
    },
    {
      id: 106, salon_id: 1, category_id: 5, name: 'Gentle Gel Removal & Care', category: 'nails',
      description: 'Steam-free soak-off, nail plate buffing, and nourishing cuticle oil treatment.',
      image_url: '/src/assets/images/nail_removal_thumb_1798135366057.jpg', price_amount: 600, duration_min: 30, active: true,
    },
    {
      id: 107, salon_id: 1, category_id: 6, name: 'BIAB Gel Manicure', category: 'nails',
      description: 'Builder-in-a-bottle overlay designed to strengthen natural nails with a milky finish.',
      image_url: '/assets/poli/service_gel_nails.jpg', price_amount: 1800, duration_min: 60, active: true,
    },
    {
      id: 108, salon_id: 1, category_id: 7, name: 'Signature Lash Lift & Tint', category: 'lash_brow',
      description: 'Keratin lash curl and deep black tint for lifted, effortless natural lashes.',
      image_url: '/assets/poli/service_lash_brow.jpg', price_amount: 2600, duration_min: 60, active: true,
    },
    {
      id: 201, salon_id: 2, category_id: 8, name: 'Russian Manicure', category: 'nails',
      description: 'Precision e-file cuticle work finished with structured gel overlay.',
      image_url: '/assets/poli/service_gel_nails.jpg', price_amount: 2400, duration_min: 75, active: true,
    },
    {
      id: 202, salon_id: 2, category_id: 9, name: 'Keratin Smooth Ritual', category: 'hair',
      description: 'Frizz-taming amino keratin seal with mirror gloss blowout.',
      image_url: '/assets/poli/service_hair_gloss.jpg', price_amount: 7200, duration_min: 120, active: true,
    },
    {
      id: 301, salon_id: 3, category_id: 10, name: 'Gel Extensions Set', category: 'nails',
      description: 'Classic soft-gel full set with choice of sheer neutral or solid color.',
      image_url: '/src/assets/images/nail_extensions_thumb_1798135364827.jpg', price_amount: 38, duration_min: 90, active: true,
    },
    {
      id: 302, salon_id: 3, category_id: 11, name: 'Express Brow Lamination', category: 'lash_brow',
      description: 'Smooth brow shaping, lamination setting serum, and tint.',
      image_url: '/assets/poli/service_lash_brow.jpg', price_amount: 28, duration_min: 45, active: true,
    },
  ];

  const staff: StaffMemberRecord[] = [
    { id: 1, salon_id: 1, name: 'Aasha Shrestha', role: 'Lead Nail Artist', shift_start: '09:30', shift_end: '18:30', active: true },
    { id: 2, salon_id: 1, name: 'Nisha Gurung', role: 'Esthetician', shift_start: '10:00', shift_end: '19:30', active: true },
    { id: 3, salon_id: 1, name: 'Sujata Tamang', role: 'Front Desk Manager', shift_start: '09:30', shift_end: '19:30', active: true },
    { id: 4, salon_id: 2, name: 'Riya Maharjan', role: 'Senior Stylist', shift_start: '10:00', shift_end: '20:00', active: true },
    { id: 5, salon_id: 3, name: 'Kriti Joshi', role: 'Founder & Artist', shift_start: '09:00', shift_end: '19:00', active: true },
  ];

  const customers: OmniCustomer[] = [
    {
      id: 1,
      salon_id: 1,
      display_name: 'Priya Adhikari',
      verified_phone: '+9779841002211',
      verified_email: 'priya.a@example.com',
      preferred_locale: 'en',
      notes: 'Prefers neutral builder gel tones. Sensitive cuticles.',
      merged_into_customer_id: null,
      created_at: isoOffsetMinutes(-4800),
      updated_at: isoOffsetMinutes(-18),
    },
    {
      id: 2,
      salon_id: 1,
      display_name: 'Saru Rai',
      verified_phone: null,
      verified_email: null,
      preferred_locale: 'ne',
      notes: 'Reached out in Nepali regarding bridal trial availability.',
      merged_into_customer_id: null,
      created_at: isoOffsetMinutes(-900),
      updated_at: isoOffsetMinutes(-42),
    },
    {
      id: 3,
      salon_id: 1,
      display_name: 'Priya Adhikari',
      verified_phone: null,
      verified_email: null,
      preferred_locale: 'en',
      notes: 'Same display name from a different WhatsApp number — kept strictly separate until verified.',
      merged_into_customer_id: null,
      created_at: isoOffsetMinutes(-160),
      updated_at: isoOffsetMinutes(-120),
    },
    {
      id: 4,
      salon_id: 2,
      display_name: 'Maya KC',
      verified_phone: '+9779803331122',
      verified_email: null,
      preferred_locale: 'en',
      notes: 'Regular keratin guest at Lazimpat.',
      merged_into_customer_id: null,
      created_at: isoOffsetMinutes(-2880),
      updated_at: isoOffsetMinutes(-65),
    },
  ];

  const identities: ChannelIdentity[] = [
    {
      id: 1,
      salon_id: 1,
      customer_id: 1,
      channel: 'whatsapp',
      external_user_id: '9779841002211',
      display_name: 'Priya Adhikari',
      is_verified: true,
      verified_at: isoOffsetMinutes(-4700),
      created_at: isoOffsetMinutes(-4800),
    },
    {
      id: 2,
      salon_id: 1,
      customer_id: 2,
      channel: 'whatsapp',
      external_user_id: '9779812345678',
      display_name: 'Saru Rai',
      is_verified: false,
      verified_at: null,
      created_at: isoOffsetMinutes(-900),
    },
    {
      id: 3,
      salon_id: 1,
      customer_id: 3,
      channel: 'whatsapp',
      external_user_id: '9779860099881',
      display_name: 'Priya Adhikari',
      is_verified: false,
      verified_at: null,
      created_at: isoOffsetMinutes(-160),
    },
    {
      id: 4,
      salon_id: 2,
      customer_id: 4,
      channel: 'whatsapp',
      external_user_id: '9779803331122',
      display_name: 'Maya KC',
      is_verified: true,
      verified_at: isoOffsetMinutes(-2800),
      created_at: isoOffsetMinutes(-2880),
    },
  ];

  const conversations: ConversationRecord[] = [
    {
      id: 1,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 1,
      identity_id: 1,
      status: 'active',
      paused_by_staff: false,
      assigned_staff_id: null,
      handoff_reason: null,
      last_interaction_id: null,
      last_message_preview: 'Booked BIAB Gel Manicure for tomorrow at 11:00 with Aasha.',
      last_message_at: isoOffsetMinutes(-18),
      unread_count: 0,
      created_at: isoOffsetMinutes(-180),
      updated_at: isoOffsetMinutes(-18),
    },
    {
      id: 2,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 2,
      identity_id: 2,
      status: 'handoff_open',
      paused_by_staff: true,
      assigned_staff_id: 3,
      handoff_reason: 'Custom bridal group quote requested for 5 guests.',
      last_interaction_id: null,
      last_message_preview: 'मलाई अर्को शुक्रबार ५ जनाको लागि ब्राइडल मेकअपको रेट थाहा पाउनु थियो।',
      last_message_at: isoOffsetMinutes(-42),
      unread_count: 1,
      created_at: isoOffsetMinutes(-90),
      updated_at: isoOffsetMinutes(-42),
    },
    {
      id: 3,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 3,
      identity_id: 3,
      status: 'active',
      paused_by_staff: false,
      assigned_staff_id: null,
      handoff_reason: null,
      last_interaction_id: null,
      last_message_preview: 'Hi, do you have lash lift slots this afternoon?',
      last_message_at: isoOffsetMinutes(-120),
      unread_count: 1,
      created_at: isoOffsetMinutes(-160),
      updated_at: isoOffsetMinutes(-120),
    },
    {
      id: 4,
      salon_id: 2,
      channel: 'whatsapp',
      customer_id: 4,
      identity_id: 4,
      status: 'active',
      paused_by_staff: false,
      assigned_staff_id: null,
      handoff_reason: null,
      last_interaction_id: null,
      last_message_preview: 'How much is the Keratin Smooth Ritual at Lazimpat?',
      last_message_at: isoOffsetMinutes(-65),
      unread_count: 0,
      created_at: isoOffsetMinutes(-140),
      updated_at: isoOffsetMinutes(-65),
    },
  ];

  const messages: InboxMessageRecord[] = [
    {
      id: 1,
      conversation_id: 1,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 1,
      external_message_id: 'wamid.seed.1001',
      direction: 'inbound',
      sender_type: 'customer',
      text: 'Hi! Can I book a BIAB Gel Manicure tomorrow around 11 AM?',
      translated_text: null,
      translated_locale: null,
      tool_summary: null,
      provider_status: null,
      envelope: {
        salon_id: 1,
        channel: 'whatsapp',
        customer_id: 1,
        text: 'Hi! Can I book a BIAB Gel Manicure tomorrow around 11 AM?',
        message_id: 'wamid.seed.1001',
        timestamp: isoOffsetMinutes(-22),
      },
      created_at: isoOffsetMinutes(-22),
    },
    {
      id: 2,
      conversation_id: 1,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 1,
      external_message_id: 'wamid.seed.1002',
      direction: 'outbound',
      sender_type: 'bot',
      text: 'Confirmed! Your BIAB Gel Manicure (NPR 1,800 · 60 min) is booked for tomorrow at 11:00 with Aasha Shrestha. Reply anytime if you need to reschedule.',
      translated_text: null,
      translated_locale: null,
      tool_summary: 'list_services, check_slots, create_booking',
      provider_status: 200,
      envelope: null,
      created_at: isoOffsetMinutes(-18),
    },
    {
      id: 3,
      conversation_id: 2,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 2,
      external_message_id: 'wamid.seed.2001',
      direction: 'inbound',
      sender_type: 'customer',
      text: 'मलाई अर्को शुक्रबार ५ जनाको लागि ब्राइडल मेकअपको रेट थाहा पाउनु थियो।',
      translated_text: 'I wanted to know the bridal makeup rate for 5 people next Friday.',
      translated_locale: 'en',
      tool_summary: null,
      provider_status: null,
      envelope: {
        salon_id: 1,
        channel: 'whatsapp',
        customer_id: 2,
        text: 'मलाई अर्को शुक्रबार ५ जनाको लागि ब्राइडल मेकअपको रेट थाहा पाउनु थियो।',
        message_id: 'wamid.seed.2001',
        timestamp: isoOffsetMinutes(-45),
      },
      created_at: isoOffsetMinutes(-45),
    },
    {
      id: 4,
      conversation_id: 2,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 2,
      external_message_id: 'wamid.seed.2002',
      direction: 'outbound',
      sender_type: 'bot',
      text: 'नमस्ते! ५ जनाको ब्राइडल ग्रुप बुकिङको लागि मैले हाम्रो टिमलाई जानकारी गराएकी छु। एकछिनमा स्टाफले तपाईंलाई कस्टम रेट पठाउनुहुनेछ।',
      translated_text: 'Hello! I have notified our team about your bridal group booking for 5 guests. A staff member will share a custom quote shortly.',
      translated_locale: 'en',
      tool_summary: 'request_human_handoff',
      provider_status: 200,
      envelope: null,
      created_at: isoOffsetMinutes(-42),
    },
    {
      id: 5,
      conversation_id: 3,
      salon_id: 1,
      channel: 'whatsapp',
      customer_id: 3,
      external_message_id: 'wamid.seed.3001',
      direction: 'inbound',
      sender_type: 'customer',
      text: 'Hi, do you have lash lift slots this afternoon?',
      translated_text: null,
      translated_locale: null,
      tool_summary: null,
      provider_status: null,
      envelope: {
        salon_id: 1,
        channel: 'whatsapp',
        customer_id: 3,
        text: 'Hi, do you have lash lift slots this afternoon?',
        message_id: 'wamid.seed.3001',
        timestamp: isoOffsetMinutes(-120),
      },
      created_at: isoOffsetMinutes(-120),
    },
    {
      id: 6,
      conversation_id: 4,
      salon_id: 2,
      channel: 'whatsapp',
      customer_id: 4,
      external_message_id: 'wamid.seed.4001',
      direction: 'inbound',
      sender_type: 'customer',
      text: 'How much is the Keratin Smooth Ritual at Lazimpat?',
      translated_text: null,
      translated_locale: null,
      tool_summary: null,
      provider_status: null,
      envelope: {
        salon_id: 2,
        channel: 'whatsapp',
        customer_id: 4,
        text: 'How much is the Keratin Smooth Ritual at Lazimpat?',
        message_id: 'wamid.seed.4001',
        timestamp: isoOffsetMinutes(-65),
      },
      created_at: isoOffsetMinutes(-65),
    },
  ];

  const bookings: BookingRecord[] = [
    {
      id: 1,
      salon_id: 1,
      customer_id: 1,
      service_id: 101,
      staff_id: 1,
      source_channel: 'whatsapp',
      start_time: isoTomorrowAt(11, 0),
      end_time: isoTomorrowAt(12, 0),
      status: 'confirmed',
      notes: 'Booked via omnichannel AI agent',
      created_at: isoOffsetMinutes(-18),
      updated_at: isoOffsetMinutes(-18),
    },
    {
      id: 2,
      salon_id: 1,
      customer_id: 1,
      service_id: 103,
      staff_id: 2,
      source_channel: 'whatsapp',
      start_time: isoTomorrowAt(15, 0),
      end_time: isoTomorrowAt(16, 15),
      status: 'confirmed',
      notes: 'Follow-up hydration treatment',
      created_at: isoOffsetMinutes(-600),
      updated_at: isoOffsetMinutes(-600),
    },
  ];

  return {
    counters: {
      customer: 4,
      identity: 4,
      conversation: 4,
      message: 6,
      booking: 2,
      audit: 0,
      category: 11,
      service: 302,
    },
    salons,
    connections,
    serviceCategories,
    services,
    staff,
    customers,
    identities,
    conversations,
    messages,
    bookings,
    otpChallenges: [],
    mergeAudits: [],
  };
}

let cachedStore: OmniStore | null = null;

function ensureStore(): OmniStore {
  if (cachedStore) return cachedStore;
  try {
    if (fs.existsSync(DATA_FILE)) {
      const raw = fs.readFileSync(DATA_FILE, 'utf8');
      const parsed = JSON.parse(raw) as Partial<OmniStore>;
      // Migrate older preview stores that lacked serviceCategories or image URLs
      if (!Array.isArray(parsed.serviceCategories) || parsed.serviceCategories.length === 0) {
        cachedStore = buildSeedStore();
        persistStore();
        return cachedStore;
      }
      cachedStore = parsed as OmniStore;
      return cachedStore;
    }
  } catch (err) {
    console.warn('Could not read existing omni-store.json, reseeding:', err);
  }
  cachedStore = buildSeedStore();
  persistStore();
  return cachedStore;
}

function persistStore(): void {
  if (!cachedStore) return;
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(DATA_FILE, JSON.stringify(cachedStore, null, 2), 'utf8');
  } catch (err) {
    console.warn('Failed to persist omni-store.json:', err);
  }
}

export function resetStoreToSeed(): void {
  cachedStore = buildSeedStore();
  persistStore();
}

export function listSalons(): SalonOutlet[] {
  return ensureStore().salons;
}

export function getSalonById(salonId: number): SalonOutlet | undefined {
  return ensureStore().salons.find((s) => s.id === salonId);
}

export function createSalonBranch(params: {
  name: string;
  city: string;
  area: string;
  org_id?: string;
  ownership_type?: SalonOutlet['ownership_type'];
  timezone?: string;
  currency_code?: string;
  default_locale?: 'en' | 'ne';
  business_hours_open?: string;
  business_hours_close?: string;
}): SalonOutlet {
  const store = ensureStore();
  const nextId = store.salons.reduce((max, s) => Math.max(max, s.id), 0) + 1;
  const branch: SalonOutlet = {
    id: nextId,
    org_id: params.org_id?.trim() || 'poli-nepal',
    name: params.name.trim(),
    city: params.city.trim() || 'Kathmandu',
    area: params.area.trim() || 'Main Street',
    ownership_type: params.ownership_type || 'poli_managed',
    timezone: params.timezone?.trim() || 'Asia/Kathmandu',
    currency_code: (params.currency_code || 'NPR').toUpperCase(),
    default_locale: params.default_locale || 'en',
    business_hours_open: params.business_hours_open || '09:30',
    business_hours_close: params.business_hours_close || '19:30',
    bot_enabled: true,
  };
  store.salons.push(branch);

  // Provision a default WhatsApp channel connection slot for the new branch
  const nextConnId = store.connections.reduce((max, c) => Math.max(max, c.id), 0) + 1;
  store.connections.push({
    id: nextConnId,
    salon_id: branch.id,
    channel: 'whatsapp',
    provider: 'meta_cloud',
    external_account_id: `branch_${branch.id}_wa`,
    display_label: 'Not paired yet',
    connection_state: 'close',
    bot_enabled: true,
    updated_at: new Date().toISOString(),
  });

  // Seed a starter service category so Services/POS work immediately on new branches
  const starterCatId = ++store.counters.category;
  store.serviceCategories.push({
    id: starterCatId,
    salon_id: branch.id,
    name: 'Manicures',
    image_url: '/assets/poli/service_gel_nails.jpg',
    sort_order: 1,
  });
  store.services.push({
    id: ++store.counters.service,
    salon_id: branch.id,
    category_id: starterCatId,
    name: 'Signature Gel Manicure',
    category: 'nails',
    description: 'Cuticle prep, shaping, and glossy gel polish finish.',
    image_url: '/assets/poli/service_gel_nails.jpg',
    price_amount: branch.currency_code === 'USD' ? 35 : 1800,
    duration_min: 60,
    active: true,
  });

  persistStore();
  return branch;
}

export function updateSalonBranch(
  salonId: number,
  patch: Partial<Omit<SalonOutlet, 'id'>>,
): SalonOutlet | undefined {
  const store = ensureStore();
  const branch = store.salons.find((s) => s.id === salonId);
  if (!branch) return undefined;
  Object.assign(branch, {
    ...(patch.name !== undefined ? { name: patch.name.trim() } : {}),
    ...(patch.city !== undefined ? { city: patch.city.trim() } : {}),
    ...(patch.area !== undefined ? { area: patch.area.trim() } : {}),
    ...(patch.ownership_type !== undefined ? { ownership_type: patch.ownership_type } : {}),
    ...(patch.timezone !== undefined ? { timezone: patch.timezone } : {}),
    ...(patch.currency_code !== undefined ? { currency_code: patch.currency_code.toUpperCase() } : {}),
    ...(patch.default_locale !== undefined ? { default_locale: patch.default_locale } : {}),
    ...(patch.business_hours_open !== undefined ? { business_hours_open: patch.business_hours_open } : {}),
    ...(patch.business_hours_close !== undefined ? { business_hours_close: patch.business_hours_close } : {}),
    ...(patch.bot_enabled !== undefined ? { bot_enabled: patch.bot_enabled } : {}),
  });
  persistStore();
  return branch;
}

export function listBranchSummaries() {
  const store = ensureStore();
  return store.salons.map((salon) => {
    const servicesCount = store.services.filter((s) => s.salon_id === salon.id && s.active).length;
    const categoriesCount = store.serviceCategories.filter((c) => c.salon_id === salon.id).length;
    const bookingsCount = store.bookings.filter((b) => b.salon_id === salon.id && b.status !== 'cancelled').length;
    const staffCount = store.staff.filter((s) => s.salon_id === salon.id && s.active).length;
    const openChats = store.conversations.filter((c) => c.salon_id === salon.id && c.status === 'handoff_open').length;
    const waConn = store.connections.find((c) => c.salon_id === salon.id && c.channel === 'whatsapp');
    return {
      ...salon,
      services_count: servicesCount,
      categories_count: categoriesCount,
      bookings_count: bookingsCount,
      staff_count: staffCount,
      handoff_open_count: openChats,
      whatsapp_state: waConn?.connection_state || 'close',
      whatsapp_label: waConn?.display_label || 'Not paired',
    };
  });
}

export function getSalonByChannelAccount(
  channel: ChannelType,
  lookupKey: string,
): { salon: SalonOutlet; connection: ChannelConnection } | undefined {
  const store = ensureStore();
  const connection = store.connections.find(
    (c) => c.channel === channel && c.external_account_id === lookupKey,
  );
  if (!connection) return undefined;
  const salon = store.salons.find((s) => s.id === connection.salon_id);
  if (!salon) return undefined;
  return { salon, connection };
}

export function getConnectionForSalon(
  salonId: number,
  channel: ChannelType,
): ChannelConnection | undefined {
  return ensureStore().connections.find((c) => c.salon_id === salonId && c.channel === channel);
}

export function listConnections(salonId?: number): ChannelConnection[] {
  const all = ensureStore().connections;
  return salonId ? all.filter((c) => c.salon_id === salonId) : all;
}

export function updateConnectionState(
  salonId: number,
  channel: ChannelType,
  state: 'open' | 'connecting' | 'close',
): ChannelConnection | undefined {
  const store = ensureStore();
  const conn = store.connections.find((c) => c.salon_id === salonId && c.channel === channel);
  if (!conn) return undefined;
  conn.connection_state = state;
  conn.updated_at = new Date().toISOString();
  persistStore();
  return conn;
}

export function updateSalonBotEnabled(salonId: number, botEnabled: boolean): SalonOutlet | undefined {
  const store = ensureStore();
  const salon = store.salons.find((s) => s.id === salonId);
  if (!salon) return undefined;
  salon.bot_enabled = botEnabled;
  const conn = store.connections.find((c) => c.salon_id === salonId && c.channel === 'whatsapp');
  if (conn) {
    conn.bot_enabled = botEnabled;
    conn.updated_at = new Date().toISOString();
  }
  persistStore();
  return salon;
}

export function listServicesForSalon(salonId: number, category?: string): ServiceOffering[] {
  return ensureStore().services.filter(
    (s) =>
      s.salon_id === salonId &&
      s.active &&
      (!category || s.category.toLowerCase() === category.toLowerCase()),
  );
}

export function listServiceCategoriesForSalon(salonId: number): ServiceCategoryRecord[] {
  return ensureStore()
    .serviceCategories.filter((c) => c.salon_id === salonId)
    .sort((a, b) => a.sort_order - b.sort_order);
}

export function createServiceCategory(params: {
  salonId: number;
  name: string;
  imageUrl?: string;
}): ServiceCategoryRecord {
  const store = ensureStore();
  const existingForSalon = store.serviceCategories.filter((c) => c.salon_id === params.salonId);
  const record: ServiceCategoryRecord = {
    id: ++store.counters.category,
    salon_id: params.salonId,
    name: params.name.trim(),
    image_url: params.imageUrl?.trim() || resolveImageForTag(undefined, params.name),
    sort_order: existingForSalon.length + 1,
  };
  store.serviceCategories.push(record);
  persistStore();
  return record;
}

export function deleteServiceCategory(categoryId: number): boolean {
  const store = ensureStore();
  const idx = store.serviceCategories.findIndex((c) => c.id === categoryId);
  if (idx === -1) return false;
  store.serviceCategories.splice(idx, 1);
  store.services = store.services.filter((s) => s.category_id !== categoryId);
  persistStore();
  return true;
}

export function createServiceOffering(params: {
  salonId: number;
  categoryId: number;
  name: string;
  description?: string;
  priceAmount: number;
  durationMin: number;
  imageUrl?: string;
}): ServiceOffering {
  const store = ensureStore();
  const cat = store.serviceCategories.find((c) => c.id === params.categoryId);
  const record: ServiceOffering = {
    id: ++store.counters.service,
    salon_id: params.salonId,
    category_id: params.categoryId,
    name: params.name.trim(),
    category: resolveCoreCategory(cat?.name, params.name),
    description: params.description?.trim() || '',
    image_url: params.imageUrl?.trim() || cat?.image_url || resolveImageForTag(undefined, params.name),
    price_amount: Number(params.priceAmount) || 0,
    duration_min: Number(params.durationMin) || 60,
    active: true,
  };
  store.services.push(record);
  persistStore();
  return record;
}

export function deleteServiceOffering(serviceId: number): boolean {
  const store = ensureStore();
  const idx = store.services.findIndex((s) => s.id === serviceId);
  if (idx === -1) return false;
  store.services.splice(idx, 1);
  persistStore();
  return true;
}

/**
 * Non-destructive AI menu import ("Existing services won't be changed").
 * Reuses matching categories (case-insensitive) and skips exact duplicate service names.
 */
export function importParsedMenuNonDestructive(
  salonId: number,
  parsed: ParsedMenuResult,
): {
  addedCategories: ServiceCategoryRecord[];
  addedServices: ServiceOffering[];
  skippedDuplicates: number;
} {
  const store = ensureStore();
  const addedCategories: ServiceCategoryRecord[] = [];
  const addedServices: ServiceOffering[] = [];
  let skippedDuplicates = 0;

  const findOrCreateCategory = (name: string, imageTag?: string): ServiceCategoryRecord => {
    const clean = name.trim() || 'Signature Services';
    const existing = store.serviceCategories.find(
      (c) => c.salon_id === salonId && c.name.toLowerCase() === clean.toLowerCase(),
    );
    if (existing) return existing;
    const cat = createServiceCategory({
      salonId,
      name: clean,
      imageUrl: resolveImageForTag(imageTag, clean),
    });
    addedCategories.push(cat);
    return cat;
  };

  for (const cat of parsed.categories) {
    if (cat.name?.trim()) {
      findOrCreateCategory(cat.name, cat.image_tag);
    }
  }

  for (const svc of parsed.services) {
    const cleanName = (svc.name || '').trim();
    if (!cleanName) continue;

    const alreadyExists = store.services.some(
      (s) => s.salon_id === salonId && s.name.toLowerCase() === cleanName.toLowerCase(),
    );
    if (alreadyExists) {
      skippedDuplicates++;
      continue;
    }

    const cat = findOrCreateCategory(svc.category_name || 'Signature Services', svc.image_tag);
    const created = createServiceOffering({
      salonId,
      categoryId: cat.id,
      name: cleanName,
      description: svc.description || '',
      priceAmount: Math.max(0, Math.round(Number(svc.price_amount) || 0)),
      durationMin: Math.max(15, Math.round(Number(svc.duration_min) || 60)),
      imageUrl: resolveImageForTag(svc.image_tag, `${cat.name} ${cleanName}`),
    });
    addedServices.push(created);
  }

  return { addedCategories, addedServices, skippedDuplicates };
}

export function listStaffForSalon(salonId: number): StaffMemberRecord[] {
  return ensureStore().staff.filter((s) => s.salon_id === salonId && s.active);
}

export function resolveCanonicalCustomerId(salonId: number, customerId: number): number {
  const store = ensureStore();
  let current = store.customers.find((c) => c.id === customerId && c.salon_id === salonId);
  const visited = new Set<number>();
  while (current?.merged_into_customer_id && !visited.has(current.id)) {
    visited.add(current.id);
    current = store.customers.find(
      (c) => c.id === current!.merged_into_customer_id && c.salon_id === salonId,
    );
  }
  return current?.id ?? customerId;
}

/**
 * STRICT IDENTITY RULE:
 * Never auto-merge customers across channels (or across unverified external_user_ids),
 * even if their display_name is identical. Always resolve by exact (salon_id, channel, external_user_id).
 */
export function resolveOrCreateIdentityAndCustomer(params: {
  salonId: number;
  channel: ChannelType;
  externalUserId: string;
  displayName: string;
}): { customer: OmniCustomer; identity: ChannelIdentity; isNew: boolean } {
  const store = ensureStore();
  const existing = store.identities.find(
    (i) =>
      i.salon_id === params.salonId &&
      i.channel === params.channel &&
      i.external_user_id === params.externalUserId,
  );

  if (existing) {
    const canonicalId = resolveCanonicalCustomerId(params.salonId, existing.customer_id);
    const customer = store.customers.find((c) => c.id === canonicalId)!;
    return { customer, identity: existing, isNew: false };
  }

  const now = new Date().toISOString();
  const customerId = ++store.counters.customer;
  const identityId = ++store.counters.identity;

  const customer: OmniCustomer = {
    id: customerId,
    salon_id: params.salonId,
    display_name: params.displayName || `Guest ${customerId}`,
    verified_phone: null,
    verified_email: null,
    preferred_locale: 'en',
    notes: 'New unverified channel guest — not merged with any other profile.',
    merged_into_customer_id: null,
    created_at: now,
    updated_at: now,
  };
  store.customers.push(customer);

  const identity: ChannelIdentity = {
    id: identityId,
    salon_id: params.salonId,
    customer_id: customerId,
    channel: params.channel,
    external_user_id: params.externalUserId,
    display_name: params.displayName || `Guest ${customerId}`,
    is_verified: false,
    verified_at: null,
    created_at: now,
  };
  store.identities.push(identity);

  persistStore();
  return { customer, identity, isNew: true };
}

export function getOrCreateConversation(params: {
  salonId: number;
  channel: ChannelType;
  customerId: number;
  identityId: number;
}): ConversationRecord {
  const store = ensureStore();
  const existing = store.conversations.find(
    (c) =>
      c.salon_id === params.salonId &&
      c.channel === params.channel &&
      c.identity_id === params.identityId,
  );
  if (existing) return existing;

  const now = new Date().toISOString();
  const conv: ConversationRecord = {
    id: ++store.counters.conversation,
    salon_id: params.salonId,
    channel: params.channel,
    customer_id: params.customerId,
    identity_id: params.identityId,
    status: 'active',
    paused_by_staff: false,
    assigned_staff_id: null,
    handoff_reason: null,
    last_interaction_id: null,
    last_message_preview: '',
    last_message_at: now,
    unread_count: 0,
    created_at: now,
    updated_at: now,
  };
  store.conversations.push(conv);
  persistStore();
  return conv;
}

/**
 * Deduplicate webhook retries via (salon_id, channel, external_message_id).
 */
export function insertInboundMessageIfNew(params: {
  conversationId: number;
  envelope: NormalizedInboundMessage;
}): InboxMessageRecord | null {
  const store = ensureStore();
  const dup = store.messages.find(
    (m) =>
      m.salon_id === params.envelope.salon_id &&
      m.channel === params.envelope.channel &&
      m.external_message_id === params.envelope.message_id,
  );
  if (dup) return null;

  const msg: InboxMessageRecord = {
    id: ++store.counters.message,
    conversation_id: params.conversationId,
    salon_id: params.envelope.salon_id,
    channel: params.envelope.channel,
    customer_id: params.envelope.customer_id,
    external_message_id: params.envelope.message_id,
    direction: 'inbound',
    sender_type: 'customer',
    text: params.envelope.text,
    translated_text: null,
    translated_locale: null,
    tool_summary: null,
    provider_status: null,
    envelope: params.envelope,
    created_at: params.envelope.timestamp,
  };
  store.messages.push(msg);

  const conv = store.conversations.find((c) => c.id === params.conversationId);
  if (conv) {
    conv.last_message_preview = params.envelope.text.slice(0, 120);
    conv.last_message_at = params.envelope.timestamp;
    conv.unread_count += 1;
    conv.updated_at = new Date().toISOString();
  }

  persistStore();
  return msg;
}

export function insertOutboundMessage(params: {
  conversationId: number;
  salonId: number;
  channel: ChannelType;
  customerId: number;
  senderType: 'bot' | 'staff';
  text: string;
  externalMessageId: string | null;
  toolSummary?: string | null;
  providerStatus?: number | null;
}): InboxMessageRecord {
  const store = ensureStore();
  const now = new Date().toISOString();
  const msg: InboxMessageRecord = {
    id: ++store.counters.message,
    conversation_id: params.conversationId,
    salon_id: params.salonId,
    channel: params.channel,
    customer_id: params.customerId,
    external_message_id: params.externalMessageId,
    direction: 'outbound',
    sender_type: params.senderType,
    text: params.text,
    translated_text: null,
    translated_locale: null,
    tool_summary: params.toolSummary ?? null,
    provider_status: params.providerStatus ?? 200,
    envelope: null,
    created_at: now,
  };
  store.messages.push(msg);

  const conv = store.conversations.find((c) => c.id === params.conversationId);
  if (conv) {
    conv.last_message_preview = params.text.slice(0, 120);
    conv.last_message_at = now;
    conv.unread_count = 0;
    conv.updated_at = now;
  }

  persistStore();
  return msg;
}

export function saveMessageTranslation(
  messageId: number,
  translatedText: string,
  targetLocale: string,
): InboxMessageRecord | undefined {
  const store = ensureStore();
  const msg = store.messages.find((m) => m.id === messageId);
  if (!msg) return undefined;
  msg.translated_text = translatedText;
  msg.translated_locale = targetLocale;
  persistStore();
  return msg;
}

export function updateConversationInteractionId(
  conversationId: number,
  interactionId: string | null,
): void {
  const store = ensureStore();
  const conv = store.conversations.find((c) => c.id === conversationId);
  if (conv) {
    conv.last_interaction_id = interactionId;
    conv.updated_at = new Date().toISOString();
    persistStore();
  }
}

export function setConversationHandoff(params: {
  conversationId: number;
  pausedByStaff: boolean;
  reason?: string | null;
  assignedStaffId?: number | null;
}): ConversationRecord | undefined {
  const store = ensureStore();
  const conv = store.conversations.find((c) => c.id === params.conversationId);
  if (!conv) return undefined;
  conv.paused_by_staff = params.pausedByStaff;
  conv.status = params.pausedByStaff ? 'handoff_open' : 'active';
  conv.handoff_reason = params.pausedByStaff ? params.reason || 'Staff took over conversation' : null;
  if (params.assignedStaffId !== undefined) {
    conv.assigned_staff_id = params.assignedStaffId;
  } else if (params.pausedByStaff && !conv.assigned_staff_id) {
    const salonStaff = store.staff.find((s) => s.salon_id === conv.salon_id);
    conv.assigned_staff_id = salonStaff?.id ?? null;
  }
  conv.unread_count = 0;
  conv.updated_at = new Date().toISOString();
  persistStore();
  return conv;
}

export function listEnrichedConversations(params: {
  salonId?: number;
  channel?: ChannelType | 'all';
  status?: 'all' | 'active' | 'handoff_open';
  query?: string;
}): EnrichedConversation[] {
  const store = ensureStore();
  const q = (params.query || '').trim().toLowerCase();

  return store.conversations
    .filter((c) => {
      if (params.salonId && c.salon_id !== params.salonId) return false;
      if (params.channel && params.channel !== 'all' && c.channel !== params.channel) return false;
      if (params.status && params.status !== 'all' && c.status !== params.status) return false;
      return true;
    })
    .map((conv): EnrichedConversation => {
      const canonicalId = resolveCanonicalCustomerId(conv.salon_id, conv.customer_id);
      const customer = store.customers.find((cu) => cu.id === canonicalId)!;
      const identity = store.identities.find((id) => id.id === conv.identity_id)!;
      const linked_identities = store.identities.filter((id) => id.customer_id === canonicalId);
      const assigned_staff = conv.assigned_staff_id
        ? store.staff.find((s) => s.id === conv.assigned_staff_id) ?? null
        : null;
      return {
        ...conv,
        customer,
        identity,
        linked_identities,
        assigned_staff,
      };
    })
    .filter((item) => {
      if (!q) return true;
      return (
        item.customer.display_name.toLowerCase().includes(q) ||
        item.identity.external_user_id.toLowerCase().includes(q) ||
        item.last_message_preview.toLowerCase().includes(q)
      );
    })
    .sort((a, b) => b.last_message_at.localeCompare(a.last_message_at));
}

export function getConversationById(conversationId: number): EnrichedConversation | undefined {
  return listEnrichedConversations({}).find((c) => c.id === conversationId);
}

export function getMessagesForConversation(conversationId: number): InboxMessageRecord[] {
  const store = ensureStore();
  const conv = store.conversations.find((c) => c.id === conversationId);
  if (conv && conv.unread_count > 0) {
    conv.unread_count = 0;
    persistStore();
  }
  return store.messages
    .filter((m) => m.conversation_id === conversationId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function getRecentMessagesForAgent(
  salonId: number,
  conversationId: number,
  limit = 12,
): InboxMessageRecord[] {
  return ensureStore()
    .messages.filter((m) => m.salon_id === salonId && m.conversation_id === conversationId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at))
    .slice(-limit);
}

export function listCustomersForSalon(salonId: number): Array<
  OmniCustomer & { identities: ChannelIdentity[]; booking_count: number }
> {
  const store = ensureStore();
  return store.customers
    .filter((c) => c.salon_id === salonId && c.merged_into_customer_id === null)
    .map((c) => ({
      ...c,
      identities: store.identities.filter((i) => i.customer_id === c.id),
      booking_count: store.bookings.filter((b) => b.customer_id === c.id && b.status !== 'cancelled').length,
    }));
}

export function listIdentitiesForSalon(salonId?: number): Array<
  ChannelIdentity & { customer_name: string; salon_name: string }
> {
  const store = ensureStore();
  return store.identities
    .filter((i) => (!salonId ? true : i.salon_id === salonId))
    .map((i) => ({
      ...i,
      customer_name: store.customers.find((c) => c.id === i.customer_id)?.display_name || `Guest #${i.customer_id}`,
      salon_name: store.salons.find((s) => s.id === i.salon_id)?.name || `Salon #${i.salon_id}`,
    }));
}

export function listBookingsForSalon(
  salonId: number,
  customerId?: number,
): EnrichedBooking[] {
  const store = ensureStore();
  const salon = store.salons.find((s) => s.id === salonId);
  return store.bookings
    .filter((b) => {
      if (b.salon_id !== salonId) return false;
      if (customerId !== undefined) {
        return resolveCanonicalCustomerId(salonId, b.customer_id) === customerId;
      }
      return true;
    })
    .map((b) => {
      const cust = store.customers.find((c) => c.id === resolveCanonicalCustomerId(salonId, b.customer_id));
      const svc = store.services.find((s) => s.id === b.service_id);
      const st = b.staff_id ? store.staff.find((s) => s.id === b.staff_id) : undefined;
      return {
        ...b,
        customer_name: cust?.display_name || `Guest #${b.customer_id}`,
        service_name: svc?.name || `Service #${b.service_id}`,
        price_amount: svc?.price_amount || 0,
        currency_code: salon?.currency_code || 'NPR',
        staff_name: st?.name || null,
      };
    })
    .sort((a, b) => a.start_time.localeCompare(b.start_time));
}

export function createBookingRecord(params: {
  salonId: number;
  customerId: number;
  serviceId: number;
  staffId: number | null;
  sourceChannel: ChannelType;
  startTimeISO: string;
  notes?: string;
}): { ok: true; booking: EnrichedBooking } | { ok: false; error: string } {
  const store = ensureStore();
  const service = store.services.find(
    (s) => s.id === params.serviceId && s.salon_id === params.salonId && s.active,
  );
  if (!service) return { ok: false, error: `Service ${params.serviceId} not found in salon ${params.salonId}.` };

  const startMs = Date.parse(params.startTimeISO);
  if (Number.isNaN(startMs)) return { ok: false, error: 'Invalid startTime ISO timestamp.' };
  const endMs = startMs + service.duration_min * 60_000;

  const salonStaff = store.staff.filter((s) => s.salon_id === params.salonId && s.active);
  let assignedStaffId = params.staffId;
  if (!assignedStaffId && salonStaff.length > 0) {
    // Pick first available staff with no overlapping confirmed booking
    const free = salonStaff.find((member) => {
      const clash = store.bookings.some(
        (b) =>
          b.salon_id === params.salonId &&
          b.staff_id === member.id &&
          b.status !== 'cancelled' &&
          Date.parse(b.start_time) < endMs &&
          Date.parse(b.end_time) > startMs,
      );
      return !clash;
    });
    if (!free) return { ok: false, error: 'No staff available at that time slot.' };
    assignedStaffId = free.id;
  } else if (assignedStaffId) {
    const clash = store.bookings.some(
      (b) =>
        b.salon_id === params.salonId &&
        b.staff_id === assignedStaffId &&
        b.status !== 'cancelled' &&
        Date.parse(b.start_time) < endMs &&
        Date.parse(b.end_time) > startMs,
    );
    if (clash) return { ok: false, error: 'Selected staff member already has a booking at that time.' };
  }

  const now = new Date().toISOString();
  const canonicalCustomerId = resolveCanonicalCustomerId(params.salonId, params.customerId);
  const booking: BookingRecord = {
    id: ++store.counters.booking,
    salon_id: params.salonId,
    customer_id: canonicalCustomerId,
    service_id: params.serviceId,
    staff_id: assignedStaffId ?? null,
    source_channel: params.sourceChannel,
    start_time: new Date(startMs).toISOString(),
    end_time: new Date(endMs).toISOString(),
    status: 'confirmed',
    notes: params.notes || `Booked via ${params.sourceChannel} agent`,
    created_at: now,
    updated_at: now,
  };
  store.bookings.push(booking);
  persistStore();

  const enriched = listBookingsForSalon(params.salonId, canonicalCustomerId).find((b) => b.id === booking.id)!;
  return { ok: true, booking: enriched };
}

export function rescheduleBookingRecord(params: {
  salonId: number;
  customerId: number;
  bookingId: number;
  newStartTimeISO: string;
}): { ok: true; booking: EnrichedBooking } | { ok: false; error: string } {
  const store = ensureStore();
  const canonicalId = resolveCanonicalCustomerId(params.salonId, params.customerId);
  const booking = store.bookings.find(
    (b) => b.id === params.bookingId && b.salon_id === params.salonId && b.customer_id === canonicalId,
  );
  if (!booking) return { ok: false, error: 'Booking not found for this customer.' };

  const service = store.services.find((s) => s.id === booking.service_id);
  const durationMin = service?.duration_min ?? 60;
  const startMs = Date.parse(params.newStartTimeISO);
  if (Number.isNaN(startMs)) return { ok: false, error: 'Invalid newStartTime ISO timestamp.' };

  booking.start_time = new Date(startMs).toISOString();
  booking.end_time = new Date(startMs + durationMin * 60_000).toISOString();
  booking.status = 'rescheduled';
  booking.updated_at = new Date().toISOString();
  persistStore();

  const enriched = listBookingsForSalon(params.salonId, canonicalId).find((b) => b.id === booking.id)!;
  return { ok: true, booking: enriched };
}

export function cancelBookingRecord(params: {
  salonId: number;
  customerId: number;
  bookingId: number;
  reason?: string;
}): { ok: true; booking: EnrichedBooking } | { ok: false; error: string } {
  const store = ensureStore();
  const canonicalId = resolveCanonicalCustomerId(params.salonId, params.customerId);
  const booking = store.bookings.find(
    (b) => b.id === params.bookingId && b.salon_id === params.salonId && b.customer_id === canonicalId,
  );
  if (!booking) return { ok: false, error: 'Booking not found for this customer.' };

  booking.status = 'cancelled';
  if (params.reason) booking.notes = `${booking.notes} (Cancelled: ${params.reason})`.trim();
  booking.updated_at = new Date().toISOString();
  persistStore();

  const enriched = listBookingsForSalon(params.salonId, canonicalId).find((b) => b.id === booking.id)!;
  return { ok: true, booking: enriched };
}

export function requestCustomerMergeOtp(params: {
  salonId: number;
  sourceCustomerId: number;
  targetCustomerId: number;
}): { ok: true; challengeId: string; code: string; contactHint: string; expiresAt: string } | { ok: false; error: string } {
  const store = ensureStore();
  if (params.sourceCustomerId === params.targetCustomerId) {
    return { ok: false, error: 'Cannot merge a customer with themselves.' };
  }
  const source = store.customers.find((c) => c.id === params.sourceCustomerId && c.salon_id === params.salonId);
  const target = store.customers.find((c) => c.id === params.targetCustomerId && c.salon_id === params.salonId);
  if (!source || !target) return { ok: false, error: 'Both customer records must exist in the same salon.' };
  if (source.merged_into_customer_id || target.merged_into_customer_id) {
    return { ok: false, error: 'One of these profiles is already merged.' };
  }

  const code = String(crypto.randomInt(100000, 999999));
  const id = crypto.randomUUID();
  const expiresAt = isoOffsetMinutes(10);
  const contactHint = target.verified_phone || target.verified_email || `Customer #${target.id}`;

  store.otpChallenges.push({
    id,
    salon_id: params.salonId,
    source_customer_id: source.id,
    target_customer_id: target.id,
    contact_hint: contactHint,
    code,
    expires_at: expiresAt,
    verified_at: null,
  });
  persistStore();

  return { ok: true, challengeId: id, code, contactHint, expiresAt };
}

function executeVerifiedMerge(params: {
  salonId: number;
  sourceCustomerId: number;
  targetCustomerId: number;
  method: 'otp' | 'staff_verified';
  verifiedByStaffName: string;
  reason: string;
}): CustomerMergeAuditRecord {
  const store = ensureStore();
  const now = new Date().toISOString();

  let identitiesMoved = 0;
  for (const id of store.identities) {
    if (id.salon_id === params.salonId && id.customer_id === params.sourceCustomerId) {
      id.customer_id = params.targetCustomerId;
      id.is_verified = true;
      id.verified_at = now;
      identitiesMoved++;
    }
  }
  for (const id of store.identities) {
    if (id.salon_id === params.salonId && id.customer_id === params.targetCustomerId) {
      id.is_verified = true;
      id.verified_at = id.verified_at ?? now;
    }
  }

  let conversationsMoved = 0;
  for (const conv of store.conversations) {
    if (conv.salon_id === params.salonId && conv.customer_id === params.sourceCustomerId) {
      conv.customer_id = params.targetCustomerId;
      conv.updated_at = now;
      conversationsMoved++;
    }
  }

  for (const msg of store.messages) {
    if (msg.salon_id === params.salonId && msg.customer_id === params.sourceCustomerId) {
      msg.customer_id = params.targetCustomerId;
    }
  }

  let bookingsMoved = 0;
  for (const b of store.bookings) {
    if (b.salon_id === params.salonId && b.customer_id === params.sourceCustomerId) {
      b.customer_id = params.targetCustomerId;
      b.updated_at = now;
      bookingsMoved++;
    }
  }

  const source = store.customers.find((c) => c.id === params.sourceCustomerId);
  if (source) {
    source.merged_into_customer_id = params.targetCustomerId;
    source.updated_at = now;
  }

  const audit: CustomerMergeAuditRecord = {
    id: ++store.counters.audit,
    salon_id: params.salonId,
    source_customer_id: params.sourceCustomerId,
    target_customer_id: params.targetCustomerId,
    verification_method: params.method,
    verified_by_staff_name: params.verifiedByStaffName,
    reason: params.reason,
    identities_moved: identitiesMoved,
    conversations_moved: conversationsMoved,
    bookings_moved: bookingsMoved,
    created_at: now,
  };
  store.mergeAudits.unshift(audit);
  persistStore();
  return audit;
}

export function verifyOtpAndMergeCustomers(params: {
  challengeId: string;
  code: string;
  staffName: string;
}): { ok: true; audit: CustomerMergeAuditRecord } | { ok: false; error: string } {
  const store = ensureStore();
  const challenge = store.otpChallenges.find((c) => c.id === params.challengeId);
  if (!challenge) return { ok: false, error: 'OTP challenge not found.' };
  if (challenge.verified_at) return { ok: false, error: 'OTP challenge was already used.' };
  if (Date.parse(challenge.expires_at) < Date.now()) {
    return { ok: false, error: 'OTP code expired. Please request a new code.' };
  }
  if (challenge.code !== params.code.trim()) {
    return { ok: false, error: 'Invalid OTP verification code.' };
  }

  challenge.verified_at = new Date().toISOString();
  const audit = executeVerifiedMerge({
    salonId: challenge.salon_id,
    sourceCustomerId: challenge.source_customer_id,
    targetCustomerId: challenge.target_customer_id,
    method: 'otp',
    verifiedByStaffName: params.staffName || 'Self-serve OTP',
    reason: `OTP confirmed via ${challenge.contact_hint}`,
  });
  return { ok: true, audit };
}

export function staffVerifiedMergeCustomers(params: {
  salonId: number;
  sourceCustomerId: number;
  targetCustomerId: number;
  staffName: string;
  reason: string;
}): { ok: true; audit: CustomerMergeAuditRecord } | { ok: false; error: string } {
  const store = ensureStore();
  if (!params.reason.trim()) {
    return { ok: false, error: 'A verification reason is required for staff-approved merges.' };
  }
  if (params.sourceCustomerId === params.targetCustomerId) {
    return { ok: false, error: 'Cannot merge a customer with themselves.' };
  }
  const source = store.customers.find((c) => c.id === params.sourceCustomerId && c.salon_id === params.salonId);
  const target = store.customers.find((c) => c.id === params.targetCustomerId && c.salon_id === params.salonId);
  if (!source || !target) return { ok: false, error: 'Both customer records must exist in the same salon.' };
  if (source.merged_into_customer_id || target.merged_into_customer_id) {
    return { ok: false, error: 'One of these profiles is already merged.' };
  }

  const audit = executeVerifiedMerge({
    salonId: params.salonId,
    sourceCustomerId: source.id,
    targetCustomerId: target.id,
    method: 'staff_verified',
    verifiedByStaffName: params.staffName.trim() || 'Studio Manager',
    reason: params.reason.trim(),
  });
  return { ok: true, audit };
}

export function listMergeAudits(salonId?: number): CustomerMergeAuditRecord[] {
  const all = ensureStore().mergeAudits;
  return salonId ? all.filter((a) => a.salon_id === salonId) : all;
}
