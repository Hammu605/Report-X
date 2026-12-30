export type Gender = 'Male' | 'Female' | 'Other';
export type RangeGender = 'Any' | 'Male' | 'Female' | 'Other';
export type AgeUnit = 'Years' | 'Months' | 'Days';
export type PaymentMode =
  | 'Cash'
  | 'UPI'
  | 'Card'
  | 'Net Banking'
  | 'Bank Transfer'
  | 'Cheque'
  | 'Other';
export type ReceiptFormat = 'a4' | 'a5' | '80mm' | '58mm';
export type PrintLayoutMode = 'separate' | 'back_to_back';
export type ResultFlag = 'normal' | 'low' | 'high';
export type ParameterInputType = 'numeric' | 'text' | 'select';

export type PaperSize = 'A4' | 'A5' | 'Letter';
export type PageOrientation = 'portrait' | 'landscape';
export type RowDensity = 'compact' | 'normal' | 'spacious';
export type HeaderStyle = 'classic_split' | 'centered' | 'minimal' | 'custom_banner';
export type WestgardStatus = 'in_control' | 'warning_2s' | 'reject_3s';
export type AbnormalValueStyle = 'none' | 'bold' | 'underline' | 'bold-underline';
export type AbnormalSymbolStyle = 'off' | 'arrows' | 'letters' | 'triangles';
export type AbnormalColorScheme = 'off' | 'red-blue' | 'red' | 'red-green';
export type WatermarkMode = 'off' | 'text' | 'image';
export type ReportType = 'PARAMETERS' | 'PLAIN_TEXT';
export type TaxMode = 'exempt' | 'exclusive' | 'inclusive';
export type RefererType =
  | 'Doctor'
  | 'Clinic'
  | 'Hospital'
  | 'Collection Center'
  | 'Diagnostic Lab'
  | 'Other'
  | (string & {});
export type ReportLetterheadMode = 'lab' | 'partner' | 'partner_blank' | 'plain' | 'designed';

export interface ShareMessageTemplates {
  whatsappReport: string;
  whatsappInvoice: string;
  emailSubject: string;
  emailBody: string;
}

export interface BarcodeSheetDefaults {
  preset: '2x5' | '3x7' | 'custom';
  rows: number;
  cols: number;
  labelWidthMm: number;
  labelHeightMm: number;
  topMarginMm: number;
  leftMarginMm: number;
  colGapMm: number;
  rowGapMm: number;
  barcodeWidthMm: number;
  barcodeHeightMm: number;
  customLabName: string;
  lastEndNumber: number;
}

export interface PageSetupSignatory {
  signatureImageDataUrl: string;
  title: string;
  subTitle: string;
  hideOnLetterhead?: boolean;
}

export interface InvoiceHeaderLine {
  text: string;
  fontSizePx: number;
  fontFamily?: string;
  bold: boolean;
  italic: boolean;
  underline: boolean;
  align: 'left' | 'center' | 'right';
  color: string;
}

export interface LabLetterheadTemplate {
  id: string;
  name: string;
  imageDataUrl: string;
  topMarginMm: number;
  bottomMarginMm: number;
  leftMarginMm: number;
  rightMarginMm: number;
}

export interface InvoiceHeaderConfig {
  logoImageDataUrl: string;
  logoSide: 'left' | 'right';
  headerHeightCm: number;
  headerPaddingMm: number;
  headerTexts: InvoiceHeaderLine[];
  footerHeightCm?: number;
  footerPaddingMm?: number;
  footerTexts?: InvoiceHeaderLine[];
  pageTopMarginMm?: number;
  pageBottomMarginMm?: number;
  pageLeftMarginMm?: number;
  pageRightMarginMm?: number;
}

