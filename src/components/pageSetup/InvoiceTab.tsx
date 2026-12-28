import { useState } from 'react';
import { FileText, ImagePlus, RefreshCw, Save, Trash2 } from 'lucide-react';
import { labApi } from '../../lib/api';
import { formatAbnormalDisplay } from '../../shared/calculations';
import type {
  AbnormalColorScheme,
  AbnormalSymbolStyle,
  AbnormalValueStyle,
  InvoiceHeaderConfig,
  InvoiceHeaderLine,
  LabSettings,
} from '../../shared/types';
import NumericMmInput from './NumericMmInput';
import RichLineItemsEditor from './RichLineItemsEditor';
import ScaledA4Frame from './ScaledA4Frame';
import {
  DEFAULT_INVOICE_LINE,
  FONT_SIZE_OPTIONS,
  INVOICE_FONT_OPTIONS,
  INVOICE_HEIGHT_CM_OPTIONS,
  INVOICE_MARGIN_MM_OPTIONS,
  LINE_SPACING_OPTIONS,
} from './stateHelpers';

interface InvoiceTabProps {
  invoiceCfg: InvoiceHeaderConfig;
  setInvoiceCfg: (next: InvoiceHeaderConfig) => void;
  draft: LabSettings;
  updateField: <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => void;
  designedReportHtml?: string;
  onSwitchToSignatureTab?: () => void;
  onError: (msg: string | null) => void;
  onSave?: () => Promise<void> | void;
  onPersistPatch?: (patch: Partial<LabSettings>, toastMsg: string) => Promise<void>;
  saving?: boolean;
}

const FOOTER_HEIGHT_OPTIONS = [0, 0.5, 1, 1.2, 1.5, 2, 2.5, 3, 4] as const;

