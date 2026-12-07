import { lazy, Suspense, useState } from 'react';
import { OnboardingWizard } from '../features/onboarding/OnboardingWizard';
import { PosView } from '../features/pos/PosView';
import { ProgressBar } from '../primitives';
import { useAppState } from '../store/controller-context';
import { AppBanners } from './AppBanners';
import { AppHeader } from './AppHeader';
import { PendingImportDialogs } from './PendingImportDialogs';
import { ToastHost } from './ToastHost';

export type ReportSubTab = 'current' | 'history' | 'consolidate';

const SalesView = lazy(() =>
  import('../features/sales/SalesView').then((mod) => ({ default: mod.SalesView })),
);
const ReportView = lazy(() =>
  import('../features/closing/ReportView').then((mod) => ({ default: mod.ReportView })),
);
const AdminView = lazy(() =>
  import('../features/admin/AdminView').then((mod) => ({ default: mod.AdminView })),
);

/**
 * Top-level application layout orchestrating navigation, lazy secondary routes,
 * banners, toasts, and incoming link/file import modals.
 */
export function AppShell() {
  const state = useAppState();
  const [reportSubTab, setReportSubTab] = useState<ReportSubTab>('current');

  const renderMainContent = () => {
    if (!state.ready) {
      return (
        <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant">
          <ProgressBar indeterminate className="mb-3 w-40" />
          <p className="text-sm font-medium">Carregando caixa...</p>
        </div>
      );
    }

    if (!state.config?.initialized) {
      return <OnboardingWizard />;
    }

    if (state.activeTab === 'pos') {
      return <PosView />;
    }

    return (
      <Suspense
        fallback={
          <div className="flex flex-col items-center justify-center py-16 text-on-surface-variant">
            <ProgressBar indeterminate className="mb-3 w-36" />
            <p className="text-xs font-medium">Carregando tela...</p>
          </div>
        }
      >
        {state.activeTab === 'sales' ? <SalesView /> : null}
        {state.activeTab === 'report' ? (
          <ReportView subTab={reportSubTab} onSubTabChange={setReportSubTab} />
        ) : null}
        {state.activeTab === 'admin' ? <AdminView /> : null}
      </Suspense>
    );
  };

  return (
    <div className="flex min-h-[100dvh] flex-col bg-surface text-on-surface">
      <AppHeader />
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pt-3 pb-6 sm:px-5">
        <AppBanners />
        {renderMainContent()}
      </main>
      <ToastHost />
      <PendingImportDialogs onClosureConfirmed={() => setReportSubTab('consolidate')} />
    </div>
  );
}
