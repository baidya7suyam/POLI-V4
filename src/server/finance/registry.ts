import crypto from 'node:crypto';
import {
  fonepayDynamicQrAdapter,
  globalImeLendingAdapter,
  nepalInsurerSandboxAdapter,
  nepalPayQrAdapter,
  PLANNED_FINANCE_ADAPTERS,
  sftpPortalFallbackAdapter,
} from './sandboxAdapters.ts';
import type {
  ConsentGrantRecord,
  FinanceAdapterDescriptor,
  InsuranceAdapterId,
  InsurancePartnerAdapter,
  LendingAdapterId,
  LendingPartnerAdapter,
  PaymentRailAdapter,
  PaymentRailId,
  SandboxLoanRecord,
  SandboxLoanStatus,
  WebhookEventLog,
} from './types.ts';

// Ephemeral per-process sandbox signing key (never hardcoded in source).
const SANDBOX_WEBHOOK_SECRET =
  (process.env['FINANCE_SANDBOX_WEBHOOK_SECRET'] || '').trim() ||
  crypto.randomBytes(24).toString('hex');

const paymentAdapters = new Map<PaymentRailId, PaymentRailAdapter>([
  ['fonepay_dynamic_qr', fonepayDynamicQrAdapter],
  ['nepalpay_npi_qr', nepalPayQrAdapter],
]);

const lendingAdapters = new Map<LendingAdapterId, LendingPartnerAdapter>([
  ['global_ime_sandbox', globalImeLendingAdapter],
  ['sftp_portal_fallback', sftpPortalFallbackAdapter],
]);

const insuranceAdapters = new Map<InsuranceAdapterId, InsurancePartnerAdapter>([
  ['nepal_insurer_sandbox', nepalInsurerSandboxAdapter],
]);

const webhookLogs: WebhookEventLog[] = [];
const consentGrants: ConsentGrantRecord[] = [];
const sandboxLoans = new Map<string, SandboxLoanRecord>();

export function getSandboxWebhookSecret(): string {
  return SANDBOX_WEBHOOK_SECRET;
}

export function getPaymentAdapter(id: string): PaymentRailAdapter | undefined {
  return paymentAdapters.get(id as PaymentRailId);
}

export function getLendingAdapter(id: string): LendingPartnerAdapter | undefined {
  return lendingAdapters.get(id as LendingAdapterId);
}

export function getInsuranceAdapter(id: string): InsurancePartnerAdapter | undefined {
  return insuranceAdapters.get(id as InsuranceAdapterId);
}

export function listAllFinanceAdapters(): FinanceAdapterDescriptor[] {
  const active: FinanceAdapterDescriptor[] = [
    ...Array.from(paymentAdapters.values()).map((a) => a.descriptor),
    ...Array.from(lendingAdapters.values()).map((a) => a.descriptor),
    ...Array.from(insuranceAdapters.values()).map((a) => a.descriptor),
  ];
  return [...active, ...PLANNED_FINANCE_ADAPTERS];
}

export function recordWebhookEvent(entry: Omit<WebhookEventLog, 'id' | 'receivedAt'>): WebhookEventLog {
  const saved: WebhookEventLog = {
    ...entry,
    id: `wh-${crypto.randomUUID().slice(0, 8)}`,
    receivedAt: new Date().toISOString(),
  };
  webhookLogs.unshift(saved);
  if (webhookLogs.length > 40) webhookLogs.length = 40;
  return saved;
}

export function listWebhookEvents(): WebhookEventLog[] {
  return webhookLogs;
}

export function createConsentGrant(params: {
  adapterId: string;
  partnerName: string;
  studioName: string;
  panNumber: string;
  purpose: string;
  sharedFields: string[];
}): ConsentGrantRecord {
  const record: ConsentGrantRecord = {
    id: `CNS-${Math.floor(100000 + Math.random() * 899999)}`,
    adapterId: params.adapterId,
    partnerName: params.partnerName,
    studioName: params.studioName,
    panNumber: params.panNumber,
    purpose: params.purpose,
    sharedFields: params.sharedFields,
    status: 'active',
    grantedAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000).toISOString(),
  };
  consentGrants.unshift(record);
  if (consentGrants.length > 30) consentGrants.length = 30;
  return record;
}

export function revokeConsentGrant(consentId: string): ConsentGrantRecord | null {
  const target = consentGrants.find((c) => c.id === consentId);
  if (!target) return null;
  target.status = 'revoked';
  target.revokedAt = new Date().toISOString();
  return target;
}

export function listConsentGrants(): ConsentGrantRecord[] {
  return consentGrants;
}

export function saveSandboxLoan(record: SandboxLoanRecord): SandboxLoanRecord {
  sandboxLoans.set(record.refCode, record);
  return record;
}

export function listSandboxLoans(): SandboxLoanRecord[] {
  return Array.from(sandboxLoans.values()).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  );
}

const LOAN_FLOW: SandboxLoanStatus[] = ['submitted', 'under_review', 'pre_approved', 'disbursed'];

export function advanceSandboxLoanStatus(
  refCode: string,
  targetStatus?: SandboxLoanStatus,
): SandboxLoanRecord | null {
  const loan = sandboxLoans.get(refCode);
  if (!loan) return null;
  if (targetStatus && LOAN_FLOW.includes(targetStatus)) {
    loan.status = targetStatus;
  } else {
    const idx = LOAN_FLOW.indexOf(loan.status);
    loan.status = LOAN_FLOW[Math.min(LOAN_FLOW.length - 1, idx + 1)];
  }
  loan.updatedAt = new Date().toISOString();
  return loan;
}

export function signSandboxWebhookPayload(payloadStr: string): string {
  return crypto
    .createHmac('sha512', SANDBOX_WEBHOOK_SECRET)
    .update(payloadStr, 'utf8')
    .digest('hex');
}
