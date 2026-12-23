import React, { useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  Box,
  CalendarClock,
  ClipboardList,
  Cloud,
  CloudOff,
  FileSignature,
  FileText,
  FlaskConical,
  HelpCircle,
  Home,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  RefreshCw,
  Search,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  TestTube2,
  UserCheck,
  Users,
} from 'lucide-react';
import { getCloudSyncSnapshot, signOutCloud, subscribeCloudSync, syncNow, type CloudSyncSnapshot } from '../lib/firebaseSync';
import type { AppRoute } from '../lib/format';
import type { SubscriptionRuntimeState } from '../shared/subscriptionTypes';

interface LayoutProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenSearch: () => void;
  isPortable: boolean;
  subState: SubscriptionRuntimeState;
  onOpenUpgrade: () => void;
  topBanner?: React.ReactNode;
  children: React.ReactNode;
}

interface NavItem {
  id: AppRoute;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const MAIN_NAV: NavItem[] = [
  { id: 'dashboard', label: 'Dashboard', icon: Home },
  { id: 'registration', label: 'Registration', icon: ClipboardList },
  { id: 'reports', label: 'Reports', icon: FileText },
  { id: 'sign-requests', label: 'Sign requests', icon: FileSignature },
  { id: 'patients', label: 'Patients', icon: Users },
  { id: 'bookings', label: 'Bookings', icon: CalendarClock },
];

const CATALOGUE_NAV: NavItem[] = [
  { id: 'sample-collection', label: 'Sample collection', icon: TestTube2 },
  { id: 'test-groups', label: 'Test groups', icon: FlaskConical },
  { id: 'test-packages', label: 'Test packages', icon: Box },
];

const MANAGEMENT_NAV: NavItem[] = [
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'referers', label: 'Referers', icon: UserCheck },
  { id: 'qc-logs', label: 'Internal QC Log', icon: Activity },
  { id: 'page-setup', label: 'Page Setup', icon: Sliders },
];

