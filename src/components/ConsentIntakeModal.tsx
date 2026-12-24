import React, {useEffect, useRef, useState} from 'react';
import {CheckCircle2, ChevronLeft, Download, Eye, Lock, Printer, RotateCcw, X} from 'lucide-react';
import {ClientConsentRecord, ConsentFormTemplate} from '../types';
import {
  buildConsentReferenceCode,
  downloadConsentCertificateHtml,
  generateConsentQrDataUrl,
  printConsentCertificate,
  type ConsentPrintStudioMeta,
} from '../utils/printConsentForm';
import {ConsentCertificateModal} from './ConsentCertificateModal';

interface ConsentIntakeModalProps {
  open: boolean;
  mode: 'preview' | 'checkin';
  studioName: string;
  studioMeta?: Partial<ConsentPrintStudioMeta>;
  form: ConsentFormTemplate;
  appointmentId?: string;
  serviceName?: string;
  customerName?: string;
  customerPhone?: string;
  previousConsent?: ClientConsentRecord | null;
  onClose: () => void;
  onSaveConsent?: (record: ClientConsentRecord) => void;
}

export const ConsentIntakeModal: React.FC<ConsentIntakeModalProps> = ({
  open,
  mode,
  studioName,
  studioMeta,
  form,
  appointmentId,
  serviceName = 'Classic Manicure with Gel Polish',
  customerName = 'Guest',
  customerPhone = '',
  previousConsent = null,
  onClose,
  onSaveConsent,
}) => {
  const [step, setStep] = useState<0 | 1 | 2 | 3 | 4>(0);
  const [completedRecord, setCompletedRecord] = useState<ClientConsentRecord | null>(null);
  const [completedQrUrl, setCompletedQrUrl] = useState<string>('');
  const [certificatePreviewOpen, setCertificatePreviewOpen] = useState(false);
  const [printingCert, setPrintingCert] = useState(false);

  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [phone, setPhone] = useState('');

  const [allergies, setAllergies] = useState('');
  const [pregnancy, setPregnancy] = useState(false);
  const [medicalConditions, setMedicalConditions] = useState('');
  const [medication, setMedication] = useState('');
  const [newChangesNote, setNewChangesNote] = useState('');

  const [confirmAccurateInfo, setConfirmAccurateInfo] = useState(false);
  const [confirmLiability, setConfirmLiability] = useState(false);
  const [confirmTreatmentAgreement, setConfirmTreatmentAgreement] = useState(false);
  const [confirmDataStorage, setConfirmDataStorage] = useState(false);
  const [mediaConsentAllowed, setMediaConsentAllowed] = useState(true);
  const [hasSigned, setHasSigned] = useState(false);
  const [err, setErr] = useState('');

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  // Tracks which open session has already been initialized so saving consent
  // (which updates `previousConsent` in parent state) NEVER resets Step 4 back to Step 0!
  const lastInitKeyRef = useRef<string | null>(null);

  const resolvedStudioMeta: ConsentPrintStudioMeta = {
    studioName,
    branchName: studioMeta?.branchName,
    address: studioMeta?.address,
    city: studioMeta?.city,
    phone: studioMeta?.phone,
    pan: studioMeta?.pan,
  };

  // Hydrate fields ONLY when modal opens for a new session/appointment
  useEffect(() => {
    if (!open) {
      lastInitKeyRef.current = null;
      return;
    }
    const sessionKey = `${mode}|${form.id}|${appointmentId || ''}|${customerName}|${customerPhone}`;
    if (lastInitKeyRef.current === sessionKey) return;
    lastInitKeyRef.current = sessionKey;

    setStep(0);
    setErr('');
    setHasSigned(false);
    setCompletedRecord(null);
    setCompletedQrUrl('');
    setCertificatePreviewOpen(false);

    if (previousConsent) {
      setFirstName(previousConsent.firstName);
      setLastName(previousConsent.lastName);
      setDateOfBirth(previousConsent.dateOfBirth);
      setPhone(previousConsent.phone || customerPhone);
      setAllergies(previousConsent.allergies);
      setPregnancy(previousConsent.pregnancy);
      setMedicalConditions(previousConsent.medicalConditions);
      setMedication(previousConsent.medication);
      setNewChangesNote('');
      setConfirmAccurateInfo(true);
      setConfirmLiability(true);
      setConfirmTreatmentAgreement(true);
      setConfirmDataStorage(true);
      setMediaConsentAllowed(previousConsent.mediaConsentAllowed);
    } else {
      const parts = customerName.trim().split(/\s+/);
      setFirstName(parts[0] || '');
      setLastName(parts.slice(1).join(' '));
      setDateOfBirth('');
      setPhone(customerPhone);
      setAllergies('');
      setPregnancy(false);
      setMedicalConditions('');
      setMedication('');
      setNewChangesNote('');
      setConfirmAccurateInfo(false);
      setConfirmLiability(false);
      setConfirmTreatmentAgreement(false);
      setConfirmDataStorage(false);
      setMediaConsentAllowed(true);
    }
  }, [open, mode, form.id, appointmentId, previousConsent, customerName, customerPhone]);

  // Pre-generate QR code as soon as the certificate is completed so printing stays crisp & fast
  useEffect(() => {
    if (!completedRecord) return;
    let active = true;
    void generateConsentQrDataUrl(completedRecord, studioName).then((url) => {
      if (active) setCompletedQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [completedRecord, studioName]);

  // Configure signature canvas DPR when entering signature step
  useEffect(() => {
    if (!open || step !== 3 || !canvasRef.current) return;
    const canvas = canvasRef.current;
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(rect.width * dpr));
    canvas.height = Math.max(1, Math.round(rect.height * dpr));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.scale(dpr, dpr);
      ctx.lineWidth = 2.2;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.strokeStyle = '#1D0814';
    }
  }, [open, step]);

  if (!open) return null;

  const getPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {x: e.clientX - rect.left, y: e.clientY - rect.top};
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const p = getPoint(e);
    drawingRef.current = true;
    ctx.beginPath();
    ctx.moveTo(p.x, p.y);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current || !canvasRef.current) return;
    const ctx = canvasRef.current.getContext('2d');
    if (!ctx) return;
    const p = getPoint(e);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    setHasSigned(true);
  };

  const handlePointerUp = () => {
    drawingRef.current = false;
  };

  const clearSignature = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    setHasSigned(false);
  };

  const handleComplete = () => {
    if (
      !confirmAccurateInfo ||
      !confirmLiability ||
      !confirmTreatmentAgreement ||
      !confirmDataStorage
    ) {
      setErr('Please confirm all consent boxes before continuing.');
      return;
    }
    if (mode === 'checkin' && !hasSigned && !previousConsent) {
      setErr('Please ask the customer to sign in the box below.');
      return;
    }

    const sigUrl =
      hasSigned && canvasRef.current
        ? canvasRef.current.toDataURL('image/png')
        : previousConsent?.signatureDataUrl || '';

    const normalized = phone.replace(/[^\d]/g, '') || `${firstName}-${lastName}`.toLowerCase();
    const record: ClientConsentRecord = {
      id: `con-${Date.now()}`,
      formId: form.id,
      formTitle: form.title,
      appointmentId,
      customerKey: normalized,
      firstName: firstName.trim() || 'Guest',
      lastName: lastName.trim(),
      dateOfBirth,
      phone: phone.trim(),
      allergies: allergies.trim() || 'None',
      pregnancy,
      medicalConditions: medicalConditions.trim() || 'None',
      medication: medication.trim() || 'None',
      newChangesNote: newChangesNote.trim(),
      confirmAccurateInfo,
      confirmLiability,
      confirmTreatmentAgreement,
      confirmDataStorage,
      mediaConsentAllowed,
      signatureDataUrl: sigUrl,
      signedAt: new Date().toISOString(),
      visitCount: (previousConsent?.visitCount || 0) + 1,
      serviceName,
    };

    if (mode === 'checkin' && onSaveConsent) {
      onSaveConsent(record);
    }

    setCompletedRecord(record);
    setErr('');
    setStep(4);
  };

  const handlePrintCompleted = async () => {
    if (!completedRecord) return;
    setPrintingCert(true);
    try {
      await printConsentCertificate(completedRecord, resolvedStudioMeta, completedQrUrl || undefined);
    } finally {
      setPrintingCert(false);
    }
  };

  const handleDownloadCompleted = async () => {
    if (!completedRecord) return;
    await downloadConsentCertificateHtml(
      completedRecord,
      resolvedStudioMeta,
      completedQrUrl || undefined,
    );
  };

  const progressPct = step === 0 ? 15 : step === 1 ? 40 : step === 2 ? 70 : 100;
  const formattedLastDate = previousConsent
    ? new Date(previousConsent.signedAt).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
      })
    : '';
  const todayLabel = new Date().toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#15050D]/60 p-3 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-label={mode === 'preview' ? 'Consent form preview' : 'Customer check-in consent'}
    >
      <div className="animate-modal-pop flex max-h-[94vh] w-full max-w-lg flex-col overflow-hidden rounded-[28px] bg-white shadow-2xl">
        {/* Top Modal Bar */}
        <div className="flex items-center justify-between border-b border-[#F2E9EE] px-5 py-3.5">
          <span className="text-xs font-semibold text-[#5A4250]">
            {step === 4
              ? mode === 'preview'
                ? 'Sample certificate ready'
                : 'Consent saved & ready to print'
              : mode === 'preview'
                ? 'Preview'
                : 'Check-in consent'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
            aria-label="Close consent form"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Progress Bar */}
        <div className="h-1 w-full bg-[#F3E9EF]">
          <div
            className="h-full bg-[#A80D47] transition-all duration-300"
            style={{width: `${progressPct}%`}}
          />
        </div>

        {/* Content Body */}
        <div className="flex-1 overflow-y-auto px-6 py-7">
          {step === 0 && (
            <div className="mx-auto max-w-sm space-y-5 text-center">
              <h2 className="font-display text-2xl font-extrabold tracking-[-0.03em] text-[#15050D]">
                Hi {firstName || customerName}
              </h2>
              <p className="text-sm leading-relaxed text-[#5A4250]">
                A few quick questions before your appointment on {todayLabel} for{' '}
                <strong className="font-semibold text-[#15050D]">{serviceName}</strong>. Your
                answers help us keep your treatment safe.
              </p>

              {previousConsent && (
                <div className="rounded-2xl border border-[#CBE2C1] bg-[#F4FBF1] p-4 text-left text-xs text-[#1E4620]">
                  <p className="font-bold">Returning guest — consent already on file</p>
                  <p className="mt-1 leading-relaxed opacity-90">
                    Last signed {formattedLastDate} (visit #{previousConsent.visitCount}). Your
                    previous details are pre-filled so you only need to update anything new.
                  </p>
                </div>
              )}

              <div className="flex items-center justify-center gap-2 rounded-xl border border-[#EFE2EA] bg-[#FCF9FB] px-4 py-3 text-xs text-[#5A4250]">
                <Lock className="h-3.5 w-3.5 text-[#A80D47]" />
                <span>Your answers are strictly confidential.</span>
              </div>

              <button
                type="button"
                onClick={() => setStep(previousConsent ? 2 : 1)}
                className="min-h-[46px] w-full rounded-xl bg-[#A80D47] text-sm font-semibold text-white hover:bg-[#890939] cursor-pointer"
              >
                {previousConsent ? 'Review & update saved info' : 'Get started'}
              </button>

              {previousConsent && (
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="text-xs font-semibold text-[#A80D47] hover:underline cursor-pointer"
                >
                  Edit client contact details
                </button>
              )}
            </div>
          )}

          {step === 1 && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setStep(0)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A80D47] hover:underline cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <h2 className="font-display text-xl font-extrabold tracking-[-0.025em] text-[#15050D]">
                Client information
              </h2>

              <div className="space-y-3.5">
                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">
                    <span className="text-[#A80D47]">*</span> First name
                  </label>
                  <input
                    type="text"
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 text-sm text-[#15050D] focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">Last name</label>
                  <input
                    type="text"
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 text-sm text-[#15050D] focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">Date of birth</label>
                  <input
                    type="date"
                    value={dateOfBirth}
                    onChange={(e) => setDateOfBirth(e.target.value)}
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 text-sm text-[#15050D] focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">
                    <span className="text-[#A80D47]">*</span> Phone number
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="98XXXXXXXX"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 font-mono text-sm text-[#15050D] tabular-nums focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  if (!firstName.trim()) {
                    setErr('Enter customer first name.');
                    return;
                  }
                  setErr('');
                  setStep(2);
                }}
                className="mt-2 min-h-[46px] w-full rounded-xl bg-[#A80D47] text-sm font-semibold text-white hover:bg-[#890939] cursor-pointer"
              >
                Continue
              </button>
              {err && <p className="text-xs font-semibold text-[#B5134D]">{err}</p>}
            </div>
          )}

          {step === 2 && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A80D47] hover:underline cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <div>
                <h2 className="font-display text-xl font-extrabold tracking-[-0.025em] text-[#15050D]">
                  Health information
                </h2>
                {previousConsent && (
                  <p className="mt-1 text-xs text-[#6E5563]">
                    Pre-filled from your last visit. Update only what has changed.
                  </p>
                )}
              </div>

              <div className="space-y-3.5">
                {previousConsent && (
                  <div>
                    <label className="text-xs font-semibold text-[#A80D47]">
                      Any new changes since {formattedLastDate}?
                    </label>
                    <input
                      type="text"
                      value={newChangesNote}
                      onChange={(e) => setNewChangesNote(e.target.value)}
                      placeholder="e.g. Started retinol cream, new allergy, or leave blank"
                      className="mt-1 min-h-[44px] w-full rounded-xl border border-[#F0C6D7] bg-[#FFF8FB] px-3.5 text-sm text-[#15050D] focus:border-[#A80D47] focus:bg-white focus:outline-none"
                    />
                  </div>
                )}

                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">Allergies</label>
                  <input
                    type="text"
                    value={allergies}
                    onChange={(e) => setAllergies(e.target.value)}
                    placeholder="None known"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 text-sm focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>

                <label className="flex cursor-pointer items-center justify-between rounded-xl border border-[#EFE2EA] px-4 py-3">
                  <span className="text-xs font-semibold text-[#15050D]">
                    Currently pregnant or breastfeeding
                  </span>
                  <input
                    type="checkbox"
                    checked={pregnancy}
                    onChange={(e) => setPregnancy(e.target.checked)}
                    className="h-4 w-4 accent-[#A80D47]"
                  />
                </label>

                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">
                    Medical conditions
                  </label>
                  <input
                    type="text"
                    value={medicalConditions}
                    onChange={(e) => setMedicalConditions(e.target.value)}
                    placeholder="None"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 text-sm focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>

                <div>
                  <label className="text-xs font-semibold text-[#5A4250]">
                    Current medication
                  </label>
                  <input
                    type="text"
                    value={medication}
                    onChange={(e) => setMedication(e.target.value)}
                    placeholder="None"
                    className="mt-1 min-h-[44px] w-full rounded-xl border border-[#E2D6DE] bg-[#F8F9FD] px-3.5 text-sm focus:border-[#A80D47] focus:bg-white focus:outline-none"
                  />
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  setErr('');
                  setStep(3);
                }}
                className="mt-2 min-h-[46px] w-full rounded-xl bg-[#A80D47] text-sm font-semibold text-white hover:bg-[#890939] cursor-pointer"
              >
                Continue
              </button>
            </div>
          )}

          {step === 3 && (
            <div className="space-y-4">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-[#A80D47] hover:underline cursor-pointer"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                <span>Back</span>
              </button>

              <h2 className="font-display text-xl font-extrabold tracking-[-0.025em] text-[#15050D]">
                {form.title}
              </h2>

              <div className="space-y-2.5">
                {[
                  {
                    checked: confirmAccurateInfo,
                    set: setConfirmAccurateInfo,
                    text: "I confirm I've shared all relevant allergies, sensitivities, and medical information.",
                  },
                  {
                    checked: confirmLiability,
                    set: setConfirmLiability,
                    text: "I take responsibility for any reactions caused by information I didn't share.",
                  },
                  {
                    checked: confirmTreatmentAgreement,
                    set: setConfirmTreatmentAgreement,
                    text: 'I understand the information provided and agree to proceed.',
                  },
                  {
                    checked: confirmDataStorage,
                    set: setConfirmDataStorage,
                    text: 'I consent to my health information being stored for safe treatment and future appointments. I can withdraw consent at any time.',
                  },
                ].map((item, idx) => (
                  <label
                    key={idx}
                    className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#EFE2EA] p-3.5"
                  >
                    <input
                      type="checkbox"
                      checked={item.checked}
                      onChange={(e) => item.set(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#A80D47]"
                    />
                    <span className="text-xs leading-relaxed text-[#2D1422]">{item.text}</span>
                  </label>
                ))}

                {form.mediaConsentFields.length > 0 && (
                  <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-[#EFE2EA] bg-[#FCF9FB] p-3.5">
                    <input
                      type="checkbox"
                      checked={mediaConsentAllowed}
                      onChange={(e) => setMediaConsentAllowed(e.target.checked)}
                      className="mt-0.5 h-4 w-4 shrink-0 accent-[#A80D47]"
                    />
                    <span className="text-xs leading-relaxed text-[#5A4250]">
                      Optional: Allow before/after photos for studio portfolio &amp; social media.
                    </span>
                  </label>
                )}
              </div>

              {/* Signature Pad */}
              <div className="pt-1">
                <div className="mb-1.5 flex items-center justify-between">
                  <span className="text-xs font-bold text-[#15050D]">
                    {previousConsent ? 'Re-sign to confirm updates' : 'Sign here'}
                  </span>
                  <button
                    type="button"
                    onClick={clearSignature}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-[#A80D47] hover:underline cursor-pointer"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Clear</span>
                  </button>
                </div>
                <canvas
                  ref={canvasRef}
                  onPointerDown={handlePointerDown}
                  onPointerMove={handlePointerMove}
                  onPointerUp={handlePointerUp}
                  onPointerLeave={handlePointerUp}
                  className="h-28 w-full touch-none rounded-2xl border border-dashed border-[#D3BCC8] bg-[#FCF9FB] cursor-crosshair"
                />
              </div>

              {err && <p className="text-xs font-semibold text-[#B5134D]">{err}</p>}

              <button
                type="button"
                onClick={handleComplete}
                className="min-h-[46px] w-full rounded-xl bg-[#A80D47] text-sm font-semibold text-white hover:bg-[#890939] cursor-pointer"
              >
                {mode === 'preview' ? 'Generate sample certificate' : 'Save consent & check in'}
              </button>
            </div>
          )}

          {step === 4 && completedRecord && (
            <div className="space-y-5 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 border border-emerald-200">
                <CheckCircle2 className="h-7 w-7" />
              </div>
              <div>
                <h2 className="font-display text-xl font-extrabold tracking-[-0.025em] text-[#15050D]">
                  {mode === 'preview'
                    ? 'Sample consent ready to print'
                    : `${completedRecord.firstName} is checked in!`}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#5A4250]">
                  Hand the customer their printed Informed Consent Certificate for their records, or
                  preview the full A4 layout below.
                </p>
              </div>

              {/* Miniature luxury certificate preview card */}
              <div className="overflow-hidden rounded-2xl border border-[#E9D5DF] bg-[#FFFCFD] text-left shadow-sm">
                <div className="h-1 bg-gradient-to-r from-[#B91358] via-[#86093E] to-[#2E0419]" />
                <div className="flex items-start justify-between gap-3 border-b border-[#F2E4EC] bg-[#FDF7FA] px-4 py-3">
                  <div>
                    <p className="font-serif text-sm font-bold text-[#230418]">{studioName}</p>
                    <p className="text-[10px] text-[#7A5468]">{completedRecord.formTitle}</p>
                  </div>
                  <span className="rounded bg-[#F9ECF2] border border-[#ECCAD9] px-2 py-0.5 font-mono text-[10px] font-bold text-[#7D0B37]">
                    {buildConsentReferenceCode(completedRecord)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-3 px-4 py-3 text-xs">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#886578]">
                      Client
                    </p>
                    <p className="font-semibold text-[#1F0A16]">
                      {completedRecord.firstName} {completedRecord.lastName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#886578]">
                      Allergies
                    </p>
                    <p className="font-semibold text-[#1F0A16]">
                      {completedRecord.allergies || 'None'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#886578]">
                      Visit / Service
                    </p>
                    <p className="font-semibold text-[#1F0A16] truncate">
                      #{completedRecord.visitCount} · {completedRecord.serviceName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-[#886578]">
                      Signature
                    </p>
                    {completedRecord.signatureDataUrl ? (
                      <img
                        src={completedRecord.signatureDataUrl}
                        alt="Signature thumbnail"
                        className="mt-0.5 h-6 object-contain"
                      />
                    ) : (
                      <p className="font-semibold text-emerald-700">On file</p>
                    )}
                  </div>
                </div>
              </div>

              <div className="space-y-2.5 pt-1">
                <button
                  type="button"
                  disabled={printingCert}
                  onClick={() => void handlePrintCompleted()}
                  className="inline-flex min-h-[46px] w-full items-center justify-center gap-2 rounded-xl bg-[#A80D47] text-sm font-semibold text-white shadow-sm hover:bg-[#890939] disabled:opacity-60 cursor-pointer"
                >
                  <Printer className="h-4 w-4" />
                  {printingCert ? 'Opening print dialog...' : 'Print client copy (A4)'}
                </button>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() => setCertificatePreviewOpen(true)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#E2D6DE] bg-white px-2 text-xs font-semibold text-[#230418] hover:border-[#A80D47] cursor-pointer"
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Preview
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleDownloadCompleted()}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl border border-[#E2D6DE] bg-white px-2 text-xs font-semibold text-[#230418] hover:border-[#A80D47] cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Save HTML
                  </button>
                  <button
                    type="button"
                    onClick={onClose}
                    className="inline-flex min-h-[40px] items-center justify-center rounded-xl border border-[#E2D6DE] bg-[#FCF9FB] px-2 text-xs font-semibold text-[#5A4250] hover:border-[#A80D47] cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Clean Footer */}
        <div className="border-t border-[#F2E9EE] px-6 py-3 text-center text-[11px] text-[#8E7483]">
          {studioName} · Privacy Policy · Terms of Use
        </div>
      </div>

      <ConsentCertificateModal
        open={certificatePreviewOpen}
        record={completedRecord}
        studio={resolvedStudioMeta}
        onClose={() => setCertificatePreviewOpen(false)}
      />
    </div>
  );
};
