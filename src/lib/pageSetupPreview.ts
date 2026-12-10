import type { VisitDetail } from '../shared/types';

export const ZOOM_LEVELS = [75, 100, 125, 150] as const;

export function clampMarginMm(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.max(0, Math.min(120, Math.round(val)));
}

export function clampFontSizePt(val: number): number {
  if (!Number.isFinite(val)) return 11;
  return Math.max(8, Math.min(14, Math.round(val)));
}

export function clampWatermarkOpacity(val: number): number {
  if (!Number.isFinite(val)) return 0.08;
  return Math.max(0.03, Math.min(0.25, Math.round(val * 100) / 100));
}

export function clampZoomPercent(val: number): number {
  if (!Number.isFinite(val)) return 100;
  return Math.max(75, Math.min(150, Math.round(val)));
}

export const SAMPLE_PREVIEW_VISIT: VisitDetail = {
  id: 'preview-visit-1',
  patientId: 'preview-patient-1',
  invoiceNo: 'INV-2048',
  patientSnapshot: {
    uid: '45092',
    title: 'Mr.',
    fullName: 'Aarav Kulkarni',
    age: 34,
    ageUnit: 'Years',
    gender: 'Male',
    mobile: '9876543210',
    email: '',
    address: 'Baner Road, Pune',
    careOf: '',
  },
  refererName: 'Dr. R. K. Sharma',
  doctorName: 'Dr. R. K. Sharma',
  partnerPriceApplied: false,
  isHomeCollection: false,
  collectionSlot: '',
  collectionAddress: '',
  subtotal: 700,
  discount: 50,
  total: 650,
  paidAmount: 650,
  balance: 0,
  visitDate: '2026-12-10T09:15:00Z',
  printMode: 'back_to_back',
  status: 'completed',
  billingItems: [
    {
      id: 'bi-1',
      visitId: 'preview-visit-1',
      itemType: 'group',
      refId: 'g-cbc',
      code: 'CBCCWE101',
      name: 'Complete Blood Count (CBC)',
      unitPrice: 350,
      itemDiscount: 0,
      netAmount: 350,
    },
    {
      id: 'bi-2',
      visitId: 'preview-visit-1',
      itemType: 'group',
      refId: 'g-lft',
      code: 'LFT101',
      name: 'Liver Function Test (LFT)',
      unitPrice: 350,
      itemDiscount: 50,
      netAmount: 300,
    },
  ],
  visitTests: [
    {
      id: 'vt-preview-1',
      visitId: 'preview-visit-1',
      groupId: 'g-cbc',
      billingItemId: 'bi-1',
      groupCode: 'CBCCWE101',
      groupName: 'Complete Blood Count (CBC)',
      category: 'Haematology',
      sampleType: 'EDTA Whole Blood',
      defaultMethod: 'Flow Cytometry & Electrical Impedance',
      mrp: 350,
      status: 'completed',
      approved: true,
      approvedAt: '2026-12-10T11:30:00Z',
      approvedBy: 'Dr. Pathologist MD',
      sampleCollected: true,
      sampleCollectedAt: '2026-12-10T09:30:00Z',
      collectedBy: 'Suresh',
      completedAt: '2026-12-10T11:20:00Z',
      remarks: 'Normocytic normochromic RBC morphology.',
      results: [
        {
          id: 'res-1',
          visitTestId: 'vt-preview-1',
          parameterId: 'p-hb',
          parameterCode: 'HB',
          parameterName: 'Haemoglobin',
          sectionHeading: 'Red Blood Cell Indices',
          unit: 'g/dL',
          inputType: 'numeric',
          options: [],
          formula: '',
          value: '14.2',
          flag: 'normal',
          refDisplay: '13.0 - 17.0',
          refLow: 13,
          refHigh: 17,
          note: '',
          sortOrder: 1,
        },
        {
          id: 'res-2',
          visitTestId: 'vt-preview-1',
          parameterId: 'p-wbc',
          parameterCode: 'WBC',
          parameterName: 'Total Leukocyte Count (WBC)',
          sectionHeading: 'White Blood Cell Indices',
          unit: '/cumm',
          inputType: 'numeric',
          options: [],
          formula: '',
          value: '12400',
          flag: 'high',
          refDisplay: '4000 - 11000',
          refLow: 4000,
          refHigh: 11000,
          note: 'Mild leukocytosis',
          sortOrder: 2,
        },
        {
          id: 'res-3',
          visitTestId: 'vt-preview-1',
          parameterId: 'p-plt',
          parameterCode: 'PLT',
          parameterName: 'Platelet Count',
          sectionHeading: 'Platelet Indices',
          unit: 'Lakh/cumm',
          inputType: 'numeric',
          options: [],
          formula: '',
          value: '2.45',
          flag: 'normal',
          refDisplay: '1.50 - 4.50',
          refLow: 1.5,
          refHigh: 4.5,
          note: '',
          sortOrder: 3,
        },
      ],
    },
    {
      id: 'vt-preview-2',
      visitId: 'preview-visit-1',
      groupId: 'g-fbs',
      billingItemId: 'bi-2',
      groupCode: 'FBS101',
      groupName: 'Fasting Blood Sugar (FBS)',
      category: 'Biochemistry',
      sampleType: 'Fluoride Plasma',
      defaultMethod: 'GOD-POD Enzymatic',
      mrp: 350,
      status: 'completed',
      approved: true,
      approvedAt: '2026-12-10T11:30:00Z',
      approvedBy: 'Dr. Pathologist MD',
      sampleCollected: true,
      sampleCollectedAt: '2026-12-10T09:30:00Z',
      collectedBy: 'Suresh',
      completedAt: '2026-12-10T11:25:00Z',
      remarks: '',
      results: [
        {
          id: 'res-4',
          visitTestId: 'vt-preview-2',
          parameterId: 'p-fbs',
          parameterCode: 'FBS',
          parameterName: 'Glucose - Fasting',
          sectionHeading: '',
          unit: 'mg/dL',
          inputType: 'numeric',
          options: [],
          formula: '',
          value: '96',
          flag: 'normal',
          refDisplay: '70 - 100',
          refLow: 70,
          refHigh: 100,
          note: '',
          sortOrder: 1,
        },
      ],
    },
  ],
  payments: [
    {
      id: 'pay-1',
      visitId: 'preview-visit-1',
      amount: 650,
      mode: 'UPI',
      isRefund: false,
      note: '',
      paidAt: '2026-12-10T09:16:00Z',
    },
  ],
  previousVisits: [],
  createdAt: '2026-12-10T09:15:00Z',
  updatedAt: '2026-12-10T11:30:00Z',
};

export function getSamplePreviewVisit(draftMode: boolean): VisitDetail {
  return {
    ...SAMPLE_PREVIEW_VISIT,
    visitTests: SAMPLE_PREVIEW_VISIT.visitTests.map((vt) => ({
      ...vt,
      approved: !draftMode,
      approvedAt: draftMode ? null : vt.approvedAt,
      approvedBy: draftMode ? '' : vt.approvedBy,
    })),
  };
}
