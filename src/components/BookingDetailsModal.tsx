import React, {useEffect, useMemo, useState} from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Home,
  MapPin,
  Phone,
  ShieldCheck,
  Star,
  Store,
  Users,
  X,
} from 'lucide-react';
import {Appointment} from '../types';
import {TIME_SLOTS, formatNpr, generateUpcomingDates} from '../data/studioData';

interface BookingDetailsModalProps {
  booking: Appointment | null;
  studioName: string;
  studioCity: string;
  studioAddress: string;
  studioPhone: string;
  coverImage: string;
  onClose: () => void;
  onReschedule?: (aptId: string, newDateISO: string, newTimeSlot: string) => void;
  onCancel?: (aptId: string) => void;
  onBookAgain?: () => void;
  onNotify: (msg: string) => void;
}

const STATUS_META: Record<
  Appointment['status'],
  {label: string; tone: string; stepIndex: number; desc: string}
> = {
  awaiting_advance: {
    label: 'Awaiting deposit',
    tone: 'bg-[#FFFBEB] text-[#B45309] border-[#FDE68A]',
    stepIndex: 0,
    desc: 'Complete your small deposit to lock this time slot.',
  },
  confirmed: {
    label: 'Confirmed',
    tone: 'bg-[#F0FDF4] text-[#15803D] border-[#BBF7D0]',
    stepIndex: 1,
    desc: 'Your chair and specialist team are reserved for you.',
  },
  checked_in: {
    label: 'Checked in',
    tone: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
    stepIndex: 2,
    desc: 'Welcome in! Your beauty specialists are ready.',
  },
  completed: {
    label: 'Completed',
    tone: 'bg-[#F4F4F5] text-[#3F3F46] border-[#E4E4E7]',
    stepIndex: 3,
    desc: 'Thank you for visiting! We hope you loved your glow.',
  },
  cancelled: {
    label: 'Cancelled',
    tone: 'bg-[#FFF1F2] text-[#BE123C] border-[#FECDD3]',
    stepIndex: -1,
    desc: 'This booking has been cancelled.',
  },
};

function formatReadableDate(dateISO: string): string {
  try {
    return new Intl.DateTimeFormat('en-US', {
      weekday: 'long',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    }).format(new Date(`${dateISO}T12:00:00`));
  } catch {
    return dateISO;
  }
}

