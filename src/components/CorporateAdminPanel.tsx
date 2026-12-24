import React, {useMemo, useState} from 'react';
import {
  Building2,
  CheckCircle2,
  Plus,
  Search,
  UserPlus,
  Wallet,
} from 'lucide-react';
import {
  CorporateAccount,
  CorporatePayoutStatus,
  CorporatePlanId,
  CorporateState,
  CorporateSubsidyMode,
} from '../types';
import {getCorporatePlan, getEmployerSharePct} from '../data/corporateData';

interface CorporateAdminPanelProps {
  corporateState: CorporateState;
  onOpenPortal: (tab?: 'employee' | 'signup' | 'how') => void;
  onTopUpPool: (accountId: string, amountUsd: number) => void;
  onSettlePayout: (redemptionId: string) => void;
  onSettleAllPending: () => void;
  onAddMember: (payload: {
    companyId: string;
    name: string;
    email: string;
    department: string;
  }) => void;
  onNotify: (msg: string) => void;
}

function fmtUsd(n: number): string {
  return `$${Math.round(n).toLocaleString('en-US')}`;
}

export const CorporateAdminPanel: React.FC<CorporateAdminPanelProps> = ({
  corporateState,
  onOpenPortal,
  onTopUpPool,
  onSettlePayout,
  onSettleAllPending,
  onAddMember,
  onNotify,
}) => {
  const [payoutFilter, setPayoutFilter] = useState<'all' | CorporatePayoutStatus>('all');
  const [search, setSearch] = useState('');
  const [addMemberFor, setAddMemberFor] = useState<CorporateAccount | null>(null);
  const [empName, setEmpName] = useState('');
  const [empEmail, setEmpEmail] = useState('');
  const [empDept, setEmpDept] = useState('Operations');

  const poolStats = useMemo(() => {
    const totalFunded = corporateState.accounts.reduce((s, a) => s + a.monthlyPoolFundedUsd, 0);
    const totalRedeemed = corporateState.redemptions.reduce((s, r) => s + r.companyPoolPaidUsd, 0);
    const pendingPayout = corporateState.redemptions
      .filter((r) => r.payoutStatus === 'pending_payout')
      .reduce((s, r) => s + r.companyPoolPaidUsd, 0);
    const settledPayout = corporateState.redemptions
      .filter((r) => r.payoutStatus === 'settled')
      .reduce((s, r) => s + r.companyPoolPaidUsd, 0);
    const pendingCount = corporateState.redemptions.filter(
      (r) => r.payoutStatus === 'pending_payout'
    ).length;
    return {totalFunded, totalRedeemed, pendingPayout, settledPayout, pendingCount};
  }, [corporateState.accounts, corporateState.redemptions]);

  const filteredRedemptions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return corporateState.redemptions.filter((r) => {
      if (payoutFilter !== 'all' && r.payoutStatus !== payoutFilter) return false;
      if (!q) return true;
      return `${r.refCode} ${r.companyName} ${r.memberName} ${r.studioName} ${r.studioCity} ${r.serviceName}`
        .toLowerCase()
        .includes(q);
    });
  }, [corporateState.redemptions, payoutFilter, search]);

  const handleAddMemberSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addMemberFor || !empName.trim() || !empEmail.trim()) return;
    onAddMember({
      companyId: addMemberFor.id,
      name: empName.trim(),
      email: empEmail.trim(),
      department: empDept.trim() || 'General',
    });
    setEmpName('');
    setEmpEmail('');
    setAddMemberFor(null);
  };

  return (
    <div className="space-y-6">
      {/* Pool Action Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-[#EFE2EA] bg-white p-5">
        <div>
          <h2 className="font-display text-lg font-extrabold tracking-[-0.02em] text-[#15050D]">
            Corporate Cash Pool &amp; Studio Payouts
          </h2>
          <p className="mt-0.5 text-xs text-[#6E5563]">
            Companies fund one shared pool (50% or 100% subsidy). Settle pooled cash directly to the partner studios employees choose.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onOpenPortal('employee')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-[#E2D2DC] bg-white px-4 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] hover:text-[#A80D47] whitespace-nowrap cursor-pointer"
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Employee portal preview</span>
          </button>
          <button
            type="button"
            onClick={() => onOpenPortal('signup')}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#A80D47] px-4 text-xs font-semibold text-white hover:bg-[#890939] whitespace-nowrap cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Sign up company</span>
          </button>
        </div>
      </div>

      {/* 4-Column Corporate Cash Pool KPI Strip */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
          <p className="text-xs font-medium text-[#6E5563]">Total pooled cash</p>
          <p className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#15050D] tabular-nums">
            {fmtUsd(poolStats.totalFunded)}
          </p>
          <p className="mt-1 text-xs text-[#7A5C6E] tabular-nums">
            {corporateState.accounts.length} enrolled companies
          </p>
        </div>
        <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
          <p className="text-xs font-medium text-[#6E5563]">Available in pool</p>
          <p className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#15050D] tabular-nums">
            {fmtUsd(Math.max(0, poolStats.totalFunded - poolStats.totalRedeemed))}
          </p>
          <p className="mt-1 text-xs text-[#15803D] tabular-nums">
            {fmtUsd(poolStats.totalRedeemed)} redeemed to date
          </p>
        </div>
        <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
          <p className="text-xs font-medium text-[#6E5563]">Pending studio payouts</p>
          <p className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#B45309] tabular-nums">
            {fmtUsd(poolStats.pendingPayout)}
          </p>
          <p className="mt-1 text-xs text-[#7A5C6E] tabular-nums">
            {poolStats.pendingCount} visits awaiting settlement
          </p>
        </div>
        <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
          <p className="text-xs font-medium text-[#6E5563]">Settled to studios</p>
          <p className="mt-2 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#15803D] tabular-nums">
            {fmtUsd(poolStats.settledPayout)}
          </p>
          <p className="mt-1 text-xs text-[#7A5C6E]">Paid out from pool</p>
        </div>
      </div>

      {/* Enrolled Companies Table */}
      <section className="overflow-hidden rounded-3xl border border-[#EFE2EA] bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#F2E9EE] px-5 py-4">
          <h3 className="font-display text-sm font-bold text-[#15050D]">
            Enrolled companies &amp; subsidy plans
          </h3>
          <span className="text-xs text-[#6E5563] tabular-nums">
            {corporateState.members.length} active employees
          </span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs">
            <thead className="bg-[#FCFAFB] text-[#6E5563]">
              <tr>
                <th className="px-5 py-3 font-semibold">Company</th>
                <th className="px-5 py-3 font-semibold">Plan</th>
                <th className="px-5 py-3 font-semibold">Subsidy split</th>
                <th className="px-5 py-3 text-right font-semibold">Seats</th>
                <th className="px-5 py-3 text-right font-semibold">Pool funded</th>
                <th className="px-5 py-3 text-right font-semibold">Remaining</th>
                <th className="px-5 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9EE]">
              {corporateState.accounts.map((acct) => {
                const plan = getCorporatePlan(acct.planId as CorporatePlanId);
                const remaining = Math.max(0, acct.monthlyPoolFundedUsd - acct.poolSpentUsd);
                const pct = getEmployerSharePct(acct.subsidyMode as CorporateSubsidyMode);
                const empCount = corporateState.members.filter((m) => m.companyId === acct.id).length;
                return (
                  <tr key={acct.id} className="hover:bg-[#FDF9FB]">
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#15050D]">{acct.companyName}</p>
                      <p className="text-[11px] text-[#6E5563]">
                        {acct.city} · {acct.hrEmail}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-[#360725]">
                      {plan.name} · {fmtUsd(plan.monthlyAllowanceUsd)}/mo
                    </td>
                    <td className="px-5 py-3.5 font-semibold text-[#A80D47]">
                      {pct}% company / {100 - pct}% employee
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#15050D]">
                      {acct.seatCount} ({empCount} active)
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-[#15050D]">
                      {fmtUsd(acct.monthlyPoolFundedUsd)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-semibold tabular-nums text-[#15803D]">
                      {fmtUsd(remaining)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            onTopUpPool(acct.id, 500);
                            onNotify(`Added $500 to ${acct.companyName}'s cash pool`);
                          }}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-full border border-[#E2D2DC] px-3 text-[11px] font-semibold text-[#15050D] hover:border-[#15050D] cursor-pointer"
                        >
                          <Wallet className="h-3 w-3" />
                          <span>+$500 pool</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAddMemberFor(acct)}
                          className="inline-flex min-h-[32px] items-center gap-1 rounded-full bg-[#F5EDF1] px-3 text-[11px] font-semibold text-[#360725] hover:bg-[#EBDCE4] cursor-pointer"
                        >
                          <UserPlus className="h-3 w-3" />
                          <span>Add staff</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Add Employee Inline Form */}
      {addMemberFor && (
        <form
          onSubmit={handleAddMemberSubmit}
          className="flex flex-col gap-3 rounded-2xl border border-[#C81858]/30 bg-[#FFF8FB] p-5 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <p className="mb-1 text-xs font-semibold text-[#360725]">
              Add employee to {addMemberFor.companyName}
            </p>
            <input
              type="text"
              required
              value={empName}
              onChange={(e) => setEmpName(e.target.value)}
              placeholder="Employee full name"
              className="min-h-[40px] w-full rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs text-[#15050D]"
            />
          </div>
          <div className="flex-1">
            <p className="mb-1 text-xs font-semibold text-[#360725]">Work email</p>
            <input
              type="email"
              required
              value={empEmail}
              onChange={(e) => setEmpEmail(e.target.value)}
              placeholder={`name@${addMemberFor.domain}`}
              className="min-h-[40px] w-full rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs text-[#15050D]"
            />
          </div>
          <div className="w-full sm:w-40">
            <p className="mb-1 text-xs font-semibold text-[#360725]">Department</p>
            <input
              type="text"
              value={empDept}
              onChange={(e) => setEmpDept(e.target.value)}
              placeholder="Team"
              className="min-h-[40px] w-full rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs text-[#15050D]"
            />
          </div>
          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="min-h-[40px] rounded-xl bg-[#A80D47] px-4 text-xs font-semibold text-white hover:bg-[#890939] cursor-pointer"
            >
              Add
            </button>
            <button
              type="button"
              onClick={() => setAddMemberFor(null)}
              className="min-h-[40px] rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs font-semibold text-[#6E5563] cursor-pointer"
            >
              Cancel
            </button>
          </div>
        </form>
      )}

      {/* Studio Redemption & Payout Settlement Ledger */}
      <section className="overflow-hidden rounded-3xl border border-[#EFE2EA] bg-white">
        <div className="flex flex-col gap-3 border-b border-[#F2E9EE] p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F7F1F4] p-1">
            {(
              [
                {id: 'all', label: `All (${corporateState.redemptions.length})`},
                {id: 'pending_payout', label: `Pending payout (${poolStats.pendingCount})`},
                {id: 'settled', label: 'Settled'},
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPayoutFilter(t.id)}
                className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                  payoutFilter === t.id
                    ? 'bg-white text-[#15050D] shadow-xs'
                    : 'text-[#6E5563] hover:text-[#15050D]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#7A5C6E]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search studio or employee"
                className="min-h-[38px] rounded-full border border-[#E2D2DC] bg-[#FCFAFB] pl-8 pr-3 text-xs text-[#15050D] focus:border-[#A80D47] focus:outline-none"
              />
            </div>

            {poolStats.pendingCount > 0 && (
              <button
                type="button"
                onClick={() => {
                  onSettleAllPending();
                  onNotify(`Settled ${fmtUsd(poolStats.pendingPayout)} across ${poolStats.pendingCount} studio payouts`);
                }}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#15803D] px-4 text-xs font-semibold text-white hover:bg-[#116631] whitespace-nowrap cursor-pointer"
              >
                <CheckCircle2 className="h-3.5 w-3.5" />
                <span>Settle all ({fmtUsd(poolStats.pendingPayout)})</span>
              </button>
            )}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-xs">
            <thead className="bg-[#FCFAFB] text-[#6E5563]">
              <tr>
                <th className="px-5 py-3 font-semibold">Ref / Channel</th>
                <th className="px-5 py-3 font-semibold">Employee &amp; company</th>
                <th className="px-5 py-3 font-semibold">Chosen studio &amp; service</th>
                <th className="px-5 py-3 text-right font-semibold">Total</th>
                <th className="px-5 py-3 text-right font-semibold">Pool payout</th>
                <th className="px-5 py-3 text-right font-semibold">Co-pay</th>
                <th className="px-5 py-3 text-right font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F2E9EE]">
              {filteredRedemptions.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-5 py-8 text-center text-[#6E5563]">
                    No corporate redemptions match your current filter.
                  </td>
                </tr>
              ) : (
                filteredRedemptions.map((r) => (
                  <tr key={r.id} className="hover:bg-[#FDF9FB]">
                    <td className="px-5 py-3.5">
                      <p className="font-mono font-semibold text-[#15050D]">{r.refCode}</p>
                      <p className="text-[11px] text-[#6E5563]">
                        {r.channel === 'marketplace' ? 'Marketplace' : 'Studio POS'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#15050D]">{r.memberName}</p>
                      <p className="text-[11px] text-[#6E5563]">
                        {r.companyName} · {r.subsidyMode === 'full' ? '100% paid' : '50/50 split'}
                      </p>
                    </td>
                    <td className="px-5 py-3.5">
                      <p className="font-semibold text-[#15050D]">{r.studioName}</p>
                      <p className="text-[11px] text-[#6E5563]">
                        {r.studioCity} · {r.serviceName}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#15050D]">
                      {fmtUsd(r.grossAmountUsd)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono font-bold tabular-nums text-[#A80D47]">
                      {fmtUsd(r.companyPoolPaidUsd)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono tabular-nums text-[#5E3A50]">
                      {fmtUsd(r.employeeCopayUsd)}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      {r.payoutStatus === 'settled' ? (
                        <span className="font-semibold text-[#15803D]">Paid to studio</span>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            onSettlePayout(r.id);
                            onNotify(`Settled ${fmtUsd(r.companyPoolPaidUsd)} to ${r.studioName}`);
                          }}
                          className="inline-flex min-h-[30px] items-center rounded-full bg-[#210614] px-3 text-[11px] font-semibold text-white hover:bg-[#15803D] cursor-pointer"
                        >
                          Pay studio
                        </button>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
};
