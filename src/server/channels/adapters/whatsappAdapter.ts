import crypto from 'node:crypto';
import type {
  AdapterParseResult,
  ChannelAdapter,
  ChannelConnectionConfig,
  ChannelSendResult,
} from '../types.ts';

function sha256(value: string): Buffer {
  return crypto.createHash('sha256').update(value, 'utf8').digest();
}

function timingSafeMatch(provided: string, expected: string): boolean {
  if (!provided || !expected) return false;
  return crypto.timingSafeEqual(sha256(provided), sha256(expected));
}

function getHeader(
  headers: Record<string, string | string[] | undefined>,
  name: string,
): string {
  const val = headers[name.toLowerCase()];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  return '';
}

function normalizePhone(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/@s\.whatsapp\.net$/i, '').replace(/[^\d]/g, '');
}

function parseMetaCloudPayload(payload: Record<string, unknown>): AdapterParseResult | null {
  if (payload['object'] !== 'whatsapp_business_account' || !Array.isArray(payload['entry'])) {
    return null;
  }

  for (const entry of payload['entry']) {
    const changes = (entry as Record<string, unknown>)?.['changes'];
    if (!Array.isArray(changes)) continue;
    for (const change of changes) {
      const value = (change as Record<string, unknown>)?.['value'] as
        | Record<string, unknown>
        | undefined;
      if (!value) continue;

      const metadata = value['metadata'] as Record<string, unknown> | undefined;
      const phoneNumberId = String(metadata?.['phone_number_id'] ?? '').trim();
      const messages = value['messages'];
      if (!Array.isArray(messages) || messages.length === 0) {
        return { kind: 'ignored', channel: 'whatsapp', reason: 'status_or_non_message_webhook' };
      }

      const firstMsg = messages[0] as Record<string, unknown>;
      const msgType = String(firstMsg['type'] ?? '');
      if (msgType !== 'text') {
        return { kind: 'ignored', channel: 'whatsapp', reason: `unsupported_type_${msgType}` };
      }

      const textObj = firstMsg['text'] as Record<string, unknown> | undefined;
      const text = String(textObj?.['body'] ?? '').trim();
      const messageId = String(firstMsg['id'] ?? '').trim();
      const externalUserId = normalizePhone(firstMsg['from']);
      if (!text || !messageId || !externalUserId || !phoneNumberId) {
        return { kind: 'ignored', channel: 'whatsapp', reason: 'missing_required_fields' };
      }

      const contacts = value['contacts'];
      let displayName = '';
      if (Array.isArray(contacts) && contacts.length > 0) {
        const profile = (contacts[0] as Record<string, unknown>)?.['profile'] as
          | Record<string, unknown>
          | undefined;
        displayName = String(profile?.['name'] ?? '').trim();
      }

      const rawSec = Number(firstMsg['timestamp'] ?? 0);
      const timestamp =
        Number.isFinite(rawSec) && rawSec > 0
          ? new Date(rawSec * 1000).toISOString()
          : new Date().toISOString();

      return {
        kind: 'message',
        channel: 'whatsapp',
        salonLookupKey: phoneNumberId,
        externalUserId,
        displayName: displayName || `WhatsApp ${externalUserId.slice(-4)}`,
        text,
        messageId,
        timestamp,
        rawMetadata: { provider: 'meta_cloud', wa_phone: externalUserId },
      };
    }
  }

  return { kind: 'ignored', channel: 'whatsapp', reason: 'empty_meta_payload' };
}

