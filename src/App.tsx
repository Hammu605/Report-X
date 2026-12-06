import { useEffect, useState } from 'react';
import GlobalSearchModal from './components/GlobalSearchModal';
import Layout from './components/Layout';
import { labApi } from './lib/api';
import type { AppRoute } from './lib/format';
import AnalyticsPage from './pages/AnalyticsPage';
import DashboardPage from './pages/DashboardPage';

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

  const renderPage = () => {
    switch (route) {
      case 'dashboard':
        return <DashboardPage onNavigate={setRoute} onOpenVisit={openVisitDetail} />;
      case 'analytics':
        return <AnalyticsPage />;
      default:
        return (
          <div className="bg-white border border-slate-200 rounded-xl p-6 text-sm text-slate-600">
            Section <strong>{route}</strong> ({selectedVisitId ?? 'no visit selected'}) is ready for Tasks 8–9.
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
