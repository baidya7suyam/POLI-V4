export type PosDisplayScreenState =
  | 'idle'
  | 'checkout'
  | 'tip'
  | 'awaiting_payment'
  | 'paid';

export interface PosDisplayLine {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  kind: 'service' | 'retail';
}

export interface PosDisplaySnapshot {
  branchId: number;
  branchName: string;
  currencyCode: string;
  screenState: PosDisplayScreenState;
  customerName: string;
  lines: PosDisplayLine[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  tipPercent: number;
  tipAmount: number;
  total: number;
  paymentMethod: 'Fonepay QR' | 'eSewa' | 'Card' | 'Cash';
  qrPayload: string;
  receiptNumber: string | null;
  receiptContact: string | null;
  updatedAt: string;
  version: number;
}

const displayMap = new Map<number, PosDisplaySnapshot>();

export function getPosDisplayState(
  branchId: number,
  branchName = 'Poli Studio',
  currencyCode = 'NPR',
): PosDisplaySnapshot {
  const existing = displayMap.get(branchId);
  if (existing) return existing;

  const initial: PosDisplaySnapshot = {
    branchId,
    branchName,
    currencyCode,
    screenState: 'idle',
    customerName: 'Guest',
    lines: [],
    subtotal: 0,
    discountAmount: 0,
    taxAmount: 0,
    tipPercent: 0,
    tipAmount: 0,
    total: 0,
    paymentMethod: 'Fonepay QR',
    qrPayload: `POLI-PAY|BRANCH:${branchId}|READY`,
    receiptNumber: null,
    receiptContact: null,
    updatedAt: new Date().toISOString(),
    version: 1,
  };
  displayMap.set(branchId, initial);
  return initial;
}

export function updatePosDisplayState(
  branchId: number,
  patch: Partial<PosDisplaySnapshot>,
): PosDisplaySnapshot {
  const current = getPosDisplayState(
    branchId,
    patch.branchName || 'Poli Studio',
    patch.currencyCode || 'NPR',
  );

  const next: PosDisplaySnapshot = {
    ...current,
    ...patch,
    branchId,
    updatedAt: new Date().toISOString(),
    version: current.version + 1,
  };
  displayMap.set(branchId, next);
  return next;
}

export function applyCustomerTip(branchId: number, tipPercent: number): PosDisplaySnapshot {
  const current = getPosDisplayState(branchId);
  const safePct = Math.max(0, Math.min(30, Math.round(tipPercent)));
  const taxableBase = Math.max(0, current.subtotal - current.discountAmount);
  const tipAmount = Math.round((taxableBase * safePct) / 100);
  const total = Math.max(0, taxableBase + current.taxAmount + tipAmount);

  return updatePosDisplayState(branchId, {
    tipPercent: safePct,
    tipAmount,
    total,
  });
}

export function saveCustomerReceiptContact(
  branchId: number,
  contact: string,
): PosDisplaySnapshot {
  return updatePosDisplayState(branchId, {
    receiptContact: contact.trim() || null,
  });
}
