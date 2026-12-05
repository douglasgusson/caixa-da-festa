import { formatCentsToBRL, formatCentsToInput, parseBRLInputToCents } from '../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  resolveEnabledPaymentMethods,
  THEME_PRESETS,
  type AppConfig,
  type PaymentMethod,
  type Product,
  type SharePayload,
} from '../../domain/types';
import { applyM3Theme, processLogoImage } from '../../infrastructure/theme/m3-theme-manager';
import { escapeHtml, type UIController, type UIState } from '../store/ui-controller';

type AdminSection = 'products' | 'event' | 'share';

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

type MdTextFieldElement = HTMLElement & {
  value: string;
};

type MdSwitchElement = HTMLElement & {
  selected: boolean;
};

/**
 * Stateful Admin View preserving active sub-tab and form drafts across store updates.
 */
export class AdminView {
  private activeSection: AdminSection = 'event';
  private importPreview: SharePayload | null = null;
  private importError = '';
  private previewThemeColor: string | null = null;
  private previewLogoDataUrl: string | null | undefined = undefined;

  revertThemePreview(config?: AppConfig): void {
    this.previewLogoDataUrl = undefined;
    if (this.previewThemeColor === null) {
      return;
    }
    this.previewThemeColor = null;
    if (config) {
      applyM3Theme(config.themeColor, config.colorMode);
    }
  }

