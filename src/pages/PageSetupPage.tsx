import { useEffect, useMemo, useState } from 'react';
import {
  CheckCircle2,
  ImagePlus,
  Plus,
  Printer,
  RotateCcw,
  Save,
  Trash2,
  Undo2,
} from 'lucide-react';
import { labApi } from '../lib/api';
import { clampMarginMm, getSamplePreviewVisit } from '../lib/pageSetupPreview';
import { formatAbnormalDisplay } from '../shared/calculations';
import { buildReportPrintHtml } from '../shared/printTemplates';
import type {
  AbnormalColorScheme,
  AbnormalSymbolStyle,
  AbnormalValueStyle,
  InvoiceHeaderConfig,
  InvoiceHeaderLine,
  LabSettings,
  PageSetupSignatory,
} from '../shared/types';

interface PageSetupPageProps {
  embedded?: boolean;
  initialSettings?: LabSettings;
  onSaved?: (settings: LabSettings) => void;
}

type SetupTab = 'print' | 'signature' | 'invoice';

const FONT_SIZE_OPTIONS = [8, 9, 10, 11, 12, 13] as const;
const LINE_SPACING_OPTIONS = [
  { label: 'Default', value: 0 },
  { label: '0.8×', value: 0.8 },
  { label: '0.9×', value: 0.9 },
  { label: '1.0×', value: 1.0 },
  { label: '1.1×', value: 1.1 },
  { label: '1.2×', value: 1.2 },
  { label: '1.3×', value: 1.3 },
  { label: '1.4×', value: 1.4 },
  { label: '1.5×', value: 1.5 },
];

const DEFAULT_INVOICE_LINE = (text = ''): InvoiceHeaderLine => ({
  text,
  fontSizePx: 14,
  bold: true,
  italic: false,
  underline: false,
  align: 'left',
  color: '#0f172a',
});

function parseSignatoriesState(settings: LabSettings): PageSetupSignatory[] {
  try {
    const raw = settings.signatoriesJson ? JSON.parse(settings.signatoriesJson) : [];
    if (Array.isArray(raw) && raw.length > 0) {
      return raw.slice(0, 3).map((s) => ({
        signatureImageDataUrl: String(s?.signatureImageDataUrl ?? ''),
        title: String(s?.title ?? ''),
        subTitle: String(s?.subTitle ?? ''),
      }));
    }
  } catch {
    // ignore malformed json
  }
  const initial: PageSetupSignatory[] = [
    {
      signatureImageDataUrl: settings.signatureDataUrl || '',
      title: settings.doctorName || 'Dr. Pathologist, MD',
      subTitle: settings.doctorQualification || 'Consultant Pathologist',
    },
  ];
  if (settings.dualSignatureEnabled) {
    initial.push({
      signatureImageDataUrl: settings.techSignatureDataUrl || '',
      title: settings.techName || 'Lab Technician',
      subTitle: settings.techQualification || 'DMLT',
    });
  }
  return initial;
}

function parseInvoiceState(settings: LabSettings): InvoiceHeaderConfig {
  try {
    const raw = settings.invoiceHeaderJson ? JSON.parse(settings.invoiceHeaderJson) : null;
    if (
      raw &&
      typeof raw === 'object' &&
      (raw.logoImageDataUrl || raw.logoDataUrl || Array.isArray(raw.headerTexts))
    ) {
      const rawHeight = raw.headerHeightCm ?? (Number.isFinite(Number(raw.headerHeightPx)) ? Number(raw.headerHeightPx) / 37.8 : 2.6);
      const rawPad = raw.headerPaddingMm ?? (Number.isFinite(Number(raw.innerMarginPx)) ? Number(raw.innerMarginPx) / 3.78 : 4);
      return {
        logoImageDataUrl: String(raw.logoImageDataUrl ?? raw.logoDataUrl ?? ''),
        logoSide: raw.logoSide === 'right' ? 'right' : 'left',
        headerHeightCm: Math.min(8, Math.max(1, Number(rawHeight) || 2.6)),
        headerPaddingMm: Math.min(25, Math.max(0, Number(rawPad) || 4)),
        headerTexts: Array.isArray(raw.headerTexts)
          ? raw.headerTexts.map((l: Record<string, unknown>) => ({
              text: String(l?.text ?? ''),
              fontSizePx: Math.min(28, Math.max(9, Number(l?.fontSizePx) || 14)),
              bold: Boolean(l?.bold),
              italic: Boolean(l?.italic),
              underline: Boolean(l?.underline),
              align: (l?.align === 'center' || l?.align === 'right' ? l.align : 'left') as 'left' | 'center' | 'right',
              color: String(l?.color ?? '#0f172a'),
            }))
          : [],
      };
    }
  } catch {
    // ignore malformed json
  }
  return {
    logoImageDataUrl: settings.logoDataUrl || '',
    logoSide: 'left',
    headerHeightCm: 2.6,
    headerPaddingMm: 4,
    headerTexts: [
      { ...DEFAULT_INVOICE_LINE(settings.labName || 'Diagnostic Laboratory'), fontSizePx: 18, bold: true },
      { ...DEFAULT_INVOICE_LINE(settings.address || ''), fontSizePx: 11, bold: false, color: '#475569' },
      { ...DEFAULT_INVOICE_LINE(settings.phones ? `Ph: ${settings.phones}` : ''), fontSizePx: 11, bold: false, color: '#475569' },
    ].filter((l) => l.text.trim().length > 0),
  };
}

