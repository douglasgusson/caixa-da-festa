import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/dialog/dialog.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/progress/linear-progress.js';
import '@material/web/switch/switch.js';
import '@material/web/textfield/outlined-text-field.js';

import { formatCashDifferenceLabel } from './domain/cash-session';
import { formatCentsToBRL } from './domain/currency';
import type { AppTab } from './domain/types';
import { PWAManager } from './infrastructure/pwa/pwa-manager';
import { registerAppSW } from './infrastructure/pwa/register-pwa';
import { IndexedDBRepository } from './infrastructure/storage/indexeddb-repository';
import './style.css';
import { AdminView } from './ui/components/admin-view';
import { openOpenCashSessionDialog } from './ui/components/cash-session-dialogs';
import { OnboardingWizard } from './ui/components/onboarding-wizard';
import { openPaymentDialog } from './ui/components/payment-dialog';
import { renderPosView } from './ui/components/pos-view';
import { ReportView } from './ui/components/report-view';
import { SalesView } from './ui/components/sales-view';
import { escapeHtml, UIController, type UIState } from './ui/store/ui-controller';

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

let menuKeydownHandler: ((event: KeyboardEvent) => void) | null = null;

function renderHeader(headerEl: HTMLElement, state: UIState, controller: UIController): void {
  const config = state.config;
  const isInitialized = Boolean(config?.initialized);
  const isSecondaryView = isInitialized && state.activeTab !== 'pos';
  const isDark =
    config?.colorMode === 'dark' || document.documentElement.dataset.colorMode === 'dark';

  const secondaryTitle =
    state.activeTab === 'sales'
      ? 'Vendas'
      : state.activeTab === 'report'
        ? 'Fechamento'
        : 'Gestão';

  const leftContent = isSecondaryView
    ? `
      <div class="flex min-w-0 items-center gap-1">
        <md-icon-button id="header-back-btn" aria-label="Voltar ao caixa">
          <span class="material-symbols-outlined">arrow_back</span>
        </md-icon-button>
        <div class="min-w-0">
          <p class="truncate text-sm font-bold leading-tight text-on-surface">${secondaryTitle}</p>
          <p class="truncate text-[11px] leading-tight text-on-surface-variant">
            ${escapeHtml(config?.eventName ?? '')}
          </p>
        </div>
      </div>
    `
    : `
      <div class="flex min-w-0 items-center gap-2.5">
        ${
          config?.logoDataUrl
            ? `<img src="${escapeHtml(config.logoDataUrl)}" alt="Logo" class="h-9 w-9 shrink-0 rounded-xl object-cover shadow-xs" />`
            : `<div class="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-primary-container text-on-primary-container">
                <span class="material-symbols-outlined text-[20px]">point_of_sale</span>
              </div>`
        }
        <div class="min-w-0">
          <p class="truncate text-sm font-bold leading-tight text-on-surface">
            ${escapeHtml(isInitialized && config ? config.eventName : 'Caixa da Cantina')}
          </p>
          <p class="truncate text-[11px] leading-tight text-on-surface-variant">
            ${escapeHtml(isInitialized && config ? config.organizationName : 'PDV Offline-First')}
          </p>
        </div>
      </div>
    `;

  const activeSession = controller.getActiveSession();
  const sessionSalesCount = activeSession
    ? state.sales.filter((sale) => sale.sessionId === activeSession.id).length
    : state.sales.length;

  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: string;
    badge?: string | number;
    badgeTone?: 'open' | 'closed' | 'neutral';
  }> = [
    { id: 'pos', label: 'Caixa', icon: 'point_of_sale' },
    {
      id: 'sales',
      label: 'Vendas',
      icon: 'history',
      badge: sessionSalesCount > 0 ? sessionSalesCount : undefined,
      badgeTone: 'neutral',
    },
    {
      id: 'report',
      label: 'Fechamento',
      icon: 'assessment',
      badge: activeSession ? 'Aberto' : 'Fechado',
      badgeTone: activeSession ? 'open' : 'closed',
    },
    { id: 'admin', label: 'Gestão', icon: 'tune' },
  ];

  const menuHtml = isInitialized
    ? `
      <div class="relative">
        <md-icon-button
          id="header-menu-toggle"
          aria-label="Abrir menu"
          aria-haspopup="menu"
          aria-expanded="false"
        >
          <span class="material-symbols-outlined text-[22px]">more_vert</span>
        </md-icon-button>

        <div id="header-menu-backdrop" class="fixed inset-0 z-40 hidden"></div>

        <div
          id="header-nav-menu"
          role="menu"
          class="absolute right-0 top-12 z-50 hidden w-60 rounded-2xl border border-outline-variant/70 bg-surface-container-high p-1.5 shadow-xl"
        >
          ${navItems
            .map((item) => {
              const active = state.activeTab === item.id;
              const badgeClass =
                item.badgeTone === 'open'
                  ? 'bg-primary-container text-on-primary-container'
                  : item.badgeTone === 'closed'
                    ? 'bg-surface-container-highest text-on-surface-variant'
                    : 'bg-secondary-container text-on-secondary-container';
              return `
                <button
                  type="button"
                  role="menuitem"
                  data-menu-tab="${item.id}"
                  class="flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-sm font-semibold transition-colors ${
                    active
                      ? 'bg-primary-container text-on-primary-container'
                      : 'text-on-surface hover:bg-surface-container-highest'
                  }"
                >
                  <span class="flex items-center gap-2.5">
                    <span class="material-symbols-outlined text-[20px]">${item.icon}</span>
                    <span>${item.label}</span>
                  </span>
                  ${
                    item.badge !== undefined
                      ? `<span class="rounded-full px-2 py-0.5 text-[11px] font-bold ${badgeClass}">
                          ${item.badge}
                        </span>`
                      : ''
                  }
                </button>
              `;
            })
            .join('')}
        </div>
      </div>
    `
    : '';

  headerEl.innerHTML = `
    <div class="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-3 sm:px-5">
      ${leftContent}

      <div class="flex shrink-0 items-center gap-0.5">
        <span
          class="mr-1 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
            state.isOnline
              ? 'bg-primary-container/60 text-on-primary-container'
              : 'bg-error-container text-on-error-container'
          }"
          title="${state.isOnline ? 'Online' : 'Modo Offline'}"
        >
          <span class="h-1.5 w-1.5 rounded-full ${state.isOnline ? 'bg-primary' : 'bg-error'}"></span>
          <span>${state.isOnline ? 'Online' : 'Offline'}</span>
        </span>

        <md-icon-button id="header-theme-toggle" aria-label="Alternar tema claro/escuro">
          <span class="material-symbols-outlined text-[20px]">
            ${isDark ? 'light_mode' : 'dark_mode'}
          </span>
        </md-icon-button>

        ${menuHtml}
      </div>
    </div>
  `;

  headerEl.querySelector<HTMLElement>('#header-back-btn')?.addEventListener('click', () => {
    controller.setActiveTab('pos');
  });

  headerEl.querySelector<HTMLElement>('#header-theme-toggle')?.addEventListener('click', () => {
    void controller.toggleColorMode();
  });

  if (menuKeydownHandler) {
    window.removeEventListener('keydown', menuKeydownHandler);
    menuKeydownHandler = null;
  }

  const menuToggle = headerEl.querySelector<HTMLElement>('#header-menu-toggle');
  const menuEl = headerEl.querySelector<HTMLElement>('#header-nav-menu');
  const backdropEl = headerEl.querySelector<HTMLElement>('#header-menu-backdrop');

  if (menuToggle && menuEl && backdropEl) {
    const closeMenu = (): void => {
      menuEl.classList.add('hidden');
      backdropEl.classList.add('hidden');
      menuToggle.setAttribute('aria-expanded', 'false');
    };

    const toggleMenu = (): void => {
      const willOpen = menuEl.classList.contains('hidden');
      menuEl.classList.toggle('hidden', !willOpen);
      backdropEl.classList.toggle('hidden', !willOpen);
      menuToggle.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
    };

    menuToggle.addEventListener('click', (event) => {
      event.stopPropagation();
      toggleMenu();
    });

    backdropEl.addEventListener('click', closeMenu);

    menuEl.querySelectorAll<HTMLButtonElement>('[data-menu-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const tab = btn.dataset.menuTab as AppTab;
        closeMenu();
        controller.setActiveTab(tab);
      });
    });

    menuKeydownHandler = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && !menuEl.classList.contains('hidden')) {
        closeMenu();
      }
    };
    window.addEventListener('keydown', menuKeydownHandler);
  }
}