  render(container: HTMLElement, state: UIState, controller: UIController): void {
    const config = state.config;
    if (!config) {
      return;
    }

    if (config.adminPin && !state.adminUnlocked) {
      this.revertThemePreview(config);
      this.renderPinGate(container, controller);
      return;
    }

    const sectionTabs: Array<{ id: AdminSection; label: string; icon: string }> = [
      { id: 'event', label: 'Geral', icon: 'settings' },
      { id: 'products', label: 'Produtos', icon: 'inventory_2' },
      { id: 'share', label: 'Compartilhar', icon: 'share' },
    ];

    const tabsHtml = sectionTabs
      .map((tab) => {
        const active = tab.id === this.activeSection;
        return `
          <button
            type="button"
            data-admin-section="${tab.id}"
            class="flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition-colors ${active
            ? 'bg-primary text-on-primary shadow-sm'
            : 'bg-surface-container-low text-on-surface-variant'
          }"
          >
            <span class="material-symbols-outlined text-[18px]">${tab.icon}</span>
            <span class="truncate">${tab.label}</span>
          </button>
        `;
      })
      .join('');

    container.innerHTML = `
      <div class="flex flex-col gap-4 pb-8">
        <div class="flex items-center justify-between gap-2">
          <div class="flex flex-1 gap-1.5 rounded-2xl bg-surface-container p-1">
            ${tabsHtml}
          </div>
          ${config.adminPin
        ? `<md-icon-button id="admin-lock-btn" aria-label="Bloquear gestão">
                  <span class="material-symbols-outlined">lock</span>
                </md-icon-button>`
        : ''
      }
        </div>

        <div id="admin-section-body"></div>
      </div>

      <div id="admin-dialog-host"></div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-admin-section]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextSection = btn.dataset.adminSection as AdminSection;
        if (nextSection !== 'event') {
          this.revertThemePreview(controller.getState().config);
        }
        this.activeSection = nextSection;
        this.render(container, controller.getState(), controller);
      });
    });

    container.querySelector<HTMLElement>('#admin-lock-btn')?.addEventListener('click', () => {
      this.revertThemePreview(controller.getState().config);
      controller.lockAdmin();
    });

    const body = container.querySelector<HTMLElement>('#admin-section-body');
    const dialogHost = container.querySelector<HTMLElement>('#admin-dialog-host');
    if (!body || !dialogHost) {
      return;
    }

    if (this.activeSection === 'products') {
      this.renderProductsSection(body, dialogHost, state, controller);
    } else if (this.activeSection === 'event') {
      this.renderEventSection(body, dialogHost, state, controller);
    } else {
      this.renderShareSection(body, controller);
    }
  }

  private renderPinGate(container: HTMLElement, controller: UIController): void {
    container.innerHTML = `
      <div class="mx-auto mt-4 flex max-w-sm flex-col gap-4 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-6 text-center">
        <div class="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <span class="material-symbols-outlined text-3xl">lock</span>
        </div>
        <div>
          <h2 class="text-lg font-bold text-on-surface">Área de Gestão</h2>
          <p class="mt-1 text-sm text-on-surface-variant">
            Digite o PIN de 4 dígitos para gerenciar produtos, tema e exportação.
          </p>
        </div>

        <md-outlined-text-field
          id="admin-pin-input"
          label="PIN administrativo"
          type="password"
          inputmode="numeric"
          maxlength="4"
        ></md-outlined-text-field>

        <p id="admin-pin-error" class="hidden text-xs font-semibold text-error">
          PIN incorreto. Tente novamente.
        </p>

        <md-filled-button id="admin-pin-submit">Desbloquear</md-filled-button>
      </div>
    `;

    const pinInput = container.querySelector<MdTextFieldElement>('#admin-pin-input');
    const errorEl = container.querySelector<HTMLElement>('#admin-pin-error');
    const submitBtn = container.querySelector<HTMLElement>('#admin-pin-submit');

    const tryUnlock = (): void => {
      const pin = pinInput?.value ?? '';
      if (!controller.unlockAdmin(pin)) {
        errorEl?.classList.remove('hidden');
      }
    };

    submitBtn?.addEventListener('click', tryUnlock);
    pinInput?.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        tryUnlock();
      }
    });
  }

  private renderProductsSection(
    body: HTMLElement,
    dialogHost: HTMLElement,
    state: UIState,
    controller: UIController,
  ): void {
    const productRows =
      state.products.length === 0
        ? `<div class="rounded-3xl bg-surface-container-low p-6 text-center text-sm text-on-surface-variant">
            Nenhum produto cadastrado ainda.
          </div>`
        : state.products
          .map(
            (product) => `
                <div class="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-low p-3">
                  <div class="flex min-w-0 items-center gap-3">
                    <span class="text-2xl">${escapeHtml(product.emoji || '🛍️')}</span>
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-on-surface ${product.soldOut ? 'line-through opacity-60' : ''}">
                        ${escapeHtml(product.name)}
                      </p>
                      <p class="text-xs text-on-surface-variant">
                        ${formatCentsToBRL(product.priceCents)} • ${escapeHtml(product.category)}
                      </p>
                    </div>
                  </div>

                  <div class="flex shrink-0 items-center gap-1">
                    <label class="flex items-center gap-1.5 pr-1 text-[11px] font-medium text-on-surface-variant">
                      <span>Esgotado</span>
                      <md-switch
                        data-toggle-soldout="${escapeHtml(product.id)}"
                        ${product.soldOut ? 'selected' : ''}
                        aria-label="Marcar ${escapeHtml(product.name)} como esgotado"
                      ></md-switch>
                    </label>
                    <md-icon-button
                      data-edit-product="${escapeHtml(product.id)}"
                      aria-label="Editar ${escapeHtml(product.name)}"
                    >
                      <span class="material-symbols-outlined text-[20px]">edit</span>
                    </md-icon-button>
                    <md-icon-button
                      data-delete-product="${escapeHtml(product.id)}"
                      aria-label="Excluir ${escapeHtml(product.name)}"
                    >
                      <span class="material-symbols-outlined text-[20px] text-error">delete</span>
                    </md-icon-button>
                  </div>
                </div>
              `,
          )
          .join('');

    body.innerHTML = `
      <div class="flex flex-col gap-3">
        <div class="flex items-center justify-between">
          <p class="text-sm font-semibold text-on-surface-variant">
            ${state.products.length} ${state.products.length === 1 ? 'produto' : 'produtos'}
          </p>
          <md-filled-button id="admin-add-product-btn">
            <span slot="icon" class="material-symbols-outlined text-[18px]">add</span>
            Novo Produto
          </md-filled-button>
        </div>

        <div class="grid grid-cols-1 gap-2.5 md:grid-cols-2">
          ${productRows}
        </div>
      </div>
    `;

    body.querySelector<HTMLElement>('#admin-add-product-btn')?.addEventListener('click', () => {
      this.openProductModal(dialogHost, state, controller, undefined);
    });

    body.querySelectorAll<MdSwitchElement>('[data-toggle-soldout]').forEach((sw) => {
      sw.addEventListener('change', () => {
        const id = sw.dataset.toggleSoldout;
        if (id) {
          void controller.toggleProductSoldOut(id);
        }
      });
    });

    body.querySelectorAll<HTMLElement>('[data-edit-product]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.editProduct;
        const product = state.products.find((p) => p.id === id);
        if (product) {
          this.openProductModal(dialogHost, state, controller, product);
        }
      });
    });

    body.querySelectorAll<HTMLElement>('[data-delete-product]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.dataset.deleteProduct;
        if (id) {
          void controller.removeProduct(id);
        }
      });
    });
  }

  private openProductModal(
    dialogHost: HTMLElement,
    state: UIState,
    controller: UIController,
    existing?: Product,
  ): void {
    const defaultCategory = existing?.category ?? state.config?.categories[0] ?? 'Geral';
    const categoriesHint = (state.config?.categories ?? []).join(', ');

    dialogHost.innerHTML = `
      <md-dialog id="admin-product-dialog">
        <div slot="headline">${existing ? 'Editar Produto' : 'Novo Produto'}</div>
        <div slot="content" class="flex flex-col gap-3">
          <md-outlined-text-field
            id="prod-name-input"
            label="Nome do produto"
            value="${escapeHtml(existing?.name ?? '')}"
          ></md-outlined-text-field>

          <div class="grid grid-cols-2 gap-2.5">
            <md-outlined-text-field
              id="prod-price-input"
              label="Preço (R$)"
              inputmode="decimal"
              value="${existing ? escapeHtml(formatCentsToInput(existing.priceCents)) : ''}"
            ></md-outlined-text-field>

            <md-outlined-text-field
              id="prod-emoji-input"
              label="Emoji (opcional)"
              value="${escapeHtml(existing?.emoji ?? '🍽️')}"
            ></md-outlined-text-field>
          </div>

          <md-outlined-text-field
            id="prod-category-input"
            label="Categoria"
            supporting-text="Existentes: ${escapeHtml(categoriesHint)}"
            value="${escapeHtml(defaultCategory)}"
          ></md-outlined-text-field>

          <label class="flex items-center justify-between rounded-2xl bg-surface-container-low px-3 py-2 text-sm text-on-surface">
            <span>Produto esgotado</span>
            <md-switch id="prod-soldout-switch" ${existing?.soldOut ? 'selected' : ''}></md-switch>
          </label>

          <p id="prod-form-error" class="hidden text-xs font-semibold text-error"></p>
        </div>
        <div slot="actions">
          <md-text-button id="prod-cancel-btn">Cancelar</md-text-button>
          <md-filled-button id="prod-save-btn">Salvar</md-filled-button>
        </div>
      </md-dialog>
    `;

    const dialog = dialogHost.querySelector<MdDialogElement>('#admin-product-dialog');
    const nameEl = dialogHost.querySelector<MdTextFieldElement>('#prod-name-input');
    const priceEl = dialogHost.querySelector<MdTextFieldElement>('#prod-price-input');
    const emojiEl = dialogHost.querySelector<MdTextFieldElement>('#prod-emoji-input');
    const catEl = dialogHost.querySelector<MdTextFieldElement>('#prod-category-input');
    const soldOutEl = dialogHost.querySelector<MdSwitchElement>('#prod-soldout-switch');
    const errEl = dialogHost.querySelector<HTMLElement>('#prod-form-error');

    dialogHost.querySelector<HTMLElement>('#prod-cancel-btn')?.addEventListener('click', () => {
      dialog?.close();
    });

    dialogHost.querySelector<HTMLElement>('#prod-save-btn')?.addEventListener('click', async () => {
      const priceCents = parseBRLInputToCents(priceEl?.value ?? '');
      const errors = await controller.saveProduct({
        id: existing?.id,
        order: existing?.order,
        name: nameEl?.value ?? '',
        priceCents: priceCents ?? 0,
        category: catEl?.value ?? '',
        emoji: emojiEl?.value ?? '',
        soldOut: Boolean(soldOutEl?.selected),
      });

      if (errors.length > 0) {
        if (errEl) {
          errEl.textContent = errors.join(' ');
          errEl.classList.remove('hidden');
        }
        return;
      }
      dialog?.close();
    });

    dialog?.addEventListener('closed', () => {
      dialogHost.innerHTML = '';
    });

    dialog?.show();
  }

  private renderEventSection(
    body: HTMLElement,
    dialogHost: HTMLElement,
    state: UIState,
    controller: UIController,
  ): void {
    const config = state.config;
    if (!config) {
      return;
    }

    let selectedHex = this.previewThemeColor ?? config.themeColor;
    let logoDataUrl =
      this.previewLogoDataUrl === undefined ? config.logoDataUrl : (this.previewLogoDataUrl ?? undefined);
    const enabledMethodsSet = new Set<PaymentMethod>(resolveEnabledPaymentMethods(config));
    const isPreviewActive = selectedHex.toLowerCase() !== config.themeColor.toLowerCase();
    const isLogoPreviewActive = logoDataUrl !== config.logoDataUrl;

    const paymentSwitchesHtml = PAYMENT_METHODS.map(
      (method) => `
        <label class="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm text-on-surface">
          <span class="flex items-center gap-2 font-medium">
            <span class="material-symbols-outlined text-[20px] text-on-surface-variant">${PAYMENT_ICONS[method]}</span>
            <span>${PAYMENT_METHOD_LABELS[method]}</span>
          </span>
          <md-switch
            data-cfg-payment="${method}"
            ${enabledMethodsSet.has(method) ? 'selected' : ''}
            aria-label="Habilitar ${PAYMENT_METHOD_LABELS[method]}"
          ></md-switch>
        </label>
      `,
    ).join('');

    if (this.previewThemeColor !== null) {
      applyM3Theme(selectedHex, config.colorMode);
    }

    const activePresetClass =
      'flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors border-primary bg-primary-container text-on-primary-container';
    const inactivePresetClass =
      'flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors border-outline-variant bg-surface-container-low text-on-surface';

    const presetsHtml = THEME_PRESETS.map((preset) => {
      const isSelected = selectedHex.toLowerCase() === preset.hex.toLowerCase();
      return `
        <button
          type="button"
          data-preset-hex="${preset.hex}"
          title="${escapeHtml(preset.name)}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
          class="${isSelected ? activePresetClass : inactivePresetClass}"
        >
          <span class="h-3.5 w-3.5 rounded-full" style="background:${preset.hex}"></span>
          <span>${escapeHtml(preset.name)}</span>
        </button>
      `;
    }).join('');

    body.innerHTML = `
      <div class="flex w-full flex-col gap-4 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
          <md-outlined-text-field
            id="cfg-org-input"
            label="Igreja ou Instituição"
            value="${escapeHtml(config.organizationName)}"
          ></md-outlined-text-field>

          <md-outlined-text-field
            id="cfg-event-input"
            label="Nome do Evento"
            value="${escapeHtml(config.eventName)}"
          ></md-outlined-text-field>

          <md-outlined-text-field
            id="cfg-categories-input"
            label="Categorias (separadas por vírgula)"
            value="${escapeHtml(config.categories.join(', '))}"
          ></md-outlined-text-field>

          <md-outlined-text-field
            id="cfg-pin-input"
            label="PIN administrativo (4 dígitos, vazio remove)"
            inputmode="numeric"
            maxlength="4"
            value="${escapeHtml(config.adminPin ?? '')}"
          ></md-outlined-text-field>
        </div>

        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Cor do Tema (Material Design 3)
          </p>
          <div class="mb-2.5 flex flex-wrap gap-1.5" id="cfg-presets-wrap">
            ${presetsHtml}
          </div>
          <label class="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm">
            <span>Cor personalizada</span>
            <input id="cfg-color-picker" type="color" value="${escapeHtml(selectedHex)}" class="h-8 w-12 cursor-pointer rounded border-0 bg-transparent" />
          </label>
          <div
            id="cfg-theme-preview-bar"
            class="${isPreviewActive ? 'mt-2 flex items-center justify-between rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container' : 'hidden'}"
          >
            <span>Pré-visualização não salva</span>
            <button
              type="button"
              id="cfg-theme-restore-btn"
              class="font-bold text-primary underline"
            >
              Restaurar cor salva
            </button>
          </div>
        </div>

        <div>
          <div class="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant p-3">
            <div class="flex items-center gap-3">
              <div id="cfg-logo-thumb-wrap">
                ${logoDataUrl
        ? `<img id="cfg-logo-preview" src="${escapeHtml(logoDataUrl)}" alt="Logo" class="h-11 w-11 rounded-xl object-cover" />`
        : `<div id="cfg-logo-placeholder" class="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container-highest text-on-surface-variant">
                    <span class="material-symbols-outlined">image</span>
                  </div>`
      }
              </div>
              <div>
                <p class="text-sm font-semibold text-on-surface">Logo do Evento</p>
                <p class="text-xs text-on-surface-variant">Redimensionada para 256×256 WebP</p>
              </div>
            </div>
            <div class="flex items-center gap-1">
              <label class="cursor-pointer rounded-full bg-secondary-container px-3 py-1.5 text-xs font-semibold text-on-secondary-container">
                Enviar
                <input id="cfg-logo-file" type="file" accept="image/*" class="hidden" />
              </label>
              <md-icon-button
                id="cfg-logo-remove"
                aria-label="Remover logo"
                class="${logoDataUrl ? '' : 'hidden'}"
              >
                <span class="material-symbols-outlined text-[18px]">close</span>
              </md-icon-button>
            </div>
          </div>
          <div
            id="cfg-logo-preview-bar"
            class="${isLogoPreviewActive ? 'mt-2 flex items-center justify-between rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container' : 'hidden'}"
          >
            <span>Logo não salva</span>
            <button
              type="button"
              id="cfg-logo-restore-btn"
              class="font-bold text-primary underline"
            >
              Restaurar logo salva
            </button>
          </div>
        </div>

        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Meios de Pagamento Habilitados
          </p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            ${paymentSwitchesHtml}
          </div>
        </div>

        <p id="cfg-error" class="hidden text-xs font-semibold text-error"></p>

        <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <md-filled-button id="cfg-save-btn">Salvar Alterações</md-filled-button>

          ${state.canInstallPwa
          ? `<md-filled-tonal-button id="cfg-install-pwa-btn">
                  <span slot="icon" class="material-symbols-outlined text-[18px]">install_mobile</span>
                  Instalar App no Aparelho
                </md-filled-tonal-button>`
          : ''
        }

          <md-text-button id="cfg-reset-all-btn">
            <span slot="icon" class="material-symbols-outlined text-[18px] text-error">warning</span>
            <span class="text-error">Apagar Todos os Dados</span>
          </md-text-button>
        </div>
      </div>
    `;

    const colorPicker = body.querySelector<HTMLInputElement>('#cfg-color-picker');
    const errEl = body.querySelector<HTMLElement>('#cfg-error');
    const presetBtns = body.querySelectorAll<HTMLButtonElement>('[data-preset-hex]');
    const previewBar = body.querySelector<HTMLElement>('#cfg-theme-preview-bar');
    const restoreBtn = body.querySelector<HTMLButtonElement>('#cfg-theme-restore-btn');

    const updatePresetHighlights = (): void => {
      presetBtns.forEach((btn) => {
        const isSelected =
          (btn.dataset.presetHex ?? '').toLowerCase() === selectedHex.toLowerCase();
        btn.className = isSelected ? activePresetClass : inactivePresetClass;
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    };

    const applyPreview = (hex: string): void => {
      selectedHex = hex;
      const matchesSaved = selectedHex.toLowerCase() === config.themeColor.toLowerCase();
      this.previewThemeColor = matchesSaved ? null : selectedHex;

      const currentColorMode = controller.getState().config?.colorMode ?? config.colorMode;
      applyM3Theme(selectedHex, currentColorMode);

      if (colorPicker) {
        colorPicker.value = selectedHex;
      }
      if (previewBar) {
        previewBar.className = matchesSaved
          ? 'hidden'
          : 'mt-2 flex items-center justify-between rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container';
      }
      updatePresetHighlights();
    };

    presetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        applyPreview(btn.dataset.presetHex ?? selectedHex);
      });
    });

    colorPicker?.addEventListener('input', () => {
      applyPreview(colorPicker.value);
    });

    restoreBtn?.addEventListener('click', () => {
      applyPreview(config.themeColor);
    });

    const logoThumbWrap = body.querySelector<HTMLElement>('#cfg-logo-thumb-wrap');
    const logoRemoveBtn = body.querySelector<HTMLElement>('#cfg-logo-remove');
    const logoPreviewBar = body.querySelector<HTMLElement>('#cfg-logo-preview-bar');
    const logoRestoreBtn = body.querySelector<HTMLButtonElement>('#cfg-logo-restore-btn');
    const logoFileInput = body.querySelector<HTMLInputElement>('#cfg-logo-file');

    const updateLogoPreviewUI = (): void => {
      if (logoThumbWrap) {
        logoThumbWrap.innerHTML = logoDataUrl
          ? `<img id="cfg-logo-preview" src="${escapeHtml(logoDataUrl)}" alt="Logo" class="h-11 w-11 rounded-xl object-cover" />`
          : `<div id="cfg-logo-placeholder" class="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container-highest text-on-surface-variant">
              <span class="material-symbols-outlined">image</span>
            </div>`;
      }
      if (logoRemoveBtn) {
        logoRemoveBtn.classList.toggle('hidden', !logoDataUrl);
      }
      if (logoPreviewBar) {
        const changed = logoDataUrl !== config.logoDataUrl;
        logoPreviewBar.className = changed
          ? 'mt-2 flex items-center justify-between rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container'
          : 'hidden';
      }
    };

    logoFileInput?.addEventListener('change', async () => {
      const file = logoFileInput.files?.[0];
      if (!file) {
        return;
      }
      try {
        logoDataUrl = await processLogoImage(file);
        this.previewLogoDataUrl = logoDataUrl === config.logoDataUrl ? undefined : logoDataUrl;
        updateLogoPreviewUI();
      } catch {
        controller.showToast('Não foi possível processar a imagem.', 'error');
      } finally {
        logoFileInput.value = '';
      }
    });

    logoRemoveBtn?.addEventListener('click', () => {
      logoDataUrl = undefined;
      this.previewLogoDataUrl = config.logoDataUrl === undefined ? undefined : null;
      updateLogoPreviewUI();
    });

    logoRestoreBtn?.addEventListener('click', () => {
      logoDataUrl = config.logoDataUrl;
      this.previewLogoDataUrl = undefined;
      updateLogoPreviewUI();
    });

    body.querySelectorAll<MdSwitchElement>('[data-cfg-payment]').forEach((sw) => {
      sw.addEventListener('change', () => {
        const method = sw.dataset.cfgPayment as PaymentMethod;
        if (!sw.selected) {
          if (enabledMethodsSet.size <= 1 && enabledMethodsSet.has(method)) {
            sw.selected = true;
            controller.showToast('Mantenha pelo menos um meio de pagamento habilitado.', 'error');
            return;
          }
          enabledMethodsSet.delete(method);
        } else {
          enabledMethodsSet.add(method);
        }
      });
    });

    body.querySelector<HTMLElement>('#cfg-save-btn')?.addEventListener('click', async () => {
      const org = body.querySelector<MdTextFieldElement>('#cfg-org-input')?.value ?? '';
      const event = body.querySelector<MdTextFieldElement>('#cfg-event-input')?.value ?? '';
      const catsRaw = body.querySelector<MdTextFieldElement>('#cfg-categories-input')?.value ?? '';
      const pin = body.querySelector<MdTextFieldElement>('#cfg-pin-input')?.value.trim() ?? '';

      const categories = catsRaw
        .split(',')
        .map((c) => c.trim())
        .filter(Boolean);

      const enabledPaymentMethods = PAYMENT_METHODS.filter((method) =>
        enabledMethodsSet.has(method),
      );

      const errors = await controller.updateEventConfig({
        organizationName: org,
        eventName: event,
        themeColor: selectedHex,
        categories,
        adminPin: pin || undefined,
        logoDataUrl,
        enabledPaymentMethods,
      });

      if (errors.length === 0) {
        this.previewThemeColor = null;
        this.previewLogoDataUrl = undefined;
      } else if (errEl) {
        errEl.textContent = errors.join(' ');
        errEl.classList.remove('hidden');
      }
    });

    body.querySelector<HTMLElement>('#cfg-install-pwa-btn')?.addEventListener('click', () => {
      void controller.promptInstallPwa();
    });

    body.querySelector<HTMLElement>('#cfg-reset-all-btn')?.addEventListener('click', () => {
      dialogHost.innerHTML = `
        <md-dialog id="reset-all-dialog">
          <div slot="headline">Apagar todos os dados?</div>
          <div slot="content">
            <p class="text-sm text-on-surface-variant">
              Isso removerá configurações, produtos e vendas deste aparelho e voltará ao guia inicial.
            </p>
          </div>
          <div slot="actions">
            <md-text-button id="reset-cancel-btn">Cancelar</md-text-button>
            <md-filled-button id="reset-confirm-btn">Apagar Tudo</md-filled-button>
          </div>
        </md-dialog>
      `;
      const dialog = dialogHost.querySelector<MdDialogElement>('#reset-all-dialog');
      dialogHost.querySelector<HTMLElement>('#reset-cancel-btn')?.addEventListener('click', () => {
        dialog?.close();
      });
      dialogHost.querySelector<HTMLElement>('#reset-confirm-btn')?.addEventListener('click', async () => {
        dialog?.close();
        await controller.resetAll();
      });
      dialog?.addEventListener('closed', () => {
        dialogHost.innerHTML = '';
      });
      dialog?.show();
    });
  }

  private renderShareSection(body: HTMLElement, controller: UIController): void {
    const previewHtml = this.importPreview
      ? `
        <div class="rounded-2xl border border-primary/40 bg-primary-container/30 p-3 text-sm">
          <p class="font-bold text-on-surface">${escapeHtml(this.importPreview.config.eventName)}</p>
          <p class="text-xs text-on-surface-variant">
            ${escapeHtml(this.importPreview.config.organizationName)} • ${this.importPreview.products.length} produtos
          </p>
          <div class="mt-2.5 flex gap-2">
            <md-filled-button id="share-apply-import-btn">Aplicar Importação</md-filled-button>
            <md-text-button id="share-cancel-import-btn">Cancelar</md-text-button>
          </div>
        </div>
      `
      : '';

    body.innerHTML = `
      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section class="flex flex-col gap-2.5 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h3 class="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Enviar para Voluntários
          </h3>
          <p class="text-xs text-on-surface-variant">
            O link comprimido compartilha nome, cores, categorias e catálogo. O arquivo .json também inclui a logo.
          </p>
          <md-filled-button id="share-copy-link-btn">
            <span slot="icon" class="material-symbols-outlined text-[18px]">link</span>
            Copiar Link de Importação
          </md-filled-button>
          <md-outlined-button id="share-export-json-btn">
            <span slot="icon" class="material-symbols-outlined text-[18px]">download</span>
            Exportar .json
          </md-outlined-button>
        </section>

        <section class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h3 class="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Importar Configuração
          </h3>

          <md-outlined-text-field
            id="share-import-text"
            label="Colar link (#import=...) ou JSON"
            type="textarea"
            rows="2"
          ></md-outlined-text-field>

          <div class="flex flex-wrap gap-2">
            <md-filled-tonal-button id="share-preview-text-btn">Pré-visualizar Link</md-filled-tonal-button>
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline px-4 py-2 text-sm font-medium text-primary">
              <span class="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Escolher .json</span>
              <input id="share-import-file" type="file" accept=".json,application/json" class="hidden" />
            </label>
          </div>

          ${this.importError ? `<p class="text-xs font-semibold text-error">${escapeHtml(this.importError)}</p>` : ''}
          ${previewHtml}
        </section>
      </div>
    `;

    body.querySelector<HTMLElement>('#share-copy-link-btn')?.addEventListener('click', () => {
      void controller.copyShareLink();
    });

    body.querySelector<HTMLElement>('#share-export-json-btn')?.addEventListener('click', () => {
      controller.exportJson();
    });

    body.querySelector<HTMLElement>('#share-preview-text-btn')?.addEventListener('click', () => {
      const raw = body.querySelector<MdTextFieldElement>('#share-import-text')?.value ?? '';
      try {
        this.importPreview = controller.parseImportText(raw);
        this.importError = '';
      } catch (err) {
        this.importPreview = null;
        this.importError = err instanceof Error ? err.message : 'Falha ao ler link/JSON.';
      }
      this.renderShareSection(body, controller);
    });

    body.querySelector<HTMLInputElement>('#share-import-file')?.addEventListener('change', async (ev) => {
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) {
        return;
      }
      try {
        const text = await file.text();
        this.importPreview = controller.parseImportText(text);
        this.importError = '';
      } catch (err) {
        this.importPreview = null;
        this.importError = err instanceof Error ? err.message : 'Arquivo .json inválido.';
      }
      this.renderShareSection(body, controller);
    });

    body.querySelector<HTMLElement>('#share-apply-import-btn')?.addEventListener('click', async () => {
      if (!this.importPreview) {
        return;
      }
      const payload = this.importPreview;
      this.importPreview = null;
      await controller.applyImportedPayload(payload);
    });

    body.querySelector<HTMLElement>('#share-cancel-import-btn')?.addEventListener('click', () => {
      this.importPreview = null;
      this.importError = '';
      this.renderShareSection(body, controller);
    });
  }
}