export default function PageSetupPage({ embedded = false, initialSettings, onSaved }: PageSetupPageProps) {
  const [savedBaseline, setSavedBaseline] = useState<LabSettings | null>(initialSettings ?? null);
  const [draft, setDraft] = useState<LabSettings | null>(initialSettings ?? null);
  const [activeTab, setActiveTab] = useState<SetupTab>('print');
  const [previewMode, setPreviewMode] = useState<'box' | 'sheet'>('box');
  const [previewPaper, setPreviewPaper] = useState<'letterhead' | 'plain'>('letterhead');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSettings) {
      setSavedBaseline(initialSettings);
      setDraft(initialSettings);
      setPreviewPaper(initialSettings.letterheadDefault ? 'letterhead' : 'plain');
      return;
    }
    labApi
      .getSettings()
      .then((s) => {
        setSavedBaseline(s);
        setDraft(s);
        setPreviewPaper(s.letterheadDefault ? 'letterhead' : 'plain');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load settings'));
  }, [initialSettings]);

  const updateField = <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const signatories = useMemo(() => (draft ? parseSignatoriesState(draft) : []), [draft]);
  const invoiceCfg = useMemo(() => (draft ? parseInvoiceState(draft) : null), [draft]);

  const setSignatories = (next: PageSetupSignatory[]) => {
    const trimmed = next.slice(0, 3);
    setDraft((prev) => {
      if (!prev) return prev;
      const first = trimmed[0];
      return {
        ...prev,
        signatoriesJson: JSON.stringify(trimmed),
        doctorName: first?.title ?? prev.doctorName,
        doctorQualification: first?.subTitle ?? prev.doctorQualification,
        signatureDataUrl: first?.signatureImageDataUrl ?? prev.signatureDataUrl,
      };
    });
  };

  const setInvoiceCfg = (next: InvoiceHeaderConfig) => {
    updateField('invoiceHeaderJson', JSON.stringify(next));
  };

  const isDirty = useMemo(() => {
    if (!draft || !savedBaseline) return false;
    return JSON.stringify(draft) !== JSON.stringify(savedBaseline);
  }, [draft, savedBaseline]);

  const liveSheetHtml = useMemo(() => {
    if (!draft) return '';
    return buildReportPrintHtml(getSamplePreviewVisit(false), draft, {
      letterhead: previewPaper === 'letterhead',
      showSignature: true,
      layout: 'back_to_back',
    });
  }, [draft, previewPaper]);

  if (!draft) {
    return <div className="p-8 text-sm text-slate-500">Loading Page Setup...</div>;
  }

  const headerMm = draft.headerHeightMm ?? 10;
  const footerMm = draft.footerHeightMm ?? 10;
  const sideMm = draft.sidePaddingMm ?? 5;
  const fontPx = draft.fontSizePx ?? 10;
  const lineSpacing = draft.lineSpacing ?? 0;
  const abStyle = draft.abnormalValueStyle ?? 'bold';
  const abSymbol = draft.abnormalSymbolStyle ?? 'letters';
  const abColor = draft.abnormalColorScheme ?? 'red-blue';
  const sampleHigh = formatAbnormalDisplay('high', abStyle, abSymbol, abColor);
  const sampleLow = formatAbnormalDisplay('low', abStyle, abSymbol, abColor);

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const saved = await labApi.updateSettings(draft);
      setSavedBaseline(saved);
      setDraft(saved);
      setMessage('Page Setup saved.');
      onSaved?.(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save Page Setup');
    } finally {
      setSaving(false);
    }
  };

  const handleDiscard = () => {
    if (!savedBaseline) return;
    setDraft(savedBaseline);
    setMessage('Unsaved changes discarded.');
  };

  const handleResetDefault = () => {
    setDraft((prev) =>
      prev
        ? {
            ...prev,
            headerHeightMm: 10,
            footerHeightMm: 10,
            sidePaddingMm: 5,
            signatureOnLetterhead: true,
            doctorNameOnLetterhead: true,
            signatureOnPlain: true,
            doctorNameOnPlain: true,
            fontSizePx: 10,
            lineSpacing: 0,
            abnormalValueStyle: 'bold',
            abnormalSymbolStyle: 'letters',
            abnormalColorScheme: 'red-blue',
          }
        : prev,
    );
    setMessage('Reset Print Page Setup values to default. Click Save Page Setup to keep.');
  };

  const handleUploadLetterhead = async () => {
    try {
      const url = await labApi.pickImageDataUrl();
      if (url) {
        updateField('fullPageImageDataUrl', url);
        updateField('letterheadDefault', true);
        setPreviewPaper('letterhead');
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to pick letterhead image');
    }
  };

  const a4TotalMm = 297;
  const topPct = Math.min(40, (headerMm / a4TotalMm) * 100);
  const botPct = Math.min(35, (footerMm / a4TotalMm) * 100);
  const sidePct = Math.min(25, (sideMm / 210) * 100);

  return (
    <div className={embedded ? 'space-y-4' : 'max-w-7xl mx-auto space-y-5'}>
      {/* Header + Action bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2.5">
            <h1 className={embedded ? 'text-lg font-bold text-slate-900' : 'text-2xl font-bold text-slate-900'}>
              Page Setup
            </h1>
            {isDirty ? (
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-100 text-amber-800">
                Unsaved changes
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="w-3 h-3" /> All changes saved
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500">
            Configure A4 letterhead, margins, signatures, typography, and invoice header styling.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isDirty && (
            <button
              type="button"
              onClick={handleDiscard}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium"
            >
              <Undo2 className="w-3.5 h-3.5" /> Discard
            </button>
          )}
          {activeTab === 'print' && (
            <button
              type="button"
              onClick={handleResetDefault}
              className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset to default
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setError(null);
              labApi
                .printHtml(liveSheetHtml, { silent: false })
                .catch((e) => setError(e instanceof Error ? e.message : 'Failed to print test sheet'));
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-medium"
          >
            <Printer className="w-3.5 h-3.5" /> Print Test Sheet
          </button>
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white rounded-lg text-xs font-semibold shadow-sm"
          >
            <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Page Setup'}
          </button>
        </div>
      </div>

      {/* 3 Reportify Pro Tabs */}
      <div className="flex items-center gap-1 border-b border-slate-200">
        {(
          [
            ['print', 'Print Page Setup'],
            ['signature', 'Signature'],
            ['invoice', 'Invoice'],
          ] as Array<[SetupTab, string]>
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setActiveTab(id)}
            className={`px-4 py-2.5 text-xs font-semibold border-b-2 transition-colors ${
              activeTab === id
                ? 'border-blue-600 text-blue-600 bg-blue-50/40'
                : 'border-transparent text-slate-500 hover:text-slate-800'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}
      {message && (
        <div className="px-4 py-2.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs">
          {message}
        </div>
      )}

      {/* TAB 1: Print Page Setup */}
      {activeTab === 'print' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            {/* Letterhead image */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-bold text-slate-900">Letterhead image</h2>
                  <p className="text-[11px] text-slate-500">
                    Upload a full-page A4 letterhead image (21cm × 29.7cm). Report content is placed inside Header/Footer/Side margins over this page.
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                    draft.fullPageImageDataUrl
                      ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {draft.fullPageImageDataUrl ? 'Uploaded' : 'Not uploaded'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleUploadLetterhead}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 border border-slate-200 hover:bg-slate-50 rounded-lg text-xs font-medium text-slate-700"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-blue-600" />
                  {draft.fullPageImageDataUrl ? 'Replace A4 Letterhead Image' : 'Upload A4 Letterhead Image'}
                </button>
                {draft.fullPageImageDataUrl && (
                  <button
                    type="button"
                    onClick={() => updateField('fullPageImageDataUrl', '')}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 border border-rose-200 text-rose-600 hover:bg-rose-50 rounded-lg text-xs font-medium"
                  >
                    <Trash2 className="w-3.5 h-3.5" /> Remove
                  </button>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.letterheadDefault}
                    onChange={(e) => {
                      updateField('letterheadDefault', e.target.checked);
                      setPreviewPaper(e.target.checked ? 'letterhead' : 'plain');
                    }}
                  />
                  Default print with letterhead ON
                </label>
                <label className="flex items-center gap-2 text-xs text-slate-700">
                  <input
                    type="checkbox"
                    checked={draft.showDraftWatermark !== false}
                    onChange={(e) => updateField('showDraftWatermark', e.target.checked)}
                  />
                  Show DRAFT watermark on unapproved tests
                </label>
              </div>
            </section>

            {/* Page margins */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Page margins</h2>
                <p className="text-[11px] text-slate-500">
                  Adjust top, bottom, and side spacing (in mm). Applied immediately in both Live Preview and PDF/Print.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600">Header height (mm)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={headerMm}
                    onChange={(e) => updateField('headerHeightMm', clampMarginMm(Number(e.target.value)))}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600">Footer height (mm)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={footerMm}
                    onChange={(e) => updateField('footerHeightMm', clampMarginMm(Number(e.target.value)))}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div className="space-y-1">
                  <label className="block text-[11px] font-semibold text-slate-600">Side padding (mm)</label>
                  <input
                    type="number"
                    min={0}
                    max={120}
                    value={sideMm}
                    onChange={(e) => updateField('sidePaddingMm', clampMarginMm(Number(e.target.value)))}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>
            </section>

            {/* Signature display matrix */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Signature display</h2>
                <p className="text-[11px] text-slate-500">
                  Choose whether signature image and doctor name &amp; title print on Letterhead vs Plain paper.
                </p>
              </div>

              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 text-slate-500">
                    <th className="text-left py-1.5 font-semibold">Element</th>
                    <th className="text-center py-1.5 font-semibold">Letterhead</th>
                    <th className="text-center py-1.5 font-semibold">Plain</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="border-b border-slate-100">
                    <td className="py-2 font-medium text-slate-700">Signature image</td>
                    <td className="py-2 text-center">
                      <input
                        type="checkbox"
                        checked={draft.signatureOnLetterhead !== false}
                        onChange={(e) => updateField('signatureOnLetterhead', e.target.checked)}
                      />
                    </td>
                    <td className="py-2 text-center">
                      <input
                        type="checkbox"
                        checked={draft.signatureOnPlain !== false}
                        onChange={(e) => updateField('signatureOnPlain', e.target.checked)}
                      />
                    </td>
                  </tr>
                  <tr>
                    <td className="py-2 font-medium text-slate-700">Doctor name &amp; title</td>
                    <td className="py-2 text-center">
                      <input
                        type="checkbox"
                        checked={draft.doctorNameOnLetterhead !== false}
                        onChange={(e) => updateField('doctorNameOnLetterhead', e.target.checked)}
                      />
                    </td>
                    <td className="py-2 text-center">
                      <input
                        type="checkbox"
                        checked={draft.doctorNameOnPlain !== false}
                        onChange={(e) => updateField('doctorNameOnPlain', e.target.checked)}
                      />
                    </td>
                  </tr>
                </tbody>
              </table>
            </section>

            {/* Typography & abnormal values */}
            <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Typography &amp; abnormal values</h2>

              <div>
                <div className="text-[11px] font-semibold text-slate-600 mb-1.5">Font size</div>
                <div className="flex flex-wrap gap-1.5">
                  {FONT_SIZE_OPTIONS.map((px) => (
                    <button
                      key={px}
                      type="button"
                      onClick={() => updateField('fontSizePx', px)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium border ${
                        fontPx === px
                          ? 'bg-blue-600 border-blue-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {px} px
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Line spacing</label>
                  <select
                    value={lineSpacing}
                    onChange={(e) => updateField('lineSpacing', Number(e.target.value))}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    {LINE_SPACING_OPTIONS.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Abnormal value style</label>
                  <select
                    value={abStyle}
                    onChange={(e) => updateField('abnormalValueStyle', e.target.value as AbnormalValueStyle)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="none">None (Normal)</option>
                    <option value="bold">Bold</option>
                    <option value="underline">Underline</option>
                    <option value="bold-underline">Bold + Underline</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Abnormal symbol</label>
                  <select
                    value={abSymbol}
                    onChange={(e) => updateField('abnormalSymbolStyle', e.target.value as AbnormalSymbolStyle)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="off">Off</option>
                    <option value="arrows">Arrows (↑ / ↓)</option>
                    <option value="letters">Letters ([H] / [L])</option>
                    <option value="triangles">Triangles (▲ / ▼)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Abnormal value colour</label>
                  <select
                    value={abColor}
                    onChange={(e) => updateField('abnormalColorScheme', e.target.value as AbnormalColorScheme)}
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="red-blue">Red (High) / Blue (Low)</option>
                    <option value="red">Red only</option>
                    <option value="red-green">Red (High) / Green (Low)</option>
                    <option value="off">Black only</option>
                  </select>
                </div>
              </div>
            </section>
          </div>

          {/* Right Column: Live preview + Setup status */}
          <div className="lg:col-span-5 space-y-4 lg:sticky lg:top-4">
            <div className="bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200 bg-slate-50 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-800">Live preview</span>
                <div className="flex items-center gap-1.5">
                  <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewPaper('letterhead')}
                      className={`px-2 py-0.5 rounded font-medium ${
                        previewPaper === 'letterhead' ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      Letterhead
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewPaper('plain')}
                      className={`px-2 py-0.5 rounded font-medium ${
                        previewPaper === 'plain' ? 'bg-blue-600 text-white' : 'text-slate-600'
                      }`}
                    >
                      Plain
                    </button>
                  </div>
                  <div className="inline-flex rounded-md border border-slate-200 bg-white p-0.5 text-[11px]">
                    <button
                      type="button"
                      onClick={() => setPreviewMode('box')}
                      className={`px-2 py-0.5 rounded font-medium ${
                        previewMode === 'box' ? 'bg-slate-800 text-white' : 'text-slate-600'
                      }`}
                    >
                      Zones
                    </button>
                    <button
                      type="button"
                      onClick={() => setPreviewMode('sheet')}
                      className={`px-2 py-0.5 rounded font-medium ${
                        previewMode === 'sheet' ? 'bg-slate-800 text-white' : 'text-slate-600'
                      }`}
                    >
                      Full Sheet
                    </button>
                  </div>
                </div>
              </div>

              {previewMode === 'box' ? (
                <div className="p-4 bg-slate-100 flex justify-center">
                  <div
                    className="relative bg-white shadow border border-slate-300 w-full max-w-[330px] overflow-hidden flex flex-col justify-between"
                    style={{ aspectRatio: '210 / 297' }}
                  >
                    {previewPaper === 'letterhead' && draft.fullPageImageDataUrl && (
                      <img
                        src={draft.fullPageImageDataUrl}
                        alt="Letterhead Backdrop"
                        className="absolute inset-0 w-full h-full object-fill opacity-75 pointer-events-none"
                      />
                    )}
                    {/* Header band */}
                    <div
                      className="relative z-10 w-full bg-blue-500/15 border-b border-dashed border-blue-400 flex items-center justify-center text-[10px] font-semibold text-blue-700"
                      style={{ height: `${Math.max(4, topPct)}%` }}
                    >
                      Header ({headerMm} mm)
                    </div>

                    {/* Content Area + Side padding guides */}
                    <div
                      className="relative z-10 flex-1 flex flex-col justify-between py-2"
                      style={{
                        paddingLeft: `${Math.max(2, sidePct)}%`,
                        paddingRight: `${Math.max(2, sidePct)}%`,
                      }}
                    >
                      <div className="border border-dashed border-emerald-400 bg-white/85 rounded p-2 space-y-1.5">
                        <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700">
                          Content Area (side: {sideMm} mm)
                        </div>
                        <div
                          className="text-slate-800 border-t border-slate-200 pt-1.5 space-y-1"
                          style={{
                            fontSize: `${fontPx}px`,
                            lineHeight: lineSpacing > 0 ? lineSpacing : 1.35,
                          }}
                        >
                          <div className="flex justify-between">
                            <span>Haemoglobin</span>
                            <span
                              style={{
                                color: sampleLow.color,
                                fontWeight: sampleLow.fontWeight,
                                textDecoration: sampleLow.textDecoration,
                              }}
                            >
                              10.2 {sampleLow.symbol}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Total WBC</span>
                            <span
                              style={{
                                color: sampleHigh.color,
                                fontWeight: sampleHigh.fontWeight,
                                textDecoration: sampleHigh.textDecoration,
                              }}
                            >
                              14500 {sampleHigh.symbol}
                            </span>
                          </div>
                          <div className="flex justify-between">
                            <span>Platelet Count</span>
                            <span>2.45</span>
                          </div>
                        </div>
                      </div>

                      <div className={`flex ${signatories.length > 1 ? 'justify-between' : 'justify-end'} gap-3 pt-2`}>
                        {signatories.slice(0, 3).map((sig, idx) => {
                          const showImg =
                            previewPaper === 'letterhead'
                              ? draft.signatureOnLetterhead !== false
                              : draft.signatureOnPlain !== false;
                          const showName =
                            previewPaper === 'letterhead'
                              ? draft.doctorNameOnLetterhead !== false
                              : draft.doctorNameOnPlain !== false;
                          if (!showImg && !showName) return null;
                          if (showImg && !showName && !sig.signatureImageDataUrl) return null;
                          return (
                            <div key={idx} className="text-center text-[9px] text-slate-700">
                              {showImg && (sig.signatureImageDataUrl || showName) && (
                                <div className="h-5 flex items-center justify-center">
                                  {sig.signatureImageDataUrl ? (
                                    <img src={sig.signatureImageDataUrl} alt="" className="max-h-5 object-contain" />
                                  ) : (
                                    <span className="text-[8px] italic text-slate-400">Sign</span>
                                  )}
                                </div>
                              )}
                              {showName && (
                                <div className="border-t border-slate-400 pt-0.5 font-semibold truncate max-w-[90px]">
                                  {sig.title || 'Doctor'}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>

                    {/* Footer band */}
                    <div
                      className="relative z-10 w-full bg-amber-500/15 border-t border-dashed border-amber-400 flex items-center justify-center text-[10px] font-semibold text-amber-800"
                      style={{ height: `${Math.max(4, botPct)}%` }}
                    >
                      Footer ({footerMm} mm)
                    </div>
                  </div>
                </div>
              ) : (
                <div className="bg-slate-700 p-3 h-[560px] overflow-auto flex justify-center">
                  <div
                    className="origin-top"
                    style={{
                      width: '794px',
                      height: '1123px',
                      transform: 'scale(0.5)',
                      marginBottom: '-560px',
                    }}
                  >
                    <iframe
                      title="Page Setup Live Preview"
                      srcDoc={liveSheetHtml}
                      className="bg-white shadow rounded w-[794px] h-[1123px] border-0"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Setup status */}
            <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-2 text-xs">
              <div className="font-bold text-slate-900">Setup status</div>
              <div className="flex justify-between text-slate-600">
                <span>Letterhead image</span>
                <span className="font-semibold text-slate-900">
                  {draft.fullPageImageDataUrl ? 'Uploaded' : 'Not uploaded'}
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Page margins</span>
                <span className="font-semibold text-slate-900">
                  {headerMm}mm / {footerMm}mm / {sideMm}mm
                </span>
              </div>
              <div className="flex justify-between text-slate-600">
                <span>Signature display</span>
                <span className="font-semibold text-slate-900">
                  {signatories.length} signatory{signatories.length === 1 ? '' : 's'}
                </span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Signature */}
      {activeTab === 'signature' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900">Signatories (up to 3)</h2>
                <p className="text-[11px] text-slate-500">
                  Add pathologist, microbiologist, or technician signatures rendered left-to-right at report bottom.
                </p>
              </div>
              {signatories.length < 3 && (
                <button
                  type="button"
                  onClick={() =>
                    setSignatories([
                      ...signatories,
                      { signatureImageDataUrl: '', title: '', subTitle: '' },
                    ])
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white rounded-lg text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Signatory
                </button>
              )}
            </div>

            {signatories.map((sig, idx) => (
              <div key={idx} className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-700">Signatory #{idx + 1}</span>
                  {signatories.length > 1 && (
                    <button
                      type="button"
                      onClick={() => setSignatories(signatories.filter((_, i) => i !== idx))}
                      className="text-rose-600 hover:underline text-xs inline-flex items-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Remove
                    </button>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Doctor / Staff Title</label>
                    <input
                      value={sig.title}
                      onChange={(e) => {
                        const next = signatories.map((item, i) => (i === idx ? { ...item, title: e.target.value } : item));
                        setSignatories(next);
                      }}
                      placeholder="Dr. A. Sharma"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-600 mb-1">Qualification / Sub-title</label>
                    <input
                      value={sig.subTitle}
                      onChange={(e) => {
                        const next = signatories.map((item, i) => (i === idx ? { ...item, subTitle: e.target.value } : item));
                        setSignatories(next);
                      }}
                      placeholder="MD Pathology"
                      className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 text-xs">
                  <div className="flex items-center gap-3">
                    {sig.signatureImageDataUrl ? (
                      <img src={sig.signatureImageDataUrl} alt="Signature" className="h-9 object-contain border border-slate-100 rounded bg-slate-50 px-2" />
                    ) : (
                      <span className="text-slate-400">No signature image</span>
                    )}
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          const url = await labApi.pickImageDataUrl();
                          if (url) {
                            const next = signatories.map((item, i) =>
                              i === idx ? { ...item, signatureImageDataUrl: url } : item,
                            );
                            setSignatories(next);
                          }
                        } catch (e) {
                          setError(e instanceof Error ? e.message : 'Failed to pick signature image');
                        }
                      }}
                      className="text-blue-600 font-medium"
                    >
                      {sig.signatureImageDataUrl ? 'Change image' : 'Upload image'}
                    </button>
                    {sig.signatureImageDataUrl && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = signatories.map((item, i) =>
                            i === idx ? { ...item, signatureImageDataUrl: '' } : item,
                          );
                          setSignatories(next);
                        }}
                        className="text-rose-600"
                      >
                        Clear
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Signature preview */}
          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="text-xs font-bold text-slate-800">Signature Strip Preview</div>
            <div className="border border-slate-200 rounded-lg p-6 bg-slate-50 flex justify-between items-end gap-4">
              {signatories.map((sig, idx) => (
                <div key={idx} className="text-center flex-1">
                  <div className="h-12 flex items-end justify-center mb-1">
                    {sig.signatureImageDataUrl ? (
                      <img src={sig.signatureImageDataUrl} alt="" className="max-h-11 object-contain" />
                    ) : (
                      <span className="text-[10px] text-slate-400 italic">Signature</span>
                    )}
                  </div>
                  <div className="border-t border-slate-400 pt-1 text-xs font-bold text-slate-900">
                    {sig.title || 'Authorized Signatory'}
                  </div>
                  {sig.subTitle && <div className="text-[10px] text-slate-500">{sig.subTitle}</div>}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Invoice */}
      {activeTab === 'invoice' && invoiceCfg && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-7 space-y-4">
            <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <h2 className="text-sm font-bold text-slate-900">Invoice Header Styling</h2>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Logo Alignment</label>
                  <select
                    value={invoiceCfg.logoSide}
                    onChange={(e) =>
                      setInvoiceCfg({ ...invoiceCfg, logoSide: e.target.value === 'right' ? 'right' : 'left' })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                  >
                    <option value="left">Left</option>
                    <option value="right">Right</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Header height (cm)</label>
                  <input
                    type="number"
                    step={0.1}
                    min={1}
                    max={8}
                    value={invoiceCfg.headerHeightCm}
                    onChange={(e) =>
                      setInvoiceCfg({
                        ...invoiceCfg,
                        headerHeightCm: Math.min(8, Math.max(1, Number(e.target.value) || 2.6)),
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">Inner margin (mm)</label>
                  <input
                    type="number"
                    min={0}
                    max={25}
                    value={invoiceCfg.headerPaddingMm}
                    onChange={(e) =>
                      setInvoiceCfg({
                        ...invoiceCfg,
                        headerPaddingMm: Math.min(25, Math.max(0, Number(e.target.value) || 0)),
                      })
                    }
                    className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between border border-slate-200 rounded-lg px-3 py-2 text-xs">
                <span className="text-slate-600">
                  {invoiceCfg.logoImageDataUrl ? 'Invoice logo uploaded' : 'No invoice logo uploaded'}
                </span>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        const url = await labApi.pickImageDataUrl();
                        if (url) setInvoiceCfg({ ...invoiceCfg, logoImageDataUrl: url });
                      } catch (e) {
                        setError(e instanceof Error ? e.message : 'Failed to pick invoice logo');
                      }
                    }}
                    className="text-blue-600 font-medium"
                  >
                    Upload Logo
                  </button>
                  {invoiceCfg.logoImageDataUrl && (
                    <button
                      type="button"
                      onClick={() => setInvoiceCfg({ ...invoiceCfg, logoImageDataUrl: '' })}
                      className="text-rose-600"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            </section>

            <section className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-900">Header text lines</h2>
                <button
                  type="button"
                  onClick={() =>
                    setInvoiceCfg({
                      ...invoiceCfg,
                      headerTexts: [...invoiceCfg.headerTexts, DEFAULT_INVOICE_LINE('New Header Line')],
                    })
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 bg-slate-900 text-white rounded-lg text-xs font-medium"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Line
                </button>
              </div>

              <div className="space-y-2.5">
                {invoiceCfg.headerTexts.map((line, idx) => (
                  <div key={idx} className="border border-slate-200 rounded-lg p-2.5 space-y-2">
                    <div className="flex gap-2">
                      <input
                        value={line.text}
                        onChange={(e) => {
                          const next = invoiceCfg.headerTexts.map((l, i) =>
                            i === idx ? { ...l, text: e.target.value } : l,
                          );
                          setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                        }}
                        className="flex-1 px-2.5 py-1 border border-slate-200 rounded text-xs"
                        placeholder="Header line text"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setInvoiceCfg({
                            ...invoiceCfg,
                            headerTexts: invoiceCfg.headerTexts.filter((_, i) => i !== idx),
                          })
                        }
                        className="text-rose-600 px-2 text-xs"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <input
                        type="number"
                        min={9}
                        max={28}
                        value={line.fontSizePx}
                        onChange={(e) => {
                          const next = invoiceCfg.headerTexts.map((l, i) =>
                            i === idx ? { ...l, fontSizePx: Number(e.target.value) || 12 } : l,
                          );
                          setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                        }}
                        className="w-16 px-2 py-1 border border-slate-200 rounded text-xs"
                        title="Font size (px)"
                      />
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={line.bold}
                          onChange={(e) => {
                            const next = invoiceCfg.headerTexts.map((l, i) =>
                              i === idx ? { ...l, bold: e.target.checked } : l,
                            );
                            setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                          }}
                        />
                        B
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={line.italic}
                          onChange={(e) => {
                            const next = invoiceCfg.headerTexts.map((l, i) =>
                              i === idx ? { ...l, italic: e.target.checked } : l,
                            );
                            setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                          }}
                        />
                        I
                      </label>
                      <label className="flex items-center gap-1">
                        <input
                          type="checkbox"
                          checked={line.underline}
                          onChange={(e) => {
                            const next = invoiceCfg.headerTexts.map((l, i) =>
                              i === idx ? { ...l, underline: e.target.checked } : l,
                            );
                            setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                          }}
                        />
                        U
                      </label>
                      <select
                        value={line.align}
                        onChange={(e) => {
                          const align = (e.target.value === 'center' || e.target.value === 'right'
                            ? e.target.value
                            : 'left') as 'left' | 'center' | 'right';
                          const next = invoiceCfg.headerTexts.map((l, i) =>
                            i === idx ? { ...l, align } : l,
                          );
                          setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                        }}
                        className="px-2 py-1 border border-slate-200 rounded text-xs bg-white"
                      >
                        <option value="left">Left</option>
                        <option value="center">Center</option>
                        <option value="right">Right</option>
                      </select>
                      <input
                        type="color"
                        value={line.color}
                        onChange={(e) => {
                          const next = invoiceCfg.headerTexts.map((l, i) =>
                            i === idx ? { ...l, color: e.target.value } : l,
                          );
                          setInvoiceCfg({ ...invoiceCfg, headerTexts: next });
                        }}
                        className="w-7 h-6 border border-slate-200 rounded cursor-pointer"
                      />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          </div>

          <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
            <div className="text-xs font-bold text-slate-800">Invoice Header Preview</div>
            <div
              className="border border-slate-300 rounded bg-white flex items-center justify-between gap-3"
              style={{
                flexDirection: invoiceCfg.logoSide === 'right' ? 'row-reverse' : 'row',
                minHeight: `${invoiceCfg.headerHeightCm}cm`,
                padding: `${invoiceCfg.headerPaddingMm}mm`,
              }}
            >
              {invoiceCfg.logoImageDataUrl ? (
                <img src={invoiceCfg.logoImageDataUrl} alt="Logo" className="max-h-14 max-w-[110px] object-contain" />
              ) : (
                <div className="w-12 h-12 rounded bg-slate-100 border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400">
                  Logo
                </div>
              )}
              <div className="flex-1 space-y-0.5">
                {invoiceCfg.headerTexts.map((line, i) => (
                  <div
                    key={i}
                    style={{
                      fontSize: `${line.fontSizePx}px`,
                      fontWeight: line.bold ? 700 : 400,
                      fontStyle: line.italic ? 'italic' : 'normal',
                      textDecoration: line.underline ? 'underline' : 'none',
                      textAlign: line.align,
                      color: line.color,
                    }}
                  >
                    {line.text || ' '}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
