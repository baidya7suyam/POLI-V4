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
import {
  advanceSandboxLoanStatus,
  createConsentGrant,
  getInsuranceAdapter,
  getLendingAdapter,
  getPaymentAdapter,
  getSandboxWebhookSecret,
  listAllFinanceAdapters,
  listConsentGrants,
  listSandboxLoans,
  listWebhookEvents,
  recordWebhookEvent,
  revokeConsentGrant,
  saveSandboxLoan,
  signSandboxWebhookPayload,
} from './src/server/finance/registry.ts';
import type {
  InsuranceAdapterId,
  LendingAdapterId,
  MerchantScorecard,
  PaymentRailId,
  SandboxLoanStatus,
} from './src/server/finance/types.ts';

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

  // Bank-agnostic Finance, Dynamic QR, Digital Lending (LOS), BNPL & Insurance Sandbox API
  app.get('/api/finance/adapters', (_req: Request, res: Response) => {
    res.json({
      adapters: listAllFinanceAdapters(),
      webhookEvents: listWebhookEvents(),
      consents: listConsentGrants(),
      sandboxLoans: listSandboxLoans(),
      sandboxMode: true,
    });
  });

  app.post('/api/finance/qr/create', (req: Request, res: Response) => {
    const railId = String(req.body?.railId || 'fonepay_dynamic_qr') as PaymentRailId;
    const adapter = getPaymentAdapter(railId);
    if (!adapter) {
      res.status(404).json({ error: `Payment rail adapter '${railId}' is not active in sandbox.` });
      return;
    }
    const amountNpr = Number(req.body?.amountNpr);
    if (!Number.isFinite(amountNpr) || amountNpr <= 0) {
      res.status(400).json({ error: 'Enter a valid positive NPR amount.' });
      return;
    }
    const branchId = Math.max(1, Number(req.body?.branchId) || 1);
    const invoiceRef = String(req.body?.invoiceRef || `INV-${Date.now().toString().slice(-6)}`).trim();
    const remarks = String(req.body?.remarks || `Branch ${branchId} Dynamic QR`).trim();
    const qr = adapter.createDynamicQr(
      { railId, branchId, amountNpr, invoiceRef, remarks },
      getSandboxWebhookSecret(),
    );
    res.json({ ok: true, qr });
  });

  app.post('/api/finance/qr/simulate-webhook', (req: Request, res: Response) => {
    const railId = String(req.body?.railId || 'fonepay_dynamic_qr') as PaymentRailId;
    const adapter = getPaymentAdapter(railId);
    if (!adapter) {
      res.status(404).json({ error: `Payment rail adapter '${railId}' is not active.` });
      return;
    }
    const prn = String(req.body?.prn || '').trim();
    const amountNpr = Number(req.body?.amountNpr);
    if (!prn || !Number.isFinite(amountNpr) || amountNpr <= 0) {
      res.status(400).json({ error: 'PRN and positive amountNpr are required.' });
      return;
    }
    const tamper = Boolean(req.body?.tamperSignature);
    const bodyObj = {
      event: 'payment.settled',
      railId,
      prn,
      amountNpr: Math.round(amountNpr),
      currency: 'NPR',
      gatewayTraceId: `TRC-${crypto.randomUUID().slice(0, 10).toUpperCase()}`,
      settledAt: new Date().toISOString(),
    };
    const bodyStr = JSON.stringify(bodyObj);
    const realSig = signSandboxWebhookPayload(bodyStr);
    const providedSig = tamper ? `${realSig.slice(0, 12)}deadbeef${realSig.slice(20)}` : realSig;
    const valid = adapter.verifyWebhookSignature(bodyStr, providedSig, getSandboxWebhookSecret());

    const logged = recordWebhookEvent({
      domain: 'payment',
      adapterId: railId,
      eventType: valid ? 'payment.settled' : 'payment.signature_rejected',
      refCode: prn,
      signatureValid: valid,
      signatureAlg: 'HMAC-SHA512',
      httpStatus: valid ? 200 : 401,
      summary: valid
        ? `Verified NPR ${Math.round(amountNpr).toLocaleString()} settlement for ${prn}`
        : `Rejected tampered webhook signature for ${prn}`,
      payload: bodyObj,
    });

    res.status(valid ? 200 : 401).json({ ok: valid, signatureValid: valid, event: logged });
  });

  app.post('/api/finance/loans/eligibility', (req: Request, res: Response) => {
    const adapterId = String(req.body?.adapterId || 'global_ime_sandbox') as LendingAdapterId;
    const adapter = getLendingAdapter(adapterId);
    if (!adapter) {
      res.status(404).json({ error: `Lending adapter '${adapterId}' is not active in sandbox.` });
      return;
    }
    const scorecard: MerchantScorecard = {
      studioName: String(req.body?.studioName || 'POLI Studio').trim(),
      panNumber: String(req.body?.panNumber || '').trim(),
      verifiedMonthlyRevenueNpr: Math.max(0, Number(req.body?.verifiedMonthlyRevenueNpr) || 0),
      activeInvoicesCount: Math.max(0, Number(req.body?.activeInvoicesCount) || 0),
      vatCollectedNpr: Math.max(0, Number(req.body?.vatCollectedNpr) || 0),
      membershipsMrrNpr: Math.max(0, Number(req.body?.membershipsMrrNpr) || 0),
      activeMembersCount: Math.max(0, Number(req.body?.activeMembersCount) || 0),
      completedVisitsCount: Math.max(0, Number(req.body?.completedVisitsCount) || 0),
      qrToCashRatioPct: Math.min(100, Math.max(0, Number(req.body?.qrToCashRatioPct) || 64)),
      signedConsentsCount: Math.max(0, Number(req.body?.signedConsentsCount) || 0),
      branchCount: Math.max(1, Number(req.body?.branchCount) || 1),
    };
    const result = adapter.evaluateEligibility(scorecard);
    res.json({ ok: true, eligibility: result });
  });

  app.post('/api/finance/loans/apply', (req: Request, res: Response) => {
    const adapterId = String(req.body?.adapterId || 'global_ime_sandbox') as LendingAdapterId;
    const adapter = getLendingAdapter(adapterId);
    if (!adapter) {
      res.status(404).json({ error: `Lending adapter '${adapterId}' is not active.` });
      return;
    }
    const requestedAmountNpr = Number(req.body?.requestedAmountNpr);
    const tenureMonths = Math.max(3, Math.min(60, Number(req.body?.tenureMonths) || 12));
    const bankRatePct = Number(req.body?.bankRatePct) || 9.0;
    const poliShareRatePct = Number(req.body?.poliShareRatePct) || 2.5;
    if (!Number.isFinite(requestedAmountNpr) || requestedAmountNpr < 10_000) {
      res.status(400).json({ error: 'Minimum sandbox loan request is NPR 10,000.' });
      return;
    }

    const studioName = String(req.body?.studioName || 'POLI Studio').trim();
    const panNumber = String(req.body?.panNumber || '').trim();
    const refCode =
      String(req.body?.refCode || '').trim() ||
      `GIME-POLI-${Math.floor(1000 + Math.random() * 9000)}`;

    const consent = createConsentGrant({
      adapterId,
      partnerName: adapter.descriptor.displayName,
      studioName,
      panNumber,
      purpose: 'MSME Digital Working Capital Underwriting (NRB Guidelines)',
      sharedFields: [
        'verified_monthly_revenue_npr',
        'ird_invoice_count_and_vat',
        'qr_to_cash_ratio_pct',
        'repeat_membership_mrr',
        'studio_pan_number',
      ],
    });

    const schedule = adapter.buildRepaymentSchedule(
      requestedAmountNpr,
      bankRatePct + poliShareRatePct,
      tenureMonths,
    );
    const now = new Date().toISOString();
    const record = saveSandboxLoan({
      refCode,
      adapterId,
      partnerName: adapter.descriptor.displayName,
      studioName,
      applicantName: String(req.body?.applicantName || 'Studio Owner').trim(),
      contactPhone: String(req.body?.contactPhone || '').trim(),
      panNumber,
      requestedAmountNpr: Math.round(requestedAmountNpr),
      tenureMonths,
      bankRatePct,
      poliShareRatePct,
      monthlyEmiNpr: schedule[0]?.emiNpr ?? 0,
      status: 'submitted',
      consentId: consent.id,
      schedule,
      createdAt: now,
      updatedAt: now,
    });

    recordWebhookEvent({
      domain: 'lending',
      adapterId,
      eventType: 'loan.application_received',
      refCode,
      signatureValid: true,
      signatureAlg: 'OAuth2+HMAC-SHA512',
      httpStatus: 201,
      summary: `${adapter.descriptor.displayName} received ${refCode} (NPR ${Math.round(requestedAmountNpr).toLocaleString()}, Consent ${consent.id})`,
      payload: { refCode, consentId: consent.id, requestedAmountNpr: record.requestedAmountNpr, tenureMonths },
    });

    res.status(201).json({ ok: true, loan: record, consent });
  });

  app.post('/api/finance/loans/:refCode/webhook-advance', (req: Request, res: Response) => {
    const refCode = String(req.params['refCode'] || '').trim();
    const targetStatus = typeof req.body?.status === 'string'
      ? (req.body.status as SandboxLoanStatus)
      : undefined;
    const updated = advanceSandboxLoanStatus(refCode, targetStatus);
    if (!updated) {
      res.status(404).json({ error: 'Sandbox loan record not found.' });
      return;
    }
    const event = recordWebhookEvent({
      domain: 'lending',
      adapterId: updated.adapterId,
      eventType: `loan.${updated.status}`,
      refCode: updated.refCode,
      signatureValid: true,
      signatureAlg: 'HMAC-SHA512',
      httpStatus: 200,
      summary: `Bank webhook transitioned ${updated.refCode} → ${updated.status.replace('_', ' ')}`,
      payload: {
        refCode: updated.refCode,
        status: updated.status,
        monthlyEmiNpr: updated.monthlyEmiNpr,
        updatedAt: updated.updatedAt,
      },
    });
    res.json({ ok: true, loan: updated, event });
  });

  app.post('/api/finance/bnpl/quote', (req: Request, res: Response) => {
    const adapter = getLendingAdapter(String(req.body?.adapterId || 'global_ime_sandbox'));
    if (!adapter) {
      res.status(404).json({ error: 'Lending adapter not found.' });
      return;
    }
    const invoiceAmountNpr = Number(req.body?.invoiceAmountNpr);
    if (!Number.isFinite(invoiceAmountNpr) || invoiceAmountNpr < 1000) {
      res.status(400).json({ error: 'Minimum invoice amount for EMI/BNPL quote is NPR 1,000.' });
      return;
    }
    res.json({
      ok: true,
      invoiceAmountNpr: Math.round(invoiceAmountNpr),
      options: adapter.quoteClientBnpl(invoiceAmountNpr),
    });
  });

  app.post('/api/finance/insurance/quote', (req: Request, res: Response) => {
    const adapterId = String(req.body?.adapterId || 'nepal_insurer_sandbox') as InsuranceAdapterId;
    const adapter = getInsuranceAdapter(adapterId);
    if (!adapter) {
      res.status(404).json({ error: `Insurance adapter '${adapterId}' is not active.` });
      return;
    }
    const quote = adapter.createQuote({
      adapterId,
      studioName: String(req.body?.studioName || 'POLI Studio').trim(),
      panNumber: String(req.body?.panNumber || '').trim(),
      inventoryValueNpr: Math.max(0, Number(req.body?.inventoryValueNpr) || 0),
      signedConsentsCount: Math.max(0, Number(req.body?.signedConsentsCount) || 0),
      loanAmountNpr: Math.max(0, Number(req.body?.loanAmountNpr) || 0),
      headcount: Math.max(1, Number(req.body?.headcount) || 4),
    });
    recordWebhookEvent({
      domain: 'insurance',
      adapterId,
      eventType: 'insurance.quote_issued',
      refCode: quote.quoteRef,
      signatureValid: true,
      signatureAlg: 'mTLS+APIKey',
      httpStatus: 200,
      summary: `Issued embedded quote ${quote.quoteRef} · Annual premium NPR ${quote.totalAnnualPremiumNpr.toLocaleString()}`,
      payload: quote as unknown as Record<string, unknown>,
    });
    res.json({ ok: true, quote });
  });

  app.post('/api/finance/consents/:id/revoke', (req: Request, res: Response) => {
    const consentId = String(req.params['id'] || '').trim();
    const updated = revokeConsentGrant(consentId);
    if (!updated) {
      res.status(404).json({ error: 'Consent grant not found.' });
      return;
    }
    recordWebhookEvent({
      domain: 'lending',
      adapterId: updated.adapterId,
      eventType: 'consent.revoked',
      refCode: updated.id,
      signatureValid: true,
      signatureAlg: 'OAuth2-Revoke',
      httpStatus: 200,
      summary: `Owner revoked data-sharing consent ${updated.id} with ${updated.partnerName}`,
      payload: { consentId: updated.id, partnerName: updated.partnerName, revokedAt: updated.revokedAt },
    });
    res.json({ ok: true, consent: updated });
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
