import {
  CorporateAccount,
  CorporateMember,
  CorporatePlanConfig,
  CorporatePlanId,
  CorporateState,
  CorporateSubsidyMode,
} from '../types';

export const CORPORATE_STORAGE_KEY = 'poli_corporate_state_v1';

export const CORPORATE_PLANS: CorporatePlanConfig[] = [
  {
    id: 'flex',
    name: 'Glow Flex',
    tagline: 'For growing teams offering monthly wellness perks',
    monthlyAllowanceUsd: 45,
    maxVisitsPerMonth: 2,
    includesHomeVisits: false,
    perks: [
      'Up to $45/month redeemable at any partner studio',
      'Employer pays 50% or 100% per company policy',
      'Zero breakage waste — funds stay in your company pool',
    ],
  },
  {
    id: 'plus',
    name: 'Sanctuary Plus',
    tagline: 'For hybrid & client-facing teams worldwide',
    monthlyAllowanceUsd: 85,
    maxVisitsPerMonth: 4,
    includesHomeVisits: true,
    perks: [
      'Up to $85/month across studios & at-home specialists',
      'Priority multi-expert team visits supported',
      'Unified monthly corporate invoice & pool ledger',
    ],
  },
  {
    id: 'executive',
    name: 'Executive Atelier',
    tagline: 'For leadership & retention packages',
    monthlyAllowanceUsd: 150,
    maxVisitsPerMonth: 8,
    includesHomeVisits: true,
    perks: [
      'Up to $150/month including bridal & VIP suites',
      'Global redemption across UK, US, SG, EU, AU & Nepal',
      'Dedicated HR analytics & quarterly pool rollover',
    ],
  },
];

export function getCorporatePlan(planId: CorporatePlanId): CorporatePlanConfig {
  return CORPORATE_PLANS.find((p) => p.id === planId) || CORPORATE_PLANS[1];
}

export function getEmployerSharePct(mode: CorporateSubsidyMode): number {
  return mode === 'full' ? 100 : 50;
}

export function computeCorporateSplit(
  grossAmountUsd: number,
  member: CorporateMember,
  account: CorporateAccount
): {
  grossAmountUsd: number;
  remainingAllowanceUsd: number;
  poolAvailableUsd: number;
  companyPoolPaidUsd: number;
  employeeCopayUsd: number;
  employerSharePct: number;
} {
  const safeGross = Math.max(0, Math.round(grossAmountUsd));
  const employerSharePct = getEmployerSharePct(account.subsidyMode);
  const remainingAllowanceUsd = Math.max(0, member.monthlyAllowanceUsd - member.usedThisMonthUsd);
  const poolAvailableUsd = Math.max(0, account.monthlyPoolFundedUsd - account.poolSpentUsd);

  const policyShareUsd = Math.round((safeGross * employerSharePct) / 100);
  const companyPoolPaidUsd = Math.min(policyShareUsd, remainingAllowanceUsd, poolAvailableUsd);
  const employeeCopayUsd = Math.max(0, safeGross - companyPoolPaidUsd);

  return {
    grossAmountUsd: safeGross,
    remainingAllowanceUsd,
    poolAvailableUsd,
    companyPoolPaidUsd,
    employeeCopayUsd,
    employerSharePct,
  };
}

