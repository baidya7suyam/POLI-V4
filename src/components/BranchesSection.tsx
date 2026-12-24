import { useCallback, useEffect, useState } from 'react';
import {
  Bot,
  Building2,
  Clock,
  Edit3,
  ExternalLink,
  Globe,
  MapPin,
  MessageSquare,
  Plus,
  Sparkles,
  Users,
  X,
} from 'lucide-react';
import { api, type BranchSummary, type SalonOutlet } from '../lib/api.ts';

interface BranchesSectionProps {
  onNotify?: (msg: string) => void;
}

const OWNERSHIP_LABELS: Record<SalonOutlet['ownership_type'], { label: string; style: string }> = {
  poli_flagship: {
    label: 'Poli Flagship',
    style: 'bg-[#D91B60] text-white',
  },
  poli_managed: {
    label: 'Poli Managed',
    style: 'bg-[#FCEBF3] text-[#86093E] border border-[#F0C8DC]',
  },
  poli_partner_franchise: {
    label: 'Poli Partner',
    style: 'bg-amber-50 text-amber-800 border border-amber-200',
  },
  saas_independent: {
    label: 'SaaS Independent',
    style: 'bg-slate-100 text-slate-700 border border-slate-200',
  },
};

interface BranchFormState {
  name: string;
  city: string;
  area: string;
  ownership_type: SalonOutlet['ownership_type'];
  currency_code: string;
  timezone: string;
  default_locale: 'en' | 'ne';
  business_hours_open: string;
  business_hours_close: string;
}

const EMPTY_FORM: BranchFormState = {
  name: '',
  city: 'Kathmandu',
  area: '',
  ownership_type: 'poli_managed',
  currency_code: 'NPR',
  timezone: 'Asia/Kathmandu',
  default_locale: 'en',
  business_hours_open: '09:30',
  business_hours_close: '19:30',
};

