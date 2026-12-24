import 'dotenv/config';
import crypto from 'node:crypto';
import express, { type Request, type Response } from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { registerChannelAdapter, getChannelAdapter, listAllChannelDescriptors } from './src/server/channels/registry.ts';
import { whatsappAdapter } from './src/server/channels/adapters/whatsappAdapter.ts';
import type { ChannelType, NormalizedInboundMessage } from './src/server/channels/types.ts';
import { runBookingAgentTurn, translateMessageText } from './src/server/agent/bookingAgent.ts';
import { OMNICHANNEL_POSTGRES_DDL } from './src/server/db/postgres-schema.ts';
import { parseMenuFilesWithAI, type UploadedMenuFile } from './src/server/services/menuImporter.ts';
import {
  createSalonBranch,
  createServiceCategory,
  createServiceOffering,
  deleteServiceCategory,
  deleteServiceOffering,
  getConnectionForSalon,
  getConversationById,
  getMessagesForConversation,
  getOrCreateConversation,
  getRecentMessagesForAgent,
  getSalonByChannelAccount,
  getSalonById,
  importParsedMenuNonDestructive,
  insertInboundMessageIfNew,
  insertOutboundMessage,
  listBookingsForSalon,
  listBranchSummaries,
  listConnections,
  listCustomersForSalon,
  listEnrichedConversations,
  listIdentitiesForSalon,
  listMergeAudits,
  listSalons,
  listServiceCategoriesForSalon,
  listServicesForSalon,
  listStaffForSalon,
  requestCustomerMergeOtp,
  resetStoreToSeed,
  resolveOrCreateIdentityAndCustomer,
  saveMessageTranslation,
  setConversationHandoff,
  staffVerifiedMergeCustomers,
  updateConnectionState,
  updateConversationInteractionId,
  updateSalonBotEnabled,
  updateSalonBranch,
  verifyOtpAndMergeCustomers,
} from './src/server/inbox/repository.ts';
import {
  applyCustomerTip,
  getPosDisplayState,
  saveCustomerReceiptContact,
  updatePosDisplayState,
  type PosDisplaySnapshot,
} from './src/server/pos/displayStore.ts';

// Register ONLY WhatsApp adapter now. Future adapters (instagram, messenger, sms, webchat, email)
// plug in here without changing the inbox, agent, or booking tools.
registerChannelAdapter(whatsappAdapter);

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env['PORT'] || 3000);
const HOST = '0.0.0.0';

/**
 * Shared omnichannel ingestion pipeline used by BOTH real provider webhooks
 * (`POST /api/channels/:channel/webhook`) and the preview simulator endpoint.
 */
