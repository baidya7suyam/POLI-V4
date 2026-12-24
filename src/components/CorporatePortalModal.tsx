import React, {useEffect, useMemo, useState} from 'react';
import {
  ArrowRight,
  Building2,
  Check,
  CheckCircle2,
  LogOut,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  CorporateAccount,
  CorporateMember,
  CorporatePlanId,
  CorporateState,
  CorporateSubsidyMode,
} from '../types';
import {
  CORPORATE_PLANS,
  getCorporatePlan,
  getEmployerSharePct,
} from '../data/corporateData';
import {
  CashPoolVaultIcon,
  CorporateBuildingIcon,
  EmployeePassIcon,
} from './AirbnbBeautyIcons';

interface CorporatePortalModalProps {
  open: boolean;
  initialTab?: 'employee' | 'signup' | 'how';
  corporateState: CorporateState;
  onClose: () => void;
  onLoginMember: (emailOrId: string) => {ok: boolean; message: string};
  onLogoutMember: () => void;
  onEnrollCompany: (payload: {
    companyName: string;
    industry: string;
    hrEmail: string;
    city: string;
    planId: CorporatePlanId;
    subsidyMode: CorporateSubsidyMode;
    seatCount: number;
    firstEmployeeName: string;
    firstEmployeeEmail: string;
  }) => {account: CorporateAccount; member: CorporateMember};
  onStartRedeeming?: () => void;
  onNotify: (msg: string) => void;
}

function fmtUsd(amount: number): string {
  return `$${Math.round(amount).toLocaleString('en-US')}`;
}

