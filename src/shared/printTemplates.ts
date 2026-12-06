import { renderCode128Svg, renderQrSvg } from './codes';
import type {
  LabSettings,
  ReceiptFormat,
  ReportPrintOptions,
  VisitDetail,
  VisitTestDetail,
} from './types';

function esc(value: string | number | null | undefined): string {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => {
    switch (ch) {
      case '&': return '&amp;';
      case '<': return '&lt;';
      case '>': return '&gt;';
      case '"': return '&quot;';
      default: return '&#39;';
    }
  });
}

function formatDateTime(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

function formatMoney(n: number): string {
  return `₹${(Number(n) || 0).toFixed(2)}`;
}

function renderLetterheadHeader(settings: LabSettings): string {
  const logoHtml = settings.logoDataUrl
    ? `<img src="${esc(settings.logoDataUrl)}" alt="Lab Logo" style="height:56px;max-width:120px;object-fit:contain;" />`
    : `<div style="width:48px;height:48px;border-radius:10px;background:#1e4fc2;color:#fff;display:flex;align-items:center;justify-content:center;font-weight:800;font-size:20px;">RX</div>`;

  return `
    <div style="display:flex;justify-content:space-between;align-items:center;padding-bottom:10px;border-bottom:2.5px solid #1e4fc2;margin-bottom:10px;">
      <div style="display:flex;align-items:center;gap:12px;">
        ${logoHtml}
        <div>
          <div style="font-size:22px;font-weight:800;color:#1e4fc2;letter-spacing:-0.3px;line-height:1.1;">${esc(settings.labName)}</div>
          ${settings.tagline ? `<div style="font-size:10px;font-weight:600;color:#475569;margin-top:3px;letter-spacing:0.6px;text-transform:uppercase;">${esc(settings.tagline)}</div>` : ''}
        </div>
      </div>
      <div style="text-align:right;font-size:11px;color:#334155;line-height:1.45;max-width:250px;">
        ${settings.address ? `<div><strong>Addr:</strong> ${esc(settings.address)}</div>` : ''}
        ${settings.phones ? `<div><strong>Ph:</strong> ${esc(settings.phones)}</div>` : ''}
        ${settings.email ? `<div><strong>Email:</strong> ${esc(settings.email)}</div>` : ''}
      </div>
    </div>
  `;
}

function renderPatientMetaBox(detail: VisitDetail, firstCollectedAt?: string | null, firstReportedAt?: string | null): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const qrSvg = renderQrSvg(`REPORT-X|UID:${p.uid}|INV:${detail.invoiceNo}`, 62);
  const barcodeSvg = renderCode128Svg(p.uid, { height: 34, showText: false, barWidth: 1.15 });

  return `
    <div style="border:1px solid #94a3b8;border-radius:4px;padding:8px 10px;margin-bottom:10px;display:flex;justify-content:space-between;align-items:center;gap:10px;background:#ffffff;">
      <table style="font-size:11.5px;border-collapse:collapse;width:44%;">
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;width:88px;">Name</td><td>: <strong>${esc(fullName)}</strong></td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Age/Gender</td><td>: ${esc(p.age)} ${esc(p.ageUnit)} / ${esc(p.gender)}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Refer By</td><td>: ${esc(detail.refererName || 'SELF')}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Mobile</td><td>: ${esc(p.mobile || '-')}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Doctor Name</td><td>: ${esc(detail.doctorName || '-')}</td></tr>
      </table>
      <div style="display:flex;align-items:center;gap:6px;">
        <div>${qrSvg}</div>
      </div>
      <table style="font-size:11.5px;border-collapse:collapse;width:36%;">
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;width:86px;">Patient UID</td><td>: <strong>${esc(p.uid)}</strong></td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Booked on</td><td>: ${esc(formatDateTime(detail.visitDate))}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Collected on</td><td>: ${esc(formatDateTime(firstCollectedAt ?? detail.visitDate))}</td></tr>
        <tr><td style="font-weight:700;padding:1.5px 6px 1.5px 0;">Reported on</td><td>: ${esc(formatDateTime(firstReportedAt ?? new Date().toISOString()))}</td></tr>
      </table>
      <div style="transform:rotate(-90deg);transform-origin:center;width:24px;display:flex;align-items:center;justify-content:center;">
        ${barcodeSvg}
      </div>
    </div>
  `;
}

