import React, { useEffect, useState } from 'react';
import { Check, Download, Printer, ShieldCheck, X } from 'lucide-react';
import type { ClientConsentRecord } from '../types';
import {
  buildConsentReferenceCode,
  downloadConsentCertificateHtml,
  generateConsentQrDataUrl,
  printConsentCertificate,
  type ConsentPrintStudioMeta,
} from '../utils/printConsentForm';

interface ConsentCertificateModalProps {
  open: boolean;
  record: ClientConsentRecord | null;
  studio: ConsentPrintStudioMeta;
  onClose: () => void;
}

function hasRisk(val: string | undefined): boolean {
  const clean = (val || '').trim().toLowerCase();
  return clean.length > 0 && clean !== 'none' && clean !== 'n/a' && clean !== 'no' && clean !== 'none known';
}

export const ConsentCertificateModal: React.FC<ConsentCertificateModalProps> = ({
  open,
  record,
  studio,
  onClose,
}) => {
  const [qrUrl, setQrUrl] = useState('');
  const [printing, setPrinting] = useState(false);

  useEffect(() => {
    if (!open || !record) return;
    let active = true;
    void generateConsentQrDataUrl(record, studio.studioName).then((url) => {
      if (active) setQrUrl(url);
    });
    return () => {
      active = false;
    };
  }, [open, record, studio.studioName]);

  if (!open || !record) return null;

  const refCode = buildConsentReferenceCode(record);
  const fullName = `${record.firstName} ${record.lastName}`.trim() || 'Guest';
  const signedDate = new Date(record.signedAt).toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const signedTime = new Date(record.signedAt).toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const allergyAlert = hasRisk(record.allergies);
  const medAlert = hasRisk(record.medicalConditions);
  const rxAlert = hasRisk(record.medication);

  const handlePrint = async () => {
    setPrinting(true);
    try {
      await printConsentCertificate(record, studio, qrUrl || undefined);
    } finally {
      setPrinting(false);
    }
  };

  const handleDownload = async () => {
    await downloadConsentCertificateHtml(record, studio, qrUrl || undefined);
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-[#15050D]/65 p-3 sm:p-6 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-label="Printable consent certificate"
    >
      <div className="animate-modal-pop flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-[24px] bg-[#F6F0F3] shadow-2xl">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E6D3DD] bg-white px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#FCEBF3] text-[#A80D47]">
              <ShieldCheck className="h-4 w-4" />
            </div>
            <div>
              <p className="text-xs font-bold text-[#1D0814]">Printable Consent Certificate</p>
              <p className="text-[11px] font-mono text-[#7A5468]">{refCode}</p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void handleDownload()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E2D6DE] bg-white px-3 py-2 text-xs font-semibold text-[#230418] hover:border-[#A80D47] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              Save HTML
            </button>
            <button
              type="button"
              disabled={printing}
              onClick={() => void handlePrint()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#A80D47] px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#86093E] disabled:opacity-60 cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              {printing ? 'Preparing A4...' : 'Print / Save PDF'}
            </button>
            <button
              type="button"
              onClick={onClose}
              className="flex h-8 w-8 items-center justify-center rounded-full text-[#6E5563] hover:bg-[#F5EEF2] cursor-pointer"
              aria-label="Close certificate preview"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Scrollable A4 Preview */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          <div className="mx-auto max-w-[680px] overflow-hidden rounded-xl border border-[#E6D0DC] bg-white shadow-[0_12px_36px_-18px_rgba(35,4,24,0.35)]">
            <div className="h-1.5 bg-gradient-to-r from-[#B91358] via-[#86093E] to-[#2E0419]" />

            {/* Letterhead */}
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#EEDBE5] bg-gradient-to-b from-[#FDF7FA] to-white px-6 py-5">
              <div className="flex items-center gap-3">
                <img
                  src="/poli-icon.png"
                  alt="Poli"
                  className="h-11 w-11 rounded-xl border border-[#EBD0DE] object-cover"
                />
                <div>
                  <h2 className="font-serif text-lg font-bold leading-tight text-[#230418]">
                    {studio.studioName}
                  </h2>
                  <p className="mt-0.5 text-[11px] text-[#6E4A5D]">
                    {[studio.branchName, studio.address, studio.city].filter(Boolean).join(' · ') ||
                      'Licensed Beauty & Wellness Atelier'}
                  </p>
                  {(studio.phone || studio.pan) && (
                    <p className="text-[11px] text-[#7E5B6E]">
                      {studio.phone ? `Tel: ${studio.phone}` : ''}
                      {studio.phone && studio.pan ? ' · ' : ''}
                      {studio.pan ? `PAN: ${studio.pan}` : ''}
                    </p>
                  )}
                </div>
              </div>
              <div className="text-left sm:text-right">
                <p className="text-[9px] font-bold uppercase tracking-[0.16em] text-[#A80D47]">
                  Official Client Record
                </p>
                <p className="font-serif text-base font-bold text-[#230418]">
                  Informed Consent Certificate
                </p>
                <span className="mt-1 inline-block rounded border border-[#ECCAD9] bg-[#F9ECF2] px-2 py-0.5 font-mono text-[10px] font-bold text-[#7D0B37]">
                  {refCode}
                </span>
              </div>
            </div>

            {/* Meta Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 border-b border-[#EEDBE5] bg-[#FCF9FB] text-[11px]">
              <div className="border-b sm:border-b-0 border-r border-[#F1E3EB] px-4 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#886578]">Template</p>
                <p className="font-semibold text-[#230418] truncate">{record.formTitle}</p>
              </div>
              <div className="border-b sm:border-b-0 sm:border-r border-[#F1E3EB] px-4 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#886578]">Signed</p>
                <p className="font-semibold text-[#230418] tabular-nums">
                  {signedDate} · {signedTime}
                </p>
              </div>
              <div className="border-r border-[#F1E3EB] px-4 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#886578]">Visit</p>
                <p className="font-semibold text-[#230418] tabular-nums">Visit #{record.visitCount}</p>
              </div>
              <div className="px-4 py-2.5">
                <p className="text-[9px] font-bold uppercase tracking-wider text-[#886578]">Service</p>
                <p className="font-semibold text-[#230418] truncate">
                  {record.serviceName || 'Studio Service'}
                </p>
              </div>
            </div>

            <div className="space-y-5 px-6 py-5">
              {/* 01 Client Identification */}
              <section>
                <div className="mb-2 flex items-center gap-2 border-b border-[#F0DFE8] pb-1.5">
                  <span className="rounded bg-[#86093E] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                    01
                  </span>
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#230418]">
                    Client Identification
                  </h3>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <div className="col-span-2 rounded-lg border border-[#EFE1E9] bg-[#FFFCFD] px-3 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">Full Name</p>
                    <p className="text-xs font-semibold text-[#1F0A16]">{fullName}</p>
                  </div>
                  <div className="rounded-lg border border-[#EFE1E9] bg-[#FFFCFD] px-3 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">DOB</p>
                    <p className="text-xs font-semibold text-[#1F0A16] tabular-nums">
                      {record.dateOfBirth || 'Not provided'}
                    </p>
                  </div>
                  <div className="rounded-lg border border-[#EFE1E9] bg-[#FFFCFD] px-3 py-2">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">Phone</p>
                    <p className="text-xs font-mono font-semibold text-[#1F0A16] tabular-nums">
                      {record.phone || 'Not provided'}
                    </p>
                  </div>
                </div>
              </section>

              {/* 02 Health Screening */}
              <section>
                <div className="mb-2 flex items-center gap-2 border-b border-[#F0DFE8] pb-1.5">
                  <span className="rounded bg-[#86093E] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                    02
                  </span>
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#230418]">
                    Health &amp; Safety Screening
                  </h3>
                </div>
                <div className="grid sm:grid-cols-2 gap-2.5">
                  <div
                    className={`rounded-lg border px-3 py-2 ${
                      allergyAlert
                        ? 'border-[#E7A9C0] bg-[#FFF3F7]'
                        : 'border-[#EFE1E9] bg-[#FFFCFD]'
                    }`}
                  >
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">
                      Allergies{' '}
                      <span
                        className={`ml-1 rounded-full px-1.5 py-0.5 text-[8px] font-bold ${
                          allergyAlert
                            ? 'bg-[#A80D47] text-white'
                            : 'bg-emerald-50 text-emerald-700'
                        }`}
                      >
                        {allergyAlert ? 'ALERT' : 'CLEAR'}
                      </span>
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#1F0A16]">
                      {record.allergies || 'None reported'}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border px-3 py-2 ${
                      record.pregnancy
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-[#EFE1E9] bg-[#FFFCFD]'
                    }`}
                  >
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">
                      Pregnancy / Breastfeeding
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#1F0A16]">
                      {record.pregnancy ? 'Yes — Therapist notified' : 'No'}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border px-3 py-2 ${
                      medAlert
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-[#EFE1E9] bg-[#FFFCFD]'
                    }`}
                  >
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">
                      Medical Conditions
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#1F0A16]">
                      {record.medicalConditions || 'None reported'}
                    </p>
                  </div>
                  <div
                    className={`rounded-lg border px-3 py-2 ${
                      rxAlert
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-[#EFE1E9] bg-[#FFFCFD]'
                    }`}
                  >
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">
                      Medications / Topicals
                    </p>
                    <p className="mt-0.5 text-xs font-semibold text-[#1F0A16]">
                      {record.medication || 'None reported'}
                    </p>
                  </div>
                </div>
                {record.newChangesNote && (
                  <div className="mt-2.5 rounded-r-lg border-l-4 border-[#A80D47] bg-[#FDF5F8] px-3 py-2 text-xs text-[#3E1228]">
                    <strong>Update since last visit:</strong> {record.newChangesNote}
                  </div>
                )}
              </section>

              {/* 03 Acknowledgements */}
              <section>
                <div className="mb-2 flex items-center gap-2 border-b border-[#F0DFE8] pb-1.5">
                  <span className="rounded bg-[#86093E] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                    03
                  </span>
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#230418]">
                    Informed Consent Clauses
                  </h3>
                </div>
                <div className="grid gap-1.5 text-xs">
                  {[
                    ['Full Health Disclosure', record.confirmAccurateInfo],
                    ['Informed Assumption of Risk', record.confirmLiability],
                    ['Treatment Authorization', record.confirmTreatmentAgreement],
                    ['Confidential Record & Right to Withdraw', record.confirmDataStorage],
                    ['Portfolio & Social Media Photography (Optional)', record.mediaConsentAllowed],
                  ].map(([label, ok]) => (
                    <div
                      key={String(label)}
                      className="flex items-center justify-between rounded-lg border border-[#EFE1E9] px-3 py-2"
                    >
                      <span className="flex items-center gap-2 text-[#230418]">
                        <span
                          className={`flex h-4 w-4 items-center justify-center rounded ${
                            ok ? 'bg-[#A80D47] text-white' : 'border border-[#B7A3AE] text-[#9A808E]'
                          }`}
                        >
                          {ok ? <Check className="h-3 w-3" /> : <X className="h-2.5 w-2.5" />}
                        </span>
                        <span className="font-medium">{String(label)}</span>
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase tracking-wide ${
                          ok ? 'text-emerald-700' : 'text-[#7C586A]'
                        }`}
                      >
                        {ok ? 'Accepted' : 'Declined'}
                      </span>
                    </div>
                  ))}
                </div>
              </section>

              {/* 04 Signature & QR */}
              <section>
                <div className="mb-2 flex items-center gap-2 border-b border-[#F0DFE8] pb-1.5">
                  <span className="rounded bg-[#86093E] px-1.5 py-0.5 font-mono text-[9px] font-bold text-white">
                    04
                  </span>
                  <h3 className="text-[11px] font-extrabold uppercase tracking-[0.12em] text-[#230418]">
                    Signature &amp; Verification
                  </h3>
                </div>
                <div className="grid sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2 flex flex-col justify-between rounded-xl border border-[#EBD5E0] bg-[#FFFCFD] p-3.5 min-h-[112px]">
                    <p className="text-[9px] font-bold uppercase tracking-wider text-[#825E71]">
                      Client Signature
                    </p>
                    <div className="flex flex-1 items-center justify-center py-2">
                      {record.signatureDataUrl ? (
                        <img
                          src={record.signatureDataUrl}
                          alt="Client signature"
                          className="max-h-14 object-contain"
                        />
                      ) : (
                        <span className="font-serif italic text-base text-[#553546]">
                          {fullName} (Verified On File)
                        </span>
                      )}
                    </div>
                    <div className="flex items-center justify-between border-t border-[#CBB3C0] pt-1.5 text-[10px] text-[#5A3B4C]">
                      <span className="font-semibold">{fullName}</span>
                      <span>{signedDate}</span>
                    </div>
                  </div>
                  <div className="flex flex-col items-center justify-center rounded-xl border border-[#EBD5E0] bg-[#FCF9FB] p-3 text-center">
                    {qrUrl ? (
                      <img
                        src={qrUrl}
                        alt="Verification QR"
                        className="h-20 w-20 rounded-lg border border-[#EEDBE5] bg-white p-1"
                      />
                    ) : (
                      <div className="h-20 w-20 rounded-lg bg-white" />
                    )}
                    <p className="mt-2 text-[9px] font-bold uppercase tracking-wider text-[#7A5468]">
                      Scan to Verify
                    </p>
                  </div>
                </div>
              </section>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 bg-[#230418] px-6 py-2.5 text-[10px] text-[#F4E6EE]">
              <span>{studio.studioName} · Confidential Client Consent Record</span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                Client Copy · Page 1 of 1
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
