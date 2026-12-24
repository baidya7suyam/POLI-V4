import { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { api, type SalonOutlet } from '../lib/api';
import {
  detectInitialLocale,
  formatOwnershipLabel,
  saveLocalePreference,
  TRANSLATIONS,
  type AppLocale,
} from '../lib/i18n';
import { InboxView } from './InboxView';
import { BookingsView, ChannelsView, IdentitiesView } from './SecondaryViews';
import { MergeIdentityModal } from './MergeIdentityModal';
import { SimulateWhatsAppModal } from './SimulateWhatsAppModal';

interface OmnichannelInboxSectionProps {
  onNotify: (message: string) => void;
}

type SubTab = 'inbox' | 'bookings' | 'identities' | 'channels';

export function OmnichannelInboxSection({ onNotify }: OmnichannelInboxSectionProps) {
  const [salons, setSalons] = useState<SalonOutlet[]>([]);
  const [selectedSalonId, setSelectedSalonId] = useState<number>(1);
  const [subTab, setSubTab] = useState<SubTab>('inbox');
  const [locale, setLocale] = useState<AppLocale>(() => detectInitialLocale());
  const [selectedConversationId, setSelectedConversationId] = useState<number | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  const [simOpen, setSimOpen] = useState(false);
  const [mergeOpen, setMergeOpen] = useState(false);
  const [mergeSourceCustomerId, setMergeSourceCustomerId] = useState<number | null>(null);

  const t = TRANSLATIONS[locale];

  useEffect(() => {
    api
      .getSalons()
      .then((res) => {
        setSalons(res.salons);
        if (res.salons.length > 0 && !res.salons.some((s) => s.id === selectedSalonId)) {
          setSelectedSalonId(res.salons[0].id);
        }
      })
      .catch((err) => onNotify(err instanceof Error ? err.message : 'Failed to load outlets.'));
  }, []);

  function handleLocaleChange(next: AppLocale) {
    setLocale(next);
    saveLocalePreference(next);
  }

  const activeSalon = salons.find((s) => s.id === selectedSalonId) ?? null;

  return (
    <div className="space-y-4">
      {/* Compact toolbar styled in POLI-v3's surface language */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#ECE4E9] bg-white px-4 py-3 shadow-[0_6px_24px_-18px_rgba(35,4,24,0.28)]">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <h1 className="font-display text-lg font-bold tracking-tight text-[#230418]">
              Omnichannel Inbox
            </h1>
            <p className="text-[11px] text-[#7A5C6E]">
              WhatsApp adapter active · Strict unverified identity isolation · Staff takeover
            </p>
          </div>

          <div className="flex items-center gap-1 rounded-xl bg-[#F6F1F4] p-1">
            {([
              { id: 'inbox', label: t.navInbox },
              { id: 'bookings', label: t.navBookings },
              { id: 'identities', label: t.navIdentities },
              { id: 'channels', label: t.navChannels },
            ] as const).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setSubTab(item.id)}
                className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  subTab === item.id
                    ? 'bg-white text-[#C02D73] shadow-sm'
                    : 'text-[#5E3A50] hover:text-[#230418]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeSalon && (
            <select
              aria-label="Select studio outlet"
              value={selectedSalonId}
              onChange={(e) => {
                setSelectedSalonId(Number(e.target.value));
                setSelectedConversationId(null);
              }}
              className="rounded-lg border border-[#E6DCE2] bg-[#FAF8FA] px-2.5 py-1.5 text-xs font-medium text-[#230418] focus:border-[#D91B60] focus:outline-none"
            >
              {salons.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({formatOwnershipLabel(s.ownership_type)} · {s.currency_code})
                </option>
              ))}
            </select>
          )}

          <div className="flex items-center gap-0.5 rounded-lg bg-[#F6F1F4] p-0.5">
            <button
              type="button"
              onClick={() => handleLocaleChange('en')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                locale === 'en' ? 'bg-white text-[#230418] shadow-sm' : 'text-[#7A5C6E]'
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => handleLocaleChange('ne')}
              className={`rounded-md px-2 py-1 text-[11px] font-medium cursor-pointer ${
                locale === 'ne' ? 'bg-white text-[#230418] shadow-sm' : 'text-[#7A5C6E]'
              }`}
            >
              ने
            </button>
          </div>

          <button
            type="button"
            disabled={!activeSalon}
            onClick={() => setSimOpen(true)}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#C02D73] px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-[#A52261] disabled:opacity-50 cursor-pointer"
          >
            <Send className="h-3.5 w-3.5" />
            {t.simulateBtn}
          </button>
        </div>
      </div>

      {/* Main Content Container */}
      <div className="overflow-hidden rounded-2xl border border-[#ECE4E9] bg-white shadow-[0_8px_30px_-20px_rgba(35,4,24,0.22)]">
        {!activeSalon ? (
          <div className="p-12 text-center text-sm text-[#7A5C6E]">
            Loading omnichannel workspace...
          </div>
        ) : subTab === 'inbox' ? (
          <div className="h-[calc(100vh-210px)] min-h-[540px]">
            <InboxView
              salon={activeSalon}
              locale={locale}
              t={t}
              refreshTick={refreshTick}
              selectedConversationId={selectedConversationId}
              onSelectConversation={setSelectedConversationId}
              onOpenMergeModal={(sourceId) => {
                setMergeSourceCustomerId(sourceId);
                setMergeOpen(true);
              }}
              onNotify={(msg) => onNotify(msg)}
            />
          </div>
        ) : subTab === 'bookings' ? (
          <BookingsView salon={activeSalon} refreshTick={refreshTick} />
        ) : subTab === 'identities' ? (
          <IdentitiesView
            salon={activeSalon}
            refreshTick={refreshTick}
            onOpenMergeModal={(sourceId) => {
              setMergeSourceCustomerId(sourceId ?? null);
              setMergeOpen(true);
            }}
          />
        ) : (
          <ChannelsView
            salon={activeSalon}
            onBotToggled={(updated) => {
              setSalons((prev) => prev.map((s) => (s.id === updated.id ? updated : s)));
            }}
            onNotify={(msg) => onNotify(msg)}
          />
        )}
      </div>

      {activeSalon && (
        <>
          <SimulateWhatsAppModal
            open={simOpen}
            onClose={() => setSimOpen(false)}
            salon={activeSalon}
            onSimulated={(convId, summary) => {
              if (convId) {
                setSelectedConversationId(convId);
                setSubTab('inbox');
              }
              setRefreshTick((n) => n + 1);
              if (summary) onNotify(summary);
            }}
          />

          <MergeIdentityModal
            open={mergeOpen}
            onClose={() => setMergeOpen(false)}
            salonId={activeSalon.id}
            initialSourceCustomerId={mergeSourceCustomerId}
            onMerged={(msg) => {
              setRefreshTick((n) => n + 1);
              onNotify(msg);
            }}
          />
        </>
      )}
    </div>
  );
}