function renderTestGroupTable(vt: VisitTestDetail): string {
  let lastHeading = '';
  const rowsHtml = vt.results
    .map((r) => {
      let headingRow = '';
      if (r.sectionHeading && r.sectionHeading !== lastHeading) {
        lastHeading = r.sectionHeading;
        headingRow = `<tr><td colspan="4" style="padding:8px 4px 3px 4px;font-weight:700;font-size:11.5px;text-decoration:underline;color:#0f172a;">${esc(r.sectionHeading)}</td></tr>`;
      }
      const abnormal = r.flag === 'high' || r.flag === 'low';
      const flagBadge =
        r.flag === 'high'
          ? ' <span style="color:#dc2626;font-size:10px;font-weight:700;">[H]</span>'
          : r.flag === 'low'
            ? ' <span style="color:#2563eb;font-size:10px;font-weight:700;">[L]</span>'
            : '';
      const noteHtml = r.note ? `<div style="font-size:10px;color:#64748b;margin-top:1px;">Note: ${esc(r.note)}</div>` : '';
      return `
        ${headingRow}
        <tr>
          <td style="padding:3.5px 6px;font-size:11.5px;color:#0f172a;vertical-align:top;">${esc(r.parameterName)}${noteHtml}</td>
          <td style="padding:3.5px 6px;font-size:11.5px;font-weight:${abnormal ? '800' : '400'};color:${abnormal ? '#0f172a' : '#1e293b'};vertical-align:top;">${esc(r.value || '-')}${flagBadge}</td>
          <td style="padding:3.5px 6px;font-size:11.5px;color:#334155;vertical-align:top;">${esc(r.unit)}</td>
          <td style="padding:3.5px 6px;font-size:11.5px;color:#334155;vertical-align:top;">${esc(r.refDisplay)}</td>
        </tr>
      `;
    })
    .join('');

  const remarksHtml = vt.remarks
    ? `<div style="margin-top:8px;padding:6px 8px;background:#f8fafc;border-left:3px solid #1e4fc2;font-size:11px;color:#1e293b;"><strong>Remarks / Impression:</strong> ${esc(vt.remarks)}</div>`
    : '';

  return `
    <div style="margin-bottom:14px;">
      <table style="width:100%;border-collapse:collapse;">
        <thead>
          <tr style="background:#cbd5e1;color:#0f172a;">
            <th style="text-align:left;padding:5px 6px;font-size:11.5px;width:40%;">Test Name</th>
            <th style="text-align:left;padding:5px 6px;font-size:11.5px;width:20%;">Observed Value</th>
            <th style="text-align:left;padding:5px 6px;font-size:11.5px;width:15%;">Unit</th>
            <th style="text-align:left;padding:5px 6px;font-size:11.5px;width:25%;">Reference Range</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colspan="4" style="text-align:center;padding:7px 4px 4px 4px;font-size:13.5px;font-weight:800;text-decoration:underline;color:#0f172a;">${esc(vt.groupName)}</td>
          </tr>
          ${rowsHtml}
        </tbody>
      </table>
      ${remarksHtml}
    </div>
  `;
}

function renderSignatureBlock(settings: LabSettings): string {
  const sigImg = settings.signatureDataUrl
    ? `<img src="${esc(settings.signatureDataUrl)}" alt="Signature" style="height:44px;max-width:150px;object-fit:contain;margin-bottom:2px;" />`
    : `<div style="height:34px;"></div>`;

  return `
    <div style="display:flex;justify-content:flex-end;margin-top:22px;padding-top:8px;">
      <div style="text-align:center;min-width:170px;">
        ${sigImg}
        <div style="border-top:1px solid #64748b;padding-top:3px;font-size:11.5px;font-weight:700;color:#0f172a;">${esc(settings.doctorName || 'Authorized Signatory')}</div>
        ${settings.doctorQualification ? `<div style="font-size:10px;color:#475569;">${esc(settings.doctorQualification)}</div>` : ''}
      </div>
    </div>
  `;
}

