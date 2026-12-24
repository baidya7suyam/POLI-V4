import {
  Appointment,
  ExpertAssignment,
  ExpertSeniority,
  IRDInvoice,
  StaffMember,
  StudioSplitRule,
} from '../types';

export const SENIORITY_LABELS: Record<ExpertSeniority, string> = {
  junior: 'Junior',
  mid: 'Mid-level',
  senior: 'Senior',
  lead: 'Lead',
};

export const SENIORITY_COLORS: Record<ExpertSeniority, string> = {
  junior: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  mid: 'bg-[#F5F3FF] text-[#6D28D9] border-[#DDD6FE]',
  senior: 'bg-[#FFF1F6] text-[#A80D47] border-[#FBCFE0]',
  lead: 'bg-[#FEF3C7] text-[#92400E] border-[#FDE68A]',
};

export const EXPERT_TASK_PRESETS = [
  'Nail & Hair Cut',
  'Hair Wash',
  'Pedicure',
  'Manicure',
  'Blowout & Styling',
  'Facial & Glow Prep',
  'Lash & Brow',
  'Bridal Glam',
  'Shampoo & Conditioning',
  'Nail Art & Gel',
];

export const SPLIT_BAR_COLORS = [
  '#A80D47', // Primary berry
  '#2563EB', // Cobalt blue
  '#059669', // Emerald
  '#D97706', // Amber
  '#7C3AED', // Violet
];

export const DEFAULT_STUDIO_SPLIT_RULES: StudioSplitRule[] = [
  {
    id: 'rule-equal',
    name: 'Equal Split',
    description: '1/2 each, 1/3 each, or 1/4 each — ideal for juniors or equal-tier peers.',
    presetId: 'equal',
    weights: [1, 1],
    juniorOnlyEqual: true,
    isDefault: false,
  },
  {
    id: 'rule-2-1',
    name: '2/3 & 1/3 Lead-Assist',
    description: 'Lead expert takes 2/3 (66.7%), assisting expert takes 1/3 (33.3%).',
    presetId: 'two_thirds_one_third',
    weights: [2, 1],
    expertCountHint: 2,
    isDefault: true,
  },
  {
    id: 'rule-2-4-trio',
    name: '2/4 · 1/4 · 1/4 Trio',
    description: 'Lead takes 2/4 (50%), two supporting experts take 1/4 (25%) each.',
    presetId: 'two_four_split',
    weights: [2, 1, 1],
    expertCountHint: 3,
  },
  {
    id: 'rule-3-1',
    name: '3/4 & 1/4 Senior + Prep',
    description: 'Senior specialist takes 3/4 (75%), wash/prep assistant takes 1/4 (25%).',
    presetId: 'three_one',
    weights: [3, 1],
    expertCountHint: 2,
  },
  {
    id: 'rule-4-team',
    name: '2/5 · 1/5 · 1/5 · 1/5 Team',
    description: '4-expert visit: lead takes 2 parts (40%), 3 specialists take 1 part (20%) each.',
    presetId: 'custom',
    weights: [2, 1, 1, 1],
    expertCountHint: 4,
  },
];

function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const t = y;
    y = x % y;
    x = t;
  }
  return x || 1;
}

/**
 * Formats a weight over totalWeight as a clean studio fraction label.
 * Keeps beauty studio shorthand like 2/4 when explicitly using a 4-part rule.
 */
export function formatFractionLabel(
  weight: number,
  totalWeight: number,
  preserveDenominator?: number
): string {
  if (totalWeight <= 0 || weight <= 0) return '0%';
  if (preserveDenominator && totalWeight === preserveDenominator) {
    return `${weight}/${totalWeight}`;
  }
  if (Number.isInteger(weight) && Number.isInteger(totalWeight)) {
    const divisor = gcd(weight, totalWeight);
    const n = weight / divisor;
    const d = totalWeight / divisor;
    if (d <= 12) return `${n}/${d}`;
  }
  return `${Math.round((weight / totalWeight) * 100)}%`;
}

/**
 * Checks whether all assigned experts are juniors (triggers studio equal-split policy when enabled).
 */
export function areAllExpertsJunior(
  experts: Pick<ExpertAssignment, 'seniority'>[]
): boolean {
  if (experts.length <= 1) return false;
  return experts.every((e) => e.seniority === 'junior');
}

/**
 * Computes exact percentages and reconciled NPR amounts across assigned experts
 * using largest-remainder rounding so sum(shareAmountNpr) === Math.round(totalNpr) with zero drift.
 */
