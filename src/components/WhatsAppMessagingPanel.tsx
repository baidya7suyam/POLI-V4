import React, { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  CheckCircle2,
  Clock,
  Globe,
  LogOut,
  MessageCircle,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Unplug,
  X,
} from 'lucide-react';
import { auth, authFetch, logOut, signInWithGoogle } from '../lib/firebase';

interface CustomerQuota {
  id: number;
  email: string;
  display_name: string;
  instance_name: string;
  plan: string;
  messages_used: number;
  message_limit: number;
}

interface QuotaRequestItem {
  id: number;
  customer_id: number;
  requested_amount: number;
  reason: string;
  status: 'pending' | 'approved' | 'rejected';
  created_at: string;
}

interface SentMessageItem {
  id: number;
  recipient: string;
  body: string;
  provider_status: number | null;
  created_at: string;
}

interface CloudApiConnection {
  connected: boolean;
  displayPhone: string;
  phoneNumberIdHint: string;
  businessAccountId: string;
  apiVersion: string;
  webhookVerified: boolean;
  updatedAt: string;
}

interface WhatsAppMessagingPanelProps {
  studioName: string;
  onNotify: (msg: string) => void;
}

const DEFAULT_MONTHLY_FREE_LIMIT = 1000;
const DEMO_WA_CLOUD_STORAGE_KEY = 'poli_demo_whatsapp_cloud_v2';

interface DemoWaCloudStore {
  connection: CloudApiConnection;
  customer: CustomerQuota;
  quotaRequests: QuotaRequestItem[];
  recentMessages: SentMessageItem[];
}