export const CorporatePortalModal: React.FC<CorporatePortalModalProps> = ({
  open,
  initialTab = 'employee',
  corporateState,
  onClose,
  onLoginMember,
  onLogoutMember,
  onEnrollCompany,
  onStartRedeeming,
  onNotify,
}) => {
  const [tab, setTab] = useState<'employee' | 'signup' | 'how'>(initialTab);
  const [loginEmail, setLoginEmail] = useState('');
  const [loginError, setLoginError] = useState('');

  useEffect(() => {
    if (open) setTab(initialTab);
  }, [open, initialTab]);

  // Company signup form
  const [companyName, setCompanyName] = useState('');
  const [industry, setIndustry] = useState('Technology');
  const [hrEmail, setHrEmail] = useState('');
  const [city, setCity] = useState('London · Global');
  const [planId, setPlanId] = useState<CorporatePlanId>('plus');
  const [subsidyMode, setSubsidyMode] = useState<CorporateSubsidyMode>('half');
  const [seatCount, setSeatCount] = useState(40);
  const [firstEmpName, setFirstEmpName] = useState('');
  const [firstEmpEmail, setFirstEmpEmail] = useState('');

  const activeMember = useMemo(
    () => corporateState.members.find((m) => m.id === corporateState.activeMemberId) || null,
    [corporateState.activeMemberId, corporateState.members]
  );

  const activeCompany = useMemo(
    () =>
      activeMember
        ? corporateState.accounts.find((a) => a.id === activeMember.companyId) || null
        : null,
    [activeMember, corporateState.accounts]
  );

  const activeMemberRedemptions = useMemo(
    () =>
      activeMember
        ? corporateState.redemptions.filter((r) => r.memberId === activeMember.id)
        : [],
    [activeMember, corporateState.redemptions]
  );

  const selectedPlan = getCorporatePlan(planId);
  const employerSharePct = getEmployerSharePct(subsidyMode);
  const perSeatCompanyCost = Math.round((selectedPlan.monthlyAllowanceUsd * employerSharePct) / 100);
  const perSeatEmployeeCost = selectedPlan.monthlyAllowanceUsd - perSeatCompanyCost;
  const monthlyPoolTotal = perSeatCompanyCost * seatCount;

  if (!open) return null;

  const handleEmployeeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onLoginMember(loginEmail.trim());
    if (!res.ok) {
      setLoginError(res.message);
      return;
    }
    setLoginError('');
    setLoginEmail('');
    onNotify(res.message);
  };

  const handleSignupSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!companyName.trim() || !hrEmail.trim()) {
      onNotify('Enter company name and HR email to enroll');
      return;
    }
    const domain = hrEmail.includes('@') ? hrEmail.split('@')[1].trim() : 'company.com';
    const empEmail = firstEmpEmail.trim() || `alex@${domain}`;
    const empName = firstEmpName.trim() || 'Alex Morgan';

    const {account, member} = onEnrollCompany({
      companyName: companyName.trim(),
      industry: industry.trim() || 'General',
      hrEmail: hrEmail.trim(),
      city: city.trim() || 'Global',
      planId,
      subsidyMode,
      seatCount,
      firstEmployeeName: empName,
      firstEmployeeEmail: empEmail,
    });

    onNotify(
      `${account.companyName} enrolled! Pool funded with ${fmtUsd(account.monthlyPoolFundedUsd)}/mo. Logged in as ${member.name}.`
    );
    setCompanyName('');
    setHrEmail('');
    setFirstEmpName('');
    setFirstEmpEmail('');
    setTab('employee');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Poli Corporate Benefits Portal"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 border-b border-[#EBEBEB] bg-gradient-to-r from-[#F8FAFF] via-white to-[#FFF7FA] px-6 py-5">
          <div className="flex items-start gap-3.5">
            <CorporateBuildingIcon className="mt-0.5 h-11 w-11 shrink-0" />
            <div>
              <p className="text-xs font-bold text-[#2563EB]">Poli for Teams</p>
              <h2 className="mt-0.5 font-display text-xl font-extrabold tracking-[-0.025em] text-[#222222]">
                Corporate membership &amp; employee benefits
              </h2>
              <p className="mt-1 text-xs text-[#6A6A6A]">
                Companies pay 50% or 100% into a shared cash pool. Employees redeem at any studio worldwide.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close corporate portal"
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[#E5E5E5] bg-white text-[#222222] hover:bg-[#F5F5F5] cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Clean Segmented Tabs with Colorful Icons */}
        <div className="border-b border-[#F2F2F2] px-6 py-3">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-xl bg-[#F4F2F3] p-1">
            {(
              [
                {
                  id: 'employee',
                  label: activeMember ? `Member · ${activeMember.name.split(' ')[0]}` : 'Employee login',
                  icon: EmployeePassIcon,
                },
                {id: 'signup', label: 'Sign up a company', icon: CorporateBuildingIcon},
                {id: 'how', label: 'How cash pool works', icon: CashPoolVaultIcon},
              ] as const
            ).map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTab(t.id)}
                  className={`inline-flex min-h-[38px] items-center gap-2 rounded-lg px-3.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                    tab === t.id
                      ? 'bg-white text-[#222222] shadow-xs'
                      : 'text-[#6A6A6A] hover:text-[#222222]'
                  }`}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                  <span>{t.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {tab === 'employee' && (
            <div className="space-y-6">
              {activeMember && activeCompany ? (
                <>
                  {/* Logged-in Employee Sanctuary Card */}
                  <div
                    className="relative overflow-hidden rounded-3xl p-6 text-white"
                    style={{
                      background: 'linear-gradient(135deg, #210614 0%, #4A0E2D 62%, #8F1042 100%)',
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="text-xs text-white/75">
                          {activeCompany.companyName} · {activeMember.department} · ID {activeMember.employeeCode}
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em]">
                          Welcome, {activeMember.name}
                        </h3>
                        <p className="mt-1 text-xs text-white/80">
                          Your company covers{' '}
                          <strong className="text-white">
                            {getEmployerSharePct(activeCompany.subsidyMode)}% of eligible visits
                          </strong>
                          {activeCompany.subsidyMode === 'half'
                            ? ' (you pay the remaining 50%)'
                            : ' ($0 employee co-pay up to allowance)'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onLogoutMember();
                          onNotify('Signed out of corporate benefit account');
                        }}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full bg-white/12 px-3.5 text-xs font-semibold text-white hover:bg-white/22 cursor-pointer"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Sign out</span>
                      </button>
                    </div>

                    <div className="mt-6 grid grid-cols-1 gap-4 border-t border-white/15 pt-5 sm:grid-cols-3">
                      <div>
                        <p className="text-[11px] text-white/70">Remaining this month</p>
                        <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                          {fmtUsd(Math.max(0, activeMember.monthlyAllowanceUsd - activeMember.usedThisMonthUsd))}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-white/70">Used so far</p>
                        <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                          {fmtUsd(activeMember.usedThisMonthUsd)}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] text-white/70">Monthly allowance</p>
                        <p className="mt-1 font-display text-2xl font-extrabold tabular-nums">
                          {fmtUsd(activeMember.monthlyAllowanceUsd)}
                        </p>
                      </div>
                    </div>

                    <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                      <span className="text-xs text-white/75">
                        Subsidy is deducted from {activeCompany.companyName}&apos;s central pool when you book.
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          if (onStartRedeeming) onStartRedeeming();
                          onClose();
                        }}
                        className="inline-flex min-h-[42px] items-center gap-2 rounded-full bg-white px-5 text-xs font-semibold text-[#210614] hover:bg-[#FFF0F6] cursor-pointer"
                      >
                        <span>Browse studios &amp; redeem</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Employee Redemption History */}
                  <div>
                    <h4 className="text-sm font-bold text-[#222222]">Your redeemed visits</h4>
                    {activeMemberRedemptions.length === 0 ? (
                      <p className="mt-2 rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-4 text-xs text-[#6A6A6A]">
                        No visits redeemed yet this month. Pick any studio in the marketplace to apply your corporate benefit automatically.
                      </p>
                    ) : (
                      <div className="mt-3 divide-y divide-[#F0E8EC] overflow-hidden rounded-2xl border border-[#EFE2EA]">
                        {activeMemberRedemptions.map((r) => (
                          <div
                            key={r.id}
                            className="flex flex-wrap items-center justify-between gap-3 bg-white px-4 py-3 text-xs"
                          >
                            <div>
                              <p className="font-semibold text-[#222222]">
                                {r.studioName} · {r.serviceName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-[#6A6A6A]">
                                {r.studioCity} · {r.refCode} ·{' '}
                                {r.payoutStatus === 'settled' ? 'Studio paid' : 'Payout queued to studio'}
                              </p>
                            </div>
                            <div className="text-right font-mono tabular-nums">
                              <p className="font-bold text-[#15803D]">
                                Pool paid {fmtUsd(r.companyPoolPaidUsd)}
                              </p>
                              <p className="text-[11px] text-[#6A6A6A]">
                                You paid {fmtUsd(r.employeeCopayUsd)}
                              </p>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <>
                  {/* Employee Sign-In Form */}
                  <form onSubmit={handleEmployeeSubmit} className="space-y-4">
                    <div>
                      <label htmlFor="corp-login-email" className="block text-xs font-semibold text-[#222222]">
                        Work email or employee ID
                      </label>
                      <div className="mt-1.5 flex flex-col gap-2.5 sm:flex-row">
                        <input
                          id="corp-login-email"
                          type="text"
                          required
                          value={loginEmail}
                          onChange={(e) => {
                            setLoginEmail(e.target.value);
                            setLoginError('');
                          }}
                          placeholder="e.g. maya.patel@northstarcloud.io or NS-1042"
                          className="min-h-[44px] flex-1 rounded-xl border border-[#DDDDDD] px-4 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                        />
                        <button
                          type="submit"
                          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#C81858] px-6 text-sm font-semibold text-white hover:bg-[#A30E46] whitespace-nowrap cursor-pointer"
                        >
                          <span>Sign in</span>
                          <ArrowRight className="h-4 w-4" />
                        </button>
                      </div>
                      {loginError && (
                        <p className="mt-2 text-xs font-semibold text-[#B5134D]">{loginError}</p>
                      )}
                    </div>
                  </form>

                  {/* Quick One-Click Demo Accounts */}
                  <div className="border-t border-[#EFEFEF] pt-5">
                    <p className="text-xs font-semibold text-[#222222]">
                      Try a preview employee account (one click)
                    </p>
                    <p className="mt-0.5 text-xs text-[#6A6A6A]">
                      No password needed while previewing — test both 100% company-paid and 50/50 split plans.
                    </p>
                    <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {corporateState.members.slice(0, 4).map((mem, idx) => {
                        const comp = corporateState.accounts.find((a) => a.id === mem.companyId);
                        if (!comp) return null;
                        const remaining = Math.max(0, mem.monthlyAllowanceUsd - mem.usedThisMonthUsd);
                        const initials = comp.companyName
                          .split(' ')
                          .map((w) => w[0])
                          .slice(0, 2)
                          .join('')
                          .toUpperCase();
                        const badgeColors = [
                          'bg-[#2563EB] text-white',
                          'bg-[#0D9488] text-white',
                          'bg-[#C81858] text-white',
                          'bg-[#6D28D9] text-white',
                        ];
                        return (
                          <button
                            key={mem.id}
                            type="button"
                            onClick={() => {
                              const res = onLoginMember(mem.id);
                              if (res.ok) onNotify(res.message);
                            }}
                            className="group flex items-start gap-3 rounded-2xl border border-[#EAE1E6] bg-white p-4 text-left transition-all hover:-translate-y-0.5 hover:border-[#2563EB] hover:shadow-[0_10px_24px_-14px_rgba(37,99,235,0.3)] cursor-pointer"
                          >
                            <span
                              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl font-display text-xs font-extrabold ${badgeColors[idx % badgeColors.length]}`}
                            >
                              {initials}
                            </span>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center justify-between gap-2">
                                <span className="truncate text-sm font-bold text-[#222222]">
                                  {mem.name}
                                </span>
                                <span className="shrink-0 font-mono text-[11px] font-bold text-[#15803D] tabular-nums">
                                  {comp.subsidyMode === 'full' ? '100% paid' : '50/50 split'}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-xs text-[#6A6A6A]">
                                {comp.companyName} · {mem.department}
                              </p>
                              <p className="mt-1.5 truncate font-mono text-[11px] text-[#5E3A50] tabular-nums">
                                {mem.email} · {fmtUsd(remaining)} left
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </>
              )}
            </div>
          )}

          {tab === 'signup' && (
            <form onSubmit={handleSignupSubmit} className="space-y-6">
              {/* Plan selection */}
              <div>
                <p className="text-xs font-semibold text-[#222222]">01. Choose a monthly allowance tier</p>
                <div className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
                  {CORPORATE_PLANS.map((plan) => {
                    const active = planId === plan.id;
                    return (
                      <button
                        key={plan.id}
                        type="button"
                        onClick={() => setPlanId(plan.id)}
                        className={`flex flex-col items-start rounded-2xl border p-4 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#C81858] bg-[#FFF7FA]'
                            : 'border-[#E7DDE2] bg-white hover:border-[#222222]'
                        }`}
                      >
                        <p className="font-display text-sm font-bold text-[#222222]">{plan.name}</p>
                        <p className="mt-1 font-display text-2xl font-extrabold text-[#222222] tabular-nums">
                          {fmtUsd(plan.monthlyAllowanceUsd)}
                          <span className="ml-1 font-sans text-xs font-normal text-[#6A6A6A]">/ seat</span>
                        </p>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#6A6A6A]">{plan.tagline}</p>
                        <ul className="mt-3 space-y-1 text-[11px] text-[#4E3142]">
                          {plan.perks.slice(0, 2).map((perk) => (
                            <li key={perk} className="flex items-start gap-1.5">
                              <Check className="mt-0.5 h-3 w-3 shrink-0 text-[#C81858]" />
                              <span>{perk}</span>
                            </li>
                          ))}
                        </ul>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Subsidy rule + seats */}
              <div className="grid grid-cols-1 gap-5 rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-5 md:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-[#222222]">02. Employer subsidy rule</p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2">
                    {(
                      [
                        {id: 'half', title: '50% company', sub: 'Employee pays 50%'},
                        {id: 'full', title: '100% company', sub: 'Fully covered perk'},
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSubsidyMode(opt.id)}
                        className={`rounded-xl border px-3 py-3 text-left transition-colors cursor-pointer ${
                          subsidyMode === opt.id
                            ? 'border-[#210614] bg-[#210614] text-white'
                            : 'border-[#E0D3DB] bg-white text-[#222222] hover:border-[#210614]'
                        }`}
                      >
                        <p className="text-xs font-bold">{opt.title}</p>
                        <p
                          className={`mt-0.5 text-[11px] ${
                            subsidyMode === opt.id ? 'text-white/75' : 'text-[#6A6A6A]'
                          }`}
                        >
                          {opt.sub}
                        </p>
                      </button>
                    ))}
                  </div>

                  <label className="mt-4 block text-xs font-semibold text-[#222222]">
                    Seats enrolled: <span className="font-mono tabular-nums">{seatCount} employees</span>
                  </label>
                  <input
                    type="range"
                    min={10}
                    max={250}
                    step={5}
                    value={seatCount}
                    onChange={(e) => setSeatCount(Number(e.target.value))}
                    className="mt-2 w-full accent-[#C81858]"
                  />
                </div>

                <div className="flex flex-col justify-between rounded-xl border border-[#EAE0E5] bg-white p-4">
                  <div>
                    <p className="text-xs font-semibold text-[#6A6A6A]">Monthly cash pool deposit</p>
                    <p className="mt-1 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#210614] tabular-nums">
                      {fmtUsd(monthlyPoolTotal)}
                    </p>
                    <p className="mt-1 text-xs text-[#6A6A6A] tabular-nums">
                      {seatCount} seats × {fmtUsd(perSeatCompanyCost)} company share ({employerSharePct}%)
                    </p>
                  </div>
                  <div className="mt-4 border-t border-[#F2E9EE] pt-3 text-xs text-[#4E3142] tabular-nums">
                    Employee co-pay per full allowance: <strong>{fmtUsd(perSeatEmployeeCost)}</strong> ·
                    Cash stays in your company pool until employees visit a studio.
                  </div>
                </div>
              </div>

              {/* Company details */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <input
                  type="text"
                  required
                  value={companyName}
                  onChange={(e) => setCompanyName(e.target.value)}
                  placeholder="Company name (e.g. Acme Studios)"
                  className="min-h-[42px] rounded-xl border border-[#DDDDDD] px-3.5 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
                <input
                  type="email"
                  required
                  value={hrEmail}
                  onChange={(e) => setHrEmail(e.target.value)}
                  placeholder="HR / finance email (hr@acme.com)"
                  className="min-h-[42px] rounded-xl border border-[#DDDDDD] px-3.5 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
                <input
                  type="text"
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="Industry (e.g. Software, Finance)"
                  className="min-h-[42px] rounded-xl border border-[#DDDDDD] px-3.5 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
                <input
                  type="text"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  placeholder="HQ City (e.g. London · Remote)"
                  className="min-h-[42px] rounded-xl border border-[#DDDDDD] px-3.5 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
                <input
                  type="text"
                  value={firstEmpName}
                  onChange={(e) => setFirstEmpName(e.target.value)}
                  placeholder="First employee name (optional)"
                  className="min-h-[42px] rounded-xl border border-[#DDDDDD] px-3.5 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
                <input
                  type="email"
                  value={firstEmpEmail}
                  onChange={(e) => setFirstEmpEmail(e.target.value)}
                  placeholder="First employee login email (optional)"
                  className="min-h-[42px] rounded-xl border border-[#DDDDDD] px-3.5 text-sm text-[#222222] focus:border-[#222222] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-[#C81858] px-6 text-sm font-semibold text-white hover:bg-[#A30E46] cursor-pointer"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Enroll company &amp; fund {fmtUsd(monthlyPoolTotal)} pool (Preview)</span>
              </button>
            </form>
          )}

          {tab === 'how' && (
            <div className="space-y-5">
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {[
                  {
                    icon: CashPoolVaultIcon,
                    title: '01. Central Cash Pool',
                    body: 'Each enrolled company funds one monthly pool based on seat count and subsidy rule (50% or 100%). No wasted individual vouchers.',
                  },
                  {
                    icon: EmployeePassIcon,
                    title: '02. Employee Freedom',
                    body: 'Employees sign in with their work email and pick any partner studio or at-home team. Their company share deducts automatically.',
                  },
                  {
                    icon: CorporateBuildingIcon,
                    title: '03. Payout to Studios',
                    body: 'Every redemption logs the exact studio chosen by the employee. Poli settles cash directly from the corporate pool to that studio.',
                  },
                ].map((step) => {
                  const Icon = step.icon;
                  return (
                    <div
                      key={step.title}
                      className="rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-5"
                    >
                      <Icon className="h-9 w-9" />
                      <h4 className="mt-3 font-display text-sm font-bold text-[#222222]">
                        {step.title}
                      </h4>
                      <p className="mt-1.5 text-xs leading-relaxed text-[#6A6A6A]">
                        {step.body}
                      </p>
                    </div>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-[#EFE2EA] bg-white p-5">
                <h4 className="text-sm font-bold text-[#222222]">Example: $80 studio visit</h4>
                <div className="mt-3 grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
                  <div className="rounded-xl bg-[#FAF6F8] p-4">
                    <p className="font-bold text-[#222222]">50% Company / 50% Employee plan</p>
                    <p className="mt-1 text-[#5E3A50] tabular-nums">
                      Corporate pool pays <strong>$40</strong> · Employee pays <strong>$40</strong> ·
                      Chosen studio receives <strong>$80 total</strong> ($40 settled from pool + $40 checkout).
                    </p>
                  </div>
                  <div className="rounded-xl bg-[#F3FBF5] p-4">
                    <p className="font-bold text-[#222222]">100% Company Paid plan</p>
                    <p className="mt-1 text-[#15803D] tabular-nums">
                      Corporate pool pays <strong>$80</strong> · Employee pays <strong>$0</strong> ·
                      Chosen studio receives <strong>$80 settled directly from pool</strong>.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
