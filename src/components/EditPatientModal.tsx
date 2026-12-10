import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { labApi } from '../lib/api';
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
  const [doctorName, setDoctorName] = useState(detail.doctorName ?? '');
  const [isHomeCollection, setIsHomeCollection] = useState(Boolean(detail.isHomeCollection));
  const [collectionSlot, setCollectionSlot] = useState(detail.collectionSlot ?? '');
  const [collectionAddress, setCollectionAddress] = useState(detail.collectionAddress ?? '');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    labApi.listReferers().then(setReferers).catch(() => {});
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    if (!fullName.trim()) {
      setError('Patient full name is required.');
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
        doctorName: doctorName.trim(),
        isHomeCollection,
        collectionSlot: collectionSlot.trim(),
        collectionAddress: collectionAddress.trim(),
      });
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
      <div className="bg-white w-full max-w-xl rounded-2xl border border-slate-200 shadow-xl p-5 space-y-4 max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="font-bold text-slate-900">Edit Patient & Visit Details</h3>
            <p className="text-xs text-slate-500">UID #{detail.patientSnapshot.uid} • Changing Age/Gender updates ranges on unapproved tests</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700"><X className="w-5 h-5" /></button>
        </div>

        {error && (
          <div className="px-3 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs">{error}</div>
        )}

        <div className="grid grid-cols-12 gap-3">
          <div className="col-span-3">
            <label className="block text-xs font-medium text-slate-600 mb-1">Title</label>
            <select
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full px-2.5 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              {['Mr.', 'Mrs.', 'Ms.', 'Master', 'Baby', 'Dr.', ''].map((t) => (
                <option key={t || 'none'} value={t}>{t || 'None'}</option>
              ))}
            </select>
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
            <input
              type="number"
              min={0}
              value={age}
              onChange={(e) => setAge(e.target.value)}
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
            <select
              value={refererId}
              onChange={(e) => {
                const id = e.target.value;
                setRefererId(id);
                const ref = referers.find((r) => r.id === id);
                setDoctorName(ref ? ref.name : '');
              }}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm bg-white"
            >
              <option value="">SELF</option>
              {referers.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
          <div className="col-span-6">
            <label className="block text-xs font-medium text-slate-600 mb-1">Doctor Name</label>
            <input
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg text-sm"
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
              <input
                value={collectionSlot}
                onChange={(e) => setCollectionSlot(e.target.value)}
                placeholder="Collection Slot (e.g. 07:30 AM)"
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
              />
              <input
                value={collectionAddress}
                onChange={(e) => setCollectionAddress(e.target.value)}
                placeholder="Collection Address"
                className="px-3 py-2 border border-slate-200 rounded-lg text-xs"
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
  );
}
