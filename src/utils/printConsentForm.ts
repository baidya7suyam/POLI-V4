import QRCode from 'qrcode';
import type { ClientConsentRecord } from '../types';

export interface ConsentPrintStudioMeta {
  studioName: string;
  branchName?: string;
  address?: string;
  city?: string;
  phone?: string;
  pan?: string;
}

function escapeHtml(raw: string | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDate(iso: string | undefined): string {
  if (!iso) return 'Not provided';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatTime(iso: string | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return d.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
  });
}

function hasRiskValue(val: string | undefined): boolean {
  const clean = (val || '').trim().toLowerCase();
  return clean.length > 0 && clean !== 'none' && clean !== 'n/a' && clean !== 'no' && clean !== 'none known';
}

const CHECK_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
  <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="3.5" fill="#A80D47" stroke="#A80D47" stroke-width="1.5"/>
  <path d="M4.2 8.2L6.9 10.9L12 5.4" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
</svg>`;

const UNCHECK_SVG = `<svg width="13" height="13" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg" style="display:block;flex-shrink:0;">
  <rect x="0.75" y="0.75" width="14.5" height="14.5" rx="3.5" fill="#FFFFFF" stroke="#B7A3AE" stroke-width="1.5"/>
  <path d="M5.2 5.2L10.8 10.8M10.8 5.2L5.2 10.8" stroke="#9A808E" stroke-width="1.6" stroke-linecap="round"/>