export function buildReportPrintHtml(
  detail: VisitDetail,
  settings: LabSettings,
  options: ReportPrintOptions,
): string {
  let tests = detail.visitTests;
  if (options.singleTestId) {
    tests = tests.filter((t) => t.id === options.singleTestId);
  } else if (!options.includePending) {
    const completed = tests.filter((t) => t.status === 'completed');
    tests = completed.length > 0 ? completed : tests;
  }

  const watermarkUrl = settings.watermarkEnabled ? settings.watermarkDataUrl || settings.logoDataUrl : '';
  const watermarkHtml =
    options.letterhead && watermarkUrl
      ? `<img src="${esc(watermarkUrl)}" alt="" style="position:fixed;top:52%;left:50%;transform:translate(-50%,-50%);width:280px;opacity:0.07;pointer-events:none;z-index:0;" />`
      : '';

  const topMargin = settings.letterheadTopMarginMm ?? 36;
  const bottomMargin = settings.letterheadBottomMarginMm ?? 22;
  const pageRule = options.letterhead
    ? `@page { size: A4; margin: 10mm 12mm; }`
    : `@page { size: A4; margin: ${topMargin}mm 12mm ${bottomMargin}mm 12mm; }`;

  const headerHtml = options.letterhead ? renderLetterheadHeader(settings) : '';

  const footerHtml = options.letterhead
    ? `<div style="margin-top:14px;border-top:1px solid #cbd5e1;padding-top:6px;display:flex;justify-content:space-between;font-size:9.5px;color:#64748b;">
         <span>Invoice: ${esc(detail.invoiceNo)} • UID: ${esc(detail.patientSnapshot.uid)}</span>
         <span>${esc(settings.labName)} — End of Report</span>
       </div>`
    : '';

  const signatureHtml = options.showSignature ? renderSignatureBlock(settings) : '';

  const sectionsHtml =
    options.layout === 'separate'
      ? tests
          .map((vt, idx) => {
            const pageBreak = idx > 0 ? ' style="page-break-before: always;"' : '';
            return `
              <div${pageBreak}>
                ${headerHtml}
                ${renderPatientMetaBox(detail, vt.sampleCollectedAt, vt.completedAt)}
                ${renderTestGroupTable(vt)}
                ${signatureHtml}
                ${footerHtml}
              </div>
            `;
          })
          .join('')
      : `
        <div>
          ${headerHtml}
          ${renderPatientMetaBox(detail, tests[0]?.sampleCollectedAt, tests[0]?.completedAt)}
          ${tests.map((vt) => renderTestGroupTable(vt)).join('')}
          ${signatureHtml}
          ${footerHtml}
        </div>
      `;

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${esc(detail.patientSnapshot.fullName)} - Lab Report</title>
  <style>
    ${pageRule}
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #ffffff; }
    .sheet { position: relative; z-index: 1; }
  </style>
</head>
<body>
  ${watermarkHtml}
  <div class="sheet">${sectionsHtml}</div>
</body>
</html>`;
}

export function buildReceiptPrintHtml(
  detail: VisitDetail,
  settings: LabSettings,
  format: ReceiptFormat,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const isThermal = format === '80mm' || format === '58mm';
  const pageCss =
    format === '80mm'
      ? '@page { size: 80mm auto; margin: 3mm; } body { width: 74mm; font-size: 11px; }'
      : format === '58mm'
        ? '@page { size: 58mm auto; margin: 2mm; } body { width: 54mm; font-size: 10px; }'
        : format === 'a5'
          ? '@page { size: A5; margin: 10mm; } body { font-size: 12px; }'
          : '@page { size: A4; margin: 12mm; } body { font-size: 12.5px; }';

  const itemDiscounts = detail.billingItems.reduce((sum, item) => sum + (Number(item.itemDiscount) || 0), 0);

  const itemsRows = detail.billingItems
    .map(
      (item, i) => `
      <tr>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;">${isThermal ? '' : `${i + 1}. `}${esc(item.name)}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;text-align:right;">${formatMoney(item.unitPrice)}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;text-align:right;">${item.itemDiscount > 0 ? formatMoney(item.itemDiscount) : '-'}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #cbd5e1;text-align:right;font-weight:600;">${formatMoney(item.netAmount)}</td>
      </tr>`,
    )
    .join('');

  const paymentsRows = detail.payments
    .map(
      (pay) => `
      <div style="display:flex;justify-content:space-between;font-size:0.9em;color:#475569;">
        <span>${pay.isRefund ? 'Refund' : 'Paid'} (${esc(pay.mode)})</span>
        <span>${pay.isRefund ? '-' : ''}${formatMoney(pay.amount)}</span>
      </div>`,
    )
    .join('');

  const overpaid = Math.max(0, Math.round((detail.paidAmount - detail.total) * 100) / 100);

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${esc(detail.invoiceNo)} (${format.toUpperCase()})</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; }
    body { margin: 0 auto; font-family: Arial, Helvetica, sans-serif; color: #0f172a; background: #fff; }
  </style>
</head>
<body>
  <div style="text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:6px;margin-bottom:8px;">
    <div style="font-size:1.25em;font-weight:800;">${esc(settings.labName)}</div>
    ${settings.address ? `<div style="font-size:0.85em;color:#475569;">${esc(settings.address)}</div>` : ''}
    ${settings.phones ? `<div style="font-size:0.85em;color:#475569;">Ph: ${esc(settings.phones)}</div>` : ''}
    <div style="margin-top:4px;font-weight:700;letter-spacing:0.6px;font-size:0.95em;">CASH RECEIPT / BILL (${format.toUpperCase()})</div>
  </div>

  <div style="display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px;margin-bottom:8px;font-size:0.92em;">
    <div>
      <div><strong>Bill No:</strong> ${esc(detail.invoiceNo)}</div>
      <div><strong>UID:</strong> ${esc(p.uid)}</div>
      <div><strong>Patient:</strong> ${esc(fullName)} (${esc(p.age)}${esc(p.ageUnit[0])}/${esc(p.gender[0])})</div>
    </div>
    <div style="text-align:${isThermal ? 'left' : 'right'};">
      <div><strong>Date:</strong> ${esc(formatDateTime(detail.visitDate))}</div>
      <div><strong>Ref By:</strong> ${esc(detail.refererName || 'SELF')}</div>
    </div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin-bottom:8px;">
    <thead>
      <tr style="border-top:1px solid #0f172a;border-bottom:1px solid #0f172a;background:#f8fafc;">
        <th style="text-align:left;padding:4px 3px;">Test / Package</th>
        <th style="text-align:right;padding:4px 3px;">MRP</th>
        <th style="text-align:right;padding:4px 3px;">Disc</th>
        <th style="text-align:right;padding:4px 3px;">Net</th>
      </tr>
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>

  <div style="border-top:1px solid #0f172a;padding-top:6px;display:flex;flex-direction:column;gap:3px;">
    <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${formatMoney(detail.subtotal)}</span></div>
    ${itemDiscounts > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Item Discounts</span><span>-${formatMoney(itemDiscounts)}</span></div>` : ''}
    ${detail.discount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Extra Discount</span><span>-${formatMoney(detail.discount)}</span></div>` : ''}
    <div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.1em;"><span>Net Payable</span><span>${formatMoney(detail.total)}</span></div>
    ${paymentsRows}
    <div style="display:flex;justify-content:space-between;font-weight:700;color:${overpaid > 0 ? '#d97706' : detail.balance > 0 ? '#dc2626' : '#16a34a'};border-top:1px dashed #cbd5e1;padding-top:4px;">
      <span>${overpaid > 0 ? 'Refund Due to Patient' : 'Balance Due'}</span><span>${formatMoney(overpaid > 0 ? overpaid : detail.balance)}</span>
    </div>
  </div>

  <div style="text-align:center;margin-top:10px;">
    ${renderCode128Svg(detail.invoiceNo, { height: 24, showText: false, barWidth: 1.0 })}
    <div style="font-size:0.8em;color:#64748b;margin-top:4px;">Thank you! Wishing you good health.</div>
  </div>
</body>
</html>`;
}

