/**
 * Canonical channel-agnostic types shared by adapters, inbox, AI agent, and booking tools.
 * Every channel adapter MUST convert incoming provider payloads into NormalizedInboundMessage
 * before passing control to the inbox, agent, or booking layers.
 */

export type ChannelType = 'whatsapp' | 'instagram' | 'messenger' | 'sms' | 'webchat' | 'email';

export interface NormalizedInboundMessage {
  salon_id: number;
  channel: ChannelType;
  customer_id: number;
  text: string;
  message_id: string;
  timestamp: string; // ISO-8601 UTC
}

export interface RawAdapterInboundEvent {
  kind: 'message';
  channel: ChannelType;
  salonLookupKey: string; // e.g., WhatsApp phone_number_id or Evolution instance name
  externalUserId: string; // Channel-native user handle (wa_id, igsid, etc.)
  displayName: string;
  text: string;
  messageId: string;
  timestamp: string; // ISO-8601 UTC
  rawMetadata?: Record<string, unknown>;
}

export interface RawAdapterConnectionEvent {
  kind: 'connection';
  channel: ChannelType;
  salonLookupKey: string;
  state: 'open' | 'connecting' | 'close';
}

export interface RawAdapterIgnoredEvent {
  kind: 'ignored';
  channel: ChannelType;
  reason: string;
}

export type AdapterParseResult =
  | RawAdapterInboundEvent
  | RawAdapterConnectionEvent
  | RawAdapterIgnoredEvent;

export interface ChannelSendResult {
  ok: boolean;
  providerStatus: number;
  externalMessageId: string | null;
  mocked: boolean;
  error?: string;
}

export interface ChannelConnectionConfig {
  salonId: number;
  channel: ChannelType;
  provider: string;
  externalAccountId: string;
  webhookSecret?: string;
  accessToken?: string;
}

export interface ChannelAdapterMetadata {
  channel: ChannelType;
  displayName: string;
  status: 'active' | 'planned';
  providerLabel: string;
  supportsWebhookVerification: boolean;
  supportsOutbound: boolean;
}

export interface ChannelAdapter {
  readonly metadata: ChannelAdapterMetadata;
  isConfigured(config?: ChannelConnectionConfig): boolean;
  verifyWebhookSecret(headers: Record<string, string | string[] | undefined>, expectedSecret: string): boolean;
  parseInbound(payload: unknown): AdapterParseResult;
  sendOutbound(
    config: ChannelConnectionConfig,
    externalUserId: string,
    text: string,
  ): Promise<ChannelSendResult>;
}
