import crypto from 'node:crypto';
import type {
  BnplQuoteOption,
  DynamicQrRequest,
  DynamicQrResponse,
  FinanceAdapterDescriptor,
  InsurancePartnerAdapter,
  InsuranceQuoteInput,
  InsuranceQuoteResult,
  LendingPartnerAdapter,
  LoanEligibilityResult,
  MerchantScorecard,
  PaymentRailAdapter,
  RepaymentInstallment,
} from './types.ts';

function hmacSha512Hex(secret: string, message: string): string {
  return crypto.createHmac('sha512', secret).update(message, 'utf8').digest('hex');
}

function safeEqualHex(a: string, b: string): boolean {
  try {
    const ba = Buffer.from(a, 'utf8');
    const bb = Buffer.from(b, 'utf8');
    if (ba.length !== bb.length) return false;
    return crypto.timingSafeEqual(ba, bb);
  } catch {
    return false;
  }
}

export function buildReducingSchedule(
  principalNpr: number,
  annualRatePct: number,
  tenureMonths: number,
): RepaymentInstallment[] {
  const safePrincipal = Math.max(0, Math.round(principalNpr));
  const safeMonths = Math.max(1, Math.min(60, Math.round(tenureMonths)));
  const r = annualRatePct / 12 / 100;
  const emi =
    r === 0
      ? safePrincipal / safeMonths
      : (safePrincipal * r * Math.pow(1 + r, safeMonths)) / (Math.pow(1 + r, safeMonths) - 1);

  const schedule: RepaymentInstallment[] = [];
  let balance = safePrincipal;
  const baseDate = new Date();

  for (let i = 1; i <= safeMonths; i++) {
    const due = new Date(baseDate.getFullYear(), baseDate.getMonth() + i, Math.min(28, baseDate.getDate()));
    const interest = Math.round(balance * r);
    const isLast = i === safeMonths;
    const principal = isLast ? balance : Math.min(balance, Math.round(emi - interest));
    const installmentEmi = principal + interest;
    const closing = Math.max(0, balance - principal);
    schedule.push({
      installmentNo: i,
      dueDateISO: due.toISOString().slice(0, 10),
      openingBalanceNpr: balance,
      principalNpr: principal,
      interestNpr: interest,
      emiNpr: installmentEmi,
      closingBalanceNpr: closing,
    });
    balance = closing;
  }

  return schedule;
}

export function computeBnplOptions(invoiceAmountNpr: number): BnplQuoteOption[] {
  const amount = Math.max(1000, Math.round(invoiceAmountNpr));
  const plans: Array<{ tenure: 3 | 6 | 12; rate: number; mdr: number; fee: number }> = [
    { tenure: 3, rate: 0, mdr: 2.5, fee: 0 },
    { tenure: 6, rate: 10.5, mdr: 3.0, fee: 250 },
    { tenure: 12, rate: 13.5, mdr: 3.5, fee: 450 },
  ];

  return plans.map((plan) => {
    const r = plan.rate / 12 / 100;
    const monthly =
      r === 0
        ? Math.round(amount / plan.tenure)
        : Math.round((amount * r * Math.pow(1 + r, plan.tenure)) / (Math.pow(1 + r, plan.tenure) - 1));
    const totalPayable = monthly * plan.tenure + plan.fee;
    const studioUpfront = Math.round(amount * (1 - plan.mdr / 100));
    return {
      tenureMonths: plan.tenure,
      annualInterestPct: plan.rate,
      processingFeeNpr: plan.fee,
      monthlyInstallmentNpr: monthly,
      totalPayableNpr: totalPayable,
      studioUpfrontSettlementNpr: studioUpfront,
      merchantDiscountFeePct: plan.mdr,
    };
  });
}

