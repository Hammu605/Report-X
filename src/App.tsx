import { useEffect, useRef, useState } from 'react';
import { FlaskConical } from 'lucide-react';
import GlobalSearchModal from './components/GlobalSearchModal';
import Layout from './components/Layout';
import LoginGateScreen from './components/LoginGateScreen';
import PaywallScreen from './components/PaywallScreen';
import UpdateBanner from './components/UpdateBanner';
import { labApi } from './lib/api';
import {
  getCloudSyncSnapshot,
  initCloudSync,
  setCloudSyncEntitlement,
  subscribeCloudSync,
  subscribeRemotePullApplied,
  syncNow,
  type CloudSyncSnapshot,
} from './lib/firebaseSync';
import type { AppRoute } from './lib/format';
import {
  createInitialSubscriptionState,
  ensureAndLoadSubscription,
} from './lib/subscriptionService';
import type { SubscriptionRuntimeState } from './shared/subscriptionTypes';
import type { UpdateCheckResult, UpdateProgressEvent } from './shared/types';
import AdminBillingPage from './pages/AdminBillingPage';
import AnalyticsPage from './pages/AnalyticsPage';
import BookingsPage from './pages/BookingsPage';
import CostEstimationPage from './pages/CostEstimationPage';
import DashboardPage from './pages/DashboardPage';
import FillReportPage from './pages/FillReportPage';
import PatientDetailPage from './pages/PatientDetailPage';
import PatientsPage from './pages/PatientsPage';
import QcLogsPage from './pages/QcLogsPage';
import ReferersPage from './pages/ReferersPage';
import RegistrationPage from './pages/RegistrationPage';
import ReportsQueuePage from './pages/ReportsQueuePage';
import SampleCollectionPage from './pages/SampleCollectionPage';
import SettingsPage from './pages/SettingsPage';
import SignRequestsPage from './pages/SignRequestsPage';
import TestGroupsPage from './pages/TestGroupsPage';
import TestPackagesPage from './pages/TestPackagesPage';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [autoPrintReceipt, setAutoPrintReceipt] = useState(false);
  const [reportsFilter, setReportsFilter] = useState<'pending' | 'completed' | 'sign_pending' | 'all'>('pending');
  const [startWithHomeBooking, setStartWithHomeBooking] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isPortable, setIsPortable] = useState(false);
  const appVersionRef = useRef('1.9.2');
  const subRefreshSeqRef = useRef(0);
  const activeUidRef = useRef<string | null>(null);
  const [appVersion, setAppVersion] = useState('1.9.2');
  const [syncRevision, setSyncRevision] = useState(0);
  const [cloud, setCloud] = useState<CloudSyncSnapshot>(() => getCloudSyncSnapshot());
  const [subState, setSubState] = useState<SubscriptionRuntimeState>(() =>
    createInitialSubscriptionState(null),
  );
  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState<UpdateCheckResult | null>(null);
  const [updateProgress, setUpdateProgress] = useState<UpdateProgressEvent | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);

  useEffect(() => {
    initCloudSync();
    const unsubCloud = subscribeCloudSync(setCloud);
    const unsubPull = subscribeRemotePullApplied(() => {
      setSyncRevision((n) => n + 1);
    });
    return () => {
      unsubCloud();
      unsubPull();
    };
  }, []);

  useEffect(() => {
    labApi
      .getRuntimeInfo()
      .then((info) => {
        setIsPortable(info.isPortable);
        if (info.version) {
          appVersionRef.current = info.version;
          setAppVersion(info.version);
        }
      })
      .catch(() => setIsPortable(false));
  }, []);

  useEffect(() => {
    const unsubProgress = labApi.onUpdateProgress((ev) => {
      setUpdateProgress(ev);
      if (ev.status === 'downloading' || ev.status === 'installing' || ev.status === 'error') {
        setUpdateDismissed(false);
      }
    });

    const runCheck = () => {
      labApi
        .checkForUpdates()
        .then((res) => {
          if (res.updateAvailable) {
            setUpdateInfo(res);
          }
        })
        .catch(() => undefined);
    };

    const startupTimer = setTimeout(runCheck, 2000);
    const intervalTimer = setInterval(runCheck, 2 * 60 * 60 * 1000);
    return () => {
      unsubProgress();
      clearTimeout(startupTimer);
      clearInterval(intervalTimer);
    };
  }, []);

  const refreshSubscription = async () => {
    const user = cloud.user;
    if (!user) return;
    const seq = ++subRefreshSeqRef.current;
    const next = await ensureAndLoadSubscription(user, appVersionRef.current);
    if (subRefreshSeqRef.current !== seq || activeUidRef.current !== user.uid) return;
    setCloudSyncEntitlement(next.access.allowed);
    setSubState(next);
    if (next.access.allowed && (typeof navigator === 'undefined' || navigator.onLine)) {
      syncNow('subscription-verified').catch(() => undefined);
    }
  };

  useEffect(() => {
    activeUidRef.current = cloud.user?.uid ?? null;
    subRefreshSeqRef.current += 1;
    setRoute('dashboard');
    setSelectedVisitId(null);
    setReportsFilter('pending');
    setStartWithHomeBooking(false);
    setSearchOpen(false);
    setUpgradeModalOpen(false);
    if (!cloud.user) {
      setCloudSyncEntitlement(false);
      setSubState(createInitialSubscriptionState(null));
      return;
    }

    const user = cloud.user;
    const seq = subRefreshSeqRef.current;
    let cancelled = false;
    setSubState(createInitialSubscriptionState(user.email, user.emailVerified));

    ensureAndLoadSubscription(user, appVersionRef.current).then((next) => {
      if (cancelled || subRefreshSeqRef.current !== seq || activeUidRef.current !== user.uid) return;
      setCloudSyncEntitlement(next.access.allowed);
      setSubState(next);
      if (next.access.allowed && (typeof navigator === 'undefined' || navigator.onLine)) {
        syncNow('subscription-verified').catch(() => undefined);
      }
    });

    const timer = setInterval(() => {
      if (cancelled || activeUidRef.current !== user.uid) return;
      const pollSeq = ++subRefreshSeqRef.current;
      ensureAndLoadSubscription(user, appVersionRef.current).then((next) => {
        if (cancelled || subRefreshSeqRef.current !== pollSeq || activeUidRef.current !== user.uid) return;
        setCloudSyncEntitlement(next.access.allowed);
        setSubState(next);
      });
    }, 5 * 60 * 1000);

    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [cloud.user?.uid]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!cloud.user || !subState.access.allowed || upgradeModalOpen) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((s) => !s);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [cloud.user, subState.access.allowed, upgradeModalOpen]);

  const handleCheckUpdates = async (): Promise<UpdateCheckResult> => {
    const res = await labApi.checkForUpdates();
    if (res.updateAvailable) {
      setUpdateInfo(res);
      setUpdateDismissed(false);
    }
    return res;
  };

  const handleInstallUpdate = () => {
    if (!updateInfo?.downloadUrl) return;
    setUpdateDismissed(false);
    labApi
      .downloadAndInstallUpdate({
        downloadUrl: updateInfo.downloadUrl,
        fileName: updateInfo.fileName,
        version: updateInfo.latestVersion,
      })
      .then((res) => {
        if (!res.started) {
          setUpdateProgress({
            status: 'error',
            percent: 0,
            downloadedBytes: 0,
            totalBytes: 0,
            message: res.message || 'Update could not be started',
          });
        }
      })
      .catch((err) => {
        setUpdateProgress({
          status: 'error',
          percent: 0,
          downloadedBytes: 0,
          totalBytes: 0,
          message: err instanceof Error ? err.message : 'Update failed',
        });
      });
  };

  const navigateTo = (next: AppRoute) => {
    if (next !== 'registration') {
      setStartWithHomeBooking(false);
    }
    if (next !== 'patient-detail') {
      setAutoPrintReceipt(false);
    }
    setRoute(next);
  };

  const openVisitDetail = (visitId: string, opts?: { autoPrintReceipt?: boolean }) => {
    setStartWithHomeBooking(false);
    setSelectedVisitId(visitId);
    setAutoPrintReceipt(Boolean(opts?.autoPrintReceipt));
    setRoute('patient-detail');
  };

  const openFillReport = (visitId: string) => {
    setStartWithHomeBooking(false);
    setSelectedVisitId(visitId);
    setRoute('fill-report');
  };

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={navigateTo}
            onOpenVisit={openVisitDetail}
            onOpenReports={(f) => {
              setReportsFilter(f);
              setRoute('reports');
            }}
          />
        );
      case 'registration':
        return (
          <RegistrationPage
            initialHomeCollection={startWithHomeBooking}
            onBack={() => {
              setStartWithHomeBooking(false);
              setRoute('dashboard');
            }}
            onRegistered={openVisitDetail}
          />
        );
      case 'bookings':
        return (
          <BookingsPage
            onOpenPatient={openVisitDetail}
            onNewHomeBooking={() => {
              setStartWithHomeBooking(true);
              setRoute('registration');
            }}
          />
        );
      case 'sign-requests':
        return <SignRequestsPage onOpenPatient={openVisitDetail} onOpenFillReport={openFillReport} />;
      case 'patients':
        return <PatientsPage onOpenVisit={openVisitDetail} onFillReport={openFillReport} />;
      case 'patient-detail':
        return selectedVisitId ? (
          <PatientDetailPage
            visitId={selectedVisitId}
            initialPreviewKind={autoPrintReceipt ? 'receipt' : null}
            onBack={() => {
              setAutoPrintReceipt(false);
              setRoute('patients');
            }}
            onFillReport={openFillReport}
            onOpenVisit={openVisitDetail}
          />
        ) : (
          <PatientsPage onOpenVisit={openVisitDetail} onFillReport={openFillReport} />
        );
      case 'reports':
        return (
          <ReportsQueuePage
            onOpenVisit={openVisitDetail}
            onFillReport={openFillReport}
            filter={reportsFilter}
            onFilterChange={setReportsFilter}
          />
        );
      case 'fill-report':
        return selectedVisitId ? (
          <FillReportPage visitId={selectedVisitId} onBack={() => setRoute('patient-detail')} />
        ) : (
          <ReportsQueuePage
            onOpenVisit={openVisitDetail}
            onFillReport={openFillReport}
            filter={reportsFilter}
            onFilterChange={setReportsFilter}
          />
        );
      case 'sample-collection':
        return <SampleCollectionPage />;
      case 'test-groups':
        return <TestGroupsPage />;
      case 'test-packages':
        return <TestPackagesPage />;
      case 'analytics':
        return <AnalyticsPage />;
      case 'referers':
        return <ReferersPage />;
      case 'cost-estimation':
        return <CostEstimationPage />;
      case 'page-setup':
        return (
          <SettingsPage
            initialSection="report-printing"
            subState={subState}
            onOpenUpgrade={() => setUpgradeModalOpen(true)}
            updateInfo={updateInfo}
            updateProgress={updateProgress}
            onCheckUpdates={handleCheckUpdates}
            onInstallUpdate={handleInstallUpdate}
          />
        );
      case 'qc-logs':
        return <QcLogsPage />;
      case 'settings':
        return (
          <SettingsPage
            onOpenPageSetup={() => setRoute('page-setup')}
            subState={subState}
            onOpenUpgrade={() => setUpgradeModalOpen(true)}
            updateInfo={updateInfo}
            updateProgress={updateProgress}
            onCheckUpdates={handleCheckUpdates}
            onInstallUpdate={handleInstallUpdate}
          />
        );
      case 'admin-billing':
        return subState.access.isAdmin ? (
          <AdminBillingPage
            initialBillingConfig={subState.billingConfig}
            onBillingConfigUpdated={(savedCfg) =>
              setSubState((prev) => ({ ...prev, billingConfig: savedCfg }))
            }
          />
        ) : (
          <DashboardPage
            onNavigate={navigateTo}
            onOpenVisit={openVisitDetail}
            onOpenReports={(f) => {
              setReportsFilter(f);
              setRoute('reports');
            }}
          />
        );
    }
  };

  const bannerNode = (
    <UpdateBanner
      updateInfo={updateInfo}
      progress={updateProgress}
      dismissed={updateDismissed}
      onDismiss={() => setUpdateDismissed(true)}
      onInstallNow={handleInstallUpdate}
    />
  );

  if (!cloud.authReady) {
    return (
      <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-800">
        {bannerNode}
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm mb-3 animate-pulse">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-slate-800">Loading Report-X...</div>
          <div className="text-xs text-slate-500 mt-1">Verifying your lab account session</div>
        </div>
      </div>
    );
  }

  if (!cloud.user) {
    return (
      <div className="min-h-screen flex flex-col bg-[#f8fafc]">
        {bannerNode}
        <div className="flex-1">
          <LoginGateScreen cloud={cloud} version={appVersion} />
        </div>
      </div>
    );
  }

  if (subState.loading) {
    return (
      <div className="min-h-screen flex flex-col bg-[#f8fafc] text-slate-800">
        {bannerNode}
        <div className="flex-1 flex flex-col items-center justify-center p-6 text-center">
          <div className="w-12 h-12 rounded-xl bg-blue-600 text-white flex items-center justify-center shadow-sm mb-3 animate-pulse">
            <FlaskConical className="w-6 h-6" />
          </div>
          <div className="text-sm font-semibold text-slate-800">Verifying Subscription &amp; Trial...</div>
          <div className="text-xs text-slate-500 mt-1">{cloud.user.email}</div>
        </div>
      </div>
    );
  }

  if (!subState.access.allowed || upgradeModalOpen) {
    return (
      <div className="min-h-screen flex flex-col bg-[#f8fafc]">
        {bannerNode}
        <div className="flex-1">
          <PaywallScreen
            user={cloud.user}
            subState={subState}
            allowDismissToTrial={subState.access.allowed}
            onDismissToTrial={() => setUpgradeModalOpen(false)}
            onRefreshSubscription={refreshSubscription}
          />
        </div>
      </div>
    );
  }

  return (
    <Layout
      activeRoute={route}
      onNavigate={navigateTo}
      onOpenSearch={() => setSearchOpen(true)}
      isPortable={isPortable}
      subState={subState}
      onOpenUpgrade={() => setUpgradeModalOpen(true)}
      topBanner={bannerNode}
    >
      <div
        key={
          route === 'registration' ||
          route === 'fill-report' ||
          route === 'page-setup' ||
          route === 'patient-detail' ||
          route === 'settings' ||
          route === 'test-groups' ||
          route === 'test-packages' ||
          route === 'referers' ||
          route === 'cost-estimation' ||
          route === 'qc-logs' ||
          route === 'admin-billing'
            ? route
            : `${route}-${syncRevision}`
        }
      >
        {renderPage()}
      </div>
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectVisit={openVisitDetail}
      />
    </Layout>
  );
}