export interface LabSettings {
  id: string;
  labName: string;
  tagline: string;
  address: string;
  phones: string;
  email: string;
  website: string;
  nablNumber: string;
  footerText: string;
  footerRightText?: string;
  logoDataUrl: string;
  bannerDataUrl: string;
  watermarkDataUrl: string;
  watermarkEnabled: boolean;
  watermarkOpacity: number;
  watermarkMode?: WatermarkMode;
  watermarkText?: string;
  watermarkFontFamily?: string;
  watermarkFontSizePx?: number;
  watermarkFontWeight?: 'normal' | 'bold';
  watermarkColor?: string;
  watermarkAngleDeg?: number;
  doctorName: string;
  doctorQualification: string;
  signatureDataUrl: string;
  dualSignatureEnabled: boolean;
  techName: string;
  techQualification: string;
  techSignatureDataUrl: string;
  showSignatureDefault: boolean;
  letterheadDefault: boolean;
  paperSize: PaperSize;
  orientation: PageOrientation;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  letterheadTopMarginMm: number;
  letterheadBottomMarginMm: number;
  letterheadLeftMarginMm: number;
  letterheadRightMarginMm: number;
  fontFamily: string;
  fontSizePt: number;
  rowDensity: RowDensity;
  headerStyle: HeaderStyle;
  accentColor: string;
  showQrCode: boolean;
  showBarcode: boolean;
  showTestMethod: boolean;
  showPageNumbers: boolean;
  showCollectedReportedTimes: boolean;
  showDraftWatermark: boolean;
  fullPageImageDataUrl?: string;
  letterheadTemplatesJson?: string;
  headerHeightMm?: number;
  footerHeightMm?: number;
  sidePaddingMm?: number;
  signatureOnLetterhead?: boolean;
  doctorNameOnLetterhead?: boolean;
  signatureOnPlain?: boolean;
  doctorNameOnPlain?: boolean;
  fontSizePx?: number;
  lineSpacing?: number;
  abnormalValueStyle?: AbnormalValueStyle;
  abnormalSymbolStyle?: AbnormalSymbolStyle;
  abnormalColorScheme?: AbnormalColorScheme;
  signatoriesJson?: string;
  invoiceHeaderJson?: string;
  taxEnabled?: boolean;
  taxMode?: TaxMode;
  gstPercent?: number;
  gstin?: string;
  stateName?: string;
  qrIncludeHeader?: boolean;
  qrShowSignature?: boolean;
  qrShowTechSignature?: boolean;
  qrShowWatermark?: boolean;
  qrShowBarcode?: boolean;
  qrShowPatientQr?: boolean;
  qrShowTimes?: boolean;
  qrShowTestMethod?: boolean;
  qrShowFooter?: boolean;
  paymentUpiId?: string;
  paymentUpiName?: string;
  bankName?: string;
  bankAccountHolder?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankBranch?: string;
  acceptedPaymentMethods?: string;
  receiptFormatDefault: ReceiptFormat;
  barcodeWidthMm: number;
  barcodeHeightMm: number;
  uidPrefix: string;
  nextUid: number;
  invoicePrefix: string;
  nextInvoiceNo: number;
  printLayoutDefault?: PrintLayoutMode;
  showDepartmentHeader?: boolean;
  shareTemplatesJson?: string;
  barcodeSheetJson?: string;
  updatedAt: string;
}

export interface PartnerLetterheadFile {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string;
  sizeBytes?: number;
  addedAt: string;
  topMarginMm?: number;
  bottomMarginMm?: number;
  leftMarginMm?: number;
  rightMarginMm?: number;
}

export interface PreviousParamValue {
  parameterId: string;
  parameterName: string;
  value: string;
  unit: string;
  flag: ResultFlag;
  visitId: string;
  invoiceNo: string;
  visitDate: string;
  reportedAt?: string;
}

export interface Referer {
  id: string;
  name: string;
  refererType?: RefererType;
  phone: string;
  email?: string;
  address?: string;
  clinic: string;
  commissionPercent: number;
  notes: string;
  showNameInReport?: boolean;
  partnerPriceEnabled?: boolean;
  partnerDiscountPercent?: number;
  letterheadEnabled?: boolean;
  letterheadDataUrl?: string;
  letterheadFilesJson?: string;
  letterheadHeaderCm?: number;
  letterheadFooterCm?: number;
  partnerBookingEnabled?: boolean;
  partnerLoginEnabled?: boolean;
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
  formulaDecimals?: number | null;
  isSectionLabel?: boolean;
  interpretationHtml?: string;
  method: string;
  sortOrder: number;
  ranges: ParameterReferenceRange[];
}

