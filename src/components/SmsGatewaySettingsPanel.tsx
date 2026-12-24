import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  AlertTriangle,
  Ban,
  BookOpen,
  CheckCircle2,
  MessageSquare,
  RefreshCw,
  Send,
  Smartphone,
  Trash2,
  Unplug,
  X,
} from 'lucide-react';
import { auth, authFetch, signInWithGoogle } from '../lib/firebase';

interface SmsGatewayStatus {
  connected: boolean;
  usernameHint: string;
  baseUrl: string;
  dailyLimit: number;
  hasWebhookKey: boolean;
  usedToday: number;
  optOutsCount: number;
  lastSentAt: string | null;
  encryptionConfigured: boolean;
  mockMode?: boolean;
  hasPublicUrl: boolean;
  webhookUrl: string | null;
}

interface SmsLogItem {
  id: number;
  recipient: string;
  body: string;
  encoding: 'gsm7' | 'unicode';
  parts: number;
  status: 'queued' | 'pending' | 'processed' | 'sent' | 'delivered' | 'failed';
  providerMessageId: string | null;
  attempts: number;
  error: string | null;
  createdAt: string;
}

interface SmsOptOutItem {
  id: number;
  phone: string;
  reason: string;
  createdAt: string;
}

const GSM7_BASIC = new Set([
  '@', '£', '$', '¥', 'è', 'é', 'ù', 'ì', 'ò', 'Ç', '\n', 'Ø', 'ø', '\r', 'Å', 'å',
  'Δ', '_', 'Φ', 'Γ', 'Λ', 'Ω', 'Π', 'Ψ', 'Σ', 'Θ', 'Ξ', ' ', '!', '"', '#', '¤',
  '%', '&', "'", '(', ')', '*', '+', ',', '-', '.', '/', '0', '1', '2', '3', '4',
  '5', '6', '7', '8', '9', ':', ';', '<', '=', '>', '?', '¡', 'A', 'B', 'C', 'D',
  'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N', 'O', 'P', 'Q', 'R', 'S', 'T',
  'U', 'V', 'W', 'X', 'Y', 'Z', 'Ä', 'Ö', 'Ñ', 'Ü', '§', '¿', 'a', 'b', 'c', 'd',
  'e', 'f', 'g', 'h', 'i', 'j', 'k', 'l', 'm', 'n', 'o', 'p', 'q', 'r', 's', 't',
  'u', 'v', 'w', 'x', 'y', 'z', 'ä', 'ö', 'ñ', 'ü', 'à',
]);
const GSM7_EXTENDED = new Set(['^', '{', '}', '\\', '[', '~', ']', '|', '€', '\f']);

function analyzeClientSms(text: string) {
  let isGsm7 = true;
  let septets = 0;
  for (const ch of text) {
    if (GSM7_BASIC.has(ch)) septets += 1;
    else if (GSM7_EXTENDED.has(ch)) septets += 2;
    else {
      isGsm7 = false;
      break;
    }
  }
  if (isGsm7) {
    const parts = septets === 0 ? 1 : septets <= 160 ? 1 : Math.ceil(septets / 153);
    return { encoding: 'Plain English (GSM-7)', units: septets, perPart: parts === 1 ? 160 : 153, parts };
  }
  const units = text.length;
  const parts = units === 0 ? 1 : units <= 70 ? 1 : Math.ceil(units / 67);
  return { encoding: 'International / Unicode', units, perPart: parts === 1 ? 70 : 67, parts };
}

function previewGlobalPhone(raw: string): string | null {
  const c = raw.replace(/[\s\-().]/g, '');
  if (/^\+[1-9]\d{6,14}$/.test(c)) return c;
  if (/^[1-9]\d{7,14}$/.test(c)) {
    if (/^(9[78]\d{8})$/.test(c)) return `+977${c}`;
    return `+${c}`;
  }
  return null;
}

interface SmsGatewaySettingsPanelProps {
  onNotify: (msg: string) => void;
}

const DEMO_SMS_STORAGE_KEY = 'poli_demo_sms_gateway_v2';

interface DemoSmsStore {
  status: SmsGatewayStatus;
  messages: SmsLogItem[];
  optOuts: SmsOptOutItem[];
}

