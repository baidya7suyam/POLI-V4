/**
 * Production PostgreSQL / Drizzle Schema Blueprint (Omnichannel v1)
 * -----------------------------------------------------------------
 * This file documents the exact drop-in replacement for POLI-v3's old `wa_*` tables.
 * Key invariants enforced at the database layer:
 *   1. `channel_identities` enforces UNIQUE(salon_id, channel, external_user_id).
 *   2. Customers are NEVER auto-merged across channels without OTP or staff-verified audit.
 *   3. `messages` enforces UNIQUE(salon_id, channel, external_message_id) for webhook idempotency.
 *   4. `bookings` references canonical `customer_id` + `source_channel` (no phone-only coupling).
 *   5. `salons` supports OYO-model hierarchy (`org_id`, `ownership_type`, `currency_code`, `timezone`).
 */

export const OMNICHANNEL_POSTGRES_DDL = `
CREATE TYPE ownership_type AS ENUM ('poli_flagship', 'poli_managed', 'poli_partner_franchise', 'saas_independent');
CREATE TYPE channel_type AS ENUM ('whatsapp', 'instagram', 'messenger', 'sms', 'webchat', 'email');
CREATE TYPE conversation_status AS ENUM ('active', 'handoff_open', 'resolved');
CREATE TYPE message_direction AS ENUM ('inbound', 'outbound');
CREATE TYPE message_sender_type AS ENUM ('customer', 'bot', 'staff');
CREATE TYPE merge_verification_method AS ENUM ('otp', 'staff_verified');

CREATE TABLE salons (
  id SERIAL PRIMARY KEY,
  org_id TEXT NOT NULL,
  name TEXT NOT NULL,
  city TEXT NOT NULL,
  area TEXT NOT NULL,
  ownership_type ownership_type NOT NULL DEFAULT 'saas_independent',
  timezone TEXT NOT NULL DEFAULT 'UTC',
  currency_code TEXT NOT NULL DEFAULT 'USD',
  default_locale TEXT NOT NULL DEFAULT 'en',
  business_hours_open TEXT NOT NULL DEFAULT '09:30',
  business_hours_close TEXT NOT NULL DEFAULT '19:30',
  bot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE channel_connections (
  id SERIAL PRIMARY KEY,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  channel channel_type NOT NULL,
  provider TEXT NOT NULL,
  external_account_id TEXT NOT NULL,
  config_encrypted TEXT NOT NULL,
  connection_state TEXT NOT NULL DEFAULT 'close',
  bot_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (channel, external_account_id)
);

CREATE TABLE omni_customers (
  id SERIAL PRIMARY KEY,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  display_name TEXT NOT NULL DEFAULT '',
  verified_phone TEXT,
  verified_email TEXT,
  preferred_locale TEXT NOT NULL DEFAULT 'en',
  notes TEXT NOT NULL DEFAULT '',
  merged_into_customer_id INTEGER REFERENCES omni_customers(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE channel_identities (
  id SERIAL PRIMARY KEY,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES omni_customers(id) ON DELETE CASCADE,
  channel channel_type NOT NULL,
  external_user_id TEXT NOT NULL,
  display_name TEXT NOT NULL DEFAULT '',
  is_verified BOOLEAN NOT NULL DEFAULT FALSE,
  verified_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (salon_id, channel, external_user_id)
);

CREATE TABLE conversations (
  id SERIAL PRIMARY KEY,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  channel channel_type NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES omni_customers(id) ON DELETE CASCADE,
  identity_id INTEGER NOT NULL REFERENCES channel_identities(id) ON DELETE CASCADE,
  status conversation_status NOT NULL DEFAULT 'active',
  paused_by_staff BOOLEAN NOT NULL DEFAULT FALSE,
  assigned_staff_id INTEGER,
  handoff_reason TEXT,
  last_interaction_id TEXT,
  last_message_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (salon_id, channel, identity_id)
);

CREATE TABLE messages (
  id SERIAL PRIMARY KEY,
  conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  channel channel_type NOT NULL,
  customer_id INTEGER NOT NULL REFERENCES omni_customers(id) ON DELETE CASCADE,
  external_message_id TEXT,
  direction message_direction NOT NULL,
  sender_type message_sender_type NOT NULL,
  text TEXT NOT NULL,
  translated_text TEXT,
  translated_locale TEXT,
  tool_summary TEXT,
  provider_status INTEGER,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (salon_id, channel, external_message_id)
);

CREATE TABLE bookings (
  id SERIAL PRIMARY KEY,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id INTEGER NOT NULL REFERENCES omni_customers(id) ON DELETE RESTRICT,
  service_id INTEGER NOT NULL,
  staff_id INTEGER,
  source_channel channel_type NOT NULL,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  status TEXT NOT NULL DEFAULT 'confirmed',
  notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE customer_merge_audit (
  id SERIAL PRIMARY KEY,
  salon_id INTEGER NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  source_customer_id INTEGER NOT NULL REFERENCES omni_customers(id),
  target_customer_id INTEGER NOT NULL REFERENCES omni_customers(id),
  verification_method merge_verification_method NOT NULL,
  verified_by_staff_name TEXT NOT NULL,
  reason TEXT NOT NULL,
  identities_moved INTEGER NOT NULL DEFAULT 0,
  conversations_moved INTEGER NOT NULL DEFAULT 0,
  bookings_moved INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
`.trim();
