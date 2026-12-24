import React, {useEffect, useMemo, useState} from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FileSignature,
  GripVertical,
  Minus,
  Plus,
  Printer,
  ShieldAlert,
  ShieldCheck,
  ShoppingBag,
  UserPlus,
  X,
} from 'lucide-react';
import {
  AdvancePercent,
  Appointment,
  ClientConsentRecord,
  ClientRecord,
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
import {calcAdvance, formatNpr, todayISO} from '../data/studioData';
import {autoAssignStaff} from '../utils/autoAssign';
import {
  DEFAULT_STUDIO_SPLIT_RULES,
  computeExpertShares,
  formatSplitCompact,
  getEffectiveExpertsForAppointment,
  isStaffOnAppointment,
  makeDefaultExpertAssignment,
} from '../utils/revenueSplit';
import {ColorIcon} from './ColorIcon';
import {MultiExpertSplitEditor} from './MultiExpertSplitEditor';

interface TimeBlock {
  id: string;
  staffId: string;
  dateISO: string;
  startMin: number;
  durationMin: number;
  label: string;
}

interface CalendarStudioViewProps {
  studio: StudioProfile;
  services: ServiceItem[];
  staff: StaffMember[];
  clients: ClientRecord[];
  appointments: Appointment[];
  inventory: InventoryItem[];
  permission: RolePermission;
  splitRules?: StudioSplitRule[];
  autoEqualForJuniors?: boolean;
  includeRetailInSplit?: boolean;
  initialClient?: {name: string; phone: string};
  openingHoursLabel?: string;
  consentRecords?: ClientConsentRecord[];
  onOpenConsentCheckin?: (appointmentId: string) => void;
  onViewConsent?: (record: ClientConsentRecord) => void;
  onPrintConsent?: (record: ClientConsentRecord) => void;
  onCreateBooking: (payload: {
    service: ServiceItem;
    assignedStaff: StaffMember;
    assignmentReason: string;
    overridden: boolean;
    dateISO: string;
    timeSlot: string;
    advancePercent: AdvancePercent;
    source: 'online' | 'walk_in';
    customerName: string;
    customerPhone: string;
    assignedExperts?: ExpertAssignment[];
    splitRuleId?: string;
    splitRuleLabel?: string;
    openConsentAfter?: boolean;
  }) => void;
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
  onOpenEsewaModal: (appointmentId: string) => void;
  onViewInvoice: (invoiceId: string) => void;
  onReassignAppointment: (appointmentId: string, newStaffId: string, newTimeSlot?: string) => void;
  onUpdateAppointmentExperts?: (
    appointmentId: string,
    experts: ExpertAssignment[],
    splitRuleId: string,
    splitRuleLabel: string
  ) => void;
  onOpenPOS: () => void;
}

const DEFAULT_START_MIN = 10 * 60; // 10:00 AM
const DEFAULT_END_MIN = 19 * 60; // 7:00 PM
const ROW_MIN = 30;

function parseTimeToMinutes(timeStr: string): number {
  const m = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
  if (!m) return 600;
  let hh = parseInt(m[1], 10);
  const mm = parseInt(m[2], 10);
  const mer = m[3]?.toUpperCase();
  if (mer === 'PM' && hh < 12) hh += 12;
  if (mer === 'AM' && hh === 12) hh = 0;
  return hh * 60 + mm;
}

/**
 * Extracts studio opening & closing minutes from strings such as:
 * "Mon – Sat · 10:00 AM – 7:00 PM", "09:30 - 19:30", or "9:00 AM to 8:00 PM".
 */
function parseOpeningHoursRange(label?: string): {startMin: number; endMin: number} {
  if (!label) return {startMin: DEFAULT_START_MIN, endMin: DEFAULT_END_MIN};
  const matches = label.match(/\b\d{1,2}:\d{2}\s*(?:AM|PM)?\b/gi);
  if (!matches || matches.length < 2) {
    return {startMin: DEFAULT_START_MIN, endMin: DEFAULT_END_MIN};
  }
  const openMin = parseTimeToMinutes(matches[0]);
  const closeMin = parseTimeToMinutes(matches[1]);
  if (!Number.isFinite(openMin) || !Number.isFinite(closeMin) || closeMin - openMin < 240) {
    return {startMin: DEFAULT_START_MIN, endMin: DEFAULT_END_MIN};
  }
  // Snap cleanly to 30-min grid boundaries
  const snappedStart = Math.floor(openMin / 30) * 30;
  const snappedEnd = Math.ceil(closeMin / 30) * 30;
  return {
    startMin: Math.max(5 * 60, snappedStart),
    endMin: Math.min(23 * 60, snappedEnd),
  };
}

function formatMinutesToSlot(totalMin: number): string {
  const hh24 = Math.floor(totalMin / 60);
  const mm = totalMin % 60;
  const mer = hh24 >= 12 ? 'PM' : 'AM';
  const hh12 = hh24 % 12 === 0 ? 12 : hh24 % 12;
  return `${hh12}:${String(mm).padStart(2, '0')} ${mer}`;
}

function shiftDateISO(iso: string, deltaDays: number): string {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + deltaDays);
  return d.toISOString().slice(0, 10);
}

function formatDateHeader(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-GB', {day: 'numeric', month: 'short', year: 'numeric'});
}

function formatDateDrawer(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {weekday: 'short', day: 'numeric', month: 'short'});
}

function statusColors(status: Appointment['status']) {
  switch (status) {
    case 'completed':
      return 'border-l-[#064E3B] bg-[#059669] border-[#047857] text-white shadow-[0_6px_16px_-6px_rgba(5,150,105,0.55)]';
    case 'checked_in':
      return 'border-l-[#E11D62] bg-[#FFF1F6] border-[#FBCFE0] text-[#5B092A]';
    case 'awaiting_advance':
      return 'border-l-[#F59E0B] bg-[#FFFBEB] border-[#FDE68A] text-[#78350F]';
    case 'confirmed':
      return 'border-l-[#2563EB] bg-[#EFF6FF] border-[#BFDBFE] text-[#1E3A8A]';
    default:
      return 'border-l-[#94A3B8] bg-[#F8FAFC] border-[#E2E8F0] text-[#475569]';
  }
}

function statusLabel(status: Appointment['status']) {
  switch (status) {
    case 'completed':
      return 'Paid';
    case 'checked_in':
      return 'In chair';
    case 'awaiting_advance':
      return 'Awaiting QR';
    case 'confirmed':
      return 'Booked';
    default:
      return 'Cancelled';
  }
}

const HATCH_STYLE: React.CSSProperties = {
  backgroundImage:
    'repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(110,85,99,0.06) 5px, rgba(110,85,99,0.06) 10px)',
};