function renderBanners(bannersEl: HTMLElement, state: UIState, controller: UIController): void {
  const parts: string[] = [];

  if (state.isMemoryFallback) {
    parts.push(`
      <div class="flex items-center gap-2 rounded-2xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
        <span class="material-symbols-outlined text-[18px]">warning</span>
        <span>Armazenamento local restrito: operando em memória RAM temporária.</span>
      </div>
    `);
  }

  if (state.updateAvailable) {
    parts.push(`
      <div class="flex items-center justify-between gap-2 rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container">
        <span>Nova versão do Caixa disponível.</span>
        <md-filled-tonal-button id="sw-update-btn">Atualizar</md-filled-tonal-button>
      </div>
    `);
  }

  bannersEl.innerHTML = parts.length > 0 ? `<div class="space-y-2 pb-3">${parts.join('')}</div>` : '';
  bannersEl.querySelector<HTMLElement>('#sw-update-btn')?.addEventListener('click', () => {
    void controller.applySwUpdate();
  });
}

function renderToast(toastEl: HTMLElement, state: UIState): void {
  if (!state.toast) {
    toastEl.innerHTML = '';
    return;
  }

  const toneClasses =
    state.toast.tone === 'error'
      ? 'bg-error-container text-on-error-container'
      : 'bg-inverse-surface text-inverse-on-surface';

  toastEl.innerHTML = `
    <div class="pointer-events-auto mx-auto max-w-sm rounded-2xl px-4 py-2.5 text-center text-xs font-semibold shadow-lg ${toneClasses}">
      ${escapeHtml(state.toast.text)}
    </div>
  `;
}

