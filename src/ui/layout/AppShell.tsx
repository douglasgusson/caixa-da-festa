import { Outlet, useNavigation } from 'react-router';
import { ProgressBar } from '../primitives';
import { AppBanners } from './AppBanners';
import { AppHeader } from './AppHeader';
import { PendingImportDialogs } from './PendingImportDialogs';
import { ToastHost } from './ToastHost';

/**
 * Top-level application layout orchestrating route outlet navigation,
 * transition progress indicator, banners, toasts, and incoming link/file import modals.
 */
export function AppShell() {
  const navigation = useNavigation();
  const isNavigating = navigation.state === 'loading';

  return (
    <div className="flex min-h-[100dvh] flex-col bg-surface text-on-surface">
      <AppHeader />
      {isNavigating ? (
        <ProgressBar indeterminate className="fixed inset-x-0 top-14 z-40 rounded-none" />
      ) : null}
      <main className="mx-auto w-full max-w-6xl flex-1 px-3 pt-3 pb-6 sm:px-5">
        <AppBanners />
        <Outlet />
      </main>
      <ToastHost />
      <PendingImportDialogs />
    </div>
  );
}