export interface TestGroup {
  id: string;
  code: string;
  name: string;
  nameOnReport?: string;
  reportType?: ReportType;
  defaultPlainText?: string;
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
  defaultRemarks?: string;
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
  formulaDecimals?: number | null;
  isSectionLabel?: boolean;
  interpretationHtml?: string;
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
  nameOnReport?: string;
  reportType?: ReportType;
  plainTextContent?: string;
  startOnNewPage?: boolean;
  sortOrder?: number;
  category: string;
  sampleType: string;
  defaultMethod?: string;
  mrp: number;
  status: 'pending' | 'completed';
  approved: boolean;
  approvedAt?: string | null;
  approvedBy?: string;
  sampleCollected: boolean;
  sampleCollectedAt?: string | null;
  collectedBy?: string;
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
  isHomeCollection: boolean;
  collectionSlot: string;
  collectionAddress: string;
  subtotal: number;
  discount: number;
  taxMode?: TaxMode;
  taxPercent?: number;
  taxAmount?: number;
  total: number;
  paidAmount: number;
  balance: number;
  visitDate: string;
  reportToken?: string;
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
  paidAmount: number;
  balance: number;
  status: 'pending' | 'partial' | 'completed';
  allApproved: boolean;
  isHomeCollection: boolean;
  tests: Array<{
    id: string;
    code: string;
    name: string;
    status: 'pending' | 'completed';
    approved: boolean;
    sampleCollected: boolean;
  }>;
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
  customRefererName?: string;
  doctorName?: string;
  partnerPriceApplied: boolean;
  isHomeCollection?: boolean;
  collectionSlot?: string;
  collectionAddress?: string;
  visitDate?: string;
  items: Array<{ kind: 'group' | 'package'; id: string; itemDiscount: number; unitPriceOverride?: number }>;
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
  taxAmount: number;
  total: number;
  paidAmount: number;
  balance: number;
}

export interface SignRequestRow {
  visitTestId: string;
  visitId: string;
  uid: string;
  invoiceNo: string;
  patientName: string;
  ageGender: string;
  groupCode: string;
  groupName: string;
  doctorName: string;
  completedAt: string | null;
  approved: boolean;
  approvedAt: string | null;
  approvedBy: string;
}

export interface BookingRow {
  visitId: string;
  uid: string;
  invoiceNo: string;
  patientName: string;
  ageGender: string;
  mobile: string;
  visitDate: string;
  collectionSlot: string;
  collectionAddress: string;
  testSummary: string;
  pendingSamples: number;
  totalTests: number;
  status: 'scheduled' | 'collected' | 'completed';
}

export interface ReportPrintOptions {
  letterhead: boolean;
  showSignature: boolean;
  showDoctorSignature?: boolean;
  showTechSignature?: boolean;
  allowManualPlainSignature?: boolean;
  showWatermark?: boolean;
  compactDigital?: boolean;
  hideFooter?: boolean;
  layout: PrintLayoutMode;
  includePending?: boolean;
  singleTestId?: string;
  perVisitLayout?: boolean;
  letterheadMode?: ReportLetterheadMode;
  selectedLetterheadId?: string;
  customLetterheadDataUrl?: string;
  customHeaderHeightMm?: number;
  customFooterHeightMm?: number;
  customLeftMarginMm?: number;
  customRightMarginMm?: number;
  keepLetterheadBgInPrint?: boolean;
  showDepartmentHeader?: boolean;
  hideRefererName?: boolean;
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
    signaturePending: number;
    invoicesUnpaid: number;
  };
  popularTestGroups: Array<{ code: string; name: string; count: number }>;
  referralSources: Array<{ name: string; count: number }>;
  recentActivity: Array<{ id: string; text: string; at: string; visitId: string }>;
}

export interface AuditLogEntry {
  id: string;
  entityType: string;
  entityId: string;
  action: string;
  summary: string;
  actor: string;
  createdAt: string;
}

export interface QcControl {
  id: string;
  testName: string;
  parameterName: string;
  controlLevel: string;
  lotNumber: string;
  unit: string;
  targetMean: number;
  sd: number;
  createdAt: string;
  updatedAt: string;
}

