import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  ArrowRight,
  Award,
  Check,
  Copy,
  Gift,
  GraduationCap,
  Handshake,
  MessageCircle,
  Plus,
  Printer,
  Search,
  Share2,
  TrendingUp,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  AcademyStudent,
  GoodiesStatus,
  PaymentMethod,
} from '../types';
import {DEFAULT_GOODIES_KIT, formatNpr} from '../data/studioData';

interface AcademyViewProps {
  studioName: string;
  studioSlug?: string;
  students: AcademyStudent[];
  onEnrollStudent: (payload: {
    name: string;
    phone: string;
    courseName: string;
    batchLabel: string;
    tuitionTotalNpr: number;
    initialPaidNpr: number;
    paymentMethod: PaymentMethod;
    membershipWithGoodies: boolean;
  }) => void;
  onRecordPayment: (studentId: string, amountNpr: number, method: PaymentMethod) => void;
  onAdvanceGoodies: (studentId: string) => void;
  onIssueCertificate: (studentId: string) => void;
  onShareHostReferral?: () => void;
  onNotify?: (msg: string) => void;
}

type AcademySectionTab = 'students' | 'partners' | 'referrals';
type CurrencyKey = 'USD' | 'NPR';
type PartnerPlanKey = 'starter' | 'growth' | 'multibranch';
type PartnerReferralStatus = 'invited' | 'trialing' | 'active';
type StudioReferralStatus = 'invited' | 'trialing' | 'rewarded';

interface AcademyPartnerLead {
  id: string;
  studentName: string;
  studioBrand: string;
  city: string;
  planId: PartnerPlanKey;
  status: PartnerReferralStatus;
  joinedDate: string;
}

interface StudioReferralRecord {
  id: string;
  studioName: string;
  ownerName: string;
  city: string;
  billingCycle: 'monthly' | 'annual';
  rewardMonths: 2 | 3;
  status: StudioReferralStatus;
  invitedDate: string;
}

const PARTNER_STORAGE_KEY = 'poli_academy_partners_v1';
const REFERRAL_STORAGE_KEY = 'poli_studio_referrals_v1';

const PLAN_PRICING: Record<
  PartnerPlanKey,
  {label: string; audience: string; usd: number; npr: number}
> = {
  starter: {label: 'Starter', audience: 'Solo artists & small bars', usd: 29, npr: 1999},
  growth: {label: 'Growth', audience: 'Flagship multi-chair studios', usd: 49, npr: 3499},
  multibranch: {label: 'Multi-Branch', audience: 'Academy & salon groups', usd: 99, npr: 6999},
};

const INITIAL_PARTNER_LEADS: AcademyPartnerLead[] = [
  {
    id: 'ptr-1',
    studentName: 'Maya Lin',
    studioBrand: 'Velvet Coat Studio',
    city: 'Singapore',
    planId: 'growth',
    status: 'active',
    joinedDate: 'Nov 2026',
  },
  {
    id: 'ptr-2',
    studentName: 'Aarohi Sharma',
    studioBrand: 'Petal & Gloss',
    city: 'London',
    planId: 'growth',
    status: 'active',
    joinedDate: 'Oct 2026',
  },
  {
    id: 'ptr-3',
    studentName: 'Elena Costa',
    studioBrand: 'Atelier 14 Nails',
    city: 'Lisbon',
    planId: 'starter',
    status: 'active',
    joinedDate: 'Dec 2026',
  },
  {
    id: 'ptr-4',
    studentName: 'Pratiksha Adhikari',
    studioBrand: 'Kora Beauty Bar',
    city: 'Kathmandu',
    planId: 'growth',
    status: 'trialing',
    joinedDate: 'Dec 2026',
  },
  {
    id: 'ptr-5',
    studentName: 'Hana Sato',
    studioBrand: 'Kinu Lash Lounge',
    city: 'Tokyo',
    planId: 'multibranch',
    status: 'invited',
    joinedDate: 'Dec 2026',
  },
];

const INITIAL_STUDIO_REFERRALS: StudioReferralRecord[] = [
  {
    id: 'ref-1',
    studioName: 'Maison Blush',
    ownerName: 'Claire Moreau',
    city: 'Paris',
    billingCycle: 'annual',
    rewardMonths: 3,
    status: 'rewarded',
    invitedDate: 'Nov 2026',
  },
  {
    id: 'ref-2',
    studioName: 'Sora Nail Sanctuary',
    ownerName: 'Mina Park',
    city: 'Seoul',
    billingCycle: 'monthly',
    rewardMonths: 2,
    status: 'rewarded',
    invitedDate: 'Nov 2026',
  },
  {
    id: 'ref-3',
    studioName: 'Loom & Lacquer',
    ownerName: 'Priya Nair',
    city: 'Dubai',
    billingCycle: 'annual',
    rewardMonths: 3,
    status: 'trialing',
    invitedDate: 'Dec 2026',
  },
  {
    id: 'ref-4',
    studioName: 'Harbor Glow Bar',
    ownerName: 'Chloe Bennett',
    city: 'Sydney',
    billingCycle: 'monthly',
    rewardMonths: 2,
    status: 'invited',
    invitedDate: 'Dec 2026',
  },
];

const GOODIES_META: Record<GoodiesStatus, {text: string; color: string; step: number}> = {
  not_opted: {text: 'No kit opted', color: 'text-[#7B6472]', step: 0},
  pending: {text: 'Kit pending', color: 'text-[#B45309]', step: 1},
  packed: {text: 'Kit packed', color: 'text-[#1D4ED8]', step: 2},
  delivered: {text: 'Kit delivered', color: 'text-[#15803D]', step: 3},
};

const TUITION_META = {
  paid: {text: 'Paid in full', color: 'text-[#15803D]', bar: '#16A34A'},
  partial: {text: 'Partially paid', color: 'text-[#B45309]', bar: '#D97706'},
  pending: {text: 'Pending', color: 'text-[#B5134D]', bar: '#C81858'},
};

const PARTNER_STATUS_META: Record<
  PartnerReferralStatus,
  {label: string; color: string; nextAction?: string}
> = {
  invited: {label: 'Invited', color: 'text-[#6E5563]', nextAction: 'Move to trial'},
  trialing: {label: 'In free trial', color: 'text-[#B45309]', nextAction: 'Activate 50% MRR'},
  active: {label: 'Active · 50% earning', color: 'text-[#15803D]'},
};

const REFERRAL_STATUS_META: Record<
  StudioReferralStatus,
  {label: string; color: string; nextAction?: string}
> = {
  invited: {label: 'Invite sent', color: 'text-[#6E5563]', nextAction: 'Start trial'},
  trialing: {label: 'In trial', color: 'text-[#B45309]', nextAction: 'Unlock reward'},
  rewarded: {label: 'Reward credited', color: 'text-[#15803D]'},
};

