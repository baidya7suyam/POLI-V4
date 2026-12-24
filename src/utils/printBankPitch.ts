export interface BankPitchBriefData {
  studioName: string;
  panNumber: string;
  contactName: string;
  contactPhone: string;
  city: string;
  branchCount: number;
  verifiedMonthlyRevenueNpr: number;
  activeInvoicesCount: number;
  vatCollectedNpr: number;
  membershipsMrrNpr: number;
  activeMembersCount: number;
  completedVisitsCount: number;
  signedConsentsCount: number;
  eligibleLimitNpr: number;
}

function esc(raw: string | number | undefined | null): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function npr(amount: number): string {
  return `NPR ${Math.round(amount).toLocaleString('en-US')}`;
}

export function buildBankPitchBodyHtml(data: BankPitchBriefData): string {
  const today = new Date().toLocaleDateString('en-US', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const annualRunRate = Math.round(data.verifiedMonthlyRevenueNpr * 12);

  return `
    <div class="pitch-sheet">
      <div class="pitch-header">
        <div>
          <div class="pitch-brand">POLI <span>Partner Network · Nepal</span></div>
          <h1>Embedded MSME Lending, Dynamic QR &amp; Insurance Partnership Brief</h1>
          <p class="pitch-sub">Technology Service Provider (TSP) Architecture · Aligned with Nepal Rastra Bank Digital Lending Guidelines</p>
        </div>
        <div class="pitch-meta">
          <div class="pitch-badge">90-DAY PILOT PROPOSAL</div>
          <div>${esc(today)}</div>
          <div>Ref: POLI-BFI-${new Date().getFullYear()}</div>
        </div>
      </div>

      <div class="pitch-grid-2 pitch-gap">
        <div class="pitch-card pitch-card-soft">
          <h3>The Opportunity</h3>
          <p>Beauty, nail, lash, skin, and aesthetic studios in Nepal are cash-flow-positive SMEs locked out of formal credit due to manual billing. <strong>POLI</strong> powers their bookings, dual-screen POS, IRD invoices, memberships, and signed health consents across independent and POLI-managed branches—turning unstructured salon activity into <strong>verified, consent-backed underwriting data</strong>.</p>
        </div>
        <div class="pitch-card pitch-card-soft">
          <h3>Zero Balance-Sheet Risk for POLI</h3>
          <p>POLI acts strictly as the <strong>Technology Service Provider (TSP)</strong> and digital origination layer. All funds settle directly into each studio’s verified bank account; <strong>the partner BFI owns underwriting, disbursement, and credit risk</strong>. Insurers underwrite embedded credit-life, equipment, and reaction-liability cover directly via partner APIs.</p>
        </div>
      </div>

      <div class="pitch-kpi-row">
        <div class="pitch-kpi">
          <div class="pitch-kpi-label">Live Demo Run-Rate</div>
          <div class="pitch-kpi-val">${esc(npr(annualRunRate))}/yr</div>
          <div class="pitch-kpi-sub">${esc(npr(data.verifiedMonthlyRevenueNpr))}/mo verified</div>
        </div>
        <div class="pitch-kpi">
          <div class="pitch-kpi-label">Active IRD Invoices</div>
          <div class="pitch-kpi-val">${esc(data.activeInvoicesCount)}</div>
          <div class="pitch-kpi-sub">VAT tracked: ${esc(npr(data.vatCollectedNpr))}</div>
        </div>
        <div class="pitch-kpi">
          <div class="pitch-kpi-label">Recurring Memberships</div>
          <div class="pitch-kpi-val">${esc(npr(data.membershipsMrrNpr))}/mo</div>
          <div class="pitch-kpi-sub">${esc(data.activeMembersCount)} active members</div>
        </div>
        <div class="pitch-kpi">
          <div class="pitch-kpi-label">Pre-Qualified Limit</div>
          <div class="pitch-kpi-val">${esc(npr(data.eligibleLimitNpr))}</div>
          <div class="pitch-kpi-sub">${esc(data.signedConsentsCount)} signed consent logs</div>
        </div>
      </div>

      <div class="pitch-section">
        <h2>Autonomous Bank-Agnostic Adapter Architecture</h2>
        <div class="pitch-flow">
          <div class="pitch-step">
            <div class="pitch-step-num">1</div>
            <div class="pitch-step-title">Dynamic QR POS</div>
            <div class="pitch-step-desc">Fonepay HMAC-SHA512 &amp; NEPALPAY QR / NPI webhook settlement verifies 100% of studio sales.</div>
          </div>
          <div class="pitch-step">
            <div class="pitch-step-num">2</div>
            <div class="pitch-step-title">NRB Consent Gate</div>
            <div class="pitch-step-desc">Owner grants revocable, timestamped consent before POLI shares revenue KPIs with the selected bank.</div>
          </div>
          <div class="pitch-step">
            <div class="pitch-step-num">3</div>
            <div class="pitch-step-title">LOS / Eligibility API</div>
            <div class="pitch-step-desc">Unsecured digital MSME up to NPR 1M (partner-secured up to 5M) or B2C client EMI (3/6/12 mo).</div>
          </div>
          <div class="pitch-step">
            <div class="pitch-step-num">4</div>
            <div class="pitch-step-title">Auto-Repay &amp; Cover</div>
            <div class="pitch-step-desc">connectIPS e-Mandate / standing instruction sweeps EMI; partner insurer attaches credit-life policy.</div>
          </div>
        </div>
      </div>

      <div class="pitch-grid-2 pitch-gap">
        <div class="pitch-card">
          <h3>API Endpoints Requested from Partner BFI / Insurer</h3>
          <table class="pitch-table">
            <thead>
              <tr><th>Layer</th><th>Endpoint / Standard</th></tr>
            </thead>
            <tbody>
              <tr><td><strong>Dynamic QR</strong></td><td>EMVCo QR create + signed webhook (<code>HMAC-SHA512</code> / RSA)</td></tr>
              <tr><td><strong>Identity &amp; KYC</strong></td><td>OAuth 2.0 consent + account holder match (PAN/mobile)</td></tr>
              <tr><td><strong>Lending (LOS)</strong></td><td><code>POST /credit/eligibility</code>, <code>POST /loan/apply</code>, status webhook</td></tr>
              <tr><td><strong>Auto-Debit</strong></td><td>connectIPS e-Mandate / standing instruction or split settlement</td></tr>
              <tr><td><strong>Insurance</strong></td><td><code>POST /quote</code>, <code>POST /issue</code> (PDF URL), claim attach</td></tr>
            </tbody>
          </table>
          <p class="pitch-note"><strong>Fast Pilot Fallback:</strong> No open LOS API yet? Our <em>SFTP / Signed JSON Portal Adapter</em> launches pilots in days with zero core-banking change.</p>
        </div>

        <div class="pitch-card">
          <h3>90-Day Pilot &amp; Compliance Readiness</h3>
          <ul class="pitch-list">
            <li><strong>Cohort:</strong> 5–10 top beauty/nail studios (${esc(data.branchCount)} branch(es) live in current demo; anchor: ${esc(data.studioName)}, PAN ${esc(data.panNumber)}).</li>
            <li><strong>Products:</strong> (1) Dynamic QR POS settlement, (2) MSME working-capital loans (NPR 1L–10L), (3) Bundled credit-life &amp; studio-asset micro-cover.</li>
            <li><strong>Commercials:</strong> Zero underwriting risk for POLI; transparent partner interest-share (est. 2.0–2.5% p.a.) &amp; insurance corporate-agent commission per regulator caps.</li>
            <li><strong>Security &amp; NRB IT Guidelines:</strong> TLS 1.3, AES-256 at rest, RBAC, MFA, webhook signature checks, IP whitelisting, zero stored PINs/passwords, full revocable consent audit log.</li>
            <li><strong>Success Metric:</strong> &gt;60% digital QR share, &lt;1.5% 30-day delinquency, &lt;48-hr digital approval turnaround.</li>
          </ul>
        </div>
      </div>

      <div class="pitch-footer">
        <div>
          <strong>Prepared for:</strong> Digital Banking, SME Lending &amp; Bancassurance Partnership Teams (Nepal)
          <br/><strong>Anchor Studio:</strong> ${esc(data.studioName)} · ${esc(data.city)} · PAN ${esc(data.panNumber)}
        </div>
        <div class="pitch-footer-right">
          <strong>Contact:</strong> ${esc(data.contactName)}
          <br/>${esc(data.contactPhone)} · Live API Sandbox available inside POLI
        </div>
      </div>
    </div>
  `;
}

const PITCH_STYLES = `
  .pitch-sheet {
    width: 100%;
    max-width: 794px;
    margin: 0 auto;
    color: #1A0712;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, Roboto, Helvetica, Arial, sans-serif;
    font-size: 9.8px;
    line-height: 1.4;
    background: #FFFFFF;
  }
  .pitch-header {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 16px;
    padding: 18px 20px;
    border-radius: 14px;
    color: #FFFFFF;
    background: linear-gradient(135deg, #210513 0%, #58072E 60%, #98104B 100%);
    margin-bottom: 12px;
  }
  .pitch-brand {
    font-size: 11px;
    font-weight: 800;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: #FFB6D2;
    margin-bottom: 4px;
  }
  .pitch-brand span { color: #FFFFFF; font-weight: 500; opacity: 0.85; }
  .pitch-header h1 {
    margin: 0;
    font-size: 17px;
    line-height: 1.2;
    font-weight: 800;
    letter-spacing: -0.02em;
  }
  .pitch-sub { margin: 4px 0 0; font-size: 9.5px; color: rgba(255,255,255,0.84); }
  .pitch-meta {
    text-align: right;
    font-size: 8.8px;
    color: rgba(255,255,255,0.85);
    white-space: nowrap;
  }
  .pitch-badge {
    display: inline-block;
    padding: 3px 8px;
    border-radius: 999px;
    background: rgba(255,255,255,0.16);
    border: 1px solid rgba(255,255,255,0.35);
    font-weight: 800;
    font-size: 8px;
    letter-spacing: 0.06em;
    margin-bottom: 4px;
    color: #FFFFFF;
  }
  .pitch-grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .pitch-gap { margin-bottom: 11px; }
  .pitch-card {
    border: 1px solid #EBDCE5;
    border-radius: 10px;
    padding: 11px 13px;
    background: #FFFFFF;
  }
  .pitch-card-soft { background: #FDF7FA; border-color: #EFE0E9; }
  .pitch-card h3 {
    margin: 0 0 5px;
    font-size: 10.5px;
    font-weight: 800;
    color: #4D082B;
    letter-spacing: -0.01em;
  }
  .pitch-card p { margin: 0; font-size: 9.2px; color: #3D2432; line-height: 1.45; }
  .pitch-kpi-row {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 8px;
    margin-bottom: 11px;
  }
  .pitch-kpi {
    border: 1px solid #EBDCE5;
    border-radius: 10px;
    padding: 9px 10px;
    background: #FFFFFF;
  }
  .pitch-kpi-label { font-size: 8px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.05em; color: #8A6A7C; }
  .pitch-kpi-val { font-size: 12.5px; font-weight: 800; color: #1A0712; margin: 2px 0 1px; font-variant-numeric: tabular-nums; }
  .pitch-kpi-sub { font-size: 8.2px; color: #6E5563; }
  .pitch-section { margin-bottom: 11px; }
  .pitch-section h2 {
    margin: 0 0 7px;
    font-size: 10.5px;
    font-weight: 800;
    color: #1A0712;
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .pitch-flow { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
  .pitch-step {
    border: 1px solid #EAD8E3;
    border-radius: 9px;
    padding: 8px 9px;
    background: #FCF9FB;
  }
  .pitch-step-num {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    width: 17px;
    height: 17px;
    border-radius: 999px;
    background: #A80D47;
    color: #FFFFFF;
    font-size: 8.8px;
    font-weight: 800;
    margin-bottom: 4px;
  }
  .pitch-step-title { font-size: 9.5px; font-weight: 800; color: #210513; margin-bottom: 2px; }
  .pitch-step-desc { font-size: 8.3px; color: #5E3A50; line-height: 1.35; }
  .pitch-table { width: 100%; border-collapse: collapse; font-size: 8.6px; margin-top: 3px; }
  .pitch-table th {
    text-align: left;
    font-size: 7.9px;
    text-transform: uppercase;
    color: #7A5C6E;
    padding: 3px 4px;
    border-bottom: 1px solid #E6D5DF;
  }
  .pitch-table td {
    padding: 4px 4px;
    border-bottom: 1px solid #F4EBF0;
    vertical-align: top;
    color: #2E1825;
  }
  .pitch-table code {
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 7.8px;
    background: #F6ECF1;
    color: #890939;
    padding: 1px 3px;
    border-radius: 3px;
  }
  .pitch-note { margin: 6px 0 0 !important; font-size: 8.2px !important; color: #5E3A50 !important; }
  .pitch-list { margin: 2px 0 0; padding-left: 14px; font-size: 8.6px; color: #2E1825; line-height: 1.42; }
  .pitch-list li { margin-bottom: 4px; }
  .pitch-footer {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 12px;
    padding-top: 8px;
    border-top: 1.5px solid #210513;
    font-size: 8.5px;
    color: #4D3041;
  }
  .pitch-footer-right { text-align: right; }
`;

export function buildBankPitchFullHtml(data: BankPitchBriefData): string {
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>POLI — Bank &amp; Insurer Partnership Brief (1-Page)</title>
  <style>
    @page { size: A4 portrait; margin: 10mm; }
    * { box-sizing: border-box; }
    body { margin: 0; padding: 12px; background: #FFFFFF; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    ${PITCH_STYLES}
  </style>
</head>
<body>${buildBankPitchBodyHtml(data)}</body>
</html>`;
}

export function printBankPitchBrief(data: BankPitchBriefData): void {
  const existingRoot = document.getElementById('poli-pitch-print-root');
  if (existingRoot) existingRoot.remove();
  const existingStyle = document.getElementById('poli-pitch-print-style');
  if (existingStyle) existingStyle.remove();

  const styleEl = document.createElement('style');
  styleEl.id = 'poli-pitch-print-style';
  styleEl.textContent = `
    #poli-pitch-print-root { display: none; }
    @media print {
      @page { size: A4 portrait; margin: 10mm; }
      body.poli-printing-pitch { margin: 0 !important; padding: 0 !important; background: #ffffff !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      body.poli-printing-pitch > *:not(#poli-pitch-print-root) { display: none !important; }
      body.poli-printing-pitch > #poli-pitch-print-root { display: block !important; width: 100% !important; }
      ${PITCH_STYLES}
    }
  `;
  document.head.appendChild(styleEl);

  const rootEl = document.createElement('div');
  rootEl.id = 'poli-pitch-print-root';
  rootEl.innerHTML = buildBankPitchBodyHtml(data);
  document.body.appendChild(rootEl);
  document.body.classList.add('poli-printing-pitch');

  const cleanup = () => {
    document.body.classList.remove('poli-printing-pitch');
    rootEl.remove();
    styleEl.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(cleanup, 4000);
}

export function downloadBankPitchHtml(data: BankPitchBriefData): void {
  const html = buildBankPitchFullHtml(data);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `POLI-Bank-Partnership-Brief-${new Date().getFullYear()}.html`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function getBankPitchPreviewStyles(): string {
  return PITCH_STYLES;
}