export default function InvoiceTab({
  invoiceCfg,
  setInvoiceCfg,
  draft,
  updateField,
  designedReportHtml = '',
  onSwitchToSignatureTab,
  onError,
  onSave,
  onPersistPatch,
  saving = false,
}: InvoiceTabProps) {
  const [previewKind, setPreviewKind] = useState<'header_footer' | 'full_a4'>('full_a4');
  const footerTexts: InvoiceHeaderLine[] = invoiceCfg.footerTexts ?? [];
  const footerHeightCm = invoiceCfg.footerHeightCm ?? 0;
  const footerPaddingMm = invoiceCfg.footerPaddingMm ?? 2;
  const pageTopMarginMm = invoiceCfg.pageTopMarginMm ?? 6;
  const pageBottomMarginMm = invoiceCfg.pageBottomMarginMm ?? 6;
  const pageLeftMarginMm = invoiceCfg.pageLeftMarginMm ?? 8;
  const pageRightMarginMm = invoiceCfg.pageRightMarginMm ?? 8;

  const fontPx = draft.fontSizePx ?? 10;
  const lineSpacing = draft.lineSpacing ?? 0;
  const abStyle = draft.abnormalValueStyle ?? 'bold';
  const abSymbol = draft.abnormalSymbolStyle ?? 'off';
  const abColor = draft.abnormalColorScheme ?? 'red';
  const abnormalSample = formatAbnormalDisplay('high', abStyle, abSymbol, abColor);

  const pageWidthMm = draft.paperSize === 'A5' ? 148 : draft.paperSize === 'Letter' ? 216 : 210;
  const pageHeightMm = draft.paperSize === 'A5' ? 210 : draft.paperSize === 'Letter' ? 279 : 297;

  const handlePickLogo = async () => {
    onError(null);
    const dataUrl = await labApi.pickImageDataUrl();
    if (!dataUrl) return;
    const nextCfg = { ...invoiceCfg, logoImageDataUrl: dataUrl };
    if (onPersistPatch) {
      await onPersistPatch(
        { invoiceHeaderJson: JSON.stringify(nextCfg) },
        'Invoice logo saved for all bills & designed A4 reports.',
      );
    } else {
      setInvoiceCfg(nextCfg);
    }
  };

  const handleAddSampleFooter = () => {
    setInvoiceCfg({
      ...invoiceCfg,
      footerTexts: [
        {
          ...DEFAULT_INVOICE_LINE('Reports are for clinical correlation only. Not valid for medico-legal purposes.'),
          fontSizePx: 10,
          bold: false,
          italic: true,
          align: 'center',
          color: '#475569',
        },
        {
          ...DEFAULT_INVOICE_LINE('24x7 Sample Collection • Home Collection Available • Subject to Local Jurisdiction'),
          fontSizePx: 10,
          bold: true,
          align: 'center',
          color: '#0f172a',
        },
      ],
    });
  };

  const renderStyledLine = (line: InvoiceHeaderLine, idx: number) => (
    <div
      key={idx}
      style={{
        fontSize: `${line.fontSizePx}px`,
        fontFamily: line.fontFamily ? `'${line.fontFamily}', Arial, sans-serif` : undefined,
        fontWeight: line.bold ? 700 : 400,
        fontStyle: line.italic ? 'italic' : 'normal',
        textDecoration: line.underline ? 'underline' : 'none',
        textAlign: line.align,
        color: line.color,
        lineHeight: 1.28,
      }}
    >
      {line.text || '\u00A0'}
    </div>
  );

  return (
    <div className="space-y-5 max-w-6xl mx-auto">
      {/* Top Banner */}
      <div className="bg-white border border-slate-200 rounded-xl px-5 py-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-50 border border-blue-100 text-blue-600 flex items-center justify-center">
            <FileText className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base font-bold text-slate-900">Invoice &amp; Designed A4 Report Page</h2>
            <p className="text-xs text-slate-500">
              Design your complete A4 page (Header, Bottom Lines, Signatures, Typography &amp; Abnormal Values) — used on Bills AND as the 3rd Report Print mode!
            </p>
          </div>
        </div>
        {onSave && (
          <button
            type="button"
            onClick={onSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
          >
            {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
            Save Invoice Settings
          </button>
        )}
      </div>

      {/* Header Configuration */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="pb-2 border-b border-slate-100">
          <h3 className="text-sm font-bold text-slate-900">Header Configuration</h3>
          <p className="text-xs text-slate-500">
            Configure top logo, height, and margin for bills and designed A4 reports
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 items-start">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Header Height</label>
            <select
              value={invoiceCfg.headerHeightCm}
              onChange={(e) =>
                setInvoiceCfg({ ...invoiceCfg, headerHeightCm: Number(e.target.value) || 2.5 })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {!INVOICE_HEIGHT_CM_OPTIONS.includes(invoiceCfg.headerHeightCm as never) && (
                <option value={invoiceCfg.headerHeightCm}>{invoiceCfg.headerHeightCm} cm</option>
              )}
              {INVOICE_HEIGHT_CM_OPTIONS.map((cm) => (
                <option key={cm} value={cm}>
                  {cm} cm
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Header Margin</label>
            <select
              value={invoiceCfg.headerPaddingMm}
              onChange={(e) =>
                setInvoiceCfg({ ...invoiceCfg, headerPaddingMm: Number(e.target.value) || 0 })
              }
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {!INVOICE_MARGIN_MM_OPTIONS.includes(invoiceCfg.headerPaddingMm as never) && (
                <option value={invoiceCfg.headerPaddingMm}>{invoiceCfg.headerPaddingMm} mm</option>
              )}
              {INVOICE_MARGIN_MM_OPTIONS.map((mm) => (
                <option key={mm} value={mm}>
                  {mm} mm
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Logo Image</label>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePickLogo}
                className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
              >
                <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                {invoiceCfg.logoImageDataUrl ? 'Change Logo' : 'Upload Logo'}
              </button>
              {invoiceCfg.logoImageDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    const nextCfg = { ...invoiceCfg, logoImageDataUrl: '' };
                    if (onPersistPatch) {
                      void onPersistPatch({ invoiceHeaderJson: JSON.stringify(nextCfg) }, 'Invoice logo removed.');
                    } else {
                      setInvoiceCfg(nextCfg);
                    }
                  }}
                  className="p-2 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50"
                  title="Remove logo"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            {invoiceCfg.logoImageDataUrl && (
              <div className="mt-2 p-2 rounded-lg border border-slate-200 bg-slate-50 flex items-center gap-2">
                <img
                  src={invoiceCfg.logoImageDataUrl}
                  alt="Current logo"
                  className="h-10 max-w-[90px] object-contain"
                />
                <span className="text-[11px] text-slate-500">Current logo</span>
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Logo Position</label>
            <div className="grid grid-cols-2 rounded-lg border border-slate-200 p-0.5 bg-slate-50">
              {(['left', 'right'] as const).map((side) => (
                <button
                  key={side}
                  type="button"
                  onClick={() => setInvoiceCfg({ ...invoiceCfg, logoSide: side })}
                  className={`py-1.5 rounded-md text-xs font-semibold capitalize transition-colors ${
                    invoiceCfg.logoSide === side
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {side}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Header Text Items */}
      <RichLineItemsEditor
        title="Header Text Items"
        subtitle="Add custom lab title, tagline, address, or phone rows with font, size, color, and alignment"
        lines={invoiceCfg.headerTexts}
        placeholderPrefix="Header line"
        emptyLabel="No invoice header text items configured"
        addButtonLabel="Add Text Item"
        onChange={(headerTexts) => setInvoiceCfg({ ...invoiceCfg, headerTexts })}
      />

      {/* Bottom Lines / Footer Configuration */}
      <div className="space-y-3">
        <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Invoice A4 Page Margins &amp; Footer Spacing</h3>
            <p className="text-xs text-slate-500">
              Set exact outer page margins (0–45 mm). To move your bottom lines closer to the bottom paper edge, set <strong>Page Bottom Margin</strong> to 2–6 mm and <strong>Footer Height</strong> to <strong>0 cm</strong>.
            </p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <NumericMmInput
              label="Top Margin (mm)"
              value={pageTopMarginMm}
              min={0}
              max={45}
              onCommit={(v) => setInvoiceCfg({ ...invoiceCfg, pageTopMarginMm: v })}
            />
            <NumericMmInput
              label="Bottom Margin (mm)"
              value={pageBottomMarginMm}
              min={0}
              max={45}
              onCommit={(v) => setInvoiceCfg({ ...invoiceCfg, pageBottomMarginMm: v })}
            />
            <NumericMmInput
              label="Left Margin (mm)"
              value={pageLeftMarginMm}
              min={0}
              max={40}
              onCommit={(v) => setInvoiceCfg({ ...invoiceCfg, pageLeftMarginMm: v })}
            />
            <NumericMmInput
              label="Right Margin (mm)"
              value={pageRightMarginMm}
              min={0}
              max={40}
              onCommit={(v) => setInvoiceCfg({ ...invoiceCfg, pageRightMarginMm: v })}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-end pt-2 border-t border-slate-100">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Footer Min Height (0 cm = tight at bottom)</label>
              <select
                value={footerHeightCm}
                onChange={(e) =>
                  setInvoiceCfg({ ...invoiceCfg, footerHeightCm: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                {!FOOTER_HEIGHT_OPTIONS.includes(footerHeightCm as never) && (
                  <option value={footerHeightCm}>{footerHeightCm} cm</option>
                )}
                {FOOTER_HEIGHT_OPTIONS.map((cm) => (
                  <option key={cm} value={cm}>
                    {cm === 0 ? '0 cm (Tight / Auto)' : `${cm} cm`}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1.5">Footer Inner Padding (border to text)</label>
              <select
                value={footerPaddingMm}
                onChange={(e) =>
                  setInvoiceCfg({ ...invoiceCfg, footerPaddingMm: Number(e.target.value) })
                }
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
              >
                {!INVOICE_MARGIN_MM_OPTIONS.includes(footerPaddingMm as never) && (
                  <option value={footerPaddingMm}>{footerPaddingMm} mm</option>
                )}
                {INVOICE_MARGIN_MM_OPTIONS.map((mm) => (
                  <option key={mm} value={mm}>
                    {mm} mm
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <RichLineItemsEditor
          title="Bottom Lines / Footer Text Items"
          subtitle="Lines automatically pair side-by-side (2 per row): Line 1 & 2 on Row 1, Line 3 & 4 on Row 2!"
          lines={footerTexts}
          placeholderPrefix="Bottom line"
          emptyLabel="No custom bottom lines added yet"
          addButtonLabel="Add Bottom Line"
          parallel2Col
          onChange={(nextFooter) => setInvoiceCfg({ ...invoiceCfg, footerTexts: nextFooter })}
          defaultNewLine={() => ({
            ...DEFAULT_INVOICE_LINE(''),
            fontSizePx: 10,
            bold: false,
            align: footerTexts.length % 2 === 0 ? 'left' : 'right',
            color: '#475569',
          })}
          extraEmptyAction={{ label: 'Add Sample Footer', onClick: handleAddSampleFooter }}
        />
      </div>

      {/* Signature Display (for Invoice / Designed A4 mode ONLY — never pre-printed photo!) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold text-slate-900">Signature display (Designed A4 mode)</h3>
            <p className="text-xs text-slate-500">
              Show doctor signature graphic and name on your app-designed Invoice A4 reports. Pre-printed Lab Letterheads keep signatures OFF automatically.
            </p>
          </div>
          {onSwitchToSignatureTab && (
            <button
              type="button"
              onClick={onSwitchToSignatureTab}
              className="text-xs font-semibold text-blue-600 hover:underline"
            >
              Edit Signatory Names &amp; Images &rarr;
            </button>
          )}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            {
              key: 'signatureOnLetterhead' as const,
              checked: draft.signatureOnLetterhead ?? true,
              label: 'Signature Graphic on Designed A4',
              hint: 'Render uploaded doctor/technician signature images on Invoice A4 reports',
            },
            {
              key: 'doctorNameOnLetterhead' as const,
              checked: draft.doctorNameOnLetterhead ?? true,
              label: 'Doctor Name & Designation on Designed A4',
              hint: 'Render title and qualification text below the signature line',
            },
          ].map((item) => (
            <label
              key={item.key}
              className={`flex items-start gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                item.checked
                  ? 'border-blue-300 bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:bg-slate-50'
              }`}
            >
              <input
                type="checkbox"
                checked={item.checked}
                onChange={(e) => updateField(item.key, e.target.checked)}
                className="mt-0.5 rounded border-slate-300 text-blue-600"
              />
              <div>
                <div className="text-xs font-semibold text-slate-800">{item.label}</div>
                <div className="text-[11px] text-slate-500">{item.hint}</div>
              </div>
            </label>
          ))}
        </div>
      </div>

      {/* Typography & Abnormal Values (Designed A4 & Report Formatting) */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div>
          <h3 className="text-sm font-bold text-slate-900">Typography &amp; abnormal values</h3>
          <p className="text-xs text-slate-500">
            Control report font, spacing, high/low highlight styling, and optional report sections
          </p>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Report Font</label>
            <select
              value={draft.fontFamily || 'Arial'}
              onChange={(e) => updateField('fontFamily', e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              {INVOICE_FONT_OPTIONS.map((f) => (
                <option key={f} value={f}>{f}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Font size (px)</label>
            <select
              value={fontPx}
              onChange={(e) => updateField('fontSizePx', Number(e.target.value))}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value={0}>Default (pt)</option>
              {FONT_SIZE_OPTIONS.map((sz) => (
                <option key={sz} value={sz}>{sz}px</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Line spacing</label>
            <select
              value={lineSpacing}
              onChange={(e) => updateField('lineSpacing', Number(e.target.value))}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              {LINE_SPACING_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Default Layout</label>
            <select
              value={draft.printLayoutDefault ?? 'separate'}
              onChange={(e) =>
                updateField('printLayoutDefault', e.target.value as LabSettings['printLayoutDefault'])
              }
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="separate">Separate Pages</option>
              <option value="back_to_back">Back-to-back</option>
            </select>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Abnormal emphasis</label>
            <select
              value={abStyle}
              onChange={(e) => updateField('abnormalValueStyle', e.target.value as AbnormalValueStyle)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="bold">Bold</option>
              <option value="bold-underline">Bold &amp; Underline</option>
              <option value="underline">Underline</option>
              <option value="none">Normal</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">High/Low indicator</label>
            <select
              value={abSymbol}
              onChange={(e) => updateField('abnormalSymbolStyle', e.target.value as AbnormalSymbolStyle)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="off">Off</option>
              <option value="arrows">Arrows (↑ / ↓)</option>
              <option value="letters">Letters (H / L)</option>
              <option value="triangles">Triangles (▲ / ▼)</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium text-slate-600 mb-1">Abnormal color</label>
            <select
              value={abColor}
              onChange={(e) => updateField('abnormalColorScheme', e.target.value as AbnormalColorScheme)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-xs bg-white"
            >
              <option value="red">Red</option>
              <option value="red-blue">Red (High) / Blue (Low)</option>
              <option value="red-green">Red / Green</option>
              <option value="off">Black only</option>
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-lg bg-slate-50 border border-slate-200 text-xs">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showDepartmentHeader ?? true}
                onChange={(e) => updateField('showDepartmentHeader', e.target.checked)}
              />
              Department Headings
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showBarcode ?? true}
                onChange={(e) => updateField('showBarcode', e.target.checked)}
              />
              Patient Barcode
            </label>
            <label className="inline-flex items-center gap-1.5 text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={draft.showTestMethod ?? true}
                onChange={(e) => updateField('showTestMethod', e.target.checked)}
              />
              Test Method
            </label>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-slate-500">Abnormal Sample:</span>
            <span
              style={{
                color: abnormalSample.color,
                fontWeight: abnormalSample.fontWeight,
                textDecoration: abnormalSample.textDecoration,
              }}
            >
              18.5 {abnormalSample.symbol}
            </span>
          </div>
        </div>
      </div>

      {/* Full-width Header + Footer / Full A4 Designed Preview */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wide">
              Designed Page Preview
            </h3>
            <span className="text-[11px] text-slate-400">
              Header {invoiceCfg.headerHeightCm}cm / {invoiceCfg.headerPaddingMm}mm • Footer {footerHeightCm}cm / {footerPaddingMm}mm
            </span>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 p-0.5 bg-slate-50 text-[11px]">
            <button
              type="button"
              onClick={() => setPreviewKind('full_a4')}
              className={`px-2.5 py-1 rounded ${previewKind === 'full_a4' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
            >
              Full A4 Report
            </button>
            <button
              type="button"
              onClick={() => setPreviewKind('header_footer')}
              className={`px-2.5 py-1 rounded ${previewKind === 'header_footer' ? 'bg-blue-600 text-white font-semibold' : 'text-slate-600'}`}
            >
              Header &amp; Footer Bands
            </button>
          </div>
        </div>

        {previewKind === 'full_a4' && designedReportHtml ? (
          <div className="max-w-[720px] mx-auto">
            <ScaledA4Frame
              html={designedReportHtml}
              pageWidthMm={pageWidthMm}
              pageHeightMm={pageHeightMm}
              title="Designed A4 Report Preview"
            />
          </div>
        ) : (
          <div className="border border-slate-300 rounded-lg bg-white p-4 space-y-5">
            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">Header Preview</div>
              <div
                className="border-b-2 border-slate-900 flex items-center justify-between gap-4"
                style={{
                  minHeight: `${invoiceCfg.headerHeightCm}cm`,
                  padding: `${invoiceCfg.headerPaddingMm}mm`,
                  flexDirection: invoiceCfg.logoSide === 'right' ? 'row-reverse' : 'row',
                }}
              >
                {invoiceCfg.logoImageDataUrl && (
                  <img
                    src={invoiceCfg.logoImageDataUrl}
                    alt="Invoice Header Logo"
                    style={{
                      maxHeight: `${Math.round(Math.max(1.2, invoiceCfg.headerHeightCm) * 32)}px`,
                      maxWidth: '190px',
                      width: 'auto',
                      objectFit: 'contain',
                    }}
                  />
                )}
                <div className="flex-1">
                  {invoiceCfg.headerTexts.map(renderStyledLine)}
                  {!invoiceCfg.logoImageDataUrl && invoiceCfg.headerTexts.length === 0 && (
                    <div className="text-center text-xs text-slate-400 py-4">
                      Upload a logo and add header text items above to preview your header.
                    </div>
                  )}
                </div>
              </div>
            </div>

            <div className="py-5 text-center text-xs text-slate-400 border border-dashed border-slate-200 rounded-lg bg-slate-50/50">
              Bill items / Patient report results appear here
            </div>

            <div>
              <div className="text-[10px] font-bold text-slate-400 uppercase mb-1">Bottom Lines / Footer Preview</div>
              <div
                className="border-t-2 border-slate-900 flex flex-col justify-end gap-0.5"
                style={{
                  minHeight: footerHeightCm > 0 ? `${footerHeightCm}cm` : undefined,
                  padding: `${footerPaddingMm}mm`,
                }}
              >
                {footerTexts.length >= 2 ? (
                  <div
                    className="w-full"
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '1fr 1fr',
                      columnGap: '14px',
                      rowGap: '2px',
                      alignItems: 'baseline',
                    }}
                  >
                    {footerTexts.map(renderStyledLine)}
                  </div>
                ) : footerTexts.length === 1 ? (
                  footerTexts.map(renderStyledLine)
                ) : (
                  <div className="text-center text-xs text-slate-400">
                    Add bottom lines above to show disclaimers, timings, or jurisdiction text here.
                  </div>
                )}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
