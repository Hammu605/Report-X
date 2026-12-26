import { useState } from 'react';
import { MessageSquare, RefreshCw, RotateCcw, Save } from 'lucide-react';
import {
  DEFAULT_SHARE_MESSAGE_TEMPLATES,
  parseShareMessageTemplates,
  renderShareTemplate,
} from '../../shared/partnerPricing';
import type { ShareMessageTemplates } from '../../shared/types';

interface ShareMessagesSectionProps {
  labName: string;
  shareTemplatesJson?: string;
  onChangeJson: (nextJson: string) => void;
  saving: boolean;
  onSave: () => Promise<void>;
}

const PLACEHOLDERS = [
  '{patientName}',
  '{uid}',
  '{invoiceNo}',
  '{labName}',
  '{tests}',
  '{reportUrl}',
  '{total}',
  '{paid}',
  '{balance}',
] as const;

const SAMPLE_VARS: Record<string, string> = {
  patientName: 'Mr. Rajesh Sharma',
  uid: '45001',
  invoiceNo: 'INV-1001',
  labName: 'Krishna Computerized Laboratory',
  tests: 'CBC, Lipid Profile',
  reportUrl: 'https://report-x-77e45.web.app/?t=sampleToken123',
  total: '₹850.00',
  paid: '₹850.00',
  balance: '₹0.00',
};

export default function ShareMessagesSection({
  labName,
  shareTemplatesJson,
  onChangeJson,
  saving,
  onSave,
}: ShareMessagesSectionProps) {
  const parsed = parseShareMessageTemplates(shareTemplatesJson);
  const [activeField, setActiveField] = useState<keyof ShareMessageTemplates>('whatsappReport');

  const updateField = (key: keyof ShareMessageTemplates, val: string) => {
    const next: ShareMessageTemplates = { ...parsed, [key]: val };
    onChangeJson(JSON.stringify(next));
  };

  const insertPlaceholder = (ph: string) => {
    updateField(activeField, `${parsed[activeField]}${parsed[activeField].endsWith(' ') ? '' : ' '}${ph}`);
  };

  const handleReset = () => {
    onChangeJson(JSON.stringify(DEFAULT_SHARE_MESSAGE_TEMPLATES));
  };

  const previewText = renderShareTemplate(parsed[activeField], {
    ...SAMPLE_VARS,
    labName: labName || SAMPLE_VARS.labName,
  });

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center">
              <MessageSquare className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900">Share Messages</h2>
              <p className="text-xs text-slate-500">
                Customize WhatsApp &amp; Email templates used when sending reports and bills to patients
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleReset}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Defaults
            </button>
            <button
              type="button"
              onClick={onSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-semibold shadow-sm"
            >
              {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save Share Messages
            </button>
          </div>
        </div>

        {/* Clickable Variable Chips */}
        <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 space-y-1.5">
          <div className="text-[11px] font-semibold text-slate-600">
            Click a dynamic variable to insert into active field ({activeField}):
          </div>
          <div className="flex flex-wrap gap-1.5">
            {PLACEHOLDERS.map((ph) => (
              <button
                key={ph}
                type="button"
                onClick={() => insertPlaceholder(ph)}
                className="px-2 py-1 rounded-md bg-white border border-slate-200 hover:border-blue-300 hover:text-blue-700 text-[11px] font-mono text-slate-700"
              >
                {ph}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                WhatsApp Report Ready Message
              </label>
              <textarea
                rows={4}
                onFocus={() => setActiveField('whatsappReport')}
                value={parsed.whatsappReport}
                onChange={(e) => updateField('whatsappReport', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs leading-relaxed"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                WhatsApp Payment Receipt / Bill Message
              </label>
              <textarea
                rows={4}
                onFocus={() => setActiveField('whatsappInvoice')}
                value={parsed.whatsappInvoice}
                onChange={(e) => updateField('whatsappInvoice', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs leading-relaxed"
              />
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Subject Line</label>
              <input
                onFocus={() => setActiveField('emailSubject')}
                value={parsed.emailSubject}
                onChange={(e) => updateField('emailSubject', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">Email Body Message</label>
              <textarea
                rows={4}
                onFocus={() => setActiveField('emailBody')}
                value={parsed.emailBody}
                onChange={(e) => updateField('emailBody', e.target.value)}
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-xs leading-relaxed"
              />
            </div>
            <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200 space-y-1">
              <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800">
                Live Message Preview ({activeField})
              </div>
              <pre className="text-xs text-slate-800 whitespace-pre-wrap font-sans leading-relaxed">
                {previewText}
              </pre>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