function parseEvolutionPayload(payload: Record<string, unknown>): AdapterParseResult | null {
  const event = String(payload['event'] ?? '').toUpperCase();
  if (!event) return null;

  const instanceName = String(payload['instance'] ?? '').trim();
  const data = payload['data'] as Record<string, unknown> | undefined;

  if (event === 'CONNECTION_UPDATE') {
    const rawState = String(data?.['state'] ?? '').toLowerCase();
    const state: 'open' | 'connecting' | 'close' =
      rawState === 'open' ? 'open' : rawState === 'connecting' ? 'connecting' : 'close';
    if (!instanceName) {
      return { kind: 'ignored', channel: 'whatsapp', reason: 'missing_instance_name' };
    }
    return {
      kind: 'connection',
      channel: 'whatsapp',
      salonLookupKey: instanceName,
      state,
    };
  }

  if (event !== 'MESSAGES_UPSERT') {
    return { kind: 'ignored', channel: 'whatsapp', reason: `ignored_event_${event}` };
  }

  const key = data?.['key'] as Record<string, unknown> | undefined;
  if (key?.['fromMe'] === true) {
    return { kind: 'ignored', channel: 'whatsapp', reason: 'self_sent_message' };
  }

  const externalUserId = normalizePhone(key?.['remoteJid']);
  const messageId = String(key?.['id'] ?? '').trim();
  const msgObj = data?.['message'] as Record<string, unknown> | undefined;
  const extended = msgObj?.['extendedTextMessage'] as Record<string, unknown> | undefined;
  const text = String(msgObj?.['conversation'] ?? extended?.['text'] ?? '').trim();
  const displayName = String(data?.['pushName'] ?? '').trim();

  if (!instanceName || !externalUserId || !messageId || !text) {
    return { kind: 'ignored', channel: 'whatsapp', reason: 'missing_evolution_fields' };
  }

  const rawSec = Number(data?.['messageTimestamp'] ?? 0);
  const timestamp =
    Number.isFinite(rawSec) && rawSec > 0
      ? new Date(rawSec * 1000).toISOString()
      : new Date().toISOString();

  return {
    kind: 'message',
    channel: 'whatsapp',
    salonLookupKey: instanceName,
    externalUserId,
    displayName: displayName || `WhatsApp ${externalUserId.slice(-4)}`,
    text,
    messageId,
    timestamp,
    rawMetadata: { provider: 'evolution', wa_phone: externalUserId },
  };
}

function isOutboundMocked(): boolean {
  const raw = (process.env['MOCK_MODE'] ?? '').trim().toLowerCase();
  return raw !== 'false' && raw !== '0' && raw !== 'off';
}

export const whatsappAdapter: ChannelAdapter = {
  metadata: {
    channel: 'whatsapp',
    displayName: 'WhatsApp',
    status: 'active',
    providerLabel: 'Meta Cloud API / Evolution API',
    supportsWebhookVerification: true,
    supportsOutbound: true,
  },

  isConfigured(config?: ChannelConnectionConfig): boolean {
    if (config?.accessToken && config.externalAccountId) return true;
    return Boolean(
      (process.env['WHATSAPP_CLOUD_ACCESS_TOKEN'] || '').trim() &&
        (process.env['WHATSAPP_CLOUD_PHONE_NUMBER_ID'] || '').trim(),
    );
  },

  verifyWebhookSecret(headers, expectedSecret): boolean {
    const custom = getHeader(headers, 'x-webhook-secret');
    const apiKey = getHeader(headers, 'apikey');
    const auth = getHeader(headers, 'authorization');
    const bearer = auth.toLowerCase().startsWith('bearer ') ? auth.slice(7).trim() : '';
    const provided = custom || apiKey || bearer;
    return timingSafeMatch(provided, expectedSecret);
  },

  parseInbound(payload: unknown): AdapterParseResult {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { kind: 'ignored', channel: 'whatsapp', reason: 'invalid_json_body' };
    }
    const obj = payload as Record<string, unknown>;

    const meta = parseMetaCloudPayload(obj);
    if (meta) return meta;

    const evolution = parseEvolutionPayload(obj);
    if (evolution) return evolution;

    return { kind: 'ignored', channel: 'whatsapp', reason: 'unrecognized_whatsapp_payload' };
  },

  async sendOutbound(config, externalUserId, text): Promise<ChannelSendResult> {
    const mockId = `wamid.local.${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`;

    if (isOutboundMocked() || !this.isConfigured(config)) {
      return {
        ok: true,
        providerStatus: 200,
        externalMessageId: mockId,
        mocked: true,
      };
    }

    const token = config.accessToken || (process.env['WHATSAPP_CLOUD_ACCESS_TOKEN'] || '').trim();
    const phoneNumberId =
      config.externalAccountId || (process.env['WHATSAPP_CLOUD_PHONE_NUMBER_ID'] || '').trim();
    const apiVersion = (process.env['WHATSAPP_CLOUD_API_VERSION'] || 'v21.0').trim();
    const to = normalizePhone(externalUserId);

    const response = await fetch(
      `https://graph.facebook.com/${apiVersion}/${encodeURIComponent(phoneNumberId)}/messages`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          to,
          type: 'text',
          text: { body: text },
        }),
      },
    );

    const json = (await response.json().catch(() => ({}))) as Record<string, unknown>;
    const messages = json['messages'];
    const firstId =
      Array.isArray(messages) && messages[0]
        ? String((messages[0] as Record<string, unknown>)['id'] ?? '')
        : '';

    return {
      ok: response.ok,
      providerStatus: response.status,
      externalMessageId: firstId || null,
      mocked: false,
      error: response.ok ? undefined : `WhatsApp Cloud API returned ${response.status}`,
    };
  },
};
