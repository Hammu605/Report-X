import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Printer, RotateCcw, Save, Undo2 } from 'lucide-react';
import InvoiceTab from '../components/pageSetup/InvoiceTab';
import PrintPageSetupTab, { type PreviewPaperMode } from '../components/pageSetup/PrintPageSetupTab';
import SignatureTab from '../components/pageSetup/SignatureTab';
import { parseInvoiceState, parseSignatoriesState } from '../components/pageSetup/stateHelpers';
import WatermarkTab from '../components/pageSetup/WatermarkTab';
import { labApi } from '../lib/api';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { getSamplePreviewVisit } from '../lib/pageSetupPreview';
import { parseLetterheadTemplates } from '../shared/templates/helpers';
import { buildReportPrintHtml } from '../shared/printTemplates';
import type { InvoiceHeaderConfig, LabLetterheadTemplate, LabSettings, PageSetupSignatory } from '../shared/types';

export type SetupTab = 'print' | 'signature' | 'invoice' | 'watermark';

interface PageSetupPageProps {
  embedded?: boolean;
  initialTab?: SetupTab;
  hideTabBar?: boolean;
  initialSettings?: LabSettings;
  onSaved?: (settings: LabSettings) => void;
}

export default function PageSetupPage({
  embedded = false,
  initialTab = 'print',
  hideTabBar = false,
  initialSettings,
  onSaved,
}: PageSetupPageProps) {
  const [savedBaseline, setSavedBaseline] = useState<LabSettings | null>(initialSettings ?? null);
  const [draft, setDraft] = useState<LabSettings | null>(initialSettings ?? null);
  const [activeTab, setActiveTab] = useState<SetupTab>(initialTab);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);
  const [previewMode, setPreviewMode] = useState<'box' | 'sheet'>('box');
  const [previewPaper, setPreviewPaper] = useState<PreviewPaperMode>('letterhead');
  const [selectedLetterheadId, setSelectedLetterheadId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSettings) {
      setSavedBaseline(initialSettings);
      setDraft(initialSettings);
      const tpls = parseLetterheadTemplates(initialSettings);
      setSelectedLetterheadId((prev) => prev && tpls.some((t) => t.id === prev) ? prev : tpls[0]?.id ?? null);
      setPreviewPaper(tpls.length > 0 ? 'letterhead' : 'invoice');
      return;
    }
    labApi
      .getSettings()
      .then((s) => {
        setSavedBaseline(s);
        setDraft(s);
        const tpls = parseLetterheadTemplates(s);
        setSelectedLetterheadId(tpls[0]?.id ?? null);
        setPreviewPaper(tpls.length > 0 ? 'letterhead' : 'invoice');
      })
      .catch((e) => setError(e instanceof Error ? e.message : 'Failed to load settings'));
  }, [initialSettings]);

  const updateField = <K extends keyof LabSettings>(key: K, val: LabSettings[K]) => {
    setDraft((prev) => (prev ? { ...prev, [key]: val } : prev));
  };

  const letterheads = useMemo(() => (draft ? parseLetterheadTemplates(draft) : []), [draft]);
  const selectedLetterhead = useMemo(
    () => letterheads.find((l) => l.id === selectedLetterheadId) ?? letterheads[0] ?? null,
    [letterheads, selectedLetterheadId],
  );
  const signatories = useMemo(() => (draft ? parseSignatoriesState(draft) : []), [draft]);
  const invoiceCfg = useMemo(() => (draft ? parseInvoiceState(draft) : null), [draft]);

  const handleChangeLetterheads = async (
    next: LabLetterheadTemplate[],
    persistImmediately = false,
    toastMsg = 'Letterheads saved.',
  ) => {
    const first = next[0];
    const patch: Partial<LabSettings> = {
      letterheadTemplatesJson: JSON.stringify(next),
      fullPageImageDataUrl: first?.imageDataUrl ?? '',
      headerHeightMm: first?.topMarginMm ?? draft?.headerHeightMm ?? 30,
      footerHeightMm: first?.bottomMarginMm ?? draft?.footerHeightMm ?? 20,
      sidePaddingMm: first?.leftMarginMm ?? draft?.sidePaddingMm ?? 8,
    };
    if (persistImmediately) {
      await persistPatchImmediately(patch, toastMsg);
    } else {
      setDraft((prev) => (prev ? { ...prev, ...patch } : prev));
    }
  };

  const setSignatories = (next: PageSetupSignatory[]) => {
    setDraft((prev) => {
      if (!prev) return prev;
      const first = next[0];
      const second = next[1];
      return {
        ...prev,
        signatoriesJson: JSON.stringify(next),
        doctorName: first?.title ?? prev.doctorName,
        doctorQualification: first?.subTitle ?? prev.doctorQualification,
        signatureDataUrl: first?.signatureImageDataUrl ?? prev.signatureDataUrl,
        dualSignatureEnabled: next.length > 1,
        techName: second?.title ?? '',
        techQualification: second?.subTitle ?? '',
        techSignatureDataUrl: second?.signatureImageDataUrl ?? '',
      };
    });
  };

  const persistPatchImmediately = async (patch: Partial<LabSettings>, toastLabel: string) => {
    if (!draft) return;
    setSaving(true);
    setError(null);
    try {
      const nextDraft: LabSettings = { ...draft, ...patch };
      const saved = await labApi.updateSettings(nextDraft);
      setSavedBaseline(saved);
      setDraft(saved);
      setMessage(toastLabel);
      scheduleBackgroundSync();
      onSaved?.(saved);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to save Page Setup');
    } finally {
      setSaving(false);
    }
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
    if (previewPaper === 'invoice' || !selectedLetterhead) {
      return buildReportPrintHtml(getSamplePreviewVisit(false), draft, {
        letterhead: true,
        letterheadMode: 'designed',
        showSignature: draft.showSignatureDefault,
        showWatermark: true,
        layout: 'back_to_back',
      });
    }
    return buildReportPrintHtml(getSamplePreviewVisit(false), draft, {
      letterhead: true,
      letterheadMode: 'lab',
      customLetterheadDataUrl: selectedLetterhead.imageDataUrl,
      customHeaderHeightMm: selectedLetterhead.topMarginMm,
      customFooterHeightMm: selectedLetterhead.bottomMarginMm,
      customLeftMarginMm: selectedLetterhead.leftMarginMm,
      customRightMarginMm: selectedLetterhead.rightMarginMm,
      showSignature: false,
      showWatermark: true,
      layout: 'back_to_back',
    });
  }, [draft, previewPaper, selectedLetterhead]);

  const designedReportHtml = useMemo(() => {
    if (!draft) return '';
    return buildReportPrintHtml(getSamplePreviewVisit(false), draft, {
      letterhead: true,
      letterheadMode: 'designed',
      showSignature: true,
      showWatermark: true,
      layout: 'back_to_back',
    });
  }, [draft]);

  if (!draft) {
    return <div className="p-8 text-sm text-slate-500">Loading Page Setup...</div>;
  }

  const handleSave = async () => {
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const saved = await labApi.updateSettings(draft);
      setSavedBaseline(saved);
      setDraft(saved);
      setMessage('Page Setup saved.');
      scheduleBackgroundSync();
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
            marginTopMm: 8,
            marginBottomMm: 10,
            marginLeftMm: 10,
            marginRightMm: 10,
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

  return (
    <div className={embedded ? 'space-y-4' : 'max-w-7xl mx-auto space-y-5'}>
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
            Configure A4 letterhead, margins, signatures, invoice header, and watermark styling.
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

      {/* Tabs */}
      {!hideTabBar && (
        <div className="flex items-center gap-1 border-b border-slate-200">
          {(
            [
              ['print', 'Print Page Setup'],
              ['signature', 'Signature'],
              ['invoice', 'Invoice'],
              ['watermark', 'Watermark'],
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
      )}

      {error && (
        <div className="px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
      )}
      {message && (
        <div className="fixed bottom-5 right-5 z-50 px-4 py-3 rounded-xl bg-emerald-600 text-white shadow-xl flex items-center gap-2 text-xs font-semibold animate-fade-in">
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{message}</span>
        </div>
      )}

      {activeTab === 'print' && (
        <PrintPageSetupTab
          draft={draft}
          letterheads={letterheads}
          selectedLetterheadId={selectedLetterhead?.id ?? null}
          setSelectedLetterheadId={setSelectedLetterheadId}
          onChangeLetterheads={handleChangeLetterheads}
          signatories={signatories}
          previewPaper={previewPaper}
          setPreviewPaper={setPreviewPaper}
          previewMode={previewMode}
          setPreviewMode={setPreviewMode}
          liveSheetHtml={liveSheetHtml}
          onError={setError}
          onSave={handleSave}
          saving={saving}
        />
      )}

      {activeTab === 'signature' && (
        <SignatureTab
          signatories={signatories}
          setSignatories={setSignatories}
          onError={setError}
          onSave={handleSave}
          saving={saving}
        />
      )}

      {activeTab === 'invoice' && invoiceCfg && (
        <InvoiceTab
          invoiceCfg={invoiceCfg}
          setInvoiceCfg={setInvoiceCfg}
          draft={draft}
          updateField={updateField}
          designedReportHtml={designedReportHtml}
          onSwitchToSignatureTab={() => setActiveTab('signature')}
          onError={setError}
          onSave={handleSave}
          onPersistPatch={persistPatchImmediately}
          saving={saving}
        />
      )}

      {activeTab === 'watermark' && (
        <WatermarkTab draft={draft} updateField={updateField} onError={setError} />
      )}
    </div>
  );
}
