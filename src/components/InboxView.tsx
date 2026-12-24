import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Code2,
  Languages,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
} from 'lucide-react';
import {
  api,
  type EnrichedBooking,
  type EnrichedConversation,
  type InboxMessageRecord,
  type SalonOutlet,
} from '../lib/api';
import {
  formatCurrency,
  formatDateTime,
  formatShortTime,
  type AppLocale,
  type TranslationStrings,
} from '../lib/i18n';

interface InboxViewProps {
  salon: SalonOutlet;
  locale: AppLocale;
  t: TranslationStrings;
  refreshTick: number;
  selectedConversationId: number | null;
  onSelectConversation: (id: number | null) => void;
  onOpenMergeModal: (sourceCustomerId: number) => void;
  onNotify: (message: string, kind?: 'info' | 'error') => void;
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/);
  return ((parts[0]?.[0] || '') + (parts[1]?.[0] || '')).toUpperCase() || 'G';
}

export function InboxView({
  salon,
  locale,
  t,
  refreshTick,
  selectedConversationId,
  onSelectConversation,
  onOpenMergeModal,
  onNotify,
}: InboxViewProps) {
  const [conversations, setConversations] = useState<EnrichedConversation[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'handoff_open'>('all');
  const [channelFilter, setChannelFilter] = useState<'all' | 'whatsapp'>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [activeConv, setActiveConv] = useState<EnrichedConversation | null>(null);
  const [messages, setMessages] = useState<InboxMessageRecord[]>([]);
  const [bookings, setBookings] = useState<EnrichedBooking[]>([]);
  const [loadingThread, setLoadingThread] = useState(false);

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [togglingHandoff, setTogglingHandoff] = useState(false);
  const [showEnvelopes, setShowEnvelopes] = useState(false);
  const [translatingIds, setTranslatingIds] = useState<Record<number, boolean>>({});
  const [expandedTranslations, setExpandedTranslations] = useState<Record<number, boolean>>({});

  const threadEndRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    setLoadingList(true);
    api
      .getConversations({
        salonId: salon.id,
        channel: channelFilter,
        status: statusFilter,
        q: searchQuery,
      })
      .then((res) => {
        if (!active) return;
        setConversations(res.conversations);
        if (
          res.conversations.length > 0 &&
          (!selectedConversationId || !res.conversations.some((c) => c.id === selectedConversationId))
        ) {
          onSelectConversation(res.conversations[0].id);
        } else if (res.conversations.length === 0) {
          onSelectConversation(null);
        }
      })
      .catch((err) => {
        if (!active) return;
        onNotify(err instanceof Error ? err.message : 'Failed to load conversations.', 'error');
      })
      .finally(() => {
        if (active) setLoadingList(false);
      });
    return () => {
      active = false;
    };
  }, [salon.id, channelFilter, statusFilter, searchQuery, refreshTick]);

  useEffect(() => {
    if (!selectedConversationId) {
      setActiveConv(null);
      setMessages([]);
      setBookings([]);
      return;
    }
    let active = true;
    setLoadingThread(true);
    api
      .getConversationDetail(selectedConversationId)
      .then((res) => {
        if (!active) return;
        setActiveConv(res.conversation);
        setMessages(res.messages);
        setBookings(res.bookings);
        // Auto-show existing translations if any
        const defaults: Record<number, boolean> = {};
        for (const m of res.messages) {
          if (m.translated_text) defaults[m.id] = true;
        }
        setExpandedTranslations(defaults);
      })
      .catch((err) => {
        if (!active) return;
        onNotify(err instanceof Error ? err.message : 'Failed to load thread.', 'error');
      })
      .finally(() => {
        if (active) setLoadingThread(false);
      });
    return () => {
      active = false;
    };
  }, [selectedConversationId, refreshTick]);

  useEffect(() => {
    threadEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length]);

  async function handleToggleHandoff() {
    if (!activeConv) return;
    setTogglingHandoff(true);
    try {
      const nextPaused = !activeConv.paused_by_staff;
      const res = await api.setHandoff(activeConv.id, {
        pausedByStaff: nextPaused,
        reason: nextPaused ? 'Staff took over from Unified Inbox' : undefined,
      });
      setActiveConv(res.conversation);
      setConversations((prev) =>
        prev.map((c) => (c.id === res.conversation.id ? res.conversation : c)),
      );
      onNotify(
        nextPaused
          ? 'Staff takeover enabled — AI replies paused for this guest.'
          : 'AI booking agent resumed for this conversation.',
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not update handoff state.', 'error');
    } finally {
      setTogglingHandoff(false);
    }
  }

  async function handleSendReply(e: React.FormEvent) {
    e.preventDefault();
    if (!activeConv || !replyText.trim()) return;
    setSendingReply(true);
    try {
      const res = await api.sendStaffReply(activeConv.id, replyText.trim());
      setMessages((prev) => [...prev, res.message]);
      setActiveConv(res.conversation);
      setConversations((prev) =>
        prev.map((c) => (c.id === res.conversation.id ? res.conversation : c)),
      );
      setReplyText('');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to send reply.', 'error');
    } finally {
      setSendingReply(false);
    }
  }

  async function handleTranslate(msg: InboxMessageRecord) {
    if (msg.translated_text && expandedTranslations[msg.id]) {
      setExpandedTranslations((prev) => ({ ...prev, [msg.id]: false }));
      return;
    }
    if (msg.translated_text) {
      setExpandedTranslations((prev) => ({ ...prev, [msg.id]: true }));
      return;
    }

    const targetLocale: 'en' | 'ne' = locale === 'ne' ? 'ne' : 'en';
    setTranslatingIds((prev) => ({ ...prev, [msg.id]: true }));
    try {
      const res = await api.translateMessage(msg.id, msg.text, targetLocale);
      setMessages((prev) =>
        prev.map((m) =>
          m.id === msg.id
            ? { ...m, translated_text: res.translatedText, translated_locale: res.targetLocale }
            : m,
        ),
      );
      setExpandedTranslations((prev) => ({ ...prev, [msg.id]: true }));
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Translation failed.', 'error');
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [msg.id]: false }));
    }
  }

  return (
    <div className="grid h-full min-h-0 grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)_290px]">
      {/* Left Pane: Unified conversation queue */}
      <div className="flex min-h-0 flex-col border-r border-[#ECE7EC] bg-white">
        <div className="space-y-2.5 border-b border-[#ECE7EC] p-4">
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#6E6570]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.searchPlaceholder}
              className="w-full rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] py-2 pl-9 pr-3 text-xs text-[#1F1B20] placeholder:text-[#8E7D85] focus:border-[#C02D73] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 rounded-lg bg-[#F9F2F7] p-0.5">
              {(['all', 'active', 'handoff_open'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setStatusFilter(status)}
                  className={`whitespace-nowrap rounded-md px-2 py-1 text-[11px] font-medium transition-colors ${
                    statusFilter === status
                      ? 'bg-white text-[#1F1B20] shadow-sm'
                      : 'text-[#6E6570] hover:text-[#1F1B20]'
                  }`}
                >
                  {status === 'all'
                    ? t.filterAll
                    : status === 'active'
                      ? t.filterAiActive
                      : t.filterTakeover}
                </button>
              ))}
            </div>

            <select
              aria-label="Filter by channel"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as 'all' | 'whatsapp')}
              className="rounded-lg border border-[#ECE7EC] bg-white px-2 py-1 text-[11px] font-medium text-[#1F1B20] focus:border-[#C02D73] focus:outline-none"
            >
              <option value="all">All channels</option>
              <option value="whatsapp">WhatsApp</option>
            </select>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#F2EDF2]">
          {loadingList ? (
            <div className="space-y-3 p-4">
              {[1, 2, 3].map((i) => (
                <div key={i} className="space-y-2">
                  <div className="h-3.5 w-2/3 animate-pulse rounded bg-[#F0E9EC]" />
                  <div className="h-3 w-full animate-pulse rounded bg-[#F9F2F7]" />
                </div>
              ))}
            </div>
          ) : conversations.length === 0 ? (
            <div className="p-6 text-center text-xs text-[#6E6570]">{t.emptyConversations}</div>
          ) : (
            conversations.map((conv) => {
              const selected = conv.id === selectedConversationId;
              const isUnverified = !conv.identity.is_verified;
              return (
                <button
                  key={conv.id}
                  type="button"
                  onClick={() => onSelectConversation(conv.id)}
                  className={`flex w-full items-start gap-3 px-4 py-3.5 text-left transition-colors ${
                    selected ? 'bg-[#F9F2F7]' : 'bg-white hover:bg-[#FAF8FA]'
                  }`}
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#C02D73] text-xs font-semibold text-white">
                    {initials(conv.customer.display_name)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <span className="truncate text-sm font-medium text-[#1F1B20]">
                        {conv.customer.display_name}
                      </span>
                      <span className="shrink-0 font-mono text-[11px] tabular-nums text-[#6E6570]">
                        {formatShortTime(conv.last_message_at)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-[#6E6570]">
                      {conv.last_message_preview || 'No messages yet'}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-[#6E6570]">
                      <span className="font-medium text-[#1F1B20]">
                        {conv.channel === 'whatsapp' ? 'WhatsApp' : conv.channel}
                      </span>
                      <span aria-hidden="true">·</span>
                      {conv.paused_by_staff ? (
                        <span className="font-medium text-[#B45309]">Staff</span>
                      ) : (
                        <span>AI</span>
                      )}
                      {isUnverified && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="text-[#C02D73]">{t.unverified}</span>
                        </>
                      )}
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Center Pane: Live message thread */}
      <div className="flex min-h-0 flex-col bg-[#FAF8FA]">
        {!activeConv ? (
          <div className="flex flex-1 items-center justify-center p-8 text-sm text-[#6E6570]">
            Select a conversation to inspect messages and handoff state.
          </div>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#ECE7EC] bg-white px-5 py-3.5">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <h2 className="truncate text-sm font-semibold text-[#1F1B20]">
                    {activeConv.customer.display_name}
                  </h2>
                  <span className="font-mono text-[11px] tabular-nums text-[#6E6570]">
                    #{activeConv.customer_id}
                  </span>
                </div>
                <p className="mt-0.5 flex items-center gap-1.5 text-xs text-[#6E6570]">
                  <span>WhatsApp</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono">{activeConv.identity.external_user_id}</span>
                  <span aria-hidden="true">·</span>
                  <span>
                    {activeConv.paused_by_staff ? t.staffTakeoverBanner : t.aiActiveNote}
                  </span>
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowEnvelopes((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                    showEnvelopes
                      ? 'border-[#C02D73] bg-[#C02D73] text-white'
                      : 'border-[#ECE7EC] bg-white text-[#1F1B20] hover:bg-[#F9F2F7]'
                  }`}
                >
                  <Code2 className="h-3.5 w-3.5" />
                  {showEnvelopes ? t.hideEnvelope : t.showEnvelope}
                </button>

                <button
                  type="button"
                  onClick={handleToggleHandoff}
                  disabled={togglingHandoff}
                  className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
                    activeConv.paused_by_staff
                      ? 'border border-[#ECE7EC] bg-white text-[#1F1B20] hover:bg-[#F9F2F7]'
                      : 'bg-[#C02D73] text-white hover:bg-[#A52261]'
                  }`}
                >
                  {activeConv.paused_by_staff ? (
                    <>
                      <Bot className="h-3.5 w-3.5" />
                      {t.resumeAi}
                    </>
                  ) : (
                    <>
                      <UserCheck className="h-3.5 w-3.5" />
                      {t.takeOver}
                    </>
                  )}
                </button>
              </div>
            </div>

            {activeConv.paused_by_staff && activeConv.handoff_reason && (
              <div className="border-b border-[#ECE7EC] bg-[#FFFBEB] px-5 py-2 text-xs text-[#92400E]">
                Staff takeover active: {activeConv.handoff_reason}
                {activeConv.assigned_staff ? ` · Assigned to ${activeConv.assigned_staff.name}` : ''}
              </div>
            )}

            <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5">
              {loadingThread ? (
                <div className="space-y-3">
                  <div className="h-12 w-2/3 animate-pulse rounded-lg bg-white" />
                  <div className="ml-auto h-12 w-2/3 animate-pulse rounded-lg bg-[#EDE6E9]" />
                </div>
              ) : (
                messages.map((msg) => {
                  const isInbound = msg.direction === 'inbound';
                  const isStaff = msg.sender_type === 'staff';
                  const isTranslatedOpen = Boolean(msg.translated_text && expandedTranslations[msg.id]);

                  return (
                    <div
                      key={msg.id}
                      className={`flex flex-col ${isInbound ? 'items-start' : 'items-end'}`}
                    >
                      <div className="mb-1 flex items-center gap-1.5 text-[11px] text-[#6E6570]">
                        <span>
                          {isInbound
                            ? activeConv.customer.display_name
                            : isStaff
                              ? 'Staff reply'
                              : 'AI booking agent'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          {formatDateTime(msg.created_at, salon.timezone)}
                        </span>
                        {msg.tool_summary && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono text-[#C02D73]">{msg.tool_summary}</span>
                          </>
                        )}
                      </div>

                      <div
                        className={`max-w-[78%] rounded-xl px-4 py-2.5 text-sm leading-relaxed ${
                          isInbound
                            ? 'border border-[#ECE7EC] bg-white text-[#1F1B20]'
                            : isStaff
                              ? 'bg-[#C02D73] text-white'
                              : 'border border-[#E9D7E3] bg-[#F9F2F7] text-[#1F1B20]'
                        }`}
                      >
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                        {isTranslatedOpen && msg.translated_text && (
                          <div
                            className={`mt-2 border-t pt-2 text-xs leading-relaxed ${
                              isStaff
                                ? 'border-white/15 text-white/90'
                                : 'border-[#ECE7EC] text-[#6E6570]'
                            }`}
                          >
                            <span className="font-medium">
                              {msg.translated_locale === 'ne' ? 'Nepali translation: ' : 'English translation: '}
                            </span>
                            {msg.translated_text}
                          </div>
                        )}
                      </div>

                      <div className="mt-1 flex items-center gap-3">
                        <button
                          type="button"
                          onClick={() => handleTranslate(msg)}
                          disabled={Boolean(translatingIds[msg.id])}
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#6E6570] transition-colors hover:text-[#C02D73] disabled:opacity-50"
                        >
                          <Languages className="h-3 w-3" />
                          {translatingIds[msg.id]
                            ? t.translating
                            : isTranslatedOpen
                              ? t.showOriginal
                              : t.translate}
                        </button>
                      </div>

                      {showEnvelopes && msg.envelope && (
                        <pre className="mt-1.5 max-w-[85%] overflow-x-auto rounded-lg bg-[#1F1B20] p-3 font-mono text-[11px] leading-relaxed text-[#F4EFF1]">
                          {JSON.stringify(msg.envelope, null, 2)}
                        </pre>
                      )}
                    </div>
                  );
                })
              )}
              <div ref={threadEndRef} />
            </div>

            <form
              onSubmit={handleSendReply}
              className="border-t border-[#ECE7EC] bg-white px-5 py-3.5"
            >
              <div className="flex items-end gap-2">
                <textarea
                  rows={2}
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSendReply(e);
                    }
                  }}
                  placeholder={t.replyPlaceholder}
                  className="flex-1 resize-none rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] px-3.5 py-2 text-sm text-[#1F1B20] placeholder:text-[#8E7D85] focus:border-[#C02D73] focus:bg-white focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={sendingReply || !replyText.trim()}
                  className="inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#C02D73] px-4 text-xs font-medium text-white transition-colors hover:bg-[#A52261] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  {sendingReply ? 'Sending...' : t.sendReply}
                </button>
              </div>
            </form>
          </>
        )}
      </div>

      {/* Right Pane: Guest profile, strict identities, and bookings */}
      <div className="hidden min-h-0 flex-col overflow-y-auto border-l border-[#ECE7EC] bg-white lg:flex">
        {!activeConv ? (
          <div className="p-6 text-xs text-[#6E6570]">No guest selected.</div>
        ) : (
          <div className="divide-y divide-[#ECE7EC]">
            <section className="p-5">
              <h3 className="text-xs font-semibold text-[#1F1B20]">{t.customerProfile}</h3>
              <p className="mt-2 text-base font-semibold text-[#1F1B20]">
                {activeConv.customer.display_name}
              </p>
              <p className="mt-0.5 font-mono text-xs tabular-nums text-[#6E6570]">
                customer_id: {activeConv.customer_id} · salon_id: {activeConv.salon_id}
              </p>
              <div className="mt-3 space-y-1.5 text-xs text-[#6E6570]">
                <div className="flex justify-between gap-2">
                  <span>Verified phone</span>
                  <span className="font-mono text-[#1F1B20]">
                    {activeConv.customer.verified_phone || 'None'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>Preferred locale</span>
                  <span className="font-mono text-[#1F1B20]">
                    {activeConv.customer.preferred_locale.toUpperCase()}
                  </span>
                </div>
              </div>
              {activeConv.customer.notes && (
                <p className="mt-3 text-xs leading-relaxed text-[#6E6570]">
                  {activeConv.customer.notes}
                </p>
              )}
            </section>

            <section className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#1F1B20]">{t.linkedIdentities}</h3>
                <span className="font-mono text-[11px] tabular-nums text-[#6E6570]">
                  {activeConv.linked_identities.length}
                </span>
              </div>

              <div className="mt-3 space-y-2.5">
                {activeConv.linked_identities.map((id) => (
                  <div
                    key={id.id}
                    className="rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] px-3 py-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-medium capitalize text-[#1F1B20]">
                        {id.channel}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 text-[11px] font-medium ${
                          id.is_verified ? 'text-[#166534]' : 'text-[#C02D73]'
                        }`}
                      >
                        {id.is_verified ? (
                          <>
                            <ShieldCheck className="h-3 w-3" />
                            {t.verified}
                          </>
                        ) : (
                          <>
                            <ShieldAlert className="h-3 w-3" />
                            {t.unverified}
                          </>
                        )}
                      </span>
                    </div>
                    <p className="mt-1 truncate font-mono text-[11px] text-[#6E6570]">
                      {id.external_user_id}
                    </p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => onOpenMergeModal(activeConv.customer_id)}
                className="mt-3 w-full whitespace-nowrap rounded-lg border border-[#ECE7EC] bg-white px-3 py-2 text-xs font-medium text-[#1F1B20] transition-colors hover:border-[#C02D73] hover:bg-[#FAF8FA]"
              >
                {t.linkVerifyBtn}
              </button>
            </section>

            <section className="p-5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-[#1F1B20]">{t.upcomingBookings}</h3>
                <span className="font-mono text-[11px] tabular-nums text-[#6E6570]">
                  {bookings.length}
                </span>
              </div>

              {bookings.length === 0 ? (
                <p className="mt-3 text-xs text-[#6E6570]">{t.noBookings}</p>
              ) : (
                <div className="mt-3 space-y-2.5">
                  {bookings.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-lg border border-[#ECE7EC] bg-[#FAF8FA] px-3 py-2.5"
                    >
                      <p className="text-xs font-medium text-[#1F1B20]">{b.service_name}</p>
                      <p className="mt-1 font-mono text-[11px] tabular-nums text-[#6E6570]">
                        {formatDateTime(b.start_time, salon.timezone)}
                      </p>
                      <div className="mt-1 flex items-center justify-between text-[11px] text-[#6E6570]">
                        <span className="capitalize">{b.status}</span>
                        <span className="font-mono tabular-nums text-[#1F1B20]">
                          {formatCurrency(b.price_amount, b.currency_code)}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </div>
  );
}