export interface QcEntry {
  id: string;
  controlId: string;
  measuredValue: number;
  zScore: number;
  status: WestgardStatus;
  runDate: string;
  note: string;
  createdAt: string;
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

export type RecentHistoryScope =
  | 'referred_by'
  | 'doctor_name'
  | 'collection_slot'
  | 'collection_address'
  | 'collected_by'
  | 'remarks';

export interface RecentHistoryItem {
  value: string;
  usedAt: string;
}

export type RecentHistoryMap = Partial<Record<RecentHistoryScope, RecentHistoryItem[]>>;

export interface SyncEntityRef {
  id: string;
  updatedAt: string;
}

export interface SyncTestGroupBundle {
  id: string;
  code: string;
  name: string;
  nameOnReport: string;
  reportType: ReportType;
  defaultPlainText: string;
  category: string;
  mrp: number;
  partnerPrice: number;
  sampleType: string;
  defaultMethod: string;
  defaultRemarks: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  parameters: Array<{
    id: string;
    code: string;
    sectionHeading: string;
    name: string;
    unit: string;
    inputType: ParameterInputType;
    options: string[];
    formula: string;
    formulaDecimals?: number | null;
    isSectionLabel?: boolean;
    interpretationHtml?: string;
    method: string;
    sortOrder: number;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    ranges: Array<{
      id: string;
      gender: 'Any' | 'Male' | 'Female' | 'Other';
      ageMinDays: number;
      ageMaxDays: number;
      low: number | null;
      high: number | null;
      displayText: string;
      createdAt: string;
      updatedAt: string;
      deletedAt: string | null;
    }>;
  }>;
}

export interface SyncPackageBundle {
  id: string;
  code: string;
  name: string;
  description: string;
  mrp: number;
  partnerPrice: number;
  active: boolean;
  groupIds: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
}

export interface SyncVisitBundle {
  id: string;
  patientId: string;
  invoiceNo: string;
  reportToken: string;
  snapUid: string;
  snapTitle: string;
  snapFullName: string;
  snapAge: number;
  snapAgeUnit: AgeUnit;
  snapGender: Gender;
  snapMobile: string;
  snapEmail: string;
  snapAddress: string;
  snapCareOf: string;
  refererId: string | null;
  refererName: string;
  doctorName: string;
  partnerPriceApplied: boolean;
  isHomeCollection: boolean;
  collectionSlot: string;
  collectionAddress: string;
  subtotal: number;
  discount: number;
  taxMode: TaxMode;
  taxPercent: number;
  taxAmount: number;
  total: number;
  paidAmount: number;
  visitDate: string;
  printMode: PrintLayoutMode;
  status: 'pending' | 'partial' | 'completed';
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  billingItems: Array<{
    id: string;
    itemType: 'group' | 'package';
    refId: string;
    code: string;
    name: string;
    unitPrice: number;
    itemDiscount: number;
    netAmount: number;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
  }>;
  visitTests: Array<{
    id: string;
    groupId: string;
    billingItemId: string;
    groupCode: string;
    groupName: string;
    nameOnReport: string;
    reportType: ReportType;
    plainTextContent: string;
    startOnNewPage: boolean;
    sortOrder?: number;
    category: string;
    sampleType: string;
    defaultMethod: string;
    mrp: number;
    status: 'pending' | 'completed';
    approved: boolean;
    approvedAt: string | null;
    approvedBy: string;
    sampleCollected: boolean;
    sampleCollectedAt: string | null;
    collectedBy: string;
    completedAt: string | null;
    remarks: string;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
    results: Array<{
      id: string;
      parameterId: string;
      parameterCode: string;
      parameterName: string;
      sectionHeading: string;
      unit: string;
      inputType: ParameterInputType;
      options: string[];
      formula: string;
      formulaDecimals?: number | null;
      isSectionLabel?: boolean;
      interpretationHtml?: string;
      value: string;
      flag: ResultFlag;
      refDisplay: string;
      refLow: number | null;
      refHigh: number | null;
      note: string;
      sortOrder: number;
      createdAt: string;
      updatedAt: string;
      deletedAt: string | null;
    }>;
  }>;
  payments: Array<{
    id: string;
    amount: number;
    mode: PaymentMode;
    isRefund: boolean;
    paidAt: string;
    note: string;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
  }>;
}

export interface SyncBundleCleanTargets {
  settingsUpdatedAt?: string | null;
  categories: SyncEntityRef[];
  referers: SyncEntityRef[];
  testGroups: SyncEntityRef[];
  testPackages: SyncEntityRef[];
  patients: SyncEntityRef[];
  visits: SyncEntityRef[];
  qcControls: SyncEntityRef[];
  qcEntries: SyncEntityRef[];
}

export interface SyncBundlePayload {
  settings: LabSettings | null;
  categories: Array<{ id: string; name: string; sortOrder: number; createdAt: string; updatedAt: string; deletedAt: string | null }>;
  referers: Array<Referer & { deletedAt: string | null }>;
  testGroups: SyncTestGroupBundle[];
  testPackages: SyncPackageBundle[];
  patients: Array<Patient & { deletedAt: string | null }>;
  visits: SyncVisitBundle[];
  qcControls: Array<QcControl & { deletedAt: string | null }>;
  qcEntries: Array<QcEntry & { updatedAt: string; deletedAt: string | null }>;
  recentHistory: RecentHistoryMap;
  cleanTargets: SyncBundleCleanTargets;
}

export interface DesignedInvoiceAssets {
  designedHeaderHtml?: string;
  designedFooterHtml?: string;
  designedSignatureHtml?: string;
  designedMargins?: { topMm: number; bottomMm: number; leftMm: number; rightMm: number };
}

export interface PublicReportPayload extends DesignedInvoiceAssets {
  ownerUid: string;
  token: string;
  uid: string;
  invoiceNo: string;
  patientName: string;
  ageGender: string;
  refererName: string;
  doctorName: string;
  labName: string;
  visitDate: string;
  status: 'pending' | 'partial' | 'completed';
  printableHtml: string;
  updatedAt: string;
}

export interface GoogleAuthBridgeResult {
  idToken: string;
  email: string;
  displayName: string;
}

export interface UpdateCheckResult {
  updateAvailable: boolean;
  currentVersion: string;
  latestVersion: string;
  releaseUrl: string;
  downloadUrl: string;
  fileName: string;
  fileSizeBytes: number;
  sha256?: string;
  releaseNotes: string;
  error?: string;
}

export interface UpdateProgressEvent {
  status: 'checking' | 'downloading' | 'installing' | 'error';
  percent: number;
  downloadedBytes: number;
  totalBytes: number;
  downloadedPath?: string;
  message: string;
}

export type TestSubmissionStatus = 'pending' | 'approved' | 'rejected';

export interface TestSubmissionRecord {
  id: string;
  code: string;
  submittedAction: 'new' | 'update';
  submittedByUid: string;
  submittedByEmail: string;
  submittedByName: string;
  changeNote: string;
  status: TestSubmissionStatus;
  reviewNote: string;
  reviewedByEmail: string;
  reviewedAtIso: string;
  createdAtIso: string;
  updatedAtIso: string;
  testGroup: SyncTestGroupBundle;
}

export interface GlobalTestCatalogueEntry {
  codeKey: string;
  code: string;
  sourceSubmissionId?: string;
  publishedByEmail: string;
  contributorEmail?: string;
  version: number;
  publishedAtIso: string;
  updatedAtIso: string;
  testGroup: SyncTestGroupBundle;
}

export interface PartnerBookingItem {
  kind: 'group' | 'package';
  id: string;
  code: string;
  name: string;
  mrp: number;
  effectivePrice: number;
  sampleType: string;
  sampleBarcode: string;
}

export interface PartnerBookingRecord {
  id: string;
  bookingCode: string;
  labUid: string;
  labName: string;
  partnerCode: string;
  refererId: string;
  partnerName: string;
  patientTitle: string;
  patientName: string;
  age: number;
  ageUnit: AgeUnit;
  gender: Gender;
  mobile: string;
  email: string;
  address: string;
  notes: string;
  partnerPriceApplied: boolean;
  items: PartnerBookingItem[];
  sampleBarcodes: string[];
  status: 'pending' | 'received' | 'confirmed' | 'completed' | 'cancelled';
  source?: 'partner_portal' | 'lab_direct';
  visitId?: string;
  invoiceNo?: string;
  uid?: string;
  reportToken?: string;
  createdAtIso: string;
  updatedAtIso: string;
}
