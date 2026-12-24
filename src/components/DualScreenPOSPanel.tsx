import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Barcode,
  Check,
  Columns2,
  Copy,
  ExternalLink,
  Heart,
  Minus,
  Monitor,
  Plus,
  Printer,
  QrCode,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Usb,
  Wallet,
} from 'lucide-react';
import {
  api,
  type PosDisplayLine,
  type PosDisplayScreenState,
  type PosDisplaySnapshot,
  type SalonOutlet,
  type ServiceOffering,
} from '../lib/api.ts';
import { publishPosDisplay, subscribePosDisplay } from '../lib/posDisplaySync.ts';
import {
  connectSerialPrinter,
  isWebSerialSupported,
  printThermalReceiptHtml,
  sendCashDrawerPulse,
  useBarcodeScanner,
  type SerialPortLike,
} from '../lib/posHardware.ts';
import { CustomerDisplayView } from './CustomerDisplayView.tsx';

interface DualScreenPOSPanelProps {
  onNotify?: (msg: string) => void;
}

interface CatalogProduct {
  id: string;
  sku: string;
  name: string;
  price: number;
  kind: 'service' | 'retail';
}

const RETAIL_QUICK_SKUS: CatalogProduct[] = [
  { id: 'sku-cuticle-oil', sku: 'POLI-101', name: 'Botanical Cuticle Oil 15ml', price: 850, kind: 'retail' },
  { id: 'sku-lash-serum', sku: 'POLI-102', name: 'Peptide Lash Serum', price: 1450, kind: 'retail' },
  { id: 'sku-gel-kit', sku: 'POLI-103', name: 'Home Gloss Care Kit', price: 2200, kind: 'retail' },
  { id: 'sku-sheet-mask', sku: 'POLI-104', name: 'Hydra Rose Sheet Mask', price: 450, kind: 'retail' },
];

const PAYMENT_METHODS: PosDisplaySnapshot['paymentMethod'][] = [
  'Fonepay QR',
  'eSewa',
  'Card',
  'Cash',
];

function formatMoney(currency: string, amount: number): string {
  return `${currency} ${Math.round(amount).toLocaleString()}`;
}