function makeDefaultDemoWaCloud(studioName: string): DemoWaCloudStore {
  const now = Date.now();
  return {
    connection: {
      connected: true,
      displayPhone: '+1 415 555 0148',
      phoneNumberIdHint: '••••8421',
      businessAccountId: 'WABA-4091-8820',
      apiVersion: 'v21.0',
      webhookVerified: true,
      updatedAt: new Date(now).toISOString(),
    },
    customer: {
      id: 1,
      email: 'studio@poli.beauty',
      display_name: studioName,
      instance_name: 'meta-cloud-global',
      plan: 'free tier',
      messages_used: 18,
      message_limit: DEFAULT_MONTHLY_FREE_LIMIT,
    },
    quotaRequests: [
      {
        id: 1,
        customer_id: 1,
        requested_amount: 1000,
        reason: 'Holiday & bridal season booking reminders across all locations',
        status: 'approved',
        created_at: new Date(now - 3 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ],
    recentMessages: [
      {
        id: 303,
        recipient: '447700900412',
        body: `Hi Maya! Your 3-expert visit at ${studioName} is confirmed for 2:00 PM (Elena 2/4 · Priya 1/4 · Hana 1/4).`,
        provider_status: 200,
        created_at: new Date(now - 22 * 60 * 1000).toISOString(),
      },
      {
        id: 302,
        recipient: '6591234567',
        body: `Reminder: See you tomorrow at 11:30 AM at ${studioName} for your BIAB refill & lash lift. Reply to reschedule.`,
        provider_status: 200,
        created_at: new Date(now - 2 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 301,
        recipient: '14155550192',
        body: `Thank you for visiting ${studioName}! Your digital receipt #INV-2026-0418 has been sent.`,
        provider_status: 200,
        created_at: new Date(now - 6 * 60 * 60 * 1000).toISOString(),
      },
    ],
  };
}

function readDemoWaCloud(studioName: string): DemoWaCloudStore {
  try {
    const raw = window.localStorage.getItem(DEMO_WA_CLOUD_STORAGE_KEY);
    if (!raw) return makeDefaultDemoWaCloud(studioName);
    return JSON.parse(raw) as DemoWaCloudStore;
  } catch {
    return makeDefaultDemoWaCloud(studioName);
  }
}

function writeDemoWaCloud(store: DemoWaCloudStore) {
  try {
    window.localStorage.setItem(DEMO_WA_CLOUD_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export const WhatsAppMessagingPanel: React.FC<WhatsAppMessagingPanelProps> = ({
  studioName,
  onNotify,
}) => {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  const [signingIn, setSigningIn] = useState(false);

  const [loading, setLoading] = useState(false);
  const [mockMode, setMockMode] = useState(true);
  const [cloudConfigured, setCloudConfigured] = useState(false);
  const [connection, setConnection] = useState<CloudApiConnection>({
    connected: false,
    displayPhone: '',
    phoneNumberIdHint: '',
    businessAccountId: '',
    apiVersion: 'v21.0',
    webhookVerified: false,
    updatedAt: '',
  });

  const [showConfigForm, setShowConfigForm] = useState(false);
  const [draftDisplayPhone, setDraftDisplayPhone] = useState('');
  const [draftPhoneNumberId, setDraftPhoneNumberId] = useState('');
  const [draftWabaId, setDraftWabaId] = useState('');

  const [customer, setCustomer] = useState<CustomerQuota | null>(null);
  const [quotaRequests, setQuotaRequests] = useState<QuotaRequestItem[]>([]);
  const [recentMessages, setRecentMessages] = useState<SentMessageItem[]>([]);
  const [statusError, setStatusError] = useState<string | null>(null);

  const [recipient, setRecipient] = useState('+1 415 555 0192');
  const [messageText, setMessageText] = useState(
    `Hi from ${studioName}! Your appointment reminder is ready. Reply anytime to reschedule.`,
  );
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [limitBanner, setLimitBanner] = useState<string | null>(null);

  const [showRequestModal, setShowRequestModal] = useState(false);
  const [requestedAmount, setRequestedAmount] = useState('1000');
  const [requestReason, setRequestReason] = useState('');
  const [submittingRequest, setSubmittingRequest] = useState(false);
  const [requestError, setRequestError] = useState<string | null>(null);

  const loadDemoData = useCallback(() => {
    const demo = readDemoWaCloud(studioName);
    setMockMode(true);
    setCloudConfigured(demo.connection.connected);
    setConnection(demo.connection);
    setCustomer(demo.customer);
    setQuotaRequests(demo.quotaRequests);
    setRecentMessages(demo.recentMessages);
    setStatusError(null);
    setLimitBanner(
      demo.customer.messages_used >= demo.customer.message_limit
        ? `Monthly free limit reached (${demo.customer.messages_used} / ${demo.customer.message_limit} messages used).`
        : null,
    );
  }, [studioName]);

  useEffect(() => {
    let active = true;
    fetch('/api/health')
      .then((r) => r.json())
      .then((h: { dbConfigured?: boolean }) => {
        if (!active) return;
        if (!h?.dbConfigured) {
          setDemoMode(true);
          loadDemoData();
        }
      })
      .catch(() => {
        if (!active) return;
        setDemoMode(true);
        loadDemoData();
      });

    const unsub = onAuthStateChanged(auth, (user) => {
      setFirebaseUser(user);
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadDemoData]);

  const loadStatus = useCallback(async () => {
    if (demoMode) {
      loadDemoData();
      return;
    }
    if (!auth.currentUser) return;
    setLoading(true);
    setStatusError(null);
    try {
      const res = await authFetch('/api/whatsapp/status');
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data?.error || 'Could not load WhatsApp Cloud API status.');
      }
      const isMock = Boolean(data.mock_mode);
      const isCloudReady = Boolean(data.cloud_api_configured);
      setMockMode(isMock);
      setCloudConfigured(isCloudReady);
      setConnection({
        connected: isMock || isCloudReady,
        displayPhone: isCloudReady ? 'Official Meta Business Number' : 'Demo Sandbox Number',
        phoneNumberIdHint: data.phone_number_id_hint || '••••0000',
        businessAccountId: isMock ? 'Preview sandbox active' : 'Official Business Account',
        apiVersion: data.api_version || 'v21.0',
        webhookVerified: isCloudReady,
        updatedAt: new Date().toISOString(),
      });
      setCustomer(data.customer);
      setQuotaRequests(Array.isArray(data.quota_requests) ? data.quota_requests : []);
      setRecentMessages(Array.isArray(data.recent_messages) ? data.recent_messages : []);
      if (data.customer && data.customer.messages_used >= data.customer.message_limit) {
        setLimitBanner(
          `Monthly free limit reached (${data.customer.messages_used} / ${data.customer.message_limit} messages used).`,
        );
      } else {
        setLimitBanner(null);
      }
    } catch (err: unknown) {
      setStatusError(err instanceof Error ? err.message : 'Unable to load WhatsApp status.');
    } finally {
      setLoading(false);
    }
  }, [demoMode, loadDemoData]);

  useEffect(() => {
    if (demoMode) return;
    if (authReady && firebaseUser) {
      void loadStatus();
    } else if (authReady && !firebaseUser) {
      setCustomer(null);
      setQuotaRequests([]);
      setRecentMessages([]);
    }
  }, [demoMode, authReady, firebaseUser, loadStatus]);

  const handleSaveDemoConnection = (e: React.FormEvent) => {
    e.preventDefault();
    const current = readDemoWaCloud(studioName);
    const idDigits = draftPhoneNumberId.replace(/\D/g, '');
    const nextConn: CloudApiConnection = {
      connected: true,
      displayPhone: draftDisplayPhone.trim() || current.connection.displayPhone || '+1 415 555 0148',
      phoneNumberIdHint: idDigits.length >= 4 ? `••••${idDigits.slice(-4)}` : current.connection.phoneNumberIdHint || '••••8421',
      businessAccountId: draftWabaId.trim() || current.connection.businessAccountId || 'WABA-4091-8820',
      apiVersion: 'v21.0',
      webhookVerified: true,
      updatedAt: new Date().toISOString(),
    };
    writeDemoWaCloud({ ...current, connection: nextConn });
    setConnection(nextConn);
    setCloudConfigured(true);
    setShowConfigForm(false);
    setDraftDisplayPhone('');
    setDraftPhoneNumberId('');
    setDraftWabaId('');
    onNotify('WhatsApp Business Cloud API profile saved');
  };

  const handleToggleDemoDisconnect = () => {
    const current = readDemoWaCloud(studioName);
    const nextConnected = !current.connection.connected;
    const nextConn: CloudApiConnection = {
      ...current.connection,
      connected: nextConnected,
      updatedAt: new Date().toISOString(),
    };
    writeDemoWaCloud({ ...current, connection: nextConn });
    setConnection(nextConn);
    setCloudConfigured(nextConnected);
    onNotify(
      nextConnected
        ? 'WhatsApp Business Cloud API reconnected'
        : 'WhatsApp Business Cloud API paused',
    );
  };

  const handleSignIn = async () => {
    setSigningIn(true);
    setStatusError(null);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setStatusError(
        err instanceof Error ? err.message : 'Google sign-in was cancelled or blocked.',
      );
    } finally {
      setSigningIn(false);
    }
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!customer) return;
    if (customer.messages_used >= customer.message_limit) {
      setShowRequestModal(true);
      return;
    }
    setSending(true);
    setSendError(null);
    if (demoMode) {
      const digits = recipient.replace(/\D/g, '');
      if (digits.length < 7 || digits.length > 15) {
        setSendError('Enter a valid international WhatsApp number with country code (7–15 digits).');
        setSending(false);
        return;
      }
      const current = readDemoWaCloud(studioName);
      const savedMessage: SentMessageItem = {
        id: Date.now(),
        recipient: digits,
        body: messageText.trim(),
        provider_status: 200,
        created_at: new Date().toISOString(),
      };
      const nextCustomer = {
        ...current.customer,
        messages_used: current.customer.messages_used + 1,
      };
      const nextMsgs = [savedMessage, ...current.recentMessages.slice(0, 14)];
      writeDemoWaCloud({ ...current, customer: nextCustomer, recentMessages: nextMsgs });
      setCustomer(nextCustomer);
      setRecentMessages(nextMsgs);
      setMessageText('');
      setSending(false);
      onNotify(
        `Message sent via Cloud API (${nextCustomer.messages_used.toLocaleString()}/${nextCustomer.message_limit.toLocaleString()} monthly)`,
      );
      return;
    }
    try {
      const res = await authFetch('/api/whatsapp/send', {
        method: 'POST',
        body: JSON.stringify({
          number: recipient.trim(),
          text: messageText.trim(),
        }),
      });
      const data = await res.json();

      if (res.status === 402 || res.status === 403) {
        if (data?.error === 'FREE_LIMIT_REACHED') {
          setCustomer((prev) =>
            prev
              ? {
                  ...prev,
                  messages_used: Number(data.used ?? prev.messages_used),
                  message_limit: Number(data.limit ?? prev.message_limit),
                }
              : prev,
          );
          setLimitBanner(
            `Monthly free limit reached (${data.used} / ${data.limit} messages used). Request more messages to continue sending.`,
          );
          setShowRequestModal(true);
          return;
        }
      }

      if (!res.ok) {
        setSendError(data?.message || data?.error || 'Message could not be sent.');
        return;
      }

      setCustomer((prev) =>
        prev
          ? {
              ...prev,
              messages_used: Number(data.used ?? prev.messages_used + 1),
              message_limit: Number(data.limit ?? prev.message_limit),
              plan: typeof data.plan === 'string' ? data.plan : prev.plan,
            }
          : prev,
      );

      if (data.message) {
        setRecentMessages((prev) => [data.message as SentMessageItem, ...prev.slice(0, 14)]);
      }

      setMessageText('');
      onNotify(`WhatsApp message sent (${data.used}/${data.limit} this month)`);
      if (Number(data.used) >= Number(data.limit)) {
        setLimitBanner(
          `Monthly free limit reached (${data.used} / ${data.limit} messages used).`,
        );
      }
    } catch (err: unknown) {
      setSendError(err instanceof Error ? err.message : 'Unable to send WhatsApp message.');
    } finally {
      setSending(false);
    }
  };

  const handleRequestQuota = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmittingRequest(true);
    setRequestError(null);
    if (demoMode) {
      const amount = Number(requestedAmount);
      const current = readDemoWaCloud(studioName);
      const created: QuotaRequestItem = {
        id: Date.now(),
        customer_id: current.customer.id,
        requested_amount: Math.max(100, Math.round(amount) || 1000),
        reason: requestReason.trim() || 'Additional monthly appointment reminders',
        status: 'pending',
        created_at: new Date().toISOString(),
      };
      const nextReqs = [created, ...current.quotaRequests];
      writeDemoWaCloud({ ...current, quotaRequests: nextReqs });
      setQuotaRequests(nextReqs);
      setShowRequestModal(false);
      setRequestReason('');
      setSubmittingRequest(false);
      onNotify('Monthly volume request logged locally');
      return;
    }
    try {
      const amount = Number(requestedAmount);
      const res = await authFetch('/api/whatsapp/request-quota', {
        method: 'POST',
        body: JSON.stringify({
          requested_amount: amount,
          reason: requestReason.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setRequestError(data?.message || data?.error || 'Could not submit your request.');
        return;
      }
      if (data.request) {
        setQuotaRequests((prev) => [data.request as QuotaRequestItem, ...prev]);
      }
      setShowRequestModal(false);
      setRequestReason('');
      onNotify('Additional monthly quota request submitted');
    } catch (err: unknown) {
      setRequestError(err instanceof Error ? err.message : 'Could not submit request.');
    } finally {
      setSubmittingRequest(false);
    }
  };

  const used = customer?.messages_used ?? 0;
  const limit = customer?.message_limit ?? DEFAULT_MONTHLY_FREE_LIMIT;
  const usagePercent = limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 100;
  const isLimitReached = customer ? used >= limit : false;
  const canSendNow = (mockMode && connection.connected) || cloudConfigured;

  if (!demoMode && !authReady) {
    return (
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-6 text-xs text-[#6E5563]">
        Checking your account session...
      </div>
    );
  }

  if (!demoMode && !firebaseUser) {
    return (
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-6 sm:p-8">
        <div className="flex flex-col items-start gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[#15050D]">
              <MessageCircle className="h-5 w-5 text-[#A80D47]" />
              <h2 className="font-display text-base font-bold">
                WhatsApp Business Cloud API
              </h2>
            </div>
            <p className="max-w-lg text-xs leading-relaxed text-[#6E5563]">
              Send booking confirmations and reminders worldwide with Meta&apos;s official Cloud API — 1,000 free messages included every month, with zero third-party gateway required.
            </p>
            {statusError && (
              <p className="text-xs font-semibold text-[#B91C1C]">{statusError}</p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDemoMode(true);
                loadDemoData();
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#A80D47] px-5 text-xs font-bold text-white hover:bg-[#890939] whitespace-nowrap cursor-pointer"
            >
              Use Demo Mode
            </button>
            <button
              type="button"
              disabled={signingIn}
              onClick={() => void handleSignIn()}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#E2D2DC] bg-white px-4 text-xs font-bold text-[#15050D] hover:border-[#A80D47] disabled:opacity-50 whitespace-nowrap cursor-pointer"
            >
              <span>{signingIn ? 'Signing in...' : 'Sign in with Google'}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Official Meta WhatsApp Business Cloud API Connection Card */}
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#A80D47]" />
              <h2 className="font-display text-base font-bold text-[#15050D]">
                Official WhatsApp Business Cloud API
              </h2>
              <span
                className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                  connection.connected
                    ? 'bg-[#ECFDF5] text-[#059669]'
                    : 'bg-[#F1F5F9] text-[#475569]'
                }`}
              >
                {connection.connected ? 'Connected' : 'Paused'}
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6E5563]">
              Direct Meta Graph API integration ({connection.apiVersion}) —{' '}
              <strong className="text-[#15050D]">1,000 free messages every month</strong> included. No third-party gateway or self-hosted server needed.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {demoMode && (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setDraftDisplayPhone(connection.displayPhone);
                    setDraftWabaId(connection.businessAccountId);
                    setShowConfigForm((v) => !v);
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-3.5 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] cursor-pointer"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>{showConfigForm ? 'Close' : 'Configure'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleToggleDemoDisconnect}
                  className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-full px-3.5 text-xs font-semibold cursor-pointer ${
                    connection.connected
                      ? 'border border-[#E5D5DF] bg-white text-[#B91C1C] hover:border-[#B91C1C]'
                      : 'bg-[#B81054] text-white hover:bg-[#9D0C47]'
                  }`}
                >
                  <Unplug className="h-3.5 w-3.5" />
                  <span>{connection.connected ? 'Pause' : 'Reconnect'}</span>
                </button>
              </>
            )}
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="rounded-xl border border-[#EFE2EA] bg-[#FCF9FB] p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A5C6E]">
              Business number
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-[#15050D]">
              {connection.displayPhone || 'Not set'}
            </p>
          </div>
          <div className="rounded-xl border border-[#EFE2EA] bg-[#FCF9FB] p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A5C6E]">
              Phone Number ID
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-[#15050D]">
              {connection.phoneNumberIdHint || '••••8421'}
            </p>
          </div>
          <div className="rounded-xl border border-[#EFE2EA] bg-[#FCF9FB] p-3.5">
            <p className="text-[10px] font-semibold uppercase tracking-wide text-[#7A5C6E]">
              WABA Account
            </p>
            <p className="mt-1 font-mono text-xs font-bold text-[#15050D]">
              {connection.businessAccountId || 'WABA-4091-8820'}
            </p>
          </div>
        </div>

        {showConfigForm && demoMode && (
          <form
            onSubmit={handleSaveDemoConnection}
            className="mt-4 space-y-3 rounded-xl border border-dashed border-[#D9BDCE] bg-[#FCF9FB] p-4"
          >
            <p className="text-xs font-bold text-[#15050D]">
              Meta Business Cloud API profile (local demo preview)
            </p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <input
                type="text"
                value={draftDisplayPhone}
                onChange={(e) => setDraftDisplayPhone(e.target.value)}
                placeholder="+1 415 555 0148"
                className="min-h-[38px] rounded-xl border border-[#E5D5DF] bg-white px-3 font-mono text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
              />
              <input
                type="text"
                value={draftPhoneNumberId}
                onChange={(e) => setDraftPhoneNumberId(e.target.value)}
                placeholder="Phone Number ID (optional)"
                className="min-h-[38px] rounded-xl border border-[#E5D5DF] bg-white px-3 font-mono text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
              />
              <input
                type="text"
                value={draftWabaId}
                onChange={(e) => setDraftWabaId(e.target.value)}
                placeholder="WABA ID (e.g. WABA-4091-8820)"
                className="min-h-[38px] rounded-xl border border-[#E5D5DF] bg-white px-3 font-mono text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#6E5563]">
                In production, permanent tokens stay server-side via environment secrets.
              </span>
              <button
                type="submit"
                className="min-h-[36px] rounded-full bg-[#A80D47] px-4 text-xs font-bold text-white hover:bg-[#890939] whitespace-nowrap cursor-pointer"
              >
                Save profile
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Monthly Free Tier Quota Card (1,000 / month) */}
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <MessageCircle className="h-4 w-4 text-[#A80D47]" />
              <h2 className="font-display text-base font-bold text-[#15050D]">
                Monthly Allowance
              </h2>
              <span className="rounded-md bg-[#FDF4F7] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-[#A80D47]">
                1,000 free / month
              </span>
            </div>
            <p className="mt-1 text-xs text-[#6E5563]">
              {demoMode ? (
                <>
                  Demo workspace active (<strong className="text-[#15050D]">{customer?.email || 'studio@poli.beauty'}</strong>)
                </>
              ) : (
                <>
                  Signed in as <strong className="text-[#15050D]">{firebaseUser?.email}</strong>
                </>
              )}{' '}
              · Global E.164 delivery
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadStatus()}
              disabled={loading}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-3 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
            {!demoMode && (
              <button
                type="button"
                onClick={() => void logOut()}
                className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-3 text-xs font-semibold text-[#6E5563] hover:border-[#A80D47] hover:text-[#A80D47] cursor-pointer"
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Sign out</span>
              </button>
            )}
          </div>
        </div>

        {/* Usage Progress Bar */}
        <div className="mt-5 rounded-xl border border-[#EFE2EA] bg-[#FCF9FB] p-4">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5C6E]">
                Messages used this month
              </p>
              <p className="mt-0.5 font-display text-lg font-extrabold text-[#15050D] tabular-nums">
                {used.toLocaleString()}{' '}
                <span className="text-sm font-medium text-[#7A5C6E]">
                  / {limit.toLocaleString()} free messages
                </span>
              </p>
            </div>
            <button
              type="button"
              onClick={() => setShowRequestModal(true)}
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#A80D47] bg-white px-3.5 text-xs font-bold text-[#A80D47] hover:bg-[#FFF4F8] cursor-pointer"
            >
              <span>Request Higher Limit</span>
            </button>
          </div>

          <div
            className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-[#EFE2EA]"
            role="progressbar"
            aria-valuenow={used}
            aria-valuemin={0}
            aria-valuemax={limit}
            aria-label="Monthly WhatsApp message usage"
          >
            <div
              className={`h-full rounded-full transition-all duration-300 ${
                isLimitReached
                  ? 'bg-[#B91C1C]'
                  : usagePercent >= 80
                    ? 'bg-[#D97706]'
                    : 'bg-[#A80D47]'
              }`}
              style={{ width: `${usagePercent}%` }}
            />
          </div>

          <p className="mt-2 text-[11px] text-[#6E5563]">
            {isLimitReached
              ? 'You have used all 1,000 free monthly messages. Request a higher limit to keep sending.'
              : `${Math.max(0, limit - used).toLocaleString()} free messages remaining this billing month. Count only increments after a confirmed Meta API send.`}
          </p>
        </div>

        {statusError && (
          <p className="mt-3 text-xs font-semibold text-[#B91C1C]">{statusError}</p>
        )}

        {limitBanner && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F5C2C7] bg-[#FEF2F2] p-3.5 text-xs text-[#991B1B]">
            <span className="font-semibold">{limitBanner}</span>
            <button
              type="button"
              onClick={() => setShowRequestModal(true)}
              className="rounded-full bg-[#991B1B] px-3.5 py-1.5 text-[11px] font-bold text-white hover:bg-[#7F1D1D] cursor-pointer"
            >
              Request Higher Limit
            </button>
          </div>
        )}
      </div>

      {/* Send Message Composer */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="rounded-2xl border border-[#EFE2EA] bg-white p-5 sm:p-6 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-bold text-[#15050D]">
              Send a WhatsApp message
            </h3>
            <p className="mt-0.5 text-[11px] text-[#6E5563]">
              {mockMode
                ? connection.connected
                  ? 'Demo mode active — messages log locally and update your 1,000/mo counter.'
                  : 'Connection paused — click Reconnect above to resume sending.'
                : cloudConfigured
                  ? 'Sending via official Meta WhatsApp Business Cloud API.'
                  : 'Add Meta Cloud API secrets on the server to enable live sending.'}
            </p>
          </div>
          <span className="inline-flex items-center gap-1 text-[11px] font-medium text-[#7A5C6E]">
            <Globe className="h-3.5 w-3.5" />
            <span>Supports all countries (E.164)</span>
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="wa-recipient"
              className="mb-1 block text-[11px] font-semibold text-[#4D3041]"
            >
              Recipient (with country code)
            </label>
            <input
              id="wa-recipient"
              type="tel"
              required
              value={recipient}
              onChange={(e) => setRecipient(e.target.value)}
              placeholder="+1 415 555 0192"
              className="min-h-[40px] w-full rounded-xl border border-[#E5D5DF] bg-white px-3 font-mono text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
            <p className="mt-1 text-[10px] text-[#8E7483]">
              e.g. +1 US, +44 UK, +65 SG, +971 UAE, +977 NP
            </p>
          </div>

          <div className="sm:col-span-2">
            <label
              htmlFor="wa-message"
              className="mb-1 block text-[11px] font-semibold text-[#4D3041]"
            >
              Message text
            </label>
            <textarea
              id="wa-message"
              rows={3}
              required
              maxLength={4096}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              placeholder="Write your booking confirmation, reminder, or digital receipt..."
              className="w-full rounded-xl border border-[#E5D5DF] bg-white p-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
          </div>
        </div>

        {sendError && (
          <p className="text-xs font-semibold text-[#B91C1C]">{sendError}</p>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-[11px] text-[#7A5C6E] tabular-nums">
            {messageText.length} / 4096 characters
          </span>
          <div className="flex items-center gap-2">
            {isLimitReached && (
              <button
                type="button"
                onClick={() => setShowRequestModal(true)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#A80D47] bg-white px-4 text-xs font-bold text-[#A80D47] hover:bg-[#FFF4F8] cursor-pointer"
              >
                <span>Request Higher Limit</span>
              </button>
            )}
            <button
              type="submit"
              disabled={sending || isLimitReached || !customer || !canSendNow}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#B81054] px-5 text-xs font-bold text-white hover:bg-[#9D0C47] disabled:cursor-not-allowed disabled:opacity-45 cursor-pointer"
            >
              <Send className="h-3.5 w-3.5" />
              <span>{sending ? 'Sending...' : 'Send message'}</span>
            </button>
          </div>
        </div>
      </form>

      {/* Quota Requests & Recent Messages */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#15050D]">
            Volume requests ({quotaRequests.length})
          </h3>
          {quotaRequests.length === 0 ? (
            <p className="mt-3 text-xs text-[#7A5C6E]">
              No limit increase requests submitted yet.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#F4ECF0]">
              {quotaRequests.map((req) => (
                <div key={req.id} className="flex items-start justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-[#15050D] tabular-nums">
                      +{req.requested_amount.toLocaleString()} messages / mo
                    </p>
                    <p className="mt-0.5 text-[11px] text-[#6E5563] break-words">
                      {req.reason}
                    </p>
                  </div>
                  <span
                    className={`inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold capitalize ${
                      req.status === 'approved'
                        ? 'bg-[#ECFDF5] text-[#059669]'
                        : req.status === 'rejected'
                          ? 'bg-[#FEF2F2] text-[#B91C1C]'
                          : 'bg-[#FFF7ED] text-[#C2410C]'
                    }`}
                  >
                    {req.status === 'approved' ? (
                      <CheckCircle2 className="h-3 w-3" />
                    ) : (
                      <Clock className="h-3 w-3" />
                    )}
                    {req.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
          <h3 className="font-display text-sm font-bold text-[#15050D]">
            Recent sent messages ({recentMessages.length})
          </h3>
          {recentMessages.length === 0 ? (
            <p className="mt-3 text-xs text-[#7A5C6E]">
              Confirmed WhatsApp messages will appear here.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#F4ECF0]">
              {recentMessages.map((msg) => (
                <div key={msg.id} className="py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-mono text-xs font-bold text-[#15050D] tabular-nums">
                      +{msg.recipient}
                    </p>
                    <span className="text-[10px] text-[#8E7483] tabular-nums">
                      {new Date(msg.created_at).toLocaleString('en-US', {
                        month: 'short',
                        day: 'numeric',
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </span>
                  </div>
                  <p className="mt-0.5 line-clamp-2 text-[11px] text-[#6E5563]">
                    {msg.body}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Request Higher Limit Modal */}
      {showRequestModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#15050D]/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="request-quota-title"
        >
          <div className="animate-modal-pop w-full max-w-md rounded-3xl border border-[#EFE2EA] bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3
                  id="request-quota-title"
                  className="font-display text-lg font-bold text-[#15050D]"
                >
                  Request Higher Monthly Limit
                </h3>
                <p className="mt-1 text-xs text-[#6E5563]">
                  Currently using {used.toLocaleString()} of {limit.toLocaleString()} free monthly messages.
                </p>
              </div>
              <button
                type="button"
                aria-label="Close modal"
                onClick={() => setShowRequestModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full border border-[#EFE2EA] text-[#6E5563] hover:text-[#15050D] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleRequestQuota(e)} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="quota-amount"
                  className="mb-1 block text-xs font-semibold text-[#15050D]"
                >
                  Additional monthly messages needed
                </label>
                <input
                  id="quota-amount"
                  type="number"
                  min={100}
                  max={100000}
                  step={100}
                  required
                  value={requestedAmount}
                  onChange={(e) => setRequestedAmount(e.target.value)}
                  className="min-h-[42px] w-full rounded-xl border border-[#E5D5DF] bg-white px-3 text-sm text-[#15050D] focus:border-[#A80D47] focus:outline-none"
                />
              </div>

              <div>
                <label
                  htmlFor="quota-reason"
                  className="mb-1 block text-xs font-semibold text-[#15050D]"
                >
                  Reason
                </label>
                <textarea
                  id="quota-reason"
                  rows={3}
                  maxLength={500}
                  required
                  value={requestReason}
                  onChange={(e) => setRequestReason(e.target.value)}
                  placeholder="e.g., Expanding to multiple branches and peak-season reminders"
                  className="w-full rounded-xl border border-[#E5D5DF] bg-white p-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
                />
              </div>

              {requestError && (
                <p className="text-xs font-semibold text-[#B91C1C]">{requestError}</p>
              )}

              <div className="flex items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setShowRequestModal(false)}
                  className="min-h-[40px] rounded-full border border-[#E5D5DF] px-4 text-xs font-semibold text-[#6E5563] hover:text-[#15050D] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submittingRequest}
                  className="min-h-[40px] rounded-full bg-[#B81054] px-5 text-xs font-bold text-white hover:bg-[#9D0C47] disabled:opacity-50 cursor-pointer"
                >
                  {submittingRequest ? 'Submitting...' : 'Submit request'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
