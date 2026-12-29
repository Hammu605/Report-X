import { useEffect, useMemo, useState } from 'react';
import { Calculator, Copy, Plus, Search, Trash2 } from 'lucide-react';
import BufferedNumberInput from '../components/BufferedNumberInput';
import { labApi } from '../lib/api';
import { formatCurrencyINR } from '../lib/format';
import { getRefererPricingConfig, resolvePartnerLinePrice } from '../shared/partnerPricing';
import type { Referer, TestGroup, TestPackage } from '../shared/types';

interface EstimateLine {
  key: string;
  kind: 'Test Group' | 'Package';
  code: string;
  name: string;
  mrp: number;
  fixedPartnerPrice: number;
}

export default function CostEstimationPage() {
  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [packages, setPackages] = useState<TestPackage[]>([]);
  const [referers, setReferers] = useState<Referer[]>([]);

  const [selectedRefererId, setSelectedRefererId] = useState<string>('CATALOGUE_PARTNER');
  const [customDiscountPct, setCustomDiscountPct] = useState<number>(0);
  const [search, setSearch] = useState('');
  const [lines, setLines] = useState<EstimateLine[]>([]);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    Promise.all([labApi.listTestGroups(), labApi.listPackages(), labApi.listReferers()]).then(
      ([g, p, r]) => {
        setGroups(g.filter((x) => x.active));
        setPackages(p.filter((x) => x.active));
        setReferers(r);
      },
    );
  }, []);

  const activeReferer = referers.find((r) => r.id === selectedRefererId) ?? null;
  const pricingRule = useMemo(() => {
    if (selectedRefererId === 'CATALOGUE_PARTNER') {
      return { partnerPriceActive: true, discountPercent: 0, label: 'Catalogue Fixed Partner Price' };
    }
    if (selectedRefererId === 'CUSTOM_PCT') {
      return {
        partnerPriceActive: true,
        discountPercent: Math.min(100, Math.max(0, customDiscountPct)),
        label: `Custom ${customDiscountPct}% off MRP`,
      };
    }
    const cfg = getRefererPricingConfig(activeReferer);
    return {
      partnerPriceActive: cfg.autoEnablePartnerPrice,
      discountPercent: cfg.discountPercent,
      label: activeReferer
        ? `${activeReferer.name} (${
            cfg.autoEnablePartnerPrice
              ? cfg.discountPercent > 0
                ? `${cfg.discountPercent}% off MRP`
                : 'Fixed Partner Rate'
              : 'Standard MRP'
          })`
        : 'Standard MRP',
    };
  }, [selectedRefererId, activeReferer, customDiscountPct]);

  const computedRows = useMemo(() => {
    return lines.map((line) => {
      const res = resolvePartnerLinePrice(
        line.mrp,
        line.fixedPartnerPrice,
        pricingRule.partnerPriceActive,
        pricingRule.discountPercent,
      );
      const marginAmt = Math.max(0, Math.round((line.mrp - res.unitPrice) * 100) / 100);
      const marginPct = line.mrp > 0 ? Math.round((marginAmt / line.mrp) * 1000) / 10 : 0;
      return {
        ...line,
        yourPrice: res.unitPrice,
        marginAmt,
        marginPct,
      };
    });
  }, [lines, pricingRule]);

  const summary = useMemo(() => {
    const totalMrp = computedRows.reduce((s, r) => s + r.mrp, 0);
    const totalYour = computedRows.reduce((s, r) => s + r.yourPrice, 0);
    const totalMargin = Math.max(0, Math.round((totalMrp - totalYour) * 100) / 100);
    const avgPct = totalMrp > 0 ? Math.round((totalMargin / totalMrp) * 1000) / 10 : 0;
    return { totalMrp, totalYour, totalMargin, avgPct };
  }, [computedRows]);

  const searchResults = useMemo(() => {
    const q = search.trim().toLowerCase();
    const gMatches = groups
      .filter((g) => !q || g.name.toLowerCase().includes(q) || g.code.toLowerCase().includes(q))
      .slice(0, 14)
      .map((g) => ({
        key: `group:${g.id}`,
        kind: 'Test Group' as const,
        code: g.code,
        name: g.name,
        mrp: g.mrp,
        fixedPartnerPrice: g.partnerPrice,
      }));
    const pMatches = packages
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q))
      .slice(0, 6)
      .map((p) => ({
        key: `pkg:${p.id}`,
        kind: 'Package' as const,
        code: p.code,
        name: p.name,
        mrp: p.mrp,
        fixedPartnerPrice: p.partnerPrice,
      }));
    return [...pMatches, ...gMatches];
  }, [groups, packages, search]);

  const addLine = (item: EstimateLine) => {
    setLines((prev) => (prev.some((x) => x.key === item.key) ? prev : [...prev, item]));
  };

  const copyEstimateSummary = () => {
    const text = [
      `Cost Estimation (${pricingRule.label})`,
      ...computedRows.map(
        (r) =>
          `• ${r.name} (${r.code}) — MRP ${formatCurrencyINR(r.mrp)} | Partner ${formatCurrencyINR(r.yourPrice)} | Save ${formatCurrencyINR(r.marginAmt)} (${r.marginPct}%)`,
      ),
      `Total MRP: ${formatCurrencyINR(summary.totalMrp)} | Your Price: ${formatCurrencyINR(summary.totalYour)} | Margin: ${formatCurrencyINR(summary.totalMargin)} (${summary.avgPct}%)`,
    ].join('\n');
    navigator.clipboard?.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  return (
    <div className="max-w-7xl mx-auto space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Cost Estimation &amp; Partner Margin</h1>
          <p className="text-xs text-slate-500">
            Compare patient MRP against Partner rates, discount percentages, and net savings across test groups &amp; packages
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={selectedRefererId}
            onChange={(e) => setSelectedRefererId(e.target.value)}
            className="px-3 py-2 border border-slate-200 rounded-lg text-xs font-semibold bg-white text-slate-700"
          >
            <option value="CATALOGUE_PARTNER">Default Fixed Partner Price</option>
            <option value="CUSTOM_PCT">Custom Discount %</option>
            {referers.map((r) => (
              <option key={r.id} value={r.id}>
                Partner: {r.name}
              </option>
            ))}
          </select>

          {selectedRefererId === 'CUSTOM_PCT' && (
            <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-lg px-2.5 py-1.5 text-xs">
              <span className="text-slate-500">Discount %:</span>
              <div className="w-16">
                <BufferedNumberInput
                  min={0}
                  max={100}
                  value={customDiscountPct}
                  ariaLabel="Custom discount percent"
                  onValueChange={(n) => setCustomDiscountPct(n ?? 0)}
                  className="w-full font-semibold text-right outline-none"
                  showRequiredHint={false}
                />
              </div>
            </div>
          )}

          {computedRows.length > 0 && (
            <button
              type="button"
              onClick={copyEstimateSummary}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold hover:bg-slate-800"
            >
              <Copy className="w-3.5 h-3.5" />
              {copied ? 'Copied Quote!' : 'Copy Estimate'}
            </button>
          )}
        </div>
      </div>

      {/* KPI Cards (Reportify Pro Video 06 Style) */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-slate-400">TOTAL MRP</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">{formatCurrencyINR(summary.totalMrp)}</div>
          <div className="text-xs text-slate-500 mt-0.5">{computedRows.length} selected item(s)</div>
        </div>
        <div className="bg-blue-50/80 border border-blue-200 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-blue-700">TOTAL PARTNER PRICE</div>
          <div className="text-2xl font-bold text-blue-900 mt-1">{formatCurrencyINR(summary.totalYour)}</div>
          <div className="text-xs text-blue-700 mt-0.5 truncate">{pricingRule.label}</div>
        </div>
        <div className="bg-emerald-50/80 border border-emerald-200 rounded-xl p-4 shadow-sm">
          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-700">TOTAL MARGIN / SAVING</div>
          <div className="text-2xl font-bold text-emerald-800 mt-1">
            {formatCurrencyINR(summary.totalMargin)}{' '}
            <span className="text-sm font-semibold">({summary.avgPct}%)</span>
          </div>
          <div className="text-xs text-emerald-700 mt-0.5">
            {summary.totalMargin > 0 ? 'B2B partner profit margin' : 'At standard MRP'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Estimation Table */}
        <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl shadow-sm overflow-hidden">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-[11px] font-semibold uppercase text-slate-400 bg-slate-50 border-b border-slate-200">
                <th className="py-3 px-4">NAME</th>
                <th className="py-3 px-3">TYPE</th>
                <th className="py-3 px-3 text-right">MRP</th>
                <th className="py-3 px-3 text-right">YOUR PRICE</th>
                <th className="py-3 px-3 text-right">MARGIN (₹ &amp; %)</th>
                <th className="py-3 px-3 text-right">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {computedRows.map((row) => (
                <tr key={row.key} className="hover:bg-slate-50">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-slate-900">{row.name}</div>
                    <div className="text-[11px] font-mono text-blue-600">{row.code}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                        row.kind === 'Package'
                          ? 'bg-purple-50 text-purple-700'
                          : 'bg-blue-50 text-blue-700'
                      }`}
                    >
                      {row.kind}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-right text-slate-600">{formatCurrencyINR(row.mrp)}</td>
                  <td className="py-3 px-3 text-right font-bold text-blue-700">
                    {formatCurrencyINR(row.yourPrice)}
                  </td>
                  <td className="py-3 px-3 text-right font-semibold text-emerald-700">
                    {formatCurrencyINR(row.marginAmt)}{' '}
                    <span className="text-[11px] text-emerald-600">({row.marginPct}%)</span>
                  </td>
                  <td className="py-3 px-3 text-right">
                    <button
                      type="button"
                      onClick={() => setLines((prev) => prev.filter((x) => x.key !== row.key))}
                      className="p-1 text-slate-400 hover:text-rose-600"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {computedRows.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-sm text-slate-400">
                    <Calculator className="w-7 h-7 mx-auto mb-2 text-slate-300" />
                    Select test groups or packages from the right panel to estimate partner margins.
                  </td>
                </tr>
              )}
            </tbody>
          </table>

          {computedRows.length > 0 && (
            <div className="px-4 py-3 bg-emerald-50 border-t border-emerald-200 text-xs font-semibold text-emerald-800 flex items-center justify-between">
              <span>
                Partner saves {formatCurrencyINR(summary.totalMargin)} across {computedRows.length} item(s) (
                {summary.avgPct}% discount)
              </span>
              <button
                type="button"
                onClick={() => setLines([])}
                className="text-rose-600 hover:underline font-medium"
              >
                Clear All
              </button>
            </div>
          )}
        </div>

        {/* Right Picker */}
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-4 shadow-sm space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search test code, name, or package..."
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>
          <div className="max-h-[460px] overflow-y-auto divide-y divide-slate-100">
            {searchResults.map((item) => {
              const added = lines.some((l) => l.key === item.key);
              const resolved = resolvePartnerLinePrice(
                item.mrp,
                item.fixedPartnerPrice,
                pricingRule.partnerPriceActive,
                pricingRule.discountPercent,
              );
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => addLine(item)}
                  disabled={added}
                  className={`w-full text-left py-2.5 px-2 rounded-lg flex items-center justify-between gap-2 ${
                    added ? 'bg-blue-50/70 opacity-60 cursor-default' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-[10px] font-bold text-blue-600">
                      {item.code} • {item.kind}
                    </div>
                    <div className="text-xs font-semibold text-slate-800 truncate">{item.name}</div>
                  </div>
                  <div className="text-right shrink-0 flex items-center gap-2">
                    <div>
                      <div className="text-xs font-bold text-slate-800">
                        {formatCurrencyINR(resolved.unitPrice)}
                      </div>
                      {resolved.unitPrice < item.mrp && (
                        <div className="text-[10px] text-slate-400 line-through">
                          {formatCurrencyINR(item.mrp)}
                        </div>
                      )}
                    </div>
                    {!added && <Plus className="w-4 h-4 text-blue-600" />}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
