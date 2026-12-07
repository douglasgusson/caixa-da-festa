import { useEffect, useState } from 'react';
import { useMatches, useNavigate } from 'react-router';
import { getActiveSession } from '../../domain/cash-session';
import { IconButton } from '../primitives';
import type { NavKey, RouteHandle } from '../router/routes';
import { useAppState, useController } from '../store/controller-context';

/**
 * Sticky top header with contextual back navigation, Online/Offline pill,
 * Light/Dark theme switch, and compact navigation dropdown menu.
 */
export function AppHeader() {
  const controller = useController();
  const state = useAppState();
  const matches = useMatches();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (!menuOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [menuOpen]);

  const config = state.config;
  const isInitialized = Boolean(config?.initialized);
  const activeHandle = [...matches]
    .reverse()
    .map((match) => match.handle as RouteHandle | undefined)
    .find((handle) => Boolean(handle?.navKey || handle?.title));
  const activeNavKey = activeHandle?.navKey;
  const isSecondaryView = isInitialized && Boolean(activeNavKey) && activeNavKey !== 'pos';
  const isDark =
    config?.colorMode === 'dark' ||
    (typeof document !== 'undefined' && document.documentElement.dataset.colorMode === 'dark');

  const activeSession = getActiveSession(state.sessions);
  const sessionSalesCount = activeSession
    ? state.sales.filter((sale) => sale.sessionId === activeSession.id).length
    : state.sales.length;

  const secondaryTitle = activeHandle?.title ?? '';

  const navItems: Array<{
    id: NavKey;
    to: string;
    label: string;
    icon: string;
    badge?: string | number;
    badgeTone?: 'open' | 'closed' | 'neutral';
  }> = [
    { id: 'pos', to: '/', label: 'Caixa', icon: 'point_of_sale' },
    {
      id: 'sales',
      to: '/vendas',
      label: 'Vendas',
      icon: 'history',
      badge: sessionSalesCount > 0 ? sessionSalesCount : undefined,
      badgeTone: 'neutral',
    },
    {
      id: 'report',
      to: '/fechamento/atual',
      label: 'Fechamento',
      icon: 'assessment',
      badge: activeSession ? 'Aberto' : 'Fechado',
      badgeTone: activeSession ? 'open' : 'closed',
    },
    { id: 'volunteers', to: '/voluntarios', label: 'Voluntários', icon: 'group_add' },
    { id: 'admin', to: '/gestao/geral', label: 'Gestão', icon: 'tune' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-outline-variant/50 bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
        {isSecondaryView ? (
          <div className="flex min-w-0 items-center gap-1">
            <IconButton
              icon="arrow_back"
              aria-label="Voltar ao caixa"
              onClick={() => void navigate('/')}
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-on-surface">
                {secondaryTitle}
              </p>
              <p className="truncate text-[11px] leading-tight text-on-surface-variant">
                {config?.eventName ?? ''}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex min-w-0 items-center gap-2.5">
            {config?.logoDataUrl ? (
              <img
                src={config.logoDataUrl}
                alt="Logo"
                className="h-9 w-9 shrink-0 rounded-xl object-cover shadow-xs"
              />
            ) : (
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                <span className="material-symbols-outlined text-[20px]">point_of_sale</span>
              </div>
            )}
            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight text-on-surface">
                {isInitialized && config ? config.eventName : 'Caixa da Cantina'}
              </p>
              <p className="truncate text-[11px] leading-tight text-on-surface-variant">
                {isInitialized && config ? config.organizationName : 'PDV Offline-First'}
              </p>
            </div>
          </div>
        )}

        <div className="flex shrink-0 items-center gap-0.5">
          <span
            className={`mr-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
              state.isOnline
                ? 'bg-primary-container/60 text-on-primary-container'
                : 'bg-error-container text-on-error-container'
            }`}
            title={state.isOnline ? 'Online' : 'Modo Offline'}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${state.isOnline ? 'bg-primary' : 'bg-error'}`}
            />
            <span>{state.isOnline ? 'Online' : 'Offline'}</span>
          </span>

          <IconButton
            icon={isDark ? 'light_mode' : 'dark_mode'}
            aria-label="Alternar tema claro/escuro"
            onClick={() => void controller.toggleColorMode()}
          />

          {isInitialized ? (
            <div className="relative">
              <IconButton
                icon="more_vert"
                aria-label="Abrir menu"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={(event) => {
                  event.stopPropagation();
                  setMenuOpen((prev) => !prev);
                }}
              />

              {menuOpen ? (
                <>
                  <div
                    className="fixed inset-0 z-40"
                    onClick={() => setMenuOpen(false)}
                    aria-hidden="true"
                  />
                  <div
                    role="menu"
                    className="absolute right-0 top-12 z-50 w-60 rounded-2xl border border-outline-variant/70 bg-surface-container-high p-1.5 shadow-xl"
                  >
                    {navItems.map((item) => {
                      const active = activeNavKey === item.id;
                      const badgeClass =
                        item.badgeTone === 'open'
                          ? 'bg-primary-container text-on-primary-container'
                          : item.badgeTone === 'closed'
                            ? 'bg-surface-container-highest text-on-surface-variant'
                            : 'bg-secondary-container text-on-secondary-container';

                      return (
                        <button
                          key={item.id}
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            setMenuOpen(false);
                            void navigate(item.to);
                          }}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                            active
                              ? 'bg-primary-container text-on-primary-container'
                              : 'text-on-surface hover:bg-surface-container-highest'
                          }`}
                        >
                          <span className="flex items-center gap-2.5">
                            <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                              {item.icon}
                            </span>
                            <span>{item.label}</span>
                          </span>
                          {item.badge !== undefined ? (
                            <span className={`rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}>
                              {item.badge}
                            </span>
                          ) : null}
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
    </header>
  );
}
