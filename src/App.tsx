import { useEffect, useState } from 'react';
import GlobalSearchModal from './components/GlobalSearchModal';
import Layout from './components/Layout';
import { labApi } from './lib/api';
import { initCloudSync, subscribeRemotePullApplied } from './lib/firebaseSync';
import type { AppRoute } from './lib/format';
import AnalyticsPage from './pages/AnalyticsPage';
import BookingsPage from './pages/BookingsPage';
import DashboardPage from './pages/DashboardPage';
import FillReportPage from './pages/FillReportPage';
import PageSetupPage from './pages/PageSetupPage';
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
  const [reportsFilter, setReportsFilter] = useState<'pending' | 'completed' | 'sign_pending' | 'all'>('pending');
  const [startWithHomeBooking, setStartWithHomeBooking] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isPortable, setIsPortable] = useState(false);
  const [syncRevision, setSyncRevision] = useState(0);

  useEffect(() => {
    initCloudSync();
    return subscribeRemotePullApplied(() => {
      setSyncRevision((n) => n + 1);
    });
  }, []);

  useEffect(() => {
    labApi
      .getRuntimeInfo()
      .then((info) => setIsPortable(info.isPortable))
      .catch(() => setIsPortable(false));
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen((s) => !s);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const navigateTo = (next: AppRoute) => {
    if (next !== 'registration') {
      setStartWithHomeBooking(false);
    }
    setRoute(next);
  };

  const openVisitDetail = (visitId: string) => {
    setStartWithHomeBooking(false);
    setSelectedVisitId(visitId);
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
            onBack={() => setRoute('patients')}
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
      case 'page-setup':
        return <PageSetupPage />;
      case 'qc-logs':
        return <QcLogsPage />;
      case 'settings':
        return <SettingsPage onOpenPageSetup={() => setRoute('page-setup')} />;
    }
  };

  return (
    <Layout
      activeRoute={route}
      onNavigate={navigateTo}
      onOpenSearch={() => setSearchOpen(true)}
      isPortable={isPortable}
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
          route === 'qc-logs'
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