function makeDefaultDemoSms(): DemoSmsStore {
  const now = Date.now();
  return {
    status: {
      connected: true,
      usernameHint: 'demo-global-sim',
      baseUrl: 'https://api.sms-gate.app/3rdparty/v1',
      dailyLimit: 100,
      hasWebhookKey: true,
      usedToday: 3,
      optOutsCount: 1,
      lastSentAt: new Date(now - 24 * 60 * 1000).toISOString(),
      encryptionConfigured: true,
      mockMode: true,
      hasPublicUrl: false,
      webhookUrl: null,
    },
    messages: [
      {
        id: 103,
        recipient: '+447700900412',
        body: 'Hi Maya! Your 2:00 PM Hair Wash & Nail combo at Poli Studio is confirmed (3 experts assigned).',
        encoding: 'gsm7',
        parts: 1,
        status: 'delivered',
        providerMessageId: 'demo-sms-103',
        attempts: 1,
        error: null,
        createdAt: new Date(now - 24 * 60 * 1000).toISOString(),
      },
      {
        id: 102,
        recipient: '+6591234567',
        body: 'こんにちは！明日の11:00にPoli Studioでご予約を承っております。',
        encoding: 'unicode',
        parts: 1,
        status: 'delivered',
        providerMessageId: 'demo-sms-102',
        attempts: 1,
        error: null,
        createdAt: new Date(now - 3 * 60 * 60 * 1000).toISOString(),
      },
      {
        id: 101,
        recipient: '+14155550192',
        body: 'Reminder: Your booking deposit for slot POL-4418 is confirmed. See you at Poli Studio!',
        encoding: 'gsm7',
        parts: 1,
        status: 'sent',
        providerMessageId: 'demo-sms-101',
        attempts: 1,
        error: null,
        createdAt: new Date(now - 5 * 60 * 60 * 1000).toISOString(),
      },
    ],
    optOuts: [
      {
        id: 1,
        phone: '+14155550133',
        reason: 'Guest prefers WhatsApp only',
        createdAt: new Date(now - 2 * 24 * 60 * 60 * 1000).toISOString(),
      },
    ],
  };
}

function readDemoSms(): DemoSmsStore {
  try {
    const raw = window.localStorage.getItem(DEMO_SMS_STORAGE_KEY);
    if (!raw) return makeDefaultDemoSms();
    return JSON.parse(raw) as DemoSmsStore;
  } catch {
    return makeDefaultDemoSms();
  }
}

function writeDemoSms(store: DemoSmsStore) {
  try {
    window.localStorage.setItem(DEMO_SMS_STORAGE_KEY, JSON.stringify(store));
  } catch {
    // ignore storage errors
  }
}

