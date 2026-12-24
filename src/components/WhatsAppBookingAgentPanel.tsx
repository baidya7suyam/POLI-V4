import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertCircle,
  Bot,
  CalendarCheck2,
  CheckCircle2,
  Copy,
  Hand,
  MessageSquare,
  PauseCircle,
  PlayCircle,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Unplug,
  UserCheck,
  X,
} from 'lucide-react';
import { authFetch } from '../lib/firebase';

type AgentSubTab = 'simulator' | 'chats' | 'handoffs' | 'bookings' | 'setup';
type ConnState = 'open' | 'connecting' | 'close';

interface SalonAgentStatus {
  id: number;
  name: string;
  instanceName: string;
  timezone: string;
  businessHoursOpen: string;
  businessHoursClose: string;
  botEnabled: boolean;
  connectionState: ConnState;
  lastQrBase64: string | null;
}

interface AgentConversation {
  id: number;
  customerPhone: string;
  customerName: string;
  status: 'active' | 'paused_staff' | 'handoff_open';
  pausedByStaff: boolean;
  handoffReason: string | null;
  lastMessageAt: string;
  lastMessagePreview: string;
  lastMessageSender: 'customer' | 'bot' | 'staff' | null;
}

interface AgentMessage {
  id: number;
  conversationId: number;
  direction: 'inbound' | 'outbound';
  senderType: 'customer' | 'bot' | 'staff';
  body: string;
  toolSummary: string | null;
  createdAt: string;
}

interface AgentBooking {
  id: number;
  customerPhone: string;
  customerName: string;
  serviceName: string;
  priceNpr: number;
  durationMin: number;
  staffName: string | null;
  startTime: string;
  status: 'confirmed' | 'rescheduled' | 'cancelled';
}

interface WhatsAppBookingAgentPanelProps {
  studioName: string;
  onNotify: (msg: string) => void;
}

const DEMO_STORE_KEY = 'poli_wa_booking_agent_demo_v1';

interface DemoAgentStore {
  salon: SalonAgentStatus;
  conversations: AgentConversation[];
  messages: Record<number, AgentMessage[]>;
  bookings: AgentBooking[];
}

function makeDemoStore(studioName: string): DemoAgentStore {
  const now = Date.now();
  const iso = (minOffset: number) => new Date(now + minOffset * 60_000).toISOString();
  return {
    salon: {
      id: 1,
      name: studioName,
      instanceName: 'poli_demo_salon_1',
      timezone: 'Asia/Kathmandu',
      businessHoursOpen: '09:30',
      businessHoursClose: '19:30',
      botEnabled: true,
      connectionState: 'open',
      lastQrBase64: null,
    },
    conversations: [
      {
        id: 101,
        customerPhone: '9779841008821',
        customerName: 'Aarohi Thapa',
        status: 'active',
        pausedByStaff: false,
        handoffReason: null,
        lastMessageAt: iso(-4),
        lastMessagePreview: 'Confirmed! Your Rose Builder Gel Manicure is booked for tomorrow at 11:00 AM.',
        lastMessageSender: 'bot',
      },
      {
        id: 102,
        customerPhone: '9779803445512',
        customerName: 'Prativa Gurung',
        status: 'handoff_open',
        pausedByStaff: true,
        handoffReason: 'Customer asked for custom bridal group quote (6 people).',
        lastMessageAt: iso(-18),
        lastMessagePreview: 'Namaste, malai bridal group package ko discount kati huncha bhanera staff sanga kura garnu cha.',
        lastMessageSender: 'customer',
      },
      {
        id: 103,
        customerPhone: '9779851223344',
        customerName: 'Shruti KC',
        status: 'paused_staff',
        pausedByStaff: true,
        handoffReason: 'Staff replied manually',
        lastMessageAt: iso(-95),
        lastMessagePreview: 'Sure Shruti, we reserved Anisha for your keratin lash lift at 2:00 PM!',
        lastMessageSender: 'staff',
      },
    ],
    messages: {
      101: [
        {
          id: 1,
          conversationId: 101,
          direction: 'inbound',
          senderType: 'customer',
          body: 'Malai bholi gel nail garnu cha, kati price cha ani slot cha?',
          toolSummary: null,
          createdAt: iso(-8),
        },
        {
          id: 2,
          conversationId: 101,
          direction: 'outbound',
          senderType: 'bot',
          body: 'Namaste Aarohi! Hamro Rose Builder Gel Manicure (60 min) NPR 1,800 cha. Bholi 10:00 AM, 11:00 AM, ra 2:00 PM slot khali cha (Asia/Kathmandu). K kunai slot confirm gardim?',
          toolSummary: 'list_services, check_slots',
          createdAt: iso(-7),
        },
        {
          id: 3,
          conversationId: 101,
          direction: 'inbound',
          senderType: 'customer',
          body: 'Hajur, bholi 11:00 AM confirm gardinus.',
          toolSummary: null,
          createdAt: iso(-5),
        },
        {
          id: 4,
          conversationId: 101,
          direction: 'outbound',
          senderType: 'bot',
          body: 'Confirmed! Your Rose Builder Gel Manicure is booked for tomorrow at 11:00 AM.',
          toolSummary: 'create_booking',
          createdAt: iso(-4),
        },
      ],
      102: [
        {
          id: 5,
          conversationId: 102,
          direction: 'inbound',
          senderType: 'customer',
          body: 'Namaste, malai bridal group package ko discount kati huncha bhanera staff sanga kura garnu cha.',
          toolSummary: null,
          createdAt: iso(-18),
        },
        {
          id: 6,
          conversationId: 102,
          direction: 'outbound',
          senderType: 'bot',
          body: 'Namaste Prativa! Maile bot pause gareko chu ra hamro salon team lai notify gareko chu. Tapai sanga staff chittai kura garnuhuncha.',
          toolSummary: 'handoff_to_staff',
          createdAt: iso(-17),
        },
      ],
      103: [
        {
          id: 7,
          conversationId: 103,
          direction: 'inbound',
          senderType: 'customer',
          body: 'Can I request Anisha specifically for my lash lift tomorrow at 2 PM?',
          toolSummary: null,
          createdAt: iso(-100),
        },
        {
          id: 8,
          conversationId: 103,
          direction: 'outbound',
          senderType: 'staff',
          body: 'Sure Shruti, we reserved Anisha for your keratin lash lift at 2:00 PM!',
          toolSummary: null,
          createdAt: iso(-95),
        },
      ],
    },
    bookings: [
      {
        id: 201,
        customerPhone: '9779841008821',
        customerName: 'Aarohi Thapa',
        serviceName: 'Rose Builder Gel Manicure',
        priceNpr: 1800,
        durationMin: 60,
        staffName: 'Anisha Shrestha',
        startTime: iso(24 * 60),
        status: 'confirmed',
      },
      {
        id: 202,
        customerPhone: '9779851223344',
        customerName: 'Shruti KC',
        serviceName: 'Keratin Lash Lift & Brow Shape',
        priceNpr: 2200,
        durationMin: 55,
        staffName: 'Shreya Maharjan',
        startTime: iso(27 * 60),
        status: 'rescheduled',
      },
    ],
  };
}

