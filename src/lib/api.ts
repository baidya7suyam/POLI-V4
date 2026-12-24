import type {
  ChannelAdapterMetadata,
  ChannelType,
  NormalizedInboundMessage,
} from '../server/channels/types.ts';
import type {
  ChannelConnection,
  ChannelIdentity,
  CustomerMergeAuditRecord,
  EnrichedBooking,
  EnrichedConversation,
  InboxMessageRecord,
  OmniCustomer,
  SalonOutlet,
  ServiceCategoryRecord,
  ServiceOffering,
  StaffMemberRecord,
} from '../server/inbox/types.ts';

export type {
  ChannelAdapterMetadata,
  ChannelConnection,
  ChannelIdentity,
  ChannelType,
  CustomerMergeAuditRecord,
  EnrichedBooking,
  EnrichedConversation,
  InboxMessageRecord,
  NormalizedInboundMessage,
  OmniCustomer,
  SalonOutlet,
  ServiceCategoryRecord,
  ServiceOffering,
  StaffMemberRecord,
};

import type {
  PosDisplayLine,
  PosDisplayScreenState,
  PosDisplaySnapshot,
} from '../server/pos/displayStore.ts';

export type {
  PosDisplayLine,
  PosDisplayScreenState,
  PosDisplaySnapshot,
};

export interface BranchSummary extends SalonOutlet {
  services_count: number;
  categories_count: number;
  bookings_count: number;
  staff_count: number;
  handoff_open_count: number;
  whatsapp_state: 'open' | 'connecting' | 'close';
  whatsapp_label: string;
}

export interface CustomerWithMeta extends OmniCustomer {
  identities: ChannelIdentity[];
  booking_count: number;
}

export interface IdentityWithMeta extends ChannelIdentity {
  customer_name: string;
  salon_name: string;
}

async function apiJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

