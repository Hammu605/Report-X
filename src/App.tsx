import { useEffect, useState } from 'react';
import GlobalSearchModal from './components/GlobalSearchModal';
import Layout from './components/Layout';
import { labApi } from './lib/api';
import type { AppRoute } from './lib/format';
import AnalyticsPage from './pages/AnalyticsPage';
import DashboardPage from './pages/DashboardPage';
import FillReportPage from './pages/FillReportPage';
import PatientDetailPage from './pages/PatientDetailPage';
import PatientsPage from './pages/PatientsPage';
import RegistrationPage from './pages/RegistrationPage';
import ReportsQueuePage from './pages/ReportsQueuePage';
import SampleCollectionPage from './pages/SampleCollectionPage';

export default function App() {
  const [route, setRoute] = useState<AppRoute>('dashboard');
  const [selectedVisitId, setSelectedVisitId] = useState<string | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [isPortable, setIsPortable] = useState(false);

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

  const openVisitDetail = (visitId: string) => {
    setSelectedVisitId(visitId);
    setRoute('patient-detail');
  };

  const openFillReport = (visitId: string) => {
    setSelectedVisitId(visitId);
    setRoute('fill-report');
  };

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage onNavigate={setRoute} onOpenVisit={openVisitDetail} />;
      case 'registration':
        return <RegistrationPage onBack={() => setRoute('dashboard')} onRegistered={openVisitDetail} />;
      case 'patients':
        return <PatientsPage onOpenVisit={openVisitDetail} />;
      case 'patient-detail':
        return selectedVisitId ? (
          <PatientDetailPage
            visitId={selectedVisitId}
            onBack={() => setRoute('patients')}
            onFillReport={openFillReport}
            onOpenVisit={openVisitDetail}
          />
        ) : (
          <PatientsPage onOpenVisit={openVisitDetail} />
        );
      case 'reports':
        return <ReportsQueuePage onOpenVisit={openVisitDetail} onFillReport={openFillReport} />;
      case 'fill-report':
        return selectedVisitId ? (
          <FillReportPage visitId={selectedVisitId} onBack={() => setRoute('patient-detail')} />
        ) : (
          <ReportsQueuePage onOpenVisit={openVisitDetail} onFillReport={openFillReport} />
        );
      case 'sample-collection':
        return <SampleCollectionPage />;
      case 'analytics':
        return <AnalyticsPage />;
      default:
        return (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
            Section <strong>{route}</strong> will be completed in Task 9.
          </div>
        );
    }
  };

  return (
    <Layout
      activeRoute={route}
      onNavigate={setRoute}
      onOpenSearch={() => setSearchOpen(true)}
      isPortable={isPortable}
    >
      {renderPage()}
      <GlobalSearchModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        onSelectVisit={openVisitDetail}
      />
    </Layout>
  );
}