export function createInitialCorporateState(): CorporateState {
  const now = Date.now();
  const daysAgo = (d: number) => new Date(now - d * 86_400_000).toISOString();

  return {
    accounts: [
      {
        id: 'corp-northstar',
        companyName: 'Northstar Cloud',
        industry: 'Software & SaaS',
        hrEmail: 'people@northstarcloud.io',
        domain: 'northstarcloud.io',
        city: 'London · Global',
        planId: 'plus',
        subsidyMode: 'full',
        seatCount: 48,
        monthlyPoolFundedUsd: 4080,
        poolSpentUsd: 306,
        status: 'active',
        enrolledAt: daysAgo(62),
      },
      {
        id: 'corp-meridian',
        companyName: 'Meridian Health Group',
        industry: 'Healthcare',
        hrEmail: 'benefits@meridianhealth.org',
        domain: 'meridianhealth.org',
        city: 'Singapore · Sydney',
        planId: 'plus',
        subsidyMode: 'half',
        seatCount: 65,
        monthlyPoolFundedUsd: 2762,
        poolSpentUsd: 112,
        status: 'active',
        enrolledAt: daysAgo(45),
      },
      {
        id: 'corp-kalatech',
        companyName: 'Kala Tech Ventures',
        industry: 'Fintech',
        hrEmail: 'hr@kalatech.co',
        domain: 'kalatech.co',
        city: 'Kathmandu · Dubai',
        planId: 'flex',
        subsidyMode: 'half',
        seatCount: 32,
        monthlyPoolFundedUsd: 720,
        poolSpentUsd: 68,
        status: 'active',
        enrolledAt: daysAgo(29),
      },
    ],
    members: [
      {
        id: 'mem-maya',
        companyId: 'corp-northstar',
        name: 'Maya Patel',
        email: 'maya.patel@northstarcloud.io',
        employeeCode: 'NS-1042',
        department: 'Product Design',
        monthlyAllowanceUsd: 85,
        usedThisMonthUsd: 0,
        status: 'active',
      },
      {
        id: 'mem-elena',
        companyId: 'corp-northstar',
        name: 'Elena Rossi',
        email: 'elena.rossi@northstarcloud.io',
        employeeCode: 'NS-1189',
        department: 'Engineering',
        monthlyAllowanceUsd: 85,
        usedThisMonthUsd: 62,
        status: 'active',
      },
      {
        id: 'mem-daniel',
        companyId: 'corp-meridian',
        name: 'Daniel Kim',
        email: 'daniel.kim@meridianhealth.org',
        employeeCode: 'MH-2204',
        department: 'Clinical Ops',
        monthlyAllowanceUsd: 85,
        usedThisMonthUsd: 29,
        status: 'active',
      },
      {
        id: 'mem-anita',
        companyId: 'corp-kalatech',
        name: 'Anita Rai',
        email: 'anita.rai@kalatech.co',
        employeeCode: 'KT-0318',
        department: 'Growth',
        monthlyAllowanceUsd: 45,
        usedThisMonthUsd: 22,
        status: 'active',
      },
    ],
    redemptions: [
      {
        id: 'cred-1',
        refCode: 'CRP-8821',
        companyId: 'corp-northstar',
        companyName: 'Northstar Cloud',
        memberId: 'mem-elena',
        memberName: 'Elena Rossi',
        memberEmail: 'elena.rossi@northstarcloud.io',
        studioName: 'Poli Signature Atelier',
        studioCity: 'London',
        serviceName: 'Rose Builder Gel Manicure',
        subsidyMode: 'full',
        grossAmountUsd: 65,
        companyPoolPaidUsd: 65,
        employeeCopayUsd: 0,
        payoutStatus: 'pending_payout',
        channel: 'marketplace',
        createdAt: daysAgo(1),
      },
      {
        id: 'cred-2',
        refCode: 'CRP-8814',
        companyId: 'corp-meridian',
        companyName: 'Meridian Health Group',
        memberId: 'mem-daniel',
        memberName: 'Daniel Kim',
        memberEmail: 'daniel.kim@meridianhealth.org',
        studioName: 'Glaze Nail Bar',
        studioCity: 'Singapore',
        serviceName: 'Russian Manicure & Brow Bar',
        subsidyMode: 'half',
        grossAmountUsd: 58,
        companyPoolPaidUsd: 29,
        employeeCopayUsd: 29,
        payoutStatus: 'pending_payout',
        channel: 'marketplace',
        createdAt: daysAgo(2),
      },
      {
        id: 'cred-3',
        refCode: 'CRP-8790',
        companyId: 'corp-kalatech',
        companyName: 'Kala Tech Ventures',
        memberId: 'mem-anita',
        memberName: 'Anita Rai',
        memberEmail: 'anita.rai@kalatech.co',
        studioName: 'Saffron Bridal & Glow',
        studioCity: 'Dubai',
        serviceName: 'Hydra Facial Express',
        subsidyMode: 'half',
        grossAmountUsd: 44,
        companyPoolPaidUsd: 22,
        employeeCopayUsd: 22,
        payoutStatus: 'settled',
        channel: 'pos',
        createdAt: daysAgo(5),
        settledAt: daysAgo(3),
      },
      {
        id: 'cred-4',
        refCode: 'CRP-8764',
        companyId: 'corp-northstar',
        companyName: 'Northstar Cloud',
        memberId: 'mem-maya',
        memberName: 'Maya Patel',
        memberEmail: 'maya.patel@northstarcloud.io',
        studioName: 'Petal & Polish Studio',
        studioCity: 'New York',
        serviceName: 'Keratin Lash Lift & Gloss',
        subsidyMode: 'full',
        grossAmountUsd: 78,
        companyPoolPaidUsd: 78,
        employeeCopayUsd: 0,
        payoutStatus: 'settled',
        channel: 'marketplace',
        createdAt: daysAgo(9),
        settledAt: daysAgo(7),
      },
    ],
    activeMemberId: null,
  };
}

export function readCorporateState(): CorporateState {
  if (typeof window === 'undefined') return createInitialCorporateState();
  try {
    const raw = window.localStorage.getItem(CORPORATE_STORAGE_KEY);
    if (!raw) return createInitialCorporateState();
    const parsed = JSON.parse(raw) as CorporateState;
    if (!parsed || !Array.isArray(parsed.accounts) || !Array.isArray(parsed.members)) {
      return createInitialCorporateState();
    }
    return parsed;
  } catch {
    return createInitialCorporateState();
  }
}

export function saveCorporateState(state: CorporateState): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(CORPORATE_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota errors
  }
}
