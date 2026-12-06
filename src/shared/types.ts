export type Gender = 'Male' | 'Female' | 'Other';
export type RangeGender = 'Any' | 'Male' | 'Female' | 'Other';
export type AgeUnit = 'Years' | 'Months' | 'Days';
export type PaymentMode = 'Cash' | 'UPI' | 'Card' | 'Other';
export type ReceiptFormat = 'a4' | 'a5' | '80mm' | '58mm';
export type PrintLayoutMode = 'separate' | 'back_to_back';
export type ResultFlag = 'normal' | 'low' | 'high';
export type ParameterInputType = 'numeric' | 'text' | 'select';

export interface LabSettings {
  id: string;
  labName: string;
  tagline: string;
  address: string;
  phones: string;
  email: string;
  website: string;
  logoDataUrl: string;
  watermarkDataUrl: string;
  watermarkEnabled: boolean;
  doctorName: string;
  doctorQualification: string;
  signatureDataUrl: string;
  showSignatureDefault: boolean;
  letterheadDefault: boolean;
  letterheadTopMarginMm: number;
  letterheadBottomMarginMm: number;
  receiptFormatDefault: ReceiptFormat;
  barcodeWidthMm: number;
  barcodeHeightMm: number;
  uidPrefix: string;
  nextUid: number;
  invoicePrefix: string;
  nextInvoiceNo: number;
  updatedAt: string;
}

