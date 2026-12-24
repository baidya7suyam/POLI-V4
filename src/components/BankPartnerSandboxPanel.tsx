import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  FileText,
  Landmark,
  Lock,
  Printer,
  QrCode,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Wallet,
} from 'lucide-react';
import {
  api,
  type BnplSandboxOption,
  type DynamicQrSandboxResponse,
  type FinanceAdapterDescriptor,
  type FinanceConsentGrant,
  type FinanceSandboxLoan,
  type FinanceWebhookEvent,
  type InsuranceSandboxQuote,
  type LoanEligibilitySandboxResult,
} from '../lib/api';
import { formatNpr } from '../data/studioData';
import {
  buildBankPitchBodyHtml,
  downloadBankPitchHtml,
  getBankPitchPreviewStyles,
  printBankPitchBrief,
  type BankPitchBriefData,
} from '../utils/printBankPitch';

interface BankPartnerSandboxPanelProps {
  mode: 'sandbox' | 'pitch';
  pitchData: BankPitchBriefData;
  defaultApplicantName: string;
  defaultPhone: string;
  inventoryAssetValueNpr: number;
  teamCount: number;
  onNotify: (msg: string) => void;
}

const LOAN_STATUS_LABEL: Record<FinanceSandboxLoan['status'], { label: string; cls: string }> = {
  submitted: { label: 'Submitted', cls: 'text-[#A80D47] bg-[#FDF1F6] border-[#F2D5E1]' },
  under_review: { label: 'Under Review', cls: 'text-[#B45309] bg-[#FFFBEB] border-[#FDE68A]' },
  pre_approved: { label: 'Pre-Approved', cls: 'text-[#0284C7] bg-[#F0F9FF] border-[#BAE6FD]' },
  disbursed: { label: 'Disbursed', cls: 'text-[#15803D] bg-[#F0FDF4] border-[#BBF7D0]' },
};