export const CalendarStudioView: React.FC<CalendarStudioViewProps> = ({
  studio,
  services,
  staff,
  clients,
  appointments,
  inventory,
  permission,
  splitRules = DEFAULT_STUDIO_SPLIT_RULES,
  autoEqualForJuniors = true,
  includeRetailInSplit = false,
  initialClient,
  openingHoursLabel,
  consentRecords = [],
  onOpenConsentCheckin,
  onViewConsent,
  onPrintConsent,
  onCreateBooking,
  onCompleteSale,
  onOpenEsewaModal,
  onViewInvoice,
  onReassignAppointment,
  onUpdateAppointmentExperts,
  onOpenPOS,
}) => {
  const [selectedDate, setSelectedDate] = useState<string>(todayISO());
  const [staffFilter, setStaffFilter] = useState<string>('all');
  const [mobileStaffId, setMobileStaffId] = useState<string>(staff[0]?.id || '');
  const [showAddMenu, setShowAddMenu] = useState(false);

  // Drag-and-drop state for reassigning appointments between experts & slots
  const [draggingAptId, setDraggingAptId] = useState<string | null>(null);
  const [dropTarget, setDropTarget] = useState<{staffId: string; startMin: number} | null>(null);

  // Instant empty-cell popover
  const [slotPopover, setSlotPopover] = useState<{
    staffId: string;
    startMin: number;
  } | null>(null);

  // Blocked time-off items
  const [timeBlocks, setTimeBlocks] = useState<TimeBlock[]>([]);

  // Unified right-side Slide-Over Drawer
  type DrawerState =
    | {mode: 'closed'}
    | {mode: 'new'; startMin: number; preferredStaffId?: string}
    | {mode: 'detail'; appointmentId: string}
    | {mode: 'checkout'; appointmentId: string};

  const [drawer, setDrawer] = useState<DrawerState>(
    initialClient
      ? {mode: 'new', startMin: 11 * 60}
      : {mode: 'closed'}
  );

  // New Appointment form state inside drawer
  const [selectedServiceId, setSelectedServiceId] = useState<string>(services[0]?.id || '');
  const [bookingSource, setBookingSource] = useState<'walk_in' | 'online'>('walk_in');
  const [advancePercent, setAdvancePercent] = useState<AdvancePercent>(
    studio.defaultAdvancePercent
  );
  const [customerName, setCustomerName] = useState<string>(initialClient?.name || '');
  const [customerPhone, setCustomerPhone] = useState<string>(initialClient?.phone || '');
  const [overrideStaffId, setOverrideStaffId] = useState<string | null>(null);
  const [openConsentAfterSave, setOpenConsentAfterSave] = useState<boolean>(true);
  const [newBookingExperts, setNewBookingExperts] = useState<{
    experts: ExpertAssignment[];
    splitRuleId: string;
    splitRuleLabel: string;
  } | null>(null);

  // Inline Checkout state inside drawer
  const [retailCart, setRetailCart] = useState<Record<string, number>>({});
  const [discountMode, setDiscountMode] = useState<DiscountMode>('percent');
  const [discountInput, setDiscountInput] = useState<string>('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('eSewa');
  const [buyerPan, setBuyerPan] = useState<string>('');

  const visibleStaff = useMemo(
    () => (staffFilter === 'all' ? staff : staff.filter((s) => s.id === staffFilter)),
    [staff, staffFilter]
  );

  const dayAppointments = useMemo(
    () =>
      appointments.filter(
        (a) => a.dateISO === selectedDate && a.status !== 'cancelled'
      ),
    [appointments, selectedDate]
  );

  const dayTimeBlocks = useMemo(
    () => timeBlocks.filter((b) => b.dateISO === selectedDate),
    [timeBlocks, selectedDate]
  );

  // Dynamic studio opening & closing range from Settings
  const {startMin: dayStartMin, endMin: dayEndMin} = useMemo(
    () => parseOpeningHoursRange(openingHoursLabel),
    [openingHoursLabel],
  );

  // Live ticking current-time red indicator line (updates every 15s)
  const [nowMin, setNowMin] = useState<number>(() => {
    const d = new Date();
    return d.getHours() * 60 + d.getMinutes();
  });
  useEffect(() => {
    const timer = window.setInterval(() => {
      const d = new Date();
      setNowMin(d.getHours() * 60 + d.getMinutes());
    }, 15_000);
    return () => window.clearInterval(timer);
  }, []);
  const isViewingToday = selectedDate === todayISO();
  const isNowBeforeOpen = isViewingToday && nowMin < dayStartMin;
  const isNowAfterClose = isViewingToday && nowMin > dayEndMin;
  const isNowInsideGrid = isViewingToday && !isNowBeforeOpen && !isNowAfterClose;

  // Helpers to match signed consents against appointments or typed walk-in client
  const findConsentForAppointment = (apt: Appointment): ClientConsentRecord | null => {
    const exact = consentRecords.find((r) => r.appointmentId === apt.id);
    if (exact) return exact;
    return null;
  };
  const findPriorConsentForClient = (name: string, phone: string): ClientConsentRecord | null => {
    const normPhone = phone.replace(/[^\d]/g, '');
    const normName = name.trim().toLowerCase();
    return (
      consentRecords.find((r) => {
        if (normPhone && normPhone.length >= 7 && r.customerKey === normPhone) return true;
        const rName = `${r.firstName} ${r.lastName}`.trim().toLowerCase();
        return Boolean(normName && normName.length >= 3 && rName === normName);
      }) || null
    );
  };
  const hasAllergyAlert = (rec: ClientConsentRecord | null): boolean => {
    const v = (rec?.allergies || '').trim().toLowerCase();
    return Boolean(v && v !== 'none' && v !== 'none known' && v !== 'n/a' && v !== 'no');
  };
  const matchedNewGuestConsent = useMemo(
    () => findPriorConsentForClient(customerName, customerPhone),
    [consentRecords, customerName, customerPhone]
  );

  // Pick nearest upcoming 30-min slot for quick Walk-In button
  const nextWalkInStartMin = useMemo(() => {
    const rounded = Math.ceil(nowMin / 30) * 30;
    if (rounded < dayStartMin) return dayStartMin;
    if (rounded >= dayEndMin) return Math.max(dayStartMin, dayEndMin - 60);
    return rounded;
  }, [nowMin, dayStartMin, dayEndMin]);

  const selectedService =
    services.find((s) => s.id === selectedServiceId) || services[0];

  const activeAppointment = useMemo(() => {
    if (drawer.mode !== 'detail' && drawer.mode !== 'checkout') return null;
    return appointments.find((a) => a.id === drawer.appointmentId) || null;
  }, [appointments, drawer]);

  const drawerSlotLabel =
    drawer.mode === 'new' ? formatMinutesToSlot(drawer.startMin) : '11:00 AM';

  const autoResult = useMemo(
    () =>
      autoAssignStaff(
        selectedService.category,
        selectedDate,
        drawerSlotLabel,
        staff,
        appointments
      ),
    [selectedService.category, selectedDate, drawerSlotLabel, staff, appointments]
  );

  const assignedStaff = useMemo(() => {
    if (overrideStaffId && permission.canOverrideAssign) {
      return staff.find((s) => s.id === overrideStaffId) || autoResult.staff;
    }
    return autoResult.staff;
  }, [overrideStaffId, permission.canOverrideAssign, staff, autoResult.staff]);

  const retailItems = useMemo(
    () => inventory.filter((i) => i.kind === 'retail' && i.stockQty > 0),
    [inventory]
  );

  // Checkout live calculations
  const checkoutCalc = useMemo(() => {
    if (!activeAppointment) return null;
    const lines: InvoiceLine[] = [
      {
        id: `ln-srv-${activeAppointment.id}`,
        type: 'service',
        refId: activeAppointment.serviceId,
        name: activeAppointment.serviceName,
        qty: 1,
        unitPriceNpr: activeAppointment.totalNpr,
        lineTotalNpr: activeAppointment.totalNpr,
      },
    ];
    const cartArr: {inventoryId: string; qty: number}[] = [];
    Object.entries(retailCart).forEach(([invId, qty]) => {
      if (qty <= 0) return;
      const item = inventory.find((i) => i.id === invId);
      if (!item || !item.retailPriceNpr) return;
      cartArr.push({inventoryId: invId, qty});
      lines.push({
        id: `ln-ret-${invId}`,
        type: 'retail',
        refId: invId,
        name: item.name,
        qty,
        unitPriceNpr: item.retailPriceNpr,
        lineTotalNpr: item.retailPriceNpr * qty,
      });
    });

    const grossSubtotalNpr = lines.reduce((sum, l) => sum + l.lineTotalNpr, 0);
    const parsedDisc = Math.max(0, Number(discountInput) || 0);
    let discountNpr = 0;
    let clampedInput = parsedDisc;

    if (discountMode === 'percent') {
      clampedInput = Math.min(parsedDisc, permission.maxDiscountPercent);
      discountNpr = Math.round((grossSubtotalNpr * clampedInput) / 100);
    } else {
      clampedInput = Math.min(parsedDisc, permission.maxDiscountAmount, grossSubtotalNpr);
      discountNpr = Math.round(clampedInput);
    }

    const taxableAmountNpr = Math.max(0, grossSubtotalNpr - discountNpr);
    const vatAmountNpr = Math.round(taxableAmountNpr * studio.vatRate);
    const grandTotalNpr = taxableAmountNpr + vatAmountNpr;
    const advanceDeductedNpr = activeAppointment.advancePaidNpr || 0;
    const netPaidAtCheckoutNpr = Math.max(0, grandTotalNpr - advanceDeductedNpr);

    return {
      lines,
      cartArr,
      grossSubtotalNpr,
      discountNpr,
      clampedInput,
      exceedsLimit:
        (discountMode === 'percent' && parsedDisc > permission.maxDiscountPercent) ||
        (discountMode === 'amount' && parsedDisc > permission.maxDiscountAmount),
      taxableAmountNpr,
      vatAmountNpr,
      grandTotalNpr,
      advanceDeductedNpr,
      netPaidAtCheckoutNpr,
    };
  }, [activeAppointment, retailCart, inventory, discountInput, discountMode, permission, studio.vatRate]);

  const openNewDrawer = (startMin: number, staffId?: string) => {
    setSlotPopover(null);
    setShowAddMenu(false);
    setOverrideStaffId(staffId && permission.canOverrideAssign ? staffId : null);
    setNewBookingExperts(null);
    setDrawer({mode: 'new', startMin, preferredStaffId: staffId});
  };

  const openCheckoutDrawer = (appointmentId: string) => {
    setRetailCart({});
    setDiscountInput('');
    setBuyerPan('');
    setPaymentMethod('eSewa');
    setDrawer({mode: 'checkout', appointmentId});
  };

  const effectiveNewExperts = useMemo(() => {
    if (newBookingExperts && newBookingExperts.experts.length > 0) {
      return {
        experts: computeExpertShares(newBookingExperts.experts, selectedService.priceNpr),
        splitRuleId: newBookingExperts.splitRuleId,
        splitRuleLabel: newBookingExperts.splitRuleLabel,
      };
    }
    return {
      experts: computeExpertShares(
        [makeDefaultExpertAssignment(assignedStaff, selectedService.name, true)],
        selectedService.priceNpr
      ),
      splitRuleId: 'solo',
      splitRuleLabel: 'Solo (100%)',
    };
  }, [assignedStaff, newBookingExperts, selectedService.name, selectedService.priceNpr]);

  const handleConfirmNewBooking = () => {
    if (drawer.mode !== 'new') return;
    const finalName = customerName.trim() || 'Walk-in Guest';
    const finalPhone = customerPhone.trim() || '9800000000';
    const primaryExp =
      effectiveNewExperts.experts.find((e) => e.isPrimary) || effectiveNewExperts.experts[0];
    const primaryStaffObj =
      staff.find((s) => s.id === primaryExp?.staffId) || assignedStaff;

    onCreateBooking({
      service: selectedService,
      assignedStaff: primaryStaffObj,
      assignmentReason:
        effectiveNewExperts.experts.length > 1
          ? `${effectiveNewExperts.experts.length}-expert team · ${effectiveNewExperts.splitRuleLabel}`
          : overrideStaffId
            ? `Manually placed with ${primaryStaffObj.name}`
            : autoResult.reason,
      overridden: Boolean(overrideStaffId && overrideStaffId !== autoResult.staff.id),
      dateISO: selectedDate,
      timeSlot: formatMinutesToSlot(drawer.startMin),
      advancePercent,
      source: bookingSource,
      customerName: finalName,
      customerPhone: finalPhone,
      assignedExperts: effectiveNewExperts.experts,
      splitRuleId: effectiveNewExperts.splitRuleId,
      splitRuleLabel: effectiveNewExperts.splitRuleLabel,
      openConsentAfter: bookingSource === 'walk_in' && openConsentAfterSave,
    });
    setCustomerName('');
    setCustomerPhone('');
    setOverrideStaffId(null);
    setNewBookingExperts(null);
    setDrawer({mode: 'closed'});
  };

  const handleAddTimeBlock = (staffId: string, startMin: number) => {
    setTimeBlocks((prev) => [
      ...prev,
      {
        id: `blk-${Date.now()}`,
        staffId,
        dateISO: selectedDate,
        startMin,
        durationMin: 60,
        label: 'Break / Blocked',
      },
    ]);
    setSlotPopover(null);
  };

  const handleFinishCheckout = () => {
    if (!activeAppointment || !checkoutCalc) return;
    const svcPool = includeRetailInSplit
      ? checkoutCalc.taxableAmountNpr
      : Math.max(
          0,
          Math.round(
            activeAppointment.totalNpr -
              (checkoutCalc.grossSubtotalNpr > 0
                ? checkoutCalc.discountNpr *
                  (activeAppointment.totalNpr / checkoutCalc.grossSubtotalNpr)
                : 0)
          )
        );
    const finalizedExperts = computeExpertShares(
      getEffectiveExpertsForAppointment(activeAppointment, staff),
      svcPool
    );
    onCompleteSale({
      appointment: activeAppointment,
      customerName: activeAppointment.customerName,
      customerPhone: activeAppointment.customerPhone,
      buyerPan: buyerPan.trim(),
      lines: checkoutCalc.lines,
      grossSubtotalNpr: checkoutCalc.grossSubtotalNpr,
      discountMode,
      discountInput: checkoutCalc.clampedInput,
      discountNpr: checkoutCalc.discountNpr,
      taxableAmountNpr: checkoutCalc.taxableAmountNpr,
      vatAmountNpr: checkoutCalc.vatAmountNpr,
      grandTotalNpr: checkoutCalc.grandTotalNpr,
      advanceDeductedNpr: checkoutCalc.advanceDeductedNpr,
      netPaidAtCheckoutNpr: checkoutCalc.netPaidAtCheckoutNpr,
      paymentMethod,
      retailCart: checkoutCalc.cartArr,
      assignedExperts: finalizedExperts,
      splitRuleId: activeAppointment.splitRuleId || 'solo',
      splitRuleLabel: activeAppointment.splitRuleLabel || 'Solo (100%)',
    });
    setDrawer({mode: 'closed'});
  };

  const {advance: previewAdvance} = calcAdvance(selectedService.priceNpr, advancePercent);

  const timeLabels = useMemo(() => {
    const out: number[] = [];
    for (let m = dayStartMin; m < dayEndMin; m += ROW_MIN) {
      out.push(m);
    }
    return out;
  }, [dayStartMin, dayEndMin]);

  const mobileAppointments = useMemo(
    () =>
      dayAppointments
        .filter((a) => staffFilter === 'all' || isStaffOnAppointment(a, mobileStaffId))
        .sort((a, b) => parseTimeToMinutes(a.timeSlot) - parseTimeToMinutes(b.timeSlot)),
    [dayAppointments, staffFilter, mobileStaffId]
  );

  const totalMinutes = Math.max(60, dayEndMin - dayStartMin);
  const pctOfDay = (min: number) =>
    ((min - dayStartMin) / totalMinutes) * 100;
  const rowHeightPct = (ROW_MIN / totalMinutes) * 100;
  const nowTopPct = pctOfDay(nowMin);

  const density: 'comfortable' | 'compact' | 'dense' =
    visibleStaff.length >= 8
      ? 'dense'
      : visibleStaff.length >= 5
        ? 'compact'
        : 'comfortable';
  // Generous column width so "12:00 PM" and live red pill render cleanly on one line
  const timeColPx = density === 'dense' ? 66 : density === 'compact' ? 74 : 82;
  const gridTemplateCols = `${timeColPx}px repeat(${Math.max(1, visibleStaff.length)}, minmax(0, 1fr))`;

  const signedCountToday = dayAppointments.filter((a) => Boolean(findConsentForAppointment(a))).length;

  return (
    <div className="relative flex flex-col gap-2.5 animate-fade-soft pb-8 md:h-[calc(100dvh-144px)] md:overflow-hidden md:pb-0 lg:h-[calc(100dvh-16px)]">
      {/* World-Class Atelier Calendar Command Bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 rounded-2xl border border-[#EADBE4] bg-white/95 px-3.5 py-2 shadow-[0_8px_24px_-18px_rgba(35,4,24,0.22)] backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => setSelectedDate(todayISO())}
            className={`min-h-[34px] rounded-xl border px-3 text-xs font-semibold transition-all cursor-pointer ${
              isViewingToday
                ? 'border-[#E6B3CA] bg-[#FFF1F6] text-[#A80D47] shadow-inner'
                : 'border-[#E8DCE4] bg-white text-[#3C2232] hover:bg-[#FAF6F8]'
            }`}
          >
            Today
          </button>

          <div className="inline-flex items-center overflow-hidden rounded-xl border border-[#E8DCE4] bg-white">
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateISO(d, -1))}
              aria-label="Previous day"
              className="flex h-[34px] w-8 items-center justify-center text-[#5E3A50] hover:bg-[#FAF6F8] cursor-pointer"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
            </button>
            <span className="border-x border-[#F0E6EC] px-3 text-xs font-bold text-[#1E0815] tabular-nums whitespace-nowrap">
              {formatDateHeader(selectedDate)}
            </span>
            <button
              type="button"
              onClick={() => setSelectedDate((d) => shiftDateISO(d, 1))}
              aria-label="Next day"
              className="flex h-[34px] w-8 items-center justify-center text-[#5E3A50] hover:bg-[#FAF6F8] cursor-pointer"
            >
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <select
            value={staffFilter}
            onChange={(e) => setStaffFilter(e.target.value)}
            aria-label="Filter by staff"
            className="hidden min-h-[34px] rounded-xl border border-[#E8DCE4] bg-white px-2.5 text-xs font-semibold text-[#3C2232] focus:border-[#DF1669] focus:outline-none sm:block cursor-pointer"
          >
            <option value="all">All team ({staff.length})</option>
            {staff.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name.split(' ')[0]}
              </option>
            ))}
          </select>

          <div className="hidden items-center gap-2 pl-1.5 text-[11px] font-medium text-[#7A5C6E] xl:flex tabular-nums">
            <span className="inline-flex items-center gap-1 rounded-full bg-[#FCF5F8] px-2.5 py-1 border border-[#F0E0E9] text-[#3C2232] font-semibold">
              <span className="h-1.5 w-1.5 rounded-full bg-[#DC2626] animate-pulse" />
              {formatMinutesToSlot(nowMin)}
            </span>
            <span>
              {formatMinutesToSlot(dayStartMin)} – {formatMinutesToSlot(dayEndMin)}
            </span>
            <span>
              {signedCountToday}/{dayAppointments.length} consents
            </span>
          </div>
        </div>

        <div className="relative flex items-center gap-2">
          <div className="hidden items-center gap-2.5 text-[11px] font-medium text-[#7A5C6E] lg:flex mr-1">
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#2563EB]" />
              Booked
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#E11D62]" />
              In chair
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
              QR due
            </span>
            <span className="inline-flex items-center gap-1">
              <span className="h-2 w-2 rounded-full bg-[#059669]" />
              Paid
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              setBookingSource('walk_in');
              setOpenConsentAfterSave(true);
              openNewDrawer(nextWalkInStartMin);
            }}
            className="inline-flex min-h-[34px] items-center gap-1.5 rounded-xl bg-gradient-to-r from-[#C8115B] to-[#980A44] px-3.5 text-xs font-bold text-white shadow-[0_6px_18px_-6px_rgba(184,16,84,0.65)] hover:brightness-105 active:scale-[0.98] transition-all cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Walk-In</span>
          </button>

          <button
            type="button"
            onClick={() => setShowAddMenu((v) => !v)}
            className="inline-flex min-h-[34px] items-center gap-1 rounded-xl border border-[#E8DCE4] bg-white px-2.5 text-xs font-semibold text-[#3C2232] hover:bg-[#FAF6F8] cursor-pointer"
          >
            <span>More</span>
            <ChevronRight className={`h-3.5 w-3.5 transition-transform ${showAddMenu ? 'rotate-90' : ''}`} />
          </button>

          {showAddMenu && (
            <div className="absolute right-0 top-11 z-40 w-52 rounded-2xl border border-[#EFE2EA] bg-white p-1.5 shadow-xl">
              <button
                type="button"
                onClick={() => {
                  setBookingSource('walk_in');
                  openNewDrawer(11 * 60);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1E0815] hover:bg-[#FFF5F9] cursor-pointer"
              >
                <ColorIcon name="calendar" size={18} />
                <span>New appointment</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setBookingSource('online');
                  openNewDrawer(14 * 60);
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1E0815] hover:bg-[#FFF5F9] cursor-pointer"
              >
                <ColorIcon name="qr" size={18} />
                <span>Online booking + QR</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShowAddMenu(false);
                  onOpenPOS();
                }}
                className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-xs font-semibold text-[#1E0815] hover:bg-[#FFF5F9] cursor-pointer"
              >
                <ColorIcon name="pos" size={18} />
                <span>Quick retail sale</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Desktop Fullscreen Auto-Fit Multi-Staff Day Grid (Zero Scroll) */}
      <div className="hidden min-h-0 flex-1 flex-col overflow-hidden rounded-2xl border border-[#EFE2EA] bg-white shadow-[0_8px_28px_-16px_rgba(92,6,43,0.12)] md:flex">
        {/* Staff Header Row — shrinks cleanly as expert count grows */}
        <div
          className="grid shrink-0 border-b border-[#EFE2EA] bg-[#FCF9FB]"
          style={{gridTemplateColumns: gridTemplateCols}}
        >
          <div className="flex items-center justify-center border-r border-[#F2E9EE] px-1 py-2 text-[9px] font-semibold uppercase tracking-wider text-[#9A7E8E]">
            {density === 'dense' ? '' : 'Time'}
          </div>
          {visibleStaff.map((member) => {
            const count = dayAppointments.filter((a) => isStaffOnAppointment(a, member.id)).length;
            const busyNow =
              isViewingToday &&
              dayAppointments.some((a) => {
                if (!isStaffOnAppointment(a, member.id) || a.status === 'completed') return false;
                const s = parseTimeToMinutes(a.timeSlot);
                return nowMin >= s && nowMin < s + a.durationMin;
              });
            return (
              <div
                key={member.id}
                title={`${member.name} · ${member.role} · ${count} booking${count === 1 ? '' : 's'} · ${busyNow ? 'In chair now' : 'Available'}`}
                className={`flex min-w-0 items-center justify-center border-r border-[#F0E4EB] last:border-r-0 ${
                  density === 'dense'
                    ? 'flex-col gap-0.5 px-1 py-1.5'
                    : density === 'compact'
                      ? 'gap-1.5 px-1.5 py-2'
                      : 'gap-2.5 px-3 py-2.5'
                }`}
              >
                <div className="relative shrink-0">
                  <span
                    className={`flex items-center justify-center rounded-full font-bold ring-2 ring-white shadow-sm ${
                      density === 'dense'
                        ? 'h-5 w-5 text-[9px]'
                        : density === 'compact'
                          ? 'h-6 w-6 text-[10px]'
                          : 'h-8 w-8 text-[11px]'
                    }`}
                    style={{backgroundColor: member.avatarBg, color: member.avatarText}}
                  >
                    {member.initials[0]}
                  </span>
                  <span
                    className={`absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full ring-2 ring-white ${
                      busyNow ? 'bg-[#E11D62]' : 'bg-emerald-500'
                    }`}
                  />
                </div>
                <div className={`min-w-0 ${density === 'dense' ? 'w-full text-center' : 'text-left'}`}>
                  <p
                    className={`truncate font-bold leading-tight text-[#1E0815] ${
                      density === 'dense'
                        ? 'text-[10px]'
                        : density === 'compact'
                          ? 'text-[11px]'
                          : 'text-xs'
                    }`}
                  >
                    {member.name.split(' ')[0]}
                  </p>
                  {density !== 'dense' && (
                    <p className="truncate text-[10px] leading-tight text-[#8A7080] tabular-nums">
                      {count} {count === 1 ? 'apt' : 'apts'} · {busyNow ? 'In chair' : 'Open'}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Full-Day Viewport-Fit Grid Body (no scrollbars) */}
        <div
          className="relative grid min-h-0 flex-1 overflow-hidden"
          style={{gridTemplateColumns: gridTemplateCols}}
        >
          {/* Left Time Axis — crystal-clear full AM/PM typography */}
          <div className="relative h-full border-r border-[#EBDBE4] bg-[#FCF9FB]">
            {timeLabels.map((min, idx) => {
              const isHour = min % 60 === 0;
              const isOpening = idx === 0;
              if (!isHour && !isOpening) return null;
              const topPct = pctOfDay(min);
              const hideNearNowLine =
                isNowInsideGrid && Math.abs(nowMin - min) <= 18;
              return (
                <div
                  key={min}
                  className={`absolute left-0 right-0 pr-2 text-right transition-opacity ${
                    hideNearNowLine ? 'opacity-0' : 'opacity-100'
                  }`}
                  style={{
                    top: `${topPct}%`,
                    transform: isOpening ? 'translateY(4px)' : 'translateY(-50%)',
                  }}
                >
                  <span
                    className={`font-semibold leading-none tracking-[-0.01em] text-[#4A2E3F] tabular-nums whitespace-nowrap ${
                      density === 'dense' ? 'text-[10px]' : 'text-[11px]'
                    }`}
                  >
                    {formatMinutesToSlot(min)}
                  </span>
                </div>
              );
            })}
            {/* Closing time label anchored cleanly at bottom */}
            <div
              className="absolute bottom-1 left-0 right-0 pr-2 text-right"
              style={{
                opacity: isNowInsideGrid && Math.abs(nowMin - dayEndMin) <= 18 ? 0 : 1,
              }}
            >
              <span
                className={`font-semibold leading-none tracking-[-0.01em] text-[#7A5C6E] tabular-nums whitespace-nowrap ${
                  density === 'dense' ? 'text-[10px]' : 'text-[11px]'
                }`}
              >
                {formatMinutesToSlot(dayEndMin)}
              </span>
            </div>
          </div>

          {/* Staff Columns */}
          {visibleStaff.map((member) => {
            const shiftStartMin = parseTimeToMinutes(member.shiftStart);
            const shiftEndMin = parseTimeToMinutes(member.shiftEnd);
            const colAppts = dayAppointments.filter((a) => isStaffOnAppointment(a, member.id));
            const colBlocks = dayTimeBlocks.filter((b) => b.staffId === member.id);

            return (
              <div
                key={member.id}
                className="relative h-full min-w-0 border-r border-[#F2E9EE] last:border-r-0"
              >
                {/* Clickable & droppable 30-min empty cells */}
                {timeLabels.map((min) => {
                  const topPct = pctOfDay(min);
                  const outsideShift = min < shiftStartMin || min >= shiftEndMin;
                  const isPopoverHere =
                    slotPopover?.staffId === member.id && slotPopover?.startMin === min;
                  const isDropHere =
                    dropTarget?.staffId === member.id && dropTarget?.startMin === min;

                  return (
                    <button
                      key={min}
                      type="button"
                      onClick={() =>
                        setSlotPopover(
                          isPopoverHere ? null : {staffId: member.id, startMin: min}
                        )
                      }
                      onDragOver={(e) => {
                        if (!draggingAptId) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (
                          dropTarget?.staffId !== member.id ||
                          dropTarget?.startMin !== min
                        ) {
                          setDropTarget({staffId: member.id, startMin: min});
                        }
                      }}
                      onDragLeave={() => {
                        if (
                          dropTarget?.staffId === member.id &&
                          dropTarget?.startMin === min
                        ) {
                          setDropTarget(null);
                        }
                      }}
                      onDrop={(e) => {
                        e.preventDefault();
                        const aptId =
                          draggingAptId || e.dataTransfer.getData('text/plain');
                        if (aptId) {
                          onReassignAppointment(
                            aptId,
                            member.id,
                            formatMinutesToSlot(min)
                          );
                        }
                        setDraggingAptId(null);
                        setDropTarget(null);
                      }}
                      style={{
                        top: `${topPct}%`,
                        height: `${rowHeightPct}%`,
                        ...(outsideShift ? HATCH_STYLE : undefined),
                      }}
                      className={`group absolute left-0 right-0 flex items-center border-b px-1 text-left transition-colors cursor-pointer ${
                        min % 60 === 30 ? 'border-[#ECE0E7]' : 'border-dashed border-[#F5EDF2]'
                      } ${
                        isDropHere
                          ? 'bg-[#FFE4EE] ring-2 ring-inset ring-[#B81054]'
                          : isPopoverHere
                            ? 'bg-[#FFF0F6] ring-1 ring-inset ring-[#E31A6D]'
                            : 'hover:bg-[#FFF5F9]'
                      }`}
                    >
                      <span
                        className={`truncate text-[9px] font-semibold leading-none text-[#B81054] ${
                          isDropHere ? 'inline font-bold' : 'hidden group-hover:inline'
                        }`}
                      >
                        {isDropHere
                          ? formatMinutesToSlot(min)
                          : `+ ${formatMinutesToSlot(min)}`}
                      </span>
                    </button>
                  );
                })}

                {/* Instant Popover right on clicked cell */}
                {slotPopover?.staffId === member.id && (
                  <div
                    style={{
                      top: `${Math.min(Math.max(2, pctOfDay(slotPopover.startMin) + 3), 76)}%`,
                    }}
                    className="absolute left-1 z-30 w-40 rounded-2xl border border-[#EFE2EA] bg-white p-1.5 shadow-2xl"
                  >
                    <button
                      type="button"
                      onClick={() => openNewDrawer(slotPopover.startMin, member.id)}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-semibold text-[#1E0815] hover:bg-[#FFF3F8] cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5 text-[#B81054]" />
                      <span>Add booking</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleAddTimeBlock(member.id, slotPopover.startMin)}
                      className="flex w-full items-center gap-2 rounded-xl px-2.5 py-2 text-xs font-medium text-[#5E3A50] hover:bg-[#FAF6F8] cursor-pointer"
                    >
                      <Clock className="h-3.5 w-3.5 text-[#8A7080]" />
                      <span>Time off</span>
                    </button>
                  </div>
                )}

                {/* Blocked Time-Off Cards */}
                {colBlocks.map((blk) => {
                  const topPct = Math.max(0, pctOfDay(blk.startMin));
                  const heightPct = Math.max(3.6, (blk.durationMin / totalMinutes) * 100);
                  return (
                    <div
                      key={blk.id}
                      style={{
                        top: `calc(${topPct}% + 1px)`,
                        height: `calc(${heightPct}% - 2px)`,
                        ...HATCH_STYLE,
                      }}
                      className="absolute left-1 right-1 z-10 flex items-center justify-between gap-1 overflow-hidden rounded-lg border border-[#DED4DC] bg-[#F5F1F4]/95 px-1.5 text-[10px] font-medium text-[#6C5363]"
                    >
                      <span className="truncate">{blk.label}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setTimeBlocks((prev) => prev.filter((b) => b.id !== blk.id))
                        }
                        aria-label="Remove time off"
                        className="shrink-0 text-[#8A7080] hover:text-[#B81054] cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}

                {/* Appointment Blocks — shown on EVERY assigned expert's column */}
                {colAppts.map((apt) => {
                  const startMin = parseTimeToMinutes(apt.timeSlot);
                  const topPct = Math.max(0, Math.min(95, pctOfDay(startMin)));
                  const rawHeightPct = (apt.durationMin / totalMinutes) * 100;
                  const heightPct = Math.max(4.4, Math.min(100 - topPct, rawHeightPct));
                  const isPaid = apt.status === 'completed';
                  const isDragging = draggingAptId === apt.id;
                  const team = getEffectiveExpertsForAppointment(apt, staff);
                  const memberEntry = team.find((e) => e.staffId === member.id);
                  const isCoExpert = team.length > 1 && apt.assignedStaffId !== member.id;
                  const consentRec = findConsentForAppointment(apt);
                  const showSubline = density !== 'dense' && heightPct >= 6.8;
                  const showFooter = density === 'comfortable' && heightPct >= 10.5;

                  return (
                    <button
                      key={`${apt.id}-${member.id}`}
                      type="button"
                      draggable={!isPaid && !isCoExpert}
                      onDragStart={(e) => {
                        setSlotPopover(null);
                        setDraggingAptId(apt.id);
                        e.dataTransfer.setData('text/plain', apt.id);
                        e.dataTransfer.effectAllowed = 'move';
                      }}
                      onDragEnd={() => {
                        setDraggingAptId(null);
                        setDropTarget(null);
                      }}
                      onClick={() => {
                        setSlotPopover(null);
                        setDrawer({mode: 'detail', appointmentId: apt.id});
                      }}
                      title={`${apt.customerName} · ${apt.serviceName} (${apt.durationMin}m) · ${
                        consentRec ? 'Consent Signed' : 'Consent Pending'
                      } · ${statusLabel(apt.status)}`}
                      style={{
                        top: `calc(${topPct}% + 1.5px)`,
                        height: `calc(${heightPct}% - 3px)`,
                      }}
                      className={`absolute z-20 flex flex-col justify-between overflow-hidden rounded-xl border text-left shadow-[0_3px_10px_-5px_rgba(35,4,24,0.28)] transition-all hover:z-30 hover:shadow-[0_10px_20px_-8px_rgba(35,4,24,0.3)] hover:-translate-y-[0.5px] ${
                        density === 'dense'
                          ? 'left-0.5 right-0.5 border-l-[3px] px-1 py-0.5'
                          : density === 'compact'
                            ? 'left-0.5 right-0.5 border-l-[3px] px-1.5 py-1'
                            : 'left-1.5 right-1.5 border-l-[4px] px-2.5 py-1.5'
                      } ${isPaid || isCoExpert ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'} ${
                        isCoExpert ? 'border-dashed opacity-95' : ''
                      } ${
                        isDragging ? 'opacity-45 ring-2 ring-[#B81054]' : ''
                      } ${statusColors(apt.status)}`}
                    >
                      <div className="flex min-w-0 items-start justify-between gap-1">
                        <div className="min-w-0">
                          <p
                            className={`truncate font-bold leading-tight ${
                              density === 'dense'
                                ? 'text-[9px]'
                                : density === 'compact'
                                  ? 'text-[10px]'
                                  : 'text-[11px]'
                            }`}
                          >
                            {apt.customerName}
                            {team.length > 1 && (
                              <span
                                className={`ml-1 rounded px-1 py-0.2 font-mono text-[8px] font-extrabold ${
                                  isPaid ? 'bg-white/25 text-white' : 'bg-[#A80D47]/12 text-[#A80D47]'
                                }`}
                              >
                                {isCoExpert ? `CO ${memberEntry?.fractionLabel || ''}` : `${team.length}x`}
                              </span>
                            )}
                          </p>
                          {showSubline && (
                            <p
                              className={`truncate leading-tight ${
                                density === 'compact' ? 'text-[9px]' : 'text-[10px]'
                              } ${isPaid ? 'text-white/90' : 'opacity-80'}`}
                            >
                              {isCoExpert && memberEntry?.roleLabel
                                ? `${memberEntry.roleLabel} (w/ ${apt.assignedStaffName.split(' ')[0]})`
                                : apt.serviceName}
                            </p>
                          )}
                        </div>
                        {density === 'comfortable' && (
                          <div className="flex items-center gap-0.5 shrink-0">
                            {consentRec ? (
                              <span
                                title={
                                  hasAllergyAlert(consentRec)
                                    ? `Consent signed · Allergy alert: ${consentRec.allergies}`
                                    : 'Consent signed & printable'
                                }
                                className={`flex h-4 w-4 items-center justify-center rounded-full ${
                                  isPaid
                                    ? 'bg-white/25 text-white'
                                    : hasAllergyAlert(consentRec)
                                      ? 'bg-[#A80D47] text-white'
                                      : 'bg-emerald-100 text-emerald-700'
                                }`}
                              >
                                {hasAllergyAlert(consentRec) ? (
                                  <AlertTriangle className="h-2.5 w-2.5" />
                                ) : (
                                  <ShieldCheck className="h-2.5 w-2.5" />
                                )}
                              </span>
                            ) : !isPaid ? (
                              <span
                                title="Consent not signed yet"
                                className="flex h-4 w-4 items-center justify-center rounded-full bg-amber-100 text-amber-700"
                              >
                                <ShieldAlert className="h-2.5 w-2.5" />
                              </span>
                            ) : null}
                            {isPaid ? (
                              <CheckCircle2 className="h-3 w-3 shrink-0 text-white" />
                            ) : !isCoExpert ? (
                              <GripVertical className="h-3 w-3 shrink-0 opacity-35" />
                            ) : null}
                          </div>
                        )}
                      </div>

                      {showFooter && (
                        <div
                          className={`flex items-center justify-between text-[9px] font-semibold leading-none tabular-nums ${
                            isPaid ? 'text-white/90' : 'opacity-80'
                          }`}
                        >
                          <span>{apt.timeSlot}</span>
                          <span>
                            {team.length > 1 && memberEntry
                              ? `${memberEntry.fractionLabel} · ${formatNpr(memberEntry.shareAmountNpr || 0)}`
                              : isPaid
                                ? formatNpr(apt.totalNpr)
                                : statusLabel(apt.status)}
                          </span>
                        </div>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          })}

          {/* Unclipped Live Red Current-Time Line */}
          {isViewingToday && (
            <div
              style={
                isNowBeforeOpen
                  ? {top: '12px'}
                  : isNowAfterClose
                    ? {bottom: '12px'}
                    : {top: `clamp(14px, ${nowTopPct}%, calc(100% - 14px))`}
              }
              className={`pointer-events-none absolute left-0 right-0 z-30 flex items-center ${
                isNowAfterClose ? 'translate-y-1/2' : '-translate-y-1/2'
              }`}
              aria-label={`Current time ${formatMinutesToSlot(nowMin)}`}
            >
              <div
                style={{width: `${timeColPx}px`}}
                className="flex shrink-0 items-center justify-end pr-1.5"
              >
                <span className="rounded-md bg-[#DC2626] px-1.5 py-1 text-[10px] font-bold leading-none text-white shadow-[0_2px_8px_rgba(220,38,38,0.4)] tabular-nums whitespace-nowrap">
                  {formatMinutesToSlot(nowMin)}
                </span>
              </div>
              <span className="relative -ml-1.5 h-3 w-3 shrink-0 rounded-full bg-[#DC2626] ring-2 ring-white shadow-[0_0_0_3px_rgba(220,38,38,0.2)]" />
              <div className="relative h-[2px] flex-1 bg-[#DC2626] shadow-[0_0_6px_rgba(220,38,38,0.35)]">
                {(isNowBeforeOpen || isNowAfterClose) && (
                  <span className="absolute right-2 -top-[18px] rounded-md bg-[#FEF2F2] border border-[#FCA5A5] px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider text-[#B91C1C] shadow-sm whitespace-nowrap">
                    {isNowBeforeOpen
                      ? `Opens ${formatMinutesToSlot(dayStartMin)}`
                      : `Closed ${formatMinutesToSlot(dayEndMin)}`}
                  </span>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Clean Agenda Timeline (touch-friendly for iPhone & Android) */}
      <div className="space-y-3 md:hidden">
        <div className="flex gap-2 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setStaffFilter('all')}
            className={`shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-semibold cursor-pointer ${
              staffFilter === 'all'
                ? 'border-[#B81054] bg-[#B81054] text-white'
                : 'border-[#E8DCE4] bg-white text-[#5E3A50]'
            }`}
          >
            All ({dayAppointments.length})
          </button>
          {staff.map((m) => (
            <button
              key={m.id}
              type="button"
              onClick={() => {
                setStaffFilter(m.id);
                setMobileStaffId(m.id);
              }}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold cursor-pointer ${
                staffFilter === m.id
                  ? 'border-[#B81054] bg-[#B81054] text-white'
                  : 'border-[#E8DCE4] bg-white text-[#5E3A50]'
              }`}
            >
              <span>{m.name.split(' ')[0]}</span>
            </button>
          ))}
        </div>

        <div className="space-y-2.5">
          {mobileAppointments.map((apt) => {
            const isPaid = apt.status === 'completed';
            return (
              <button
                key={apt.id}
                type="button"
                onClick={() => setDrawer({mode: 'detail', appointmentId: apt.id})}
                className={`flex w-full items-center justify-between gap-3 rounded-2xl border border-l-[4px] p-3.5 text-left shadow-sm cursor-pointer ${statusColors(
                  apt.status
                )}`}
              >
                <div className="min-w-0">
                  <p className={`text-xs font-bold tabular-nums ${isPaid ? 'text-white/90' : 'opacity-75'}`}>
                    {apt.timeSlot} ·{' '}
                    {(() => {
                      const team = getEffectiveExpertsForAppointment(apt, staff);
                      return team.length > 1
                        ? `${team.length} experts (${formatSplitCompact(team)})`
                        : apt.assignedStaffName.split(' ')[0];
                    })()}
                  </p>
                  <p className="mt-0.5 truncate text-sm font-bold">{apt.customerName}</p>
                  <p className={`truncate text-xs ${isPaid ? 'text-white/90' : 'opacity-80'}`}>
                    {apt.serviceName}
                  </p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-xs font-extrabold tabular-nums">{formatNpr(apt.totalNpr)}</p>
                  <p className="mt-0.5 inline-flex items-center gap-1 text-[10px] font-bold uppercase tracking-wide">
                    {isPaid && <CheckCircle2 className="h-3 w-3" />}
                    {statusLabel(apt.status)}
                  </p>
                </div>
              </button>
            );
          })}

          {mobileAppointments.length === 0 && (
            <div className="rounded-2xl border border-dashed border-[#E5D3DE] bg-white p-8 text-center">
              <ColorIcon name="calendar" size={36} className="mx-auto" />
              <p className="mt-3 text-sm font-bold text-[#1E0815]">No bookings on this day</p>
              <button
                type="button"
                onClick={() => openNewDrawer(11 * 60)}
                className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#B81054] px-4 text-xs font-bold text-white cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                <span>Add appointment</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Unified Right-Side Slide-Over Drawer (New / Detail / Inline Checkout) */}
      {drawer.mode !== 'closed' && (
        <div className="fixed inset-0 z-50 flex justify-end bg-[#1D0814]/35 backdrop-blur-[2px]">
          <button
            type="button"
            aria-label="Close panel"
            onClick={() => setDrawer({mode: 'closed'})}
            className="hidden flex-1 cursor-default sm:block"
          />

          <aside className="flex h-full w-full max-w-[430px] flex-col bg-white shadow-2xl">
            {/* Drawer Header */}
            <div className="flex items-center justify-between border-b border-[#EFE2EA] px-5 py-4">
              <button
                type="button"
                onClick={() => {
                  if (drawer.mode === 'checkout' && activeAppointment) {
                    setDrawer({mode: 'detail', appointmentId: activeAppointment.id});
                  } else {
                    setDrawer({mode: 'closed'});
                  }
                }}
                aria-label="Close drawer"
                className="flex h-9 w-9 items-center justify-center rounded-full text-[#5E3A50] hover:bg-[#FAF6F8] cursor-pointer"
              >
                {drawer.mode === 'checkout' ? (
                  <ChevronLeft className="h-5 w-5" />
                ) : (
                  <X className="h-5 w-5" />
                )}
              </button>
              <h2 className="font-display text-base font-bold text-[#1E0815]">
                {drawer.mode === 'new' && 'New appointment'}
                {drawer.mode === 'detail' && 'Appointment'}
                {drawer.mode === 'checkout' && 'Checkout & IRD Bill'}
              </h2>
              <div className="w-9" />
            </div>

            {/* MODE 1: NEW APPOINTMENT (1-drawer creation!) */}
            {drawer.mode === 'new' && (
              <>
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                  {/* Date & Time row */}
                  <div className="flex items-center justify-between rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] px-4 py-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8A7080]">
                        Date & time
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-[#1E0815]">
                        {formatDateDrawer(selectedDate)}, {drawerSlotLabel}
                      </p>
                    </div>
                    <select
                      value={drawer.startMin}
                      onChange={(e) =>
                        setDrawer({...drawer, startMin: Number(e.target.value)})
                      }
                      className="rounded-lg border border-[#E8DCE4] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#3C2232]"
                    >
                      {timeLabels.map((m) => (
                        <option key={m} value={m}>
                          {formatMinutesToSlot(m)}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Client quick select or inline walk-in */}
                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <label className="text-xs font-bold text-[#1E0815]">Client</label>
                      <span className="inline-flex items-center gap-1 text-[11px] text-[#7A5C6E]">
                        <UserPlus className="h-3 w-3" />
                        Auto-saved to CRM
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        placeholder="Client name"
                        className="min-h-[40px] rounded-xl border border-[#E5D8E0] px-3 text-xs text-[#1E0815] focus:border-[#B81054] focus:outline-none"
                      />
                      <input
                        type="tel"
                        value={customerPhone}
                        onChange={(e) => setCustomerPhone(e.target.value)}
                        placeholder="98XXXXXXXX"
                        className="min-h-[40px] rounded-xl border border-[#E5D8E0] px-3 text-xs text-[#1E0815] focus:border-[#B81054] focus:outline-none"
                      />
                    </div>
                    {clients.length > 0 && (
                      <div className="flex gap-1.5 overflow-x-auto pb-0.5">
                        {clients.slice(0, 4).map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            onClick={() => {
                              setCustomerName(c.name);
                              setCustomerPhone(c.phone);
                            }}
                            className="shrink-0 rounded-full border border-[#EFE2EA] bg-[#FCF9FB] px-2.5 py-1 text-[11px] font-semibold text-[#5E3A50] hover:border-[#E5B8CB] hover:bg-[#FFF5F9] cursor-pointer"
                          >
                            {c.name.split(' ')[0]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Services single-tap selection */}
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#1E0815]">Service</p>
                    <div className="grid grid-cols-1 gap-2">
                      {services.map((srv) => {
                        const active = srv.id === selectedServiceId;
                        return (
                          <button
                            key={srv.id}
                            type="button"
                            onClick={() => setSelectedServiceId(srv.id)}
                            className={`flex items-center justify-between rounded-2xl border px-3.5 py-2.5 text-left transition-all cursor-pointer ${
                              active
                                ? 'border-[#B81054] bg-[#FFF4F8] shadow-sm'
                                : 'border-[#EFE2EA] bg-white hover:border-[#E5C5D4]'
                            }`}
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#1E0815]">
                                {srv.name}
                              </p>
                              <p className="text-[11px] text-[#7A5C6E]">
                                {srv.durationMin} min · {srv.categoryLabel}
                              </p>
                            </div>
                            <span className="shrink-0 font-display text-xs font-extrabold text-[#1E0815] tabular-nums">
                              {formatNpr(srv.priceNpr)}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Multi-Expert Team & Revenue Split Picker */}
                  <MultiExpertSplitEditor
                    staff={staff}
                    totalAmountNpr={selectedService.priceNpr}
                    assignedExperts={effectiveNewExperts.experts}
                    splitRuleId={effectiveNewExperts.splitRuleId}
                    splitRules={splitRules}
                    autoEqualForJuniors={autoEqualForJuniors}
                    compact
                    onChange={(next) => setNewBookingExperts(next)}
                  />

                  {/* Client Consent & Waiver Control */}
                  <div className="rounded-2xl border border-[#F0D2DF] bg-[#FFF7FA] p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#FCE6F0] text-[#A80D47]">
                          <FileSignature className="h-4 w-4" />
                        </div>
                        <div>
                          <p className="text-xs font-bold text-[#230418]">
                            Client consent &amp; health waiver
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#6E4A5D]">
                            {matchedNewGuestConsent
                              ? `Returning guest — signed on file (visit #${matchedNewGuestConsent.visitCount}). Will pre-fill for quick update.`
                              : 'Capture signature & print A4 certificate right after saving.'}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setOpenConsentAfterSave((v) => !v)}
                        className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          openConsentAfterSave
                            ? 'bg-[#A80D47] text-white'
                            : 'bg-white text-[#6E4A5D] ring-1 ring-[#E2C8D5]'
                        }`}
                      >
                        {openConsentAfterSave ? 'Open after save' : 'Later'}
                      </button>
                    </div>
                    {matchedNewGuestConsent && hasAllergyAlert(matchedNewGuestConsent) && (
                      <div className="flex items-center gap-1.5 rounded-xl bg-[#FFF0F4] border border-[#F0B9CC] px-2.5 py-1.5 text-[11px] font-semibold text-[#A80D47]">
                        <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                        <span>Allergy on file: {matchedNewGuestConsent.allergies}</span>
                      </div>
                    )}
                  </div>

                  {/* Payment & No-Show eSewa QR Protection */}
                  <div className="rounded-2xl border border-[#DBEAFE] bg-[#F0F7FF] p-3.5">
                    <div className="flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5">
                        <ColorIcon name="qr" size={24} className="mt-0.5" />
                        <div>
                          <p className="text-xs font-bold text-[#1E3A8A]">
                            eSewa QR advance deposit
                          </p>
                          <p className="mt-0.5 text-[11px] text-[#3B5998]">
                            Require 10–20% advance for online holds to stop no-shows.
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setBookingSource((s) => (s === 'online' ? 'walk_in' : 'online'))
                        }
                        className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-bold transition-colors cursor-pointer ${
                          bookingSource === 'online'
                            ? 'bg-[#2563EB] text-white'
                            : 'bg-white text-[#1E3A8A] ring-1 ring-[#BFDBFE]'
                        }`}
                      >
                        {bookingSource === 'online' ? 'On' : 'Walk-in'}
                      </button>
                    </div>
                    {bookingSource === 'online' && (
                      <div className="mt-3 flex items-center justify-between border-t border-[#DBEAFE] pt-2.5">
                        <div className="flex gap-1.5">
                          {([10, 15, 20] as AdvancePercent[]).map((p) => (
                            <button
                              key={p}
                              type="button"
                              onClick={() => setAdvancePercent(p)}
                              className={`rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer ${
                                advancePercent === p
                                  ? 'bg-[#1E3A8A] text-white'
                                  : 'bg-white text-[#1E3A8A]'
                              }`}
                            >
                              {p}%
                            </button>
                          ))}
                        </div>
                        <span className="text-xs font-extrabold text-[#1E3A8A] tabular-nums">
                          Hold: {formatNpr(previewAdvance)}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Sticky Footer */}
                <div className="border-t border-[#EFE2EA] bg-white px-5 py-4">
                  <div className="mb-3 flex items-center justify-between text-sm">
                    <span className="font-medium text-[#6C5363]">Total</span>
                    <span className="font-display text-lg font-extrabold text-[#1E0815] tabular-nums">
                      {formatNpr(selectedService.priceNpr)}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleConfirmNewBooking}
                    className="min-h-[48px] w-full rounded-2xl bg-[#B81054] text-sm font-bold text-white shadow-[0_10px_22px_-8px_rgba(184,16,84,0.65)] hover:bg-[#9D0C47] transition-colors cursor-pointer"
                  >
                    {bookingSource === 'online'
                      ? `Confirm & collect ${formatNpr(previewAdvance)} QR`
                      : openConsentAfterSave
                        ? 'Save walk-in & open consent form'
                        : 'Confirm booking'}
                  </button>
                </div>
              </>
            )}

            {/* MODE 2: APPOINTMENT DETAIL */}
            {drawer.mode === 'detail' && activeAppointment && (
              <>
                <div className="flex-1 space-y-5 overflow-y-auto px-5 py-5">
                  <div className="flex items-center justify-between rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] px-4 py-3">
                    <div>
                      <p className="text-sm font-bold text-[#1E0815]">
                        {formatDateDrawer(activeAppointment.dateISO)}, {activeAppointment.timeSlot}
                      </p>
                      <p className="text-[11px] text-[#7A5C6E]">
                        Ref {activeAppointment.referenceCode}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-1 text-[11px] font-bold ${statusColors(
                        activeAppointment.status
                      )}`}
                    >
                      {statusLabel(activeAppointment.status)}
                    </span>
                  </div>

                  {/* Client */}
                  <div className="flex items-center gap-3 rounded-2xl border border-[#EFE2EA] px-4 py-3">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[#EFE9F4] font-display text-sm font-bold text-[#4F2A6B]">
                      {activeAppointment.customerName
                        .split(' ')
                        .map((n) => n[0])
                        .join('')
                        .slice(0, 2)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-[#1E0815]">
                        {activeAppointment.customerName}
                      </p>
                      <p className="text-xs text-[#7A5C6E] tabular-nums">
                        {activeAppointment.customerPhone}
                      </p>
                    </div>
                  </div>

                  {/* Service & Multi-Expert Team Assignment */}
                  <div className="space-y-3 rounded-2xl border border-[#EFE2EA] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-[#1E0815]">
                          {activeAppointment.serviceName}
                        </p>
                        <p className="text-[11px] text-[#7A5C6E]">
                          {activeAppointment.durationMin} min ·{' '}
                          {activeAppointment.splitRuleLabel || 'Solo (100%)'}
                        </p>
                      </div>
                      <span className="font-display text-sm font-extrabold text-[#1E0815] tabular-nums">
                        {formatNpr(activeAppointment.totalNpr)}
                      </span>
                    </div>

                    {activeAppointment.status !== 'completed' && onUpdateAppointmentExperts ? (
                      <MultiExpertSplitEditor
                        staff={staff}
                        totalAmountNpr={activeAppointment.totalNpr}
                        assignedExperts={getEffectiveExpertsForAppointment(activeAppointment, staff)}
                        splitRuleId={activeAppointment.splitRuleId || 'solo'}
                        splitRules={splitRules}
                        autoEqualForJuniors={autoEqualForJuniors}
                        compact
                        onChange={(next) =>
                          onUpdateAppointmentExperts(
                            activeAppointment.id,
                            next.experts,
                            next.splitRuleId,
                            next.splitRuleLabel
                          )
                        }
                      />
                    ) : (
                      <div className="space-y-1.5 border-t border-[#F0E6EC] pt-2.5">
                        {getEffectiveExpertsForAppointment(activeAppointment, staff).map((exp) => (
                          <div
                            key={exp.staffId}
                            className="flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-bold text-[#1E0815]">{exp.staffName}</span>
                              <span className="ml-1.5 text-[11px] text-[#7A5C6E]">
                                {exp.roleLabel}
                              </span>
                            </div>
                            <span className="shrink-0 font-mono text-[11px] font-bold text-[#A80D47] tabular-nums">
                              {exp.fractionLabel} · {formatNpr(exp.shareAmountNpr || 0)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Payment summary */}
                  <div className="space-y-2 rounded-2xl border border-[#EFE2EA] p-4 text-xs">
                    <div className="flex justify-between">
                      <span className="text-[#7A5C6E]">Service price</span>
                      <span className="font-semibold text-[#1E0815] tabular-nums">
                        {formatNpr(activeAppointment.totalNpr)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#7A5C6E]">Advance paid</span>
                      <span className="font-bold text-[#059669] tabular-nums">
                        {formatNpr(activeAppointment.advancePaidNpr)}
                      </span>
                    </div>
                    <div className="flex justify-between border-t border-[#F0E6EC] pt-2 text-sm">
                      <span className="font-bold text-[#1E0815]">Remaining</span>
                      <span className="font-display font-extrabold text-[#1E0815] tabular-nums">
                        {formatNpr(
                          activeAppointment.status === 'completed'
                            ? 0
                            : activeAppointment.balanceDueNpr
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Client Consent Status & Instant Print / Sign */}
                  {(() => {
                    const signedRec = findConsentForAppointment(activeAppointment);
                    if (signedRec) {
                      const alert = hasAllergyAlert(signedRec);
                      return (
                        <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <ShieldCheck className="h-4 w-4 text-emerald-700 shrink-0" />
                              <div>
                                <p className="text-xs font-bold text-emerald-950">
                                  Consent signed &amp; on file
                                </p>
                                <p className="text-[11px] text-emerald-800">
                                  Visit #{signedRec.visitCount} · Signed{' '}
                                  {new Date(signedRec.signedAt).toLocaleDateString('en-US', {
                                    month: 'short',
                                    day: 'numeric',
                                  })}
                                </p>
                              </div>
                            </div>
                            {alert && (
                              <span className="inline-flex items-center gap-1 rounded-full bg-[#A80D47] px-2 py-0.5 text-[10px] font-bold text-white">
                                <AlertTriangle className="h-3 w-3" />
                                Allergy
                              </span>
                            )}
                          </div>
                          {alert && (
                            <p className="rounded-xl bg-white/80 border border-[#F0B9CC] px-2.5 py-1.5 text-[11px] font-semibold text-[#A80D47]">
                              Reported allergies: {signedRec.allergies}
                            </p>
                          )}
                          <div className="grid grid-cols-2 gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => onViewConsent?.(signedRec)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-emerald-300 bg-white px-3 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-50 cursor-pointer"
                            >
                              <Eye className="h-3.5 w-3.5" />
                              View A4
                            </button>
                            <button
                              type="button"
                              onClick={() => onPrintConsent?.(signedRec)}
                              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800 cursor-pointer"
                            >
                              <Printer className="h-3.5 w-3.5" />
                              Print Copy
                            </button>
                          </div>
                        </div>
                      );
                    }
                    return (
                      <div className="rounded-2xl border border-[#F0C9D9] bg-[#FFF6FA] p-4 flex items-center justify-between gap-3">
                        <div className="flex items-start gap-2.5">
                          <ShieldAlert className="h-4 w-4 text-[#A80D47] mt-0.5 shrink-0" />
                          <div>
                            <p className="text-xs font-bold text-[#230418]">Consent not signed yet</p>
                            <p className="text-[11px] text-[#6E4A5D]">
                              Complete waiver &amp; print customer copy at check-in.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            onOpenConsentCheckin?.(activeAppointment.id);
                            setDrawer({mode: 'closed'});
                          }}
                          className="shrink-0 rounded-xl bg-[#A80D47] px-3 py-2 text-xs font-bold text-white hover:bg-[#890939] cursor-pointer"
                        >
                          Sign Consent
                        </button>
                      </div>
                    );
                  })()}

                  {activeAppointment.status === 'awaiting_advance' && (
                    <button
                      type="button"
                      onClick={() => onOpenEsewaModal(activeAppointment.id)}
                      className="flex w-full items-center gap-3 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF] p-4 text-left hover:bg-[#E0EEFF] transition-colors cursor-pointer"
                    >
                      <ColorIcon name="qr" size={26} />
                      <div>
                        <p className="text-xs font-bold text-[#1E3A8A]">
                          Collect {activeAppointment.advancePercent}% eSewa QR advance
                        </p>
                        <p className="text-[11px] text-[#3B5998]">
                          Tap to show QR &amp; lock this slot ({formatNpr(activeAppointment.advanceRequiredNpr)})
                        </p>
                      </div>
                    </button>
                  )}
                </div>

                {/* Sticky Action Button */}
                <div className="border-t border-[#EFE2EA] bg-white px-5 py-4">
                  {activeAppointment.status === 'completed' && activeAppointment.invoiceId ? (
                    <button
                      type="button"
                      onClick={() => {
                        onViewInvoice(activeAppointment.invoiceId!);
                        setDrawer({mode: 'closed'});
                      }}
                      className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-[#E5D8E0] bg-[#FCF9FB] text-sm font-bold text-[#1E0815] hover:bg-[#F5EDF2] cursor-pointer"
                    >
                      <ColorIcon name="invoice" size={20} />
                      <span>View IRD Tax Invoice</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openCheckoutDrawer(activeAppointment.id)}
                      className="min-h-[48px] w-full rounded-2xl bg-[#B81054] text-sm font-bold text-white shadow-[0_10px_22px_-8px_rgba(184,16,84,0.65)] hover:bg-[#9D0C47] transition-colors cursor-pointer"
                    >
                      Checkout
                    </button>
                  )}
                </div>
              </>
            )}

            {/* MODE 3: INLINE CHECKOUT & IRD BILL (ZERO PAGE JUMPS!) */}
            {drawer.mode === 'checkout' && activeAppointment && checkoutCalc && (
              <>
                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4">
                  {/* Line Items */}
                  <div className="space-y-2 rounded-2xl border border-[#EFE2EA] p-3.5">
                    {checkoutCalc.lines.map((line) => (
                      <div key={line.id} className="flex items-center justify-between text-xs">
                        <span className="truncate font-medium text-[#1E0815]">
                          {line.qty > 1 ? `${line.qty}× ` : ''}
                          {line.name}
                        </span>
                        <span className="shrink-0 font-bold text-[#1E0815] tabular-nums">
                          {formatNpr(line.lineTotalNpr)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Quick Retail Add-Ons */}
                  <div>
                    <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#7A5C6E]">
                      <ShoppingBag className="h-3.5 w-3.5" />
                      Add retail product
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {retailItems.map((item) => {
                        const qty = retailCart[item.id] || 0;
                        return (
                          <div
                            key={item.id}
                            className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold ${
                              qty > 0
                                ? 'border-[#B81054] bg-[#FFF2F7] text-[#A80D47]'
                                : 'border-[#E8DCE4] bg-white text-[#5E3A50]'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={() =>
                                setRetailCart((prev) => ({
                                  ...prev,
                                  [item.id]: Math.min(item.stockQty, (prev[item.id] || 0) + 1),
                                }))
                              }
                              className="cursor-pointer"
                            >
                              + {item.name.split(' ').slice(0, 2).join(' ')} (
                              {formatNpr(item.retailPriceNpr || 0)})
                            </button>
                            {qty > 0 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setRetailCart((prev) => ({
                                    ...prev,
                                    [item.id]: Math.max(0, (prev[item.id] || 0) - 1),
                                  }))
                                }
                                aria-label="Decrease retail quantity"
                                className="rounded-full bg-[#B81054] p-0.5 text-white cursor-pointer"
                              >
                                <Minus className="h-2.5 w-2.5" />
                              </button>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>

                  {/* Role-Limited Discount Box */}
                  <div className="rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-3.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-xs font-bold text-[#1E0815]">
                        Discount ({permission.label} max{' '}
                        {discountMode === 'percent'
                          ? `${permission.maxDiscountPercent}%`
                          : formatNpr(permission.maxDiscountAmount)}
                        )
                      </label>
                      <div className="inline-flex rounded-lg border border-[#E5D8E0] bg-white p-0.5">
                        {(['percent', 'amount'] as DiscountMode[]).map((m) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => {
                              setDiscountMode(m);
                              setDiscountInput('');
                            }}
                            className={`rounded-md px-2 py-0.5 text-[11px] font-bold cursor-pointer ${
                              discountMode === m
                                ? 'bg-[#B81054] text-white'
                                : 'text-[#6C5363]'
                            }`}
                          >
                            {m === 'percent' ? '%' : 'Rs'}
                          </button>
                        ))}
                      </div>
                    </div>
                    <input
                      type="number"
                      min="0"
                      value={discountInput}
                      onChange={(e) => setDiscountInput(e.target.value)}
                      placeholder={discountMode === 'percent' ? 'e.g. 10' : 'e.g. 200'}
                      className="mt-2 min-h-[38px] w-full rounded-xl border border-[#E5D8E0] bg-white px-3 text-xs font-semibold text-[#1E0815] focus:border-[#B81054] focus:outline-none"
                    />
                    {checkoutCalc.exceedsLimit && (
                      <p className="mt-1 text-[11px] font-semibold text-[#B81054]">
                        Capped at {permission.label} limit.
                      </p>
                    )}
                  </div>

                  {/* Payment Method */}
                  <div>
                    <p className="mb-2 text-xs font-bold text-[#1E0815]">Payment method</p>
                    <div className="grid grid-cols-2 gap-2">
                      {(['eSewa', 'Fonepay QR', 'Cash', 'Card'] as PaymentMethod[]).map((pm) => (
                        <button
                          key={pm}
                          type="button"
                          onClick={() => setPaymentMethod(pm)}
                          className={`min-h-[38px] rounded-xl border text-xs font-bold transition-colors cursor-pointer ${
                            paymentMethod === pm
                              ? 'border-[#B81054] bg-[#FFF2F7] text-[#A80D47]'
                              : 'border-[#E8DCE4] bg-white text-[#5E3A50]'
                          }`}
                        >
                          {pm}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Optional Buyer PAN */}
                  <input
                    type="text"
                    value={buyerPan}
                    onChange={(e) => setBuyerPan(e.target.value)}
                    placeholder="Optional buyer PAN (for IRD VAT invoice)"
                    className="min-h-[38px] w-full rounded-xl border border-[#E5D8E0] px-3 text-xs text-[#1E0815] focus:border-[#B81054] focus:outline-none"
                  />

                  {/* Tax Summary */}
                  <div className="space-y-1.5 rounded-2xl border border-[#EFE2EA] p-4 text-xs">
                    <div className="flex justify-between text-[#6C5363]">
                      <span>Subtotal</span>
                      <span className="tabular-nums">{formatNpr(checkoutCalc.grossSubtotalNpr)}</span>
                    </div>
                    {checkoutCalc.discountNpr > 0 && (
                      <div className="flex justify-between text-[#059669]">
                        <span>Discount</span>
                        <span className="tabular-nums">− {formatNpr(checkoutCalc.discountNpr)}</span>
                      </div>
                    )}
                    <div className="flex justify-between text-[#6C5363]">
                      <span>VAT (13%)</span>
                      <span className="tabular-nums">{formatNpr(checkoutCalc.vatAmountNpr)}</span>
                    </div>
                    <div className="flex justify-between font-bold text-[#1E0815]">
                      <span>Grand total</span>
                      <span className="tabular-nums">{formatNpr(checkoutCalc.grandTotalNpr)}</span>
                    </div>
                    {checkoutCalc.advanceDeductedNpr > 0 && (
                      <div className="flex justify-between text-[#2563EB]">
                        <span>eSewa advance deducted</span>
                        <span className="tabular-nums">
                          − {formatNpr(checkoutCalc.advanceDeductedNpr)}
                        </span>
                      </div>
                    )}
                    <div className="flex justify-between border-t border-[#F0E6EC] pt-2 text-base font-extrabold text-[#1E0815]">
                      <span>Collect now</span>
                      <span className="tabular-nums">
                        {formatNpr(checkoutCalc.netPaidAtCheckoutNpr)}
                      </span>
                    </div>
                  </div>

                  {/* Quick Inline Expert Split Summary / Editor */}
                  {onUpdateAppointmentExperts && (
                    <MultiExpertSplitEditor
                      staff={staff}
                      totalAmountNpr={activeAppointment.totalNpr}
                      assignedExperts={getEffectiveExpertsForAppointment(activeAppointment, staff)}
                      splitRuleId={activeAppointment.splitRuleId || 'solo'}
                      splitRules={splitRules}
                      autoEqualForJuniors={autoEqualForJuniors}
                      compact
                      onChange={(next) =>
                        onUpdateAppointmentExperts(
                          activeAppointment.id,
                          next.experts,
                          next.splitRuleId,
                          next.splitRuleLabel
                        )
                      }
                    />
                  )}
                </div>

                {/* Sticky Pay Button */}
                <div className="border-t border-[#EFE2EA] bg-white px-5 py-4">
                  <button
                    type="button"
                    onClick={handleFinishCheckout}
                    className="min-h-[48px] w-full rounded-2xl bg-[#B81054] text-sm font-bold text-white shadow-[0_10px_22px_-8px_rgba(184,16,84,0.65)] hover:bg-[#9D0C47] transition-colors cursor-pointer"
                  >
                    Pay {formatNpr(checkoutCalc.netPaidAtCheckoutNpr)} & Issue IRD Bill
                  </button>
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