export default function Layout({
  activeRoute,
  onNavigate,
  onOpenSearch,
  isPortable,
  subState,
  onOpenUpgrade,
  topBanner,
  children,
}: LayoutProps) {
  const [collapsed, setCollapsed] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth < 1220 : false,
  );
  const [showHelp, setShowHelp] = useState(false);
  const [cloud, setCloud] = useState<CloudSyncSnapshot>(() => getCloudSyncSnapshot());

  useEffect(() => subscribeCloudSync(setCloud), []);

  useEffect(() => {
    const onResize = () => {
      if (window.innerWidth < 1180) {
        setCollapsed(true);
      } else if (window.innerWidth >= 1340) {
        setCollapsed(false);
      }
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const isActive = (id: AppRoute) => {
    if (id === 'patients' && (activeRoute === 'patient-detail' || activeRoute === 'fill-report')) {
      return true;
    }
    return activeRoute === id;
  };

  const renderNavGroup = (items: NavItem[], title?: string) => (
    <div className="mb-4">
      {title && !collapsed && (
        <div className="px-3 mb-1.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
          {title}
        </div>
      )}
      <div className="space-y-0.5">
        {items.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.id);
          return (
            <button
              key={item.id}
              onClick={() => onNavigate(item.id)}
              title={collapsed ? item.label : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                active
                  ? 'bg-blue-50 text-blue-700'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-blue-600' : 'text-slate-400'}`} />
              {!collapsed && <span className="truncate">{item.label}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <div className="h-screen w-screen overflow-hidden flex bg-slate-50 text-slate-900">
      {/* Left Sidebar */}
      <aside
        className={`${
          collapsed ? 'w-[64px]' : 'w-[208px] xl:w-[228px]'
        } h-full bg-white border-r border-slate-200 flex flex-col justify-between shrink-0 transition-all duration-150 overflow-hidden`}
      >
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
          {/* Logo Header */}
          <div className="h-14 px-4 flex items-center gap-2.5 border-b border-slate-100 shrink-0">
            <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-blue-600 to-teal-600 flex items-center justify-center text-white font-extrabold text-sm shadow-sm shrink-0">
              RX
            </div>
            {!collapsed && (
              <div className="flex items-baseline gap-1">
                <span className="font-bold text-slate-900 text-base tracking-tight">Report</span>
                <span className="font-bold text-blue-600 text-base">X</span>
              </div>
            )}
          </div>

          <nav className="p-2.5 flex-1 overflow-y-auto">
            {renderNavGroup(MAIN_NAV)}
            {renderNavGroup(CATALOGUE_NAV, 'Catalogue')}
            {renderNavGroup(MANAGEMENT_NAV, 'Management')}
          </nav>
        </div>

        {/* Bottom Settings, Admin & Collapse */}
        <div className="p-2.5 border-t border-slate-100 space-y-0.5 shrink-0">
          {subState.access.isAdmin && (
            <button
              onClick={() => onNavigate('admin-billing')}
              title={collapsed ? 'Admin Billing' : undefined}
              className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                activeRoute === 'admin-billing'
                  ? 'bg-purple-50 text-purple-700'
                  : 'text-purple-700 hover:bg-purple-50'
              }`}
            >
              <ShieldCheck className="w-4 h-4 shrink-0 text-purple-600" />
              {!collapsed && <span>Admin Billing</span>}
            </button>
          )}

          <button
            onClick={() => onNavigate('settings')}
            title={collapsed ? 'Settings' : undefined}
            className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
              activeRoute === 'settings'
                ? 'bg-blue-50 text-blue-700'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            <Settings className={`w-4 h-4 shrink-0 ${activeRoute === 'settings' ? 'text-blue-600' : 'text-slate-400'}`} />
            {!collapsed && <span>Settings</span>}
          </button>

          <button
            onClick={() => setCollapsed((c) => !c)}
            className="w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900 transition-colors"
          >
            {collapsed ? <PanelLeftOpen className="w-4 h-4 shrink-0" /> : <PanelLeftClose className="w-4 h-4 shrink-0" />}
            {!collapsed && <span>Collapse</span>}
          </button>
        </div>
      </aside>

      {/* Main Content Column */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        {topBanner}
        {/* Topbar */}
        <header className="h-14 bg-white border-b border-slate-200 px-3 xl:px-6 flex items-center justify-between gap-2 xl:gap-3 shrink-0 min-w-0">
          <button
            onClick={onOpenSearch}
            className="flex-1 min-w-[140px] max-w-sm xl:max-w-md flex items-center justify-between px-2.5 xl:px-3 py-1.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 rounded-lg text-xs xl:text-sm text-slate-400 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <span className="truncate">Search patient, invoice, mobile or test</span>
            </span>
            <kbd className="hidden lg:inline-block text-[11px] font-medium px-1.5 py-0.5 rounded bg-white border border-slate-200 text-slate-500 shrink-0">
              Ctrl+K
            </kbd>
          </button>

          <div className="flex items-center gap-1.5 xl:gap-2.5 relative shrink-0">
            {subState.access.isAdmin ? (
              <button
                type="button"
                onClick={() => onNavigate('admin-billing')}
                className="hidden sm:inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg border border-purple-200 bg-purple-50 text-purple-700 hover:bg-purple-100 text-xs font-semibold whitespace-nowrap shrink-0"
              >
                <ShieldCheck className="w-3.5 h-3.5 shrink-0" /> Admin
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenUpgrade}
                className={`hidden sm:inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  subState.access.reason === 'trial_active'
                    ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 shrink-0" />
                {subState.access.reason === 'trial_active'
                  ? `Trial: ${subState.access.daysRemaining}d left • ₹${subState.billingConfig.monthlyPriceInr}`
                  : `Pro (${subState.access.daysRemaining}d)`}
              </button>
            )}

            <button
              type="button"
              onClick={() => (cloud.user ? syncNow('topbar').catch(() => onNavigate('settings')) : onNavigate('settings'))}
              title={
                cloud.lastError
                  ? `Sync issue: ${cloud.lastError}`
                  : !cloud.online
                    ? 'Offline — changes saved locally'
                    : cloud.user
                      ? `Synced with ${cloud.user.email} — click to sync now`
                      : 'Connect Gmail for Multi-PC Cloud Sync'
              }
              className={`hidden md:inline-flex items-center gap-1.5 px-2.5 xl:px-3 py-1.5 rounded-lg border text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                cloud.lastError
                  ? 'border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100'
                  : !cloud.online
                    ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100'
                    : cloud.user
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                      : 'border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100'
              }`}
            >
              {cloud.syncing ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : cloud.user && cloud.online && !cloud.lastError ? (
                <Cloud className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <CloudOff className="w-3.5 h-3.5 shrink-0" />
              )}
              <span className="max-w-[100px] xl:max-w-[140px] truncate">
                {cloud.syncing
                  ? 'Syncing...'
                  : !cloud.online
                    ? 'Offline'
                    : cloud.user
                      ? cloud.user.email
                      : 'Connect Gmail'}
              </span>
            </button>

            <button
              onClick={() => onNavigate('registration')}
              className="inline-flex items-center gap-1.5 bg-blue-600 hover:bg-blue-700 text-white text-xs xl:text-sm font-medium px-3 xl:px-4 py-1.5 xl:py-2 rounded-lg shadow-sm whitespace-nowrap shrink-0 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span>New registration</span>
            </button>

            <button
              onClick={() => setShowHelp((s) => !s)}
              className="w-8 h-8 xl:w-9 xl:h-9 rounded-lg border border-slate-200 flex items-center justify-center text-slate-500 hover:bg-slate-50 shrink-0"
              title="Keyboard Shortcuts"
            >
              <HelpCircle className="w-4 h-4" />
            </button>

            {showHelp && (
              <div className="absolute right-0 top-12 w-64 bg-white border border-slate-200 rounded-xl shadow-lg p-3.5 text-xs text-slate-600 z-40">
                <div className="font-semibold text-slate-900 mb-2">Quick Tips</div>
                <div className="flex justify-between py-1"><span>Global Search</span><kbd className="px-1.5 bg-slate-100 rounded">Ctrl + K</kbd></div>
                <div className="flex justify-between py-1"><span>Mode</span><span className="font-medium text-blue-600">{isPortable ? 'Portable' : 'Local PC'}</span></div>
              </div>
            )}

            <div className="flex items-center gap-2 pl-0.5 shrink-0">
              <div className="w-8 h-8 rounded-full bg-blue-600 text-white flex items-center justify-center text-xs font-bold uppercase shrink-0">
                {(cloud.user?.displayName || cloud.user?.email || 'A').charAt(0)}
              </div>
              <div className="hidden sm:block leading-tight">
                <div className="text-xs font-semibold text-slate-800 max-w-[92px] xl:max-w-[120px] truncate">
                  {cloud.user?.displayName || 'Lab User'}
                </div>
                <div className="flex items-center gap-2 text-[10px] text-slate-500">
                  {isPortable && <span className="text-emerald-600 font-semibold">Portable</span>}
                  <button
                    type="button"
                    onClick={() =>
                      signOutCloud().catch((err) => {
                        onNavigate('settings');
                        console.error('Sign out failed:', err);
                      })
                    }
                    className="hover:text-rose-600 underline whitespace-nowrap"
                  >
                    Sign out
                  </button>
                </div>
              </div>
            </div>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 overflow-y-auto overflow-x-hidden p-4 lg:p-6">{children}</main>
      </div>
    </div>
  );
}
