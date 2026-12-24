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
};