async function processAdapterInbound(params: {
  channel: ChannelType;
  payload: unknown;
}) {
  const adapter = getChannelAdapter(params.channel);
  if (!adapter) {
    return { status: 404, body: { ok: false, error: `No active adapter registered for channel: ${params.channel}` } };
  }

  const parsed = adapter.parseInbound(params.payload);
  if (parsed.kind === 'ignored') {
    return { status: 200, body: { ok: true, ignored: true, reason: parsed.reason } };
  }

  if (parsed.kind === 'connection') {
    const match = getSalonByChannelAccount(parsed.channel, parsed.salonLookupKey);
    if (match) {
      updateConnectionState(match.salon.id, parsed.channel, parsed.state);
    }
    return { status: 200, body: { ok: true, connectionUpdated: Boolean(match), state: parsed.state } };
  }

  const match = getSalonByChannelAccount(parsed.channel, parsed.salonLookupKey);
  if (!match) {
    return {
      status: 200,
      body: { ok: true, ignored: true, reason: `unknown_${parsed.channel}_account_${parsed.salonLookupKey}` },
    };
  }

  const { salon, connection } = match;

  // Strict identity isolation: resolve strictly by (salon_id, channel, external_user_id).
  // Never auto-merge customers across channels or matching names.
  const { customer, identity, isNew } = resolveOrCreateIdentityAndCustomer({
    salonId: salon.id,
    channel: parsed.channel,
    externalUserId: parsed.externalUserId,
    displayName: parsed.displayName,
  });

  const conversation = getOrCreateConversation({
    salonId: salon.id,
    channel: parsed.channel,
    customerId: customer.id,
    identityId: identity.id,
  });

  // Canonical envelope handed to the inbox, agent, and booking tools.
  const envelope: NormalizedInboundMessage = {
    salon_id: salon.id,
    channel: parsed.channel,
    customer_id: customer.id,
    text: parsed.text,
    message_id: parsed.messageId,
    timestamp: parsed.timestamp,
  };

  const savedInbound = insertInboundMessageIfNew({
    conversationId: conversation.id,
    envelope,
  });

  if (!savedInbound) {
    return { status: 200, body: { ok: true, duplicate: true, envelope, conversationId: conversation.id } };
  }

  if (!salon.bot_enabled || !connection.bot_enabled || conversation.paused_by_staff || conversation.status === 'handoff_open') {
    return {
      status: 200,
      body: {
        ok: true,
        replied: false,
        paused: true,
        isNewCustomer: isNew,
        conversationId: conversation.id,
        envelope,
      },
    };
  }

  const history = getRecentMessagesForAgent(salon.id, conversation.id, 10).filter(
    (m) => m.id !== savedInbound.id,
  );

  let agentOutcome;
  try {
    agentOutcome = await runBookingAgentTurn({
      message: envelope,
      salon,
      conversationId: conversation.id,
      customerDisplayName: customer.display_name,
      history,
      previousInteractionId: conversation.last_interaction_id,
    });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : 'AI agent failed to respond.';
    return {
      status: 502,
      body: {
        ok: false,
        error: errorMsg,
        inboundSaved: true,
        isNewCustomer: isNew,
        conversationId: conversation.id,
        envelope,
      },
    };
  }

  updateConversationInteractionId(conversation.id, agentOutcome.nextInteractionId);

  const sendResult = await adapter.sendOutbound(
    {
      salonId: salon.id,
      channel: parsed.channel,
      provider: connection.provider,
      externalAccountId: connection.external_account_id,
    },
    identity.external_user_id,
    agentOutcome.replyText,
  );

  const outboundMsg = insertOutboundMessage({
    conversationId: conversation.id,
    salonId: salon.id,
    channel: parsed.channel,
    customerId: customer.id,
    senderType: 'bot',
    text: agentOutcome.replyText,
    externalMessageId: sendResult.externalMessageId,
    toolSummary: agentOutcome.toolSummary,
    providerStatus: sendResult.providerStatus,
  });

  return {
    status: 200,
    body: {
      ok: true,
      replied: true,
      handedOff: agentOutcome.handedOff,
      isNewCustomer: isNew,
      mockedOutbound: sendResult.mocked,
      conversationId: conversation.id,
      envelope,
      outboundMessage: outboundMsg,
    },
  };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean((process.env['GEMINI_API_KEY'] || '').trim()),
      activeChannels: listAllChannelDescriptors()
        .filter((c) => c.status === 'active')
        .map((c) => c.channel),
    });
  });

  app.get('/api/schema/postgres', (_req: Request, res: Response) => {
    res.json({ ddl: OMNICHANNEL_POSTGRES_DDL });
  });

  /**
   * Public provider webhook endpoint — dispatches through the ChannelAdapter registry.
   * Only `whatsapp` is active today.
   */
  app.post('/api/channels/:channel/webhook', async (req: Request, res: Response) => {
    const channel = String(req.params['channel'] || '').toLowerCase() as ChannelType;
    const adapter = getChannelAdapter(channel);
    if (!adapter) {
      res.status(404).json({ error: `Channel adapter '${channel}' is not active.` });
      return;
    }

    const expectedSecret = (process.env['WEBHOOK_SECRET'] || '').trim();
    if (expectedSecret) {
      const ok = adapter.verifyWebhookSecret(req.headers, expectedSecret);
      if (!ok) {
        res.status(401).json({ error: 'Invalid webhook secret.' });
        return;
      }
    }

    const result = await processAdapterInbound({ channel, payload: req.body });
    res.status(result.status).json(result.body);
  });

  /**
   * Preview simulator: wraps user text into a realistic Meta WhatsApp Cloud API webhook payload
   * and feeds it through the EXACT same adapter -> normalize -> dedup -> identity -> agent pipeline.
   */
  app.post('/api/channels/whatsapp/simulate', async (req: Request, res: Response) => {
    const salonId = Number(req.body?.salonId || 1);
    const senderPhone = String(req.body?.senderPhone || '').replace(/[^\d]/g, '') || '9779805551234';
    const senderName = String(req.body?.senderName || 'Guest').trim() || 'Guest';
    const text = String(req.body?.text || '').trim();
    const customMessageId = String(req.body?.messageId || '').trim();

    if (!text) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    const connection = getConnectionForSalon(salonId, 'whatsapp');
    if (!connection) {
      res.status(404).json({ error: `No WhatsApp connection configured for salon ${salonId}.` });
      return;
    }

    const messageId = customMessageId || `wamid.sim.${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;

    const metaWebhookPayload = {
      object: 'whatsapp_business_account',
      entry: [
        {
          changes: [
            {
              value: {
                metadata: { phone_number_id: connection.external_account_id },
                contacts: [{ profile: { name: senderName }, wa_id: senderPhone }],
                messages: [
                  {
                    from: senderPhone,
                    id: messageId,
                    timestamp: String(Math.floor(Date.now() / 1000)),
                    type: 'text',
                    text: { body: text },
                  },
                ],
              },
            },
          ],
        },
      ],
    };

    const result = await processAdapterInbound({ channel: 'whatsapp', payload: metaWebhookPayload });
    res.status(result.status).json({
      ...result.body,
      simulatedRawPayload: metaWebhookPayload,
    });
  });

  app.get('/api/channels/status', (req: Request, res: Response) => {
    const salonId = req.query['salonId'] ? Number(req.query['salonId']) : undefined;
    res.json({
      adapters: listAllChannelDescriptors(),
      connections: listConnections(salonId),
      webhookEndpoint: '/api/channels/whatsapp/webhook',
      geminiConfigured: Boolean((process.env['GEMINI_API_KEY'] || '').trim()),
    });
  });

  app.get('/api/salons', (_req: Request, res: Response) => {
    res.json({ salons: listSalons() });
  });

  // Register static /summary route BEFORE parameterized /api/salons/:id routes
  app.get('/api/salons/summary', (_req: Request, res: Response) => {
    res.json({ branches: listBranchSummaries() });
  });

  app.post('/api/salons', (req: Request, res: Response) => {
    const name = String(req.body?.name || '').trim();
    if (!name) {
      res.status(400).json({ error: 'Branch name is required.' });
      return;
    }
    const allowedOwnership = new Set([
      'poli_flagship',
      'poli_managed',
      'poli_partner_franchise',
      'saas_independent',
    ]);
    const rawOwnership = String(req.body?.ownership_type || 'poli_managed');
    const branch = createSalonBranch({
      name,
      city: String(req.body?.city || 'Kathmandu'),
      area: String(req.body?.area || 'Main Street'),
      org_id: typeof req.body?.org_id === 'string' ? req.body.org_id : undefined,
      ownership_type: (allowedOwnership.has(rawOwnership)
        ? rawOwnership
        : 'poli_managed') as 'poli_flagship' | 'poli_managed' | 'poli_partner_franchise' | 'saas_independent',
      timezone: typeof req.body?.timezone === 'string' ? req.body.timezone : undefined,
      currency_code: typeof req.body?.currency_code === 'string' ? req.body.currency_code : undefined,
      default_locale: req.body?.default_locale === 'ne' ? 'ne' : 'en',
      business_hours_open:
        typeof req.body?.business_hours_open === 'string' ? req.body.business_hours_open : undefined,
      business_hours_close:
        typeof req.body?.business_hours_close === 'string' ? req.body.business_hours_close : undefined,
    });
    res.status(201).json({ ok: true, salon: branch });
  });

  app.patch('/api/salons/:id', (req: Request, res: Response) => {
    const salonId = Number(req.params['id']);
    if (!Number.isInteger(salonId) || salonId <= 0) {
      res.status(400).json({ error: 'Invalid branch ID.' });
      return;
    }
    const patch: Record<string, unknown> = {};
    if (typeof req.body?.name === 'string' && req.body.name.trim()) patch['name'] = req.body.name;
    if (typeof req.body?.city === 'string') patch['city'] = req.body.city;
    if (typeof req.body?.area === 'string') patch['area'] = req.body.area;
    if (
      typeof req.body?.ownership_type === 'string' &&
      ['poli_flagship', 'poli_managed', 'poli_partner_franchise', 'saas_independent'].includes(
        req.body.ownership_type,
      )
    ) {
      patch['ownership_type'] = req.body.ownership_type;
    }
    if (typeof req.body?.timezone === 'string') patch['timezone'] = req.body.timezone;
    if (typeof req.body?.currency_code === 'string') patch['currency_code'] = req.body.currency_code;
    if (req.body?.default_locale === 'en' || req.body?.default_locale === 'ne') {
      patch['default_locale'] = req.body.default_locale;
    }
    if (typeof req.body?.business_hours_open === 'string') {
      patch['business_hours_open'] = req.body.business_hours_open;
    }
    if (typeof req.body?.business_hours_close === 'string') {
      patch['business_hours_close'] = req.body.business_hours_close;
    }
    if (typeof req.body?.bot_enabled === 'boolean') {
      patch['bot_enabled'] = req.body.bot_enabled;
    }
    const updated = updateSalonBranch(salonId, patch);
    if (!updated) {
      res.status(404).json({ error: 'Branch not found.' });
      return;
    }
    res.json({ ok: true, salon: updated });
  });

  app.patch('/api/salons/:id/bot', (req: Request, res: Response) => {
    const salonId = Number(req.params['id']);
    const botEnabled = Boolean(req.body?.botEnabled);
    const updated = updateSalonBotEnabled(salonId, botEnabled);
    if (!updated) {
      res.status(404).json({ error: 'Salon not found.' });
      return;
    }
    res.json({ salon: updated });
  });

  // Dual-screen POS customer display HTTP relay (works across devices on LAN/Wi-Fi)
  app.get('/api/pos-display/:branchId', (req: Request, res: Response) => {
    const branchId = Number(req.params['branchId']);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      res.status(400).json({ error: 'Invalid branchId.' });
      return;
    }
    const salon = getSalonById(branchId);
    const snapshot = getPosDisplayState(
      branchId,
      salon?.name || `Branch #${branchId}`,
      salon?.currency_code || 'NPR',
    );
    res.json({ snapshot });
  });

  app.put('/api/pos-display/:branchId', (req: Request, res: Response) => {
    const branchId = Number(req.params['branchId']);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      res.status(400).json({ error: 'Invalid branchId.' });
      return;
    }
    const salon = getSalonById(branchId);
    const body = (req.body || {}) as Partial<PosDisplaySnapshot>;
    const allowedStates = new Set(['idle', 'checkout', 'tip', 'awaiting_payment', 'paid']);
    const allowedPayments = new Set(['Fonepay QR', 'eSewa', 'Card', 'Cash']);

    const patch: Partial<PosDisplaySnapshot> = {
      branchName: typeof body.branchName === 'string' && body.branchName.trim()
        ? body.branchName.trim()
        : salon?.name || `Branch #${branchId}`,
      currencyCode: typeof body.currencyCode === 'string' && body.currencyCode.trim()
        ? body.currencyCode.trim().toUpperCase()
        : salon?.currency_code || 'NPR',
    };
    if (body.screenState && allowedStates.has(body.screenState)) patch.screenState = body.screenState;
    if (typeof body.customerName === 'string') patch.customerName = body.customerName.trim() || 'Guest';
    if (Array.isArray(body.lines)) patch.lines = body.lines;
    if (typeof body.subtotal === 'number') patch.subtotal = Math.max(0, body.subtotal);
    if (typeof body.discountAmount === 'number') patch.discountAmount = Math.max(0, body.discountAmount);
    if (typeof body.taxAmount === 'number') patch.taxAmount = Math.max(0, body.taxAmount);
    if (typeof body.tipPercent === 'number') patch.tipPercent = Math.max(0, Math.min(30, body.tipPercent));
    if (typeof body.tipAmount === 'number') patch.tipAmount = Math.max(0, body.tipAmount);
    if (typeof body.total === 'number') patch.total = Math.max(0, body.total);
    if (body.paymentMethod && allowedPayments.has(body.paymentMethod)) patch.paymentMethod = body.paymentMethod;
    if (typeof body.qrPayload === 'string') patch.qrPayload = body.qrPayload;
    if (body.receiptNumber === null || typeof body.receiptNumber === 'string') {
      patch.receiptNumber = body.receiptNumber;
    }
    if (body.receiptContact === null || typeof body.receiptContact === 'string') {
      patch.receiptContact = body.receiptContact;
    }

    const snapshot = updatePosDisplayState(branchId, patch);
    res.json({ ok: true, snapshot });
  });

  app.post('/api/pos-display/:branchId/tip', (req: Request, res: Response) => {
    const branchId = Number(req.params['branchId']);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      res.status(400).json({ error: 'Invalid branchId.' });
      return;
    }
    const tipPercent = Number(req.body?.tipPercent);
    if (!Number.isFinite(tipPercent)) {
      res.status(400).json({ error: 'Valid tipPercent is required.' });
      return;
    }
    const snapshot = applyCustomerTip(branchId, tipPercent);
    res.json({ ok: true, snapshot });
  });

  app.post('/api/pos-display/:branchId/receipt', (req: Request, res: Response) => {
    const branchId = Number(req.params['branchId']);
    if (!Number.isInteger(branchId) || branchId <= 0) {
      res.status(400).json({ error: 'Invalid branchId.' });
      return;
    }
    const contact = String(req.body?.contact || '').trim();
    if (!contact) {
      res.status(400).json({ error: 'Phone or email is required.' });
      return;
    }
    const snapshot = saveCustomerReceiptContact(branchId, contact);
    res.json({ ok: true, snapshot });
  });

  app.get('/api/inbox/conversations', (req: Request, res: Response) => {
    const salonId = req.query['salonId'] ? Number(req.query['salonId']) : undefined;
    const channelRaw = String(req.query['channel'] || 'all');
    const statusRaw = String(req.query['status'] || 'all');
    const query = String(req.query['q'] || '');

    const conversations = listEnrichedConversations({
      salonId,
      channel: channelRaw as ChannelType | 'all',
      status: statusRaw as 'all' | 'active' | 'handoff_open',
      query,
    });
    res.json({ conversations });
  });

  app.get('/api/inbox/conversations/:id/messages', (req: Request, res: Response) => {
    const conversationId = Number(req.params['id']);
    const conversation = getConversationById(conversationId);
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    const messages = getMessagesForConversation(conversationId);
    const bookings = listBookingsForSalon(conversation.salon_id, conversation.customer_id);
    const staff = listStaffForSalon(conversation.salon_id);
    res.json({ conversation, messages, bookings, staff });
  });

  app.post('/api/inbox/conversations/:id/handoff', (req: Request, res: Response) => {
    const conversationId = Number(req.params['id']);
    const pausedByStaff = Boolean(req.body?.pausedByStaff);
    const reason = typeof req.body?.reason === 'string' ? req.body.reason : null;
    const assignedStaffId =
      req.body?.assignedStaffId !== undefined ? Number(req.body.assignedStaffId) || null : undefined;

    const updated = setConversationHandoff({
      conversationId,
      pausedByStaff,
      reason,
      assignedStaffId,
    });
    if (!updated) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }
    res.json({ conversation: getConversationById(conversationId) });
  });

  app.post('/api/inbox/conversations/:id/reply', async (req: Request, res: Response) => {
    const conversationId = Number(req.params['id']);
    const text = String(req.body?.text || '').trim();
    if (!text) {
      res.status(400).json({ error: 'Reply text is required.' });
      return;
    }

    const conversation = getConversationById(conversationId);
    if (!conversation) {
      res.status(404).json({ error: 'Conversation not found.' });
      return;
    }

    const adapter = getChannelAdapter(conversation.channel);
    const connection = getConnectionForSalon(conversation.salon_id, conversation.channel);
    if (!adapter || !connection) {
      res.status(503).json({ error: `No active adapter for channel ${conversation.channel}.` });
      return;
    }

    // Replying as staff automatically pauses the AI agent for this thread.
    if (!conversation.paused_by_staff) {
      setConversationHandoff({
        conversationId,
        pausedByStaff: true,
        reason: 'Staff replied directly from Unified Inbox',
      });
    }

    const sendResult = await adapter.sendOutbound(
      {
        salonId: conversation.salon_id,
        channel: conversation.channel,
        provider: connection.provider,
        externalAccountId: connection.external_account_id,
      },
      conversation.identity.external_user_id,
      text,
    );

    const message = insertOutboundMessage({
      conversationId,
      salonId: conversation.salon_id,
      channel: conversation.channel,
      customerId: conversation.customer_id,
      senderType: 'staff',
      text,
      externalMessageId: sendResult.externalMessageId,
      providerStatus: sendResult.providerStatus,
    });

    res.json({
      ok: true,
      mockedOutbound: sendResult.mocked,
      message,
      conversation: getConversationById(conversationId),
    });
  });

  app.post('/api/inbox/messages/:id/translate', async (req: Request, res: Response) => {
    const messageId = Number(req.params['id']);
    const text = String(req.body?.text || '').trim();
    const targetLocale = req.body?.targetLocale === 'ne' ? 'ne' : 'en';
    if (!text) {
      res.status(400).json({ error: 'Message text is required.' });
      return;
    }

    try {
      const translatedText = await translateMessageText({ text, targetLocale });
      const saved = saveMessageTranslation(messageId, translatedText, targetLocale);
      res.json({ ok: true, translatedText, targetLocale, message: saved });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'Translation failed.',
      });
    }
  });

  app.get('/api/inbox/bookings', (req: Request, res: Response) => {
    const salonId = Number(req.query['salonId'] || 1);
    const salon = getSalonById(salonId);
    res.json({
      salon,
      bookings: listBookingsForSalon(salonId),
      services: listServicesForSalon(salonId),
    });
  });

  app.get('/api/services/catalog', (req: Request, res: Response) => {
    const salonId = Number(req.query['salonId'] || 1);
    res.json({
      salon: getSalonById(salonId),
      categories: listServiceCategoriesForSalon(salonId),
      services: listServicesForSalon(salonId),
    });
  });

  app.post('/api/services/categories', (req: Request, res: Response) => {
    const salonId = Number(req.body?.salonId || 1);
    const name = String(req.body?.name || '').trim();
    const imageUrl = typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined;
    if (!name) {
      res.status(400).json({ error: 'Category name is required.' });
      return;
    }
    const category = createServiceCategory({ salonId, name, imageUrl });
    res.json({ ok: true, category });
  });

  app.delete('/api/services/categories/:id', (req: Request, res: Response) => {
    const deleted = deleteServiceCategory(Number(req.params['id']));
    if (!deleted) {
      res.status(404).json({ error: 'Category not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/services/items', (req: Request, res: Response) => {
    const salonId = Number(req.body?.salonId || 1);
    const categoryId = Number(req.body?.categoryId);
    const name = String(req.body?.name || '').trim();
    if (!name || !categoryId) {
      res.status(400).json({ error: 'Service name and category are required.' });
      return;
    }
    const service = createServiceOffering({
      salonId,
      categoryId,
      name,
      description: typeof req.body?.description === 'string' ? req.body.description : '',
      priceAmount: Number(req.body?.priceAmount) || 0,
      durationMin: Number(req.body?.durationMin) || 60,
      imageUrl: typeof req.body?.imageUrl === 'string' ? req.body.imageUrl : undefined,
    });
    res.json({ ok: true, service });
  });

  app.delete('/api/services/items/:id', (req: Request, res: Response) => {
    const deleted = deleteServiceOffering(Number(req.params['id']));
    if (!deleted) {
      res.status(404).json({ error: 'Service not found.' });
      return;
    }
    res.json({ ok: true });
  });

  app.post('/api/services/import-menu', async (req: Request, res: Response) => {
    const salonId = Number(req.body?.salonId || 1);
    const salon = getSalonById(salonId);
    if (!salon) {
      res.status(404).json({ error: 'Salon not found.' });
      return;
    }
    const files = Array.isArray(req.body?.files) ? (req.body.files as UploadedMenuFile[]) : [];
    if (files.length === 0) {
      res.status(400).json({ error: 'Upload at least one menu file (PDF, image, CSV, or TXT).' });
      return;
    }

    try {
      const parsed = await parseMenuFilesWithAI({
        files,
        currencyCode: salon.currency_code,
      });
      const result = importParsedMenuNonDestructive(salonId, parsed);
      res.json({
        ok: true,
        ...result,
        categories: listServiceCategoriesForSalon(salonId),
        services: listServicesForSalon(salonId),
      });
    } catch (err) {
      res.status(502).json({
        error: err instanceof Error ? err.message : 'AI menu import failed.',
      });
    }
  });

  app.get('/api/inbox/customers', (req: Request, res: Response) => {
    const salonId = Number(req.query['salonId'] || 1);
    res.json({
      customers: listCustomersForSalon(salonId),
      identities: listIdentitiesForSalon(salonId),
      mergeAudits: listMergeAudits(salonId),
    });
  });

  app.post('/api/inbox/customers/merge/otp-request', (req: Request, res: Response) => {
    const salonId = Number(req.body?.salonId || 1);
    const sourceCustomerId = Number(req.body?.sourceCustomerId);
    const targetCustomerId = Number(req.body?.targetCustomerId);
    const result = requestCustomerMergeOtp({ salonId, sourceCustomerId, targetCustomerId });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    // Note: in production, `code` is delivered out-of-band via SMS/email/verified WhatsApp.
    // Returned here solely as `previewCode` so the preview UI can test the OTP flow end-to-end.
    res.json({
      ok: true,
      challengeId: result.challengeId,
      contactHint: result.contactHint,
      expiresAt: result.expiresAt,
      previewCode: result.code,
    });
  });

  app.post('/api/inbox/customers/merge/otp-verify', (req: Request, res: Response) => {
    const challengeId = String(req.body?.challengeId || '');
    const code = String(req.body?.code || '');
    const staffName = String(req.body?.staffName || 'Self-serve OTP');
    const result = verifyOtpAndMergeCustomers({ challengeId, code, staffName });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, audit: result.audit });
  });

  app.post('/api/inbox/customers/merge/staff-verify', (req: Request, res: Response) => {
    const salonId = Number(req.body?.salonId || 1);
    const sourceCustomerId = Number(req.body?.sourceCustomerId);
    const targetCustomerId = Number(req.body?.targetCustomerId);
    const staffName = String(req.body?.staffName || 'Studio Manager');
    const reason = String(req.body?.reason || '');
    const result = staffVerifiedMergeCustomers({
      salonId,
      sourceCustomerId,
      targetCustomerId,
      staffName,
      reason,
    });
    if (!result.ok) {
      res.status(400).json({ error: result.error });
      return;
    }
    res.json({ ok: true, audit: result.audit });
  });

  app.post('/api/preview/reset', (_req: Request, res: Response) => {
    resetStoreToSeed();
    res.json({ ok: true });
  });

  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd = process.env['NODE_ENV'] === 'production' && fs.existsSync(distDir);

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, HOST, () => {
    console.log(`Poli Omnichannel server running on http://${HOST}:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Poli Omnichannel server:', err);
  process.exit(1);
});
