export type FinanceAdapterDomain = 'payment' | 'lending' | 'insurance';

export type PaymentRailId = 'fonepay_dynamic_qr' | 'nepalpay_npi_qr' | 'connectips_emandate';

export type LendingAdapterId =
  | 'global_ime_sandbox'
  | 'nabil_open_api'
  | 'nic_asia_api'
  | 'sftp_portal_fallback';

export type InsuranceAdapterId = 'nepal_insurer_sandbox' | 'micro_insurance_api';

export interface FinanceAdapterDescriptor {
  id: string;
  domain: FinanceAdapterDomain;
  displayName: string;
  providerLabel: string;
  status: 'active_sandbox' | 'planned';
  authScheme: string;
  webhookSupported: boolean;
  nrbAlignedNote: string;
}

export interface MerchantScorecard {
  studioName: string;
  panNumber: string;
  verifiedMonthlyRevenueNpr: number;
  activeInvoicesCount: number;
  vatCollectedNpr: number;
  membershipsMrrNpr: number;
  activeMembersCount: number;
  completedVisitsCount: number;
  qrToCashRatioPct: number;
  signedConsentsCount: number;
  branchCount: number;
}

export interface DynamicQrRequest {
  railId: PaymentRailId;
  branchId: number;
  amountNpr: number;
  invoiceRef: string;
  remarks?: string;
}

export interface DynamicQrResponse {
  railId: PaymentRailId;
  prn: string;
  amountNpr: number;
  currency: 'NPR';
  qrPayload: string;
  hmacSignaturePreview: string;
  expiresAt: string;
  webhookEndpoint: string;
  requestSample: Record<string, unknown>;
}

export interface WebhookEventLog {
  id: string;
  domain: FinanceAdapterDomain;
  adapterId: string;
  eventType: string;
  refCode: string;
  signatureValid: boolean;
  signatureAlg: string;
  httpStatus: number;
  summary: string;
  payload: Record<string, unknown>;
  receivedAt: string;
}

export interface ConsentGrantRecord {
  id: string;
  adapterId: string;
  partnerName: string;
  studioName: string;
  panNumber: string;
  purpose: string;
  sharedFields: string[];
  status: 'active' | 'revoked';
  grantedAt: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface LoanEligibilityResult {
  adapterId: LendingAdapterId;
  partnerName: string;
  eligible: boolean;
  nrbUnsecuredCapNpr: number;
  partnerSecuredCapNpr: number;
  preApprovedLimitNpr: number;
  suggestedBankRatePct: number;
  poliShareRatePct: number;
  creditBand: 'A+' | 'A' | 'B+';
  riskFlags: string[];
  rationale: string;
  checkedAt: string;
}

export interface RepaymentInstallment {
  installmentNo: number;
  dueDateISO: string;
  openingBalanceNpr: number;
  principalNpr: number;
  interestNpr: number;
  emiNpr: number;
  closingBalanceNpr: number;
}

export type SandboxLoanStatus = 'submitted' | 'under_review' | 'pre_approved' | 'disbursed';

export interface SandboxLoanRecord {
  refCode: string;
  adapterId: LendingAdapterId;
  partnerName: string;
  studioName: string;
  applicantName: string;
  contactPhone: string;
  panNumber: string;
  requestedAmountNpr: number;
  tenureMonths: number;
  bankRatePct: number;
  poliShareRatePct: number;
  monthlyEmiNpr: number;
  status: SandboxLoanStatus;
  consentId: string;
  schedule: RepaymentInstallment[];
  createdAt: string;
  updatedAt: string;
}

export interface BnplQuoteOption {
  tenureMonths: 3 | 6 | 12;
  annualInterestPct: number;
  processingFeeNpr: number;
  monthlyInstallmentNpr: number;
  totalPayableNpr: number;
  studioUpfrontSettlementNpr: number;
  merchantDiscountFeePct: number;
}

export interface InsuranceQuoteInput {
  adapterId: InsuranceAdapterId;
  studioName: string;
  panNumber: string;
  inventoryValueNpr: number;
  signedConsentsCount: number;
  loanAmountNpr: number;
  headcount: number;
}

export interface InsuranceQuoteResult {
  adapterId: InsuranceAdapterId;
  partnerName: string;
  quoteRef: string;
  sumInsuredNpr: number;
  creditLifePremiumNpr: number;
  equipmentPremiumNpr: number;
  liabilityPremiumNpr: number;
  consentDiscountPct: number;
  totalAnnualPremiumNpr: number;
  validUntil: string;
}

export interface PaymentRailAdapter {
  readonly descriptor: FinanceAdapterDescriptor;
  createDynamicQr(req: DynamicQrRequest, webhookSecret: string): DynamicQrResponse;
  verifyWebhookSignature(payloadStr: string, providedSig: string, webhookSecret: string): boolean;
}

export interface LendingPartnerAdapter {
  readonly descriptor: FinanceAdapterDescriptor;
  evaluateEligibility(scorecard: MerchantScorecard): LoanEligibilityResult;
  buildRepaymentSchedule(
    principalNpr: number,
    annualRatePct: number,
    tenureMonths: number,
  ): RepaymentInstallment[];
  quoteClientBnpl(invoiceAmountNpr: number): BnplQuoteOption[];
}

export interface InsurancePartnerAdapter {
  readonly descriptor: FinanceAdapterDescriptor;
  createQuote(input: InsuranceQuoteInput): InsuranceQuoteResult;
}