export const api = {
  getSalons: () => apiJson<{ salons: SalonOutlet[] }>('/api/salons'),

  getBranchSummaries: () => apiJson<{ branches: BranchSummary[] }>('/api/salons/summary'),

  createBranch: (payload: {
    name: string;
    city: string;
    area: string;
    ownership_type?: SalonOutlet['ownership_type'];
    timezone?: string;
    currency_code?: string;
    default_locale?: 'en' | 'ne';
    business_hours_open?: string;
    business_hours_close?: string;
  }) =>
    apiJson<{ ok: boolean; salon: SalonOutlet }>('/api/salons', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  updateBranch: (
    salonId: number,
    payload: Partial<Omit<SalonOutlet, 'id' | 'org_id'>>,
  ) =>
    apiJson<{ ok: boolean; salon: SalonOutlet }>(`/api/salons/${salonId}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  toggleSalonBot: (salonId: number, botEnabled: boolean) =>
    apiJson<{ salon: SalonOutlet }>(`/api/salons/${salonId}/bot`, {
      method: 'PATCH',
      body: JSON.stringify({ botEnabled }),
    }),

  getPosDisplay: (branchId: number) =>
    apiJson<{ snapshot: PosDisplaySnapshot }>(`/api/pos-display/${branchId}`),

  updatePosDisplay: (branchId: number, payload: Partial<PosDisplaySnapshot>) =>
    apiJson<{ ok: boolean; snapshot: PosDisplaySnapshot }>(`/api/pos-display/${branchId}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  submitCustomerTip: (branchId: number, tipPercent: number) =>
    apiJson<{ ok: boolean; snapshot: PosDisplaySnapshot }>(`/api/pos-display/${branchId}/tip`, {
      method: 'POST',
      body: JSON.stringify({ tipPercent }),
    }),

  submitReceiptContact: (branchId: number, contact: string) =>
    apiJson<{ ok: boolean; snapshot: PosDisplaySnapshot }>(`/api/pos-display/${branchId}/receipt`, {
      method: 'POST',
      body: JSON.stringify({ contact }),
    }),

  getConversations: (params: {
    salonId: number;
    channel?: string;
    status?: string;
    q?: string;
  }) => {
    const qs = new URLSearchParams({
      salonId: String(params.salonId),
      channel: params.channel || 'all',
      status: params.status || 'all',
      q: params.q || '',
    });
    return apiJson<{ conversations: EnrichedConversation[] }>(
      `/api/inbox/conversations?${qs.toString()}`,
    );
  },

  getConversationDetail: (conversationId: number) =>
    apiJson<{
      conversation: EnrichedConversation;
      messages: InboxMessageRecord[];
      bookings: EnrichedBooking[];
      staff: StaffMemberRecord[];
    }>(`/api/inbox/conversations/${conversationId}/messages`),

  setHandoff: (
    conversationId: number,
    payload: { pausedByStaff: boolean; reason?: string; assignedStaffId?: number | null },
  ) =>
    apiJson<{ conversation: EnrichedConversation }>(
      `/api/inbox/conversations/${conversationId}/handoff`,
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  sendStaffReply: (conversationId: number, text: string) =>
    apiJson<{
      ok: boolean;
      mockedOutbound: boolean;
      message: InboxMessageRecord;
      conversation: EnrichedConversation;
    }>(`/api/inbox/conversations/${conversationId}/reply`, {
      method: 'POST',
      body: JSON.stringify({ text }),
    }),

  translateMessage: (messageId: number, text: string, targetLocale: 'en' | 'ne') =>
    apiJson<{ ok: boolean; translatedText: string; targetLocale: string; message: InboxMessageRecord }>(
      `/api/inbox/messages/${messageId}/translate`,
      {
        method: 'POST',
        body: JSON.stringify({ text, targetLocale }),
      },
    ),

  getBookings: (salonId: number) =>
    apiJson<{ salon: SalonOutlet; bookings: EnrichedBooking[]; services: ServiceOffering[] }>(
      `/api/inbox/bookings?salonId=${salonId}`,
    ),

  getServiceCatalog: (salonId: number) =>
    apiJson<{
      salon: SalonOutlet;
      categories: ServiceCategoryRecord[];
      services: ServiceOffering[];
    }>(`/api/services/catalog?salonId=${salonId}`),

  createServiceCategory: (payload: { salonId: number; name: string; imageUrl?: string }) =>
    apiJson<{ ok: boolean; category: ServiceCategoryRecord }>('/api/services/categories', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteServiceCategory: (categoryId: number) =>
    apiJson<{ ok: boolean }>(`/api/services/categories/${categoryId}`, { method: 'DELETE' }),

  createServiceItem: (payload: {
    salonId: number;
    categoryId: number;
    name: string;
    description?: string;
    priceAmount: number;
    durationMin: number;
    imageUrl?: string;
  }) =>
    apiJson<{ ok: boolean; service: ServiceOffering }>('/api/services/items', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  deleteServiceItem: (serviceId: number) =>
    apiJson<{ ok: boolean }>(`/api/services/items/${serviceId}`, { method: 'DELETE' }),

  importMenuFiles: (payload: {
    salonId: number;
    files: Array<{ name: string; mimeType: string; base64Data: string }>;
  }) =>
    apiJson<{
      ok: boolean;
      addedCategories: ServiceCategoryRecord[];
      addedServices: ServiceOffering[];
      skippedDuplicates: number;
      categories: ServiceCategoryRecord[];
      services: ServiceOffering[];
    }>('/api/services/import-menu', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  getCustomers: (salonId: number) =>
    apiJson<{
      customers: CustomerWithMeta[];
      identities: IdentityWithMeta[];
      mergeAudits: CustomerMergeAuditRecord[];
    }>(`/api/inbox/customers?salonId=${salonId}`),

  requestMergeOtp: (salonId: number, sourceCustomerId: number, targetCustomerId: number) =>
    apiJson<{
      ok: boolean;
      challengeId: string;
      contactHint: string;
      expiresAt: string;
      previewCode: string;
    }>('/api/inbox/customers/merge/otp-request', {
      method: 'POST',
      body: JSON.stringify({ salonId, sourceCustomerId, targetCustomerId }),
    }),

  verifyMergeOtp: (challengeId: string, code: string, staffName: string) =>
    apiJson<{ ok: boolean; audit: CustomerMergeAuditRecord }>(
      '/api/inbox/customers/merge/otp-verify',
      {
        method: 'POST',
        body: JSON.stringify({ challengeId, code, staffName }),
      },
    ),

  staffVerifyMerge: (payload: {
    salonId: number;
    sourceCustomerId: number;
    targetCustomerId: number;
    staffName: string;
    reason: string;
  }) =>
    apiJson<{ ok: boolean; audit: CustomerMergeAuditRecord }>(
      '/api/inbox/customers/merge/staff-verify',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  getChannelStatus: (salonId: number) =>
    apiJson<{
      adapters: ChannelAdapterMetadata[];
      connections: ChannelConnection[];
      webhookEndpoint: string;
      geminiConfigured: boolean;
    }>(`/api/channels/status?salonId=${salonId}`),

  getPostgresDdl: () => apiJson<{ ddl: string }>('/api/schema/postgres'),

  simulateWhatsApp: (payload: {
    salonId: number;
    senderPhone: string;
    senderName: string;
    text: string;
    messageId?: string;
  }) =>
    apiJson<{
      ok: boolean;
      replied?: boolean;
      duplicate?: boolean;
      paused?: boolean;
      handedOff?: boolean;
      isNewCustomer?: boolean;
      conversationId?: number;
      envelope?: NormalizedInboundMessage;
      simulatedRawPayload?: Record<string, unknown>;
      error?: string;
    }>('/api/channels/whatsapp/simulate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  resetPreview: () => apiJson<{ ok: boolean }>('/api/preview/reset', { method: 'POST' }),

  // Bank-agnostic Finance, Dynamic QR, Digital Lending & Insurance Sandbox
  getFinanceAdapters: () =>
    apiJson<{
      adapters: FinanceAdapterDescriptor[];
      webhookEvents: FinanceWebhookEvent[];
      consents: FinanceConsentGrant[];
      sandboxLoans: FinanceSandboxLoan[];
      sandboxMode: boolean;
    }>('/api/finance/adapters'),

  createDynamicQr: (payload: {
    railId: 'fonepay_dynamic_qr' | 'nepalpay_npi_qr';
    branchId: number;
    amountNpr: number;
    invoiceRef: string;
    remarks?: string;
  }) => apiJson<{ ok: boolean; qr: DynamicQrSandboxResponse }>('/api/finance/qr/create', {
    method: 'POST',
    body: JSON.stringify(payload),
  }),

  simulateQrWebhook: (payload: {
    railId: 'fonepay_dynamic_qr' | 'nepalpay_npi_qr';
    prn: string;
    amountNpr: number;
    tamperSignature?: boolean;
  }) =>
    apiJson<{ ok: boolean; signatureValid: boolean; event: FinanceWebhookEvent }>(
      '/api/finance/qr/simulate-webhook',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  checkLoanEligibility: (payload: {
    adapterId: string;
    studioName: string;
    panNumber: string;
    verifiedMonthlyRevenueNpr: number;
    activeInvoicesCount: number;
    vatCollectedNpr: number;
    membershipsMrrNpr: number;
    activeMembersCount: number;
    completedVisitsCount: number;
    qrToCashRatioPct: number;
    signedConsentsCount: number;
    branchCount: number;
  }) =>
    apiJson<{ ok: boolean; eligibility: LoanEligibilitySandboxResult }>(
      '/api/finance/loans/eligibility',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  submitSandboxLoan: (payload: {
    adapterId: string;
    refCode?: string;
    studioName: string;
    applicantName: string;
    contactPhone: string;
    panNumber: string;
    requestedAmountNpr: number;
    tenureMonths: number;
    bankRatePct: number;
    poliShareRatePct: number;
  }) =>
    apiJson<{ ok: boolean; loan: FinanceSandboxLoan; consent: FinanceConsentGrant }>(
      '/api/finance/loans/apply',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  advanceSandboxLoan: (refCode: string, status?: FinanceSandboxLoan['status']) =>
    apiJson<{ ok: boolean; loan: FinanceSandboxLoan; event: FinanceWebhookEvent }>(
      `/api/finance/loans/${encodeURIComponent(refCode)}/webhook-advance`,
      {
        method: 'POST',
        body: JSON.stringify({ status }),
      },
    ),

  quoteBnpl: (payload: { adapterId?: string; invoiceAmountNpr: number }) =>
    apiJson<{ ok: boolean; invoiceAmountNpr: number; options: BnplSandboxOption[] }>(
      '/api/finance/bnpl/quote',
      {
        method: 'POST',
        body: JSON.stringify(payload),
      },
    ),

  quoteInsuranceSandbox: (payload: {
    adapterId?: string;
    studioName: string;
    panNumber: string;
    inventoryValueNpr: number;
    signedConsentsCount: number;
    loanAmountNpr: number;
    headcount: number;
  }) =>
    apiJson<{ ok: boolean; quote: InsuranceSandboxQuote }>('/api/finance/insurance/quote', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  revokeFinanceConsent: (consentId: string) =>
    apiJson<{ ok: boolean; consent: FinanceConsentGrant }>(
      `/api/finance/consents/${encodeURIComponent(consentId)}/revoke`,
      { method: 'POST' },
    ),
};

export interface FinanceAdapterDescriptor {
  id: string;
  domain: 'payment' | 'lending' | 'insurance';
  displayName: string;
  providerLabel: string;
  status: 'active_sandbox' | 'planned';
  authScheme: string;
  webhookSupported: boolean;
  nrbAlignedNote: string;
}

export interface FinanceWebhookEvent {
  id: string;
  domain: 'payment' | 'lending' | 'insurance';
  adapterId: string;
  eventType: string;
  refCode: string;
  signatureValid: boolean;
  signatureAlg: string;
  httpStatus: number;
  summary: string;
  payload: Record<string, unknown>;
  receivedAt: string;
}

export interface FinanceConsentGrant {
  id: string;
  adapterId: string;
  partnerName: string;
  studioName: string;
  panNumber: string;
  purpose: string;
  sharedFields: string[];
  status: 'active' | 'revoked';
  grantedAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface DynamicQrSandboxResponse {
  railId: 'fonepay_dynamic_qr' | 'nepalpay_npi_qr';
  prn: string;
  amountNpr: number;
  currency: 'NPR';
  qrPayload: string;
  hmacSignaturePreview: string;
  expiresAt: string;
  webhookEndpoint: string;
  requestSample: Record<string, unknown>;
}

export interface LoanEligibilitySandboxResult {
  adapterId: string;
  partnerName: string;
  eligible: boolean;
  nrbUnsecuredCapNpr: number;
  partnerSecuredCapNpr: number;
  preApprovedLimitNpr: number;
  suggestedBankRatePct: number;
  poliShareRatePct: number;
  creditBand: 'A+' | 'A' | 'B+';
  riskFlags: string[];
  rationale: string;
  checkedAt: string;
}

export interface FinanceSandboxLoan {
  refCode: string;
  adapterId: string;
  partnerName: string;
  studioName: string;
  applicantName: string;
  contactPhone: string;
  panNumber: string;
  requestedAmountNpr: number;
  tenureMonths: number;
  bankRatePct: number;
  poliShareRatePct: number;
  monthlyEmiNpr: number;
  status: 'submitted' | 'under_review' | 'pre_approved' | 'disbursed';
  consentId: string;
  schedule: Array<{
    installmentNo: number;
    dueDateISO: string;
    openingBalanceNpr: number;
    principalNpr: number;
    interestNpr: number;
    emiNpr: number;
    closingBalanceNpr: number;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface BnplSandboxOption {
  tenureMonths: 3 | 6 | 12;
  annualInterestPct: number;
  processingFeeNpr: number;
  monthlyInstallmentNpr: number;
  totalPayableNpr: number;
  studioUpfrontSettlementNpr: number;
  merchantDiscountFeePct: number;
}

export interface InsuranceSandboxQuote {
  adapterId: string;
  partnerName: string;
  quoteRef: string;
  sumInsuredNpr: number;
  creditLifePremiumNpr: number;
  equipmentPremiumNpr: number;
  liabilityPremiumNpr: number;
  consentDiscountPct: number;
  totalAnnualPremiumNpr: number;
  validUntil: string;
}