export function buildSampleStickerHtml(
  detail: VisitDetail,
  sampleTests: VisitTestDetail[],
  settings: LabSettings,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const w = settings.barcodeWidthMm || 50;
  const h = settings.barcodeHeightMm || 25;

  const groupedBySample = new Map<string, VisitTestDetail[]>();
  for (const t of sampleTests) {
    const key = t.sampleType || 'Sample';
    const arr = groupedBySample.get(key) ?? [];
    arr.push(t);
    groupedBySample.set(key, arr);
  }

  const stickers = Array.from(groupedBySample.entries())
    .map(([sampleType, tests], idx) => {
      const codePayload = `${p.uid}-${idx + 1}`;
      const svg = renderCode128Svg(codePayload, { height: 24, showText: true, barWidth: 1.0 });
      const testCodes = tests.map((t) => t.groupCode).join(', ');
      const pageBreak = idx > 0 ? 'page-break-before:always;' : '';
      return `
        <div class="sticker" style="${pageBreak}width:${w}mm;height:${h}mm;padding:1.5mm 2mm;border:1px dashed #cbd5e1;display:flex;flex-direction:column;justify-content:space-between;">
          <div style="display:flex;justify-content:space-between;font-size:8pt;font-weight:700;line-height:1.1;">
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:66%;">${esc(fullName)}</span>
            <span>${esc(p.age)}${esc(p.ageUnit[0])}/${esc(p.gender[0])}</span>
          </div>
          <div style="display:flex;justify-content:center;align-items:center;overflow:hidden;">${svg}</div>
          <div style="display:flex;justify-content:space-between;font-size:7pt;color:#334155;">
            <span><strong>${esc(sampleType)}</strong></span>
            <span style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:55%;">${esc(testCodes)}</span>
          </div>
        </div>
      `;
    })
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Sample Labels - ${esc(p.uid)}</title>
  <style>
    @page { size: ${w}mm ${h}mm; margin: 0; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #0f172a; }
    @media print { .sticker { border: none !important; } }
  </style>
</head>
<body>${stickers}</body>
</html>`;
}
