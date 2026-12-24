import { useEffect, useRef } from 'react';
import type { PosDisplayLine } from './api.ts';

export interface SerialPortLike {
  readable?: unknown;
  writable?: WritableStream<Uint8Array>;
  open: (options: { baudRate: number }) => Promise<void>;
  close: () => Promise<void>;
}

type SerialNavigator = {
  serial?: {
    requestPort: () => Promise<SerialPortLike>;
  };
};

export function isWebSerialSupported(): boolean {
  return typeof navigator !== 'undefined' && 'serial' in navigator;
}

/**
 * Prompts the operator to pair a USB/Bluetooth thermal printer via Web Serial API.
 * Never throws uncaught errors on unsupported browsers or cancelled dialogs.
 */
export async function connectSerialPrinter(baudRate = 9600): Promise<{
  ok: boolean;
  port?: SerialPortLike;
  label?: string;
  error?: string;
}> {
  if (!isWebSerialSupported()) {
    return {
      ok: false,
      error: 'Web Serial requires Chrome or Edge on desktop. Browser receipt printing still works everywhere.',
    };
  }
  try {
    const nav = navigator as unknown as SerialNavigator;
    const port = await nav.serial!.requestPort();
    await port.open({ baudRate });
    return {
      ok: true,
      port,
      label: `Serial ESC/POS (${baudRate} baud)`,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Device selection cancelled.';
    return { ok: false, error: msg };
  }
}

/**
 * Standard ESC/POS cash drawer kick pulse (ESC p m t1 t2 -> 0x1B 0x70 0x00 0x19 0xFA).
 */
export function buildCashDrawerPulse(): Uint8Array {
  return new Uint8Array([0x1b, 0x70, 0x00, 0x19, 0xfa]);
}

export async function sendCashDrawerPulse(port: SerialPortLike | null): Promise<{
  ok: boolean;
  mode: 'serial' | 'simulated';
  message: string;
}> {
  if (!port?.writable) {
    return {
      ok: true,
      mode: 'simulated',
      message: 'Cash drawer pulse queued (ESC p 0 25 250) — pair a USB/Serial drawer to trigger hardware directly.',
    };
  }
  try {
    const writer = port.writable.getWriter();
    await writer.write(buildCashDrawerPulse());
    writer.releaseLock();
    return {
      ok: true,
      mode: 'serial',
      message: 'Cash drawer kick pulse sent to paired serial terminal.',
    };
  } catch (err) {
    return {
      ok: false,
      mode: 'serial',
      message: err instanceof Error ? err.message : 'Failed to send cash drawer command.',
    };
  }
}

export interface ThermalReceiptPayload {
  branchName: string;
  branchLocation?: string;
  receiptNumber: string;
  issuedAt: string;
  customerName: string;
  currencyCode: string;
  lines: PosDisplayLine[];
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  tipAmount: number;
  total: number;
  paymentMethod: string;
  paperWidthMm?: 58 | 80;
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatMoney(currency: string, value: number): string {
  return `${currency} ${Math.round(value).toLocaleString()}`;
}

/**
 * Prints an 80mm or 58mm thermal receipt using a hidden iframe so it never calls window.open().
 */
export function printThermalReceiptHtml(payload: ThermalReceiptPayload): void {
  const widthMm = payload.paperWidthMm === 58 ? 58 : 80;
  const rowsHtml = payload.lines
    .map(
      (line) => `
      <tr>
        <td style="padding:3px 0;">${escapeHtml(line.name)}<br/><span style="color:#666;font-size:10px;">${line.qty} × ${escapeHtml(formatMoney(payload.currencyCode, line.unitPrice))}</span></td>
        <td style="text-align:right;vertical-align:top;padding:3px 0;white-space:nowrap;">${escapeHtml(formatMoney(payload.currencyCode, line.qty * line.unitPrice))}</td>
      </tr>`,
    )
    .join('');

  const html = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(payload.receiptNumber)}</title>
    <style>
      @page { size: ${widthMm}mm auto; margin: 3mm; }
      body { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; font-size: 11px; color: #111; margin: 0; padding: 6px; width: ${widthMm - 6}mm; }
      h1 { font-size: 14px; margin: 0 0 2px; text-align: center; }
      .sub { text-align: center; color: #555; font-size: 10px; margin-bottom: 8px; }
      .rule { border-top: 1px dashed #333; margin: 6px 0; }
      table { width: 100%; border-collapse: collapse; }
      .row { display: flex; justify-content: space-between; margin: 2px 0; }
      .total { font-weight: 700; font-size: 13px; margin-top: 4px; }
      .foot { text-align: center; font-size: 10px; color: #555; margin-top: 10px; }
    </style>
  </head>
  <body>
    <h1>${escapeHtml(payload.branchName)}</h1>
    ${payload.branchLocation ? `<div class="sub">${escapeHtml(payload.branchLocation)}</div>` : ''}
    <div class="rule"></div>
    <div class="row"><span>Receipt</span><span>${escapeHtml(payload.receiptNumber)}</span></div>
    <div class="row"><span>Date</span><span>${escapeHtml(payload.issuedAt)}</span></div>
    <div class="row"><span>Client</span><span>${escapeHtml(payload.customerName)}</span></div>
    <div class="rule"></div>
    <table>${rowsHtml}</table>
    <div class="rule"></div>
    <div class="row"><span>Subtotal</span><span>${escapeHtml(formatMoney(payload.currencyCode, payload.subtotal))}</span></div>
    ${payload.discountAmount > 0 ? `<div class="row"><span>Discount</span><span>-${escapeHtml(formatMoney(payload.currencyCode, payload.discountAmount))}</span></div>` : ''}
    <div class="row"><span>VAT (13%)</span><span>${escapeHtml(formatMoney(payload.currencyCode, payload.taxAmount))}</span></div>
    ${payload.tipAmount > 0 ? `<div class="row"><span>Tip</span><span>${escapeHtml(formatMoney(payload.currencyCode, payload.tipAmount))}</span></div>` : ''}
    <div class="rule"></div>
    <div class="row total"><span>TOTAL</span><span>${escapeHtml(formatMoney(payload.currencyCode, payload.total))}</span></div>
    <div class="row" style="margin-top:4px;"><span>Paid via</span><span>${escapeHtml(payload.paymentMethod)}</span></div>
    <div class="foot">Thank you for visiting Poli Studio!</div>
  </body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentDocument || iframe.contentWindow?.document;
  if (!doc) {
    document.body.removeChild(iframe);
    return;
  }
  doc.open();
  doc.write(html);
  doc.close();

  setTimeout(() => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      }, 1000);
    }
  }, 150);
}

/**
 * Keyboard-wedge USB/Bluetooth barcode scanner listener.
 * Detects rapid character bursts (<65ms between keys) ending with Enter.
 */
export function useBarcodeScanner(enabled: boolean, onScan: (code: string) => void): void {
  const onScanRef = useRef(onScan);
  onScanRef.current = onScan;

  useEffect(() => {
    if (!enabled) return;

    let buffer = '';
    let lastTime = 0;

    const handleKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      // Ignore normal typing inside form fields except explicit scanner input
      if (tag === 'textarea' || (tag === 'input' && !(target as HTMLInputElement).dataset['scanner'])) {
        return;
      }

      const now = Date.now();
      if (now - lastTime > 80) {
        buffer = '';
      }
      lastTime = now;

      if (e.key === 'Enter') {
        if (buffer.trim().length >= 3) {
          e.preventDefault();
          onScanRef.current(buffer.trim());
        }
        buffer = '';
        return;
      }

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        buffer += e.key;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [enabled]);
}