export function BranchesSection({ onNotify }: BranchesSectionProps) {
  const [branches, setBranches] = useState<BranchSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingBranch, setEditingBranch] = useState<BranchSummary | null>(null);
  const [form, setForm] = useState<BranchFormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);

  const loadBranches = useCallback(async () => {
    setLoading(true);
    try {
      const { branches: rows } = await api.getBranchSummaries();
      setBranches(rows);
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to load branches.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadBranches();
  }, [loadBranches]);

  const openCreateModal = () => {
    setEditingBranch(null);
    setForm(EMPTY_FORM);
    setModalOpen(true);
  };

  const openEditModal = (branch: BranchSummary) => {
    setEditingBranch(branch);
    setForm({
      name: branch.name,
      city: branch.city,
      area: branch.area,
      ownership_type: branch.ownership_type,
      currency_code: branch.currency_code,
      timezone: branch.timezone,
      default_locale: branch.default_locale,
      business_hours_open: branch.business_hours_open,
      business_hours_close: branch.business_hours_close,
    });
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim()) {
      onNotify?.('Branch name is required.');
      return;
    }
    setSaving(true);
    try {
      if (editingBranch) {
        await api.updateBranch(editingBranch.id, form);
        onNotify?.(`Updated branch "${form.name.trim()}".`);
      } else {
        await api.createBranch(form);
        onNotify?.(`Added new branch "${form.name.trim()}" with starter catalog & POS display.`);
      }
      setModalOpen(false);
      await loadBranches();
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Could not save branch.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleBot = async (branch: BranchSummary) => {
    try {
      await api.toggleSalonBot(branch.id, !branch.bot_enabled);
      setBranches((prev) =>
        prev.map((b) => (b.id === branch.id ? { ...b, bot_enabled: !b.bot_enabled } : b)),
      );
      onNotify?.(
        `AI concierge ${!branch.bot_enabled ? 'enabled' : 'paused'} for ${branch.name}.`,
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to toggle AI concierge.');
    }
  };

  const totals = branches.reduce(
    (acc, b) => ({
      bookings: acc.bookings + b.bookings_count,
      services: acc.services + b.services_count,
      staff: acc.staff + b.staff_count,
      handoffs: acc.handoffs + b.handoff_open_count,
    }),
    { bookings: 0, services: 0, staff: 0, handoffs: 0 },
  );

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-[#230418]">Multi-Branch Locations</h1>
          <p className="mt-1 text-sm text-[#6E4A5D]">
            Manage flagship, managed, and partner studios with dedicated services, WhatsApp lines,
            and dual-screen POS displays.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-2 rounded-xl bg-[#D91B60] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#B91358] cursor-pointer"
        >
          <Plus className="h-4 w-4" />
          Add Branch
        </button>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#7A5468]">Total Branches</p>
          <p className="mt-1 text-2xl font-bold text-[#230418] tabular-nums">{branches.length}</p>
        </div>
        <div className="rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#7A5468]">Active Services</p>
          <p className="mt-1 text-2xl font-bold text-[#230418] tabular-nums">{totals.services}</p>
        </div>
        <div className="rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#7A5468]">Confirmed Bookings</p>
          <p className="mt-1 text-2xl font-bold text-[#D91B60] tabular-nums">{totals.bookings}</p>
        </div>
        <div className="rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm">
          <p className="text-xs font-semibold text-[#7A5468]">Open Staff Handoffs</p>
          <p className="mt-1 text-2xl font-bold text-[#230418] tabular-nums">{totals.handoffs}</p>
        </div>
      </div>

      {/* Branch Cards */}
      {loading ? (
        <div className="rounded-2xl border border-[#F0D6E4] bg-white p-10 text-center text-sm text-[#7A5468]">
          Loading studio branches...
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {branches.map((branch) => {
            const ownership = OWNERSHIP_LABELS[branch.ownership_type];
            const customerDisplayHref = `/?customer_display=${branch.id}`;
            return (
              <div
                key={branch.id}
                className="flex flex-col rounded-2xl border border-[#F0D6E4] bg-white p-5 shadow-sm hover:border-[#D91B60]/50 transition"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-[#D91B60] shrink-0" />
                      <h2 className="text-base font-bold text-[#230418] truncate">{branch.name}</h2>
                    </div>
                    <p className="mt-1 flex items-center gap-1 text-xs text-[#6E4A5D]">
                      <MapPin className="h-3.5 w-3.5 shrink-0" />
                      {branch.area}, {branch.city}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${ownership.style}`}
                  >
                    {ownership.label}
                  </span>
                </div>

                {/* Branch metrics */}
                <div className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-[#FDF9FB] border border-[#F4E3EC] p-3 text-center tabular-nums">
                  <div>
                    <p className="text-base font-bold text-[#230418]">{branch.services_count}</p>
                    <p className="text-[11px] text-[#7A5468]">Services</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-[#D91B60]">{branch.bookings_count}</p>
                    <p className="text-[11px] text-[#7A5468]">Bookings</p>
                  </div>
                  <div>
                    <p className="text-base font-bold text-[#230418]">{branch.staff_count}</p>
                    <p className="text-[11px] text-[#7A5468]">Staff</p>
                  </div>
                </div>

                {/* Details */}
                <div className="mt-4 space-y-2 text-xs text-[#6E4A5D]">
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Clock className="h-3.5 w-3.5 text-[#9B758A]" />
                      Hours
                    </span>
                    <span className="font-semibold text-[#230418] tabular-nums">
                      {branch.business_hours_open} – {branch.business_hours_close}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Globe className="h-3.5 w-3.5 text-[#9B758A]" />
                      Locale / Currency
                    </span>
                    <span className="font-semibold text-[#230418]">
                      {branch.default_locale.toUpperCase()} • {branch.currency_code}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <MessageSquare className="h-3.5 w-3.5 text-[#9B758A]" />
                      WhatsApp Channel
                    </span>
                    <span
                      className={`font-semibold ${
                        branch.whatsapp_state === 'open' ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {branch.whatsapp_state === 'open' ? 'Connected' : 'Pending pairing'}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-3.5 w-3.5 text-[#9B758A]" />
                      Timezone
                    </span>
                    <span className="font-mono text-[11px] text-[#230418]">{branch.timezone}</span>
                  </div>
                </div>

                {/* Actions */}
                <div className="mt-5 pt-4 border-t border-[#F4E3EC] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleBot(branch)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                      branch.bot_enabled
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    {branch.bot_enabled ? (
                      <Sparkles className="h-3.5 w-3.5" />
                    ) : (
                      <Bot className="h-3.5 w-3.5" />
                    )}
                    {branch.bot_enabled ? 'AI Active' : 'AI Paused'}
                  </button>

                  <div className="flex items-center gap-1.5">
                    <a
                      href={customerDisplayHref}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-xl border border-[#F0D6E4] bg-[#FDF9FB] px-2.5 py-1.5 text-xs font-semibold text-[#86093E] hover:border-[#D91B60]"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      POS Display
                    </a>
                    <button
                      type="button"
                      onClick={() => openEditModal(branch)}
                      className="inline-flex items-center gap-1 rounded-xl border border-[#E5C9D8] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#230418] hover:border-[#D91B60] cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                      Edit
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Branch Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-[#230418]/45 p-4 backdrop-blur-[2px]">
          <div className="w-full max-w-lg rounded-2xl border border-[#F0D6E4] bg-white shadow-xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-[#F4E3EC] px-5 py-4">
              <h2 className="text-base font-bold text-[#230418]">
                {editingBranch ? `Edit ${editingBranch.name}` : 'Add New Studio Branch'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="rounded-lg p-1 text-[#7A5468] hover:bg-[#FDF9FB] cursor-pointer"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">
                  Branch Name *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="e.g. Poli Studio Pokhara Lakeside"
                  className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm focus:border-[#D91B60] focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">City</label>
                  <input
                    type="text"
                    value={form.city}
                    onChange={(e) => setForm({ ...form, city: e.target.value })}
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm focus:border-[#D91B60] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">Area / Street</label>
                  <input
                    type="text"
                    value={form.area}
                    onChange={(e) => setForm({ ...form, area: e.target.value })}
                    placeholder="e.g. Jhamsikhel"
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm focus:border-[#D91B60] focus:outline-none"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">
                    Ownership Model
                  </label>
                  <select
                    value={form.ownership_type}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        ownership_type: e.target.value as SalonOutlet['ownership_type'],
                      })
                    }
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm focus:border-[#D91B60] focus:outline-none"
                  >
                    <option value="poli_flagship">Poli Flagship</option>
                    <option value="poli_managed">Poli Managed</option>
                    <option value="poli_partner_franchise">Poli Partner Franchise</option>
                    <option value="saas_independent">SaaS Independent</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">Currency</label>
                  <select
                    value={form.currency_code}
                    onChange={(e) => setForm({ ...form, currency_code: e.target.value })}
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm focus:border-[#D91B60] focus:outline-none"
                  >
                    <option value="NPR">NPR (Nepalese Rupee)</option>
                    <option value="INR">INR (Indian Rupee)</option>
                    <option value="USD">USD (US Dollar)</option>
                    <option value="AED">AED (Dirham)</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">Opens</label>
                  <input
                    type="time"
                    value={form.business_hours_open}
                    onChange={(e) => setForm({ ...form, business_hours_open: e.target.value })}
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-2.5 py-2 text-sm tabular-nums focus:border-[#D91B60] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">Closes</label>
                  <input
                    type="time"
                    value={form.business_hours_close}
                    onChange={(e) => setForm({ ...form, business_hours_close: e.target.value })}
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-2.5 py-2 text-sm tabular-nums focus:border-[#D91B60] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">
                    Default Locale
                  </label>
                  <select
                    value={form.default_locale}
                    onChange={(e) =>
                      setForm({ ...form, default_locale: e.target.value as 'en' | 'ne' })
                    }
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-2.5 py-2 text-sm focus:border-[#D91B60] focus:outline-none"
                  >
                    <option value="en">English (EN)</option>
                    <option value="ne">Nepali (NE)</option>
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#6E4A5D] mb-1">Timezone</label>
                <input
                  type="text"
                  value={form.timezone}
                  onChange={(e) => setForm({ ...form, timezone: e.target.value })}
                  className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm font-mono focus:border-[#D91B60] focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="rounded-xl border border-[#E5C9D8] bg-white px-4 py-2 text-sm font-semibold text-[#6E4A5D] hover:border-[#D91B60] cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="rounded-xl bg-[#D91B60] px-4 py-2 text-sm font-semibold text-white hover:bg-[#B91358] disabled:opacity-50 cursor-pointer"
                >
                  {saving ? 'Saving...' : editingBranch ? 'Save Changes' : 'Create Branch'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
