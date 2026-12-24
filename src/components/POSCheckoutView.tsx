import React, {useMemo, useState} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  FileText,
  Lock,
  Minus,
  Plus,
  ShoppingBag,
} from 'lucide-react';
import {
  Appointment,
  CorporateState,
  DiscountMode,
  ExpertAssignment,
  InventoryItem,
  InvoiceLine,
  PaymentMethod,
  RolePermission,
  ServiceItem,
  StaffMember,
  StudioProfile,
  StudioSplitRule,
} from '../types';
import {formatInvoiceNumber, formatNpr} from '../data/studioData';
import {computeCorporateSplit} from '../data/corporateData';
import {
  DEFAULT_STUDIO_SPLIT_RULES,
  SPLIT_BAR_COLORS,
  computeExpertShares,
  formatSplitCompact,
  getEffectiveExpertsForAppointment,
  makeDefaultExpertAssignment,
} from '../utils/revenueSplit';
import {MultiExpertSplitEditor} from './MultiExpertSplitEditor';

interface POSCheckoutViewProps {
  studio: StudioProfile;
  permission: RolePermission;
  appointments: Appointment[];
  services: ServiceItem[];
  inventory: InventoryItem[];
  staff: StaffMember[];
  splitRules?: StudioSplitRule[];
  autoEqualForJuniors?: boolean;
  includeRetailInSplit?: boolean;
  initialAppointmentId?: string;
  nextInvoiceSeq: number;
  onCompleteSale: (payload: {
    appointment?: Appointment;
    customerName: string;
    customerPhone: string;
    buyerPan: string;
    lines: InvoiceLine[];
    grossSubtotalNpr: number;
    discountMode: DiscountMode;
    discountInput: number;
    discountNpr: number;
    taxableAmountNpr: number;
    vatAmountNpr: number;
    grandTotalNpr: number;
    advanceDeductedNpr: number;
    netPaidAtCheckoutNpr: number;
    paymentMethod: PaymentMethod;
    retailCart: {inventoryId: string; qty: number}[];
    assignedExperts?: ExpertAssignment[];
    splitRuleId?: string;
    splitRuleLabel?: string;
  }) => void;
  corporateState?: CorporateState;
  onRedeemCorporatePos?: (payload: {
    memberId: string;
    studioName: string;
    studioCity: string;
    serviceName: string;
    grossAmountUsd: number;
    channel: 'marketplace' | 'pos';
  }) => void;
}

const PAYMENT_METHODS: PaymentMethod[] = ['Fonepay QR', 'Cash', 'eSewa', 'Card'];

