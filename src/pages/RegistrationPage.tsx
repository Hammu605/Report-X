import { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, Phone, Plus, Printer, Receipt, RotateCcw, Search, Trash2, User, X } from 'lucide-react';
import RecentComboboxInput from '../components/RecentComboboxInput';
import BufferedNumberInput from '../components/BufferedNumberInput';
import { EditableCombobox } from '../components/EditableCombobox';
import { labApi } from '../lib/api';
import { clampVisitDiscount } from '../lib/clinicalHelpers';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { formatCurrencyINR, toLocalDateTimeInputValue } from '../lib/format';
import { getRefererPricingConfig, resolvePartnerLinePrice } from '../shared/partnerPricing';
import { PAYMENT_MODE_OPTIONS } from '../shared/subscriptionHelpers';
import { calculateVisitTotals } from '../shared/calculations';
import type {
  AgeUnit,
  Gender,
  LabSettings,
  Patient,
  PaymentMode,
  Referer,
  TestGroup,
  TestPackage,
} from '../shared/types';

interface RegistrationPageProps {
  onBack: () => void;
  onRegistered: (visitId: string, opts?: { autoPrintReceipt?: boolean }) => void;
  initialHomeCollection?: boolean;
}

interface SelectedLine {
  key: string;
  kind: 'group' | 'package';
  id: string;
  code: string;
  name: string;
  mrp: number;
  partnerPrice: number;
  unitPriceOverride?: number;
  itemDiscount: number;
}