export interface Referer {
  id: string;
  name: string;
  phone: string;
  clinic: string;
  commissionPercent: number;
  notes: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface ParameterReferenceRange {
  id: string;
  parameterId: string;
  gender: RangeGender;
  ageMinDays: number;
  ageMaxDays: number;
  low?: number | null;
  high?: number | null;
  displayText: string;
}

export interface TestParameter {
  id: string;
  groupId: string;
  code: string;
  sectionHeading: string;
  name: string;
  unit: string;
  inputType: ParameterInputType;
  options: string[];
  formula: string;
  method: string;
  sortOrder: number;
  ranges: ParameterReferenceRange[];
}

export interface TestGroup {
  id: string;
  code: string;
  name: string;
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
  active: boolean;
  parameters: TestParameter[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface TestPackage {
  id: string;
  code: string;
  name: string;
  description: string;
  mrp: number;
  partnerPrice: number;
  groupIds: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface Patient {
  id: string;
  uid: string;
  title: string;
  fullName: string;
  age: number;
  ageUnit: AgeUnit;
  gender: Gender;
  mobile: string;
  email: string;
  address: string;
  careOf: string;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface PatientSnapshot {
  uid: string;
  title: string;
  fullName: string;
  age: number;
  ageUnit: AgeUnit;
  gender: Gender;
  mobile: string;
  email: string;
  address: string;
  careOf: string;
}

export interface VisitBillingItem {
  id: string;
  visitId: string;
  itemType: 'group' | 'package';
  refId: string;
  code: string;
  name: string;
  unitPrice: number;
  itemDiscount: number;
  netAmount: number;
}

export interface Payment {
  id: string;
  visitId: string;
  amount: number;
  mode: PaymentMode;
  isRefund: boolean;
  paidAt: string;
  note: string;
}

export interface TestResultEntry {
  id: string;
  visitTestId: string;
  parameterId: string;
  parameterCode: string;
  parameterName: string;
  sectionHeading: string;
  unit: string;
  inputType: ParameterInputType;
  options: string[];
  formula: string;
  value: string;
  flag: ResultFlag;
  refDisplay: string;
  refLow?: number | null;
  refHigh?: number | null;
  note: string;
  sortOrder: number;
}

export interface VisitTestDetail {
  id: string;
  visitId: string;
  groupId: string;
  billingItemId: string;
  groupCode: string;
  groupName: string;
  category: string;
  sampleType: string;
  mrp: number;
  status: 'pending' | 'completed';
  sampleCollected: boolean;
  sampleCollectedAt?: string | null;
  completedAt?: string | null;
  remarks: string;
  results: TestResultEntry[];
}

export interface VisitDetail {
  id: string;
  patientId: string;
  invoiceNo: string;
  patientSnapshot: PatientSnapshot;
  refererId?: string | null;
  refererName: string;
  doctorName: string;
  partnerPriceApplied: boolean;
  subtotal: number;
  discount: number;
  total: number;
  paidAmount: number;
  balance: number;
  visitDate: string;
  printMode: PrintLayoutMode;
  status: 'pending' | 'partial' | 'completed';
  billingItems: VisitBillingItem[];
  visitTests: VisitTestDetail[];
  payments: Payment[];
  previousVisits: Array<{
    id: string;
    invoiceNo: string;
    visitDate: string;
    total: number;
    testNames: string[];
    status: string;
  }>;
  createdAt: string;
  updatedAt: string;
}

export interface VisitListRow {
  visitId: string;
  patientId: string;
  uid: string;
  fullName: string;
  title: string;
  age: number;
  ageUnit: AgeUnit;
  gender: Gender;
  mobile: string;
  refererName: string;
  invoiceNo: string;
  visitDate: string;
  total: number;
  balance: number;
  status: 'pending' | 'partial' | 'completed';
  tests: Array<{ id: string; code: string; name: string; status: 'pending' | 'completed'; sampleCollected: boolean }>;
}

export interface RegisterVisitInput {
  existingPatientId?: string;
  patient: {
    title: string;
    fullName: string;
    age: number;
    ageUnit: AgeUnit;
    gender: Gender;
    mobile: string;
    email?: string;
    address?: string;
    careOf?: string;
  };
  refererId?: string | null;
  doctorName?: string;
  partnerPriceApplied: boolean;
  visitDate?: string;
  items: Array<{ kind: 'group' | 'package'; id: string; itemDiscount: number }>;
  visitDiscount: number;
  payments: Array<{ amount: number; mode: PaymentMode; note?: string }>;
}

export interface BillingLineInput {
  unitPrice: number;
  itemDiscount: number;
}

export interface PaymentInput {
  amount: number;
  mode?: PaymentMode;
  isRefund?: boolean;
  note?: string;
}

export interface VisitTotals {
  subtotal: number;
  itemDiscounts: number;
  visitDiscount: number;
  total: number;
  paidAmount: number;
  balance: number;
}

export interface ReportPrintOptions {
  letterhead: boolean;
  showSignature: boolean;
  layout: PrintLayoutMode;
  includePending?: boolean;
  singleTestId?: string;
}

export interface DashboardStats {
  range: 'today' | '7d' | '30d';
  patientsCount: number;
  patientsDelta: number;
  reportsCompleted: number;
  reportsDueToday: number;
  pendingReports: number;
  oldestPendingDate: string | null;
  revenueTotal: number;
  revenueDue: number;
  trends: Array<{ label: string; registrations: number; completed: number }>;
  workQueue: {
    pendingReports: number;
    samplesNotCollected: number;
    invoicesUnpaid: number;
  };
  popularTestGroups: Array<{ code: string; name: string; count: number }>;
  referralSources: Array<{ name: string; count: number }>;
  recentActivity: Array<{ id: string; text: string; at: string; visitId: string }>;
}

export interface AnalyticsSummary {
  range: '7d' | '30d' | 'all';
  totalRevenue: number;
  totalCollected: number;
  totalPending: number;
  totalVisits: number;
  totalTests: number;
  completedTests: number;
  paymentByMode: Array<{ mode: string; amount: number }>;
  topTests: Array<{ name: string; count: number; revenue: number }>;
  dailyRevenue: Array<{ date: string; revenue: number; visits: number }>;
}

export interface RefererCommissionRow {
  refererId: string;
  name: string;
  clinic: string;
  phone: string;
  commissionPercent: number;
  visitCount: number;
  totalBilled: number;
  commissionableAmount: number;
  commissionEarned: number;
}

export interface GlobalSearchResult {
  visitId: string;
  patientId: string;
  uid: string;
  invoiceNo: string;
  fullName: string;
  mobile: string;
  testSummary: string;
  visitDate: string;
}
