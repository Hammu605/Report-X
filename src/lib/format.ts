export type AppRoute =
  | 'dashboard'
  | 'registration'
  | 'reports'
  | 'sign-requests'
  | 'patients'
  | 'bookings'
  | 'patient-detail'
  | 'fill-report'
  | 'sample-collection'
  | 'test-groups'
  | 'test-packages'
  | 'analytics'
  | 'referers'
  | 'cost-estimation'
  | 'page-setup'
  | 'qc-logs'
  | 'settings'
  | 'admin-billing';

export function formatCurrencyINR(amount: number): string {
  const num = Number.isFinite(amount) ? amount : 0;
  return `₹${num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getGreetingForHour(hour: number): string {
  if (hour < 12) return 'Good morning, Admin';
  if (hour < 17) return 'Good afternoon, Admin';
  return 'Good evening, Admin';
}

export function toLocalDateTimeInputValue(d: Date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function isoToLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '' : toLocalDateTimeInputValue(d);
}

export function localInputToIsoString(val: string): string {
  const clean = val.trim();
  if (!clean) return '';
  return clean.length === 16 ? `${clean}:00` : clean;
}

export function formatDateShort(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function formatDateTimeShort(iso?: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hour12: true,
  });
}

const ROUTE_TITLES: Record<AppRoute, string> = {
  dashboard: 'Dashboard',
  registration: 'New Registration',
  reports: 'Reports',
  'sign-requests': 'Sign Requests',
  patients: 'Patients',
  bookings: 'Bookings',
  'patient-detail': 'Patient Detail',
  'fill-report': 'Fill Report',
  'sample-collection': 'Sample Collection',
  'test-groups': 'Test Groups',
  'test-packages': 'Test Packages',
  analytics: 'Analytics',
  referers: 'Referers',
  'cost-estimation': 'Cost Estimation',
  'page-setup': 'Page Setup Studio',
  'qc-logs': 'Internal QC Log',
  settings: 'Settings',
  'admin-billing': 'Admin Billing & Subscriptions',
};

export function getRouteTitle(route: AppRoute): string {
  return ROUTE_TITLES[route] ?? 'Report-X';
}