export const BookingDetailsModal: React.FC<BookingDetailsModalProps> = ({
  booking,
  studioName,
  studioCity,
  studioAddress,
  studioPhone,
  coverImage,
  onClose,
  onReschedule,
  onCancel,
  onBookAgain,
  onNotify,
}) => {
  const [qrUrl, setQrUrl] = useState<string>('');
  const [rescheduleOpen, setRescheduleOpen] = useState(false);
  const [cancelConfirmOpen, setCancelConfirmOpen] = useState(false);
  const [newDateISO, setNewDateISO] = useState('');
  const [newTimeSlot, setNewTimeSlot] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const upcomingDates = useMemo(() => generateUpcomingDates(10), []);

  useEffect(() => {
    if (!booking) return;
    setNewDateISO(booking.dateISO);
    setNewTimeSlot(booking.timeSlot);
    setRescheduleOpen(false);
    setCancelConfirmOpen(false);
    setCopiedCode(false);

    let active = true;
    const payload = `POLI|${booking.referenceCode}|${booking.dateISO}|${booking.timeSlot}|${booking.serviceName}`;
    QRCode.toDataURL(payload, {width: 240, margin: 1, color: {dark: '#210614', light: '#FFFFFF'}})
      .then((url) => {
        if (active) setQrUrl(url);
      })
      .catch(() => {
        if (active) setQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [booking]);

  if (!booking) return null;

  const meta = STATUS_META[booking.status] || STATUS_META.confirmed;
  const travelFee = booking.homeTravelFeeNpr || 0;
  const baseServiceFee = Math.max(0, booking.totalNpr - travelFee);
  const balanceDue = Math.max(0, booking.totalNpr - booking.advancePaidNpr);
  const isAtHome = booking.serviceMode === 'home';
  const specialists =
    booking.assignedExperts && booking.assignedExperts.length > 0
      ? booking.assignedExperts
      : [{staffId: booking.assignedStaffId, staffName: booking.assignedStaffName, roleLabel: 'Lead Specialist', sharePercent: 100}];

  const handleCopyCode = () => {
    try {
      navigator.clipboard?.writeText(booking.referenceCode);
    } catch {
      // ignore clipboard errors
    }
    setCopiedCode(true);
    onNotify(`Confirmation code ${booking.referenceCode} copied`);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleSaveReschedule = (e: React.FormEvent) => {
    e.preventDefault();
    if (onReschedule) {
      onReschedule(booking.id, newDateISO, newTimeSlot);
    }
    setRescheduleOpen(false);
    onNotify(`Booking ${booking.referenceCode} moved to ${newDateISO} at ${newTimeSlot}`);
  };

  const handleConfirmCancel = () => {
    if (onCancel) {
      onCancel(booking.id);
    }
    setCancelConfirmOpen(false);
    onClose();
    onNotify(`Booking ${booking.referenceCode} cancelled`);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-xs sm:items-center sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Booking details for ${booking.serviceName}`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-sheet-up flex max-h-[94vh] w-full max-w-4xl flex-col overflow-hidden rounded-t-[28px] bg-white shadow-2xl sm:rounded-[28px]"
      >
        {/* Full-bleed Hero Header (Airbnb / Booking.com Trips aesthetic) */}
        <div className="relative h-48 w-full shrink-0 overflow-hidden bg-[#210614] sm:h-56">
          <img
            src={coverImage}
            alt={studioName}
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/20" />

          <div className="absolute left-4 right-4 top-4 flex items-center justify-between">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-xs font-semibold text-[#222222] shadow-md hover:bg-white cursor-pointer"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>All bookings</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close booking details"
              className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#222222] shadow-md hover:bg-white cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="absolute bottom-4 left-5 right-5 flex flex-wrap items-end justify-between gap-3 text-white">
            <div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-semibold ${meta.tone}`}>
                  <CheckCircle2 className="h-3 w-3" />
                  {meta.label}
                </span>
                <span className="font-mono text-white/90">
                  {booking.referenceCode}
                </span>
                <span className="text-white/70">·</span>
                <span className="text-white/90">
                  {isAtHome ? 'At-home visit' : 'In-salon visit'}
                </span>
              </div>
              <h2 className="mt-2 font-display text-2xl font-extrabold tracking-[-0.03em] sm:text-3xl">
                {booking.serviceName}
              </h2>
              <p className="mt-0.5 text-xs text-white/85">
                {studioName} · {studioCity}
              </p>
            </div>
            <div className="hidden items-center gap-1 text-sm font-semibold sm:flex">
              <Star className="h-4 w-4 fill-[#FBBF24] text-[#FBBF24]" />
              <span>4.96</span>
            </div>
          </div>
        </div>

        {/* Scrollable Details Body */}
        <div className="flex-1 overflow-y-auto bg-[#F8F7F8] p-5 sm:p-7">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Left Main Reservation Column */}
            <div className="space-y-5 lg:col-span-7">
              {/* Reservation Timeline */}
              {meta.stepIndex >= 0 && (
                <section className="rounded-2xl border border-[#EAE4E8] bg-white p-5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-[#222222]">Reservation status</h3>
                    <span className="text-xs text-[#6A6A6A]">{meta.desc}</span>
                  </div>
                  <div className="mt-4 grid grid-cols-4 gap-2">
                    {['Requested', 'Confirmed', 'Check-in', 'Done'].map((step, i) => {
                      const done = i <= meta.stepIndex;
                      return (
                        <div key={step} className="space-y-1.5">
                          <div
                            className={`h-1.5 rounded-full transition-colors ${
                              done ? 'bg-[#15803D]' : 'bg-[#EAE4E8]'
                            }`}
                          />
                          <p
                            className={`text-[11px] font-semibold ${
                              done ? 'text-[#222222]' : 'text-[#9A8C94]'
                            }`}
                          >
                            {step}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* Date, Time & Location Card */}
              <section className="rounded-2xl border border-[#EAE4E8] bg-white p-5 space-y-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FFF1F5] text-[#C81858]">
                      <Calendar className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-[11px] font-semibold text-[#717171]">Appointment date</p>
                      <p className="mt-0.5 text-sm font-bold text-[#222222]">
                        {formatReadableDate(booking.dateISO)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0FDF4] text-[#15803D]">
                      <Clock className="h-4.5 w-4.5" />
                    </span>
                    <div>
                      <p className="text-[11px] font-semibold text-[#717171]">Time &amp; duration</p>
                      <p className="mt-0.5 text-sm font-bold text-[#222222] tabular-nums">
                        {booking.timeSlot} · {booking.durationMin} min
                      </p>
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#F0EAEF] pt-4">
                  <div className="flex items-start gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#2563EB]">
                      {isAtHome ? <Home className="h-4.5 w-4.5" /> : <Store className="h-4.5 w-4.5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold text-[#717171]">
                        {isAtHome ? 'At-home service address' : 'Studio location'}
                      </p>
                      <p className="mt-0.5 text-sm font-bold text-[#222222]">
                        {isAtHome
                          ? booking.homeAddress || 'Address confirmed by team'
                          : `${studioName}, ${studioAddress}`}
                      </p>
                      <p className="mt-1 flex items-center gap-3 text-xs text-[#6A6A6A]">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#C81858]" />
                          {isAtHome ? booking.homeArea || studioCity : studioCity}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Phone className="h-3.5 w-3.5" />
                          {studioPhone}
                        </span>
                      </p>
                    </div>
                  </div>
                </div>
              </section>

              {/* Specialists Assigned (Multi-expert aware!) */}
              <section className="rounded-2xl border border-[#EAE4E8] bg-white p-5">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="flex items-center gap-2 text-sm font-bold text-[#222222]">
                    <Users className="h-4 w-4 text-[#C81858]" />
                    <span>Assigned beauty {specialists.length > 1 ? 'team' : 'specialist'}</span>
                  </h3>
                  {specialists.length > 1 && (
                    <span className="text-xs font-medium text-[#6A6A6A]">
                      {specialists.length} experts serving together
                    </span>
                  )}
                </div>
                <div className="mt-3 divide-y divide-[#F2ECF0]">
                  {specialists.map((exp, idx) => (
                    <div key={`${exp.staffId}-${idx}`} className="flex items-center justify-between py-2.5 text-xs">
                      <div className="flex items-center gap-3">
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#210614] text-[11px] font-bold text-white">
                          {exp.staffName
                            .split(' ')
                            .map((w) => w[0])
                            .slice(0, 2)
                            .join('')}
                        </span>
                        <div>
                          <p className="font-semibold text-[#222222]">{exp.staffName}</p>
                          <p className="text-[11px] text-[#6A6A6A]">{exp.roleLabel || 'Beauty Specialist'}</p>
                        </div>
                      </div>
                      <span className="font-mono text-xs font-semibold text-[#5E3A50] tabular-nums">
                        {exp.sharePercent}% share
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* Reschedule Inline Panel */}
              {rescheduleOpen && (
                <form
                  onSubmit={handleSaveReschedule}
                  className="rounded-2xl border border-[#C81858]/30 bg-[#FFF8FB] p-5 space-y-3"
                >
                  <h3 className="text-sm font-bold text-[#222222]">Pick a new date &amp; time</h3>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <select
                      value={newDateISO}
                      onChange={(e) => setNewDateISO(e.target.value)}
                      className="min-h-[42px] rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs font-medium text-[#222222]"
                    >
                      {upcomingDates.map((d) => (
                        <option key={d.iso} value={d.iso}>
                          {d.dayShort} · {d.dateNum}
                        </option>
                      ))}
                    </select>
                    <select
                      value={newTimeSlot}
                      onChange={(e) => setNewTimeSlot(e.target.value)}
                      className="min-h-[42px] rounded-xl border border-[#E0D3DB] bg-white px-3 text-xs font-medium text-[#222222]"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="submit"
                      className="min-h-[40px] rounded-xl bg-[#C81858] px-5 text-xs font-semibold text-white hover:bg-[#A30E46] cursor-pointer"
                    >
                      Confirm new time
                    </button>
                    <button
                      type="button"
                      onClick={() => setRescheduleOpen(false)}
                      className="min-h-[40px] rounded-xl border border-[#E0D3DB] bg-white px-4 text-xs font-semibold text-[#6A6A6A] cursor-pointer"
                    >
                      Keep current
                    </button>
                  </div>
                </form>
              )}

              {/* Cancel Confirm Inline Panel */}
              {cancelConfirmOpen && (
                <div className="rounded-2xl border border-[#FECDD3] bg-[#FFF1F2] p-5">
                  <p className="text-sm font-bold text-[#9F1239]">Cancel this reservation?</p>
                  <p className="mt-1 text-xs text-[#BE123C]">
                    Free cancellation applies up to 4 hours before your slot. Any paid deposit will be held as studio credit.
                  </p>
                  <div className="mt-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleConfirmCancel}
                      className="min-h-[38px] rounded-xl bg-[#BE123C] px-4 text-xs font-semibold text-white hover:bg-[#9F1239] cursor-pointer"
                    >
                      Yes, cancel booking
                    </button>
                    <button
                      type="button"
                      onClick={() => setCancelConfirmOpen(false)}
                      className="min-h-[38px] rounded-xl border border-[#FECDD3] bg-white px-4 text-xs font-semibold text-[#222222] cursor-pointer"
                    >
                      Keep booking
                    </button>
                  </div>
                </div>
              )}

              {/* Assurance Strip */}
              <div className="flex items-start gap-3 rounded-2xl border border-[#EAE4E8] bg-white p-4 text-xs text-[#5E3A50]">
                <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#15803D]" />
                <p>
                  <strong className="text-[#222222]">Poli Reservation Guarantee.</strong> Free reschedule up to 4 hours before check-in. Sanitized tools, transparent pricing, and your deposit counts directly toward the final bill.
                </p>
              </div>
            </div>

            {/* Right Pass & Receipt Column */}
            <div className="space-y-5 lg:col-span-5">
              {/* QR Check-In Pass */}
              <section className="rounded-2xl border border-[#EAE4E8] bg-white p-5 text-center">
                <p className="text-xs font-semibold text-[#717171]">Check-in pass</p>
                <div className="mx-auto mt-3 flex h-44 w-44 items-center justify-center rounded-2xl border border-[#F0EAEF] bg-white p-2">
                  {qrUrl ? (
                    <img src={qrUrl} alt={`Check-in QR for ${booking.referenceCode}`} className="h-full w-full" />
                  ) : (
                    <div className="text-xs text-[#717171]">Generating pass…</div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={handleCopyCode}
                  className="mt-3 inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-[#E2D6DE] bg-[#FCFAFB] px-4 font-mono text-xs font-bold text-[#222222] hover:border-[#222222] cursor-pointer"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-[#15803D]" /> : <Copy className="h-3.5 w-3.5" />}
                  <span>{booking.referenceCode}</span>
                </button>
                <p className="mt-2 text-[11px] text-[#717171]">
                  Show this code at reception (or to your at-home specialist) on arrival.
                </p>
              </section>

              {/* Transparent Price Breakdown */}
              <section className="rounded-2xl border border-[#EAE4E8] bg-white p-5">
                <h3 className="text-sm font-bold text-[#222222]">Price breakdown</h3>
                <dl className="mt-3 space-y-2 text-xs">
                  <div className="flex justify-between text-[#5E3A50]">
                    <dt>{booking.serviceName}</dt>
                    <dd className="font-mono font-semibold text-[#222222] tabular-nums">
                      {formatNpr(baseServiceFee)}
                    </dd>
                  </div>
                  {travelFee > 0 && (
                    <div className="flex justify-between text-[#5E3A50]">
                      <dt>At-home travel fee</dt>
                      <dd className="font-mono font-semibold text-[#222222] tabular-nums">
                        {formatNpr(travelFee)}
                      </dd>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#F0EAEF] pt-2 text-sm font-bold text-[#222222]">
                    <dt>Total</dt>
                    <dd className="font-mono tabular-nums">{formatNpr(booking.totalNpr)}</dd>
                  </div>
                  {booking.advancePaidNpr > 0 && (
                    <div className="flex justify-between font-semibold text-[#15803D]">
                      <dt>Advance deposit paid</dt>
                      <dd className="font-mono tabular-nums">− {formatNpr(booking.advancePaidNpr)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between rounded-xl bg-[#FAF6F8] px-3 py-2.5 text-sm font-extrabold text-[#210614]">
                    <dt>Balance due at visit</dt>
                    <dd className="font-mono tabular-nums">{formatNpr(balanceDue)}</dd>
                  </div>
                </dl>

                {/* Actions */}
                <div className="mt-5 space-y-2">
                  {booking.status !== 'cancelled' && booking.status !== 'completed' && (
                    <button
                      type="button"
                      onClick={() => {
                        setCancelConfirmOpen(false);
                        setRescheduleOpen((v) => !v);
                      }}
                      className="min-h-[42px] w-full rounded-xl bg-[#210614] text-xs font-semibold text-white hover:bg-[#C81858] transition-colors cursor-pointer"
                    >
                      Reschedule date or time
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        onNotify(`Message sent to ${studioName}`);
                      }}
                      className="min-h-[40px] rounded-xl border border-[#DFD2DA] bg-white text-xs font-semibold text-[#222222] hover:border-[#222222] cursor-pointer"
                    >
                      Message studio
                    </button>
                    {booking.status !== 'cancelled' && booking.status !== 'completed' ? (
                      <button
                        type="button"
                        onClick={() => {
                          setRescheduleOpen(false);
                          setCancelConfirmOpen(true);
                        }}
                        className="min-h-[40px] rounded-xl border border-[#FECDD3] bg-white text-xs font-semibold text-[#BE123C] hover:bg-[#FFF1F2] cursor-pointer"
                      >
                        Cancel
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          onClose();
                          onBookAgain?.();
                        }}
                        className="min-h-[40px] rounded-xl border border-[#DFD2DA] bg-white text-xs font-semibold text-[#222222] hover:border-[#222222] cursor-pointer"
                      >
                        Book again
                      </button>
                    )}
                  </div>
                </div>
              </section>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
