import '@material/web/button/filled-button.js';
import '@material/web/button/filled-tonal-button.js';
import '@material/web/button/outlined-button.js';
import '@material/web/button/text-button.js';
import '@material/web/dialog/dialog.js';
import '@material/web/iconbutton/icon-button.js';
import '@material/web/progress/linear-progress.js';
import '@material/web/switch/switch.js';
import '@material/web/textfield/outlined-text-field.js';

import type { AppTab } from './domain/types';
import { PWAManager } from './infrastructure/pwa/pwa-manager';
import { registerAppSW } from './infrastructure/pwa/register-pwa';
import { IndexedDBRepository } from './infrastructure/storage/indexeddb-repository';
import './style.css';
import { AdminView } from './ui/components/admin-view';
import { OnboardingWizard } from './ui/components/onboarding-wizard';
import { openPaymentDialog } from './ui/components/payment-dialog';
import { renderPosView } from './ui/components/pos-view';
import { renderReportView } from './ui/components/report-view';
import { escapeHtml, UIController, type UIState } from './ui/store/ui-controller';

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

function renderHeader(headerEl: HTMLElement, state: UIState, controller: UIController): void {
  const config = state.config;
  const isDark =
    config?.colorMode === 'dark' || document.documentElement.dataset.colorMode === 'dark';

  headerEl.innerHTML = `
    <div class="mx-auto flex h-14 max-w-2xl items-center justify-between gap-2 px-3">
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
            ${escapeHtml(config?.initialized ? config.eventName : 'Caixa da Cantina')}
          </p>
          <p class="truncate text-[11px] leading-tight text-on-surface-variant">
            ${escapeHtml(config?.initialized ? config.organizationName : 'PDV Offline-First')}
          </p>
        </div>
      </div>

      <div class="flex shrink-0 items-center gap-1">
        <span
          class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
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
      </div>
    </div>
  `;

  headerEl.querySelector<HTMLElement>('#header-theme-toggle')?.addEventListener('click', () => {
    void controller.toggleColorMode();
  });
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

function renderBottomNav(navEl: HTMLElement, state: UIState, controller: UIController): void {
  if (!state.config?.initialized) {
    navEl.innerHTML = '';
    navEl.classList.add('hidden');
    return;
  }

  navEl.classList.remove('hidden');
  const tabs: Array<{ id: AppTab; label: string; icon: string }> = [
    { id: 'pos', label: 'Caixa', icon: 'point_of_sale' },
    { id: 'report', label: 'Fechamento', icon: 'assessment' },
    { id: 'admin', label: 'Gestão', icon: 'tune' },
  ];

  const buttons = tabs
    .map((tab) => {
      const active = state.activeTab === tab.id;
      return `
        <button
          type="button"
          data-nav-tab="${tab.id}"
          class="flex flex-1 flex-col items-center justify-center gap-0.5 py-2 transition-colors ${
            active ? 'text-primary' : 'text-on-surface-variant'
          }"
        >
          <span
            class="flex h-7 w-14 items-center justify-center rounded-full transition-colors ${
              active ? 'bg-primary-container text-on-primary-container' : ''
            }"
          >
            <span class="material-symbols-outlined text-[20px]">${tab.icon}</span>
          </span>
          <span class="text-[11px] font-semibold">${tab.label}</span>
        </button>
      `;
    })
    .join('');

  navEl.innerHTML = `<div class="mx-auto flex h-16 max-w-2xl items-center">${buttons}</div>`;

  navEl.querySelectorAll<HTMLButtonElement>('[data-nav-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.navTab as AppTab;
      controller.setActiveTab(tab);
    });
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

      <main class="mx-auto w-full max-w-2xl flex-1 px-3 pt-3 pb-24">
        <div id="app-banners"></div>
        <div id="app-main"></div>
      </main>

      <nav
        id="app-nav"
        class="pb-safe fixed bottom-0 left-0 right-0 z-30 hidden border-t border-outline-variant/60 bg-surface-container/95 backdrop-blur-md"
      ></nav>

      <div
        id="app-toast"
        class="pointer-events-none fixed top-16 left-3 right-3 z-50"
      ></div>
      <div id="app-payment-dialog"></div>
      <div id="app-import-dialog"></div>
    </div>
  `;

  const headerEl = root.querySelector<HTMLElement>('#app-header')!;
  const bannersEl = root.querySelector<HTMLElement>('#app-banners')!;
  const mainEl = root.querySelector<HTMLElement>('#app-main')!;
  const navEl = root.querySelector<HTMLElement>('#app-nav')!;
  const toastEl = root.querySelector<HTMLElement>('#app-toast')!;
  const paymentDialogEl = root.querySelector<HTMLElement>('#app-payment-dialog')!;
  const importDialogEl = root.querySelector<HTMLElement>('#app-import-dialog')!;

  let controller!: UIController;
  const repository = new IndexedDBRepository({
    onFallback() {
      controller?.notifyMemoryFallback();
    },
  });
  const pwaManager = new PWAManager(window);
  controller = new UIController(repository, pwaManager);

  const onboardingWizard = new OnboardingWizard();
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
      prevState.isOnline !== state.isOnline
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

    if (
      !prevState ||
      prevState.activeTab !== state.activeTab ||
      prevState.config?.initialized !== state.config?.initialized
    ) {
      renderBottomNav(navEl, state, controller);
    }

    if (!prevState || prevState.toast !== state.toast) {
      renderToast(toastEl, state);
    }

    if (!prevState || prevState.pendingImport !== state.pendingImport) {
      renderPendingImportDialog(importDialogEl, state, controller);
    }

    const shouldRenderMain =
      !prevState ||
      !prevState.ready ||
      prevState.config !== state.config ||
      prevState.activeTab !== state.activeTab ||
      prevState.products !== state.products ||
      prevState.sales !== state.sales ||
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
        renderPosView(mainEl, state, controller, () => {
          openPaymentDialog(paymentDialogEl, controller);
        });
      } else if (state.activeTab === 'report') {
        renderReportView(mainEl, state, controller);
      } else {
        adminView.render(mainEl, state, controller);
      }
    }

    prevState = state;
  });

  void controller.init();
}

bootstrap();