export function computeExpertShares(
  experts: Omit<ExpertAssignment, 'fractionLabel' | 'sharePercent' | 'shareAmountNpr'>[] | ExpertAssignment[],
  totalAmountNpr: number,
  options?: {preserveDenominator?: number}
): ExpertAssignment[] {
  if (experts.length === 0) return [];
  const safeTotal = Math.max(0, Math.round(totalAmountNpr));

  const normalizedWeights = experts.map((e) => Math.max(0.01, Number(e.weight) || 1));
  const totalWeight = normalizedWeights.reduce((sum, w) => sum + w, 0);

  // Exact percentage (1 decimal precision) reconciled to 100.0
  const rawPcts = normalizedWeights.map((w) => (w / totalWeight) * 100);
  const floorPctsTenths = rawPcts.map((p) => Math.floor(p * 10));
  const remTenths = 1000 - floorPctsTenths.reduce((s, v) => s + v, 0);
  const pctOrder = rawPcts
    .map((p, idx) => ({idx, frac: p * 10 - Math.floor(p * 10)}))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remTenths; i++) {
    floorPctsTenths[pctOrder[i % pctOrder.length].idx] += 1;
  }

  // Exact NPR (integer rupees) reconciled to safeTotal
  const rawAmts = normalizedWeights.map((w) => (w / totalWeight) * safeTotal);
  const floorAmts = rawAmts.map((a) => Math.floor(a));
  const remNpr = safeTotal - floorAmts.reduce((s, v) => s + v, 0);
  const amtOrder = rawAmts
    .map((a, idx) => ({idx, frac: a - Math.floor(a)}))
    .sort((a, b) => b.frac - a.frac);
  for (let i = 0; i < remNpr; i++) {
    floorAmts[amtOrder[i % amtOrder.length].idx] += 1;
  }

  const preserveDenom =
    options?.preserveDenominator ??
    (totalWeight === 4 && experts.length === 3 ? 4 : undefined);

  return experts.map((exp, idx) => ({
    ...exp,
    weight: normalizedWeights[idx],
    fractionLabel:
      experts.length === 1
        ? '1/1'
        : formatFractionLabel(normalizedWeights[idx], totalWeight, preserveDenom),
    sharePercent: floorPctsTenths[idx] / 10,
    shareAmountNpr: floorAmts[idx],
    isPrimary: experts.length === 1 ? true : Boolean(exp.isPrimary ?? idx === 0),
  }));
}

/**
 * Generates weight array for N experts given a StudioSplitRule.
 */
export function resolveRuleWeights(rule: StudioSplitRule, expertCount: number): number[] {
  if (expertCount <= 1) return [1];
  if (rule.presetId === 'equal') {
    return Array.from({length: expertCount}, () => 1);
  }
  const base = rule.weights.length > 0 ? rule.weights : [1];
  if (base.length === expertCount) return [...base];
  if (expertCount < base.length) {
    return base.slice(0, expertCount);
  }
  // More experts than rule template: lead keeps base[0], remaining share 1 part each (or last weight)
  const lead = base[0];
  const restWeight = base[base.length - 1] || 1;
  return [lead, ...Array.from({length: expertCount - 1}, () => restWeight)];
}

/**
 * Applies a selected split rule (or junior auto-equal override) to a list of experts and computes NPR shares.
 */
export function applySplitRule(
  experts: ExpertAssignment[],
  totalAmountNpr: number,
  ruleId: string,
  rules: StudioSplitRule[] = DEFAULT_STUDIO_SPLIT_RULES,
  autoEqualForJuniors = true
): {
  experts: ExpertAssignment[];
  appliedRuleId: string;
  appliedRuleLabel: string;
  autoJuniorApplied: boolean;
} {
  if (experts.length <= 1) {
    return {
      experts: computeExpertShares(
        experts.map((e, i) => ({...e, weight: 1, isPrimary: i === 0})),
        totalAmountNpr
      ),
      appliedRuleId: 'solo',
      appliedRuleLabel: 'Solo (100%)',
      autoJuniorApplied: false,
    };
  }

  // Order primary expert first when assigning weighted rules
  const ordered = [...experts].sort((a, b) => Number(Boolean(b.isPrimary)) - Number(Boolean(a.isPrimary)));

  // Automatic equal-split policy when every assigned expert is a Junior
  if (autoEqualForJuniors && areAllExpertsJunior(ordered)) {
    const equalShares = computeExpertShares(
      ordered.map((e, idx) => ({...e, weight: 1, isPrimary: idx === 0})),
      totalAmountNpr
    );
    return {
      experts: equalShares,
      appliedRuleId: 'rule-equal',
      appliedRuleLabel: `Equal Split · Juniors (1/${ordered.length} each)`,
      autoJuniorApplied: true,
    };
  }

  if (ruleId === 'custom') {
    const totalW = ordered.reduce((s, e) => s + Math.max(0.01, e.weight || 1), 0);
    const customLabel = `Custom (${ordered.map((e) => e.weight).join(':')})`;
    return {
      experts: computeExpertShares(ordered, totalAmountNpr, {
        preserveDenominator: totalW === 4 ? 4 : undefined,
      }),
      appliedRuleId: 'custom',
      appliedRuleLabel: customLabel,
      autoJuniorApplied: false,
    };
  }

  const rule =
    rules.find((r) => r.id === ruleId) ||
    rules.find((r) => r.isDefault) ||
    DEFAULT_STUDIO_SPLIT_RULES[0];

  const weights = resolveRuleWeights(rule, ordered.length);
  const preserveDenom =
    rule.presetId === 'two_four_split' && weights.reduce((a, b) => a + b, 0) === 4
      ? 4
      : undefined;

  const computed = computeExpertShares(
    ordered.map((e, idx) => ({
      ...e,
      weight: weights[idx],
      isPrimary: idx === 0,
    })),
    totalAmountNpr,
    {preserveDenominator: preserveDenom}
  );

  return {
    experts: computed,
    appliedRuleId: rule.id,
    appliedRuleLabel: rule.name,
    autoJuniorApplied: false,
  };
}