function buildEmvQrString(params: {
  merchantName: string;
  acquirerTag: string;
  prn: string;
  amountNpr: number;
}): string {
  const amountStr = params.amountNpr.toFixed(2);
  const name = params.merchantName.slice(0, 22).toUpperCase();
  return [
    '000201',
    '010212',
    `26${String(params.acquirerTag.length + params.prn.length + 8).padStart(2, '0')}00${String(params.acquirerTag.length).padStart(2, '0')}${params.acquirerTag}01${String(params.prn.length).padStart(2, '0')}${params.prn}`,
    '52047230',
    '5303524',
    `54${String(amountStr.length).padStart(2, '0')}${amountStr}`,
    '5802NP',
    `59${String(name.length).padStart(2, '0')}${name}`,
    '6009KATHMANDU',
    `62${String(params.prn.length + 4).padStart(2, '0')}01${String(params.prn.length).padStart(2, '0')}${params.prn}`,
    '6304A1B2',
  ].join('');
}

export const fonepayDynamicQrAdapter: PaymentRailAdapter = {
  descriptor: {
    id: 'fonepay_dynamic_qr',
    domain: 'payment',
    displayName: 'Fonepay Dynamic QR',
    providerLabel: 'Fonepay Payment Service (EMVCo)',
    status: 'active_sandbox',
    authScheme: 'HMAC-SHA512 request & webhook signing',
    webhookSupported: true,
    nrbAlignedNote: 'Interoperable NepalQR · Direct merchant settlement',
  },
  createDynamicQr(req: DynamicQrRequest, webhookSecret: string): DynamicQrResponse {
    const prn = `FP-${req.branchId}-${req.invoiceRef.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}-${Math.floor(1000 + Math.random() * 9000)}`;
    const amt = Math.max(1, Math.round(req.amountNpr));
    const message = `${amt},${prn},POLI_SANDBOX_MERCHANT,${req.remarks || 'POS'}`;
    const signature = hmacSha512Hex(webhookSecret, message);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    return {
      railId: 'fonepay_dynamic_qr',
      prn,
      amountNpr: amt,
      currency: 'NPR',
      qrPayload: buildEmvQrString({
        merchantName: 'POLI STUDIO',
        acquirerTag: 'fonepay.com.np',
        prn,
        amountNpr: amt,
      }),
      hmacSignaturePreview: signature.slice(0, 32) + '...',
      expiresAt,
      webhookEndpoint: '/api/finance/qr/simulate-webhook',
      requestSample: {
        merchantCode: 'POLI_NP_SANDBOX',
        prn,
        amount: amt,
        currency: 'NPR',
        remarks1: req.remarks || `Branch ${req.branchId} checkout`,
        dv: signature.slice(0, 24) + '…',
      },
    };
  },
  verifyWebhookSignature(payloadStr: string, providedSig: string, webhookSecret: string): boolean {
    const expected = hmacSha512Hex(webhookSecret, payloadStr);
    return safeEqualHex(expected, providedSig);
  },
};

export const nepalPayQrAdapter: PaymentRailAdapter = {
  descriptor: {
    id: 'nepalpay_npi_qr',
    domain: 'payment',
    displayName: 'NEPALPAY QR (NCHL / NPI)',
    providerLabel: 'Nepal Clearing House Limited',
    status: 'active_sandbox',
    authScheme: 'RSA keypair + Bearer token + /nQR/v1/validate',
    webhookSupported: true,
    nrbAlignedNote: 'National Payment Switch · Bank-to-bank instant settlement',
  },
  createDynamicQr(req: DynamicQrRequest, webhookSecret: string): DynamicQrResponse {
    const prn = `NPI-${req.branchId}-${Math.floor(100000 + Math.random() * 899999)}`;
    const amt = Math.max(1, Math.round(req.amountNpr));
    const message = `${prn}|${amt}|NPR|${req.branchId}`;
    const signature = hmacSha512Hex(webhookSecret, message);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    return {
      railId: 'nepalpay_npi_qr',
      prn,
      amountNpr: amt,
      currency: 'NPR',
      qrPayload: buildEmvQrString({
        merchantName: 'POLI NEPALPAY',
        acquirerTag: 'nchl.com.np',
        prn,
        amountNpr: amt,
      }),
      hmacSignaturePreview: signature.slice(0, 32) + '...',
      expiresAt,
      webhookEndpoint: '/api/finance/qr/simulate-webhook',
      requestSample: {
        instructionId: prn,
        amount: amt,
        acquirerId: 'NCHL_NPI_SANDBOX',
        merchantId: `POLI-BR-${req.branchId}`,
        endpoint: '/nQR/v1/validate',
        tokenDigest: signature.slice(0, 24) + '…',
      },
    };
  },
  verifyWebhookSignature(payloadStr: string, providedSig: string, webhookSecret: string): boolean {
    const expected = hmacSha512Hex(webhookSecret, payloadStr);
    return safeEqualHex(expected, providedSig);
  },
};

