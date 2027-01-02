import { renderCode128Svg, renderQrSvg } from '../codes';
import { formatRupeesInWords } from '../partnerPricing';
import { buildGenericUpiUri, DEFAULT_ACCEPTED_PAYMENT_METHODS } from '../subscriptionHelpers';
import type { LabSettings, ReceiptFormat, VisitDetail } from '../types';
import { esc, formatDateTime, formatMoney, parseInvoiceHeader } from './helpers';

export function buildReceiptPrintHtml(
  detail: VisitDetail,
  settings: LabSettings,
  format: ReceiptFormat,
): string {
  const p = detail.patientSnapshot;
  const fullName = `${p.title ? `${p.title} ` : ''}${p.fullName}`.trim();
  const isThermal = format === '80mm' || format === '58mm';
  const is58mm = format === '58mm';
  const pageCss =
    format === '80mm'
      ? '@page { size: 80mm auto; margin: 3mm; } body { width: 74mm; font-size: 11px; }'
      : format === '58mm'
        ? '@page { size: 58mm auto; margin: 2mm; } body { width: 54mm; font-size: 9.5px; }'
        : format === 'a5'
          ? '@page { size: A5; margin: 10mm; } body { font-size: 12px; }'
          : '@page { size: A4; margin: 12mm; } body { font-size: 12.5px; }';

  const itemDiscounts = detail.billingItems.reduce((sum, item) => sum + (Number(item.itemDiscount) || 0), 0);

  const itemsRows = detail.billingItems
    .map((item, i) =>
      is58mm
        ? `
      <tr>
        <td style="padding:3px 2px;border-bottom:1px dashed #000000;">${esc(item.name)}</td>
        <td style="padding:3px 2px;border-bottom:1px dashed #000000;text-align:right;font-weight:700;">${formatMoney(item.netAmount)}</td>
      </tr>`
        : `
      <tr>
        <td style="padding:4px 3px;border-bottom:1px dashed #000000;">${isThermal ? '' : `${i + 1}. `}${esc(item.name)}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #000000;text-align:right;">${formatMoney(item.unitPrice)}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #000000;text-align:right;">${item.itemDiscount > 0 ? formatMoney(item.itemDiscount) : '-'}</td>
        <td style="padding:4px 3px;border-bottom:1px dashed #000000;text-align:right;font-weight:700;">${formatMoney(item.netAmount)}</td>
      </tr>`,
    )
    .join('');

  const paymentsRows = detail.payments
    .map(
      (pay) => `
      <div style="display:flex;justify-content:space-between;font-size:0.9em;color:#000000;">
        <span>${pay.isRefund ? 'Refund' : 'Paid'} (${esc(pay.mode)})</span>
        <span>${pay.isRefund ? '-' : ''}${formatMoney(pay.amount)}</span>
      </div>`,
    )
    .join('');

  const overpaid = Math.max(0, Math.round((detail.paidAmount - detail.total) * 100) / 100);
  const taxPct = Number(detail.taxPercent ?? settings.gstPercent ?? 0);
  const taxAmt = Number(detail.taxAmount ?? 0);
  const taxMode = detail.taxMode ?? settings.taxMode ?? 'exempt';
  const gstin = (settings.gstin ?? '').trim();
  const stateName = (settings.stateName ?? '').trim();
  const taxRowsHtml =
    taxAmt > 0 && taxPct > 0
      ? `<div style="display:flex;justify-content:space-between;font-size:0.9em;color:#000000;"><span>GST (${taxPct}%${taxMode === 'inclusive' ? ' Incl.' : ''})</span><span>${taxMode === 'inclusive' ? `(Incl. ${formatMoney(taxAmt)})` : `+${formatMoney(taxAmt)}`}</span></div>`
      : '';

  const invoiceHeaderCfg = parseInvoiceHeader(settings.invoiceHeaderJson);
  const resolvedReceiptLogoUrl = (invoiceHeaderCfg?.logoImageDataUrl || settings.logoDataUrl || '').trim();
  const headerSectionHtml =
    !isThermal && invoiceHeaderCfg
      ? `
      <div style="border-bottom:1.5px solid #0f172a;padding:${invoiceHeaderCfg.headerPaddingMm}mm;margin-bottom:8px;min-height:${invoiceHeaderCfg.headerHeightCm}cm;display:flex;flex-direction:${invoiceHeaderCfg.logoSide === 'right' ? 'row-reverse' : 'row'};align-items:center;justify-content:space-between;gap:10px;">
        ${
          resolvedReceiptLogoUrl
            ? `<img src="${esc(resolvedReceiptLogoUrl)}" alt="Logo" style="max-height:${Math.round(Math.max(1.2, invoiceHeaderCfg.headerHeightCm) * 34)}px;max-width:190px;width:auto;object-fit:contain;" />`
            : ''
        }
        <div style="flex:1;">
          ${invoiceHeaderCfg.headerTexts
            .map(
              (line) =>
                `<div style="font-size:${line.fontSizePx}px;${line.fontFamily ? `font-family:${esc(line.fontFamily.replace(/['"]/g, ''))};` : ''}font-weight:${line.bold ? 700 : 400};font-style:${line.italic ? 'italic' : 'normal'};text-decoration:${line.underline ? 'underline' : 'none'};text-align:${line.align};color:${esc(line.color)};line-height:1.28;">${esc(line.text)}</div>`,
            )
            .join('')}
          <div style="margin-top:4px;font-weight:700;letter-spacing:0.6px;font-size:0.9em;text-align:center;">CASH RECEIPT / BILL (${format.toUpperCase()})</div>
        </div>
      </div>
    `
      : `
      <div style="text-align:center;border-bottom:1.5px solid #0f172a;padding-bottom:6px;margin-bottom:8px;">
        ${
          resolvedReceiptLogoUrl
            ? `<div style="margin-bottom:4px;"><img src="${esc(resolvedReceiptLogoUrl)}" alt="Logo" style="max-height:${is58mm ? 34 : isThermal ? 42 : 56}px;max-width:${isThermal ? '120px' : '160px'};width:auto;object-fit:contain;margin:0 auto;display:block;" /></div>`
            : ''
        }
        ${
          invoiceHeaderCfg && invoiceHeaderCfg.headerTexts.length > 0
            ? invoiceHeaderCfg.headerTexts
                .map(
                  (line) =>
                    `<div style="font-size:${is58mm ? Math.min(12, Math.max(9, line.fontSizePx - 2)) : Math.min(15, Math.max(10, line.fontSizePx - 1))}px;font-weight:${line.bold ? 700 : 400};text-align:center;color:${esc(line.color)};line-height:1.25;">${esc(line.text)}</div>`,
                )
                .join('')
            : `<div style="font-size:1.25em;font-weight:800;">${esc(settings.labName)}</div>
               ${settings.address ? `<div style="font-size:0.85em;color:#000000;">${esc(settings.address)}</div>` : ''}
               ${settings.phones ? `<div style="font-size:0.85em;color:#000000;">Ph: ${esc(settings.phones)}</div>` : ''}`
        }
        <div style="margin-top:4px;font-weight:700;letter-spacing:0.6px;font-size:0.95em;">CASH RECEIPT / BILL (${format.toUpperCase()})</div>
      </div>
    `;

  const payQrAmount = detail.balance > 0 ? detail.balance : detail.total;
  const upiUri =
    settings.showQrCode !== false && (settings.paymentUpiId ?? '').trim() && payQrAmount > 0
      ? buildGenericUpiUri({
          upiId: settings.paymentUpiId ?? '',
          payeeName: (settings.paymentUpiName ?? '').trim() || settings.labName,
          amountInr: payQrAmount,
          transactionNote: detail.invoiceNo,
        })
      : null;
  let qrSvgHtml = '';
  if (upiUri) {
    try {
      qrSvgHtml = renderQrSvg(upiUri, is58mm ? 64 : 82);
    } catch {
      qrSvgHtml = '';
    }
  }

  const qrHtml = qrSvgHtml
    ? `<div style="display:inline-flex;flex-direction:column;align-items:center;gap:3px;">
         ${qrSvgHtml}
         <span style="font-size:0.74em;color:#000000;font-family:monospace;">UPI: ${esc((settings.paymentUpiId ?? '').trim())}</span>
       </div>`
    : '';
  const billBarcodeSvg =
    settings.showBarcode !== false
      ? renderCode128Svg(detail.invoiceNo, { height: is58mm ? 18 : 22, showText: false, barWidth: is58mm ? 0.85 : 1.0 })
      : '';

  const bankLines = [
    settings.bankAccountHolder?.trim() ? `A/C Holder: <strong>${esc(settings.bankAccountHolder.trim())}</strong>` : '',
    settings.bankName?.trim() ? `Bank: <strong>${esc(settings.bankName.trim())}</strong>` : '',
    settings.bankAccountNumber?.trim() ? `A/C No: <strong style="font-family:monospace;">${esc(settings.bankAccountNumber.trim())}</strong>` : '',
    settings.bankIfsc?.trim() ? `IFSC: <strong style="font-family:monospace;">${esc(settings.bankIfsc.trim())}</strong>` : '',
    settings.bankBranch?.trim() ? `Branch: ${esc(settings.bankBranch.trim())}` : '',
  ].filter(Boolean);

  const bankBoxHtml =
    bankLines.length > 0
      ? `<div style="margin-top:8px;padding:6px 8px;border:1px dashed #000000;border-radius:6px;background:#f8fafc;text-align:left;font-size:0.8em;color:#000000;line-height:1.45;width:100%;">
           <div style="font-weight:700;color:#000000;margin-bottom:2px;">Bank Transfer / NEFT / IMPS Details</div>
           <div>${bankLines.join(' • ')}</div>
         </div>`
      : '';

  const acceptedModesText = (settings.acceptedPaymentMethods ?? '').trim() || DEFAULT_ACCEPTED_PAYMENT_METHODS;
  const acceptedModesHtml = `<div style="font-size:0.74em;color:#000000;margin-top:4px;"><strong>Accepted Modes:</strong> ${esc(acceptedModesText)}</div>`;

  const customFooterLines = (invoiceHeaderCfg?.footerTexts ?? []).filter((l) => l.text.trim().length > 0);
  const renderFooterLine = (line: typeof customFooterLines[number]) =>
    `<div style="font-size:${is58mm ? Math.min(10, Math.max(8, line.fontSizePx - 2)) : isThermal ? Math.min(12, Math.max(8.5, line.fontSizePx - 1)) : line.fontSizePx}px;${line.fontFamily ? `font-family:${esc(line.fontFamily.replace(/['"]/g, ''))};` : ''}font-weight:${line.bold ? 700 : 400};font-style:${line.italic ? 'italic' : 'normal'};text-decoration:${line.underline ? 'underline' : 'none'};text-align:${isThermal ? 'center' : line.align};color:${esc(line.color)};line-height:1.3;">${esc(line.text)}</div>`;
  const customFooterInner =
    !isThermal && customFooterLines.length >= 2
      ? `<div style="display:grid;grid-template-columns:1fr 1fr;column-gap:14px;row-gap:2px;align-items:baseline;width:100%;">${customFooterLines.map(renderFooterLine).join('')}</div>`
      : customFooterLines.map(renderFooterLine).join('');
  const customFooterHtml =
    customFooterLines.length > 0
      ? `<div style="margin-top:10px;border-top:1.5px solid #0f172a;padding:${isThermal ? '4px 0 0 0' : `${invoiceHeaderCfg?.footerPaddingMm ?? 2}mm`};width:100%;${!isThermal && (invoiceHeaderCfg?.footerHeightCm ?? 0) > 0 ? `min-height:${invoiceHeaderCfg?.footerHeightCm}cm;display:flex;flex-direction:column;justify-content:flex-end;` : ''}">
           ${customFooterInner}
         </div>`
      : '';

  return `<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Receipt ${esc(detail.invoiceNo)} (${format.toUpperCase()})</title>
  <style>
    ${pageCss}
    * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
    body { margin: 0 auto; font-family: Arial, Helvetica, sans-serif; color: #000000; background: #fff; }
    @media print {
      html, body { color: #000000 !important; font-weight: 500; }
      td, th, div, span { color: inherit; }
      strong, th { font-weight: 800 !important; color: #000000 !important; }
    }
  </style>
</head>
<body>
  ${headerSectionHtml}

  <div style="display:flex;justify-content:space-between;align-items:flex-start;flex-wrap:wrap;gap:6px;margin-bottom:8px;font-size:0.92em;">
    <div>
      <div><strong>Bill No:</strong> ${esc(detail.invoiceNo)}</div>
      <div><strong>UID:</strong> ${esc(p.uid)}</div>
      <div><strong>Patient:</strong> ${esc(fullName)} (${esc(p.age)}${esc(p.ageUnit[0])}/${esc(p.gender[0])})</div>
    </div>
    <div style="text-align:${isThermal ? 'left' : 'right'};">
      <div><strong>Date:</strong> ${esc(formatDateTime(detail.visitDate))}</div>
      <div><strong>Ref By:</strong> ${esc(detail.refererName || 'SELF')}</div>
      ${gstin ? `<div><strong>GSTIN:</strong> ${esc(gstin)}</div>` : ''}
      ${stateName ? `<div><strong>Place of Supply:</strong> ${esc(stateName)}</div>` : ''}
      ${billBarcodeSvg ? `<div style="margin-top:4px;">${billBarcodeSvg}</div>` : ''}
    </div>
  </div>

  <table style="width:100%;border-collapse:collapse;margin-bottom:8px;">
    <thead>
      ${
        is58mm
          ? `<tr style="border-top:1.5px solid #000000;border-bottom:1.5px solid #000000;background:#e5e7eb;">
              <th style="text-align:left;padding:3px 2px;">Test / Package</th>
              <th style="text-align:right;padding:3px 2px;">Net</th>
            </tr>`
          : `<tr style="border-top:1.5px solid #000000;border-bottom:1.5px solid #000000;background:#e5e7eb;">
              <th style="text-align:left;padding:4px 3px;">Test / Package</th>
              <th style="text-align:right;padding:4px 3px;">MRP</th>
              <th style="text-align:right;padding:4px 3px;">Disc</th>
              <th style="text-align:right;padding:4px 3px;">Net</th>
            </tr>`
      }
    </thead>
    <tbody>${itemsRows}</tbody>
  </table>

  <div style="border-top:1px solid #0f172a;padding-top:6px;display:flex;flex-direction:column;gap:3px;">
    <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>${formatMoney(detail.subtotal)}</span></div>
    ${itemDiscounts > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Item Discounts</span><span>-${formatMoney(itemDiscounts)}</span></div>` : ''}
    ${detail.discount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Extra Discount</span><span>-${formatMoney(detail.discount)}</span></div>` : ''}
    ${taxRowsHtml}
    <div style="display:flex;justify-content:space-between;font-weight:800;font-size:1.1em;"><span>Net Payable</span><span>${formatMoney(detail.total)}</span></div>
    ${paymentsRows}
    ${detail.paidAmount > 0 ? `<div style="display:flex;justify-content:space-between;font-size:0.85em;color:#000000;"><span>Amount Paid (In Words)</span><span style="font-weight:700;text-align:right;">${esc(formatRupeesInWords(detail.paidAmount))}</span></div>` : ''}
    <div style="display:flex;justify-content:space-between;font-weight:700;color:${overpaid > 0 ? '#d97706' : detail.balance > 0 ? '#dc2626' : '#16a34a'};border-top:1px dashed #000000;padding-top:4px;">
      <span>${overpaid > 0 ? 'Refund Due to Patient' : 'Balance Due'}</span><span>${formatMoney(overpaid > 0 ? overpaid : detail.balance)}</span>
    </div>
  </div>

  <div style="text-align:center;margin-top:10px;display:flex;flex-direction:column;align-items:center;gap:6px;">
    ${qrHtml}
    ${bankBoxHtml}
    ${acceptedModesHtml}
    <div style="font-size:0.8em;color:#000000;font-weight:600;">Thank you! Wishing you good health.</div>
    ${customFooterHtml}
  </div>
</body>
</html>`;
}
