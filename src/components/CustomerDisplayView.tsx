import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { CheckCircle2, Heart, Mail, QrCode, Receipt, Sparkles } from 'lucide-react';
import { api, type PosDisplaySnapshot } from '../lib/api.ts';
import { broadcastLocalPosDisplay, subscribePosDisplay } from '../lib/posDisplaySync.ts';

interface CustomerDisplayViewProps {
  branchId: number;
  standalone?: boolean;
  snapshotOverride?: PosDisplaySnapshot | null;
}

const TIP_OPTIONS = [0, 5, 10, 15];

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${Math.round(amount).toLocaleString()}`;
}

export function CustomerDisplayView({
  branchId,
  standalone = false,
  snapshotOverride = null,
}: CustomerDisplayViewProps) {
  const [liveSnapshot, setLiveSnapshot] = useState<PosDisplaySnapshot | null>(snapshotOverride);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [nowStr, setNowStr] = useState<string>(() =>
    new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
  );
  const [tipSubmitting, setTipSubmitting] = useState(false);
  const [receiptContact, setReceiptContact] = useState('');
  const [receiptSaved, setReceiptSaved] = useState(false);
  const [receiptSubmitting, setReceiptSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const snapshot = liveSnapshot ?? snapshotOverride;

  useEffect(() => {
    if (snapshotOverride) {
      setLiveSnapshot(snapshotOverride);
    }
  }, [snapshotOverride]);

  useEffect(() => {
    const unsub = subscribePosDisplay(branchId, (snap) => {
      setLiveSnapshot(snap);
      if (snap.screenState !== 'paid') {
        setReceiptSaved(false);
      }
    });
    return unsub;
  }, [branchId]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowStr(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 15000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let active = true;
    const payload = snapshot?.qrPayload || `POLI-PAY|BRANCH:${branchId}`;
    QRCode.toDataURL(payload, {
      width: 320,
      margin: 2,
      color: { dark: '#230418', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [snapshot?.qrPayload, branchId]);

  const handleSelectTip = async (pct: number) => {
    setTipSubmitting(true);
    setErrorMsg(null);
    try {
      const { snapshot: updated } = await api.submitCustomerTip(branchId, pct);
      setLiveSnapshot(updated);
      broadcastLocalPosDisplay(updated);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to apply tip.');
    } finally {
      setTipSubmitting(false);
    }
  };

  const handleSaveReceipt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!receiptContact.trim()) return;
    setReceiptSubmitting(true);
    setErrorMsg(null);
    try {
      const { snapshot: updated } = await api.submitReceiptContact(branchId, receiptContact.trim());
      setLiveSnapshot(updated);
      broadcastLocalPosDisplay(updated);
      setReceiptSaved(true);
      setReceiptContact('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Could not save receipt contact.');
    } finally {
      setReceiptSubmitting(false);
    }
  };

  const rootHeight = standalone ? 'min-h-screen' : 'h-full min-h-[540px]';
  const currency = snapshot?.currencyCode || 'NPR';

  return (
    <div
      className={`${rootHeight} flex flex-col bg-[#FDF9FB] text-[#230418] ${
        standalone ? 'p-6 md:p-10' : 'rounded-2xl border border-[#F0D6E4] overflow-hidden shadow-sm'
      }`}
    >
      {/* Top brand bar */}
      <header
        className={`flex items-center justify-between ${
          standalone ? 'pb-6 border-b border-[#F0D6E4]' : 'px-5 py-3.5 border-b border-[#F0D6E4] bg-white'
        }`}
      >
        <div className="flex items-center gap-3">
          <img
            src="/poli-icon.png"
            alt="Poli"
            className="h-9 w-9 rounded-xl object-cover shadow-sm"
          />
          <div>
            <p className="text-sm font-bold leading-tight text-[#230418]">
              {snapshot?.branchName || `Poli Studio #${branchId}`}
            </p>
            <p className="text-[11px] font-medium text-[#7A5468]">Customer Counter Display</p>
          </div>
        </div>
        <div className="text-right tabular-nums">
          <p className="text-sm font-semibold text-[#230418]">{nowStr}</p>
          <p className="text-[11px] text-[#7A5468]">Branch #{branchId}</p>
        </div>
      </header>

      {errorMsg && (
        <div className="mx-5 mt-3 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs text-rose-700">
          {errorMsg}
        </div>
      )}

      {/* Main screen body */}
      <main className={`flex-1 flex flex-col justify-center ${standalone ? 'max-w-4xl w-full mx-auto py-8' : 'p-5'}`}>
        {!snapshot || snapshot.screenState === 'idle' ? (
          <div className="grid gap-6 md:grid-cols-2 items-center rounded-3xl border border-[#F0D6E4] bg-white p-6 md:p-8 shadow-sm">
            <div className="space-y-4">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEBF3] px-3 py-1 text-xs font-semibold text-[#B91358]">
                <Sparkles className="h-3.5 w-3.5" />
                Welcome to Poli
              </div>
              <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-[#230418] leading-tight">
                Ready when you are, relax & shine.
              </h1>
              <p className="text-sm text-[#6E4A5D] leading-relaxed">
                Your treatment summary, gratuity selection, and instant QR payment code will appear
                right here during checkout.
              </p>
            </div>
            <div className="overflow-hidden rounded-2xl border border-[#F0D6E4] aspect-[4/3]">
              <img
                src="/assets/poli/service_bridal_glam.jpg"
                alt="Poli Studio"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        ) : snapshot.screenState === 'checkout' ? (
          <div className="rounded-3xl border border-[#F0D6E4] bg-white p-6 shadow-sm space-y-5">
            <div className="flex items-start justify-between gap-4 border-b border-[#F4E3EC] pb-4">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wide text-[#B91358]">
                  Order Summary
                </p>
                <h2 className="text-2xl font-bold text-[#230418]">
                  Hi {snapshot.customerName}
                </h2>
              </div>
              <span className="rounded-full bg-[#FCEBF3] px-3 py-1 text-xs font-semibold text-[#86093E]">
                {snapshot.paymentMethod}
              </span>
            </div>

            <div className="divide-y divide-[#F6EAF0] max-h-60 overflow-y-auto">
              {snapshot.lines.length === 0 ? (
                <p className="py-6 text-center text-sm text-[#7A5468]">Adding your items...</p>
              ) : (
                snapshot.lines.map((line) => (
                  <div key={line.id} className="flex items-center justify-between py-2.5 text-sm">
                    <div>
                      <p className="font-semibold text-[#230418]">{line.name}</p>
                      <p className="text-xs text-[#7A5468] tabular-nums">
                        {line.qty} × {formatMoney(currency, line.unitPrice)}
                      </p>
                    </div>
                    <p className="font-semibold text-[#230418] tabular-nums">
                      {formatMoney(currency, line.qty * line.unitPrice)}
                    </p>
                  </div>
                ))
              )}
            </div>

            <div className="space-y-1.5 border-t border-[#F4E3EC] pt-4 text-sm tabular-nums">
              <div className="flex justify-between text-[#6E4A5D]">
                <span>Subtotal</span>
                <span>{formatMoney(currency, snapshot.subtotal)}</span>
              </div>
              {snapshot.discountAmount > 0 && (
                <div className="flex justify-between text-emerald-700">
                  <span>Discount</span>
                  <span>-{formatMoney(currency, snapshot.discountAmount)}</span>
                </div>
              )}
              <div className="flex justify-between text-[#6E4A5D]">
                <span>VAT (13%)</span>
                <span>{formatMoney(currency, snapshot.taxAmount)}</span>
              </div>
              {snapshot.tipAmount > 0 && (
                <div className="flex justify-between text-[#B91358]">
                  <span>Tip ({snapshot.tipPercent}%)</span>
                  <span>{formatMoney(currency, snapshot.tipAmount)}</span>
                </div>
              )}
              <div className="flex items-baseline justify-between border-t border-[#F0D6E4] pt-3">
                <span className="text-base font-bold text-[#230418]">Total Due</span>
                <span className="text-3xl font-extrabold text-[#D91B60]">
                  {formatMoney(currency, snapshot.total)}
                </span>
              </div>
            </div>
          </div>
        ) : snapshot.screenState === 'tip' ? (
          <div className="rounded-3xl border border-[#F0D6E4] bg-white p-6 md:p-8 shadow-sm text-center space-y-6">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#FCEBF3] text-[#D91B60]">
              <Heart className="h-6 w-6" />
            </div>
            <div>
              <h2 className="text-2xl font-bold text-[#230418]">Add a tip for your artist?</h2>
              <p className="mt-1 text-sm text-[#6E4A5D]">
                100% of your gratuity goes directly to your care team.
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {TIP_OPTIONS.map((pct) => {
                const taxableBase = Math.max(0, snapshot.subtotal - snapshot.discountAmount);
                const tipVal = Math.round((taxableBase * pct) / 100);
                const active = snapshot.tipPercent === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    disabled={tipSubmitting}
                    onClick={() => void handleSelectTip(pct)}
                    className={`rounded-2xl border px-3 py-4 transition tabular-nums cursor-pointer ${
                      active
                        ? 'border-[#D91B60] bg-[#D91B60] text-white shadow-md'
                        : 'border-[#EBD0DE] bg-[#FDF9FB] text-[#230418] hover:border-[#D91B60]'
                    }`}
                  >
                    <p className="text-lg font-bold">{pct === 0 ? 'No Tip' : `${pct}%`}</p>
                    <p className={`mt-1 text-xs ${active ? 'text-white/90' : 'text-[#7A5468]'}`}>
                      {pct === 0 ? 'Skip' : formatMoney(currency, tipVal)}
                    </p>
                  </button>
                );
              })}
            </div>
            <div className="border-t border-[#F4E3EC] pt-4 flex items-center justify-between text-base tabular-nums">
              <span className="font-semibold text-[#6E4A5D]">Updated Total</span>
              <span className="text-2xl font-extrabold text-[#230418]">
                {formatMoney(currency, snapshot.total)}
              </span>
            </div>
          </div>
        ) : snapshot.screenState === 'awaiting_payment' ? (
          <div className="rounded-3xl border border-[#F0D6E4] bg-white p-6 md:p-8 shadow-sm grid gap-6 md:grid-cols-2 items-center">
            <div className="space-y-3 text-center md:text-left">
              <div className="inline-flex items-center gap-1.5 rounded-full bg-[#FCEBF3] px-3 py-1 text-xs font-semibold text-[#B91358]">
                <QrCode className="h-3.5 w-3.5" />
                Scan to Pay • {snapshot.paymentMethod}
              </div>
              <p className="text-sm text-[#6E4A5D]">Amount due for {snapshot.customerName}</p>
              <p className="text-4xl font-extrabold text-[#D91B60] tabular-nums">
                {formatMoney(currency, snapshot.total)}
              </p>
              {snapshot.tipAmount > 0 && (
                <p className="text-xs font-medium text-[#7A5468] tabular-nums">
                  Includes {formatMoney(currency, snapshot.tipAmount)} tip ({snapshot.tipPercent}%)
                </p>
              )}
              <p className="text-xs text-[#7A5468] pt-2">
                Open Fonepay, eSewa, or your banking app and scan the QR code to complete checkout.
              </p>
            </div>
            <div className="flex flex-col items-center justify-center rounded-2xl border border-[#F0D6E4] bg-[#FDF9FB] p-5">
              {qrDataUrl ? (
                <img
                  src={qrDataUrl}
                  alt="Payment QR Code"
                  className="h-52 w-52 rounded-xl bg-white p-2 shadow-sm"
                />
              ) : (
                <div className="h-52 w-52 flex items-center justify-center rounded-xl bg-white text-xs text-[#7A5468]">
                  Generating QR...
                </div>
              )}
              <p className="mt-3 text-[11px] font-mono text-[#7A5468] break-all text-center">
                {snapshot.qrPayload}
              </p>
            </div>
          </div>
        ) : (
          <div className="rounded-3xl border border-[#F0D6E4] bg-white p-6 md:p-8 shadow-sm text-center space-y-5">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-8 w-8" />
            </div>
            <div>
              <h2 className="text-3xl font-bold text-[#230418]">Thank you, {snapshot.customerName}!</h2>
              <p className="mt-1 text-sm text-[#6E4A5D] tabular-nums">
                Payment of <strong>{formatMoney(currency, snapshot.total)}</strong> received via{' '}
                {snapshot.paymentMethod}
              </p>
              {snapshot.receiptNumber && (
                <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#FDF9FB] border border-[#F0D6E4] px-3 py-1 text-xs font-mono text-[#6E4A5D]">
                  <Receipt className="h-3.5 w-3.5" />
                  Receipt {snapshot.receiptNumber}
                </p>
              )}
            </div>

            {receiptSaved || snapshot.receiptContact ? (
              <div className="mx-auto max-w-sm rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                Digital receipt queued for{' '}
                <strong>{snapshot.receiptContact || 'your contact'}</strong>.
              </div>
            ) : (
              <form onSubmit={handleSaveReceipt} className="mx-auto max-w-sm space-y-2.5 pt-2">
                <label className="block text-xs font-semibold text-[#6E4A5D]">
                  Want a digital copy? Enter your WhatsApp number or email
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B758A]" />
                    <input
                      type="text"
                      value={receiptContact}
                      onChange={(e) => setReceiptContact(e.target.value)}
                      placeholder="+977 98... or email"
                      className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] py-2.5 pl-9 pr-3 text-sm text-[#230418] focus:border-[#D91B60] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={receiptSubmitting || !receiptContact.trim()}
                    className="rounded-xl bg-[#D91B60] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#B91358] disabled:opacity-50 cursor-pointer"
                  >
                    Send
                  </button>
                </div>
              </form>
            )}
          </div>
        )}
      </main>

      <footer className="px-5 py-3 text-center text-[11px] text-[#8E697D] border-t border-[#F4E3EC] bg-white/70">
        Powered by Poli Studio POS • Real-time synced counter display
      </footer>
    </div>
  );
}
