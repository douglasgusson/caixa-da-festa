import {
  createBrowserRouter,
  isRouteErrorResponse,
  Navigate,
  Outlet,
  useNavigate,
  useRouteError,
  type RouteObject,
} from 'react-router';
import { PosView } from '../features/pos/PosView';
import { AppShell } from '../layout/AppShell';
import { Button, ProgressBar } from '../primitives';
import { useAppState } from '../store/controller-context';

export type NavKey = 'pos' | 'sales' | 'report' | 'volunteers' | 'admin';

export interface RouteHandle {
  title?: string;
  navKey?: NavKey;
}

function CenteredLoading({ label = 'Carregando caixa...' }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center py-20 text-on-surface-variant">
      <ProgressBar indeterminate className="mb-3 w-40" />
      <p className="text-sm font-medium">{label}</p>
    </div>
  );
}

/**
 * Fallback rendered by React Router Data Mode while initial lazy route modules hydrate.
 */
export function RouteHydrateFallback() {
  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-surface text-on-surface">
      <CenteredLoading />
    </div>
  );
}

/**
 * Route-level error boundary rendered when a route module fails to load or throws during render.
 */
export function RouteErrorBoundary() {
  const error = useRouteError();
  const navigate = useNavigate();

  let detail = 'Ocorreu um erro inesperado ao carregar esta tela.';
  if (isRouteErrorResponse(error)) {
    detail = `${error.status} ${error.statusText}`.trim() || detail;
  } else if (error instanceof Error && error.message) {
    detail = error.message;
  }

  return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-surface px-4 text-on-surface">
      <div className="mx-auto flex w-full max-w-md flex-col gap-4 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-6 text-center shadow-sm">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-error-container text-on-error-container">
          <span className="material-symbols-outlined text-3xl">error</span>
        </div>
        <div>
          <h2 className="text-lg font-bold text-on-surface">Não foi possível abrir esta tela</h2>
          <p className="mt-1 text-sm text-on-surface-variant">{detail}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-center">
          <Button onClick={() => void navigate('/app')}>Voltar ao Caixa</Button>
          <Button variant="outlined" onClick={() => window.location.reload()}>
            Recarregar
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Protects operational routes so uninitialized devices are redirected to `/app/onboarding`.
 */
export function RequireInitialized() {
  const state = useAppState();
  if (!state.ready) {
    return <CenteredLoading />;
  }
  if (!state.config?.initialized) {
    return <Navigate to="/app/onboarding" replace />;
  }
  return <Outlet />;
}

/**
 * Protects `/app/onboarding` so already-configured devices go straight to the POS.
 */
export function RequireUninitialized() {
  const state = useAppState();
  if (!state.ready) {
    return <CenteredLoading />;
  }
  if (state.config?.initialized) {
    return <Navigate to="/app" replace />;
  }
  return <Outlet />;
}

/**
 * Returns the route tree used by both `createBrowserRouter` and test `createMemoryRouter`.
 */
export function createAppRoutes(): RouteObject[] {
  return [
    {
      path: '/',
      ErrorBoundary: RouteErrorBoundary,
      HydrateFallback: RouteHydrateFallback,
      lazy: async () => ({
        Component: (await import('../features/landing/LandingView')).LandingView,
      }),
    },
    {
      path: '/app',
      Component: AppShell,
      ErrorBoundary: RouteErrorBoundary,
      HydrateFallback: RouteHydrateFallback,
      children: [
        {
          Component: RequireUninitialized,
          children: [
            {
              path: 'onboarding',
              handle: { title: 'Configuração Inicial' } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('../features/onboarding/OnboardingWizard')).OnboardingWizard,
              }),
            },
          ],
        },
        {
          Component: RequireInitialized,
          children: [
            {
              index: true,
              Component: PosView,
              handle: { title: 'Caixa', navKey: 'pos' } satisfies RouteHandle,
            },
            {
              path: 'vendas',
              handle: { title: 'Vendas', navKey: 'sales' } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('../features/sales/SalesView')).SalesView,
              }),
            },
            {
              path: 'fechamento',
              handle: { title: 'Fechamento', navKey: 'report' } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('../features/closing/ReportView')).ReportView,
              }),
              children: [
                {
                  index: true,
                  element: <Navigate to="atual" replace />,
                },
                {
                  path: 'atual',
                  lazy: async () => ({
                    Component: (await import('../features/closing/ReportView')).ReportCurrentRoute,
                  }),
                },
                {
                  path: 'historico',
                  lazy: async () => ({
                    Component: (await import('../features/closing/ReportView')).ReportHistoryRoute,
                  }),
                },
                {
                  path: 'consolidar',
                  lazy: async () => ({
                    Component: (await import('../features/closing/ReportView'))
                      .ReportConsolidateRoute,
                  }),
                },
              ],
            },
            {
              path: 'voluntarios',
              handle: { title: 'Voluntários', navKey: 'volunteers' } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('../features/volunteers/VolunteersView')).VolunteersView,
              }),
            },
            {
              path: 'gestao',
              handle: { title: 'Gestão', navKey: 'admin' } satisfies RouteHandle,
              lazy: async () => ({
                Component: (await import('../features/admin/AdminView')).AdminPinGate,
              }),
              children: [
                {
                  lazy: async () => ({
                    Component: (await import('../features/admin/AdminView')).AdminView,
                  }),
                  children: [
                    {
                      index: true,
                      element: <Navigate to="geral" replace />,
                    },
                    {
                      path: 'geral',
                      lazy: async () => ({
                        Component: (await import('../features/admin/AdminView')).AdminGeneralRoute,
                      }),
                    },
                    {
                      path: 'produtos',
                      lazy: async () => ({
                        Component: (await import('../features/admin/ProductsTab')).ProductsTab,
                      }),
                    },
                  ],
                },
                {
                  path: 'encerrar-evento',
                  handle: { title: 'Finalizar Evento', navKey: 'admin' } satisfies RouteHandle,
                  lazy: async () => ({
                    Component: (await import('../features/admin/EndEventView')).EndEventView,
                  }),
                },
                {
                  path: 'compartilhar',
                  element: <Navigate to="/app/voluntarios" replace />,
                },
              ],
            },
          ],
        },
        {
          path: '*',
          element: <Navigate to="/app" replace />,
        },
      ],
    },
    {
      path: '*',
      element: <Navigate to="/" replace />,
    },
  ];
}

/**
 * Instantiates the browser router configured for clean Vercel SPA history routes.
 */
export function createAppRouter() {
  return createBrowserRouter(createAppRoutes());
}
