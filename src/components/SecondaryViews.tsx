import { useEffect, useState } from 'react';
import { Check, Copy, ShieldAlert, ShieldCheck } from 'lucide-react';
import {
  api,
  type ChannelAdapterMetadata,
  type ChannelConnection,
  type CustomerMergeAuditRecord,
  type CustomerWithMeta,
  type EnrichedBooking,
  type IdentityWithMeta,
  type SalonOutlet,
  type ServiceOffering,
} from '../lib/api';
import { formatCurrency, formatDateTime, formatOwnershipLabel } from '../lib/i18n';

export function BookingsView({
  salon,
  refreshTick,
}: {
  salon: SalonOutlet;
  refreshTick: number;
}) {
  const [bookings, setBookings] = useState<EnrichedBooking[]>([]);
  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    api
      .getBookings(salon.id)
      .then((res) => {
        setBookings(res.bookings);
        setServices(res.services);
      })
      .finally(() => setLoading(false));
  }, [salon.id, refreshTick]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 lg:p-8">
      <div>
        <h2 className="text-lg font-semibold text-[#1F1B20]">Cross-Channel Bookings</h2>
        <p className="mt-1 text-xs text-[#6E6570]">
          {salon.name} · {formatOwnershipLabel(salon.ownership_type)} · {salon.timezone} · {salon.currency_code}
        </p>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#ECE7EC] bg-white">
        <table className="w-full min-w-[720px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#ECE7EC] bg-[#FAF8FA] text-[#6E6570]">
              <th className="px-4 py-3 font-medium">ID</th>
              <th className="px-4 py-3 font-medium">Guest</th>
              <th className="px-4 py-3 font-medium">Service</th>
              <th className="px-4 py-3 font-medium">Staff</th>
              <th className="px-4 py-3 font-medium">Channel</th>
              <th className="px-4 py-3 font-medium">Date & Time</th>
              <th className="px-4 py-3 text-right font-medium">Price</th>
              <th className="px-4 py-3 font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2EDF2]">
            {loading ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#6E6570]">
                  Loading bookings...
                </td>
              </tr>
            ) : bookings.length === 0 ? (
              <tr>
                <td colSpan={8} className="px-4 py-8 text-center text-[#6E6570]">
                  No bookings for this outlet yet. Use Simulate WhatsApp to ask the AI agent to book a slot.
                </td>
              </tr>
            ) : (
              bookings.map((b) => (
                <tr key={b.id} className="hover:bg-[#FAF8FA]">
                  <td className="px-4 py-3 font-mono tabular-nums text-[#6E6570]">#{b.id}</td>
                  <td className="px-4 py-3 font-medium text-[#1F1B20]">
                    {b.customer_name}
                    <span className="ml-1.5 font-mono text-[11px] font-normal text-[#6E6570]">
                      (#{b.customer_id})
                    </span>
                  </td>
                  <td className="px-4 py-3 text-[#1F1B20]">{b.service_name}</td>
                  <td className="px-4 py-3 text-[#6E6570]">{b.staff_name || 'Unassigned'}</td>
                  <td className="px-4 py-3 capitalize text-[#1F1B20]">{b.source_channel}</td>
                  <td className="px-4 py-3 font-mono tabular-nums text-[#6E6570]">
                    {formatDateTime(b.start_time, salon.timezone)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono tabular-nums text-[#1F1B20]">
                    {formatCurrency(b.price_amount, b.currency_code)}
                  </td>
                  <td className="px-4 py-3 capitalize text-[#1F1B20]">{b.status}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-[#1F1B20]">Outlet Service Catalog</h3>
        <p className="mt-1 text-xs text-[#6E6570]">
          Prices are stored in the outlet currency ({salon.currency_code}) so the AI agent never assumes NPR globally.
        </p>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[#ECE7EC] bg-white">
          <table className="w-full min-w-[540px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECE7EC] bg-[#FAF8FA] text-[#6E6570]">
                <th className="px-4 py-2.5 font-medium">Service</th>
                <th className="px-4 py-2.5 font-medium">Category</th>
                <th className="px-4 py-2.5 text-right font-medium">Duration</th>
                <th className="px-4 py-2.5 text-right font-medium">Price</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EDF2]">
              {services.map((s) => (
                <tr key={s.id}>
                  <td className="px-4 py-2.5 font-medium text-[#1F1B20]">{s.name}</td>
                  <td className="px-4 py-2.5 capitalize text-[#6E6570]">{s.category.replace('_', ' ')}</td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#6E6570]">
                    {s.duration_min} min
                  </td>
                  <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#1F1B20]">
                    {formatCurrency(s.price_amount, salon.currency_code)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function IdentitiesView({
  salon,
  refreshTick,
  onOpenMergeModal,
}: {
  salon: SalonOutlet;
  refreshTick: number;
  onOpenMergeModal: (sourceCustomerId?: number) => void;
}) {
  const [customers, setCustomers] = useState<CustomerWithMeta[]>([]);
  const [identities, setIdentities] = useState<IdentityWithMeta[]>([]);
  const [audits, setAudits] = useState<CustomerMergeAuditRecord[]>([]);

  useEffect(() => {
    api.getCustomers(salon.id).then((res) => {
      setCustomers(res.customers);
      setIdentities(res.identities);
      setAudits(res.mergeAudits);
    });
  }, [salon.id, refreshTick]);

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 lg:p-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="text-lg font-semibold text-[#1F1B20]">Identity Isolation & Merge Audit</h2>
          <p className="mt-1 text-xs text-[#6E6570]">
            Identities are scoped strictly by (salon_id, channel, external_user_id). Profiles with identical names stay separate until verified via OTP or staff audit.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onOpenMergeModal()}
          className="whitespace-nowrap rounded-lg bg-[#C02D73] px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-[#A52261]"
        >
          Link / Verify Identity
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#ECE7EC] bg-white">
        <table className="w-full min-w-[680px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#ECE7EC] bg-[#FAF8FA] text-[#6E6570]">
              <th className="px-4 py-3 font-medium">Customer ID</th>
              <th className="px-4 py-3 font-medium">Display Name</th>
              <th className="px-4 py-3 font-medium">Channel</th>
              <th className="px-4 py-3 font-medium">External Handle</th>
              <th className="px-4 py-3 font-medium">Verification</th>
              <th className="px-4 py-3 text-right font-medium">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2EDF2]">
            {identities.map((id) => (
              <tr key={id.id} className="hover:bg-[#FAF8FA]">
                <td className="px-4 py-3 font-mono tabular-nums text-[#6E6570]">#{id.customer_id}</td>
                <td className="px-4 py-3 font-medium text-[#1F1B20]">{id.customer_name}</td>
                <td className="px-4 py-3 capitalize text-[#1F1B20]">{id.channel}</td>
                <td className="px-4 py-3 font-mono text-[#6E6570]">{id.external_user_id}</td>
                <td className="px-4 py-3">
                  <span
                    className={`inline-flex items-center gap-1 font-medium ${
                      id.is_verified ? 'text-[#166534]' : 'text-[#C02D73]'
                    }`}
                  >
                    {id.is_verified ? (
                      <>
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Verified
                      </>
                    ) : (
                      <>
                        <ShieldAlert className="h-3.5 w-3.5" />
                        Unverified
                      </>
                    )}
                  </span>
                </td>
                <td className="px-4 py-3 text-right">
                  {customers.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onOpenMergeModal(id.customer_id)}
                      className="text-xs font-medium text-[#C02D73] hover:underline"
                    >
                      Verify merge
                    </button>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <h3 className="text-sm font-semibold text-[#1F1B20]">Merge Audit Log</h3>
        <div className="mt-3 overflow-x-auto rounded-xl border border-[#ECE7EC] bg-white">
          <table className="w-full min-w-[680px] border-collapse text-left text-xs">
            <thead>
              <tr className="border-b border-[#ECE7EC] bg-[#FAF8FA] text-[#6E6570]">
                <th className="px-4 py-2.5 font-medium">Audit ID</th>
                <th className="px-4 py-2.5 font-medium">Merged</th>
                <th className="px-4 py-2.5 font-medium">Method</th>
                <th className="px-4 py-2.5 font-medium">Verified By</th>
                <th className="px-4 py-2.5 font-medium">Reason</th>
                <th className="px-4 py-2.5 text-right font-medium">Moved</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2EDF2]">
              {audits.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-[#6E6570]">
                    No verified merges recorded yet. Try linking the two Priya Adhikari WhatsApp profiles to test OTP or staff-verified merging.
                  </td>
                </tr>
              ) : (
                audits.map((a) => (
                  <tr key={a.id}>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#6E6570]">#{a.id}</td>
                    <td className="px-4 py-2.5 font-mono tabular-nums text-[#1F1B20]">
                      #{a.source_customer_id} → #{a.target_customer_id}
                    </td>
                    <td className="px-4 py-2.5 capitalize text-[#1F1B20]">
                      {a.verification_method.replace('_', ' ')}
                    </td>
                    <td className="px-4 py-2.5 text-[#1F1B20]">{a.verified_by_staff_name}</td>
                    <td className="px-4 py-2.5 text-[#6E6570]">{a.reason}</td>
                    <td className="px-4 py-2.5 text-right font-mono tabular-nums text-[#6E6570]">
                      {a.identities_moved} id · {a.bookings_moved} bkg
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export function ChannelsView({
  salon,
  onBotToggled,
  onNotify,
}: {
  salon: SalonOutlet;
  onBotToggled: (salon: SalonOutlet) => void;
  onNotify: (msg: string, kind?: 'info' | 'error') => void;
}) {
  const [adapters, setAdapters] = useState<ChannelAdapterMetadata[]>([]);
  const [connections, setConnections] = useState<ChannelConnection[]>([]);
  const [webhookEndpoint, setWebhookEndpoint] = useState('');
  const [ddl, setDdl] = useState('');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    api.getChannelStatus(salon.id).then((res) => {
      setAdapters(res.adapters);
      setConnections(res.connections);
      setWebhookEndpoint(res.webhookEndpoint);
    });
    api.getPostgresDdl().then((res) => setDdl(res.ddl));
  }, [salon.id]);

  async function handleToggleBot() {
    try {
      const res = await api.toggleSalonBot(salon.id, !salon.bot_enabled);
      onBotToggled(res.salon);
      onNotify(
        res.salon.bot_enabled
          ? `AI concierge enabled for ${salon.name}.`
          : `AI concierge paused for ${salon.name}.`,
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update bot toggle.', 'error');
    }
  }

  async function handleCopyDdl() {
    try {
      await navigator.clipboard.writeText(ddl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      onNotify('Copy failed — select text manually.', 'error');
    }
  }

  const waConn = connections.find((c) => c.channel === 'whatsapp');

  return (
    <div className="mx-auto max-w-6xl space-y-8 p-6 lg:p-8">
      <div>
        <h2 className="text-lg font-semibold text-[#1F1B20]">Channel Adapters</h2>
        <p className="mt-1 text-xs text-[#6E6570]">
          Each channel lives in its own adapter converting raw payloads into{' '}
          <span className="font-mono text-[#1F1B20]">
            salon_id, channel, customer_id, text, message_id, timestamp
          </span>
          . Only WhatsApp is active today.
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#ECE7EC] bg-white p-5">
        <div>
          <p className="text-sm font-semibold text-[#1F1B20]">WhatsApp Adapter (Active)</p>
          <p className="mt-1 text-xs text-[#6E6570]">
            {waConn ? `${waConn.display_label} · ${waConn.provider} · ${waConn.external_account_id}` : 'Not connected'}
          </p>
          <p className="mt-1 font-mono text-[11px] text-[#6E6570]">POST {webhookEndpoint}</p>
        </div>

        <button
          type="button"
          onClick={handleToggleBot}
          className={`whitespace-nowrap rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
            salon.bot_enabled
              ? 'border border-[#ECE7EC] bg-white text-[#1F1B20] hover:bg-[#F9F2F7]'
              : 'bg-[#C02D73] text-white hover:bg-[#A52261]'
          }`}
        >
          {salon.bot_enabled ? 'Pause AI for outlet' : 'Enable AI for outlet'}
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#ECE7EC] bg-white">
        <table className="w-full min-w-[600px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#ECE7EC] bg-[#FAF8FA] text-[#6E6570]">
              <th className="px-4 py-3 font-medium">Channel</th>
              <th className="px-4 py-3 font-medium">Adapter Provider</th>
              <th className="px-4 py-3 font-medium">Contract</th>
              <th className="px-4 py-3 text-right font-medium">Status</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#F2EDF2]">
            {adapters.map((a) => (
              <tr key={a.channel}>
                <td className="px-4 py-3 font-medium text-[#1F1B20]">{a.displayName}</td>
                <td className="px-4 py-3 text-[#6E6570]">{a.providerLabel}</td>
                <td className="px-4 py-3 font-mono text-[11px] text-[#6E6570]">
                  ChannelAdapter ({a.channel})
                </td>
                <td className="px-4 py-3 text-right">
                  <span
                    className={`font-medium ${
                      a.status === 'active' ? 'text-[#166534]' : 'text-[#6E6570]'
                    }`}
                  >
                    {a.status === 'active' ? 'Active' : 'Planned adapter'}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div>
        <div className="flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-[#1F1B20]">PostgreSQL Production Schema Blueprint</h3>
            <p className="mt-0.5 text-xs text-[#6E6570]">
              Drop-in SQL replacing POLI-v3’s WhatsApp-only tables with channel-agnostic, OYO-ready tables.
            </p>
          </div>
          <button
            type="button"
            onClick={handleCopyDdl}
            className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#ECE7EC] bg-white px-3 py-1.5 text-xs font-medium text-[#1F1B20] transition-colors hover:bg-[#F9F2F7]"
          >
            {copied ? <Check className="h-3.5 w-3.5 text-[#166534]" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy SQL'}
          </button>
        </div>
        <pre className="mt-3 max-h-80 overflow-auto rounded-xl bg-[#1F1B20] p-4 font-mono text-[11px] leading-relaxed text-[#F4EFF1]">
          {ddl || 'Loading schema blueprint...'}
        </pre>
      </div>
    </div>
  );
}
