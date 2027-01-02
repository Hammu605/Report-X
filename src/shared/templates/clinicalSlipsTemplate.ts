import { renderCode128Svg } from '../codes';
import type { LabSettings, QcControl, QcEntry, VisitDetail, VisitTestDetail } from '../types';
import { esc, formatDateTime } from './helpers';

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
          <div style="display:flex;justify-content:space-between;font-size:7pt;color:#000000;">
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
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; color: #000000; }
    @media print { .sticker { border: none !important; } html, body { color: #000000 !important; font-weight: 600; } }
  </style>
</head>
<body>${stickers}</body>
</html>`;
}

export function buildCollectionSlipHtml(detail: VisitDetail, settings: LabSettings): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const barcodeSvg = renderCode128Svg(p.uid, { height: 28, showText: true, barWidth: 1.1 });

  const testRows = detail.visitTests
    .map(
      (vt, idx) => `
      <tr>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${idx + 1}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #94a3b8;font-weight:600;">${esc(vt.groupName)} <span style="color:#000000;font-weight:400;">(${esc(vt.groupCode)})</span></td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(vt.sampleType || 'Sample')}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${vt.sampleCollected ? 'Collected' : 'Pending'}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(vt.collectedBy || '-')}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Sample Collection Slip - ${esc(detail.invoiceNo)}</title>
  <style>
    @page { size: A5 portrait; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 11px; color: #000000; background: #fff; }
    @media print { html, body { color: #000000 !important; font-weight: 500; } th, strong { font-weight: 800 !important; } }
  </style>
</head>
<body>
  <div style="display:flex;justify-content:space-between;align-items:center;border-bottom:2px solid #0f172a;padding-bottom:6px;margin-bottom:8px;">
    <div>
      <div style="font-size:15px;font-weight:800;">${esc(settings.labName)}</div>
      <div style="font-size:11px;font-weight:700;letter-spacing:0.5px;color:#334155;">SAMPLE COLLECTION SLIP</div>
    </div>
    <div>${barcodeSvg}</div>
  </div>

  ${
    detail.isHomeCollection
      ? `<div style="background:#fef3c7;border:1px solid #f59e0b;border-radius:4px;padding:6px 8px;margin-bottom:8px;">
           <strong>HOME COLLECTION</strong> ${detail.collectionSlot ? `• Slot: ${esc(detail.collectionSlot)}` : ''}
           ${detail.collectionAddress ? `<div>Address: ${esc(detail.collectionAddress)}</div>` : ''}
         </div>`
      : ''
  }

  <div style="display:flex;justify-content:space-between;margin-bottom:8px;border:1px solid #cbd5e1;border-radius:4px;padding:6px 8px;">
    <div>
      <div><strong>Patient:</strong> ${esc(fullName)} (${esc(p.age)} ${esc(p.ageUnit)} / ${esc(p.gender)})</div>
      <div><strong>Mobile:</strong> ${esc(p.mobile || '-')}</div>
      <div><strong>Refer By:</strong> ${esc(detail.refererName || 'SELF')}</div>
    </div>
    <div style="text-align:right;">
      <div><strong>UID:</strong> ${esc(p.uid)}</div>
      <div><strong>Invoice:</strong> ${esc(detail.invoiceNo)}</div>
      <div><strong>Date:</strong> ${esc(formatDateTime(detail.visitDate))}</div>
    </div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin-bottom:12px;">
    <thead>
      <tr style="background:#f1f5f9;border-top:1px solid #94a3b8;border-bottom:1px solid #94a3b8;">
        <th style="text-align:left;padding:5px 6px;">#</th>
        <th style="text-align:left;padding:5px 6px;">Test</th>
        <th style="text-align:left;padding:5px 6px;">Container / Sample</th>
        <th style="text-align:left;padding:5px 6px;">Status</th>
        <th style="text-align:left;padding:5px 6px;">Collected By</th>
      </tr>
    </thead>
    <tbody>${testRows}</tbody>
  </table>

  <div style="display:flex;justify-content:space-between;font-size:10px;color:#000000;margin-top:16px;padding-top:8px;border-top:1px dashed #000000;">
    <span>Phlebotomist Sign: ____________________</span>
    <span>Collection Time: ____________________</span>
  </div>
</body>
</html>`;
}

export function buildQcReportHtml(control: QcControl, entries: QcEntry[], settings: LabSettings): string {
  const rows = entries
    .map(
      (e) => `
      <tr>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(e.runDate)}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;">${e.measuredValue} ${esc(control.unit)}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${e.zScore.toFixed(2)} SD</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;font-weight:700;color:${e.status === 'reject_3s' ? '#dc2626' : e.status === 'warning_2s' ? '#d97706' : '#16a34a'};">${esc(e.status)}</td>
        <td style="padding:5px 6px;border-bottom:1px solid #e2e8f0;">${esc(e.note || '-')}</td>
      </tr>`,
    )
    .join('');

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>QC Report - ${esc(control.testName)} ${esc(control.parameterName)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0; font-family: Arial, Helvetica, sans-serif; font-size: 11.5px; color: #000000; background: #fff; }
    @media print { html, body { color: #000000 !important; font-weight: 500; } th, strong { font-weight: 800 !important; } }
  </style>
</head>
<body>
  <div style="border-bottom:2px solid #1e4fc2;padding-bottom:8px;margin-bottom:10px;">
    <div style="font-size:18px;font-weight:800;color:#1e4fc2;">${esc(settings.labName)}</div>
    <div style="font-size:12px;font-weight:700;color:#334155;">INTERNAL QUALITY CONTROL (LEVEY-JENNINGS) REPORT</div>
  </div>

  <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;border:1px solid #cbd5e1;border-radius:4px;padding:8px;margin-bottom:12px;background:#f8fafc;">
    <div><strong>Test / Parameter:</strong> ${esc(control.testName)} — ${esc(control.parameterName)}</div>
    <div><strong>Level:</strong> ${esc(control.controlLevel)}</div>
    <div><strong>Lot Number:</strong> ${esc(control.lotNumber || '-')}</div>
    <div><strong>Target Mean:</strong> ${control.targetMean} ${esc(control.unit)}</div>
    <div><strong>Target 1SD:</strong> ${control.sd} ${esc(control.unit)}</div>
    <div><strong>Total Runs:</strong> ${entries.length}</div>
  </div>

  <table style="width:100%;border-collapse:collapse;">
    <thead>
      <tr style="background:#e2e8f0;">
        <th style="text-align:left;padding:6px;">Run Date</th>
        <th style="text-align:left;padding:6px;">Measured Value</th>
        <th style="text-align:left;padding:6px;">Z-Score</th>
        <th style="text-align:left;padding:6px;">Westgard Status</th>
        <th style="text-align:left;padding:6px;">Note</th>
      </tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
</body>
</html>`;
}