export default function RegistrationPage({
  onBack,
  onRegistered,
  initialHomeCollection = false,
}: RegistrationPageProps) {
  const [title, setTitle] = useState('Mr.');
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState('');
  const [ageUnit, setAgeUnit] = useState<AgeUnit>('Years');
  const [gender, setGender] = useState<Gender>('Male');
  const [existingPatientId, setExistingPatientId] = useState<string | undefined>(undefined);
  const [linkedPatientLabel, setLinkedPatientLabel] = useState<string>('');
  const [pastDateEnabled, setPastDateEnabled] = useState(false);
  const [pastDate, setPastDate] = useState(() => toLocalDateTimeInputValue());

  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [refererId, setRefererId] = useState('');
  const [refererInput, setRefererInput] = useState('SELF');
  const [doctorName, setDoctorName] = useState('');
  const [careOf, setCareOf] = useState('');
  const [address, setAddress] = useState('');
  const [partnerPrice, setPartnerPrice] = useState(false);
  const [isHomeCollection, setIsHomeCollection] = useState(initialHomeCollection);
  const [collectionSlot, setCollectionSlot] = useState('');
  const [collectionAddress, setCollectionAddress] = useState('');
  const [recentReferers, setRecentReferers] = useState<string[]>([]);
  const [recentDoctors, setRecentDoctors] = useState<string[]>([]);
  const [recentSlots, setRecentSlots] = useState<string[]>([]);
  const [recentAddresses, setRecentAddresses] = useState<string[]>([]);

  const [groups, setGroups] = useState<TestGroup[]>([]);
  const [packages, setPackages] = useState<TestPackage[]>([]);
  const [referers, setReferers] = useState<Referer[]>([]);
  const [settings, setSettings] = useState<LabSettings | null>(null);

  const [pickerTab, setPickerTab] = useState<'groups' | 'packages'>('groups');
  const [pickerSearch, setPickerSearch] = useState('');
  const [selectedLines, setSelectedLines] = useState<SelectedLine[]>([]);
  const [visitDiscount, setVisitDiscount] = useState(0);
  const [payments, setPayments] = useState<Array<{ amount: number; mode: PaymentMode }>>([
    { amount: 0, mode: 'Cash' },
  ]);

  const [returningModal, setReturningModal] = useState(false);
  const [returningQuery, setReturningQuery] = useState('');
  const [returningMatches, setReturningMatches] = useState<Patient[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialHomeCollection) {
      setIsHomeCollection(true);
    }
  }, [initialHomeCollection]);

  useEffect(() => {
    Promise.all([
      labApi.listTestGroups(),
      labApi.listPackages(),
      labApi.listReferers(),
      labApi.getSettings(),
      labApi.listRecentHistory('referred_by'),
      labApi.listRecentHistory('doctor_name'),
      labApi.listRecentHistory('collection_slot'),
      labApi.listRecentHistory('collection_address'),
    ]).then(([g, p, r, s, recRef, recDoc, recSlot, recAddr]) => {
      setGroups(g.filter((x) => x.active));
      setPackages(p.filter((x) => x.active));
      setReferers(r);
      setSettings(s);
      setRecentReferers(recRef);
      setRecentDoctors(recDoc);
      setRecentSlots(recSlot);
      setRecentAddresses(recAddr);
    });
  }, []);

  useEffect(() => {
    if (!returningModal) return;
    labApi.findReturning(returningQuery).then(setReturningMatches);
  }, [returningModal, returningQuery]);

  const applyTitleGender = (nextTitle: string) => {
    setTitle(nextTitle);
    if (nextTitle === 'Mrs.' || nextTitle === 'Ms.') setGender('Female');
    if (nextTitle === 'Mr.' || nextTitle === 'Master') setGender('Male');
  };

  const selectReturningPatient = (p: Patient) => {
    setExistingPatientId(p.id);
    setLinkedPatientLabel(`#${p.uid} ${p.fullName}`);
    setTitle(p.title ?? '');
    setFullName(p.fullName);
    setAge(String(p.age));
    setAgeUnit(p.ageUnit);
    setGender(p.gender);
    setMobile(p.mobile);
    setEmail(p.email);
    setAddress(p.address);
    setCareOf(p.careOf);
    setReturningModal(false);
  };

  const toggleLine = (kind: 'group' | 'package', item: TestGroup | TestPackage) => {
    const key = `${kind}:${item.id}`;
    setSelectedLines((prev) => {
      if (prev.some((x) => x.key === key)) {
        return prev.filter((x) => x.key !== key);
      }
      return [
        ...prev,
        {
          key,
          kind,
          id: item.id,
          code: item.code,
          name: item.name,
          mrp: item.mrp,
          partnerPrice: item.partnerPrice,
          itemDiscount: 0,
        },
      ];
    });
  };

  const activeReferer = useMemo(
    () => referers.find((r) => r.id === refererId) ?? null,
    [referers, refererId],
  );
  const refererPricing = useMemo(() => getRefererPricingConfig(activeReferer), [activeReferer]);

  const totals = useMemo(() => {
    const billingInputs = selectedLines.map((l) => {
      const resolved = resolvePartnerLinePrice(
        l.mrp,
        l.partnerPrice,
        partnerPrice,
        refererPricing.discountPercent,
      );
      return {
        unitPrice: l.unitPriceOverride !== undefined ? l.unitPriceOverride : resolved.unitPrice,
        itemDiscount: l.itemDiscount,
      };
    });
    const taxConfig = settings?.taxEnabled
      ? { taxMode: settings.taxMode, taxPercent: settings.gstPercent }
      : undefined;
    return calculateVisitTotals(billingInputs, visitDiscount, payments, taxConfig);
  }, [selectedLines, partnerPrice, refererPricing.discountPercent, visitDiscount, payments, settings]);

  useEffect(() => {
    const clamped = clampVisitDiscount(visitDiscount, totals.subtotal, totals.itemDiscounts);
    if (clamped !== visitDiscount) {
      setVisitDiscount(clamped);
    }
  }, [totals.subtotal, totals.itemDiscounts, visitDiscount]);

  const filteredGroups = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        g.code.toLowerCase().includes(q) ||
        g.category.toLowerCase().includes(q),
    );
  }, [groups, pickerSearch]);

  const filteredPackages = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    if (!q) return packages;
    return packages.filter((p) => p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q));
  }, [packages, pickerSearch]);

  const resetForm = () => {
    setExistingPatientId(undefined);
    setLinkedPatientLabel('');
    setTitle('Mr.');
    setFullName('');
    setAge('');
    setAgeUnit('Years');
    setGender('Male');
    setMobile('');
    setEmail('');
    setRefererId('');
    setRefererInput('SELF');
    setDoctorName('');
    setCareOf('');
    setAddress('');
    setPartnerPrice(false);
    setSelectedLines([]);
    setVisitDiscount(0);
    setPayments([{ amount: 0, mode: 'Cash' }]);
    setError(null);
  };

  const applyRefererSelection = (found: Referer | null, displayText: string) => {
    setRefererId(found ? found.id : '');
    setRefererInput(found ? found.name : displayText);
    if (found) {
      const cfg = getRefererPricingConfig(found);
      setPartnerPrice(cfg.autoEnablePartnerPrice);
      setSelectedLines((prev) => prev.map((x) => ({ ...x, unitPriceOverride: undefined })));
      if (!doctorName.trim() || referers.some((r) => r.name === doctorName.trim())) {
        setDoctorName(found.name);
      }
    } else if (!displayText.trim() || displayText.trim().toUpperCase() === 'SELF') {
      setPartnerPrice(false);
      setSelectedLines((prev) => prev.map((x) => ({ ...x, unitPriceOverride: undefined })));
    }
  };

  const handleSubmit = async (autoPrintReceipt = false) => {
    setError(null);
    if (!fullName.trim()) {
      setError('Patient Full Name is required.');
      return;
    }
    if (selectedLines.length === 0) {
      setError('Select at least one test group or package.');
      return;
    }
    if (pastDateEnabled) {
      if (!pastDate.trim() || Number.isNaN(new Date(pastDate).getTime())) {
        setError('Please enter a valid Registration Date & Time.');
        return;
      }
    }
    setSubmitting(true);
    try {
      const normalizedVisitDate = pastDateEnabled
        ? pastDate.length === 16
          ? `${pastDate}:00`
          : pastDate
        : undefined;
      const detail = await labApi.registerVisit({
        existingPatientId,
        patient: {
          title,
          fullName: fullName.trim(),
          age: Number(age) || 0,
          ageUnit,
          gender,
          mobile: mobile.trim(),
          email: email.trim(),
          address: address.trim(),
          careOf: careOf.trim(),
        },
        refererId: refererId || null,
        customRefererName:
          !refererId && refererInput.trim() && refererInput.trim().toUpperCase() !== 'SELF'
            ? refererInput.trim()
            : undefined,
        doctorName: doctorName.trim() || undefined,
        partnerPriceApplied: partnerPrice,
        isHomeCollection,
        collectionSlot: collectionSlot.trim(),
        collectionAddress: (collectionAddress || address).trim(),
        visitDate: normalizedVisitDate,
        items: selectedLines.map((l) => ({
          kind: l.kind,
          id: l.id,
          itemDiscount: l.itemDiscount,
          unitPriceOverride: l.unitPriceOverride,
        })),
        visitDiscount,
        payments: payments.filter((p) => p.amount > 0),
      });
      scheduleBackgroundSync();
      onRegistered(detail.id, { autoPrintReceipt });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto">
      <div className="flex items-center gap-3 mb-5">
        <button onClick={onBack} className="p-2 rounded-lg hover:bg-white border border-transparent hover:border-slate-200 text-slate-500">
          <ArrowLeft className="w-4 h-4" />
        </button>
        <div>
          <h1 className="text-2xl font-bold text-slate-900">New Registration</h1>
          <p className="text-xs text-slate-500">Register a new patient and create invoice</p>
        </div>
      </div>

      {error && (
        <div className="mb-4 px-4 py-2.5 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-sm">
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
        {/* Left Form Column */}
        <div className="lg:col-span-2 space-y-5">
          {/* Patient Information */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-blue-600" />
                <h2 className="font-semibold text-slate-900">Patient Information</h2>
                <button
                  type="button"
                  onClick={() => setReturningModal(true)}
                  className="ml-2 inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 text-xs font-medium hover:bg-blue-100"
                >
                  <Search className="w-3 h-3" />
                  Returning patient?
                </button>
                {existingPatientId && (
                  <button
                    type="button"
                    onClick={() => {
                      setExistingPatientId(undefined);
                      setLinkedPatientLabel('');
                    }}
                    className="text-xs text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full border border-amber-200"
                  >
                    Linked: {linkedPatientLabel || existingPatientId} (clear)
                  </button>
                )}
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={pastDateEnabled}
                  onChange={(e) => setPastDateEnabled(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Custom Date (Past / Future)
              </label>
            </div>

            {pastDateEnabled && (
              <div className="mb-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Registration Date & Time</label>
                <input
                  type="datetime-local"
                  value={pastDate}
                  onChange={(e) => setPastDate(e.target.value)}
                  className="px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-medium text-slate-600 mb-1">Title</label>
                <EditableCombobox
                  value={title}
                  onChange={applyTitleGender}
                  ariaLabel="Title"
                  placeholder="Title (e.g. Mr.)"
                  options={[
                    'Mr.',
                    'Mrs.',
                    'Ms.',
                    'Master',
                    'Baby',
                    'Dr.',
                    { value: '', label: 'None' },
                  ]}
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Full Name <span className="text-rose-500">*</span>
                </label>
                <input
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Enter patient name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Age</label>
                <div className="flex">
                  <div className="w-1/2">
                    <BufferedNumberInput
                      min={0}
                      required
                      value={age}
                      ariaLabel="Patient age"
                      onValueChange={(_n, raw) => setAge(raw)}
                      placeholder="Age"
                      className="w-full px-2.5 py-2 border border-slate-200 rounded-l-lg text-sm"
                      showRequiredHint={false}
                    />
                  </div>
                  <select
                    value={ageUnit}
                    onChange={(e) => setAgeUnit(e.target.value as AgeUnit)}
                    className="w-1/2 px-2 py-2 border border-l-0 border-slate-200 rounded-r-lg text-sm bg-white"
                  >
                    <option value="Years">Years</option>
                    <option value="Months">Months</option>
                    <option value="Days">Days</option>
                  </select>
                </div>
              </div>

              <div className="sm:col-span-3">
                <label className="block text-xs font-medium text-slate-600 mb-1">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value as Gender)}
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
                >
                  <option value="Male">Male</option>
                  <option value="Female">Female</option>
                  <option value="Other">Other</option>
                </select>
              </div>
            </div>
          </div>

          {/* Contact & Referral */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center gap-2 mb-4">
              <Phone className="w-4 h-4 text-blue-600" />
              <h2 className="font-semibold text-slate-900">Contact & Referral</h2>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Mobile Number</label>
                <input
                  value={mobile}
                  onChange={(e) => setMobile(e.target.value)}
                  placeholder="Enter mobile"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
                <input
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter email"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 mb-1">Referred By</label>
                <RecentComboboxInput
                  value={refererInput}
                  onChange={(txt) => {
                    const matched = referers.find((r) => r.name.toLowerCase() === txt.trim().toLowerCase()) ?? null;
                    applyRefererSelection(matched, txt);
                  }}
                  defaultOption={{ label: 'SELF', value: 'SELF' }}
                  extraOptions={referers.map((r) => ({
                    label: r.name,
                    value: r.id,
                    subLabel: [r.refererType || 'Doctor', r.clinic].filter(Boolean).join(' • '),
                  }))}
                  onSelectExtra={(id) => {
                    const found = referers.find((r) => r.id === id) ?? null;
                    applyRefererSelection(found, found?.name ?? 'SELF');
                  }}
                  recentItems={recentReferers}
                  recentHeading="Recent Referrals (Max 10)"
                  placeholder="SELF or type Doctor / Partner name..."
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 mb-3">
              <div className="sm:col-span-3 flex flex-col justify-end">
                <label className="block text-xs font-medium text-slate-600 mb-1">
                  Partner Price
                  {partnerPrice && refererPricing.discountPercent > 0 && (
                    <span className="ml-1.5 px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-700 text-[10px] font-bold">
                      {refererPricing.discountPercent}% off
                    </span>
                  )}
                </label>
                <label className="inline-flex items-center gap-2 py-2 text-sm text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={partnerPrice}
                    onChange={(e) => {
                      setPartnerPrice(e.target.checked);
                      setSelectedLines((prev) => prev.map((x) => ({ ...x, unitPriceOverride: undefined })));
                    }}
                    className="rounded border-slate-300"
                  />
                  {partnerPrice ? 'Yes' : 'No'}
                </label>
              </div>

              <div className="sm:col-span-5">
                <label className="block text-xs font-medium text-slate-600 mb-1">Doctor Name</label>
                <RecentComboboxInput
                  value={doctorName}
                  onChange={setDoctorName}
                  recentItems={recentDoctors}
                  recentHeading="Recent Doctors (Max 10)"
                  placeholder="Doctor name"
                />
              </div>

              <div className="sm:col-span-4">
                <label className="block text-xs font-medium text-slate-600 mb-1">Care Of</label>
                <input
                  value={careOf}
                  onChange={(e) => setCareOf(e.target.value)}
                  placeholder="Care taker name"
                  className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-600 mb-1">Address</label>
              <input
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Enter full address"
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>

            <div className="mt-3 pt-3 border-t border-slate-100 space-y-2">
              <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isHomeCollection}
                  onChange={(e) => setIsHomeCollection(e.target.checked)}
                />
                Home Sample Collection
              </label>
              {isHomeCollection && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <RecentComboboxInput
                    value={collectionSlot}
                    onChange={setCollectionSlot}
                    recentItems={recentSlots}
                    recentHeading="Recent Slots (Max 10)"
                    placeholder="Collection Slot (e.g. Tomorrow 07:30 AM)"
                    size="sm"
                  />
                  <RecentComboboxInput
                    value={collectionAddress}
                    onChange={setCollectionAddress}
                    recentItems={recentAddresses}
                    recentHeading="Recent Addresses (Max 10)"
                    placeholder="Collection Address (defaults to patient address)"
                    size="sm"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Billing Items */}
          <div className="bg-white border border-slate-200 rounded-xl p-5 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Receipt className="w-4 h-4 text-blue-600" />
                <h2 className="font-semibold text-slate-900">Billing Items</h2>
              </div>
              <span className="text-xs text-slate-500">{selectedLines.length} selected</span>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-slate-500 border-b border-slate-200">
                    <th className="pb-2 w-8">#</th>
                    <th className="pb-2">CODE</th>
                    <th className="pb-2">TEST / PACKAGE</th>
                    <th className="pb-2 text-right w-28">PRICE (₹)</th>
                    <th className="pb-2 text-right w-24">DISC (₹)</th>
                    <th className="pb-2 text-right">NET</th>
                    <th className="pb-2 text-right w-12">ACTION</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {selectedLines.map((line, idx) => {
                    const resolved = resolvePartnerLinePrice(
                      line.mrp,
                      line.partnerPrice,
                      partnerPrice,
                      refererPricing.discountPercent,
                    );
                    const price = line.unitPriceOverride !== undefined ? line.unitPriceOverride : resolved.unitPrice;
                    const net = Math.max(0, price - line.itemDiscount);
                    return (
                      <tr key={line.key}>
                        <td className="py-2.5 text-slate-400">{idx + 1}</td>
                        <td className="py-2.5 font-mono text-xs text-blue-700">{line.code}</td>
                        <td className="py-2.5 font-medium text-slate-800">
                          {line.name}
                          {line.kind === 'package' && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-purple-50 text-purple-700">Package</span>
                          )}
                          {resolved.discountBadgeLabel && line.unitPriceOverride === undefined && (
                            <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 font-semibold">
                              {resolved.discountBadgeLabel}
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="w-24 ml-auto">
                            <BufferedNumberInput
                              min={0}
                              value={price}
                              ariaLabel={`Price for ${line.name}`}
                              onValueChange={(n) => {
                                const nextPrice = n === null ? 0 : Math.max(0, n);
                                setSelectedLines((prev) =>
                                  prev.map((x) =>
                                    x.key === line.key
                                      ? {
                                          ...x,
                                          unitPriceOverride: nextPrice,
                                          itemDiscount: Math.min(x.itemDiscount, nextPrice),
                                        }
                                      : x,
                                  ),
                                );
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-right text-xs font-medium bg-white"
                              title="Editable unit price for this bill"
                              showRequiredHint={false}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 text-right">
                          <div className="w-20 ml-auto">
                            <BufferedNumberInput
                              min={0}
                              max={price}
                              value={line.itemDiscount}
                              ariaLabel={`Discount for ${line.name}`}
                              onValueChange={(n) => {
                                const val = n === null ? 0 : Math.max(0, n);
                                setSelectedLines((prev) =>
                                  prev.map((x) => (x.key === line.key ? { ...x, itemDiscount: val } : x)),
                                );
                              }}
                              className="w-full px-2 py-1 border border-slate-200 rounded text-right text-xs"
                              showRequiredHint={false}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 text-right font-semibold text-slate-900">{formatCurrencyINR(net)}</td>
                        <td className="py-2.5 text-right">
                          <button
                            onClick={() => setSelectedLines((prev) => prev.filter((x) => x.key !== line.key))}
                            className="p-1 text-slate-400 hover:text-rose-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {selectedLines.length === 0 && (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-sm text-slate-400">
                        Select test groups or packages from the right panel.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Discount & Payment Summary */}
            <div className="mt-4 pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-slate-600 uppercase">Payments (Split Supported)</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setPayments([{ amount: totals.total, mode: payments[0]?.mode ?? 'Cash' }])}
                      className="text-xs text-blue-600 font-medium hover:underline"
                    >
                      Pay Full ({formatCurrencyINR(totals.total)})
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayments((p) => [...p, { amount: 0, mode: 'UPI' }])}
                      className="text-xs text-slate-600 inline-flex items-center gap-0.5 hover:text-slate-900"
                    >
                      <Plus className="w-3 h-3" /> Split
                    </button>
                  </div>
                </div>
                {payments.map((pay, idx) => (
                  <div key={idx} className="flex items-center gap-2">
                    <select
                      value={pay.mode}
                      onChange={(e) =>
                        setPayments((prev) =>
                          prev.map((x, i) => (i === idx ? { ...x, mode: e.target.value as PaymentMode } : x)),
                        )
                      }
                      className="px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs bg-white"
                    >
                      {PAYMENT_MODE_OPTIONS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <div className="flex-1">
                      <BufferedNumberInput
                        min={0}
                        value={pay.amount}
                        ariaLabel="Payment amount"
                        onValueChange={(n) => {
                          const val = n === null ? 0 : Math.max(0, n);
                          setPayments((prev) => prev.map((x, i) => (i === idx ? { ...x, amount: val } : x)));
                        }}
                        className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
                        placeholder="Amount"
                        showRequiredHint={false}
                      />
                    </div>
                    {payments.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setPayments((prev) => prev.filter((_, i) => i !== idx))}
                        className="text-slate-400 hover:text-rose-600"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              <div className="bg-slate-50 rounded-xl p-3.5 space-y-2 text-sm">
                <div className="flex justify-between text-slate-600">
                  <span>Subtotal</span>
                  <span>{formatCurrencyINR(totals.subtotal)}</span>
                </div>
                <div className="flex justify-between items-center text-slate-600">
                  <span>Extra Discount</span>
                  <div className="w-24">
                    <BufferedNumberInput
                      min={0}
                      max={Math.max(0, totals.subtotal - totals.itemDiscounts)}
                      value={visitDiscount}
                      ariaLabel="Extra Discount"
                      onValueChange={(n) =>
                        setVisitDiscount(
                          clampVisitDiscount(n ?? 0, totals.subtotal, totals.itemDiscounts),
                        )
                      }
                      className="w-full px-2 py-1 border border-slate-200 rounded bg-white text-right text-xs"
                      showRequiredHint={false}
                    />
                  </div>
                </div>
                {settings?.taxEnabled && settings.taxMode && settings.taxMode !== 'exempt' && (
                  <div className="flex justify-between text-slate-600">
                    <span>
                      GST ({settings.gstPercent ?? 0}% {settings.taxMode === 'inclusive' ? 'Incl.' : 'Excl.'})
                    </span>
                    <span>{formatCurrencyINR(totals.taxAmount)}</span>
                  </div>
                )}
                <div className="flex justify-between font-bold text-slate-900 border-t border-slate-200 pt-2">
                  <span>Net Payable</span>
                  <span>{formatCurrencyINR(totals.total)}</span>
                </div>
                <div className="flex justify-between text-xs text-slate-600">
                  <span>Paid / Balance Due</span>
                  <span>
                    <strong className="text-emerald-600">{formatCurrencyINR(totals.paidAmount)}</strong> /{' '}
                    <strong className={totals.balance > 0 ? 'text-rose-600' : 'text-slate-600'}>
                      {formatCurrencyINR(totals.balance)}
                    </strong>
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-5 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs text-slate-600">
                Tests: <strong>{selectedLines.length}</strong> • Total: <strong>{formatCurrencyINR(totals.total)}</strong> •{' '}
                Balance:{' '}
                <strong className={totals.balance > 0 ? 'text-rose-600' : 'text-emerald-600'}>
                  {formatCurrencyINR(totals.balance)} ({totals.balance > 0 ? 'Unpaid' : 'Paid'})
                </strong>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-700"
                >
                  <RotateCcw className="w-3.5 h-3.5" /> Clear
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit(true)}
                  disabled={submitting}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 disabled:opacity-60 text-blue-700 font-semibold text-xs"
                >
                  <Printer className="w-3.5 h-3.5" /> Save &amp; Print
                </button>
                <button
                  type="button"
                  onClick={() => handleSubmit(false)}
                  disabled={submitting}
                  className="bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white font-semibold px-6 py-2.5 rounded-lg text-sm shadow-sm"
                >
                  {submitting ? 'Saving...' : 'Save Registration'}
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Right Picker Column */}
        <div className="bg-white border border-slate-200 rounded-xl p-4 shadow-sm sticky top-4">
          <div className="flex items-center justify-between mb-3">
            <h2 className="font-semibold text-slate-900 text-sm flex items-center gap-1.5">
              <Search className="w-4 h-4 text-blue-600" />
              Test Groups
            </h2>
            <span className="text-xs text-slate-400">{selectedLines.length} selected</span>
          </div>

          <div className="grid grid-cols-2 bg-slate-100 rounded-lg p-1 mb-3">
            <button
              onClick={() => setPickerTab('groups')}
              className={`py-1.5 rounded-md text-xs font-medium ${pickerTab === 'groups' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Test Groups
            </button>
            <button
              onClick={() => setPickerTab('packages')}
              className={`py-1.5 rounded-md text-xs font-medium ${pickerTab === 'packages' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-500'}`}
            >
              Packages
            </button>
          </div>

          <div className="relative mb-3">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
            <input
              value={pickerSearch}
              onChange={(e) => setPickerSearch(e.target.value)}
              placeholder="Test group name or code"
              className="w-full pl-9 pr-3 py-2 border border-slate-200 rounded-lg text-xs"
            />
          </div>

          <div className="max-h-[520px] overflow-y-auto divide-y divide-slate-100">
            {pickerTab === 'groups' &&
              filteredGroups.map((g) => {
                const chosen = selectedLines.some((l) => l.key === `group:${g.id}`);
                const resolved = resolvePartnerLinePrice(
                  g.mrp,
                  g.partnerPrice,
                  partnerPrice,
                  refererPricing.discountPercent,
                );
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => toggleLine('group', g)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                      chosen ? 'bg-blue-50 border border-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-blue-600">{g.code}</div>
                      <div className="text-xs font-semibold text-slate-800 truncate">{g.name}</div>
                      <div className="text-[11px] text-slate-400">{g.category}</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-slate-700">{formatCurrencyINR(resolved.unitPrice)}</div>
                      {resolved.discountBadgeLabel && (
                        <div className="text-[10px] text-emerald-600 font-semibold">{resolved.discountBadgeLabel}</div>
                      )}
                    </div>
                  </button>
                );
              })}

            {pickerTab === 'packages' &&
              filteredPackages.map((p) => {
                const chosen = selectedLines.some((l) => l.key === `package:${p.id}`);
                const resolved = resolvePartnerLinePrice(
                  p.mrp,
                  p.partnerPrice,
                  partnerPrice,
                  refererPricing.discountPercent,
                );
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => toggleLine('package', p)}
                    className={`w-full text-left py-2.5 px-2.5 rounded-lg transition-colors flex items-start justify-between gap-2 ${
                      chosen ? 'bg-blue-50 border border-blue-200' : 'hover:bg-slate-50'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-purple-600">{p.code}</div>
                      <div className="text-xs font-semibold text-slate-800 truncate">{p.name}</div>
                      <div className="text-[11px] text-slate-400">{p.groupIds.length} tests included</div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-semibold text-slate-700">{formatCurrencyINR(resolved.unitPrice)}</div>
                      {resolved.discountBadgeLabel && (
                        <div className="text-[10px] text-emerald-600 font-semibold">{resolved.discountBadgeLabel}</div>
                      )}
                    </div>
                  </button>
                );
              })}
          </div>
        </div>
      </div>

      {/* Returning Patient Lookup Modal (supports shared family mobiles) */}
      {returningModal && (
        <div className="fixed inset-0 z-50 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-lg rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between">
              <h3 className="font-semibold text-slate-900 text-sm">Select Returning Patient</h3>
              <button onClick={() => setReturningModal(false)} className="text-slate-400 hover:text-slate-600">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 border-b border-slate-100">
              <input
                autoFocus
                value={returningQuery}
                onChange={(e) => setReturningQuery(e.target.value)}
                placeholder="Search by mobile number, patient name, or UID..."
                className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
              />
            </div>
            <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
              {returningMatches.map((m) => (
                <button
                  key={m.id}
                  onClick={() => selectReturningPatient(m)}
                  className="w-full text-left px-4 py-3 hover:bg-blue-50 flex items-center justify-between"
                >
                  <div>
                    <div className="text-sm font-semibold text-slate-900">
                      {m.title} {m.fullName}
                    </div>
                    <div className="text-xs text-slate-500">
                      #{m.uid} • {m.age} {m.ageUnit} / {m.gender} • {m.mobile}
                    </div>
                  </div>
                  <span className="text-xs text-blue-600 font-medium">Select</span>
                </button>
              ))}
              {returningMatches.length === 0 && (
                <div className="p-6 text-center text-xs text-slate-400">
                  Type mobile, name, or UID to search returning patients.
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
