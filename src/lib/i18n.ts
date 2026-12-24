export type AppLocale = 'en' | 'ne';

const STORAGE_KEY = 'poli_omni_locale';

export function detectInitialLocale(): AppLocale {
  try {
    const saved = window.localStorage.getItem(STORAGE_KEY);
    if (saved === 'en' || saved === 'ne') return saved;
  } catch {
    // ignore storage errors
  }
  const browserLangs = navigator.languages?.length ? navigator.languages : [navigator.language || 'en'];
  const prefersNepali = browserLangs.some((l) => l.toLowerCase().startsWith('ne'));
  return prefersNepali ? 'ne' : 'en';
}

export function saveLocalePreference(locale: AppLocale): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, locale);
  } catch {
    // ignore storage errors
  }
}

export interface TranslationStrings {
  navInbox: string;
  navBookings: string;
  navIdentities: string;
  navChannels: string;
  outletLabel: string;
  simulateBtn: string;
  searchPlaceholder: string;
  filterAll: string;
  filterAiActive: string;
  filterTakeover: string;
  takeOver: string;
  resumeAi: string;
  replyPlaceholder: string;
  sendReply: string;
  showEnvelope: string;
  hideEnvelope: string;
  translate: string;
  translating: string;
  showOriginal: string;
  customerProfile: string;
  linkedIdentities: string;
  linkVerifyBtn: string;
  upcomingBookings: string;
  noBookings: string;
  unverified: string;
  verified: string;
  staffTakeoverBanner: string;
  aiActiveNote: string;
  resetPreview: string;
  emptyConversations: string;
}

export const TRANSLATIONS: Record<AppLocale, TranslationStrings> = {
  en: {
    navInbox: 'Inbox',
    navBookings: 'Bookings',
    navIdentities: 'Identities',
    navChannels: 'Channels',
    outletLabel: 'Studio Outlet',
    simulateBtn: 'Simulate WhatsApp',
    searchPlaceholder: 'Search guest or handle',
    filterAll: 'All',
    filterAiActive: 'AI Active',
    filterTakeover: 'Takeover',
    takeOver: 'Take Over',
    resumeAi: 'Resume AI',
    replyPlaceholder: 'Write a reply to guest (pauses AI automatically)...',
    sendReply: 'Send',
    showEnvelope: 'Envelope',
    hideEnvelope: 'Hide Envelope',
    translate: 'Translate',
    translating: 'Translating...',
    showOriginal: 'Hide translation',
    customerProfile: 'Guest Profile',
    linkedIdentities: 'Channel Identities',
    linkVerifyBtn: 'Link / Verify Identity',
    upcomingBookings: 'Guest Bookings',
    noBookings: 'No bookings recorded yet.',
    unverified: 'Unverified',
    verified: 'Verified',
    staffTakeoverBanner: 'AI paused — staff takeover active',
    aiActiveNote: 'AI booking agent is handling replies',
    resetPreview: 'Reset demo data',
    emptyConversations: 'No conversations match your filters.',
  },
  ne: {
    navInbox: 'इनबक्स',
    navBookings: 'बुकिङहरू',
    navIdentities: 'पहिचानहरू',
    navChannels: 'च्यानलहरू',
    outletLabel: 'स्टुडियो आउटलेट',
    simulateBtn: 'व्हाट्सएप सिमुलेट',
    searchPlaceholder: 'पाहुना वा नम्बर खोज्नुहोस्',
    filterAll: 'सबै',
    filterAiActive: 'AI सक्रिय',
    filterTakeover: 'स्टाफ मोड',
    takeOver: 'स्टाफले लिनुहोस्',
    resumeAi: 'AI सुचारु',
    replyPlaceholder: 'पाहुनालाई जवाफ लेख्नुहोस् (AI स्वतः रोकिन्छ)...',
    sendReply: 'पठाउनुहोस्',
    showEnvelope: 'एनभेलप',
    hideEnvelope: 'लुकाउनुहोस्',
    translate: 'अनुवाद',
    translating: 'अनुवाद हुँदैछ...',
    showOriginal: 'अनुवाद लुकाउनुहोस्',
    customerProfile: 'पाहुना प्रोफाइल',
    linkedIdentities: 'च्यानल पहिचानहरू',
    linkVerifyBtn: 'पहिचान जोड्नुहोस् / प्रमाणित गर्नुहोस्',
    upcomingBookings: 'पाहुनाका बुकिङहरू',
    noBookings: 'अहिलेसम्म कुनै बुकिङ छैन।',
    unverified: 'अप्रमाणित',
    verified: 'प्रमाणित',
    staffTakeoverBanner: 'AI रोकिएको छ — स्टाफले हेर्दै हुनुहुन्छ',
    aiActiveNote: 'AI बुकिङ एजेन्टले जवाफ दिँदैछ',
    resetPreview: 'डेमो डेटा रिसेट',
    emptyConversations: 'कुनै सन्देश भेटिएन।',
  },
};

export function formatOwnershipLabel(ownership: string): string {
  switch (ownership) {
    case 'poli_flagship':
      return 'Poli Flagship';
    case 'poli_managed':
      return 'Poli Managed';
    case 'poli_partner_franchise':
      return 'Poli Partner';
    default:
      return 'SaaS Independent';
  }
}

export function formatCurrency(amount: number, currencyCode: string): string {
  if (currencyCode === 'USD') {
    return `$${amount.toLocaleString('en-US')}`;
  }
  return `${currencyCode} ${amount.toLocaleString('en-US')}`;
}

export function formatShortTime(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '';
  const diffMin = Math.floor((Date.now() - dt.getTime()) / 60_000);
  if (diffMin < 1) return 'Now';
  if (diffMin < 60) return `${diffMin}m`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h`;
  return dt.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export function formatDateTime(iso: string, timezone: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return dt.toLocaleString('en-US', {
    timeZone: timezone,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}