</svg>`;

export function buildConsentReferenceCode(record: ClientConsentRecord): string {
  const raw = record.id.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  const short = raw.slice(-6).padStart(6, '0');
  const yr = new Date(record.signedAt || Date.now()).getFullYear();
  return `POLI-CF-${yr}-${short}`;
}

export async function generateConsentQrDataUrl(
  record: ClientConsentRecord,
  studioName: string,
): Promise<string> {
  const ref = buildConsentReferenceCode(record);
  const payload = [
    'POLI-CONSENT',
    `REF:${ref}`,
    `STUDIO:${studioName}`,
    `CLIENT:${record.firstName} ${record.lastName}`.trim(),
    `VISIT:${record.visitCount}`,
    `SIGNED:${record.signedAt}`,
  ].join('|');
  try {
    return await QRCode.toDataURL(payload, {
      width: 180,
      margin: 1,
      color: { dark: '#230418', light: '#FFFFFF' },
    });
  } catch {
    return '';
  }
}

export async function buildPrintableConsentHtml(
  record: ClientConsentRecord,
  studio: ConsentPrintStudioMeta,
  precomputedQrUrl?: string,
): Promise<string> {
  const refCode = buildConsentReferenceCode(record);
  const qrUrl =
    precomputedQrUrl !== undefined
      ? precomputedQrUrl
      : await generateConsentQrDataUrl(record, studio.studioName);
  const fullName = `${record.firstName} ${record.lastName}`.trim() || 'Guest';
  const signedDate = formatDate(record.signedAt);
  const signedTime = formatTime(record.signedAt);
  const dobLabel = record.dateOfBirth ? formatDate(record.dateOfBirth) : 'Not provided';
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const logoUrl = origin ? `${origin}/poli-icon.png` : '/poli-icon.png';

  const allergyAlert = hasRiskValue(record.allergies);
  const medAlert = hasRiskValue(record.medicalConditions);
  const rxAlert = hasRiskValue(record.medication);

  const locationLine = [studio.branchName, studio.address, studio.city]
    .filter((p) => Boolean(p && p.trim()))
    .join(' · ');

  const clauses = [
    {
      accepted: record.confirmAccurateInfo,
      title: 'Full Health Disclosure',
      body: 'I confirm that I have accurately disclosed all relevant allergies, skin sensitivities, medical conditions, pregnancy/breastfeeding status, and current medications known to me.',
    },
    {
      accepted: record.confirmLiability,
      title: 'Informed Assumption of Risk',
      body: 'I understand the nature of the aesthetic treatment performed today and accept responsibility for any adverse reaction resulting from undisclosed medical information.',
    },
    {
      accepted: record.confirmTreatmentAgreement,
      title: 'Treatment Authorization',
      body: 'I have had the opportunity to ask questions, understand the aftercare guidance explained to me, and voluntarily consent to proceed with the scheduled service.',
    },
    {
      accepted: record.confirmDataStorage,
      title: 'Confidential Record & Privacy (Right to Withdraw)',
      body: 'I consent to my intake details being stored securely for safe future appointments. I understand I may request a copy, correction, or deletion of my records at any time.',
    },
    {
      accepted: record.mediaConsentAllowed,
      title: 'Optional — Portfolio & Editorial Photography',
      body: 'I grant permission for anonymized before/after photography of my completed treatment to be used in the studio portfolio and verified social channels.',
      optional: true,
    },
  ];

  const clausesHtml = clauses
    .map(
      (c) => `
      <div class="clause ${c.optional ? 'clause-optional' : ''}">
        <div class="clause-icon">${c.accepted ? CHECK_SVG : UNCHECK_SVG}</div>
        <div class="clause-body">
          <div class="clause-title">${escapeHtml(c.title)} <span class="clause-status ${c.accepted ? 'status-yes' : 'status-no'}">${c.accepted ? 'ACKNOWLEDGED' : c.optional ? 'DECLINED' : 'PENDING'}</span></div>
          <p class="clause-text">${escapeHtml(c.body)}</p>
        </div>
      </div>`,
    )
    .join('');

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(refCode)} — ${escapeHtml(fullName)} — Client Consent Certificate</title>
    <style>
      @page {
        size: A4 portrait;
        margin: 10mm 11mm;
      }
      * {
        box-sizing: border-box;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      html, body {
        margin: 0;
        padding: 0;
        background: #ffffff;
        color: #1F0A16;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
        font-size: 10.5px;
        line-height: 1.45;
      }
      .sheet {
        position: relative;
        width: 100%;
        min-height: 274mm;
        border: 1px solid #E9D5DF;
        border-radius: 10px;
        overflow: hidden;
        display: flex;
        flex-direction: column;
        background: #FFFFFF;
      }
      .top-accent {
        height: 6px;
        background: linear-gradient(90deg, #B91358 0%, #86093E 55%, #2E0419 100%);
      }
      .watermark {
        position: absolute;
        right: -28px;
        bottom: 120px;
        font-family: Georgia, "Times New Roman", serif;
        font-size: 118px;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: rgba(168, 13, 71, 0.028);
        transform: rotate(-18deg);
        pointer-events: none;
        user-select: none;
      }
      .header {
        display: flex;
        justify-content: space-between;
        align-items: flex-start;
        gap: 18px;
        padding: 18px 24px 14px;
        background: linear-gradient(180deg, #FDF7FA 0%, #FFFFFF 100%);
        border-bottom: 1px solid #EEDBE5;
      }
      .brand {
        display: flex;
        align-items: center;
        gap: 12px;
      }
      .brand-logo {
        width: 44px;
        height: 44px;
        border-radius: 11px;
        object-fit: cover;
        border: 1px solid #EBD0DE;
      }
      .brand-name {
        font-family: Georgia, "Times New Roman", serif;
        font-size: 19px;
        font-weight: 700;
        color: #230418;
        letter-spacing: -0.01em;
        margin: 0;
        line-height: 1.15;
      }
      .brand-sub {
        font-size: 9.5px;
        color: #6E4A5D;
        margin: 3px 0 0;
      }
      .doc-title-block {
        text-align: right;
      }
      .doc-eyebrow {
        font-size: 8px;
        font-weight: 700;
        letter-spacing: 0.16em;
        text-transform: uppercase;
        color: #A80D47;
        margin: 0 0 3px;
      }
      .doc-title {
        font-family: Georgia, "Times New Roman", serif;
        font-size: 16.5px;
        font-weight: 700;
        color: #230418;
        margin: 0;
        line-height: 1.15;
      }
      .doc-ref {
        display: inline-block;
        margin-top: 5px;
        padding: 2px 8px;
        border-radius: 4px;
        background: #F9ECF2;
        border: 1px solid #ECCAD9;
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 9px;
        font-weight: 700;
        color: #7D0B37;
      }
      .meta-strip {
        display: grid;
        grid-template-columns: 1.3fr 1fr 0.7fr 1.1fr;
        border-bottom: 1px solid #EEDBE5;
        background: #FCF9FB;
      }
      .meta-cell {
        padding: 8px 14px;
        border-right: 1px solid #F1E3EB;
      }
      .meta-cell:last-child { border-right: none; }
      .meta-label {
        font-size: 7.5px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: #886578;
        margin: 0 0 2px;
      }
      .meta-value {
        font-size: 9.8px;
        font-weight: 700;
        color: #230418;
        margin: 0;
      }
      .content {
        padding: 15px 24px 12px;
        flex: 1;
        position: relative;
        z-index: 1;
      }
      .section {
        margin-bottom: 13px;
      }
      .section-head {
        display: flex;
        align-items: center;
        gap: 8px;
        margin-bottom: 7px;
        padding-bottom: 4px;
        border-bottom: 1px solid #F0DFE8;
      }
      .section-num {
        font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
        font-size: 8.5px;
        font-weight: 700;
        color: #FFFFFF;
        background: #86093E;
        padding: 1.5px 6px;
        border-radius: 3px;
        letter-spacing: 0.05em;
      }
      .section-title {
        font-size: 10px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.11em;
        color: #230418;
        margin: 0;
      }
      .grid-4 {
        display: grid;
        grid-template-columns: repeat(4, 1fr);
        gap: 8px;
      }
      .grid-2 {
        display: grid;
        grid-template-columns: repeat(2, 1fr);
        gap: 8px;
      }
      .field-card {
        border: 1px solid #EFE1E9;
        background: #FFFCFD;
        border-radius: 7px;
        padding: 7px 10px;
      }
      .field-card.alert {
        border-color: #E7A9C0;
        background: #FFF3F7;
      }
      .field-card.warn {
        border-color: #E8C79B;
        background: #FFF9EF;
      }
      .field-label {
        font-size: 7.8px;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #825E71;
        margin: 0 0 2px;
      }
      .field-value {
        font-size: 10.5px;
        font-weight: 600;
        color: #1F0A16;
        margin: 0;
        word-break: break-word;
      }
      .badge {
        display: inline-block;
        padding: 1px 6px;
        border-radius: 99px;
        font-size: 7.5px;
        font-weight: 800;
        letter-spacing: 0.06em;
        text-transform: uppercase;
        margin-left: 4px;
        vertical-align: middle;
      }
      .badge-risk { background: #A80D47; color: #FFFFFF; }
      .badge-clear { background: #E9F6EE; color: #196133; border: 1px solid #C5E6D0; }
      .badge-amber { background: #FEF3C7; color: #92400E; border: 1px solid #FDE68A; }
      .update-box {
        margin-top: 8px;
        padding: 7px 11px;
        border-left: 3px solid #A80D47;
        background: #FDF5F8;
        border-radius: 0 6px 6px 0;
        font-size: 9.8px;
        color: #3E1228;
      }
      .clause-list {
        display: flex;
        flex-direction: column;
        gap: 6px;
      }
      .clause {
        display: flex;
        align-items: flex-start;
        gap: 9px;
        border: 1px solid #EFE1E9;
        border-radius: 7px;
        padding: 7px 10px;
        background: #FFFFFF;
      }
      .clause-optional {
        background: #FCF9FB;
        border-style: dashed;
      }
      .clause-icon {
        margin-top: 1px;
      }
      .clause-body {
        flex: 1;
      }
      .clause-title {
        font-size: 9.3px;
        font-weight: 700;
        color: #230418;
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 6px;
      }
      .clause-status {
        font-size: 7px;
        font-weight: 800;
        letter-spacing: 0.08em;
        padding: 1px 6px;
        border-radius: 3px;
      }
      .status-yes { background: #E9F6EE; color: #196133; }
      .status-no { background: #F5ECEF; color: #7C586A; }
      .clause-text {
        font-size: 8.6px;
        color: #5C3D4E;
        margin: 2px 0 0;
        line-height: 1.38;
      }
      .sig-grid {
        display: grid;
        grid-template-columns: 1.25fr 1fr 0.72fr;
        gap: 10px;
        align-items: stretch;
      }
      .sig-box {
        border: 1px solid #EBD5E0;
        border-radius: 8px;
        padding: 9px 12px;
        background: #FFFCFD;
        display: flex;
        flex-direction: column;
        justify-content: space-between;
        min-height: 98px;
      }
      .sig-img-wrap {
        flex: 1;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 4px 0;
        min-height: 52px;
      }
      .sig-img {
        max-height: 50px;
        max-width: 100%;
        object-fit: contain;
      }
      .sig-blank {
        flex: 1;
        min-height: 52px;
      }
      .sig-line {
        border-top: 1px solid #8A6B7B;
        padding-top: 4px;
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        font-size: 8.2px;
        color: #5A3B4C;
      }
      .qr-box {
        border: 1px solid #EBD5E0;
        border-radius: 8px;
        padding: 8px;
        background: #FCF9FB;
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        text-align: center;
      }
      .qr-img {
        width: 68px;
        height: 68px;
        background: #FFFFFF;
        padding: 3px;
        border: 1px solid #EEDBE5;
        border-radius: 6px;
      }
      .qr-cap {
        font-size: 7.2px;
        font-weight: 700;
        letter-spacing: 0.08em;
        text-transform: uppercase;
        color: #7A5468;
        margin-top: 5px;
      }
      .aftercare-box {
        margin-top: 10px;
        border: 1px solid #EEDBE5;
        border-radius: 8px;
        background: #FDF7FA;
        padding: 9px 13px;
        display: grid;
        grid-template-columns: 1.5fr 1fr;
        gap: 14px;
      }
      .aftercare-title {
        font-size: 8px;
        font-weight: 800;
        text-transform: uppercase;
        letter-spacing: 0.1em;
        color: #86093E;
        margin: 0 0 3px;
      }
      .aftercare-list {
        font-size: 8.3px;
        color: #4D3040;
        margin: 0;
        padding-left: 14px;
        line-height: 1.45;
      }
      .footer {
        border-top: 1px solid #EBD5E0;
        background: #230418;
        color: #F4E6EE;
        padding: 9px 24px;
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: 8px;
        letter-spacing: 0.04em;
      }
      .footer-copy {
        display: inline-block;
        padding: 2px 8px;
        border-radius: 99px;
        background: rgba(255, 255, 255, 0.14);
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.1em;
      }
    </style>
  </head>
  <body>
    <div class="sheet">
      <div class="top-accent"></div>
      <div class="watermark">CONSENT</div>

      <!-- Luxury Letterhead -->
      <div class="header">
        <div class="brand">
          <img src="${escapeHtml(logoUrl)}" alt="Poli" class="brand-logo" />
          <div>
            <h1 class="brand-name">${escapeHtml(studio.studioName)}</h1>
            ${locationLine ? `<p class="brand-sub">${escapeHtml(locationLine)}</p>` : ''}
            <p class="brand-sub">
              ${studio.phone ? `Tel: ${escapeHtml(studio.phone)}` : 'Licensed Beauty & Wellness Atelier'}
              ${studio.pan ? ` · Reg / PAN: ${escapeHtml(studio.pan)}` : ''}
            </p>
          </div>
        </div>
        <div class="doc-title-block">
          <p class="doc-eyebrow">Official Client Record · Global Standard</p>
          <h2 class="doc-title">Informed Consent Certificate</h2>
          <span class="doc-ref">${escapeHtml(refCode)}</span>
        </div>
      </div>

      <!-- Metadata Strip -->
      <div class="meta-strip">
        <div class="meta-cell">
          <p class="meta-label">Form Template</p>
          <p class="meta-value">${escapeHtml(record.formTitle)}</p>
        </div>
        <div class="meta-cell">
          <p class="meta-label">Date & Time Signed</p>
          <p class="meta-value">${escapeHtml(signedDate)}${signedTime ? ` · ${escapeHtml(signedTime)}` : ''}</p>
        </div>
        <div class="meta-cell">
          <p class="meta-label">Client Visit</p>
          <p class="meta-value">Visit #${record.visitCount}</p>
        </div>
        <div class="meta-cell">
          <p class="meta-label">Authorized Treatment</p>
          <p class="meta-value">${escapeHtml(record.serviceName || 'Scheduled Studio Service')}</p>
        </div>
      </div>

      <div class="content">
        <!-- Section 01: Client Profile -->
        <div class="section">
          <div class="section-head">
            <span class="section-num">01</span>
            <h3 class="section-title">Client Identification</h3>
          </div>
          <div class="grid-4">
            <div class="field-card" style="grid-column: span 2;">
              <p class="field-label">Full Legal Name</p>
              <p class="field-value">${escapeHtml(fullName)}</p>
            </div>
            <div class="field-card">
              <p class="field-label">Date of Birth</p>
              <p class="field-value">${escapeHtml(dobLabel)}</p>
            </div>
            <div class="field-card">
              <p class="field-label">Contact Telephone</p>
              <p class="field-value" style="font-family: ui-monospace, Menlo, monospace;">${escapeHtml(record.phone || 'Not provided')}</p>
            </div>
          </div>
        </div>

        <!-- Section 02: Health & Safety Screening -->
        <div class="section">
          <div class="section-head">
            <span class="section-num">02</span>
            <h3 class="section-title">Health, Sensitivity & Safety Screening</h3>
          </div>
          <div class="grid-2">
            <div class="field-card ${allergyAlert ? 'alert' : ''}">
              <p class="field-label">
                Allergies & Sensitivities
                <span class="badge ${allergyAlert ? 'badge-risk' : 'badge-clear'}">${allergyAlert ? 'Alert' : 'Clear'}</span>
              </p>
              <p class="field-value">${escapeHtml(record.allergies || 'None reported')}</p>
            </div>
            <div class="field-card ${record.pregnancy ? 'warn' : ''}">
              <p class="field-label">
                Pregnancy / Breastfeeding
                <span class="badge ${record.pregnancy ? 'badge-amber' : 'badge-clear'}">${record.pregnancy ? 'Disclosed' : 'No'}</span>
              </p>
              <p class="field-value">${record.pregnancy ? 'Yes — Therapist notified for safe product selection' : 'No'}</p>
            </div>
            <div class="field-card ${medAlert ? 'warn' : ''}">
              <p class="field-label">
                Medical Conditions
                <span class="badge ${medAlert ? 'badge-amber' : 'badge-clear'}">${medAlert ? 'Review' : 'Clear'}</span>
              </p>
              <p class="field-value">${escapeHtml(record.medicalConditions || 'None reported')}</p>
            </div>
            <div class="field-card ${rxAlert ? 'warn' : ''}">
              <p class="field-label">
                Current Medications / Topicals
                <span class="badge ${rxAlert ? 'badge-amber' : 'badge-clear'}">${rxAlert ? 'Review' : 'Clear'}</span>
              </p>
              <p class="field-value">${escapeHtml(record.medication || 'None reported')}</p>
            </div>
          </div>
          ${
            record.newChangesNote
              ? `<div class="update-box"><strong>Returning Visit Update:</strong> ${escapeHtml(record.newChangesNote)}</div>`
              : ''
          }
        </div>

        <!-- Section 03: Informed Consent Acknowledgements -->
        <div class="section">
          <div class="section-head">
            <span class="section-num">03</span>
            <h3 class="section-title">Informed Consent & Privacy Acknowledgements</h3>
          </div>
          <div class="clause-list">
            ${clausesHtml}
          </div>
        </div>

        <!-- Section 04: Execution & Verification -->
        <div class="section" style="margin-bottom: 6px;">
          <div class="section-head">
            <span class="section-num">04</span>
            <h3 class="section-title">Execution, Signature & Digital Verification</h3>
          </div>
          <div class="sig-grid">
            <div class="sig-box">
              <p class="field-label">Client Signature</p>
              <div class="sig-img-wrap">
                ${
                  record.signatureDataUrl
                    ? `<img src="${record.signatureDataUrl}" alt="Client Signature" class="sig-img" />`
                    : `<div style="font-family: Georgia, serif; font-style: italic; font-size: 16px; color: #553546;">${escapeHtml(fullName)} (Verified On File)</div>`
                }
              </div>
              <div class="sig-line">
                <span><strong>${escapeHtml(fullName)}</strong></span>
                <span>${escapeHtml(signedDate)}</span>
              </div>
            </div>
            <div class="sig-box">
              <p class="field-label">Receptionist / Specialist Verification</p>
              <div class="sig-blank"></div>
              <div class="sig-line">
                <span>Authorized Staff / Stamp</span>
                <span>Date</span>
              </div>
            </div>
            <div class="qr-box">
              ${qrUrl ? `<img src="${qrUrl}" alt="Verification QR" class="qr-img" />` : `<div class="qr-img"></div>`}
              <p class="qr-cap">Scan to Verify</p>
              <p style="font-family: ui-monospace, Menlo, monospace; font-size: 6.8px; color: #7A5468; margin: 2px 0 0;">${escapeHtml(refCode)}</p>
            </div>
          </div>

          <div class="aftercare-box">
            <div>
              <p class="aftercare-title">Essential Aftercare & Client Rights</p>
              <ul class="aftercare-list">
                <li>Follow your specialist's post-treatment care instructions for the first 24–48 hours.</li>
                <li>Contact the studio promptly if you experience unexpected sensitivity, redness, or discomfort.</li>
                <li>You may withdraw consent or request access/deletion of this record at any time.</li>
              </ul>
            </div>
            <div>
              <p class="aftercare-title">Emergency & Record Requests</p>
              <p style="font-size: 8.3px; color: #4D3040; margin: 0; line-height: 1.45;">
                <strong>${escapeHtml(studio.studioName)}</strong><br/>
                ${studio.phone ? `Front Desk: ${escapeHtml(studio.phone)}<br/>` : ''}
                Reference: <span style="font-family: ui-monospace, Menlo, monospace;">${escapeHtml(refCode)}</span><br/>
                Keep this copy for your personal wellness file.
              </p>
            </div>
          </div>
        </div>
      </div>

      <!-- Dark Luxury Footer -->
      <div class="footer">
        <span>${escapeHtml(studio.studioName)} · Confidential Client Consent Record · ISO-aligned Intake Documentation</span>
        <span class="footer-copy">Client Copy · Page 1 of 1</span>
      </div>
    </div>
  </body>
</html>`;
}