export const BankPartnerSandboxPanel: React.FC<BankPartnerSandboxPanelProps> = ({
  mode,
  pitchData,
  defaultApplicantName,
  defaultPhone,
  inventoryAssetValueNpr,
  teamCount,
  onNotify,
}) => {
  const [adapters, setAdapters] = useState<FinanceAdapterDescriptor[]>([]);
  const [webhookEvents, setWebhookEvents] = useState<FinanceWebhookEvent[]>([]);
  const [consents, setConsents] = useState<FinanceConsentGrant[]>([]);
  const [sandboxLoans, setSandboxLoans] = useState<FinanceSandboxLoan[]>([]);
  const [liveBranchCount, setLiveBranchCount] = useState<number>(pitchData.branchCount);
  const [loading, setLoading] = useState(false);

  // Dynamic QR Simulator state
  const [qrRail, setQrRail] = useState<'fonepay_dynamic_qr' | 'nepalpay_npi_qr'>('fonepay_dynamic_qr');
  const [qrAmount, setQrAmount] = useState<number>(4500);
  const [qrResult, setQrResult] = useState<DynamicQrSandboxResponse | null>(null);
  const [qrImageUrl, setQrImageUrl] = useState<string>('');
  const [qrBusy, setQrBusy] = useState(false);

  // Loan Eligibility / LOS state
  const [loanAdapter, setLoanAdapter] = useState<'global_ime_sandbox' | 'sftp_portal_fallback'>('global_ime_sandbox');
  const [eligibility, setEligibility] = useState<LoanEligibilitySandboxResult | null>(null);
  const [loanBusy, setLoanBusy] = useState(false);

  // BNPL / Client EMI state
  const [bnplAmount, setBnplAmount] = useState<number>(25000);
  const [bnplOptions, setBnplOptions] = useState<BnplSandboxOption[]>([]);
  const [bnplBusy, setBnplBusy] = useState(false);

  // Insurance Quote state
  const [insQuote, setInsQuote] = useState<InsuranceSandboxQuote | null>(null);
  const [insBusy, setInsBusy] = useState(false);

  // Expanded JSON event log ID
  const [expandedEventId, setExpandedEventId] = useState<string | null>(null);

  const loadSandboxState = useCallback(async () => {
    setLoading(true);
    try {
      const [res, salonsRes] = await Promise.all([
        api.getFinanceAdapters(),
        api.getSalons().catch(() => ({ salons: [] })),
      ]);
      setAdapters(res.adapters);
      setWebhookEvents(res.webhookEvents);
      setConsents(res.consents);
      setSandboxLoans(res.sandboxLoans);
      if (salonsRes.salons.length > 0) {
        setLiveBranchCount(salonsRes.salons.length);
      }
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Unable to reach finance sandbox API.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadSandboxState();
  }, [loadSandboxState]);

  useEffect(() => {
    if (!qrResult?.qrPayload) {
      setQrImageUrl('');
      return;
    }
    QRCode.toDataURL(qrResult.qrPayload, {
      width: 196,
      margin: 1,
      color: { dark: '#210513', light: '#FFFFFF' },
    })
      .then((url) => setQrImageUrl(url))
      .catch(() => setQrImageUrl(''));
  }, [qrResult?.qrPayload]);

  const handleCreateQr = async () => {
    setQrBusy(true);
    try {
      const res = await api.createDynamicQr({
        railId: qrRail,
        branchId: 1,
        amountNpr: Math.max(100, qrAmount),
        invoiceRef: `POS-${Date.now().toString().slice(-5)}`,
        remarks: `${pitchData.studioName} checkout`,
      });
      setQrResult(res.qr);
      onNotify(`Generated ${qrRail === 'fonepay_dynamic_qr' ? 'Fonepay' : 'NEPALPAY'} Dynamic QR (${res.qr.prn})`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'QR generation failed.');
    } finally {
      setQrBusy(false);
    }
  };

  const handleSimulateWebhook = async (tamperSignature: boolean) => {
    if (!qrResult) return;
    setQrBusy(true);
    try {
      await api.simulateQrWebhook({
        railId: qrResult.railId,
        prn: qrResult.prn,
        amountNpr: qrResult.amountNpr,
        tamperSignature,
      });
      onNotify(tamperSignature ? 'Tampered signature rejected (HTTP 401)' : 'Signed settlement webhook verified (HTTP 200)');
    } catch {
      // Expected 401 on tamper simulation; reload log to show rejected event
      onNotify(tamperSignature ? 'Tampered signature rejected (HTTP 401)' : 'Webhook verification failed.');
    } finally {
      await loadSandboxState();
      setQrBusy(false);
    }
  };

  const handleRunEligibility = async () => {
    setLoanBusy(true);
    try {
      const res = await api.checkLoanEligibility({
        adapterId: loanAdapter,
        studioName: pitchData.studioName,
        panNumber: pitchData.panNumber,
        verifiedMonthlyRevenueNpr: pitchData.verifiedMonthlyRevenueNpr,
        activeInvoicesCount: pitchData.activeInvoicesCount,
        vatCollectedNpr: pitchData.vatCollectedNpr,
        membershipsMrrNpr: pitchData.membershipsMrrNpr,
        activeMembersCount: pitchData.activeMembersCount,
        completedVisitsCount: pitchData.completedVisitsCount,
        qrToCashRatioPct: 68,
        signedConsentsCount: pitchData.signedConsentsCount,
        branchCount: Math.max(1, liveBranchCount),
      });
      setEligibility(res.eligibility);
      onNotify(`Eligibility checked via ${res.eligibility.partnerName} (${res.eligibility.creditBand})`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Eligibility check failed.');
    } finally {
      setLoanBusy(false);
    }
  };

  const handleCreateSandboxLoan = async () => {
    setLoanBusy(true);
    try {
      const amt = eligibility
        ? Math.min(1_000_000, Math.round(eligibility.preApprovedLimitNpr * 0.5))
        : 350_000;
      const res = await api.submitSandboxLoan({
        adapterId: loanAdapter,
        studioName: pitchData.studioName,
        applicantName: defaultApplicantName,
        contactPhone: defaultPhone,
        panNumber: pitchData.panNumber,
        requestedAmountNpr: Math.max(50_000, amt),
        tenureMonths: 12,
        bankRatePct: eligibility?.suggestedBankRatePct ?? 9.0,
        poliShareRatePct: eligibility?.poliShareRatePct ?? 2.5,
      });
      await loadSandboxState();
      onNotify(`Sandbox loan ${res.loan.refCode} submitted with consent ${res.consent.id}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Loan submission failed.');
    } finally {
      setLoanBusy(false);
    }
  };

  const handleAdvanceLoan = async (refCode: string) => {
    try {
      const res = await api.advanceSandboxLoan(refCode);
      await loadSandboxState();
      onNotify(`Webhook updated ${refCode} → ${res.loan.status.replace('_', ' ')}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not advance loan status.');
    }
  };

  const handleQuoteBnpl = async () => {
    setBnplBusy(true);
    try {
      const res = await api.quoteBnpl({
        adapterId: 'global_ime_sandbox',
        invoiceAmountNpr: Math.max(1000, bnplAmount),
      });
      setBnplOptions(res.options);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'BNPL quote failed.');
    } finally {
      setBnplBusy(false);
    }
  };

  const handleQuoteInsurance = async () => {
    setInsBusy(true);
    try {
      const res = await api.quoteInsuranceSandbox({
        adapterId: 'nepal_insurer_sandbox',
        studioName: pitchData.studioName,
        panNumber: pitchData.panNumber,
        inventoryValueNpr: inventoryAssetValueNpr,
        signedConsentsCount: pitchData.signedConsentsCount,
        loanAmountNpr: sandboxLoans[0]?.requestedAmountNpr ?? 500_000,
        headcount: Math.max(4, teamCount),
      });
      setInsQuote(res.quote);
      await loadSandboxState();
      onNotify(`Issued embedded insurance quote ${res.quote.quoteRef}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Insurance quote failed.');
    } finally {
      setInsBusy(false);
    }
  };

  const handleRevokeConsent = async (consentId: string) => {
    try {
      await api.revokeFinanceConsent(consentId);
      await loadSandboxState();
      onNotify(`Revoked data-sharing consent ${consentId}`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not revoke consent.');
    }
  };

  const effectivePitchData = useMemo(
    () => ({ ...pitchData, branchCount: Math.max(1, liveBranchCount) }),
    [pitchData, liveBranchCount],
  );
  const pitchHtmlPreview = useMemo(
    () => buildBankPitchBodyHtml(effectivePitchData),
    [effectivePitchData],
  );
  const pitchPreviewCss = useMemo(() => getBankPitchPreviewStyles(), []);

  if (mode === 'pitch') {
    return (
      <div className="space-y-5">
        <div className="flex flex-col gap-3 rounded-2xl border border-[#EFE2EA] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-display text-lg font-extrabold text-[#15050D]">
              1-Page Bank &amp; Insurer Partnership Brief
            </h2>
            <p className="text-xs text-[#6E5563]">
              Pre-filled with your studio’s live revenue, invoices, memberships, and signed consent count. Sized to fit cleanly on 1 A4 page.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                downloadBankPitchHtml(effectivePitchData);
                onNotify('Saved 1-page bank partnership brief (HTML)');
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#E5D5DF] bg-white px-4 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] cursor-pointer"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Save HTML</span>
            </button>
            <button
              type="button"
              onClick={() => {
                printBankPitchBrief(effectivePitchData);
                onNotify('Opening print preview for 1-page A4 brief');
              }}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full bg-[#A80D47] px-5 text-xs font-bold text-white shadow-[0_10px_22px_-12px_rgba(168,13,71,0.5)] hover:bg-[#890939] cursor-pointer"
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Print 1-Page Brief (A4)</span>
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-[24px] border border-[#E8D8E2] bg-[#F8F1F5] p-4 sm:p-7">
          <style dangerouslySetInnerHTML={{ __html: pitchPreviewCss }} />
          <div
            className="mx-auto max-w-[820px] rounded-xl bg-white p-5 shadow-[0_16px_40px_-24px_rgba(33,5,19,0.28)] sm:p-7"
            dangerouslySetInnerHTML={{ __html: pitchHtmlPreview }}
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-7">
      {/* Header strip */}
      <div className="flex flex-col gap-3 rounded-2xl border border-[#EFE2EA] bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#A80D47]">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Pluggable Finance Adapter Architecture · Sandbox</span>
          </p>
          <h2 className="mt-1 font-display text-xl font-extrabold text-[#15050D]">
            Live Bank, Dynamic QR &amp; Insurance API Demo
          </h2>
          <p className="mt-0.5 text-xs text-[#6E5563]">
            No bank credentials or money move here. Demonstrates the exact HMAC-SHA512 webhooks, NRB consent logs, and drop-in adapter interface you will share with partner BFIs.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadSandboxState()}
          className="inline-flex min-h-[38px] shrink-0 items-center gap-2 rounded-full border border-[#E5D5DF] bg-white px-4 text-xs font-semibold text-[#15050D] hover:border-[#A80D47] cursor-pointer"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh sandbox</span>
        </button>
      </div>

      {/* Adapter Registry */}
      <section className="space-y-3">
        <h3 className="font-display text-sm font-bold text-[#15050D]">
          Registered Adapters (Swap banks without changing POLI core)
        </h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
          {adapters.map((a) => {
            const active = a.status === 'active_sandbox';
            return (
              <div
                key={a.id}
                className={`rounded-2xl border p-4 ${
                  active
                    ? 'border-[#E6D4DF] bg-white'
                    : 'border-dashed border-[#E6DCE2] bg-[#FCF9FB]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#8A6A7C]">
                    {a.domain}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      active
                        ? 'bg-[#F0FDF4] text-[#15803D]'
                        : 'bg-[#F5EDF2] text-[#7A5C6E]'
                    }`}
                  >
                    {active ? 'Sandbox Active' : 'Planned Slot'}
                  </span>
                </div>
                <p className="mt-1.5 text-sm font-bold text-[#15050D]">{a.displayName}</p>
                <p className="text-[11px] text-[#6E5563]">{a.providerLabel}</p>
                <p className="mt-2 font-mono text-[10px] text-[#890939]">{a.authScheme}</p>
                <p className="mt-1 text-[11px] text-[#7A5C6E]">{a.nrbAlignedNote}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Interactive Simulators Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* 1. Dynamic QR + HMAC-SHA512 Webhook */}
        <section className="flex flex-col gap-4 rounded-[24px] border border-[#EFE2EA] bg-white p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF1F6] text-[#A80D47]">
              <QrCode className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-[#15050D]">
                Dynamic QR &amp; Webhook Security
              </h3>
              <p className="text-[11px] text-[#6E5563]">
                POST /api/finance/qr/create · HMAC-SHA512 verification
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <select
              value={qrRail}
              onChange={(e) => setQrRail(e.target.value as 'fonepay_dynamic_qr' | 'nepalpay_npi_qr')}
              className="min-h-[40px] rounded-xl border border-[#E5D5DF] bg-white px-3 text-xs font-semibold text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            >
              <option value="fonepay_dynamic_qr">Fonepay Dynamic QR</option>
              <option value="nepalpay_npi_qr">NEPALPAY QR (NCHL)</option>
            </select>
            <input
              type="number"
              min={100}
              step={100}
              value={qrAmount}
              onChange={(e) => setQrAmount(Number(e.target.value) || 0)}
              className="min-h-[40px] rounded-xl border border-[#E5D5DF] px-3 text-xs font-bold tabular-nums text-[#15050D] focus:border-[#A80D47] focus:outline-none"
              placeholder="Amount NPR"
            />
          </div>

          <button
            type="button"
            disabled={qrBusy}
            onClick={() => void handleCreateQr()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#15050D] text-xs font-bold text-white hover:bg-[#3A1026] disabled:opacity-50 cursor-pointer"
          >
            <QrCode className="h-3.5 w-3.5" />
            <span>Generate Dynamic EMVCo QR</span>
          </button>

          {qrResult && (
            <div className="flex flex-col gap-3 rounded-2xl border border-[#EFE2EA] bg-[#FDF9FB] p-4 sm:flex-row sm:items-center">
              {qrImageUrl && (
                <img
                  src={qrImageUrl}
                  alt={`Dynamic QR for ${qrResult.prn}`}
                  className="h-28 w-28 shrink-0 rounded-xl border border-[#E8D8E2] bg-white p-1.5"
                />
              )}
              <div className="min-w-0 flex-1 space-y-2">
                <div>
                  <p className="font-mono text-xs font-bold text-[#15050D]">{qrResult.prn}</p>
                  <p className="text-[11px] text-[#6E5563] tabular-nums">
                    {formatNpr(qrResult.amountNpr)} · Sig {qrResult.hmacSignaturePreview}
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={qrBusy}
                    onClick={() => void handleSimulateWebhook(false)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full bg-[#15803D] px-3.5 text-[11px] font-bold text-white hover:bg-[#166534] cursor-pointer"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>Simulate Paid Webhook</span>
                  </button>
                  <button
                    type="button"
                    disabled={qrBusy}
                    onClick={() => void handleSimulateWebhook(true)}
                    className="inline-flex min-h-[34px] items-center gap-1.5 rounded-full border border-[#FCA5A5] bg-[#FEF2F2] px-3.5 text-[11px] font-bold text-[#B91C1C] hover:bg-[#FEE2E2] cursor-pointer"
                  >
                    <ShieldAlert className="h-3.5 w-3.5" />
                    <span>Test Tampered Sig (401)</span>
                  </button>
                </div>
              </div>
            </div>
          )}
        </section>

        {/* 2. B2B Digital Lending / LOS Eligibility */}
        <section className="flex flex-col gap-4 rounded-[24px] border border-[#EFE2EA] bg-white p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF1F6] text-[#A80D47]">
              <Landmark className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-[#15050D]">
                MSME Loan Eligibility &amp; LOS Webhook
              </h3>
              <p className="text-[11px] text-[#6E5563]">
                NRB Guidelines · Unsecured up to NPR 1M / Secured up to 5M
              </p>
            </div>
          </div>

          <select
            value={loanAdapter}
            onChange={(e) => setLoanAdapter(e.target.value as 'global_ime_sandbox' | 'sftp_portal_fallback')}
            className="min-h-[40px] rounded-xl border border-[#E5D5DF] bg-white px-3 text-xs font-semibold text-[#15050D] focus:border-[#A80D47] focus:outline-none"
          >
            <option value="global_ime_sandbox">Global IME Bank (OpenAPI LOS Sandbox)</option>
            <option value="sftp_portal_fallback">Bank Portal / SFTP Fallback (Zero Core Change)</option>
          </select>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={loanBusy}
              onClick={() => void handleRunEligibility()}
              className="inline-flex min-h-[42px] flex-1 items-center justify-center gap-2 rounded-full bg-[#A80D47] px-4 text-xs font-bold text-white hover:bg-[#890939] disabled:opacity-50 cursor-pointer"
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              <span>Run Eligibility Check</span>
            </button>
            <button
              type="button"
              disabled={loanBusy}
              onClick={() => void handleCreateSandboxLoan()}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-full border border-[#E5D5DF] bg-white px-4 text-xs font-bold text-[#15050D] hover:border-[#A80D47] cursor-pointer"
            >
              <span>Submit Test Loan</span>
            </button>
          </div>

          {eligibility && (
            <div className="space-y-2 rounded-2xl border border-[#EFE2EA] bg-[#FDF9FB] p-4 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-[#15050D]">{eligibility.partnerName}</span>
                <span className="rounded-full bg-[#15050D] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  Band {eligibility.creditBand}
                </span>
              </div>
              <p className="font-display text-xl font-extrabold text-[#A80D47] tabular-nums">
                {formatNpr(eligibility.preApprovedLimitNpr)}
                <span className="ml-1.5 text-[11px] font-medium text-[#6E5563]">
                  pre-approved ({eligibility.suggestedBankRatePct}% bank + {eligibility.poliShareRatePct}% Poli)
                </span>
              </p>
              <p className="leading-relaxed text-[#5E3A50]">{eligibility.rationale}</p>
            </div>
          )}

          {sandboxLoans.length > 0 && (
            <div className="space-y-2">
              {sandboxLoans.slice(0, 3).map((loan) => {
                const badge = LOAN_STATUS_LABEL[loan.status];
                return (
                  <div
                    key={loan.refCode}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#EFE2EA] px-3 py-2.5 text-xs"
                  >
                    <div>
                      <span className="font-mono font-bold text-[#15050D]">{loan.refCode}</span>
                      <span className="mx-1.5 text-[#D8C7D1]">·</span>
                      <span className={`inline-block rounded-full border px-2 py-0.5 text-[10px] font-bold ${badge.cls}`}>
                        {badge.label}
                      </span>
                      <p className="mt-0.5 text-[11px] text-[#6E5563] tabular-nums">
                        {formatNpr(loan.requestedAmountNpr)} · EMI {formatNpr(loan.monthlyEmiNpr)}/mo · Consent {loan.consentId}
                      </p>
                    </div>
                    {loan.status !== 'disbursed' && (
                      <button
                        type="button"
                        onClick={() => void handleAdvanceLoan(loan.refCode)}
                        className="min-h-[30px] rounded-full bg-[#15050D] px-3 text-[10px] font-bold text-white hover:bg-[#3A1026] cursor-pointer"
                      >
                        Advance Webhook →
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 3. B2C Client EMI / BNPL Quote */}
        <section className="flex flex-col gap-4 rounded-[24px] border border-[#EFE2EA] bg-white p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF1F6] text-[#A80D47]">
              <Wallet className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-[#15050D]">
                B2C Client Treatment EMI / BNPL
              </h3>
              <p className="text-[11px] text-[#6E5563]">
                For bridal, laser, keratin &amp; skin packages · Bank pays studio upfront
              </p>
            </div>
          </div>

          <div className="flex gap-2">
            <input
              type="number"
              min={1000}
              step={1000}
              value={bnplAmount}
              onChange={(e) => setBnplAmount(Number(e.target.value) || 0)}
              className="min-h-[40px] flex-1 rounded-xl border border-[#E5D5DF] px-3 text-xs font-bold tabular-nums text-[#15050D] focus:border-[#A80D47] focus:outline-none"
            />
            <button
              type="button"
              disabled={bnplBusy}
              onClick={() => void handleQuoteBnpl()}
              className="inline-flex min-h-[40px] items-center rounded-full bg-[#15050D] px-5 text-xs font-bold text-white hover:bg-[#3A1026] cursor-pointer"
            >
              Quote EMI
            </button>
          </div>

          {bnplOptions.length > 0 && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              {bnplOptions.map((opt) => (
                <div
                  key={opt.tenureMonths}
                  className="rounded-xl border border-[#EFE2EA] bg-[#FDF9FB] p-3 text-xs"
                >
                  <p className="font-bold text-[#A80D47]">{opt.tenureMonths} Months</p>
                  <p className="mt-1 font-display text-base font-extrabold text-[#15050D] tabular-nums">
                    {formatNpr(opt.monthlyInstallmentNpr)}
                    <span className="text-[10px] font-normal text-[#7A5C6E]">/mo</span>
                  </p>
                  <p className="mt-1 text-[10px] text-[#6E5563]">
                    {opt.annualInterestPct === 0 ? '0% interest' : `${opt.annualInterestPct}% p.a.`} · MDR {opt.merchantDiscountFeePct}%
                  </p>
                  <p className="mt-0.5 text-[10px] font-semibold text-[#15803D] tabular-nums">
                    Studio gets {formatNpr(opt.studioUpfrontSettlementNpr)} upfront
                  </p>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* 4. Embedded Insurance API Quote */}
        <section className="flex flex-col gap-4 rounded-[24px] border border-[#EFE2EA] bg-white p-5">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#FDF1F6] text-[#A80D47]">
              <FileText className="h-4 w-4" />
            </span>
            <div>
              <h3 className="text-sm font-extrabold text-[#15050D]">
                Embedded Credit-Life &amp; Studio Insurance API
              </h3>
              <p className="text-[11px] text-[#6E5563]">
                De-risks unsecured MSME loans · Uses signed consent count for discount
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={insBusy}
            onClick={() => void handleQuoteInsurance()}
            className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full border border-[#A80D47] bg-white text-xs font-bold text-[#A80D47] hover:bg-[#FDF1F6] cursor-pointer"
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Call Partner Insurer Quote API</span>
          </button>

          {insQuote && (
            <div className="space-y-1.5 rounded-2xl border border-[#EFE2EA] bg-[#FDF9FB] p-4 text-xs">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-[#15050D]">{insQuote.quoteRef}</span>
                <span className="font-semibold text-[#15803D]">
                  {insQuote.consentDiscountPct > 0
                    ? `${insQuote.consentDiscountPct}% consent discount`
                    : 'Standard rate'}
                </span>
              </div>
              <div className="flex justify-between text-[#5E3A50] tabular-nums">
                <span>Credit-life (loan shield)</span>
                <span className="font-semibold">{formatNpr(insQuote.creditLifePremiumNpr)}/yr</span>
              </div>
              <div className="flex justify-between text-[#5E3A50] tabular-nums">
                <span>Chairs, tools &amp; stock</span>
                <span className="font-semibold">{formatNpr(insQuote.equipmentPremiumNpr)}/yr</span>
              </div>
              <div className="flex justify-between text-[#5E3A50] tabular-nums">
                <span>Treatment reaction liability</span>
                <span className="font-semibold">{formatNpr(insQuote.liabilityPremiumNpr)}/yr</span>
              </div>
              <div className="flex justify-between border-t border-[#EBDCE5] pt-1.5 font-extrabold text-[#15050D] tabular-nums">
                <span>Total annual bundle</span>
                <span>{formatNpr(insQuote.totalAnnualPremiumNpr)}</span>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Revocable NRB Consent Audit Log */}
      <section className="space-y-3 rounded-[24px] border border-[#EFE2EA] bg-white p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#A80D47]" />
            <h3 className="text-sm font-extrabold text-[#15050D]">
              Revocable Data-Consent Log (NRB Open Banking Readiness)
            </h3>
          </div>
          <span className="text-xs font-medium text-[#7A5C6E] tabular-nums">
            {consents.length} grant{consents.length === 1 ? '' : 's'}
          </span>
        </div>

        {consents.length === 0 ? (
          <p className="text-xs text-[#6E5563]">
            Click “Submit Test Loan” above to generate a timestamped, revocable NRB data-sharing consent grant.
          </p>
        ) : (
          <div className="divide-y divide-[#F2E9EE]">
            {consents.map((c) => (
              <div
                key={c.id}
                className="flex flex-col gap-2 py-3 text-xs sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-[#15050D]">{c.id}</span>
                    <span className="text-[#5E3A50]">{c.partnerName}</span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                        c.status === 'active'
                          ? 'bg-[#F0FDF4] text-[#15803D]'
                          : 'bg-[#FEF2F2] text-[#B91C1C]'
                      }`}
                    >
                      {c.status === 'active' ? 'Active' : 'Revoked'}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-[#7A5C6E]">
                    Shared: {c.sharedFields.join(', ')}
                  </p>
                </div>
                {c.status === 'active' && (
                  <button
                    type="button"
                    onClick={() => void handleRevokeConsent(c.id)}
                    className="min-h-[30px] shrink-0 rounded-full border border-[#FCA5A5] bg-white px-3 text-[11px] font-bold text-[#B91C1C] hover:bg-[#FEF2F2] cursor-pointer"
                  >
                    Revoke access
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Signed Webhook Event Log */}
      <section className="space-y-3 rounded-[24px] border border-[#EFE2EA] bg-white p-5">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-extrabold text-[#15050D]">
            Signed Webhook &amp; Audit Feed
          </h3>
          <span className="text-xs text-[#7A5C6E] tabular-nums">
            {webhookEvents.length} event{webhookEvents.length === 1 ? '' : 's'}
          </span>
        </div>

        {webhookEvents.length === 0 ? (
          <p className="text-xs text-[#6E5563]">
            Trigger a Dynamic QR webhook, loan submission, or insurance quote above to inspect signed payloads live.
          </p>
        ) : (
          <div className="divide-y divide-[#F2E9EE]">
            {webhookEvents.map((ev) => {
              const expanded = expandedEventId === ev.id;
              return (
                <div key={ev.id} className="py-2.5 text-xs">
                  <button
                    type="button"
                    onClick={() => setExpandedEventId(expanded ? null : ev.id)}
                    className="flex w-full items-center justify-between gap-2 text-left cursor-pointer"
                  >
                    <div className="min-w-0">
                      <span
                        className={`mr-2 inline-block rounded px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                          ev.signatureValid
                            ? 'bg-[#F0FDF4] text-[#15803D]'
                            : 'bg-[#FEF2F2] text-[#B91C1C]'
                        }`}
                      >
                        {ev.httpStatus} {ev.signatureAlg}
                      </span>
                      <span className="font-semibold text-[#15050D]">{ev.summary}</span>
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#7A5C6E]" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#7A5C6E]" />
                    )}
                  </button>
                  {expanded && (
                    <pre className="mt-2 overflow-x-auto rounded-xl bg-[#1A0712] p-3 font-mono text-[10px] text-[#FFE2EE]">
                      {JSON.stringify(ev.payload, null, 2)}
                    </pre>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};