export const globalImeLendingAdapter: LendingPartnerAdapter = {
  descriptor: {
    id: 'global_ime_sandbox',
    domain: 'lending',
    displayName: 'Global IME Bank (Sandbox)',
    providerLabel: 'Commercial Bank Class A · Digital SME Desk',
    status: 'active_sandbox',
    authScheme: 'OAuth 2.0 + Consented Revenue API + Signed Webhook',
    webhookSupported: true,
    nrbAlignedNote: 'Unsecured digital MSME up to NPR 1M · Partner-backed up to NPR 5M',
  },
  evaluateEligibility(scorecard: MerchantScorecard): LoanEligibilityResult {
    const monthly = Math.max(50_000, scorecard.verifiedMonthlyRevenueNpr);
    const nrbUnsecuredCapNpr = 1_000_000;
    const partnerSecuredCapNpr = 5_000_000;
    const riskFlags: string[] = [];

    if (!scorecard.panNumber || scorecard.panNumber.length < 6) {
      riskFlags.push('PAN missing or unverified');
    }
    if (scorecard.qrToCashRatioPct < 35) {
      riskFlags.push('Low digital QR share (<35%) — enable Dynamic QR POS to raise tier');
    }
    if (scorecard.signedConsentsCount === 0) {
      riskFlags.push('No signed client consent records attached yet');
    }

    const creditBand: 'A+' | 'A' | 'B+' =
      riskFlags.length === 0 && monthly >= 200_000 ? 'A+' : riskFlags.length <= 1 ? 'A' : 'B+';

    const multiplier = creditBand === 'A+' ? 3 : creditBand === 'A' ? 2 : 1;
    const preApprovedLimitNpr = Math.min(partnerSecuredCapNpr, monthly * multiplier);
    const bankRatePct = creditBand === 'A+' ? 8.5 : creditBand === 'A' ? 9.0 : 9.5;

    return {
      adapterId: 'global_ime_sandbox',
      partnerName: 'Global IME Bank (Sandbox)',
      eligible: monthly >= 40_000,
      nrbUnsecuredCapNpr,
      partnerSecuredCapNpr,
      preApprovedLimitNpr,
      suggestedBankRatePct: bankRatePct,
      poliShareRatePct: 2.5,
      creditBand,
      riskFlags,
      rationale: `Assessed ${scorecard.branchCount} branch(es), ${scorecard.activeInvoicesCount} active IRD invoices, and ${scorecard.qrToCashRatioPct}% digital settlement share. Unsecured digital disbursement eligible up to NPR 10,00,000 under NRB Digital Lending Guidelines; higher amounts route to secured partner review.`,
      checkedAt: new Date().toISOString(),
    };
  },
  buildRepaymentSchedule: buildReducingSchedule,
  quoteClientBnpl: computeBnplOptions,
};

export const sftpPortalFallbackAdapter: LendingPartnerAdapter = {
  descriptor: {
    id: 'sftp_portal_fallback',
    domain: 'lending',
    displayName: 'Bank Portal / SFTP Fallback',
    providerLabel: 'For BFIs without live LOS APIs yet',
    status: 'active_sandbox',
    authScheme: 'Signed JSON revenue packet + PGP / SFTP handoff',
    webhookSupported: false,
    nrbAlignedNote: 'Lets any Class A/B bank run a 90-day pilot immediately',
  },
  evaluateEligibility(scorecard: MerchantScorecard): LoanEligibilityResult {
    const monthly = Math.max(50_000, scorecard.verifiedMonthlyRevenueNpr);
    return {
      adapterId: 'sftp_portal_fallback',
      partnerName: 'Partner Bank Portal (Fallback)',
      eligible: true,
      nrbUnsecuredCapNpr: 1_000_000,
      partnerSecuredCapNpr: 3_000_000,
      preApprovedLimitNpr: Math.min(3_000_000, monthly * 2),
      suggestedBankRatePct: 9.75,
      poliShareRatePct: 2.25,
      creditBand: 'A',
      riskFlags: ['Manual credit officer confirmation required via SFTP/portal pack'],
      rationale:
        'Generates a standardized, consent-attached JSON/PDF underwriting packet so banks without open APIs can approve pilots in days instead of waiting on core-banking upgrades.',
      checkedAt: new Date().toISOString(),
    };
  },
  buildRepaymentSchedule: buildReducingSchedule,
  quoteClientBnpl: computeBnplOptions,
};