/**
 * Prints the world-class A4 Consent Certificate directly in the active window using a
 * dedicated @media print container (avoids hidden 0x0 iframe blocking inside sandboxed previews).
 */
export async function printConsentCertificate(
  record: ClientConsentRecord,
  studio: ConsentPrintStudioMeta,
  precomputedQrUrl?: string,
): Promise<void> {
  const fullHtml = await buildPrintableConsentHtml(record, studio, precomputedQrUrl);
  const styleMatch = fullHtml.match(/<style[^>]*>([\s\S]*?)<\/style>/i);
  const bodyMatch = fullHtml.match(/<body[^>]*>([\s\S]*?)<\/body>/i);
  const rawStyles = styleMatch ? styleMatch[1] : '';
  const bodyMarkup = bodyMatch ? bodyMatch[1] : fullHtml;

  // Clean up any previous print sheet
  document.getElementById('poli-consent-print-root')?.remove();
  document.getElementById('poli-consent-print-style')?.remove();

  // Extract @page rule separately and scope layout rules under #poli-consent-print-root
  const pageRuleMatch = rawStyles.match(/@page\s*\{[\s\S]*?\}/i);
  const pageRule = pageRuleMatch ? pageRuleMatch[0] : '@page { size: A4 portrait; margin: 10mm; }';
  const strippedStyles = rawStyles
    .replace(/@page\s*\{[\s\S]*?\}/i, '')
    .replace(/html,\s*body\s*\{[\s\S]*?\}/i, '')
    .replace(/\*[\s\S]*?\{/i, '#poli-consent-print-root, #poli-consent-print-root * {');

  const styleEl = document.createElement('style');
  styleEl.id = 'poli-consent-print-style';
  styleEl.textContent = `
    #poli-consent-print-root { display: none; }
    @media print {
      ${pageRule}
      body.poli-printing-consent {
        margin: 0 !important;
        padding: 0 !important;
        background: #ffffff !important;
      }
      body.poli-printing-consent > *:not(#poli-consent-print-root) {
        display: none !important;
      }
      body.poli-printing-consent > #poli-consent-print-root {
        display: block !important;
        width: 100% !important;
        background: #ffffff !important;
        color: #1F0A16 !important;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
        font-size: 10.5px;
        line-height: 1.45;
      }
      ${strippedStyles}
    }
  `;
  document.head.appendChild(styleEl);

  const rootEl = document.createElement('div');
  rootEl.id = 'poli-consent-print-root';
  rootEl.innerHTML = bodyMarkup;
  document.body.appendChild(rootEl);
  document.body.classList.add('poli-printing-consent');

  const cleanup = () => {
    document.body.classList.remove('poli-printing-consent');
    rootEl.remove();
    styleEl.remove();
    window.removeEventListener('afterprint', cleanup);
  };

  window.addEventListener('afterprint', cleanup);

  // Allow any base64/logo images to finish decoding before opening print dialog
  const imgs = Array.from(rootEl.querySelectorAll('img'));
  await Promise.all(
    imgs.map((img) =>
      img.complete
        ? Promise.resolve()
        : new Promise<void>((resolve) => {
            const done = () => resolve();
            img.addEventListener('load', done, { once: true });
            img.addEventListener('error', done, { once: true });
            setTimeout(done, 400);
          }),
    ),
  );

  window.print();

  // Safety cleanup in case afterprint does not fire in an embedded preview
  setTimeout(cleanup, 4000);
}

/**
 * Downloads the standalone print-ready A4 HTML Consent Certificate as a file
 * (guaranteed fallback when an embedded viewer restricts native print dialogs).
 */
export async function downloadConsentCertificateHtml(
  record: ClientConsentRecord,
  studio: ConsentPrintStudioMeta,
  precomputedQrUrl?: string,
): Promise<void> {
  const fullHtml = await buildPrintableConsentHtml(record, studio, precomputedQrUrl);
  const refCode = buildConsentReferenceCode(record);
  const safeName = `${record.firstName}-${record.lastName}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '') || 'client';
  const blob = new Blob([fullHtml], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `${refCode}-${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