export function DualScreenPOSPanel({ onNotify }: DualScreenPOSPanelProps) {
  const [branches, setBranches] = useState<SalonOutlet[]>([]);
  const [selectedBranchId, setSelectedBranchId] = useState<number>(1);
  const [services, setServices] = useState<ServiceOffering[]>([]);
  const [customerName, setCustomerName] = useState('Aarohi Shrestha');
  const [cart, setCart] = useState<PosDisplayLine[]>([]);
  const [discountAmount, setDiscountAmount] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] =
    useState<PosDisplaySnapshot['paymentMethod']>('Fonepay QR');
  const [barcodeInput, setBarcodeInput] = useState('');
  const [paperWidth, setPaperWidth] = useState<80 | 58>(80);
  const [splitPreview, setSplitPreview] = useState(true);
  const [liveDisplay, setLiveDisplay] = useState<PosDisplaySnapshot | null>(null);
  const [tipPercent, setTipPercent] = useState(0);
  const [receiptNumber, setReceiptNumber] = useState<string | null>(null);
  const [pairingQrUrl, setPairingQrUrl] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [serialLabel, setSerialLabel] = useState<string | null>(null);
  const serialPortRef = useRef<SerialPortLike | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  const activeBranch = useMemo(
    () => branches.find((b) => b.id === selectedBranchId) || branches[0],
    [branches, selectedBranchId],
  );
  const currency = activeBranch?.currency_code || 'NPR';

  const displayUrl = useMemo(() => {
    if (typeof window === 'undefined') return `/?customer_display=${selectedBranchId}`;
    return `${window.location.origin}/?customer_display=${selectedBranchId}`;
  }, [selectedBranchId]);

  useEffect(() => {
    api
      .getSalons()
      .then(({ salons }) => {
        setBranches(salons);
        if (salons.length > 0 && !salons.some((s) => s.id === selectedBranchId)) {
          setSelectedBranchId(salons[0].id);
        }
      })
      .catch((err) => onNotify?.(err instanceof Error ? err.message : 'Failed to load branches.'));
  }, []);

  useEffect(() => {
    api
      .getServiceCatalog(selectedBranchId)
      .then(({ services: list }) => setServices(list))
      .catch(() => setServices([]));
  }, [selectedBranchId]);

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(displayUrl, {
      width: 180,
      margin: 1,
      color: { dark: '#230418', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setPairingQrUrl(url);
      })
      .catch(() => {
        if (active) setPairingQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [displayUrl]);

  // Listen for customer-side interactions (e.g. tip selection or receipt contact)
  useEffect(() => {
    const unsub = subscribePosDisplay(selectedBranchId, (snap) => {
      setLiveDisplay(snap);
      setTipPercent(snap.tipPercent);
    });
    return unsub;
  }, [selectedBranchId]);

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty * item.unitPrice, 0),
    [cart],
  );
  const safeDiscount = Math.min(subtotal, Math.max(0, discountAmount));
  const taxableBase = Math.max(0, subtotal - safeDiscount);
  const taxAmount = Math.round(taxableBase * 0.13);
  const tipAmount = Math.round((taxableBase * tipPercent) / 100);
  const grandTotal = Math.max(0, taxableBase + taxAmount + tipAmount);

  const catalogItems = useMemo<CatalogProduct[]>(() => {
    const mappedServices: CatalogProduct[] = services.slice(0, 8).map((s) => ({
      id: `svc-${s.id}`,
      sku: `SVC-${s.id}`,
      name: s.name,
      price: s.price_amount,
      kind: 'service',
    }));
    return [...mappedServices, ...RETAIL_QUICK_SKUS];
  }, [services]);

  const addToCart = useCallback((item: CatalogProduct) => {
    setReceiptNumber(null);
    setCart((prev) => {
      const existing = prev.find((l) => l.id === item.id);
      if (existing) {
        return prev.map((l) => (l.id === item.id ? { ...l, qty: l.qty + 1 } : l));
      }
      return [...prev, { id: item.id, name: item.name, qty: 1, unitPrice: item.price, kind: item.kind }];
    });
  }, []);

  const handleBarcodeMatch = useCallback(
    (rawCode: string) => {
      const code = rawCode.trim().toUpperCase();
      if (!code) return;
      const match = catalogItems.find(
        (item) => item.sku.toUpperCase() === code || item.name.toUpperCase().includes(code),
      );
      if (match) {
        addToCart(match);
        onNotify?.(`Scanned: ${match.name}`);
      } else {
        onNotify?.(`No service/SKU matched "${rawCode}". Try POLI-101 or SVC-1.`);
      }
    },
    [catalogItems, addToCart, onNotify],
  );

  // Keyboard-wedge barcode scanner listener
  useBarcodeScanner(true, handleBarcodeMatch);

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((line) => (line.id === id ? { ...line, qty: line.qty + delta } : line))
        .filter((line) => line.qty > 0),
    );
  };

  const pushState = async (
    screenState: PosDisplayScreenState,
    overrides?: Partial<PosDisplaySnapshot>,
  ) => {
    setBusyAction(true);
    try {
      const nextReceipt = overrides?.receiptNumber !== undefined ? overrides.receiptNumber : receiptNumber;
      const qrPayload =
        overrides?.qrPayload ||
        `${paymentMethod.toUpperCase().replace(/\s+/g, '')}|BRANCH:${selectedBranchId}|AMT:${grandTotal}|CURR:${currency}|REF:${nextReceipt || 'PENDING'}`;

      const updated = await publishPosDisplay(selectedBranchId, {
        branchName: activeBranch?.name || `Poli Studio #${selectedBranchId}`,
        currencyCode: currency,
        screenState,
        customerName: customerName.trim() || 'Guest',
        lines: screenState === 'idle' ? [] : cart,
        subtotal: screenState === 'idle' ? 0 : subtotal,
        discountAmount: screenState === 'idle' ? 0 : safeDiscount,
        taxAmount: screenState === 'idle' ? 0 : taxAmount,
        tipPercent: screenState === 'idle' ? 0 : tipPercent,
        tipAmount: screenState === 'idle' ? 0 : tipAmount,
        total: screenState === 'idle' ? 0 : grandTotal,
        paymentMethod,
        qrPayload,
        receiptNumber: screenState === 'idle' ? null : nextReceipt,
        receiptContact: screenState === 'idle' ? null : overrides?.receiptContact,
      });
      setLiveDisplay(updated);
      if (screenState === 'idle') {
        setCart([]);
        setDiscountAmount(0);
        setTipPercent(0);
        setReceiptNumber(null);
      }
      onNotify?.(
        screenState === 'idle'
          ? 'Customer display reset to welcome screen.'
          : screenState === 'checkout'
            ? 'Cart pushed to customer screen.'
            : screenState === 'tip'
              ? 'Tip prompt active on customer screen.'
              : screenState === 'awaiting_payment'
                ? 'Live payment QR shown on customer screen.'
                : 'Payment confirmed on both screens.',
      );
    } catch (err) {
      onNotify?.(err instanceof Error ? err.message : 'Failed to sync customer screen.');
    } finally {
      setBusyAction(false);
    }
  };

  const handleConfirmPaid = async () => {
    const newRef = `RCP-${selectedBranchId}-${String(Date.now()).slice(-6)}`;
    setReceiptNumber(newRef);
    await pushState('paid', { receiptNumber: newRef, receiptContact: null });
  };

  const handlePrintThermal = () => {
    if (cart.length === 0) {
      onNotify?.('Add at least one item before printing a receipt.');
      return;
    }
    const ref = receiptNumber || `RCP-${selectedBranchId}-${String(Date.now()).slice(-6)}`;
    printThermalReceiptHtml({
      branchName: activeBranch?.name || `Poli Studio #${selectedBranchId}`,
      branchLocation: activeBranch ? `${activeBranch.area}, ${activeBranch.city}` : undefined,
      receiptNumber: ref,
      issuedAt: new Date().toLocaleString(),
      customerName: customerName.trim() || 'Guest',
      currencyCode: currency,
      lines: cart,
      subtotal,
      discountAmount: safeDiscount,
      taxAmount,
      tipAmount,
      total: grandTotal,
      paymentMethod,
      paperWidthMm: paperWidth,
    });
    onNotify?.(`Opened ${paperWidth}mm thermal print preview.`);
  };

  const handleConnectSerial = async () => {
    const res = await connectSerialPrinter();
    if (res.ok && res.port) {
      serialPortRef.current = res.port;
      setSerialLabel(res.label || 'Connected');
      onNotify?.(`Hardware connected: ${res.label}`);
    } else if (res.error) {
      onNotify?.(res.error);
    }
  };

  const handleOpenCashDrawer = async () => {
    const res = await sendCashDrawerPulse(serialPortRef.current);
    onNotify?.(res.message);
  };

  const handleCopyDisplayUrl = async () => {
    try {
      await navigator.clipboard.writeText(displayUrl);
      setCopiedUrl(true);
      onNotify?.('Customer display URL copied.');
      setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      onNotify?.('Copy failed — select the URL manually.');
    }
  };

  return (
    <div className="space-y-5">
      {/* Top hardware & dual-screen control strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label className="block text-[11px] font-semibold uppercase tracking-wide text-[#86093E]">
              Active Branch
            </label>
            <select
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(Number(e.target.value))}
              className="mt-0.5 rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-1.5 text-sm font-semibold text-[#230418] focus:border-[#D91B60] focus:outline-none"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.city})
                </option>
              ))}
            </select>
          </div>
          <div className="h-8 w-px bg-[#F0D6E4] hidden sm:block" />
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleConnectSerial}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-xs font-semibold text-[#230418] hover:border-[#D91B60] cursor-pointer"
            >
              <Usb className="h-3.5 w-3.5 text-[#D91B60]" />
              {serialLabel ? serialLabel : isWebSerialSupported() ? 'Pair Serial Printer' : 'Hardware Ready'}
            </button>
            <button
              type="button"
              onClick={handleOpenCashDrawer}
              className="inline-flex items-center gap-1.5 rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-xs font-semibold text-[#230418] hover:border-[#D91B60] cursor-pointer"
            >
              <Wallet className="h-3.5 w-3.5 text-[#D91B60]" />
              Open Cash Drawer
            </button>
            <div className="inline-flex rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] p-0.5 text-xs">
              {([80, 58] as const).map((w) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setPaperWidth(w)}
                  className={`rounded-lg px-2.5 py-1 font-semibold cursor-pointer ${
                    paperWidth === w ? 'bg-[#D91B60] text-white' : 'text-[#6E4A5D]'
                  }`}
                >
                  {w}mm
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSplitPreview((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer transition ${
              splitPreview
                ? 'bg-[#D91B60] text-white shadow-sm'
                : 'border border-[#E5C9D8] bg-white text-[#230418] hover:border-[#D91B60]'
            }`}
          >
            <Columns2 className="h-3.5 w-3.5" />
            {splitPreview ? 'Hide Split Preview' : 'Split Preview (Dual Screen)'}
          </button>
          <a
            href={displayUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D91B60]/40 bg-[#FCEBF3] px-3 py-2 text-xs font-semibold text-[#B91358] hover:bg-[#FADBE9]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Customer Window
          </a>
        </div>
      </div>

      {/* Main split workspace */}
      <div className={`grid gap-5 ${splitPreview ? 'xl:grid-cols-12' : 'grid-cols-1'}`}>
        {/* Receptionist Terminal */}
        <div className={`${splitPreview ? 'xl:col-span-7' : ''} space-y-4`}>
          <div className="rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Monitor className="h-4 w-4 text-[#D91B60]" />
                <h3 className="text-sm font-bold text-[#230418]">Receptionist Screen</h3>
              </div>
              <span className="text-[11px] font-medium text-[#7A5468] tabular-nums">
                Display v{liveDisplay?.version ?? 1} • {liveDisplay?.screenState ?? 'idle'}
              </span>
            </div>

            {/* Barcode / SKU input */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-[#6E4A5D] mb-1">
                  Client Name
                </label>
                <input
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-2 text-sm text-[#230418] focus:border-[#D91B60] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-[#6E4A5D] mb-1">
                  Barcode / SKU Scanner (or press Enter)
                </label>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleBarcodeMatch(barcodeInput);
                    setBarcodeInput('');
                  }}
                  className="flex gap-1.5"
                >
                  <div className="relative flex-1">
                    <Barcode className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#9B758A]" />
                    <input
                      data-scanner="true"
                      type="text"
                      value={barcodeInput}
                      onChange={(e) => setBarcodeInput(e.target.value)}
                      placeholder="POLI-101 or SVC-1"
                      className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] py-2 pl-8 pr-3 text-sm font-mono text-[#230418] focus:border-[#D91B60] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-xl bg-[#230418] px-3 py-2 text-xs font-semibold text-white hover:bg-[#3A0C29] cursor-pointer"
                  >
                    Add
                  </button>
                </form>
              </div>
            </div>

            {/* Quick-add Services & Retail */}
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[#7A5468] mb-2">
                Quick Add — Services & Retail SKUs
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 max-h-48 overflow-y-auto pr-1">
                {catalogItems.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => addToCart(item)}
                    className="flex flex-col items-start rounded-xl border border-[#F0D6E4] bg-[#FDF9FB] px-3 py-2 text-left hover:border-[#D91B60] hover:bg-white transition cursor-pointer"
                  >
                    <span className="text-[10px] font-mono text-[#9B758A]">{item.sku}</span>
                    <span className="text-xs font-semibold text-[#230418] line-clamp-1">
                      {item.name}
                    </span>
                    <span className="mt-1 text-xs font-bold text-[#D91B60] tabular-nums">
                      {formatMoney(currency, item.price)}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            {/* Cart lines */}
            <div className="rounded-xl border border-[#F0D6E4] bg-[#FDF9FB] p-3">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#230418] mb-2">
                <ShoppingBag className="h-3.5 w-3.5 text-[#D91B60]" />
                Current Basket ({cart.reduce((s, l) => s + l.qty, 0)})
              </div>
              {cart.length === 0 ? (
                <p className="py-4 text-center text-xs text-[#7A5468]">
                  Tap a service/product or scan a barcode to start checkout.
                </p>
              ) : (
                <div className="space-y-1.5 max-h-40 overflow-y-auto">
                  {cart.map((line) => (
                    <div
                      key={line.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-2.5 py-2 border border-[#F4E3EC] text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="font-semibold text-[#230418] truncate">{line.name}</p>
                        <p className="text-[11px] text-[#7A5468] tabular-nums">
                          {formatMoney(currency, line.unitPrice)} each
                        </p>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, -1)}
                          className="h-6 w-6 flex items-center justify-center rounded-md border border-[#E5C9D8] hover:border-[#D91B60] cursor-pointer"
                        >
                          <Minus className="h-3 w-3" />
                        </button>
                        <span className="w-5 text-center font-bold tabular-nums">{line.qty}</span>
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, 1)}
                          className="h-6 w-6 flex items-center justify-center rounded-md border border-[#E5C9D8] hover:border-[#D91B60] cursor-pointer"
                        >
                          <Plus className="h-3 w-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => updateQty(line.id, -line.qty)}
                          className="ml-1 h-6 w-6 flex items-center justify-center rounded-md text-rose-500 hover:bg-rose-50 cursor-pointer"
                        >
                          <Trash2 className="h-3 w-3" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Totals & Payment */}
            <div className="grid gap-3 sm:grid-cols-2 items-end">
              <div className="space-y-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#6E4A5D] mb-1">
                    Discount ({currency})
                  </label>
                  <input
                    type="number"
                    min={0}
                    value={discountAmount}
                    onChange={(e) => setDiscountAmount(Math.max(0, Number(e.target.value) || 0))}
                    className="w-full rounded-xl border border-[#E5C9D8] bg-[#FDF9FB] px-3 py-1.5 text-sm tabular-nums text-[#230418] focus:border-[#D91B60] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#6E4A5D] mb-1">
                    Payment Method
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    {PAYMENT_METHODS.map((pm) => (
                      <button
                        key={pm}
                        type="button"
                        onClick={() => setPaymentMethod(pm)}
                        className={`rounded-lg border px-2 py-1.5 text-xs font-semibold cursor-pointer ${
                          paymentMethod === pm
                            ? 'border-[#D91B60] bg-[#FCEBF3] text-[#86093E]'
                            : 'border-[#E5C9D8] bg-white text-[#6E4A5D]'
                        }`}
                      >
                        {pm}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="rounded-xl border border-[#F0D6E4] bg-[#FDF9FB] p-3 text-xs space-y-1 tabular-nums">
                <div className="flex justify-between text-[#6E4A5D]">
                  <span>Subtotal</span>
                  <span>{formatMoney(currency, subtotal)}</span>
                </div>
                <div className="flex justify-between text-[#6E4A5D]">
                  <span>Discount</span>
                  <span>-{formatMoney(currency, safeDiscount)}</span>
                </div>
                <div className="flex justify-between text-[#6E4A5D]">
                  <span>VAT (13%)</span>
                  <span>{formatMoney(currency, taxAmount)}</span>
                </div>
                <div className="flex justify-between text-[#B91358]">
                  <span>Customer Tip ({tipPercent}%)</span>
                  <span>{formatMoney(currency, tipAmount)}</span>
                </div>
                <div className="flex justify-between border-t border-[#E5C9D8] pt-2 text-base font-extrabold text-[#230418]">
                  <span>Total</span>
                  <span className="text-[#D91B60]">{formatMoney(currency, grandTotal)}</span>
                </div>
              </div>
            </div>

            {/* Dual-screen action buttons */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2 pt-1">
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void pushState('checkout')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#230418] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#3A0C29] disabled:opacity-50 cursor-pointer"
              >
                <Monitor className="h-3.5 w-3.5" />
                Push to Screen
              </button>
              <button
                type="button"
                disabled={busyAction || cart.length === 0}
                onClick={() => void pushState('tip')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#D91B60] bg-[#FCEBF3] px-3 py-2.5 text-xs font-semibold text-[#86093E] hover:bg-[#FADBE9] disabled:opacity-50 cursor-pointer"
              >
                <Heart className="h-3.5 w-3.5" />
                Request Tip
              </button>
              <button
                type="button"
                disabled={busyAction || cart.length === 0}
                onClick={() => void pushState('awaiting_payment')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D91B60] px-3 py-2.5 text-xs font-semibold text-white hover:bg-[#B91358] disabled:opacity-50 cursor-pointer"
              >
                <QrCode className="h-3.5 w-3.5" />
                Show Pay QR
              </button>
              <button
                type="button"
                disabled={busyAction || cart.length === 0}
                onClick={() => void handleConfirmPaid()}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
              >
                <Check className="h-3.5 w-3.5" />
                Confirm Paid
              </button>
              <button
                type="button"
                onClick={handlePrintThermal}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5C9D8] bg-white px-3 py-2.5 text-xs font-semibold text-[#230418] hover:border-[#D91B60] cursor-pointer"
              >
                <Printer className="h-3.5 w-3.5" />
                Print Receipt
              </button>
              <button
                type="button"
                disabled={busyAction}
                onClick={() => void pushState('idle')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#E5C9D8] bg-white px-3 py-2.5 text-xs font-semibold text-[#6E4A5D] hover:border-[#D91B60] cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Welcome
              </button>
            </div>
          </div>

          {/* Pairing card for second monitor / tablet */}
          <div className="flex flex-wrap items-center gap-4 rounded-2xl border border-[#F0D6E4] bg-white p-4 shadow-sm">
            {pairingQrUrl ? (
              <img
                src={pairingQrUrl}
                alt="Customer Display Pairing QR"
                className="h-20 w-20 rounded-xl border border-[#F0D6E4] p-1 bg-white"
              />
            ) : (
              <div className="h-20 w-20 rounded-xl border border-[#F0D6E4] bg-[#FDF9FB]" />
            )}
            <div className="min-w-0 flex-1 space-y-1.5">
              <p className="text-xs font-bold text-[#230418]">
                Pair a Customer-Facing Tablet or Secondary Monitor
              </p>
              <p className="text-[11px] text-[#6E4A5D]">
                Scan this QR on an iPad/Android tablet on the same Wi-Fi, or copy the link onto a
                second counter screen. Syncs via BroadcastChannel + live HTTP relay.
              </p>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <code className="truncate max-w-full rounded-lg bg-[#FDF9FB] border border-[#F0D6E4] px-2.5 py-1 text-[11px] text-[#86093E]">
                  {displayUrl}
                </code>
                <button
                  type="button"
                  onClick={() => void handleCopyDisplayUrl()}
                  className="inline-flex items-center gap-1 rounded-lg border border-[#E5C9D8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#230418] hover:border-[#D91B60] cursor-pointer"
                >
                  {copiedUrl ? <Check className="h-3 w-3 text-emerald-600" /> : <Copy className="h-3 w-3" />}
                  {copiedUrl ? 'Copied' : 'Copy Link'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Live Inline Customer Display Preview */}
        {splitPreview && (
          <div className="xl:col-span-5 flex flex-col">
            <div className="mb-2 flex items-center justify-between px-1">
              <p className="text-xs font-bold uppercase tracking-wide text-[#86093E]">
                Live Customer-Facing Screen Preview
              </p>
              <span className="text-[11px] text-[#7A5468]">Interactive — try selecting a tip</span>
            </div>
            <div className="flex-1">
              <CustomerDisplayView
                branchId={selectedBranchId}
                snapshotOverride={liveDisplay}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