export function getEffectiveExpertsForAppointment(
  apt: Appointment,
  staffList: StaffMember[]
): ExpertAssignment[] {
  if (apt.assignedExperts && apt.assignedExperts.length > 0) {
    return computeExpertShares(apt.assignedExperts, apt.totalNpr);
  }
  const st = staffList.find((s) => s.id === apt.assignedStaffId);
  return computeExpertShares(
    [
      {
        staffId: apt.assignedStaffId,
        staffName: apt.assignedStaffName,
        initials: st?.initials,
        seniority: st?.seniority ?? 'mid',
        roleLabel: apt.serviceName,
        serviceId: apt.serviceId,
        weight: 1,
        isPrimary: true,
      },
    ],
    apt.totalNpr
  );
}

/**
 * Returns the billable revenue pool split across experts for an invoice.
 * By default splits service line revenue; if includeRetail is true or invoice has no service lines, uses taxable amount.
 */
export function getInvoiceSplitBaseNpr(
  invoice: IRDInvoice,
  includeRetail = false
): number {
  const serviceSum = invoice.lines
    .filter((l) => l.type === 'service')
    .reduce((s, l) => s + l.lineTotalNpr, 0);
  if (includeRetail || serviceSum === 0) {
    return invoice.taxableAmountNpr;
  }
  // Proportionally apply any invoice-level discount to the service base
  if (invoice.grossSubtotalNpr > 0 && invoice.discountNpr > 0) {
    const ratio = serviceSum / invoice.grossSubtotalNpr;
    return Math.max(0, Math.round(serviceSum - invoice.discountNpr * ratio));
  }
  return serviceSum;
}

export function getEffectiveExpertsForInvoice(
  invoice: IRDInvoice,
  staffList: StaffMember[],
  includeRetail = false
): ExpertAssignment[] {
  const base = getInvoiceSplitBaseNpr(invoice, includeRetail);
  if (invoice.assignedExperts && invoice.assignedExperts.length > 0) {
    return computeExpertShares(invoice.assignedExperts, base);
  }
  const staffId = invoice.staffId || staffList[0]?.id || 'st-unknown';
  const st = staffList.find((s) => s.id === staffId);
  const serviceNames = invoice.lines
    .filter((l) => l.type === 'service')
    .map((l) => l.name)
    .join(' + ');
  return computeExpertShares(
    [
      {
        staffId,
        staffName: invoice.staffName || st?.name || 'Studio Expert',
        initials: st?.initials,
        seniority: st?.seniority ?? 'mid',
        roleLabel: serviceNames || 'Retail Checkout',
        weight: 1,
        isPrimary: true,
      },
    ],
    base
  );
}

export function formatSplitCompact(experts: ExpertAssignment[]): string {
  if (experts.length === 0) return 'Unassigned';
  if (experts.length === 1) return experts[0].staffName;
  return experts
    .map((e) => {
      const first = e.staffName.split(' ')[0];
      return e.fractionLabel ? `${first} (${e.fractionLabel})` : first;
    })
    .join(' · ');
}

export function formatRuleRatioLabel(weights: number[]): string {
  const total = weights.reduce((s, w) => s + w, 0);
  if (total <= 0) return 'Equal';
  const allEqual = weights.every((w) => w === weights[0]);
  if (allEqual) return `Equal (1/${weights.length} each)`;
  return weights.map((w) => `${w}/${total}`).join(' · ');
}

export function isStaffOnAppointment(apt: Appointment, staffId: string): boolean {
  if (apt.assignedStaffId === staffId) return true;
  if (apt.assignedExperts && apt.assignedExperts.some((e) => e.staffId === staffId)) {
    return true;
  }
  return false;
}

export function makeDefaultExpertAssignment(
  staff: StaffMember,
  roleLabel: string,
  isPrimary = false,
  weight = 1
): ExpertAssignment {
  return {
    staffId: staff.id,
    staffName: staff.name,
    initials: staff.initials,
    seniority: staff.seniority ?? 'mid',
    roleLabel,
    weight,
    sharePercent: 100,
    isPrimary,
  };
}