function readLocal<T>(key: string, fallback: T): T {
  if (typeof window === 'undefined') return fallback;
  try {
    const raw = window.localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function getInitials(name: string) {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() || '')
    .join('');
}

function formatMoney(amount: number, currency: CurrencyKey) {
  if (currency === 'USD') {
    return `$${Math.round(amount).toLocaleString('en-US')}`;
  }
  return formatNpr(Math.round(amount));
}

const AVATAR_TONES = [
  'bg-[#3A0C22] text-[#FFE2EE]',
  'bg-[#5B1133] text-[#FFF1F6]',
  'bg-[#2C1829] text-[#F5D8EA]',
  'bg-[#6D1D3B] text-[#FFEBF3]',
  'bg-[#4A2511] text-[#FFEDD5]',
];

export const AcademyView: React.FC<AcademyViewProps> = ({
  studioName,
  studioSlug = 'poli-studio',
  students,
  onEnrollStudent,
  onRecordPayment,
  onAdvanceGoodies,
  onIssueCertificate,
  onShareHostReferral,
  onNotify,
}) => {
  const [sectionTab, setSectionTab] = useState<AcademySectionTab>('students');
  const [filter, setFilter] = useState<
    'all' | 'pending' | 'partial' | 'paid' | 'goodies' | 'certs'
  >('all');
  const [search, setSearch] = useState('');

  // Partner program state
  const [currency, setCurrency] = useState<CurrencyKey>('USD');
  const [calcPlan, setCalcPlan] = useState<PartnerPlanKey>('growth');
  const [calcGraduates, setCalcGraduates] = useState<number>(40);
  const [calcConversionPct, setCalcConversionPct] = useState<number>(35);
  const [partnerLeads, setPartnerLeads] = useState<AcademyPartnerLead[]>(() =>
    readLocal<AcademyPartnerLead[]>(PARTNER_STORAGE_KEY, INITIAL_PARTNER_LEADS)
  );
  const [addLeadOpen, setAddLeadOpen] = useState(false);
  const [leadStudentName, setLeadStudentName] = useState('');
  const [leadStudioBrand, setLeadStudioBrand] = useState('');
  const [leadCity, setLeadCity] = useState('');
  const [leadPlan, setLeadPlan] = useState<PartnerPlanKey>('growth');

  // Studio referral state
  const [rewardTier, setRewardTier] = useState<'annual' | 'monthly'>('annual');
  const [studioReferrals, setStudioReferrals] = useState<StudioReferralRecord[]>(() =>
    readLocal<StudioReferralRecord[]>(REFERRAL_STORAGE_KEY, INITIAL_STUDIO_REFERRALS)
  );
  const [addReferralOpen, setAddReferralOpen] = useState(false);
  const [refStudioName, setRefStudioName] = useState('');
  const [refOwnerName, setRefOwnerName] = useState('');
  const [refCity, setRefCity] = useState('');
  const [refCycle, setRefCycle] = useState<'monthly' | 'annual'>('annual');

  // Enroll modal
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [stuName, setStuName] = useState('');
  const [stuPhone, setStuPhone] = useState('');
  const [stuCourse, setStuCourse] = useState('Gel Nail Art Mastery');
  const [stuBatch, setStuBatch] = useState('Cohort 15 · Morning');
  const [stuTotal, setStuTotal] = useState('35000');
  const [stuInitialPaid, setStuInitialPaid] = useState('15000');
  const [stuMethod, setStuMethod] = useState<PaymentMethod>('Card');
  const [stuGoodies, setStuGoodies] = useState(true);
  const [stuPartnerInvite, setStuPartnerInvite] = useState(true);
  const [enrollErr, setEnrollErr] = useState('');

  // Record payment modal
  const [payStudentId, setPayStudentId] = useState<string | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('Card');

  // Certificate preview modal
  const [certStudentId, setCertStudentId] = useState<string | null>(null);
  const [certQrUrl, setCertQrUrl] = useState('');

  // Inline feedback banner
  const [inlineToast, setInlineToast] = useState('');

  const notify = (msg: string) => {
    if (onNotify) {
      onNotify(msg);
      return;
    }
    setInlineToast(msg);
    window.setTimeout(() => setInlineToast(''), 2800);
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(PARTNER_STORAGE_KEY, JSON.stringify(partnerLeads));
    } catch {
      // ignore storage errors
    }
  }, [partnerLeads]);

  useEffect(() => {
    try {
      window.localStorage.setItem(REFERRAL_STORAGE_KEY, JSON.stringify(studioReferrals));
    } catch {
      // ignore storage errors
    }
  }, [studioReferrals]);

  const payStudent = students.find((s) => s.id === payStudentId) || null;
  const certStudent = students.find((s) => s.id === certStudentId) || null;

  useEffect(() => {
    if (!certStudent) {
      setCertQrUrl('');
      return;
    }
    let alive = true;
    const code = certStudent.certificateCode || `POLI-CERT-${certStudent.id.toUpperCase()}`;
    QRCode.toDataURL(`https://poli.app/verify/${code}`, {width: 160, margin: 1})
      .then((url) => {
        if (alive) setCertQrUrl(url);
      })
      .catch(() => {
        if (alive) setCertQrUrl('');
      });
    return () => {
      alive = false;
    };
  }, [certStudent]);

  const stats = useMemo(() => {
    const totalCollected = students.reduce((s, st) => s + st.tuitionPaidNpr, 0);
    const totalPending = students.reduce(
      (s, st) => s + Math.max(0, st.tuitionTotalNpr - st.tuitionPaidNpr),
      0
    );
    const certReadyOrIssued = students.filter(
      (st) => st.certificateStatus === 'ready' || st.certificateStatus === 'issued'
    ).length;
    const goodiesDue = students.filter(
      (st) => st.membershipWithGoodies && st.goodiesStatus !== 'delivered'
    ).length;
    return {totalCollected, totalPending, certReadyOrIssued, goodiesDue};
  }, [students]);

  const partnerMetrics = useMemo(() => {
    const activeLeads = partnerLeads.filter((l) => l.status === 'active');
    const actualMonthlyCommission = activeLeads.reduce((sum, lead) => {
      const price =
        currency === 'USD' ? PLAN_PRICING[lead.planId].usd : PLAN_PRICING[lead.planId].npr;
      return sum + price * 0.5;
    }, 0);
    const planPrice =
      currency === 'USD' ? PLAN_PRICING[calcPlan].usd : PLAN_PRICING[calcPlan].npr;
    const perStudentShare = planPrice * 0.5;
    const convertedStudents = Math.max(1, Math.round((calcGraduates * calcConversionPct) / 100));
    const projectedMonthly = convertedStudents * perStudentShare;
    const projectedAnnual = projectedMonthly * 12;
    return {
      activeCount: activeLeads.length,
      trialCount: partnerLeads.filter((l) => l.status === 'trialing').length,
      actualMonthlyCommission,
      perStudentShare,
      convertedStudents,
      projectedMonthly,
      projectedAnnual,
      planPrice,
    };
  }, [partnerLeads, currency, calcPlan, calcGraduates, calcConversionPct]);

  const referralMetrics = useMemo(() => {
    const rewarded = studioReferrals.filter((r) => r.status === 'rewarded');
    const earnedMonths = rewarded.reduce((sum, r) => sum + r.rewardMonths, 0);
    const potentialMonths = studioReferrals
      .filter((r) => r.status !== 'rewarded')
      .reduce((sum, r) => sum + r.rewardMonths, 0);
    return {
      totalInvites: studioReferrals.length,
      rewardedCount: rewarded.length,
      earnedMonths,
      potentialMonths,
    };
  }, [studioReferrals]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return students.filter((st) => {
      if (filter === 'pending' && st.tuitionStatus !== 'pending') return false;
      if (filter === 'partial' && st.tuitionStatus !== 'partial') return false;
      if (filter === 'paid' && st.tuitionStatus !== 'paid') return false;
      if (filter === 'goodies' && (!st.membershipWithGoodies || st.goodiesStatus === 'delivered')) {
        return false;
      }
      if (
        filter === 'certs' &&
        st.certificateStatus !== 'ready' &&
        st.certificateStatus !== 'issued'
      ) {
        return false;
      }
      if (!q) return true;
      return (
        st.name.toLowerCase().includes(q) ||
        st.phone.includes(q) ||
        st.courseName.toLowerCase().includes(q) ||
        (st.certificateCode || '').toLowerCase().includes(q)
      );
    });
  }, [students, filter, search]);

  const partnerLink = `https://poli.app/academy/${studioSlug}`;
  const referralLink = `https://poli.app/r/${studioSlug}`;
  const partnerShareText = `Launch your beauty studio after graduating from ${studioName} Academy! Run bookings, multi-expert splits, POS, and WhatsApp reminders on Poli: ${partnerLink}`;
  const referralShareText = `I run ${studioName} on Poli — bookings, multi-expert revenue splits, POS, and WhatsApp reminders in one clean workspace. Join with my link and we both get ${rewardTier === 'annual' ? '3' : '2'} free months: ${referralLink}`;

  const copyText = (text: string, message: string) => {
    try {
      navigator.clipboard?.writeText(text);
    } catch {
      // ignore clipboard errors
    }
    notify(message);
  };

  const handleEnrollSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const total = Number(stuTotal) || 0;
    const paid = Math.min(total, Math.max(0, Number(stuInitialPaid) || 0));
    if (!stuName.trim() || stuPhone.trim().length < 7 || total <= 0) {
      setEnrollErr('Enter student name, valid phone number, and tuition fee.');
      return;
    }
    const cleanName = stuName.trim();
    onEnrollStudent({
      name: cleanName,
      phone: stuPhone.trim(),
      courseName: stuCourse.trim(),
      batchLabel: stuBatch.trim(),
      tuitionTotalNpr: total,
      initialPaidNpr: paid,
      paymentMethod: stuMethod,
      membershipWithGoodies: stuGoodies,
    });
    if (stuPartnerInvite) {
      setPartnerLeads((prev) => [
        {
          id: `ptr-${Date.now()}`,
          studentName: cleanName,
          studioBrand: `${cleanName.split(' ')[0]}'s Studio`,
          city: 'Global cohort',
          planId: 'growth',
          status: 'invited',
          joinedDate: 'Just now',
        },
        ...prev,
      ]);
    }
    setStuName('');
    setStuPhone('');
    setEnrollErr('');
    setEnrollOpen(false);
    notify(
      stuPartnerInvite
        ? `${cleanName} enrolled & added to your 50% partner pipeline.`
        : `${cleanName} enrolled in Academy.`
    );
  };

  const handlePaymentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!payStudent) return;
    const amt = Number(payAmount) || 0;
    if (amt <= 0) return;
    onRecordPayment(payStudent.id, amt, payMethod);
    setPayStudentId(null);
    setPayAmount('');
  };

  const handleAddPartnerLead = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leadStudentName.trim() || !leadStudioBrand.trim()) return;
    setPartnerLeads((prev) => [
      {
        id: `ptr-${Date.now()}`,
        studentName: leadStudentName.trim(),
        studioBrand: leadStudioBrand.trim(),
        city: leadCity.trim() || 'Global',
        planId: leadPlan,
        status: 'invited',
        joinedDate: 'Dec 2026',
      },
      ...prev,
    ]);
    setLeadStudentName('');
    setLeadStudioBrand('');
    setLeadCity('');
    setAddLeadOpen(false);
    notify('Graduate referral logged — you will earn 50% MRR once they subscribe.');
  };

  const handleAdvancePartnerLead = (id: string) => {
    setPartnerLeads((prev) =>
      prev.map((lead) => {
        if (lead.id !== id) return lead;
        const nextStatus: PartnerReferralStatus =
          lead.status === 'invited' ? 'trialing' : 'active';
        return {...lead, status: nextStatus};
      })
    );
    notify('Partner referral status updated.');
  };

  const handleAddStudioReferral = (e: React.FormEvent) => {
    e.preventDefault();
    if (!refStudioName.trim() || !refOwnerName.trim()) return;
    const rewardMonths: 2 | 3 = refCycle === 'annual' ? 3 : 2;
    setStudioReferrals((prev) => [
      {
        id: `ref-${Date.now()}`,
        studioName: refStudioName.trim(),
        ownerName: refOwnerName.trim(),
        city: refCity.trim() || 'Global',
        billingCycle: refCycle,
        rewardMonths,
        status: 'invited',
        invitedDate: 'Dec 2026',
      },
      ...prev,
    ]);
    onShareHostReferral?.();
    setRefStudioName('');
    setRefOwnerName('');
    setRefCity('');
    setAddReferralOpen(false);
    notify(`Referral logged — both studios unlock ${rewardMonths} free months on signup.`);
  };

  const handleAdvanceStudioReferral = (id: string) => {
    setStudioReferrals((prev) =>
      prev.map((ref) => {
        if (ref.id !== id) return ref;
        const nextStatus: StudioReferralStatus =
          ref.status === 'invited' ? 'trialing' : 'rewarded';
        return {...ref, status: nextStatus};
      })
    );
    notify('Referral milestone updated.');
  };

  return (
    <div className="space-y-8 pb-10">
      {inlineToast && (
        <div
          role="status"
          className="fixed bottom-6 right-6 z-[80] rounded-xl bg-[#1A0510] px-4 py-3 text-xs font-semibold text-white shadow-xl"
        >
          {inlineToast}
        </div>
      )}

      {/* Editorial Sanctuary Hero */}
      <section className="relative overflow-hidden rounded-[28px] bg-[#210614] text-white shadow-[0_24px_60px_-28px_rgba(33,6,20,0.65)]">
        <img
          src="/src/assets/images/poli_beauty_tech_studio_1798121220504.jpg"
          alt="Beauty academy studio training space"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 h-full w-full object-cover object-center opacity-35"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#1A0510] via-[#2B081B]/90 to-[#5E0A32]/65"
        />

        <div className="relative z-10 flex flex-col gap-8 p-6 sm:p-9 lg:p-11">
          <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-2xl">
              <p className="text-xs font-semibold tracking-wide text-[#FFB6D2]">
                {studioName} · Education &amp; Growth Hub
              </p>
              <h1 className="mt-2 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.035em] text-white [text-wrap:balance] sm:text-4xl lg:text-[2.65rem]">
                Train future artists. Earn recurring revenue together.
              </h1>
              <p className="mt-3 max-w-xl text-sm leading-relaxed text-white/80 sm:text-[15px]">
                Manage cohorts, starter kits, and QR-verified certificates in one place — and earn
                50% monthly recurring commission when partner academy graduates launch on Poli, or
                2–3 free months for every studio referral.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={() => setEnrollOpen(true)}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full bg-white px-6 text-xs font-bold text-[#210614] transition-colors hover:bg-[#FFE6F0] whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-4 w-4 text-[#A80D47]" />
                <span>Enroll student</span>
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('partners')}
                className="inline-flex min-h-[46px] items-center gap-2 rounded-full border border-white/25 bg-white/10 px-5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-white/20 whitespace-nowrap cursor-pointer"
              >
                <span>50% partner hub</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Grounded Metric Strip with Hairline Dividers */}
          <div className="grid grid-cols-2 gap-5 border-t border-white/15 pt-6 lg:grid-cols-4">
            <div>
              <p className="text-xs text-white/65">Tuition collected</p>
              <p className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-[1.75rem]">
                {formatNpr(stats.totalCollected)}
              </p>
              <p className="mt-0.5 text-xs text-[#9CE8B8] tabular-nums">
                {students.length} enrolled · {formatNpr(stats.totalPending)} due
              </p>
            </div>
            <div className="lg:border-l lg:border-white/12 lg:pl-6">
              <p className="text-xs text-white/65">Starter kits &amp; certs</p>
              <p className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-[1.75rem]">
                {stats.certReadyOrIssued} certs
              </p>
              <p className="mt-0.5 text-xs text-[#FFD79A] tabular-nums">
                {stats.goodiesDue} kits waiting to deliver
              </p>
            </div>
            <div className="lg:border-l lg:border-white/12 lg:pl-6">
              <p className="text-xs text-white/65">Partner commission</p>
              <p className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-[#FFB6D2] tabular-nums sm:text-[1.75rem]">
                50% MRR
              </p>
              <p className="mt-0.5 text-xs text-white/75 tabular-nums">
                {formatMoney(partnerMetrics.actualMonthlyCommission, currency)}/mo active ·{' '}
                {partnerMetrics.activeCount} studios
              </p>
            </div>
            <div className="lg:border-l lg:border-white/12 lg:pl-6">
              <p className="text-xs text-white/65">Studio referral reward</p>
              <p className="mt-1 font-display text-2xl font-extrabold tracking-[-0.03em] text-white tabular-nums sm:text-[1.75rem]">
                2–3 mo free
              </p>
              <p className="mt-0.5 text-xs text-[#9CE8B8] tabular-nums">
                {referralMetrics.earnedMonths} free months earned
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Primary Section Navigation (Interactive Underline Tabs) */}
      <div className="flex flex-col gap-4 border-b border-[#EADCE4] sm:flex-row sm:items-end sm:justify-between">
        <div role="tablist" aria-label="Academy sections" className="flex items-center gap-6 overflow-x-auto">
          {(
            [
              {
                id: 'students',
                label: 'Students & Cohorts',
                icon: GraduationCap,
                count: students.length,
              },
              {
                id: 'partners',
                label: 'Academy Partners · 50% MRR',
                icon: Handshake,
                count: partnerLeads.length,
              },
              {
                id: 'referrals',
                label: 'Studio Referrals · 2–3 Free Mo',
                icon: Gift,
                count: studioReferrals.length,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = sectionTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSectionTab(tab.id)}
                className={`relative inline-flex min-h-[46px] items-center gap-2 pb-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? 'text-[#210614]' : 'text-[#6E5563] hover:text-[#210614]'
                }`}
              >
                <Icon className={`h-4 w-4 ${active ? 'text-[#C81858]' : 'text-[#8E7483]'}`} />
                <span>{tab.label}</span>
                <span className="font-mono text-xs text-[#8E7483] tabular-nums">{tab.count}</span>
                {active && (
                  <span className="absolute bottom-0 left-0 right-0 h-[2.5px] rounded-full bg-[#C81858]" />
                )}
              </button>
            );
          })}
        </div>

        {/* Dual-path quick legend */}
        <p className="pb-3 text-xs text-[#6E5563]">
          Two ways to grow · Academies resell for 50% monthly · Studios refer for 2–3 free months
        </p>
      </div>

      {/* TAB 1: STUDENTS & COHORTS */}
      {sectionTab === 'students' && (
        <div className="space-y-6">
          {/* Dual Program Highlight Strip */}
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <button
              type="button"
              onClick={() => setSectionTab('partners')}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-[#F0D5E2] bg-gradient-to-br from-[#FFF6FA] to-white p-5 text-left transition-colors hover:border-[#C81858] cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#A80D47]">Academy Partner Program</p>
                <h2 className="mt-1 font-display text-lg font-bold text-[#210614]">
                  Earn 50% recurring commission every month
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#644B59]">
                  When graduating students subscribe to Poli for their new studio, your academy keeps
                  half of every monthly payment.
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#210614] text-white transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>

            <button
              type="button"
              onClick={() => setSectionTab('referrals')}
              className="group flex items-center justify-between gap-4 rounded-2xl border border-[#EADCE4] bg-gradient-to-br from-[#FBF8F3] to-white p-5 text-left transition-colors hover:border-[#9A742B] cursor-pointer"
            >
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#9A742B]">Client &amp; Studio Referrals</p>
                <h2 className="mt-1 font-display text-lg font-bold text-[#210614]">
                  Give &amp; get 2 to 3 free months
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#644B59]">
                  Refer another salon or beauty studio and both accounts receive 2 free months on
                  monthly plans or 3 free months on annual plans.
                </p>
              </div>
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[#9A742B] text-white transition-transform group-hover:translate-x-0.5">
                <ArrowRight className="h-4 w-4" />
              </span>
            </button>
          </div>

          {/* Student Roster Section */}
          <section className="rounded-3xl border border-[#EADCE4] bg-white shadow-[0_12px_36px_-28px_rgba(33,6,20,0.35)]">
            <div className="flex flex-col gap-3 border-b border-[#F2E9EE] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-1 rounded-xl bg-[#F6EEF2] p-1">
                {(
                  [
                    {id: 'all', label: 'All'},
                    {id: 'pending', label: 'Pending'},
                    {id: 'partial', label: 'Partial'},
                    {id: 'paid', label: 'Paid'},
                    {id: 'goodies', label: 'Kits due'},
                    {id: 'certs', label: 'Certificates'},
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setFilter(t.id)}
                    className={`min-h-[34px] rounded-lg px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                      filter === t.id
                        ? 'bg-white text-[#210614] shadow-sm'
                        : 'text-[#6E5563] hover:text-[#210614]'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>

              <div className="relative w-full sm:w-72">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E7483]" />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search student, course, certificate ID"
                  className="min-h-[40px] w-full rounded-xl border border-[#E5D5DF] bg-[#FCFAFB] pl-9 pr-3 text-xs text-[#210614] focus:border-[#C81858] focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            <div className="divide-y divide-[#F2E9EE]">
              {filtered.length === 0 ? (
                <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
                  <GraduationCap className="h-8 w-8 text-[#CBB6C3]" />
                  <p className="mt-3 text-sm font-semibold text-[#210614]">
                    No students match this filter
                  </p>
                  <p className="mt-1 text-xs text-[#6E5563]">
                    Try clearing the search or enroll a new cohort student.
                  </p>
                </div>
              ) : (
                filtered.map((st, idx) => {
                  const tMeta = TUITION_META[st.tuitionStatus];
                  const gMeta = GOODIES_META[st.goodiesStatus];
                  const balance = Math.max(0, st.tuitionTotalNpr - st.tuitionPaidNpr);
                  const feePct =
                    st.tuitionTotalNpr > 0
                      ? Math.min(100, Math.round((st.tuitionPaidNpr / st.tuitionTotalNpr) * 100))
                      : 0;
                  const avatarTone = AVATAR_TONES[idx % AVATAR_TONES.length];

                  return (
                    <div
                      key={st.id}
                      className="flex flex-col gap-5 p-5 transition-colors hover:bg-[#FEFAFC] lg:flex-row lg:items-center lg:justify-between"
                    >
                      <div className="flex min-w-0 items-start gap-4">
                        <div
                          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl font-display text-sm font-bold ${avatarTone}`}
                        >
                          {getInitials(st.name)}
                        </div>

                        <div className="min-w-0 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <p className="font-display text-[15px] font-bold text-[#210614]">
                              {st.name}
                            </p>
                            <span className="text-xs text-[#B59EAE]" aria-hidden="true">
                              ·
                            </span>
                            <span className="text-xs font-medium text-[#5A4250]">
                              {st.courseName}
                            </span>
                            <span className="text-xs text-[#B59EAE]" aria-hidden="true">
                              ·
                            </span>
                            <span className={`text-xs font-semibold ${tMeta.color}`}>
                              {tMeta.text}
                            </span>
                          </div>

                          <p className="text-xs text-[#6E5563] tabular-nums">
                            {st.batchLabel} · {st.phone} ·{' '}
                            <span className={`font-medium ${gMeta.color}`}>{gMeta.text}</span>
                            {st.certificateCode ? ` · ${st.certificateCode}` : ''}
                          </p>

                          {/* Tuition Progress + Kit Journey */}
                          <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-1">
                            <div className="flex w-56 items-center gap-2.5">
                              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[#EFE3EA]">
                                <div
                                  className="h-full rounded-full transition-all duration-300"
                                  style={{width: `${feePct}%`, backgroundColor: tMeta.bar}}
                                />
                              </div>
                              <span className="font-mono text-[11px] font-semibold text-[#210614] tabular-nums whitespace-nowrap">
                                {feePct}% · {formatNpr(st.tuitionPaidNpr)}
                              </span>
                            </div>

                            {st.membershipWithGoodies && (
                              <div className="flex items-center gap-1.5 text-[11px] text-[#6E5563]">
                                {['Pending', 'Packed', 'Delivered'].map((stage, stageIdx) => {
                                  const completed = gMeta.step >= stageIdx + 1;
                                  return (
                                    <React.Fragment key={stage}>
                                      <span
                                        className={
                                          completed
                                            ? 'font-semibold text-[#210614]'
                                            : 'text-[#B59EAE]'
                                        }
                                      >
                                        {stage}
                                      </span>
                                      {stageIdx < 2 && (
                                        <span className="text-[#CBB6C3]" aria-hidden="true">
                                          →
                                        </span>
                                      )}
                                    </React.Fragment>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Action Controls */}
                      <div className="flex flex-wrap items-center gap-2 shrink-0 pl-15 lg:pl-0">
                        {balance > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              setPayStudentId(st.id);
                              setPayAmount(String(balance));
                            }}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-[#A80D47] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#890939] whitespace-nowrap cursor-pointer"
                          >
                            <Wallet className="h-3.5 w-3.5" />
                            <span>Record payment</span>
                          </button>
                        )}

                        {st.membershipWithGoodies && st.goodiesStatus !== 'delivered' && (
                          <button
                            type="button"
                            onClick={() => onAdvanceGoodies(st.id)}
                            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2D2DC] bg-white px-4 text-xs font-semibold text-[#210614] transition-colors hover:border-[#A80D47] whitespace-nowrap cursor-pointer"
                          >
                            <Gift className="h-3.5 w-3.5 text-[#A80D47]" />
                            <span>
                              {st.goodiesStatus === 'pending' ? 'Pack kit' : 'Mark delivered'}
                            </span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => {
                            if (st.certificateStatus !== 'issued') {
                              onIssueCertificate(st.id);
                            }
                            setCertStudentId(st.id);
                          }}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full border border-[#E2D2DC] bg-white px-4 text-xs font-semibold text-[#210614] transition-colors hover:border-[#9A742B] whitespace-nowrap cursor-pointer"
                        >
                          <Award className="h-3.5 w-3.5 text-[#9A742B]" />
                          <span>
                            {st.certificateStatus === 'issued'
                              ? 'View certificate'
                              : 'Issue certificate'}
                          </span>
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: ACADEMY PARTNER PROGRAM — 50% MONTHLY RECURRING COMMISSION */}
      {sectionTab === 'partners' && (
        <div className="space-y-7">
          {/* Editorial Split Showcase + Live 50% Commission Calculator */}
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Left Visual Story Card */}
            <div className="relative flex flex-col justify-between overflow-hidden rounded-[26px] bg-[#210614] p-7 text-white lg:col-span-5">
              <img
                src="/src/assets/images/service_gel_nails_1798110709269.jpg"
                alt="Partner beauty academy hands-on nail training"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-30"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A0510] via-[#210614]/85 to-[#3D0823]/75"
              />

              <div className="relative z-10">
                <p className="text-xs font-semibold text-[#FFB6D2]">Official Academy Partner Track</p>
                <h2 className="mt-2 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-white [text-wrap:balance]">
                  50% monthly recurring commission for every graduate studio.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/80">
                  Bundle Poli into your graduation kit. Every time a student becomes a paying Poli
                  customer, your academy automatically earns half of their monthly subscription for
                  as long as they stay active.
                </p>

                <ol className="mt-7 space-y-4 border-t border-white/15 pt-6 text-xs text-white/90">
                  <li className="flex items-start gap-3">
                    <span className="font-mono font-bold text-[#FFB6D2] tabular-nums">01.</span>
                    <span>
                      Share your academy partner link during graduation or embed it in your starter
                      kit welcome card.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono font-bold text-[#FFB6D2] tabular-nums">02.</span>
                    <span>
                      Graduates start their own salon or at-home studio on Poli with bookings, POS,
                      and multi-expert splits.
                    </span>
                  </li>
                  <li className="flex items-start gap-3">
                    <span className="font-mono font-bold text-[#FFB6D2] tabular-nums">03.</span>
                    <span>
                      Receive 50% of their recurring monthly plan revenue every single month — no
                      caps, no expiry.
                    </span>
                  </li>
                </ol>
              </div>

              <div className="relative z-10 mt-8 border-t border-white/15 pt-5">
                <p className="text-[11px] font-medium text-white/65">Your academy reseller link</p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <code className="flex-1 truncate rounded-xl bg-white/10 px-3.5 py-2.5 font-mono text-xs text-white">
                    {partnerLink}
                  </code>
                  <button
                    type="button"
                    onClick={() => copyText(partnerLink, 'Academy partner link copied')}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-white px-4 text-xs font-bold text-[#210614] hover:bg-[#FFE6F0] whitespace-nowrap cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(partnerShareText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full bg-[#C81858] px-4 text-xs font-semibold text-white hover:bg-[#A80D47] whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Share</span>
                  </a>
                </div>
              </div>
            </div>

            {/* Right Interactive Commission Calculator */}
            <div className="flex flex-col justify-between rounded-[26px] border border-[#EADCE4] bg-white p-7 shadow-[0_12px_36px_-28px_rgba(33,6,20,0.3)] lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#A80D47]">Live earnings estimator</p>
                    <h3 className="mt-1 font-display text-2xl font-bold tracking-[-0.025em] text-[#210614]">
                      Estimate your recurring income
                    </h3>
                  </div>

                  {/* Currency Toggle */}
                  <div className="inline-flex items-center gap-1 rounded-lg bg-[#F6EEF2] p-1">
                    {(['USD', 'NPR'] as const).map((cur) => (
                      <button
                        key={cur}
                        type="button"
                        onClick={() => setCurrency(cur)}
                        className={`min-h-[32px] rounded-md px-3 text-xs font-semibold transition-colors cursor-pointer ${
                          currency === cur
                            ? 'bg-white text-[#210614] shadow-sm'
                            : 'text-[#6E5563] hover:text-[#210614]'
                        }`}
                      >
                        {cur}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Plan Selector */}
                <div className="mt-6 grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {(['starter', 'growth', 'multibranch'] as const).map((planKey) => {
                    const p = PLAN_PRICING[planKey];
                    const price = currency === 'USD' ? p.usd : p.npr;
                    const active = calcPlan === planKey;
                    return (
                      <button
                        key={planKey}
                        type="button"
                        onClick={() => setCalcPlan(planKey)}
                        className={`rounded-2xl border p-3.5 text-left transition-colors cursor-pointer ${
                          active
                            ? 'border-[#C81858] bg-[#FFF5F9]'
                            : 'border-[#EADCE4] bg-[#FCFAFB] hover:border-[#D4B8C7]'
                        }`}
                      >
                        <p className="text-xs font-bold text-[#210614]">{p.label}</p>
                        <p className="mt-1 font-mono text-sm font-bold text-[#A80D47] tabular-nums">
                          {formatMoney(price, currency)}/mo
                        </p>
                        <p className="mt-0.5 text-[11px] text-[#6E5563] tabular-nums">
                          You earn {formatMoney(price * 0.5, currency)}/mo
                        </p>
                      </button>
                    );
                  })}
                </div>

                {/* Sliders */}
                <div className="mt-7 grid grid-cols-1 gap-6 sm:grid-cols-2">
                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="calc-graduates" className="font-semibold text-[#210614]">
                        Graduates per year
                      </label>
                      <span className="font-mono font-bold text-[#A80D47] tabular-nums">
                        {calcGraduates} students
                      </span>
                    </div>
                    <input
                      id="calc-graduates"
                      type="range"
                      min={5}
                      max={200}
                      step={5}
                      value={calcGraduates}
                      onChange={(e) => setCalcGraduates(Number(e.target.value))}
                      className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#EFE3EA] accent-[#C81858]"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-[#8E7483] tabular-nums">
                      <span>5</span>
                      <span>100</span>
                      <span>200</span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs">
                      <label htmlFor="calc-conv" className="font-semibold text-[#210614]">
                        Launch &amp; subscribe rate
                      </label>
                      <span className="font-mono font-bold text-[#A80D47] tabular-nums">
                        {calcConversionPct}%
                      </span>
                    </div>
                    <input
                      id="calc-conv"
                      type="range"
                      min={10}
                      max={80}
                      step={5}
                      value={calcConversionPct}
                      onChange={(e) => setCalcConversionPct(Number(e.target.value))}
                      className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-full bg-[#EFE3EA] accent-[#C81858]"
                    />
                    <div className="mt-1 flex justify-between text-[11px] text-[#8E7483] tabular-nums">
                      <span>10%</span>
                      <span>45%</span>
                      <span>80%</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Result Strip */}
              <div className="mt-8 grid grid-cols-1 gap-4 rounded-2xl bg-[#FCF6F9] p-5 sm:grid-cols-3">
                <div>
                  <p className="text-[11px] font-medium text-[#6E5563]">Converted studios</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#210614] tabular-nums">
                    {partnerMetrics.convertedStudents}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E5563] tabular-nums">
                    {formatMoney(partnerMetrics.perStudentShare, currency)} each / mo
                  </p>
                </div>
                <div className="sm:border-l sm:border-[#EADCE4] sm:pl-5">
                  <p className="text-[11px] font-medium text-[#6E5563]">Monthly payout (50%)</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#A80D47] tabular-nums">
                    {formatMoney(partnerMetrics.projectedMonthly, currency)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#15803D]">Recurring every month</p>
                </div>
                <div className="sm:border-l sm:border-[#EADCE4] sm:pl-5">
                  <p className="text-[11px] font-medium text-[#6E5563]">Annual payout</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#210614] tabular-nums">
                    {formatMoney(partnerMetrics.projectedAnnual, currency)}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#6E5563]">Compounds each cohort</p>
                </div>
              </div>
            </div>
          </section>

          {/* Referred Graduate Studios Table */}
          <section className="rounded-3xl border border-[#EADCE4] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#F2E9EE] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#210614]">
                  Student studio reseller ledger
                </h3>
                <p className="mt-0.5 text-xs text-[#6E5563] tabular-nums">
                  {partnerMetrics.activeCount} active paying studios earning{' '}
                  <strong className="text-[#210614]">
                    {formatMoney(partnerMetrics.actualMonthlyCommission, currency)}/mo
                  </strong>{' '}
                  · {partnerMetrics.trialCount} in trial
                </p>
              </div>

              <button
                type="button"
                onClick={() => setAddLeadOpen(true)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#210614] px-4 text-xs font-semibold text-white hover:bg-[#A80D47] whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Log graduate referral</span>
              </button>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="border-b border-[#F2E9EE] text-[11px] font-semibold text-[#6E5563]">
                    <th className="px-5 py-3">Graduate &amp; studio</th>
                    <th className="px-4 py-3">City</th>
                    <th className="px-4 py-3">Plan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Your 50% / mo</th>
                    <th className="px-5 py-3 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F4ECF0]">
                  {partnerLeads.map((lead) => {
                    const p = PLAN_PRICING[lead.planId];
                    const planAmount = currency === 'USD' ? p.usd : p.npr;
                    const share = planAmount * 0.5;
                    const sMeta = PARTNER_STATUS_META[lead.status];
                    return (
                      <tr key={lead.id} className="hover:bg-[#FEFAFC]">
                        <td className="px-5 py-4">
                          <p className="font-semibold text-[#210614]">{lead.studioBrand}</p>
                          <p className="text-[11px] text-[#6E5563]">
                            {lead.studentName} · {lead.joinedDate}
                          </p>
                        </td>
                        <td className="px-4 py-4 text-[#5A4250]">{lead.city}</td>
                        <td className="px-4 py-4 text-[#210614]">
                          {p.label} ·{' '}
                          <span className="font-mono tabular-nums text-[#6E5563]">
                            {formatMoney(planAmount, currency)}
                          </span>
                        </td>
                        <td className={`px-4 py-4 font-semibold ${sMeta.color}`}>{sMeta.label}</td>
                        <td className="px-4 py-4 text-right font-mono font-bold text-[#210614] tabular-nums">
                          {lead.status === 'active'
                            ? formatMoney(share, currency)
                            : `${formatMoney(share, currency)} est.`}
                        </td>
                        <td className="px-5 py-4 text-right">
                          {sMeta.nextAction ? (
                            <button
                              type="button"
                              onClick={() => handleAdvancePartnerLead(lead.id)}
                              className="inline-flex min-h-[34px] items-center rounded-full border border-[#E2D2DC] bg-white px-3.5 text-[11px] font-semibold text-[#210614] hover:border-[#C81858] whitespace-nowrap cursor-pointer"
                            >
                              {sMeta.nextAction}
                            </button>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                              <TrendingUp className="h-3.5 w-3.5" />
                              <span>Paying monthly</span>
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* TAB 3: STUDIO REFERRAL REWARDS — 2 TO 3 FREE MONTHS FOR BOTH */}
      {sectionTab === 'referrals' && (
        <div className="space-y-7">
          <section className="grid grid-cols-1 items-stretch gap-6 lg:grid-cols-12">
            {/* Visual Banner */}
            <div className="relative flex flex-col justify-between overflow-hidden rounded-[26px] bg-[#1E130B] p-7 text-white lg:col-span-5">
              <img
                src="/src/assets/images/poli_sanctuary_interior_1798113785708.jpg"
                alt="Luxury beauty studio sanctuary interior"
                referrerPolicy="no-referrer"
                className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-35"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#1A0E08] via-[#21110A]/85 to-[#3D2212]/65"
              />

              <div className="relative z-10">
                <p className="text-xs font-semibold text-[#F4D08B]">Standard Studio Referral Loop</p>
                <h2 className="mt-2 font-display text-3xl font-extrabold leading-[1.08] tracking-[-0.03em] text-white [text-wrap:balance]">
                  Invite another studio. Both get 2 or 3 free months.
                </h2>
                <p className="mt-3 text-sm leading-relaxed text-white/80">
                  Not an academy? No problem. Whenever any studio owner or client refers another
                  beauty studio to Poli, both sides automatically receive free subscription months
                  the moment they join.
                </p>
              </div>

              <div className="relative z-10 mt-8 grid grid-cols-2 gap-4 border-t border-white/15 pt-6">
                <div>
                  <p className="text-xs text-white/65">Monthly signup</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#F4D08B] tabular-nums">
                    2 months free
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/75">For both studios</p>
                </div>
                <div className="border-l border-white/15 pl-4">
                  <p className="text-xs text-white/65">Annual signup</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-white tabular-nums">
                    3 months free
                  </p>
                  <p className="mt-0.5 text-[11px] text-white/75">For both studios</p>
                </div>
              </div>
            </div>

            {/* Share Hub */}
            <div className="flex flex-col justify-between rounded-[26px] border border-[#EADCE4] bg-white p-7 shadow-[0_12px_36px_-28px_rgba(33,6,20,0.3)] lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-[#9A742B]">Share your reward link</p>
                    <h3 className="mt-1 font-display text-2xl font-bold tracking-[-0.025em] text-[#210614]">
                      Pick your invite offer
                    </h3>
                  </div>

                  <div className="inline-flex items-center gap-1 rounded-lg bg-[#F6EEF2] p-1">
                    <button
                      type="button"
                      onClick={() => setRewardTier('monthly')}
                      className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        rewardTier === 'monthly'
                          ? 'bg-white text-[#210614] shadow-sm'
                          : 'text-[#6E5563] hover:text-[#210614]'
                      }`}
                    >
                      2 free months
                    </button>
                    <button
                      type="button"
                      onClick={() => setRewardTier('annual')}
                      className={`min-h-[34px] rounded-md px-3 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                        rewardTier === 'annual'
                          ? 'bg-white text-[#210614] shadow-sm'
                          : 'text-[#6E5563] hover:text-[#210614]'
                      }`}
                    >
                      3 free months
                    </button>
                  </div>
                </div>

                {/* Ready-to-send message preview */}
                <div className="mt-6 rounded-2xl border border-[#EFE2EA] bg-[#FCFAFB] p-5">
                  <p className="text-[11px] font-semibold text-[#6E5563]">Message preview</p>
                  <p className="mt-2 text-sm leading-relaxed text-[#210614]">{referralShareText}</p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-2.5">
                  <code className="min-w-[200px] flex-1 truncate rounded-xl border border-[#E5D5DF] bg-[#FCFAFB] px-3.5 py-2.5 font-mono text-xs text-[#210614]">
                    {referralLink}
                  </code>
                  <button
                    type="button"
                    onClick={() => {
                      onShareHostReferral?.();
                      copyText(referralLink, 'Studio referral link copied — both get 2–3 free months');
                    }}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-[#DFD2DA] bg-white px-4 text-xs font-semibold text-[#210614] hover:border-[#A80D47] whitespace-nowrap cursor-pointer"
                  >
                    <Copy className="h-3.5 w-3.5" />
                    <span>Copy link</span>
                  </button>
                  <a
                    href={`https://wa.me/?text=${encodeURIComponent(referralShareText)}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => onShareHostReferral?.()}
                    className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#A80D47] px-5 text-xs font-semibold text-white hover:bg-[#890939] whitespace-nowrap"
                  >
                    <Share2 className="h-3.5 w-3.5" />
                    <span>Share invite</span>
                  </a>
                </div>
              </div>

              <div className="mt-7 grid grid-cols-3 gap-4 border-t border-[#F2E9EE] pt-5">
                <div>
                  <p className="text-[11px] text-[#6E5563]">Studios invited</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#210614] tabular-nums">
                    {referralMetrics.totalInvites}
                  </p>
                </div>
                <div className="border-l border-[#F2E9EE] pl-4">
                  <p className="text-[11px] text-[#6E5563]">Free months earned</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#15803D] tabular-nums">
                    {referralMetrics.earnedMonths} mo
                  </p>
                </div>
                <div className="border-l border-[#F2E9EE] pl-4">
                  <p className="text-[11px] text-[#6E5563]">Pending unlock</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#9A742B] tabular-nums">
                    {referralMetrics.potentialMonths} mo
                  </p>
                </div>
              </div>
            </div>
          </section>

          {/* Referral Tracker */}
          <section className="rounded-3xl border border-[#EADCE4] bg-white">
            <div className="flex flex-col gap-3 border-b border-[#F2E9EE] p-5 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h3 className="font-display text-lg font-bold text-[#210614]">
                  Studio referral tracker
                </h3>
                <p className="mt-0.5 text-xs text-[#6E5563]">
                  Both your studio and your referred friend receive the reward once their plan starts.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddReferralOpen(true)}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#210614] px-4 text-xs font-semibold text-white hover:bg-[#A80D47] whitespace-nowrap cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                <span>Log studio referral</span>
              </button>
            </div>

            <div className="divide-y divide-[#F4ECF0]">
              {studioReferrals.map((ref) => {
                const sMeta = REFERRAL_STATUS_META[ref.status];
                return (
                  <div
                    key={ref.id}
                    className="flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                        <p className="font-display text-[15px] font-bold text-[#210614]">
                          {ref.studioName}
                        </p>
                        <span className="text-xs text-[#B59EAE]" aria-hidden="true">
                          ·
                        </span>
                        <span className="text-xs text-[#5A4250]">{ref.ownerName}</span>
                        <span className="text-xs text-[#B59EAE]" aria-hidden="true">
                          ·
                        </span>
                        <span className={`text-xs font-semibold ${sMeta.color}`}>{sMeta.label}</span>
                      </div>
                      <p className="text-xs text-[#6E5563] tabular-nums">
                        {ref.city} · {ref.billingCycle === 'annual' ? 'Annual plan' : 'Monthly plan'} ·{' '}
                        Invited {ref.invitedDate} ·{' '}
                        <strong className="text-[#210614]">
                          {ref.rewardMonths} free months each
                        </strong>
                      </p>
                    </div>

                    <div className="shrink-0">
                      {sMeta.nextAction ? (
                        <button
                          type="button"
                          onClick={() => handleAdvanceStudioReferral(ref.id)}
                          className="inline-flex min-h-[36px] items-center rounded-full border border-[#E2D2DC] bg-white px-4 text-xs font-semibold text-[#210614] hover:border-[#9A742B] whitespace-nowrap cursor-pointer"
                        >
                          {sMeta.nextAction}
                        </button>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#15803D]">
                          <Check className="h-4 w-4" />
                          <span>Credited to both</span>
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      )}

      {/* Enroll Student Modal */}
      {enrollOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#15050D]/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
          onClick={() => setEnrollOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleEnrollSubmit}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up max-h-[92vh] w-full max-w-md space-y-4 overflow-y-auto rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-lg font-bold text-[#210614]">Enroll student</h3>
              <button
                type="button"
                onClick={() => setEnrollOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={stuName}
                onChange={(e) => setStuName(e.target.value)}
                placeholder="Student name"
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm focus:border-[#C81858] focus:outline-none"
              />
              <input
                type="tel"
                value={stuPhone}
                onChange={(e) => setStuPhone(e.target.value)}
                placeholder="Phone (+44 / +1 / local)"
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 font-mono text-sm focus:border-[#C81858] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <input
                type="text"
                value={stuCourse}
                onChange={(e) => setStuCourse(e.target.value)}
                placeholder="Course name"
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm focus:border-[#C81858] focus:outline-none"
              />
              <input
                type="text"
                value={stuBatch}
                onChange={(e) => setStuBatch(e.target.value)}
                placeholder="Cohort label"
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm focus:border-[#C81858] focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-3 gap-2.5">
              <div>
                <label className="text-[11px] font-semibold text-[#5A4250]">Total tuition</label>
                <input
                  type="number"
                  min={0}
                  value={stuTotal}
                  onChange={(e) => setStuTotal(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E2D6DE] px-2.5 text-xs tabular-nums focus:border-[#C81858] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#5A4250]">Paid now</label>
                <input
                  type="number"
                  min={0}
                  value={stuInitialPaid}
                  onChange={(e) => setStuInitialPaid(e.target.value)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E2D6DE] px-2.5 text-xs tabular-nums focus:border-[#C81858] focus:outline-none"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-[#5A4250]">Method</label>
                <select
                  value={stuMethod}
                  onChange={(e) => setStuMethod(e.target.value as PaymentMethod)}
                  className="mt-1 min-h-[40px] w-full rounded-xl border border-[#E2D6DE] bg-white px-2 text-xs focus:border-[#C81858] focus:outline-none"
                >
                  <option value="Card">Card</option>
                  <option value="Cash">Cash</option>
                  <option value="Fonepay QR">Bank / QR</option>
                  <option value="eSewa">eSewa</option>
                </select>
              </div>
            </div>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-4">
              <input
                type="checkbox"
                checked={stuGoodies}
                onChange={(e) => setStuGoodies(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#A80D47]"
              />
              <div>
                <p className="text-xs font-bold text-[#210614]">Include artist starter kit</p>
                <p className="mt-1 text-[11px] text-[#6E5563]">
                  {DEFAULT_GOODIES_KIT.join(' · ')}
                </p>
              </div>
            </label>

            <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#F0D5E2] bg-[#FFF6FA] p-4">
              <input
                type="checkbox"
                checked={stuPartnerInvite}
                onChange={(e) => setStuPartnerInvite(e.target.checked)}
                className="mt-0.5 h-4 w-4 accent-[#A80D47]"
              />
              <div>
                <p className="text-xs font-bold text-[#210614]">
                  Add to 50% recurring partner pipeline
                </p>
                <p className="mt-1 text-[11px] text-[#6E5563]">
                  Earn 50% monthly commission when this graduate opens a studio on Poli.
                </p>
              </div>
            </label>

            {enrollErr && <p className="text-xs font-semibold text-[#B5134D]">{enrollErr}</p>}

            <button
              type="submit"
              className="min-h-[46px] w-full rounded-full bg-[#A80D47] text-xs font-semibold text-white hover:bg-[#890939] cursor-pointer"
            >
              Enroll student
            </button>
          </form>
        </div>
      )}

      {/* Log Graduate Partner Referral Modal */}
      {addLeadOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#15050D]/60 p-0 sm:items-center sm:p-4"
          onClick={() => setAddLeadOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddPartnerLead}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-sm space-y-4 rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#210614]">
                Log graduate studio lead
              </h3>
              <button
                type="button"
                onClick={() => setAddLeadOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={leadStudentName}
              onChange={(e) => setLeadStudentName(e.target.value)}
              placeholder="Graduate name"
              required
              className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm"
            />
            <input
              type="text"
              value={leadStudioBrand}
              onChange={(e) => setLeadStudioBrand(e.target.value)}
              placeholder="New studio name"
              required
              className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={leadCity}
                onChange={(e) => setLeadCity(e.target.value)}
                placeholder="City"
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm"
              />
              <select
                value={leadPlan}
                onChange={(e) => setLeadPlan(e.target.value as PartnerPlanKey)}
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] bg-white px-2.5 text-sm"
              >
                <option value="starter">Starter</option>
                <option value="growth">Growth</option>
                <option value="multibranch">Multi-Branch</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-full bg-[#A80D47] text-xs font-semibold text-white hover:bg-[#890939] cursor-pointer"
            >
              Add to 50% MRR tracker
            </button>
          </form>
        </div>
      )}

      {/* Log Studio Referral Modal */}
      {addReferralOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#15050D]/60 p-0 sm:items-center sm:p-4"
          onClick={() => setAddReferralOpen(false)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleAddStudioReferral}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-sm space-y-4 rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#210614]">
                Log studio referral
              </h3>
              <button
                type="button"
                onClick={() => setAddReferralOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              type="text"
              value={refStudioName}
              onChange={(e) => setRefStudioName(e.target.value)}
              placeholder="Referred studio name"
              required
              className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm"
            />
            <input
              type="text"
              value={refOwnerName}
              onChange={(e) => setRefOwnerName(e.target.value)}
              placeholder="Owner or contact name"
              required
              className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <input
                type="text"
                value={refCity}
                onChange={(e) => setRefCity(e.target.value)}
                placeholder="City"
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm"
              />
              <select
                value={refCycle}
                onChange={(e) => setRefCycle(e.target.value as 'monthly' | 'annual')}
                className="min-h-[42px] w-full rounded-xl border border-[#E2D6DE] bg-white px-2.5 text-xs"
              >
                <option value="monthly">Monthly · 2 mo free</option>
                <option value="annual">Annual · 3 mo free</option>
              </select>
            </div>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-full bg-[#210614] text-xs font-semibold text-white hover:bg-[#A80D47] cursor-pointer"
            >
              Save referral invite
            </button>
          </form>
        </div>
      )}

      {/* Record Tuition Payment Modal */}
      {payStudent && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-[#15050D]/60 p-0 sm:items-center sm:p-4"
          onClick={() => setPayStudentId(null)}
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handlePaymentSubmit}
            onClick={(e) => e.stopPropagation()}
            className="animate-sheet-up w-full max-w-sm space-y-4 rounded-t-[28px] bg-white p-6 shadow-2xl sm:rounded-[28px]"
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-bold text-[#210614]">
                Record tuition payment
              </h3>
              <button
                type="button"
                onClick={() => setPayStudentId(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <p className="text-xs text-[#6E5563]">
              {payStudent.name} · Remaining balance:{' '}
              <strong className="text-[#210614] tabular-nums">
                {formatNpr(Math.max(0, payStudent.tuitionTotalNpr - payStudent.tuitionPaidNpr))}
              </strong>
            </p>
            <input
              type="number"
              min={1}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              placeholder="Amount"
              className="min-h-[44px] w-full rounded-xl border border-[#E2D6DE] px-3 text-sm tabular-nums"
            />
            <select
              value={payMethod}
              onChange={(e) => setPayMethod(e.target.value as PaymentMethod)}
              className="min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-white px-3 text-sm"
            >
              <option value="Card">Card</option>
              <option value="Cash">Cash</option>
              <option value="Fonepay QR">Bank / QR</option>
              <option value="eSewa">eSewa</option>
            </select>
            <button
              type="submit"
              className="min-h-[44px] w-full rounded-full bg-[#A80D47] text-xs font-semibold text-white hover:bg-[#890939] cursor-pointer"
            >
              Save payment &amp; post to ledger
            </button>
          </form>
        </div>
      )}

      {/* Printable Certificate Preview Modal */}
      {certStudent && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#15050D]/65 p-4 backdrop-blur-xs"
          onClick={() => setCertStudentId(null)}
          role="dialog"
          aria-modal="true"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="animate-modal-pop w-full max-w-xl rounded-[28px] bg-white p-6 shadow-2xl"
          >
            <div className="mb-4 flex items-center justify-between">
              <h3 className="font-display text-sm font-bold text-[#210614]">
                Verified Academy Certificate
              </h3>
              <button
                type="button"
                onClick={() => setCertStudentId(null)}
                className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="rounded-2xl border-2 border-[#D4AF6A] bg-gradient-to-b from-[#FFFCF5] to-[#FFF8EB] p-8 text-center">
              <p className="text-xs font-semibold tracking-[0.14em] text-[#9A742B]">
                {studioName} Academy
              </p>
              <h4 className="mt-3 font-display text-3xl font-extrabold tracking-[-0.03em] text-[#210614]">
                Certificate of Mastery
              </h4>
              <p className="mt-4 text-xs text-[#6E5563]">This certifies that</p>
              <p className="mt-1 font-display text-2xl font-bold text-[#A80D47]">
                {certStudent.name}
              </p>
              <p className="mt-2 text-xs text-[#5A4250]">
                has successfully completed <strong>{certStudent.courseName}</strong> (
                {certStudent.batchLabel}).
              </p>

              <div className="mt-6 flex items-center justify-between border-t border-[#EBDDB8] pt-5 text-left">
                <div>
                  <p className="font-mono text-[11px] font-semibold text-[#210614]">
                    {certStudent.certificateCode || 'POLI-CERT-ISSUED'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-[#7A5C6E]">
                    Tuition: {TUITION_META[certStudent.tuitionStatus].text}
                  </p>
                  <p className="mt-0.5 flex items-center gap-1 text-[11px] text-[#15803D]">
                    <Check className="h-3 w-3" />
                    <span>Verified on Poli</span>
                  </p>
                </div>
                {certQrUrl && (
                  <img
                    src={certQrUrl}
                    alt="Certificate verification QR"
                    className="h-16 w-16 rounded-lg border border-[#EBDDB8] bg-white p-1"
                  />
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="mt-4 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#210614] text-xs font-semibold text-white hover:bg-[#A80D47] cursor-pointer"
            >
              <Printer className="h-4 w-4" />
              <span>Print certificate</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