function readDemoStore(studioName: string): DemoAgentStore {
  if (typeof window === 'undefined') return makeDemoStore(studioName);
  try {
    const raw = window.localStorage.getItem(DEMO_STORE_KEY);
    return raw ? (JSON.parse(raw) as DemoAgentStore) : makeDemoStore(studioName);
  } catch {
    return makeDemoStore(studioName);
  }
}

function formatKtm(iso: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: 'Asia/Kathmandu',
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export const WhatsAppBookingAgentPanel: React.FC<WhatsAppBookingAgentPanelProps> = ({
  studioName,
  onNotify,
}) => {
  const [subTab, setSubTab] = useState<AgentSubTab>('simulator');
  const [loading, setLoading] = useState(true);
  const [previewMode, setPreviewMode] = useState(true);
  const [simInput, setSimInput] = useState('');
  const [simCustomerName, setSimCustomerName] = useState('Sita Sharma');
  const [simPendingBooking, setSimPendingBooking] = useState<{
    action: 'create' | 'reschedule' | 'cancel';
    serviceName: string;
    priceNpr: number;
    durationMin: number;
    timeLabel: string;
    bookingId?: number;
  } | null>(null);

  const [readiness, setReadiness] = useState({
    dbConfigured: false,
    provider: 'evolution',
    providerConfigured: false,
    geminiConfigured: false,
    webhookSecretConfigured: false,
    webhookUrl: '',
  });

  const [demoStore, setDemoStore] = useState<DemoAgentStore>(() => readDemoStore(studioName));
  const [salon, setSalon] = useState<SalonAgentStatus>(() => demoStore.salon);
  const [conversations, setConversations] = useState<AgentConversation[]>(() => demoStore.conversations);
  const [selectedConvId, setSelectedConvId] = useState<number | null>(
    () => demoStore.conversations[0]?.id ?? null,
  );
  const [messages, setMessages] = useState<AgentMessage[]>(
    () => (demoStore.conversations[0] ? demoStore.messages[demoStore.conversations[0].id] || [] : []),
  );
  const [bookings, setBookings] = useState<AgentBooking[]>(() => demoStore.bookings);

  const [search, setSearch] = useState('');
  const [replyDraft, setReplyDraft] = useState('');
  const [busy, setBusy] = useState(false);

  // QR Modal
  const [qrOpen, setQrOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [qrMessage, setQrMessage] = useState('');

  useEffect(() => {
    if (!previewMode) return;
    try {
      window.localStorage.setItem(DEMO_STORE_KEY, JSON.stringify(demoStore));
    } catch {
      // ignore storage quota errors
    }
  }, [demoStore, previewMode]);

  const loadLiveStatus = useCallback(async () => {
    setLoading(true);
    try {
      const healthRes = await fetch('/api/health');
      const health = healthRes.ok
        ? ((await healthRes.json()) as { dbConfigured?: boolean; mockMode?: boolean })
        : { dbConfigured: false, mockMode: true };

      if (!health.dbConfigured) {
        setPreviewMode(true);
        setReadiness((prev) => ({
          ...prev,
          dbConfigured: false,
          webhookUrl: `${window.location.origin}/api/whatsapp-agent/webhook`,
        }));
        setLoading(false);
        return;
      }

      const res = await authFetch('/api/whatsapp-agent/admin/status');
      if (!res.ok) {
        // Fallback to preview state if not signed in yet
        setPreviewMode(true);
        setReadiness((prev) => ({
          ...prev,
          dbConfigured: true,
          webhookUrl: `${window.location.origin}/api/whatsapp-agent/webhook`,
        }));
        setLoading(false);
        return;
      }

      const data = await res.json();
      setPreviewMode(false);
      setReadiness({
        dbConfigured: Boolean(data.dbConfigured),
        provider: data.provider || 'evolution',
        providerConfigured: Boolean(data.providerConfigured),
        geminiConfigured: Boolean(data.geminiConfigured),
        webhookSecretConfigured: Boolean(data.webhookSecretConfigured),
        webhookUrl: data.webhookUrl || `${window.location.origin}/api/whatsapp-agent/webhook`,
      });
      if (data.salon) {
        setSalon(data.salon);
      }

      const [convRes, bookRes] = await Promise.all([
        authFetch('/api/whatsapp-agent/admin/conversations'),
        authFetch('/api/whatsapp-agent/admin/bookings'),
      ]);
      if (convRes.ok) {
        const cj = await convRes.json();
        const rows = (cj.conversations || []) as AgentConversation[];
        setConversations(rows);
        if (rows[0] && !selectedConvId) {
          setSelectedConvId(rows[0].id);
        }
      }
      if (bookRes.ok) {
        const bj = await bookRes.json();
        setBookings((bj.bookings || []) as AgentBooking[]);
      }
    } catch {
      setPreviewMode(true);
    } finally {
      setLoading(false);
    }
  }, [selectedConvId]);

  useEffect(() => {
    void loadLiveStatus();
  }, [loadLiveStatus]);

  useEffect(() => {
    if (!selectedConvId) {
      setMessages([]);
      return;
    }
    if (previewMode) {
      setMessages(demoStore.messages[selectedConvId] || []);
      return;
    }
    let alive = true;
    authFetch(`/api/whatsapp-agent/admin/conversations/${selectedConvId}/messages`)
      .then((r) => (r.ok ? r.json() : { messages: [] }))
      .then((data) => {
        if (alive) setMessages((data.messages || []) as AgentMessage[]);
      })
      .catch(() => {
        if (alive) setMessages([]);
      });
    return () => {
      alive = false;
    };
  }, [selectedConvId, previewMode, demoStore.messages]);

  const openHandoffs = useMemo(
    () => conversations.filter((c) => c.status === 'handoff_open'),
    [conversations],
  );

  const visibleConversations = useMemo(() => {
    const base = subTab === 'handoffs' ? openHandoffs : conversations;
    const q = search.trim().toLowerCase();
    if (!q) return base;
    return base.filter(
      (c) =>
        c.customerName.toLowerCase().includes(q) ||
        c.customerPhone.includes(q) ||
        c.lastMessagePreview.toLowerCase().includes(q),
    );
  }, [conversations, openHandoffs, subTab, search]);

  const selectedConv = useMemo(
    () => conversations.find((c) => c.id === selectedConvId) || null,
    [conversations, selectedConvId],
  );

  const handleToggleBot = async () => {
    const nextEnabled = !salon.botEnabled;
    if (previewMode) {
      const updatedSalon = { ...salon, botEnabled: nextEnabled };
      setSalon(updatedSalon);
      setDemoStore((prev) => ({ ...prev, salon: updatedSalon }));
      onNotify(nextEnabled ? 'Booking bot enabled' : 'Booking bot paused for all chats');
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch('/api/whatsapp-agent/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ botEnabled: nextEnabled }),
      });
      if (!res.ok) throw new Error('Unable to update bot state.');
      setSalon((prev) => ({ ...prev, botEnabled: nextEnabled }));
      onNotify(nextEnabled ? 'Booking bot enabled' : 'Booking bot paused');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to toggle bot.');
    } finally {
      setBusy(false);
    }
  };

  const handleConnectQr = async () => {
    setQrOpen(true);
    setQrDataUrl(null);
    setQrMessage('');

    if (previewMode) {
      setQrMessage('Preview QR shown below. Connect your external Evolution API v2.3.7 server to generate a live WhatsApp pairing QR.');
      try {
        const url = await QRCode.toDataURL(`EVOLUTION-PREVIEW:${salon.instanceName}`, {
          width: 220,
          margin: 1,
        });
        setQrDataUrl(url);
      } catch {
        setQrDataUrl(null);
      }
      return;
    }

    setBusy(true);
    try {
      const res = await authFetch('/api/whatsapp-agent/admin/connect', { method: 'POST' });
      const data = await res.json();
      if (!res.ok) {
        setQrMessage(data.error || 'Could not fetch QR code from Evolution API.');
        return;
      }
      setSalon((prev) => ({ ...prev, connectionState: data.state || 'connecting' }));
      if (data.state === 'open') {
        setQrMessage('WhatsApp is already connected.');
      } else if (data.qrBase64) {
        setQrDataUrl(data.qrBase64);
        setQrMessage('Open WhatsApp on the salon phone → Linked Devices → Link a device and scan.');
      } else {
        setQrMessage('Waiting for QR code from Evolution API. Tap refresh in a few seconds.');
      }
    } catch {
      setQrMessage('Network error while contacting server.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisconnect = async () => {
    if (previewMode) {
      const updatedSalon: SalonAgentStatus = { ...salon, connectionState: 'close', lastQrBase64: null };
      setSalon(updatedSalon);
      setDemoStore((prev) => ({ ...prev, salon: updatedSalon }));
      onNotify('Disconnected preview WhatsApp instance');
      return;
    }
    setBusy(true);
    try {
      const res = await authFetch('/api/whatsapp-agent/admin/disconnect', { method: 'POST' });
      if (!res.ok) throw new Error('Failed to disconnect');
      setSalon((prev) => ({ ...prev, connectionState: 'close', lastQrBase64: null }));
      onNotify('WhatsApp disconnected');
    } catch {
      onNotify('Could not disconnect instance');
    } finally {
      setBusy(false);
    }
  };

  const handleHandoffToggle = async (conv: AgentConversation, action: 'pause' | 'resume') => {
    const nextStatus = action === 'resume' ? 'active' : 'paused_staff';
    const nextPaused = action !== 'resume';

    if (previewMode) {
      const nextConvs = conversations.map((c) =>
        c.id === conv.id
          ? {
              ...c,
              status: nextStatus as AgentConversation['status'],
              pausedByStaff: nextPaused,
              handoffReason: action === 'resume' ? null : 'Staff took over conversation',
            }
          : c,
      );
      setConversations(nextConvs);
      setDemoStore((prev) => ({ ...prev, conversations: nextConvs }));
      onNotify(action === 'resume' ? 'Bot resumed for this chat' : 'Bot paused — staff took over');
      return;
    }

    setBusy(true);
    try {
      const res = await authFetch(`/api/whatsapp-agent/admin/conversations/${conv.id}/handoff`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      });
      if (!res.ok) throw new Error('Failed');
      setConversations((prev) =>
        prev.map((c) =>
          c.id === conv.id
            ? {
                ...c,
                status: nextStatus,
                pausedByStaff: nextPaused,
                handoffReason: action === 'resume' ? null : 'Staff took over conversation',
              }
            : c,
        ),
      );
      onNotify(action === 'resume' ? 'Bot resumed for this customer' : 'Bot paused for staff takeover');
    } catch {
      onNotify('Unable to update handoff state');
    } finally {
      setBusy(false);
    }
  };

  const handleStaffReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedConv || !replyDraft.trim()) return;
    const text = replyDraft.trim();

    if (previewMode) {
      const newMsg: AgentMessage = {
        id: Date.now(),
        conversationId: selectedConv.id,
        direction: 'outbound',
        senderType: 'staff',
        body: text,
        toolSummary: null,
        createdAt: new Date().toISOString(),
      };
      const nextMsgs = [...(demoStore.messages[selectedConv.id] || []), newMsg];
      const nextConvs = conversations.map((c) =>
        c.id === selectedConv.id
          ? {
              ...c,
              status: 'paused_staff' as const,
              pausedByStaff: true,
              handoffReason: 'Staff replied manually',
              lastMessagePreview: text,
              lastMessageSender: 'staff' as const,
              lastMessageAt: newMsg.createdAt,
            }
          : c,
      );
      setConversations(nextConvs);
      setMessages(nextMsgs);
      setDemoStore((prev) => ({
        ...prev,
        conversations: nextConvs,
        messages: { ...prev.messages, [selectedConv.id]: nextMsgs },
      }));
      setReplyDraft('');
      onNotify('Staff reply logged (bot paused for this chat)');
      return;
    }

    setBusy(true);
    try {
      const res = await authFetch(`/api/whatsapp-agent/admin/conversations/${selectedConv.id}/reply`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text }),
      });
      if (!res.ok) throw new Error('Reply failed');
      const data = await res.json();
      setMessages((prev) => [...prev, data.message as AgentMessage]);
      setConversations((prev) =>
        prev.map((c) =>
          c.id === selectedConv.id
            ? {
                ...c,
                status: 'paused_staff',
                pausedByStaff: true,
                handoffReason: 'Staff replied manually',
                lastMessagePreview: text,
                lastMessageSender: 'staff',
                lastMessageAt: new Date().toISOString(),
              }
            : c,
        ),
      );
      setReplyDraft('');
      onNotify('Reply sent and bot paused');
    } catch {
      onNotify('Could not send staff reply');
    } finally {
      setBusy(false);
    }
  };

  const stateLabel =
    salon.connectionState === 'open'
      ? 'Connected'
      : salon.connectionState === 'connecting'
        ? 'Waiting for QR scan'
        : 'Disconnected';

  const stateColor =
    salon.connectionState === 'open'
      ? 'text-[#15803D]'
      : salon.connectionState === 'connecting'
        ? 'text-[#B45309]'
        : 'text-[#B5134D]';

  return (
    <div className="space-y-6">
      {/* Top Status & Controls Card */}
      <section className="rounded-3xl border border-[#EADCE4] bg-white p-5 sm:p-6">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <h2 className="font-display text-lg font-bold text-[#210614]">
                WhatsApp Booking Agent
              </h2>
              <span className="text-xs text-[#C5B0BC]" aria-hidden="true">·</span>
              <span className={`text-xs font-semibold ${stateColor}`}>{stateLabel}</span>
              {previewMode && (
                <>
                  <span className="text-xs text-[#C5B0BC]" aria-hidden="true">·</span>
                  <span className="text-xs font-medium text-[#7A5C6E]">Preview mode</span>
                </>
              )}
            </div>
            <p className="text-xs text-[#6E5563]">
              Instance <code className="font-mono text-[#210614]">{salon.instanceName}</code> ·{' '}
              {salon.timezone} · Hours {salon.businessHoursOpen}–{salon.businessHoursClose} ·
              English, Nepali &amp; Romanized Nepali
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {/* Master Bot On / Off Toggle */}
            <button
              type="button"
              disabled={busy}
              onClick={handleToggleBot}
              className={`inline-flex min-h-[40px] items-center gap-2 rounded-full border px-4 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                salon.botEnabled
                  ? 'border-[#BCE0C7] bg-[#F3FBF5] text-[#15803D]'
                  : 'border-[#EADCE4] bg-[#FAF6F8] text-[#6E5563]'
              }`}
            >
              <Bot className="h-3.5 w-3.5" />
              <span>{salon.botEnabled ? 'Bot ON' : 'Bot OFF'}</span>
            </button>

            <button
              type="button"
              disabled={busy}
              onClick={handleConnectQr}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#210614] px-4 text-xs font-semibold text-white hover:bg-[#A80D47] whitespace-nowrap cursor-pointer"
            >
              <QrCode className="h-3.5 w-3.5" />
              <span>{salon.connectionState === 'open' ? 'View QR / Status' : 'Connect by QR'}</span>
            </button>

            {salon.connectionState === 'open' && (
              <button
                type="button"
                disabled={busy}
                onClick={handleDisconnect}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#EADCE4] px-3.5 text-xs font-semibold text-[#6E5563] hover:border-[#B5134D] hover:text-[#B5134D] whitespace-nowrap cursor-pointer"
              >
                <Unplug className="h-3.5 w-3.5" />
                <span>Disconnect</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => void loadLiveStatus()}
              aria-label="Refresh WhatsApp agent status"
              className="flex h-10 w-10 items-center justify-center rounded-full border border-[#EADCE4] text-[#6E5563] hover:border-[#210614] hover:text-[#210614] cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Workspace Sub-tabs */}
        <div className="mt-5 flex flex-wrap items-center gap-1 border-t border-[#F2E9EE] pt-4">
          {(
            [
              { id: 'simulator', label: 'Try Bot (Preview)', icon: Bot },
              { id: 'chats', label: `Chat log (${conversations.length})`, icon: MessageSquare },
              { id: 'handoffs', label: `Handoffs (${openHandoffs.length})`, icon: Hand },
              { id: 'bookings', label: `Bookings (${bookings.length})`, icon: CalendarCheck2 },
              { id: 'setup', label: 'Evolution Setup', icon: CheckCircle2 },
            ] as const
          ).map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#210614] text-white'
                    : 'text-[#6E5563] hover:bg-[#F6EEF2] hover:text-[#210614]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* INTERACTIVE PREVIEW SIMULATOR (No keys needed!) */}
      {subTab === 'simulator' && (() => {
        const SIM_CONV_ID = 900;
        const simConv = conversations.find((c) => c.id === SIM_CONV_ID);
        const simMessages = demoStore.messages[SIM_CONV_ID] || [
          {
            id: 9001,
            conversationId: SIM_CONV_ID,
            direction: 'outbound' as const,
            senderType: 'bot' as const,
            body: `Namaste! Welcome to ${studioName}. Send a message in English, नेपाली, or Romanized Nepali to test service prices, Asia/Kathmandu slots, confirmations, reschedules, cancellations, or staff handoff.`,
            toolSummary: null,
            createdAt: new Date().toISOString(),
          },
        ];

        const runSimulatedTurn = (rawText: string) => {
          const text = rawText.trim();
          if (!text) return;
          const lower = text.toLowerCase();
          const nowIso = new Date().toISOString();
          const userMsg: AgentMessage = {
            id: Date.now(),
            conversationId: SIM_CONV_ID,
            direction: 'inbound',
            senderType: 'customer',
            body: text,
            toolSummary: null,
            createdAt: nowIso,
          };

          const existingMsgs = demoStore.messages[SIM_CONV_ID] || simMessages;

          // Respect Bot OFF or Staff Takeover pause!
          if (!salon.botEnabled || simConv?.pausedByStaff || simConv?.status === 'handoff_open') {
            const nextMsgs = [...existingMsgs, userMsg];
            const nextConvs = simConv
              ? conversations.map((c) =>
                  c.id === SIM_CONV_ID
                    ? { ...c, lastMessagePreview: text, lastMessageSender: 'customer' as const, lastMessageAt: nowIso }
                    : c,
                )
              : [
                  {
                    id: SIM_CONV_ID,
                    customerPhone: '9779841009999',
                    customerName: simCustomerName,
                    status: 'paused_staff' as const,
                    pausedByStaff: true,
                    handoffReason: 'Bot paused — waiting for staff',
                    lastMessageAt: nowIso,
                    lastMessagePreview: text,
                    lastMessageSender: 'customer' as const,
                  },
                  ...conversations,
                ];
            setConversations(nextConvs);
            setDemoStore((prev) => ({
              ...prev,
              conversations: nextConvs,
              messages: { ...prev.messages, [SIM_CONV_ID]: nextMsgs },
            }));
            setSimInput('');
            onNotify('Bot is paused — message logged silently for staff');
            return;
          }

          let replyBody = '';
          let toolSummary = '';
          let nextBookings = bookings;
          let nextStatus: AgentConversation['status'] = 'active';
          let nextPaused = false;
          let nextReason: string | null = null;

          const isConfirm = /\b(yes|confirm|hajur|ok|sure|garnus|gardinus|हुन्छ|पक्का)\b/i.test(text);
          const isHandoff = /\b(human|staff|manager|owner|complaint|discount|bridal group|kura garnu)\b/i.test(lower);
          const isCancel = /\b(cancel|delete|हटाउन|क्यान्सल)\b/i.test(lower);
          const isReschedule = /\b(reschedule|change time|move|sarne|सार्नु)\b/i.test(lower);
          const isServices = /\b(service|price|cost|kati|rate|menu|list|सेवा|मूल्य)\b/i.test(lower);
          const isNail = /\b(nail|gel|manicure|pedicure|नेल)\b/i.test(lower);
          const isFacial = /\b(facial|skin|glow|फेशियल)\b/i.test(lower);

          if (isConfirm && simPendingBooking) {
            if (simPendingBooking.action === 'create') {
              const slotDate = new Date(Date.now() + 24 * 60 * 60_000);
              slotDate.setHours(11, 0, 0, 0);
              const createdBooking: AgentBooking = {
                id: Math.floor(300 + Math.random() * 600),
                customerPhone: '9779841009999',
                customerName: simCustomerName,
                serviceName: simPendingBooking.serviceName,
                priceNpr: simPendingBooking.priceNpr,
                durationMin: simPendingBooking.durationMin,
                staffName: 'Anisha Shrestha',
                startTime: slotDate.toISOString(),
                status: 'confirmed',
              };
              nextBookings = [createdBooking, ...bookings];
              setBookings(nextBookings);
              toolSummary = 'create_booking';
              replyBody = `Confirmed! Booking #${createdBooking.id} — ${createdBooking.serviceName} (NPR ${createdBooking.priceNpr.toLocaleString('en-US')}) with Anisha Shrestha at ${simPendingBooking.timeLabel} (Asia/Kathmandu). Check the Bookings tab!`;
              onNotify(`Preview booking #${createdBooking.id} created`);
            } else if (simPendingBooking.action === 'reschedule' && simPendingBooking.bookingId) {
              nextBookings = bookings.map((b) =>
                b.id === simPendingBooking.bookingId ? { ...b, status: 'rescheduled' as const } : b,
              );
              setBookings(nextBookings);
              toolSummary = 'reschedule_booking';
              replyBody = `Done! Booking #${simPendingBooking.bookingId} has been rescheduled to ${simPendingBooking.timeLabel} (Asia/Kathmandu).`;
              onNotify(`Preview booking #${simPendingBooking.bookingId} rescheduled`);
            } else if (simPendingBooking.action === 'cancel' && simPendingBooking.bookingId) {
              nextBookings = bookings.map((b) =>
                b.id === simPendingBooking.bookingId ? { ...b, status: 'cancelled' as const } : b,
              );
              setBookings(nextBookings);
              toolSummary = 'cancel_booking';
              replyBody = `Your booking #${simPendingBooking.bookingId} is now cancelled. Message anytime to rebook!`;
              onNotify(`Preview booking #${simPendingBooking.bookingId} cancelled`);
            }
            setSimPendingBooking(null);
          } else if (isHandoff) {
            toolSummary = 'handoff_to_staff';
            nextStatus = 'handoff_open';
            nextPaused = true;
            nextReason = 'Preview customer requested human staff assistance.';
            replyBody = 'Maile bot pause gareko chu ra hamro salon staff lai notify gareko chu. A team member will reply to you shortly from the Handoffs tab.';
            onNotify('Conversation moved to Handoffs queue & bot paused');
          } else if (isCancel) {
            const ownActive = bookings.find(
              (b) => b.customerPhone === '9779841009999' && b.status !== 'cancelled',
            ) || bookings.find((b) => b.status !== 'cancelled');
            if (ownActive) {
              setSimPendingBooking({
                action: 'cancel',
                serviceName: ownActive.serviceName,
                priceNpr: ownActive.priceNpr,
                durationMin: ownActive.durationMin,
                timeLabel: formatKtm(ownActive.startTime),
                bookingId: ownActive.id,
              });
              toolSummary = 'cancel_booking (awaiting confirm)';
              replyBody = `Please confirm: would you like to cancel #${ownActive.id} (${ownActive.serviceName} at ${formatKtm(ownActive.startTime)})? Reply "Yes confirm" to cancel.`;
            } else {
              replyBody = 'I could not find any active booking for your WhatsApp number.';
            }
          } else if (isReschedule) {
            const ownActive = bookings.find(
              (b) => b.customerPhone === '9779841009999' && b.status !== 'cancelled',
            ) || bookings.find((b) => b.status !== 'cancelled');
            if (ownActive) {
              setSimPendingBooking({
                action: 'reschedule',
                serviceName: ownActive.serviceName,
                priceNpr: ownActive.priceNpr,
                durationMin: ownActive.durationMin,
                timeLabel: 'Tomorrow · 3:30 PM',
                bookingId: ownActive.id,
              });
              toolSummary = 'check_slots';
              replyBody = `Tomorrow at 3:30 PM (Asia/Kathmandu) is free for #${ownActive.id} (${ownActive.serviceName}). Reply "Yes confirm" to reschedule.`;
            } else {
              replyBody = 'No active booking found under your WhatsApp number to reschedule.';
            }
          } else if (isNail) {
            setSimPendingBooking({
              action: 'create',
              serviceName: 'Rose Builder Gel Manicure',
              priceNpr: 1800,
              durationMin: 60,
              timeLabel: 'Tomorrow · 11:00 AM',
            });
            toolSummary = 'list_services, check_slots';
            replyBody = 'Namaste! Hamro Rose Builder Gel Manicure (60 min) NPR 1,800 cha. Bholi 10:00 AM, 11:00 AM, ra 2:00 PM khali cha (Asia/Kathmandu). Tomorrow 11:00 AM confirm gardim? Reply "Yes confirm".';
          } else if (isFacial) {
            setSimPendingBooking({
              action: 'create',
              serviceName: 'Dewy Camellia Ritual Facial',
              priceNpr: 3200,
              durationMin: 65,
              timeLabel: 'Tomorrow · 11:00 AM',
            });
            toolSummary = 'list_services, check_slots';
            replyBody = 'नमस्ते! Dewy Camellia Ritual Facial (65 min) को मूल्य NPR 3,200 हो। भोलि 11:00 AM र 3:30 PM खाली छ (Asia/Kathmandu)। भोलि 11:00 AM पक्का गरूँ? "Yes confirm" लेख्नुहोस्।';
          } else if (isServices) {
            toolSummary = 'list_services';
            replyBody = 'Our salon services:\n• Rose Builder Gel Manicure — NPR 1,800 (60m)\n• Mineral Spa Gel Pedicure — NPR 2,100 (70m)\n• Silk Gloss Blowout & Care — NPR 2,400 (75m)\n• Dewy Camellia Ritual Facial — NPR 3,200 (65m)\n• Keratin Lash Lift & Brow Shape — NPR 2,200 (55m)\nWhich service would you like to check slots for?';
          } else {
            toolSummary = 'list_services';
            replyBody = 'Namaste! Try asking: "What services do you have?", "Malai bholi gel nail garnu cha", "भोलि फेशियलको समय छ?", or "I need staff help".';
          }

          const botMsg: AgentMessage = {
            id: Date.now() + 1,
            conversationId: SIM_CONV_ID,
            direction: 'outbound',
            senderType: 'bot',
            body: replyBody,
            toolSummary,
            createdAt: new Date(Date.now() + 400).toISOString(),
          };

          const nextMsgs = [...existingMsgs, userMsg, botMsg];
          const updatedConv: AgentConversation = {
            id: SIM_CONV_ID,
            customerPhone: '9779841009999',
            customerName: simCustomerName,
            status: nextStatus,
            pausedByStaff: nextPaused,
            handoffReason: nextReason,
            lastMessageAt: botMsg.createdAt,
            lastMessagePreview: replyBody,
            lastMessageSender: 'bot',
          };
          const nextConvs = [
            updatedConv,
            ...conversations.filter((c) => c.id !== SIM_CONV_ID),
          ];
          setConversations(nextConvs);
          setDemoStore((prev) => ({
            ...prev,
            conversations: nextConvs,
            bookings: nextBookings,
            messages: { ...prev.messages, [SIM_CONV_ID]: nextMsgs },
          }));
          setSimInput('');
        };

        return (
          <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            {/* Left Phone-Style Chat Simulator */}
            <div className="flex flex-col overflow-hidden rounded-3xl border border-[#EADCE4] bg-white lg:col-span-7">
              <div className="flex items-center justify-between border-b border-[#F2E9EE] bg-[#1F5E3B] px-5 py-3.5 text-white">
                <div>
                  <p className="text-sm font-bold">{studioName} · WhatsApp Preview</p>
                  <p className="text-[11px] text-white/80">
                    Simulated Evolution webhook + Gemini function calling (no keys needed)
                  </p>
                </div>
                <span className="font-mono text-[11px] text-white/85">
                  {simConv?.pausedByStaff || !salon.botEnabled ? 'Bot paused' : 'Bot live'}
                </span>
              </div>

              <div className="max-h-[360px] flex-1 space-y-3 overflow-y-auto bg-[#F4EFEA] p-5">
                {simMessages.map((m) => {
                  const isInbound = m.senderType === 'customer';
                  return (
                    <div key={m.id} className={`flex flex-col ${isInbound ? 'items-end' : 'items-start'}`}>
                      <div
                        className={`max-w-[84%] whitespace-pre-line rounded-2xl px-4 py-2.5 text-xs leading-relaxed shadow-xs ${
                          isInbound ? 'bg-[#DCF8C6] text-[#111B21]' : 'bg-white text-[#111B21]'
                        }`}
                      >
                        <p>{m.body}</p>
                      </div>
                      <p className="mt-1 px-1 text-[10px] text-[#667781] tabular-nums">
                        {isInbound ? simCustomerName : 'Booking Agent'}
                        {m.toolSummary ? ` · Tools: ${m.toolSummary}` : ''}
                      </p>
                    </div>
                  );
                })}
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  runSimulatedTurn(simInput);
                }}
                className="flex items-center gap-2 border-t border-[#F2E9EE] bg-white p-3.5"
              >
                <input
                  type="text"
                  value={simInput}
                  onChange={(e) => setSimInput(e.target.value)}
                  placeholder='Type English, Nepali, or "Malai bholi gel nail garnu cha"...'
                  className="min-h-[42px] flex-1 rounded-xl border border-[#E5D5DF] bg-[#FCFAFB] px-3.5 text-xs focus:border-[#1F5E3B] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#1F5E3B] px-4 text-xs font-semibold text-white hover:bg-[#17482D] cursor-pointer whitespace-nowrap"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Send</span>
                </button>
              </form>
            </div>

            {/* Right Quick Prompts & Controls */}
            <div className="space-y-4 rounded-3xl border border-[#EADCE4] bg-white p-5 lg:col-span-5">
              <div>
                <h3 className="font-display text-base font-bold text-[#210614]">
                  Test the full workflow
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#6E5563]">
                  Click any sample customer message below to watch the simulated Gemini agent call
                  tools, ask for confirmation, update Bookings, or trigger Staff Handoff.
                </p>
              </div>

              <div className="space-y-2">
                {[
                  { label: 'List services & prices', text: 'What services and prices do you offer?' },
                  { label: 'Book gel nail (Romanized Nepali)', text: 'Malai bholi gel nail garnu cha, slot cha?' },
                  { label: 'Book facial (Devanagari Nepali)', text: 'भोलि फेशियलको समय छ?' },
                  { label: 'Confirm pending booking / change', text: 'Yes confirm' },
                  { label: 'Reschedule my booking', text: 'Can I reschedule my booking to tomorrow?' },
                  { label: 'Cancel my booking', text: 'Cancel my booking please' },
                  { label: 'Trigger human staff handoff', text: 'I want to talk to a human staff for bridal group discount' },
                ].map((q) => (
                  <button
                    key={q.label}
                    type="button"
                    onClick={() => runSimulatedTurn(q.text)}
                    className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#EFE2EA] bg-[#FCFAFB] px-3.5 py-2.5 text-left text-xs transition-colors hover:border-[#C81858] hover:bg-[#FFF5F9] cursor-pointer"
                  >
                    <span className="font-semibold text-[#210614]">{q.label}</span>
                    <span className="text-[11px] text-[#8E7483] whitespace-nowrap">Try →</span>
                  </button>
                ))}
              </div>

              <div className="border-t border-[#F2E9EE] pt-4 text-[11px] text-[#6E5563]">
                <label className="block font-semibold text-[#210614]">Simulated customer name</label>
                <input
                  type="text"
                  value={simCustomerName}
                  onChange={(e) => setSimCustomerName(e.target.value)}
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-[#E5D5DF] px-3 text-xs text-[#210614]"
                />
                <p className="mt-2">
                  Running on preview dummy data (no Evolution, PostgreSQL, or Gemini keys needed).
                  Live webhook security stays fail-closed on the server.
                </p>
              </div>
            </div>
          </section>
        );
      })()}

      {/* CHAT LOG & HANDOFFS INBOX */}
      {(subTab === 'chats' || subTab === 'handoffs') && (
        <section className="grid grid-cols-1 overflow-hidden rounded-3xl border border-[#EADCE4] bg-white lg:grid-cols-12">
          {/* Left Thread List */}
          <div className="border-b border-[#F2E9EE] lg:col-span-4 lg:border-b-0 lg:border-r">
            <div className="border-b border-[#F2E9EE] p-3.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E7483]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search phone or message"
                  className="min-h-[38px] w-full rounded-xl border border-[#E5D5DF] bg-[#FCFAFB] pl-9 pr-3 text-xs focus:border-[#A80D47] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="max-h-[460px] divide-y divide-[#F4ECF0] overflow-y-auto">
              {visibleConversations.length === 0 ? (
                <p className="px-4 py-10 text-center text-xs text-[#6E5563]">
                  {subTab === 'handoffs'
                    ? 'No customers waiting for staff handoff.'
                    : 'No WhatsApp conversations logged yet.'}
                </p>
              ) : (
                visibleConversations.map((conv) => {
                  const selected = conv.id === selectedConvId;
                  return (
                    <button
                      key={conv.id}
                      type="button"
                      onClick={() => setSelectedConvId(conv.id)}
                      className={`w-full px-4 py-3.5 text-left transition-colors cursor-pointer ${
                        selected ? 'bg-[#FFF5F9]' : 'hover:bg-[#FCFAFB]'
                      }`}
                    >
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="truncate text-xs font-bold text-[#210614]">
                          {conv.customerName || conv.customerPhone}
                        </p>
                        <span className="shrink-0 font-mono text-[10px] text-[#8E7483] tabular-nums">
                          {formatKtm(conv.lastMessageAt)}
                        </span>
                      </div>
                      <p className="mt-0.5 font-mono text-[10px] text-[#7A5C6E]">
                        +{conv.customerPhone} ·{' '}
                        <span
                          className={
                            conv.status === 'handoff_open'
                              ? 'font-semibold text-[#B5134D]'
                              : conv.pausedByStaff
                                ? 'font-semibold text-[#B45309]'
                                : 'font-semibold text-[#15803D]'
                          }
                        >
                          {conv.status === 'handoff_open'
                            ? 'Needs staff'
                            : conv.pausedByStaff
                              ? 'Bot paused'
                              : 'Bot active'}
                        </span>
                      </p>
                      <p className="mt-1 truncate text-[11px] text-[#6E5563]">
                        {conv.lastMessagePreview}
                      </p>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Conversation Thread */}
          <div className="flex flex-col lg:col-span-8">
            {selectedConv ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2E9EE] px-5 py-3.5">
                  <div>
                    <p className="text-sm font-bold text-[#210614]">
                      {selectedConv.customerName || 'WhatsApp Guest'}
                    </p>
                    <p className="font-mono text-[11px] text-[#7A5C6E]">
                      +{selectedConv.customerPhone}
                      {selectedConv.handoffReason ? ` · ${selectedConv.handoffReason}` : ''}
                    </p>
                  </div>

                  {selectedConv.pausedByStaff || selectedConv.status === 'handoff_open' ? (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleHandoffToggle(selectedConv, 'resume')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-[#15803D] px-4 text-xs font-semibold text-white hover:bg-[#116631] whitespace-nowrap cursor-pointer"
                    >
                      <PlayCircle className="h-3.5 w-3.5" />
                      <span>Resume bot</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleHandoffToggle(selectedConv, 'pause')}
                      className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-4 text-xs font-semibold text-[#210614] hover:border-[#B5134D] hover:text-[#B5134D] whitespace-nowrap cursor-pointer"
                    >
                      <PauseCircle className="h-3.5 w-3.5" />
                      <span>Take over &amp; pause bot</span>
                    </button>
                  )}
                </div>

                <div className="max-h-[340px] flex-1 space-y-3 overflow-y-auto bg-[#FCF9FB] p-5">
                  {messages.map((m) => {
                    const isInbound = m.senderType === 'customer';
                    return (
                      <div
                        key={m.id}
                        className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
                      >
                        <div
                          className={`max-w-[82%] rounded-2xl px-4 py-2.5 text-xs leading-relaxed ${
                            isInbound
                              ? 'border border-[#EADCE4] bg-white text-[#210614]'
                              : m.senderType === 'staff'
                                ? 'bg-[#210614] text-white'
                                : 'bg-[#A80D47] text-white'
                          }`}
                        >
                          <p>{m.body}</p>
                        </div>
                        <p className="mt-1 px-1 text-[10px] text-[#8E7483] tabular-nums">
                          {m.senderType === 'customer'
                            ? 'Customer'
                            : m.senderType === 'staff'
                              ? 'Staff'
                              : 'Gemini Bot'}
                          {m.toolSummary ? ` · Tools: ${m.toolSummary}` : ''} ·{' '}
                          {formatKtm(m.createdAt)}
                        </p>
                      </div>
                    );
                  })}
                </div>

                <form
                  onSubmit={handleStaffReply}
                  className="flex items-center gap-2 border-t border-[#F2E9EE] bg-white p-3.5"
                >
                  <input
                    type="text"
                    value={replyDraft}
                    onChange={(e) => setReplyDraft(e.target.value)}
                    placeholder="Reply as staff (automatically pauses the bot for this chat)"
                    className="min-h-[42px] flex-1 rounded-xl border border-[#E5D5DF] bg-[#FCFAFB] px-3.5 text-xs focus:border-[#210614] focus:bg-white focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={busy || !replyDraft.trim()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-xl bg-[#210614] px-4 text-xs font-semibold text-white hover:bg-[#A80D47] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>Send</span>
                  </button>
                </form>
              </>
            ) : (
              <div className="flex flex-1 flex-col items-center justify-center p-12 text-center">
                <UserCheck className="h-7 w-7 text-[#CBB6C3]" />
                <p className="mt-2 text-xs text-[#6E5563]">
                  Select a WhatsApp conversation to view chat history and manage handoffs.
                </p>
              </div>
            )}
          </div>
        </section>
      )}

      {/* BOOKINGS CREATED BY AGENT */}
      {subTab === 'bookings' && (
        <section className="overflow-hidden rounded-3xl border border-[#EADCE4] bg-white">
          <div className="border-b border-[#F2E9EE] px-5 py-4">
            <h3 className="font-display text-base font-bold text-[#210614]">
              WhatsApp agent bookings
            </h3>
            <p className="text-xs text-[#6E5563]">
              Double-booking safe · Stored in PostgreSQL (`wa_bookings`) with Asia/Kathmandu times.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs">
              <thead>
                <tr className="border-b border-[#F2E9EE] text-[11px] font-semibold text-[#6E5563]">
                  <th className="px-5 py-3">Customer</th>
                  <th className="px-4 py-3">Service</th>
                  <th className="px-4 py-3">Staff</th>
                  <th className="px-4 py-3">Time (Asia/Kathmandu)</th>
                  <th className="px-4 py-3 text-right">Price</th>
                  <th className="px-5 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F4ECF0]">
                {bookings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="px-5 py-10 text-center text-[#6E5563]">
                      No WhatsApp bookings yet.
                    </td>
                  </tr>
                ) : (
                  bookings.map((b) => (
                    <tr key={b.id} className="hover:bg-[#FEFAFC]">
                      <td className="px-5 py-3.5">
                        <p className="font-semibold text-[#210614]">{b.customerName}</p>
                        <p className="font-mono text-[10px] text-[#7A5C6E]">+{b.customerPhone}</p>
                      </td>
                      <td className="px-4 py-3.5 text-[#210614]">
                        {b.serviceName} · {b.durationMin}m
                      </td>
                      <td className="px-4 py-3.5 text-[#5A4250]">{b.staffName || 'Assigned'}</td>
                      <td className="px-4 py-3.5 font-mono tabular-nums text-[#210614]">
                        {formatKtm(b.startTime)}
                      </td>
                      <td className="px-4 py-3.5 text-right font-mono tabular-nums text-[#210614]">
                        NPR {b.priceNpr.toLocaleString('en-US')}
                      </td>
                      <td
                        className={`px-5 py-3.5 text-right font-semibold ${
                          b.status === 'cancelled'
                            ? 'text-[#B5134D]'
                            : b.status === 'rescheduled'
                              ? 'text-[#B45309]'
                              : 'text-[#15803D]'
                        }`}
                      >
                        {b.status}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* SETUP STATUS & WEBHOOK INFO (No secrets ever displayed or editable in browser!) */}
      {subTab === 'setup' && (
        <section className="space-y-5 rounded-3xl border border-[#EADCE4] bg-white p-6">
          <div>
            <h3 className="font-display text-base font-bold text-[#210614]">
              {previewMode
                ? 'Running on dummy preview data (no keys needed)'
                : 'External Evolution API v2.3.7 connection'}
            </h3>
            <p className="mt-1 text-xs text-[#6E5563]">
              {previewMode ? (
                <>
                  Live environment variables are skipped for now. Everything in the simulator, chat
                  log, handoffs, and bookings tabs uses local dummy data until you are ready to
                  connect Evolution API or switch to{' '}
                  <code className="font-mono text-[#210614]">WHATSAPP_PROVIDER=meta_cloud</code>.
                </>
              ) : (
                <>
                  All secrets stay exclusively on the server in project Secrets / environment
                  variables. Switch to Meta&apos;s official Cloud API later by setting{' '}
                  <code className="font-mono text-[#210614]">WHATSAPP_PROVIDER=meta_cloud</code>.
                </>
              )}
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: 'PostgreSQL database', ok: readiness.dbConfigured },
              { label: 'Evolution API server', ok: readiness.providerConfigured },
              { label: 'Webhook secret', ok: readiness.webhookSecretConfigured },
              { label: 'Gemini API key', ok: readiness.geminiConfigured },
            ].map((item) => {
              const ready = item.ok || previewMode;
              return (
                <div
                  key={item.label}
                  className="flex items-center gap-2.5 rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-4 text-xs"
                >
                  {ready ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#15803D]" />
                  ) : (
                    <AlertCircle className="h-4 w-4 shrink-0 text-[#B45309]" />
                  )}
                  <div>
                    <p className="font-semibold text-[#210614]">{item.label}</p>
                    <p className="text-[11px] text-[#6E5563]">
                      {item.ok ? 'Configured' : previewMode ? 'Dummy preview active' : 'Optional for now'}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>

          <div className="rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-4">
            <p className="text-[11px] font-semibold text-[#6E5563]">Webhook endpoint (MESSAGES_UPSERT)</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="flex-1 truncate rounded-xl bg-white px-3 py-2 font-mono text-xs text-[#210614] border border-[#E5D5DF]">
                {readiness.webhookUrl || `${window.location.origin}/api/whatsapp-agent/webhook`}
              </code>
              <button
                type="button"
                onClick={() => {
                  try {
                    navigator.clipboard?.writeText(
                      readiness.webhookUrl || `${window.location.origin}/api/whatsapp-agent/webhook`,
                    );
                  } catch {
                    // ignore
                  }
                  onNotify('Webhook URL copied');
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#DFD2DA] bg-white px-4 text-xs font-semibold text-[#210614] hover:border-[#210614] cursor-pointer"
              >
                <Copy className="h-3.5 w-3.5" />
                <span>Copy URL</span>
              </button>
            </div>
            <p className="mt-2 text-[11px] text-[#6E5563]">
              Send <code className="font-mono text-[#210614]">x-webhook-secret</code> matching your
              server <code className="font-mono text-[#210614]">WEBHOOK_SECRET</code>. One instance
              per salon maps directly to its salon record.
            </p>
          </div>
        </section>
      )}

      {/* QR Pairing Modal */}
      {qrOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#15050D]/60 p-4 backdrop-blur-xs"
          onClick={() => setQrOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-sm rounded-[28px] bg-white p-6 text-center shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#210614]">
                Connect WhatsApp by QR
              </h3>
              <button
                type="button"
                onClick={() => setQrOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <p className="mt-2 text-xs text-[#6E5563]">
              Instance: <code className="font-mono text-[#210614]">{salon.instanceName}</code>
            </p>

            <div className="my-5 flex min-h-[220px] items-center justify-center rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-4">
              {busy ? (
                <p className="text-xs text-[#6E5563]">Contacting Evolution API…</p>
              ) : qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="WhatsApp pairing QR code"
                  className="h-52 w-52 rounded-xl bg-white p-2"
                />
              ) : (
                <p className="text-xs text-[#6E5563]">{qrMessage || 'No QR code available.'}</p>
              )}
            </div>

            {qrMessage && <p className="text-xs leading-relaxed text-[#5A4250]">{qrMessage}</p>}

            {previewMode && (
              <button
                type="button"
                onClick={() => {
                  const updatedSalon: SalonAgentStatus = {
                    ...salon,
                    connectionState: 'open',
                    lastQrBase64: null,
                  };
                  setSalon(updatedSalon);
                  setDemoStore((prev) => ({ ...prev, salon: updatedSalon }));
                  setQrOpen(false);
                  onNotify('Preview WhatsApp connected!');
                }}
                className="mt-4 min-h-[42px] w-full rounded-full bg-[#15803D] text-xs font-semibold text-white hover:bg-[#116631] cursor-pointer"
              >
                Simulate QR scanned (Connect)
              </button>
            )}

            <button
              type="button"
              onClick={() => setQrOpen(false)}
              className="mt-2.5 min-h-[42px] w-full rounded-full bg-[#210614] text-xs font-semibold text-white hover:bg-[#A80D47] cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