export const SmsGatewaySettingsPanel: React.FC<SmsGatewaySettingsPanelProps> = ({
  onNotify,
}) => {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [demoMode, setDemoMode] = useState(false);

  const [status, setStatus] = useState<SmsGatewayStatus | null>(null);
  const [messages, setMessages] = useState<SmsLogItem[]>([]);
  const [optOuts, setOptOuts] = useState<SmsOptOutItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [baseUrl, setBaseUrl] = useState('https://api.sms-gate.app/3rdparty/v1');
  const [dailyLimit, setDailyLimit] = useState('100');
  const [webhookSigningKey, setWebhookSigningKey] = useState('');
  const [saving, setSaving] = useState(false);

  const [testPhone, setTestPhone] = useState('');
  const [testText, setTestText] = useState(
    'Hi! Test SMS from Poli Studio via your connected Android SMS gateway.',
  );
  const [sendingTest, setSendingTest] = useState(false);

  const [optOutPhone, setOptOutPhone] = useState('');
  const [optOutReason, setOptOutReason] = useState('');
  const [showGuideModal, setShowGuideModal] = useState(false);

  const loadDemoData = useCallback(() => {
    const demo = readDemoSms();
    setStatus(demo.status);
    setBaseUrl(demo.status.baseUrl);
    setDailyLimit(String(demo.status.dailyLimit));
    setMessages(demo.messages);
    setOptOuts(demo.optOuts);
    setError(null);
  }, []);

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

    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setAuthReady(true);
    });
    return () => {
      active = false;
      unsub();
    };
  }, [loadDemoData]);

  const loadAll = useCallback(async () => {
    if (demoMode) {
      loadDemoData();
      return;
    }
    if (!auth.currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const [sRes, mRes, oRes] = await Promise.all([
        authFetch('/api/sms/settings'),
        authFetch('/api/sms/messages'),
        authFetch('/api/sms/opt-outs'),
      ]);
      const sData = await sRes.json();
      const mData = await mRes.json();
      const oData = await oRes.json();
      if (!sRes.ok) throw new Error(sData?.error || 'Could not load SMS Gateway settings.');
      if (sData.settings) {
        const st = sData.settings as SmsGatewayStatus;
        setStatus(st);
        setBaseUrl(st.baseUrl);
        setDailyLimit(String(st.dailyLimit));
      }
      setMessages(Array.isArray(mData.messages) ? mData.messages : []);
      setOptOuts(Array.isArray(oData.optOuts) ? oData.optOuts : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load SMS Gateway data.');
    } finally {
      setLoading(false);
    }
  }, [demoMode, loadDemoData]);

  useEffect(() => {
    if (!demoMode && authReady && user) {
      void loadAll();
    }
  }, [demoMode, authReady, user, loadAll]);

  const smsMetrics = useMemo(() => analyzeClientSms(testText), [testText]);
  const normalizedPreview = useMemo(() => previewGlobalPhone(testPhone), [testPhone]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    if (demoMode) {
      const current = readDemoSms();
      const nextStatus: SmsGatewayStatus = {
        ...current.status,
        connected: true,
        usernameHint: username.trim() || current.status.usernameHint || 'demo-studio-sim',
        baseUrl: baseUrl.trim() || current.status.baseUrl,
        dailyLimit: Math.max(1, Number(dailyLimit) || 100),
        hasWebhookKey: Boolean(webhookSigningKey.trim()) || current.status.hasWebhookKey,
      };
      writeDemoSms({ ...current, status: nextStatus });
      setStatus(nextStatus);
      setUsername('');
      setPassword('');
      setWebhookSigningKey('');
      setSaving(false);
      onNotify('Demo SMS Gateway settings saved locally');
      return;
    }
    try {
      const res = await authFetch('/api/sms/settings', {
        method: 'PUT',
        body: JSON.stringify({
          username: username.trim() || undefined,
          password: password || undefined,
          baseUrl: baseUrl.trim(),
          dailyLimit: Number(dailyLimit),
          webhookSigningKey: webhookSigningKey.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not save SMS Gateway settings.');
      setStatus(data.settings as SmsGatewayStatus);
      setUsername('');
      setPassword('');
      setWebhookSigningKey('');
      onNotify('SMS Gateway credentials encrypted & saved');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save SMS Gateway settings.');
    } finally {
      setSaving(false);
    }
  };

  const handleDisconnect = async () => {
    setSaving(true);
    setError(null);
    if (demoMode) {
      const current = readDemoSms();
      const nextStatus: SmsGatewayStatus = { ...current.status, connected: false };
      writeDemoSms({ ...current, status: nextStatus });
      setStatus(nextStatus);
      setSaving(false);
      onNotify('Demo SMS Gateway disconnected');
      return;
    }
    try {
      const res = await authFetch('/api/sms/disconnect', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not disconnect SMS Gateway.');
      setStatus(data.settings as SmsGatewayStatus);
      setUsername('');
      setPassword('');
      setWebhookSigningKey('');
      onNotify('SMS Gateway disconnected');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to disconnect.');
    } finally {
      setSaving(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    setSendingTest(true);
    setError(null);
    if (demoMode) {
      const to = previewGlobalPhone(testPhone);
      if (!to) {
        setError('Enter a valid international phone number with country code.');
        setSendingTest(false);
        return;
      }
      const current = readDemoSms();
      if (current.optOuts.some((o) => o.phone === to)) {
        setError(`Blocked: ${to} is on your SMS opt-out list.`);
        setSendingTest(false);
        return;
      }
      const newMsg: SmsLogItem = {
        id: Date.now(),
        recipient: to,
        body: testText.trim(),
        encoding: smsMetrics.encoding.includes('Unicode') ? 'unicode' : 'gsm7',
        parts: smsMetrics.parts,
        status: 'delivered',
        providerMessageId: `demo-sms-${Date.now()}`,
        attempts: 1,
        error: null,
        createdAt: new Date().toISOString(),
      };
      const nextStatus: SmsGatewayStatus = {
        ...current.status,
        usedToday: current.status.usedToday + smsMetrics.parts,
        lastSentAt: newMsg.createdAt,
      };
      const nextStore: DemoSmsStore = {
        ...current,
        status: nextStatus,
        messages: [newMsg, ...current.messages],
      };
      writeDemoSms(nextStore);
      setStatus(nextStatus);
      setMessages(nextStore.messages);
      setSendingTest(false);
      onNotify(`Demo SMS delivered to ${to} (${smsMetrics.parts} part${smsMetrics.parts > 1 ? 's' : ''})`);
      return;
    }
    try {
      const res = await authFetch('/api/sms/test', {
        method: 'POST',
        body: JSON.stringify({ to: testPhone.trim(), text: testText.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Could not queue test SMS.');
      onNotify(`Test SMS queued (${smsMetrics.parts} part${smsMetrics.parts > 1 ? 's' : ''})`);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send test SMS.');
    } finally {
      setSendingTest(false);
    }
  };

  const handleAddOptOut = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (demoMode) {
      const normalized = previewGlobalPhone(optOutPhone);
      if (!normalized) {
        setError('Enter a valid phone number with country code (e.g. +14155550192).');
        return;
      }
      const current = readDemoSms();
      const entry: SmsOptOutItem = {
        id: Date.now(),
        phone: normalized,
        reason: optOutReason.trim(),
        createdAt: new Date().toISOString(),
      };
      const nextOptOuts = [entry, ...current.optOuts.filter((o) => o.phone !== normalized)];
      const nextStatus = { ...current.status, optOutsCount: nextOptOuts.length };
      writeDemoSms({ ...current, status: nextStatus, optOuts: nextOptOuts });
      setStatus(nextStatus);
      setOptOuts(nextOptOuts);
      setOptOutPhone('');
      setOptOutReason('');
      onNotify('Number added to demo SMS opt-out list');
      return;
    }
    try {
      const res = await authFetch('/api/sms/opt-outs', {
        method: 'POST',
        body: JSON.stringify({ phone: optOutPhone.trim(), reason: optOutReason.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Invalid phone number.');
      setOptOutPhone('');
      setOptOutReason('');
      onNotify('Number added to SMS opt-out list');
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not add opt-out.');
    }
  };

  const handleDeleteOptOut = async (id: number) => {
    if (demoMode) {
      const current = readDemoSms();
      const nextOptOuts = current.optOuts.filter((o) => o.id !== id);
      const nextStatus = { ...current.status, optOutsCount: nextOptOuts.length };
      writeDemoSms({ ...current, status: nextStatus, optOuts: nextOptOuts });
      setStatus(nextStatus);
      setOptOuts(nextOptOuts);
      onNotify('Opt-out removed');
      return;
    }
    try {
      await authFetch(`/api/sms/opt-outs/${id}`, { method: 'DELETE' });
      setOptOuts((prev) => prev.filter((o) => o.id !== id));
      onNotify('Opt-out removed');
    } catch {
      setError('Could not remove opt-out.');
    }
  };

  if (!demoMode && !authReady) {
    return <p className="py-6 text-xs text-[#6E5563]">Checking account session...</p>;
  }

  if (!demoMode && !user) {
    return (
      <div className="rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-base font-bold text-[#15050D]">
              SMS Gateway (Own Android Phone &amp; SIM)
            </h2>
            <p className="mt-1 max-w-md text-xs text-[#6E5563]">
              Preview with pre-loaded demo data now, or sign in with Google when you are ready to connect your live Android SIM gateway.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setDemoMode(true);
                loadDemoData();
              }}
              className="min-h-[40px] rounded-xl bg-[#A80D47] px-5 text-xs font-semibold text-white hover:bg-[#890939] whitespace-nowrap cursor-pointer"
            >
              Use Demo Mode
            </button>
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="min-h-[40px] rounded-xl border border-[#E2D2DC] bg-white px-4 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] whitespace-nowrap cursor-pointer"
            >
              Sign in with Google
            </button>
          </div>
        </div>
      </div>
    );
  }

  const usedToday = status?.usedToday ?? 0;
  const limit = status?.dailyLimit ?? 100;
  const usagePct = limit > 0 ? Math.min(100, Math.round((usedToday / limit) * 100)) : 100;

  return (
    <div className="space-y-5">
      {/* Header & Status Strip */}
      <div className="flex flex-wrap items-start justify-between gap-3 rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <Smartphone className="h-4 w-4 text-[#A80D47]" />
            <h2 className="font-display text-base font-bold text-[#15050D]">
              SMS Gateway
            </h2>
            <span
              className={`rounded-md px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${
                status?.connected
                  ? 'bg-[#ECFDF5] text-[#059669]'
                  : 'bg-[#F1F5F9] text-[#475569]'
              }`}
            >
              {status?.connected ? 'Connected' : 'Not connected'}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#6E5563]">
            {status?.mockMode
              ? `Simulated mode active (no real SMS sent) · ${usedToday}/${limit} SMS today`
              : status?.connected
                ? `Account ${status.usernameHint} · ${usedToday}/${limit} SMS today · 1 SMS every 65s per phone`
                : 'Connect SMSGate on your own Android phone & SIM (no paid SMS provider).'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-3.5 text-xs font-semibold text-[#A80D47] hover:bg-[#FFF4F8] cursor-pointer"
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Setup guide</span>
          </button>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-3 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {status && !status.encryptionConfigured && (
        <div className="flex items-start gap-2.5 rounded-xl border border-[#E5D5DF] bg-[#FCFAFB] p-3.5 text-xs text-[#5E3A50]">
          <span>
            Preview mockup active — SMS credentials and message delivery are simulated locally with dummy data.
          </span>
        </div>
      )}

      {error && (
        <p className="rounded-xl border border-[#F5C2C7] bg-[#FEF2F2] px-4 py-2.5 text-xs font-semibold text-[#991B1B]">
          {error}
        </p>
      )}

      {/* Daily Limit Progress */}
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-4">
        <div className="flex items-center justify-between text-xs">
          <span className="font-semibold text-[#5A4250]">Daily SMS usage</span>
          <span className="font-bold text-[#15050D] tabular-nums">
            {usedToday} / {limit}
          </span>
        </div>
        <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#EFE2EA]">
          <div
            className={`h-full rounded-full transition-all ${
              usagePct >= 100 ? 'bg-[#B91C1C]' : usagePct >= 80 ? 'bg-[#D97706]' : 'bg-[#A80D47]'
            }`}
            style={{ width: `${usagePct}%` }}
          />
        </div>
        {status?.webhookUrl && (
          <p className="mt-2.5 text-[11px] text-[#6E5563]">
            Signed webhook endpoint:{' '}
            <code className="rounded bg-[#F7F1F4] px-1.5 py-0.5 font-mono text-[10px] text-[#15050D]">
              {status.webhookUrl}
            </code>{' '}
            ({status.hasWebhookKey ? 'signing key configured' : 'add signing key below'})
          </p>
        )}
      </div>

      {/* Credentials Form */}
      <form
        onSubmit={(e) => void handleSave(e)}
        className="space-y-4 rounded-2xl border border-[#EFE2EA] bg-white p-5"
      >
        <h3 className="font-display text-sm font-bold text-[#15050D]">
          SMSGate credentials (encrypted server-side only)
        </h3>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div>
            <label className="text-xs font-semibold text-[#5A4250]">Username</label>
            <input
              type="text"
              autoComplete="off"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={status?.connected ? `Saved (${status.usernameHint})` : 'SMSGate username'}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5A4250]">Password</label>
            <input
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={status?.connected ? '•••••••• (unchanged if blank)' : 'SMSGate password'}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5A4250]">API Base URL</label>
            <input
              type="url"
              value={baseUrl}
              onChange={(e) => setBaseUrl(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 font-mono text-[11px] text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
          </div>
          <div>
            <label className="text-xs font-semibold text-[#5A4250]">Daily SMS limit</label>
            <input
              type="number"
              min={1}
              max={2000}
              value={dailyLimit}
              onChange={(e) => setDailyLimit(e.target.value)}
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-[#5A4250]">
              Webhook signing key (optional, for HMAC-SHA256 verification)
            </label>
            <input
              type="password"
              autoComplete="off"
              value={webhookSigningKey}
              onChange={(e) => setWebhookSigningKey(e.target.value)}
              placeholder={
                status?.hasWebhookKey
                  ? '•••••••• (saved on server)'
                  : 'Paste SMSGate Settings → Webhooks → Signing Key'
              }
              className="mt-1 min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          {status?.connected ? (
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleDisconnect()}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#E5D5DF] px-4 text-xs font-semibold text-[#B91C1C] hover:border-[#B91C1C] cursor-pointer"
            >
              <Unplug className="h-3.5 w-3.5" />
              <span>Disconnect</span>
            </button>
          ) : (
            <span className="text-[11px] text-[#7A5C6E]">
              Credentials are never logged or returned to your browser.
            </span>
          )}
          <button
            type="submit"
            disabled={saving}
            className="min-h-[40px] rounded-xl bg-[#A80D47] px-5 text-xs font-semibold text-white hover:bg-[#890939] disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save'}
          </button>
        </div>
      </form>

      {/* Send Test SMS Composer with Live Nepali / English Part Counter */}
      <form
        onSubmit={(e) => void handleSendTest(e)}
        className="space-y-3.5 rounded-2xl border border-[#EFE2EA] bg-white p-5"
      >
        <div className="flex items-center gap-2">
          <MessageSquare className="h-4 w-4 text-[#A80D47]" />
          <h3 className="font-display text-sm font-bold text-[#15050D]">Send test SMS</h3>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="text-xs font-semibold text-[#5A4250]">Mobile number (E.164)</label>
            <input
              type="tel"
              required
              value={testPhone}
              onChange={(e) => setTestPhone(e.target.value)}
              placeholder="+14155550192 or +44..."
              className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E2D6DE] px-3 font-mono text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
            {testPhone && (
              <p
                className={`mt-1 text-[10px] font-semibold ${
                  normalizedPreview ? 'text-[#059669]' : 'text-[#B91C1C]'
                }`}
              >
                {normalizedPreview
                  ? `Will send to ${normalizedPreview}`
                  : 'Enter a valid international number with country code'}
              </p>
            )}
          </div>
          <div className="sm:col-span-2">
            <label className="text-xs font-semibold text-[#5A4250]">Message text</label>
            <textarea
              rows={2}
              required
              maxLength={1000}
              value={testText}
              onChange={(e) => setTestText(e.target.value)}
              className="mt-1 w-full rounded-xl border border-[#E2D6DE] p-2.5 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
            <div className="mt-1 flex flex-wrap items-center justify-between text-[10px] text-[#6E5563]">
              <span>{smsMetrics.encoding}</span>
              <span className="font-semibold tabular-nums">
                {smsMetrics.units} chars · {smsMetrics.parts} SMS part
                {smsMetrics.parts > 1 ? 's' : ''} ({smsMetrics.perPart}/part)
              </span>
            </div>
          </div>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={sendingTest || !status?.connected || !normalizedPreview}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-xl bg-[#15050D] px-5 text-xs font-semibold text-white hover:bg-[#A80D47] disabled:opacity-45 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            <span>{sendingTest ? 'Queueing...' : 'Send test SMS'}</span>
          </button>
        </div>
      </form>

      {/* Opt-outs */}
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
        <div className="flex items-center gap-2">
          <Ban className="h-4 w-4 text-[#A80D47]" />
          <h3 className="font-display text-sm font-bold text-[#15050D]">
            SMS opt-outs ({optOuts.length})
          </h3>
        </div>
        <p className="mt-0.5 text-[11px] text-[#6E5563]">
          Numbers listed here are automatically blocked before queueing and before sending.
        </p>

        <form onSubmit={(e) => void handleAddOptOut(e)} className="mt-3 flex flex-wrap gap-2">
          <input
            type="tel"
            required
            value={optOutPhone}
            onChange={(e) => setOptOutPhone(e.target.value)}
            placeholder="+14155550192"
            className="min-h-[38px] w-44 rounded-xl border border-[#E2D6DE] px-3 font-mono text-xs"
          />
          <input
            type="text"
            value={optOutReason}
            onChange={(e) => setOptOutReason(e.target.value)}
            placeholder="Reason (optional)"
            className="min-h-[38px] flex-1 min-w-[140px] rounded-xl border border-[#E2D6DE] px-3 text-xs"
          />
          <button
            type="submit"
            className="min-h-[38px] rounded-xl border border-[#A80D47] px-4 text-xs font-semibold text-[#A80D47] hover:bg-[#FFF4F8] cursor-pointer"
          >
            Add opt-out
          </button>
        </form>

        {optOuts.length > 0 && (
          <div className="mt-3 divide-y divide-[#F4ECF0]">
            {optOuts.map((o) => (
              <div key={o.id} className="flex items-center justify-between py-2.5 text-xs">
                <div>
                  <span className="font-mono font-bold text-[#15050D]">{o.phone}</span>
                  {o.reason && <span className="ml-2 text-[#6E5563]">· {o.reason}</span>}
                </div>
                <button
                  type="button"
                  onClick={() => void handleDeleteOptOut(o.id)}
                  className="rounded-lg p-1.5 text-[#6E5563] hover:text-[#B91C1C] cursor-pointer"
                  aria-label={`Remove ${o.phone}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Message Log */}
      <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
        <h3 className="font-display text-sm font-bold text-[#15050D]">
          SMS message log ({messages.length})
        </h3>
        {messages.length === 0 ? (
          <p className="mt-3 text-xs text-[#7A5C6E]">
            Queued, sent, delivered, and failed SMS records will appear here.
          </p>
        ) : (
          <div className="mt-3 divide-y divide-[#F4ECF0]">
            {messages.map((m) => (
              <div key={m.id} className="flex flex-col gap-1.5 py-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-[#15050D]">{m.recipient}</span>
                    <span
                      className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                        m.status === 'delivered' || m.status === 'sent'
                          ? 'bg-[#ECFDF5] text-[#059669]'
                          : m.status === 'failed'
                            ? 'bg-[#FEF2F2] text-[#B91C1C]'
                            : 'bg-[#FFF7ED] text-[#C2410C]'
                      }`}
                    >
                      {(m.status === 'delivered' || m.status === 'sent') && (
                        <CheckCircle2 className="h-2.5 w-2.5" />
                      )}
                      {m.status}
                    </span>
                    <span className="text-[10px] text-[#7A5C6E]">
                      {m.parts} part{m.parts > 1 ? 's' : ''} · {m.encoding === 'unicode' ? 'Unicode' : 'GSM-7'}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-[#4D3041] break-words">{m.body}</p>
                  {m.error && <p className="mt-0.5 text-[11px] text-[#B91C1C]">{m.error}</p>}
                </div>
                <span className="shrink-0 text-[10px] text-[#8E7483] tabular-nums">
                  {new Date(m.createdAt).toLocaleString('en-US', {
                    month: 'short',
                    day: 'numeric',
                    hour: 'numeric',
                    minute: '2-digit',
                  })}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Setup Guide Placeholder Modal (ready for user's guide) */}
      {showGuideModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#15050D]/55 p-4"
          role="dialog"
          aria-modal="true"
          onClick={() => setShowGuideModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-md rounded-3xl border border-[#EFE2EA] bg-white p-6 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <h3 className="font-display text-lg font-bold text-[#15050D]">
                SMSGate setup guide
              </h3>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <ol className="mt-4 list-decimal space-y-2 pl-5 text-xs leading-relaxed text-[#4D3041]">
              <li>Install SMS Gateway for Android (SMSGate) on your studio phone with an active mobile SIM.</li>
              <li>Enable Cloud Server mode inside the app and copy your generated username and password.</li>
              <li>Paste them here, set your daily SMS limit (default 100), and tap <strong>Save</strong>.</li>
              <li>Optionally add your webhook signing key from SMSGate <em>Settings → Webhooks</em> for instant delivery receipts.</li>
            </ol>
            <p className="mt-4 rounded-xl bg-[#FCF9FB] p-3 text-[11px] text-[#6E5563]">
              Your custom step-by-step setup guide link can be dropped right here once you share it.
            </p>
          </div>
        </div>
      )}
    </div>
  );
};