export const nepalInsurerSandboxAdapter: InsurancePartnerAdapter = {
  descriptor: {
    id: 'nepal_insurer_sandbox',
    domain: 'insurance',
    displayName: 'Licensed Partner Insurer (Sandbox)',
    providerLabel: 'Embedded Credit-Life, Asset & Liability API',
    status: 'active_sandbox',
    authScheme: 'Mutual TLS + API Key + Policy PDF Webhook',
    webhookSupported: true,
    nrbAlignedNote: 'Nepal Insurance Authority compliant · Corporate agent / partner model',
  },
  createQuote(input: InsuranceQuoteInput): InsuranceQuoteResult {
    const consentDiscountPct = input.signedConsentsCount > 0 ? 12 : 0;
    const creditLifePremiumNpr = Math.max(4_200, Math.round(Math.max(0, input.loanAmountNpr) * 0.0085));
    const equipmentSum = Math.max(450_000, input.inventoryValueNpr + 350_000);
    const equipmentPremiumNpr = Math.max(6_500, Math.round(equipmentSum * 0.011));
    const liabilityBase = 14_500;
    const liabilityPremiumNpr = Math.round(liabilityBase * (1 - consentDiscountPct / 100));
    const sumInsuredNpr = Math.max(0, input.loanAmountNpr) + equipmentSum + 1_000_000;
    const totalAnnualPremiumNpr = creditLifePremiumNpr + equipmentPremiumNpr + liabilityPremiumNpr;

    return {
      adapterId: 'nepal_insurer_sandbox',
      partnerName: 'Licensed Partner Insurer (Sandbox)',
      quoteRef: `NIA-Q-${Math.floor(10000 + Math.random() * 89999)}`,
      sumInsuredNpr,
      creditLifePremiumNpr,
      equipmentPremiumNpr,
      liabilityPremiumNpr,
      consentDiscountPct,
      totalAnnualPremiumNpr,
      validUntil: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10),
    };
  },
};

export const PLANNED_FINANCE_ADAPTERS: FinanceAdapterDescriptor[] = [
  {
    id: 'connectips_emandate',
    domain: 'payment',
    displayName: 'connectIPS Auto-Debit / e-Mandate',
    providerLabel: 'NCHL Standing Instructions',
    status: 'planned',
    authScheme: 'RSA + e-Mandate customer token',
    webhookSupported: true,
    nrbAlignedNote: 'Automated monthly EMI sweep directly from studio bank account',
  },
  {
    id: 'nabil_open_api',
    domain: 'lending',
    displayName: 'Nabil Bank Open API',
    providerLabel: 'Commercial Bank Class A',
    status: 'planned',
    authScheme: 'OAuth 2.0 + mTLS OpenAPI',
    webhookSupported: true,
    nrbAlignedNote: 'Drop-in LendingPartnerAdapter — zero POLI core changes',
  },
  {
    id: 'nic_asia_api',
    domain: 'lending',
    displayName: 'NIC Asia Digital Lending API',
    providerLabel: 'Commercial Bank Class A',
    status: 'planned',
    authScheme: 'OAuth 2.0 + Signed Webhooks',
    webhookSupported: true,
    nrbAlignedNote: 'Drop-in LendingPartnerAdapter — multi-bank competitive offers',
  },
  {
    id: 'micro_insurance_api',
    domain: 'insurance',
    displayName: 'Micro-Insurance Treatment Shield',
    providerLabel: 'Per-booking reaction/cancellation cover',
    status: 'planned',
    authScheme: 'REST API + Consent PDF attachment',
    webhookSupported: true,
    nrbAlignedNote: 'Triggered automatically when client signs Consent Certificate',
  },
];
