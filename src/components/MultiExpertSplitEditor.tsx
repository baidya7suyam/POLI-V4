import React from 'react';
import {Crown, Minus, Plus, Sparkles, Users, X} from 'lucide-react';
import {
  ExpertAssignment,
  StaffMember,
  StudioSplitRule,
} from '../types';
import {formatNpr} from '../data/studioData';
import {
  DEFAULT_STUDIO_SPLIT_RULES,
  EXPERT_TASK_PRESETS,
  SENIORITY_COLORS,
  SENIORITY_LABELS,
  SPLIT_BAR_COLORS,
  applySplitRule,
  areAllExpertsJunior,
  computeExpertShares,
  formatRuleRatioLabel,
} from '../utils/revenueSplit';

interface MultiExpertSplitEditorProps {
  staff: StaffMember[];
  totalAmountNpr: number;
  assignedExperts: ExpertAssignment[];
  splitRuleId: string;
  splitRules?: StudioSplitRule[];
  autoEqualForJuniors?: boolean;
  compact?: boolean;
  onChange: (next: {
    experts: ExpertAssignment[];
    splitRuleId: string;
    splitRuleLabel: string;
  }) => void;
}

export const MultiExpertSplitEditor: React.FC<MultiExpertSplitEditorProps> = ({
  staff,
  totalAmountNpr,
  assignedExperts,
  splitRuleId,
  splitRules = DEFAULT_STUDIO_SPLIT_RULES,
  autoEqualForJuniors = true,
  compact = false,
  onChange,
}) => {
  const safeRules = splitRules.length > 0 ? splitRules : DEFAULT_STUDIO_SPLIT_RULES;
  const activeRuleId = splitRuleId || safeRules.find((r) => r.isDefault)?.id || safeRules[0].id;
  const allJuniors = areAllExpertsJunior(assignedExperts);

  const commit = (nextExperts: ExpertAssignment[], nextRuleId: string) => {
    const res = applySplitRule(
      nextExperts,
      totalAmountNpr,
      nextRuleId,
      safeRules,
      autoEqualForJuniors
    );
    onChange({
      experts: res.experts,
      splitRuleId: res.appliedRuleId,
      splitRuleLabel: res.appliedRuleLabel,
    });
  };

  const handleAddExpert = (member: StaffMember) => {
    if (assignedExperts.some((e) => e.staffId === member.id)) return;
    const defaultRole =
      assignedExperts.length === 1
        ? 'Hair Wash'
        : assignedExperts.length === 2
          ? 'Pedicure'
          : assignedExperts.length === 3
            ? 'Facial & Glow Prep'
            : 'Service Support';
    const nextList: ExpertAssignment[] = [
      ...assignedExperts,
      {
        staffId: member.id,
        staffName: member.name,
        initials: member.initials,
        seniority: member.seniority ?? 'mid',
        roleLabel: defaultRole,
        weight: 1,
        sharePercent: 0,
        isPrimary: assignedExperts.length === 0,
      },
    ];
    // Suggest matching studio rule when jumping to 2, 3, or 4 experts
    let suggestedRule = activeRuleId;
    if (nextList.length === 2 && (activeRuleId === 'solo' || activeRuleId === 'rule-2-4-trio')) {
      suggestedRule =
        autoEqualForJuniors && areAllExpertsJunior(nextList)
          ? 'rule-equal'
          : safeRules.find((r) => r.id === 'rule-2-1')?.id || safeRules[0].id;
    } else if (nextList.length === 3 && activeRuleId !== 'custom') {
      suggestedRule =
        autoEqualForJuniors && areAllExpertsJunior(nextList)
          ? 'rule-equal'
          : safeRules.find((r) => r.id === 'rule-2-4-trio')?.id || 'rule-equal';
    } else if (nextList.length === 4 && activeRuleId !== 'custom') {
      suggestedRule =
        autoEqualForJuniors && areAllExpertsJunior(nextList)
          ? 'rule-equal'
          : safeRules.find((r) => r.id === 'rule-4-team')?.id || 'rule-equal';
    }
    commit(nextList, suggestedRule);
  };

  const handleRemoveExpert = (staffId: string) => {
    if (assignedExperts.length <= 1) return;
    const remaining = assignedExperts.filter((e) => e.staffId !== staffId);
    if (!remaining.some((e) => e.isPrimary)) {
      remaining[0] = {...remaining[0], isPrimary: true};
    }
    commit(remaining, remaining.length === 1 ? 'solo' : activeRuleId);
  };

  const handleSetPrimary = (staffId: string) => {
    const updated = assignedExperts.map((e) => ({
      ...e,
      isPrimary: e.staffId === staffId,
    }));
    commit(updated, activeRuleId);
  };

  const handleRoleChange = (staffId: string, roleLabel: string) => {
    const updated = assignedExperts.map((e) =>
      e.staffId === staffId ? {...e, roleLabel} : e
    );
    const reconciled = computeExpertShares(updated, totalAmountNpr);
    onChange({
      experts: reconciled,
      splitRuleId: activeRuleId,
      splitRuleLabel:
        assignedExperts.length <= 1
          ? 'Solo (100%)'
          : safeRules.find((r) => r.id === activeRuleId)?.name ||
            (allJuniors && autoEqualForJuniors
              ? `Equal Split · Juniors (1/${assignedExperts.length} each)`
              : `Custom (${reconciled.map((e) => e.weight).join(':')})`),
    });
  };

  const handleCustomWeightDelta = (staffId: string, delta: number) => {
    const updated = assignedExperts.map((e) =>
      e.staffId === staffId
        ? {...e, weight: Math.max(0.5, Math.min(10, Number((e.weight + delta).toFixed(1))))}
        : e
    );
    const res = computeExpertShares(updated, totalAmountNpr);
    onChange({
      experts: res,
      splitRuleId: 'custom',
      splitRuleLabel: `Custom (${res.map((e) => e.weight).join(':')})`,
    });
  };

  const computed = computeExpertShares(assignedExperts, totalAmountNpr);
  const unassignedStaff = staff.filter(
    (s) => !assignedExperts.some((e) => e.staffId === s.id)
  );
  const allocatedSum = computed.reduce((s, e) => s + (e.shareAmountNpr || 0), 0);

  return (
    <div className="space-y-3 rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-3.5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[#FFF0F6] text-[#A80D47]">
            <Users className="h-3.5 w-3.5" />
          </span>
          <div>
            <p className="text-xs font-bold text-[#1E0815]">
              Service Team ({computed.length} expert{computed.length === 1 ? '' : 's'})
            </p>
            <p className="text-[10px] text-[#7A5C6E]">
              Assign 2–4 experts on one customer &amp; split revenue
            </p>
          </div>
        </div>
        {totalAmountNpr > 0 && (
          <span className="font-mono text-[11px] font-bold text-[#1E0815] tabular-nums">
            Pool: {formatNpr(totalAmountNpr)}
          </span>
        )}
      </div>

      {/* Add another expert chips */}
      {unassignedStaff.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-[10px] font-semibold text-[#7A5C6E]">Add expert:</span>
          {unassignedStaff.map((member) => {
            const tier = member.seniority ?? 'mid';
            return (
              <button
                key={member.id}
                type="button"
                onClick={() => handleAddExpert(member)}
                className="inline-flex min-h-[28px] items-center gap-1.5 rounded-full border border-[#E5D5DF] bg-white px-2.5 py-0.5 text-[11px] font-semibold text-[#2F1624] transition-colors hover:border-[#A80D47] hover:bg-[#FFF4F8] hover:text-[#A80D47] cursor-pointer"
              >
                <Plus className="h-3 w-3 text-[#A80D47]" />
                <span>{member.name.split(' ')[0]}</span>
                <span className="text-[9px] font-medium text-[#7A5C6E]">
                  {SENIORITY_LABELS[tier]}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Split Rule Selector (shown when 2+ experts assigned) */}
      {computed.length >= 2 && (
        <div className="space-y-2 border-t border-[#EFE2EA] pt-2.5">
          <div className="flex flex-wrap items-center justify-between gap-1">
            <span className="text-[10px] font-bold uppercase tracking-wider text-[#7A5C6E]">
              Studio Split Rule
            </span>
            {allJuniors && autoEqualForJuniors && (
              <span className="inline-flex items-center gap-1 rounded-full bg-[#EFF6FF] px-2 py-0.5 text-[10px] font-bold text-[#1D4ED8]">
                <Sparkles className="h-2.5 w-2.5" />
                Auto Equal (All Juniors)
              </span>
            )}
          </div>

          <div className="flex flex-wrap gap-1.5">
            {safeRules.map((rule) => {
              const selected = activeRuleId === rule.id;
              return (
                <button
                  key={rule.id}
                  type="button"
                  title={rule.description}
                  onClick={() => commit(assignedExperts, rule.id)}
                  className={`min-h-[30px] rounded-xl border px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                    selected
                      ? 'border-[#A80D47] bg-[#A80D47] text-white shadow-sm'
                      : 'border-[#E6D6E0] bg-white text-[#4E3142] hover:border-[#A80D47]/50 hover:bg-[#FFF5F9]'
                  }`}
                >
                  {rule.name}
                  <span
                    className={`ml-1 font-mono text-[9px] font-medium ${
                      selected ? 'text-white/80' : 'text-[#8C6D80]'
                    }`}
                  >
                    {formatRuleRatioLabel(rule.weights)
                      .replace('Equal (1/2 each)', '1/N')
                      .replace(' each', '')}
                  </span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => commit(assignedExperts, 'custom')}
              className={`min-h-[30px] rounded-xl border px-2.5 text-[11px] font-bold transition-colors cursor-pointer ${
                activeRuleId === 'custom'
                  ? 'border-[#1E0815] bg-[#1E0815] text-white'
                  : 'border-dashed border-[#D8C5D0] bg-white text-[#5E3A50] hover:border-[#1E0815]'
              }`}
            >
              Custom Ratio
            </button>
          </div>
        </div>
      )}

      {/* Assigned Experts List */}
      <div className="space-y-2">
        {computed.map((exp, idx) => {
          const staffObj = staff.find((s) => s.id === exp.staffId);
          const color = SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length];
          const tier = exp.seniority ?? staffObj?.seniority ?? 'mid';
          return (
            <div
              key={exp.staffId}
              className="rounded-xl border border-[#EDE0E8] bg-white p-2.5 space-y-2"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[10px] font-extrabold text-white"
                    style={{backgroundColor: color}}
                  >
                    {exp.initials || exp.staffName.slice(0, 2).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="truncate text-xs font-bold text-[#1E0815]">
                        {exp.staffName}
                      </span>
                      <span
                        className={`rounded-md border px-1.5 py-0.2 text-[9px] font-bold ${SENIORITY_COLORS[tier]}`}
                      >
                        {SENIORITY_LABELS[tier]}
                      </span>
                      {computed.length > 1 && exp.isPrimary && (
                        <span className="inline-flex items-center gap-0.5 rounded-md bg-[#FFF0F6] px-1.5 py-0.2 text-[9px] font-bold text-[#A80D47]">
                          <Crown className="h-2.5 w-2.5" />
                          Lead
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1.5">
                  <div className="text-right font-mono tabular-nums leading-tight">
                    <p className="text-[11px] font-extrabold text-[#1E0815]">
                      {formatNpr(exp.shareAmountNpr || 0)}
                    </p>
                    <p className="text-[9px] font-bold" style={{color}}>
                      {exp.fractionLabel} · {exp.sharePercent}%
                    </p>
                  </div>

                  {computed.length > 1 && (
                    <button
                      type="button"
                      onClick={() => handleRemoveExpert(exp.staffId)}
                      aria-label={`Remove ${exp.staffName}`}
                      className="flex h-6 w-6 items-center justify-center rounded-full text-[#9C7F90] hover:bg-[#FFF0F6] hover:text-[#A80D47] cursor-pointer"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* Task performed + Primary + Custom weight stepper */}
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="text"
                  value={exp.roleLabel}
                  onChange={(e) => handleRoleChange(exp.staffId, e.target.value)}
                  placeholder="Task (e.g. Hair Wash, Pedicure)"
                  className="min-h-[30px] min-w-[130px] flex-1 rounded-lg border border-[#E5D8E0] bg-[#FCF9FB] px-2.5 text-[11px] font-medium text-[#1E0815] focus:border-[#A80D47] focus:bg-white focus:outline-none"
                />

                {computed.length > 1 && !exp.isPrimary && (
                  <button
                    type="button"
                    onClick={() => handleSetPrimary(exp.staffId)}
                    className="rounded-lg border border-[#E5D8E0] px-2 py-1 text-[10px] font-semibold text-[#6A4A5E] hover:border-[#A80D47] hover:text-[#A80D47] cursor-pointer"
                  >
                    Make Lead
                  </button>
                )}

                {computed.length > 1 && activeRuleId === 'custom' && (
                  <div className="inline-flex items-center gap-1 rounded-lg border border-[#E5D8E0] bg-[#FCF9FB] px-1 py-0.5">
                    <button
                      type="button"
                      onClick={() => handleCustomWeightDelta(exp.staffId, -1)}
                      className="flex h-5 w-5 items-center justify-center rounded bg-white text-[#360725] shadow-xs cursor-pointer"
                      aria-label="Decrease share weight"
                    >
                      <Minus className="h-3 w-3" />
                    </button>
                    <span className="min-w-[20px] text-center font-mono text-[11px] font-extrabold text-[#1E0815] tabular-nums">
                      {exp.weight}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCustomWeightDelta(exp.staffId, 1)}
                      className="flex h-5 w-5 items-center justify-center rounded bg-white text-[#360725] shadow-xs cursor-pointer"
                      aria-label="Increase share weight"
                    >
                      <Plus className="h-3 w-3" />
                    </button>
                  </div>
                )}
              </div>

              {!compact && (
                <div className="flex flex-wrap gap-1">
                  {EXPERT_TASK_PRESETS.slice(0, 6).map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => handleRoleChange(exp.staffId, preset)}
                      className={`rounded-md px-1.5 py-0.5 text-[9px] font-semibold transition-colors cursor-pointer ${
                        exp.roleLabel === preset
                          ? 'bg-[#A80D47] text-white'
                          : 'bg-[#F6EEF2] text-[#6E5263] hover:bg-[#FFE9F2] hover:text-[#A80D47]'
                      }`}
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Stacked Visual Split Bar */}
      {computed.length >= 2 && (
        <div className="space-y-1.5 pt-1">
          <div className="flex h-2.5 w-full overflow-hidden rounded-full bg-[#EFE2EA]">
            {computed.map((exp, idx) => (
              <div
                key={exp.staffId}
                title={`${exp.staffName}: ${exp.fractionLabel} (${exp.sharePercent}%)`}
                style={{
                  width: `${Math.max(2, exp.sharePercent)}%`,
                  backgroundColor: SPLIT_BAR_COLORS[idx % SPLIT_BAR_COLORS.length],
                }}
                className="h-full transition-all duration-200 first:rounded-l-full last:rounded-r-full"
              />
            ))}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-semibold text-[#6A4A5E] tabular-nums">
            <span>
              {computed
                .map((e) => `${e.staffName.split(' ')[0]} ${e.fractionLabel}`)
                .join(' · ')}
            </span>
            <span className="text-[#059669]">
              Reconciled: {formatNpr(allocatedSum)} (100%)
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
