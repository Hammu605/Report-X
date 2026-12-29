import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import RecentComboboxInput from './RecentComboboxInput';
import BufferedNumberInput from './BufferedNumberInput';
import { EditableCombobox } from './EditableCombobox';
import { labApi } from '../lib/api';
import { scheduleBackgroundSync } from '../lib/firebaseSync';
import { isoToLocalDateTimeInput, localInputToIsoString } from '../lib/format';
import type { AgeUnit, Gender, Referer, VisitDetail } from '../shared/types';

interface EditPatientModalProps {
  open: boolean;
  onClose: () => void;
  detail: VisitDetail;
  onSaved: (updated: VisitDetail) => void;
}

export default function EditPatientModal({ open, onClose, detail, onSaved }: EditPatientModalProps) {
  const [referers, setReferers] = useState<Referer[]>([]);
  const [title, setTitle] = useState(detail.patientSnapshot.title ?? '');
  const [fullName, setFullName] = useState(detail.patientSnapshot.fullName);
  const [age, setAge] = useState(String(detail.patientSnapshot.age));
  const [ageUnit, setAgeUnit] = useState<AgeUnit>(detail.patientSnapshot.ageUnit);
  const [gender, setGender] = useState<Gender>(detail.patientSnapshot.gender);
  const [mobile, setMobile] = useState(detail.patientSnapshot.mobile ?? '');
  const [email, setEmail] = useState(detail.patientSnapshot.email ?? '');
  const [address, setAddress] = useState(detail.patientSnapshot.address ?? '');
  const [careOf, setCareOf] = useState(detail.patientSnapshot.careOf ?? '');
  const [refererId, setRefererId] = useState(detail.refererId ?? '');
  const [refererInput, setRefererInput] = useState(detail.refererName || 'SELF');
  const [doctorName, setDoctorName] = useState(detail.doctorName ?? '');
  const [recentReferers, setRecentReferers] = useState<string[]>([]);
  const [recentDoctors, setRecentDoctors] = useState<string[]>([]);
  const [recentSlots, setRecentSlots] = useState<string[]>([]);
  const [recentAddresses, setRecentAddresses] = useState<string[]>([]);
  const [isHomeCollection, setIsHomeCollection] = useState(Boolean(detail.isHomeCollection));
  const [collectionSlot, setCollectionSlot] = useState(detail.collectionSlot ?? '');
  const [collectionAddress, setCollectionAddress] = useState(detail.collectionAddress ?? '');
  const [visitDateInput, setVisitDateInput] = useState(isoToLocalDateTimeInput(detail.visitDate));
  const [collectedAtInput, setCollectedAtInput] = useState('');
  const [reportedAtInput, setReportedAtInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setTitle(detail.patientSnapshot.title ?? '');
    setFullName(detail.patientSnapshot.fullName);
    setAge(String(detail.patientSnapshot.age));
    setAgeUnit(detail.patientSnapshot.ageUnit);
    setGender(detail.patientSnapshot.gender);
    setMobile(detail.patientSnapshot.mobile ?? '');
    setEmail(detail.patientSnapshot.email ?? '');
    setAddress(detail.patientSnapshot.address ?? '');
    setCareOf(detail.patientSnapshot.careOf ?? '');
    setRefererId(detail.refererId ?? '');
    setRefererInput(detail.refererName || 'SELF');
    setDoctorName(detail.doctorName ?? '');
    setIsHomeCollection(Boolean(detail.isHomeCollection));
    setCollectionSlot(detail.collectionSlot ?? '');
    setCollectionAddress(detail.collectionAddress ?? '');
    const firstCollected = detail.visitTests.find((t) => t.sampleCollectedAt)?.sampleCollectedAt ?? '';
    const firstReported = detail.visitTests.find((t) => t.completedAt)?.completedAt ?? '';
    setVisitDateInput(isoToLocalDateTimeInput(detail.visitDate));
    setCollectedAtInput(isoToLocalDateTimeInput(firstCollected));
    setReportedAtInput(isoToLocalDateTimeInput(firstReported));
    setError(null);

    Promise.all([
      labApi.listReferers(),
      labApi.listRecentHistory('referred_by'),
      labApi.listRecentHistory('doctor_name'),
      labApi.listRecentHistory('collection_slot'),
      labApi.listRecentHistory('collection_address'),
    ])
      .then(([refs, recRef, recDoc, recSlot, recAddr]) => {
        setReferers(refs);
        setRecentReferers(recRef);
        setRecentDoctors(recDoc);
        setRecentSlots(recSlot);
        setRecentAddresses(recAddr);
      })
      .catch(() => {});
  }, [open, detail]);

  if (!open) return null;

  const handleSave = async () => {
    if (!fullName.trim()) {
      setError('Patient full name is required.');
      return;
    }
    if (visitDateInput.trim() && Number.isNaN(new Date(visitDateInput).getTime())) {
      setError('Please enter a valid Booked on date & time.');
      return;
    }
    if (collectedAtInput.trim() && Number.isNaN(new Date(collectedAtInput).getTime())) {
      setError('Please enter a valid Collected on date & time.');
      return;
    }
    if (reportedAtInput.trim() && Number.isNaN(new Date(reportedAtInput).getTime())) {
      setError('Please enter a valid Reported on date & time.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const updated = await labApi.updateVisitDetails(detail.id, {
        title,
        fullName: fullName.trim(),
        age: Number(age) || 0,
        ageUnit,
        gender,
        mobile: mobile.trim(),
        email: email.trim(),
        address: address.trim(),
        careOf: careOf.trim(),
        refererId,
        customRefererName:
          !refererId && refererInput.trim() && refererInput.trim().toUpperCase() !== 'SELF'
            ? refererInput.trim()
            : undefined,
        doctorName: doctorName.trim(),
        isHomeCollection,
        collectionSlot: collectionSlot.trim(),
        collectionAddress: collectionAddress.trim(),
        visitDate: visitDateInput.trim() ? localInputToIsoString(visitDateInput) : undefined,
        sampleCollectedAt: collectedAtInput.trim() ? localInputToIsoString(collectedAtInput) : undefined,
        completedAt: reportedAtInput.trim() ? localInputToIsoString(reportedAtInput) : undefined,
      });
      scheduleBackgroundSync();
      onSaved(updated);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to update patient details');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-center justify-center p-4">
      <div className="bg-white w-full max-w-xl rounded-2xl border border-slate-200 shadow-xl flex flex-col max-h-[90vh] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex items-center justify-between shrink-0 bg-white">
          <div>
            <h3 className="font-bold text-slate-900">Edit Patient & Visit Details</h3>
            <p className="text-xs text-slate-500">UID #{detail.patientSnapshot.uid} • Changing Age/Gender updates ranges on unapproved tests</p>
          </div>
          <button onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg text-slate-600 hover:text-slate-900 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-5 space-y-4 overflow-y-auto flex-1">

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
        )}

        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Title</label>
            <EditableCombobox
              value={title}
              onChange={setTitle}
              ariaLabel="Title"
              placeholder="Title..."
              inputClassName="px-2.5 py-2"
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
          <div className="col-span-9">
            <label className="block text-xs font-medium text-slate-600 mb-1">Full Name *</label>
            <input
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">Age</label>
            <BufferedNumberInput
              min={0}
              required
              value={age}
              ariaLabel="Patient age"
              onValueChange={(_n, raw) => setAge(raw)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="col-span-4">
            <label className="block text-xs font-medium text-slate-600 mb-1">Age Unit</label>
            <select
              value={ageUnit}
              onChange={(e) => setAgeUnit(e.target.value as AgeUnit)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="Years">Years</option>
              <option value="Months">Months</option>
              <option value="Days">Days</option>
            </select>
          </div>
          <div className="col-span-4">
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
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Mobile</label>
            <input
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Email</label>
            <input
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Referred By</label>
            <RecentComboboxInput
              value={refererInput}
              onChange={(txt) => {
                const matched = referers.find((r) => r.name.toLowerCase() === txt.trim().toLowerCase());
                setRefererId(matched ? matched.id : '');
                setRefererInput(txt);
                if (matched) setDoctorName(matched.name);
              }}
              defaultOption={{ label: 'SELF', value: 'SELF' }}
              extraOptions={referers.map((r) => ({ label: r.name, value: r.id, subLabel: r.clinic }))}
              onSelectExtra={(id) => {
                setRefererId(id);
                const ref = referers.find((r) => r.id === id);
                setRefererInput(ref ? ref.name : 'SELF');
              }}
              recentItems={recentReferers}
              placeholder="SELF or type Doctor / Lab..."
            />
          </div>
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Doctor Name</label>
            <RecentComboboxInput
              value={doctorName}
              onChange={setDoctorName}
              recentItems={recentDoctors}
              placeholder="Doctor name"
            />
          </div>
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Care Of</label>
            <input
              value={careOf}
              onChange={(e) => setCareOf(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Address</label>
            <input
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
            />
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 space-y-2">
          <div className="text-xs font-semibold text-slate-700">Visit & Report Dates (Past / Future supported)</div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Booked on</label>
              <input
                type="datetime-local"
                value={visitDateInput}
                onChange={(e) => setVisitDateInput(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Collected on</label>
              <input
                type="datetime-local"
                value={collectedAtInput}
                onChange={(e) => setCollectedAtInput(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-500 mb-1">Reported on</label>
              <input
                type="datetime-local"
                value={reportedAtInput}
                onChange={(e) => setReportedAtInput(e.target.value)}
                className="w-full px-2.5 py-1.5 border border-slate-200 rounded-lg text-xs"
              />
            </div>
          </div>
        </div>

        <div className="border-t border-slate-100 pt-3 space-y-2">
          <label className="flex items-center gap-2 text-xs font-semibold text-slate-700">
            <input
              type="checkbox"
              checked={isHomeCollection}
              onChange={(e) => setIsHomeCollection(e.target.checked)}
            />
            Home Sample Collection
          </label>
          {isHomeCollection && (
            <div className="grid grid-cols-2 gap-3">
              <RecentComboboxInput
                value={collectionSlot}
                onChange={setCollectionSlot}
                recentItems={recentSlots}
                recentHeading="Recent Slots (Max 10)"
                placeholder="Collection Slot (e.g. 07:30 AM)"
                size="sm"
              />
              <RecentComboboxInput
                value={collectionAddress}
                onChange={setCollectionAddress}
                recentItems={recentAddresses}
                recentHeading="Recent Addresses (Max 10)"
                placeholder="Collection Address"
                size="sm"
              />
            </div>
          )}
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <button onClick={onClose} className="px-4 py-2 text-xs border border-slate-200 rounded-lg">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-2 text-xs bg-blue-600 hover:bg-blue-700 text-white rounded-lg font-semibold"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
        </div>
      </div>
    </div>
  );
}