function renderPendingImportDialog(
  dialogEl: HTMLElement,
  state: UIState,
  controller: UIController,
): void {
  const payload = state.pendingImport;
  if (!payload) {
    dialogEl.innerHTML = '';
    return;
  }

  dialogEl.innerHTML = `
    <md-dialog id="pending-import-dialog">
      <div slot="headline">Importar Evento Recebido?</div>
      <div slot="content" class="space-y-3">
        <p class="text-sm text-on-surface-variant">
          Este link/arquivo irá substituir a configuração e o catálogo de produtos atuais:
        </p>
        <div class="flex items-center gap-3 rounded-2xl bg-surface-container-low p-3">
          <span class="h-8 w-8 shrink-0 rounded-full" style="background:${escapeHtml(payload.config.themeColor)}"></span>
          <div class="min-w-0">
            <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(payload.config.eventName)}</p>
            <p class="truncate text-xs text-on-surface-variant">
              ${escapeHtml(payload.config.organizationName)} • ${payload.products.length} produtos
            </p>
          </div>
        </div>
      </div>
      <div slot="actions">
        <md-text-button id="pending-import-cancel">Cancelar</md-text-button>
        <md-filled-button id="pending-import-confirm">Importar</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = dialogEl.querySelector<MdDialogElement>('#pending-import-dialog');
  dialogEl.querySelector<HTMLElement>('#pending-import-cancel')?.addEventListener('click', () => {
    dialog?.close();
    controller.cancelPendingImport();
  });
  dialogEl.querySelector<HTMLElement>('#pending-import-confirm')?.addEventListener('click', async () => {
    dialog?.close();
    await controller.confirmPendingImport();
  });
  dialog?.show();
}

function renderPendingClosureImportDialog(
  dialogEl: HTMLElement,
  state: UIState,
  controller: UIController,
  onConfirmed: () => void,
): void {
  const payload = state.pendingClosureImport;
  if (!payload) {
    dialogEl.innerHTML = '';
    return;
  }

  const { session } = payload;
  const shiftTitle =
    session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;
  const diffInfo = formatCashDifferenceLabel(session.cashDifferenceCents);
  const alreadyIncluded = state.consolidatedClosures.some((entry) => entry.id === session.id);

  dialogEl.innerHTML = `
    <md-dialog id="pending-closure-import-dialog">
      <div slot="headline">Somar Fechamento Recebido?</div>
      <div slot="content" class="space-y-3">
        <p class="text-sm text-on-surface-variant">
          Este link contém o fechamento de caixa abaixo para consolidar com os demais:
        </p>
        <div class="space-y-1 rounded-2xl bg-surface-container-low p-3">
          <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(shiftTitle)}</p>
          <p class="text-xs text-on-surface-variant">
            ${escapeHtml(payload.eventName)} • ${escapeHtml(payload.organizationName)}
          </p>
          ${
            session.operatorName
              ? `<p class="text-xs text-on-surface-variant">Responsável: ${escapeHtml(session.operatorName)}</p>`
              : ''
          }
          <p class="pt-1 text-xs font-semibold text-on-surface">
            Vendas: ${formatCentsToBRL(session.summary.totalRevenueCents)} (${session.summary.totalOrders} ped.) •
            Contado: ${formatCentsToBRL(session.countedCashCents)} (${escapeHtml(diffInfo.label)})
          </p>
        </div>
        ${
          alreadyIncluded
            ? `<p class="rounded-2xl bg-secondary-container px-3 py-2 text-xs font-semibold text-on-secondary-container">
                Este fechamento já foi somado anteriormente na consolidação.
              </p>`
            : ''
        }
      </div>
      <div slot="actions">
        <md-text-button id="pending-closure-cancel">Cancelar</md-text-button>
        <md-filled-button id="pending-closure-confirm">
          ${alreadyIncluded ? 'Ver Consolidação' : 'Somar na Consolidação'}
        </md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = dialogEl.querySelector<MdDialogElement>('#pending-closure-import-dialog');
  dialogEl.querySelector<HTMLElement>('#pending-closure-cancel')?.addEventListener('click', () => {
    dialog?.close();
    controller.cancelPendingClosureImport();
  });
  dialogEl
    .querySelector<HTMLElement>('#pending-closure-confirm')
    ?.addEventListener('click', async () => {
      dialog?.close();
      onConfirmed();
      await controller.confirmPendingClosureImport();
    });
  dialog?.show();
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) {
    return;
  }

  root.innerHTML = `
    <div class="flex min-h-[100dvh] flex-col bg-surface text-on-surface">
      <header
        id="app-header"
        class="sticky top-0 z-30 border-b border-outline-variant/50 bg-surface/95 backdrop-blur-md"
      ></header>

      <main class="mx-auto w-full max-w-6xl flex-1 px-3 pt-3 pb-6 sm:px-5">
        <div id="app-banners"></div>
        <div id="app-main"></div>
      </main>

      <div
        id="app-toast"
        class="pointer-events-none fixed top-16 left-3 right-3 z-50"
      ></div>
      <div id="app-payment-dialog"></div>
      <div id="app-import-dialog"></div>
      <div id="app-closure-import-dialog"></div>
      <div id="app-session-dialog"></div>
    </div>
  `;

  const headerEl = root.querySelector<HTMLElement>('#app-header')!;
  const bannersEl = root.querySelector<HTMLElement>('#app-banners')!;
  const mainEl = root.querySelector<HTMLElement>('#app-main')!;
  const toastEl = root.querySelector<HTMLElement>('#app-toast')!;
  const paymentDialogEl = root.querySelector<HTMLElement>('#app-payment-dialog')!;
  const importDialogEl = root.querySelector<HTMLElement>('#app-import-dialog')!;
  const closureImportDialogEl = root.querySelector<HTMLElement>('#app-closure-import-dialog')!;
  const sessionDialogEl = root.querySelector<HTMLElement>('#app-session-dialog')!;

  let controller!: UIController;
  const repository = new IndexedDBRepository({
    onFallback() {
      controller?.notifyMemoryFallback();
    },
  });
  const pwaManager = new PWAManager(window);
  controller = new UIController(repository, pwaManager);

  const onboardingWizard = new OnboardingWizard();
  const salesView = new SalesView();
  const reportView = new ReportView();
  const adminView = new AdminView();

  registerAppSW({
    onNeedRefresh(applyUpdate) {
      controller.setUpdateAvailable(applyUpdate);
    },
  });

  let prevState: UIState | null = null;

  controller.subscribe((state) => {
    if (!state.ready) {
      mainEl.innerHTML = `
        <div class="flex flex-col items-center justify-center py-20 text-on-surface-variant">
          <md-linear-progress indeterminate class="mb-3 w-40"></md-linear-progress>
          <p class="text-sm font-medium">Carregando caixa...</p>
        </div>
      `;
      return;
    }

    if (
      !prevState ||
      prevState.config !== state.config ||
      prevState.isOnline !== state.isOnline ||
      prevState.activeTab !== state.activeTab ||
      prevState.sales.length !== state.sales.length ||
      prevState.sessions !== state.sessions
    ) {
      renderHeader(headerEl, state, controller);
    }

    if (
      !prevState ||
      prevState.isMemoryFallback !== state.isMemoryFallback ||
      prevState.updateAvailable !== state.updateAvailable
    ) {
      renderBanners(bannersEl, state, controller);
    }

    if (!prevState || prevState.toast !== state.toast) {
      renderToast(toastEl, state);
    }

    if (!prevState || prevState.pendingImport !== state.pendingImport) {
      renderPendingImportDialog(importDialogEl, state, controller);
    }

    if (!prevState || prevState.pendingClosureImport !== state.pendingClosureImport) {
      renderPendingClosureImportDialog(closureImportDialogEl, state, controller, () => {
        reportView.setSubTab('consolidate');
      });
    }

    const shouldRenderMain =
      !prevState ||
      !prevState.ready ||
      prevState.config !== state.config ||
      prevState.activeTab !== state.activeTab ||
      prevState.products !== state.products ||
      prevState.sales !== state.sales ||
      prevState.sessions !== state.sessions ||
      prevState.consolidatedClosures !== state.consolidatedClosures ||
      prevState.cart !== state.cart ||
      prevState.selectedCategory !== state.selectedCategory ||
      prevState.adminUnlocked !== state.adminUnlocked ||
      prevState.canInstallPwa !== state.canInstallPwa;

    if (
      prevState?.activeTab === 'admin' &&
      (state.activeTab !== 'admin' || !state.config?.initialized)
    ) {
      adminView.revertThemePreview(state.config);
    }

    if (shouldRenderMain) {
      if (!state.config?.initialized) {
        onboardingWizard.render(mainEl, state, controller);
      } else if (state.activeTab === 'pos') {
        renderPosView(
          mainEl,
          state,
          controller,
          () => {
            openPaymentDialog(paymentDialogEl, controller);
          },
          () => {
            openOpenCashSessionDialog(sessionDialogEl, controller, () => {
              if (controller.getCartTotals().totalItems > 0) {
                openPaymentDialog(paymentDialogEl, controller);
              }
            });
          },
        );
      } else if (state.activeTab === 'sales') {
        salesView.render(mainEl, state, controller);
      } else if (state.activeTab === 'report') {
        reportView.render(mainEl, state, controller, sessionDialogEl);
      } else {
        adminView.render(mainEl, state, controller);
      }
    }

    prevState = state;
  });

  void controller.init();
}

bootstrap();