export const POSCheckoutView: React.FC<POSCheckoutViewProps> = ({
  studio,
  permission,
  appointments,
  inventory,
  staff,
  splitRules = DEFAULT_STUDIO_SPLIT_RULES,
  autoEqualForJuniors = true,
  includeRetailInSplit = false,
  initialAppointmentId,
  nextInvoiceSeq,
  onCompleteSale,
  corporateState,
  onRedeemCorporatePos,
}) => {
  const payableAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.status === 'checked_in' || a.status === 'confirmed'
      ),
    [appointments]
  );

  const [selectedAptId, setSelectedAptId] = useState<string>(() => {
    if (initialAppointmentId) return initialAppointmentId;
    return payableAppointments[0]?.id || 'retail_only';
  });

  const [retailCart, setRetailCart] = useState<Record<string, number>>({});
  const [discountMode, setDiscountMode] = useState<DiscountMode>('percent');
  const [discountInput, setDiscountInput] = useState<string>('0');
  const [buyerPan, setBuyerPan] = useState<string>('');
  const [walkInName, setWalkInName] = useState<string>('Walk-in Guest');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('Fonepay QR');
  const [selectedCorpMemberId, setSelectedCorpMemberId] = useState<string>('');
  const [checkoutError, setCheckoutError] = useState<string>('');

  const activeApt = useMemo(
    () => payableAppointments.find((a) => a.id === selectedAptId),
    [payableAppointments, selectedAptId]
  );

  const [expertDraft, setExpertDraft] = useState<{
    aptKey: string;
    experts: ExpertAssignment[];
    splitRuleId: string;
    splitRuleLabel: string;
  }>(() => {
    const initial = payableAppointments.find((a) => a.id === (initialAppointmentId || payableAppointments[0]?.id));
    if (initial) {
      return {
        aptKey: initial.id,
        experts: getEffectiveExpertsForAppointment(initial, staff),
        splitRuleId: initial.splitRuleId || 'solo',
        splitRuleLabel: initial.splitRuleLabel || 'Solo (100%)',
      };
    }
    return {
      aptKey: 'retail_only',
      experts: staff[0] ? [makeDefaultExpertAssignment(staff[0], 'Retail Sale', true)] : [],
      splitRuleId: 'solo',
      splitRuleLabel: 'Solo (100%)',
    };
  });

  const currentSplit = useMemo(() => {
    if (expertDraft.aptKey === selectedAptId) return expertDraft;
    if (activeApt) {
      return {
        aptKey: activeApt.id,
        experts: getEffectiveExpertsForAppointment(activeApt, staff),
        splitRuleId: activeApt.splitRuleId || 'solo',
        splitRuleLabel: activeApt.splitRuleLabel || 'Solo (100%)',
      };
    }
    return {
      aptKey: 'retail_only',
      experts: staff[0] ? [makeDefaultExpertAssignment(staff[0], 'Retail Sale', true)] : [],
      splitRuleId: 'solo',
      splitRuleLabel: 'Solo (100%)',
    };
  }, [activeApt, expertDraft, selectedAptId, staff]);

  const retailItems = useMemo(
    () => inventory.filter((i) => i.kind === 'retail'),
    [inventory]
  );

  const lines: InvoiceLine[] = useMemo(() => {
    const out: InvoiceLine[] = [];
    if (activeApt) {
      out.push({
        id: `svc-${activeApt.id}`,
        type: 'service',
        refId: activeApt.serviceId,
        name: activeApt.serviceName,
        qty: 1,
        unitPriceNpr: activeApt.totalNpr,
        lineTotalNpr: activeApt.totalNpr,
      });
    }
    for (const [invId, qty] of Object.entries(retailCart)) {
      if (qty <= 0) continue;
      const item = retailItems.find((r) => r.id === invId);
      if (!item || !item.retailPriceNpr) continue;
      out.push({
        id: `ret-${invId}`,
        type: 'retail',
        refId: invId,
        name: item.name,
        qty,
        unitPriceNpr: item.retailPriceNpr,
        lineTotalNpr: item.retailPriceNpr * qty,
      });
    }
    return out;
  }, [activeApt, retailCart, retailItems]);

  const grossSubtotal = useMemo(
    () => lines.reduce((sum, l) => sum + l.lineTotalNpr, 0),
    [lines]
  );

  const numericDiscountInput = Math.max(0, Number(discountInput) || 0);

  const discountNpr = useMemo(() => {
    if (discountMode === 'percent') {
      return Math.min(grossSubtotal, Math.round((grossSubtotal * numericDiscountInput) / 100));
    }
    return Math.min(grossSubtotal, Math.round(numericDiscountInput));
  }, [discountMode, grossSubtotal, numericDiscountInput]);

  // Role permission check directly on Checkout screen
  const exceedsPermission = useMemo(() => {
    if (numericDiscountInput <= 0) return false;
    if (discountMode === 'percent') {
      return numericDiscountInput > permission.maxDiscountPercent;
    }
    return numericDiscountInput > permission.maxDiscountAmount;
  }, [discountMode, numericDiscountInput, permission.maxDiscountAmount, permission.maxDiscountPercent]);

  const taxableAmount = Math.max(0, grossSubtotal - discountNpr);
  const vatAmount = Math.round(taxableAmount * studio.vatRate);
  const grandTotal = taxableAmount + vatAmount;
  const advanceDeducted = activeApt ? activeApt.advancePaidNpr : 0;
  const beforeCorpDue = Math.max(0, grandTotal - advanceDeducted);
  const NPR_PER_USD = 134;
  const selectedCorpMember = useMemo(
    () => corporateState?.members.find((m) => m.id === selectedCorpMemberId) || null,
    [corporateState, selectedCorpMemberId]
  );
  const selectedCorpCompany = useMemo(
    () =>
      selectedCorpMember && corporateState
        ? corporateState.accounts.find((a) => a.id === selectedCorpMember.companyId) || null
        : null,
    [selectedCorpMember, corporateState]
  );
  const corpPosSplit = useMemo(() => {
    if (!selectedCorpMember || !selectedCorpCompany || beforeCorpDue <= 0) return null;
    return computeCorporateSplit(
      Math.max(1, Math.round(beforeCorpDue / NPR_PER_USD)),
      selectedCorpMember,
      selectedCorpCompany
    );
  }, [beforeCorpDue, selectedCorpCompany, selectedCorpMember]);
  const corpPoolDeductNpr = corpPosSplit
    ? Math.min(beforeCorpDue, Math.round(corpPosSplit.companyPoolPaidUsd * NPR_PER_USD))
    : 0;
  const netDue = Math.max(0, beforeCorpDue - corpPoolDeductNpr);

  const serviceRevenuePool = useMemo(() => {
    const svcSum = lines
      .filter((l) => l.type === 'service')
      .reduce((s, l) => s + l.lineTotalNpr, 0);
    if (includeRetailInSplit || svcSum === 0) return taxableAmount;
    if (grossSubtotal > 0 && discountNpr > 0) {
      return Math.max(0, Math.round(svcSum - discountNpr * (svcSum / grossSubtotal)));
    }
    return svcSum;
  }, [discountNpr, grossSubtotal, includeRetailInSplit, lines, taxableAmount]);

  const reconciledExperts = useMemo(
    () => computeExpertShares(currentSplit.experts, serviceRevenuePool),
    [currentSplit.experts, serviceRevenuePool]
  );

  const adjustRetail = (invId: string, delta: number, maxStock: number) => {
    setRetailCart((prev) => {
      const next = Math.max(0, Math.min(maxStock, (prev[invId] || 0) + delta));
      return {...prev, [invId]: next};
    });
  };

  const handleComplete = () => {
    if (lines.length === 0) {
      setCheckoutError('Select an appointment or add a retail product to bill.');
      return;
    }
    if (exceedsPermission) {
      setCheckoutError(
        `${permission.label} role limit exceeded (max ${permission.maxDiscountPercent}% or ${formatNpr(permission.maxDiscountAmount)}). Switch role or lower discount.`
      );
      return;
    }
    setCheckoutError('');
    onCompleteSale({
      appointment: activeApt,
      customerName: activeApt?.customerName || walkInName.trim() || 'Walk-in Guest',
      customerPhone: activeApt?.customerPhone || '',
      buyerPan: buyerPan.trim(),
      lines,
      grossSubtotalNpr: grossSubtotal,
      discountMode,
      discountInput: numericDiscountInput,
      discountNpr,
      taxableAmountNpr: taxableAmount,
      vatAmountNpr: vatAmount,
      grandTotalNpr: grandTotal,
      advanceDeductedNpr: advanceDeducted,
      netPaidAtCheckoutNpr: netDue,
      paymentMethod,
      retailCart: Object.entries(retailCart)
        .filter(([, q]) => q > 0)
        .map(([inventoryId, qty]) => ({inventoryId, qty})),
      assignedExperts: reconciledExperts,
      splitRuleId: currentSplit.splitRuleId,
      splitRuleLabel: currentSplit.splitRuleLabel,
    });
    if (
      selectedCorpMember &&
      corpPosSplit &&
      corpPosSplit.companyPoolPaidUsd > 0 &&
      onRedeemCorporatePos
    ) {
      onRedeemCorporatePos({
        memberId: selectedCorpMember.id,
        studioName: studio.name,
        studioCity: studio.city,
        serviceName: activeApt?.serviceName || lines[0]?.name || 'Studio Visit',
        grossAmountUsd: corpPosSplit.grossAmountUsd,
        channel: 'pos',
      });
    }
    setRetailCart({});
    setDiscountInput('0');
    setBuyerPan('');
    setSelectedCorpMemberId('');
    setSelectedAptId('retail_only');
  };

  return (
    <div className="animate-fade-soft space-y-5 pb-8">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-extrabold tracking-[-0.025em] text-[#230418]">
            Checkout in 2 clicks
          </h1>
          <p className="mt-0.5 text-xs text-[#7A5C6E]">
            Apply role-limited discount, add retail products, split experts, and issue a tax-ready invoice.
          </p>
        </div>
        <span className="inline-flex items-center gap-1.5 text-xs font-medium text-[#5E3A50]">
          <Lock className="h-3.5 w-3.5 text-[#D91B60]" />
          <span>
            {permission.label} limit: {permission.maxDiscountPercent}% /{' '}
            {formatNpr(permission.maxDiscountAmount)}
          </span>
        </span>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:items-start">
        {/* Left: Appointment + Retail + Inline Discount */}
        <div className="space-y-5 lg:col-span-7">
          {/* 1. Select Appointment or Retail Sale */}
          <section className="rounded-3xl border border-[#E7DCE3] bg-white p-5">
            <h2 className="font-display text-base font-bold text-[#230418]">
              Click 1 · Select bill
            </h2>

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              {payableAppointments.map((apt) => {
                const active = selectedAptId === apt.id;
                return (
                  <button
                    key={apt.id}
                    type="button"
                    onClick={() => setSelectedAptId(apt.id)}
                    className={`flex min-h-[68px] flex-col justify-center rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#D91B60] bg-[#FFF5F9]'
                        : 'border-[#ECE2E8] bg-white hover:bg-[#FAF8FA]'
                    }`}
                  >
                    <div className="flex w-full items-center justify-between gap-2">
                      <span className="truncate text-sm font-semibold text-[#230418]">
                        {apt.customerName}
                      </span>
                      <span className="font-mono text-xs font-bold text-[#230418] tabular-nums shrink-0">
                        {formatNpr(apt.totalNpr)}
                      </span>
                    </div>
                    <p className="mt-0.5 truncate text-[11px] text-[#7A5C6E]">
                      {apt.serviceName} · Adv paid: {formatNpr(apt.advancePaidNpr)}
                    </p>
                    {(apt.assignedExperts?.length || 0) > 1 && (
                      <p className="mt-0.5 truncate text-[10px] font-semibold text-[#A80D47]">
                        {apt.assignedExperts!.length} experts · {formatSplitCompact(apt.assignedExperts!)}
                      </p>
                    )}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setSelectedAptId('retail_only')}
                className={`flex min-h-[68px] items-center gap-3 rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                  selectedAptId === 'retail_only'
                    ? 'border-[#230418] bg-[#FAF6F8]'
                    : 'border-dashed border-[#D8C8D2] bg-white hover:bg-[#FAF8FA]'
                }`}
              >
                <ShoppingBag className="h-5 w-5 text-[#D91B60] shrink-0" />
                <div>
                  <p className="text-sm font-semibold text-[#230418]">Retail-only walk-in</p>
                  <p className="text-[11px] text-[#7A5C6E]">Resell products without service</p>
                </div>
              </button>
            </div>

            {!activeApt && (
              <div className="mt-3">
                <input
                  type="text"
                  value={walkInName}
                  onChange={(e) => setWalkInName(e.target.value)}
                  placeholder="Guest name on invoice"
                  className="min-h-[42px] w-full rounded-xl border border-[#E0D3DB] px-3.5 text-sm text-[#230418]"
                />
              </div>
            )}
          </section>

          {/* 2. Add Retail Products */}
          <section className="rounded-3xl border border-[#E7DCE3] bg-white p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-base font-bold text-[#230418]">
                Add retail products
              </h2>
              <span className="text-[11px] text-[#7A5C6E]">Auto-deducts stock</span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {retailItems.map((item) => {
                const qty = retailCart[item.id] || 0;
                const low = item.stockQty <= item.reorderLevel;
                return (
                  <div
                    key={item.id}
                    className={`flex items-center justify-between gap-2 rounded-2xl border p-3 ${
                      qty > 0 ? 'border-[#D91B60] bg-[#FFF5F9]' : 'border-[#ECE2E8] bg-white'
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#230418]">{item.name}</p>
                      <p className="mt-0.5 text-[11px] tabular-nums text-[#7A5C6E]">
                        {formatNpr(item.retailPriceNpr || 0)} ·{' '}
                        <span className={low ? 'font-semibold text-[#B5134D]' : ''}>
                          {item.stockQty} left
                        </span>
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {qty > 0 && (
                        <>
                          <button
                            type="button"
                            onClick={() => adjustRetail(item.id, -1, item.stockQty)}
                            aria-label={`Remove one ${item.name}`}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#E4D6DF] bg-white text-[#360725] cursor-pointer"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>
                          <span className="w-6 text-center font-mono text-xs font-bold tabular-nums">
                            {qty}
                          </span>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={item.stockQty === 0 || qty >= item.stockQty}
                        onClick={() => adjustRetail(item.id, 1, item.stockQty)}
                        aria-label={`Add one ${item.name}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#230418] text-white disabled:opacity-40 cursor-pointer"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* 2b. Multi-Expert Revenue Split Assignment */}
          <section className="rounded-3xl border border-[#E7DCE3] bg-white p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-bold text-[#230418]">
                  Experts &amp; revenue split
                </h2>
                <p className="text-[11px] text-[#7A5C6E]">
                  Split service revenue across 2–4 experts (e.g. equal for juniors, 2/3 &amp; 1/3, or 2/4 · 1/4 · 1/4).
                </p>
              </div>
              <span className="rounded-full bg-[#FFF0F6] px-2.5 py-1 text-[10px] font-bold text-[#A80D47]">
                {currentSplit.splitRuleLabel}
              </span>
            </div>
            <MultiExpertSplitEditor
              staff={staff}
              totalAmountNpr={serviceRevenuePool}
              assignedExperts={reconciledExperts}
              splitRuleId={currentSplit.splitRuleId}
              splitRules={splitRules}
              autoEqualForJuniors={autoEqualForJuniors}
              onChange={(next) =>
                setExpertDraft({
                  aptKey: selectedAptId,
                  experts: next.experts,
                  splitRuleId: next.splitRuleId,
                  splitRuleLabel: next.splitRuleLabel,
                })
              }
            />
          </section>

          {/* 3. Inline Discount Box (% / Rs.) + Buyer PAN + Payment Mode */}
          <section className="rounded-3xl border border-[#E7DCE3] bg-white p-5 space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <div className="flex items-center justify-between">
                  <label htmlFor="pos-discount" className="text-xs font-semibold text-[#360725]">
                    Discount
                  </label>
                  <div className="flex rounded-lg bg-[#F3ECF0] p-0.5">
                    <button
                      type="button"
                      onClick={() => setDiscountMode('percent')}
                      className={`min-h-[26px] rounded-md px-2.5 text-[11px] font-bold cursor-pointer ${
                        discountMode === 'percent' ? 'bg-white text-[#230418] shadow-sm' : 'text-[#6A4A5E]'
                      }`}
                    >
                      %
                    </button>
                    <button
                      type="button"
                      onClick={() => setDiscountMode('amount')}
                      className={`min-h-[26px] rounded-md px-2.5 text-[11px] font-bold cursor-pointer ${
                        discountMode === 'amount' ? 'bg-white text-[#230418] shadow-sm' : 'text-[#6A4A5E]'
                      }`}
                    >
                      Rs.
                    </button>
                  </div>
                </div>
                <input
                  id="pos-discount"
                  type="number"
                  min="0"
                  value={discountInput}
                  onChange={(e) => {
                    setDiscountInput(e.target.value);
                    if (checkoutError) setCheckoutError('');
                  }}
                  placeholder="0"
                  className={`mt-1.5 min-h-[44px] w-full rounded-xl border px-3.5 font-mono text-sm font-semibold tabular-nums focus:outline-none focus:ring-2 ${
                    exceedsPermission
                      ? 'border-[#C91A54] bg-[#FFF5F9] text-[#A30E46] focus:ring-[#D91B60]/20'
                      : 'border-[#E0D3DB] bg-white text-[#230418] focus:border-[#D91B60] focus:ring-[#D91B60]/15'
                  }`}
                />
                {exceedsPermission && (
                  <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#B5134D]">
                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Exceeds {permission.label} limit ({permission.maxDiscountPercent}% /{' '}
                      {formatNpr(permission.maxDiscountAmount)})
                    </span>
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="pos-pan" className="text-xs font-semibold text-[#360725]">
                  Buyer PAN (optional, IRD)
                </label>
                <input
                  id="pos-pan"
                  type="text"
                  value={buyerPan}
                  onChange={(e) => setBuyerPan(e.target.value.replace(/\D/g, '').slice(0, 9))}
                  placeholder="9-digit PAN"
                  className="mt-1.5 min-h-[44px] w-full rounded-xl border border-[#E0D3DB] bg-white px-3.5 font-mono text-sm tabular-nums text-[#230418] focus:border-[#D91B60] focus:outline-none focus:ring-2 focus:ring-[#D91B60]/15"
                />
              </div>
            </div>

            {corporateState && corporateState.members.length > 0 && (
              <div className="rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-3.5">
                <label htmlFor="pos-corp-member" className="block text-xs font-semibold text-[#360725]">
                  Corporate benefit redemption (optional)
                </label>
                <select
                  id="pos-corp-member"
                  value={selectedCorpMemberId}
                  onChange={(e) => setSelectedCorpMemberId(e.target.value)}
                  className="mt-1.5 min-h-[40px] w-full rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs font-medium text-[#230418]"
                >
                  <option value="">None (regular guest checkout)</option>
                  {corporateState.members.map((m) => {
                    const comp = corporateState.accounts.find((a) => a.id === m.companyId);
                    const pct = comp?.subsidyMode === 'full' ? '100%' : '50%';
                    return (
                      <option key={m.id} value={m.id}>
                        {m.name} — {comp?.companyName || 'Corporate'} ({pct} covered · $
                        {Math.max(0, m.monthlyAllowanceUsd - m.usedThisMonthUsd)} left)
                      </option>
                    );
                  })}
                </select>
                {corpPosSplit && (
                  <p className="mt-2 text-[11px] font-medium text-[#15803D] tabular-nums">
                    Corporate pool pays ${corpPosSplit.companyPoolPaidUsd} ({formatNpr(corpPoolDeductNpr)}) · Queued for studio payout.
                  </p>
                )}
              </div>
            )}

            <div>
              <p className="text-xs font-semibold text-[#360725]">Balance payment method</p>
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
                {PAYMENT_METHODS.map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`min-h-[40px] rounded-xl border text-xs font-semibold transition-colors cursor-pointer ${
                      paymentMethod === m
                        ? 'border-[#230418] bg-[#230418] text-white'
                        : 'border-[#E7DCE3] bg-white text-[#360725] hover:bg-[#FAF8FA]'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>
            </div>
          </section>
        </div>

        {/* Right: Live Tax Invoice Preview + Click 2 */}
        <aside className="lg:sticky lg:top-8 lg:col-span-5">
          <div className="rounded-3xl border border-[#E7DCE3] bg-white p-5 shadow-sm">
            <div className="flex items-start justify-between border-b border-[#EFE6EC] pb-3.5">
              <div>
                <p className="flex items-center gap-1.5 text-xs font-semibold text-[#D91B60]">
                  <FileText className="h-3.5 w-3.5" />
                  <span>Tax Invoice Preview</span>
                </p>
                <p className="mt-1 font-display text-sm font-bold text-[#230418]">
                  {studio.name}
                </p>
                <p className="font-mono text-[11px] text-[#7A5C6E] tabular-nums">
                  PAN: {studio.pan} · FY {studio.fiscalYear}
                </p>
              </div>
              <span className="font-mono text-xs font-semibold text-[#360725] tabular-nums">
                {formatInvoiceNumber(studio.fiscalYear, nextInvoiceSeq)}
              </span>
            </div>

            <div className="mt-3.5 space-y-2 border-b border-[#EFE6EC] pb-3.5">
              {lines.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#7A5C6E]">
                  No billable items selected yet.
                </p>
              ) : (
                lines.map((line) => (
                  <div key={line.id} className="flex items-start justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#230418]">
                        {line.name} {line.qty > 1 ? `× ${line.qty}` : ''}
                      </p>
                      <p className="text-[11px] text-[#7A5C6E]">
                        {line.type === 'service' ? 'Service (auto-deducts BOM)' : 'Retail product'}
                      </p>
                    </div>
                    <span className="font-mono font-medium text-[#230418] tabular-nums shrink-0">
                      {formatNpr(line.lineTotalNpr)}
                    </span>
                  </div>
                ))
              )}
            </div>

            <dl className="mt-3.5 space-y-1.5 text-xs">
              <div className="flex justify-between text-[#5E3A50]">
                <dt>Gross subtotal</dt>
                <dd className="font-mono tabular-nums">{formatNpr(grossSubtotal)}</dd>
              </div>
              {discountNpr > 0 && (
                <div className="flex justify-between text-[#B5134D]">
                  <dt>
                    Discount ({discountMode === 'percent' ? `${numericDiscountInput}%` : 'Rs.'})
                  </dt>
                  <dd className="font-mono tabular-nums">− {formatNpr(discountNpr)}</dd>
                </div>
              )}
              <div className="flex justify-between text-[#5E3A50]">
                <dt>Taxable amount</dt>
                <dd className="font-mono tabular-nums">{formatNpr(taxableAmount)}</dd>
              </div>
              <div className="flex justify-between text-[#5E3A50]">
                <dt>VAT (13%)</dt>
                <dd className="font-mono tabular-nums">{formatNpr(vatAmount)}</dd>
              </div>
              <div className="flex justify-between border-t border-[#EFE6EC] pt-2 text-sm font-bold text-[#230418]">
                <dt>Grand total</dt>
                <dd className="font-mono tabular-nums">{formatNpr(grandTotal)}</dd>
              </div>
              {advanceDeducted > 0 && (
                <div className="flex justify-between font-medium text-[#3A7A28]">
                  <dt>Less eSewa advance paid</dt>
                  <dd className="font-mono tabular-nums">− {formatNpr(advanceDeducted)}</dd>
                </div>
              )}
              {corpPoolDeductNpr > 0 && corpPosSplit && (
                <div className="flex justify-between font-semibold text-[#15803D]">
                  <dt>Less corporate pool ({corpPosSplit.employerSharePct}%)</dt>
                  <dd className="font-mono tabular-nums">− {formatNpr(corpPoolDeductNpr)}</dd>
                </div>
              )}
              <div className="flex justify-between rounded-xl bg-[#FAF6F8] px-3 py-2.5 text-sm font-extrabold text-[#230418]">
                <dt>Collect now ({paymentMethod})</dt>
                <dd className="font-mono tabular-nums">{formatNpr(netDue)}</dd>
              </div>
            </dl>

            {/* Live Expert Split Attribution Preview */}
            {reconciledExperts.length > 0 && serviceRevenuePool > 0 && (
              <div className="mt-3.5 rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-3">
                <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-[#230418]">
                  <span>Team attribution ({reconciledExperts.length})</span>
                  <span className="font-mono text-[10px] font-semibold text-[#A80D47]">
                    {currentSplit.splitRuleLabel}
                  </span>
                </div>
                <div className="mt-2 space-y-1">
                  {reconciledExperts.map((exp, idx) => (
                    <div key={exp.staffId} className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="flex min-w-0 items-center gap-1.5 text-[#4E3142]">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{backgroundColor: SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length]}}
                        />
                        <span className="truncate font-semibold text-[#1D0814]">
                          {exp.staffName.split(' ')[0]}
                        </span>
                        <span className="truncate text-[10px] text-[#7A5C6E]">
                          {exp.roleLabel}
                        </span>
                      </span>
                      <span className="shrink-0 font-mono text-[11px] font-bold text-[#1D0814] tabular-nums">
                        {exp.fractionLabel} · {formatNpr(exp.shareAmountNpr || 0)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {checkoutError && (
              <p className="mt-3 text-xs font-semibold text-[#B5134D]">{checkoutError}</p>
            )}

            <button
              type="button"
              onClick={handleComplete}
              className="mt-4 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-xl bg-[#D91B60] px-4 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[#BE1452] cursor-pointer"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Click 2 · Issue IRD invoice</span>
            </button>

            <p className="mt-2.5 text-center text-[11px] text-[#7A5C6E]">
              Auto-deducts inventory, posts to ledger &amp; records audit log.
            </p>
          </div>
        </aside>
      </div>
    </div>
  );
};
