import { formatCentsToBRL, parseBRLInputToCents } from '../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  THEME_PRESETS,
  type PaymentMethod,
  type Product,
  type SharePayload,
} from '../../domain/types';
import { applyM3Theme, processLogoImage } from '../../infrastructure/theme/m3-theme-manager';
import { escapeHtml, type UIController, type UIState } from '../store/ui-controller';

type OnboardingMode = 'menu' | 'create' | 'import';

type MdTextFieldElement = HTMLElement & {
  value: string;
};

type MdSwitchElement = HTMLElement & {
  selected: boolean;
};

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

interface DraftProduct {
  name: string;
  priceCents: number;
  category: string;
  emoji?: string;
  soldOut: boolean;
}

/**
 * First-access Onboarding Wizard offering 3 setup paths:
 * Create New Event (3 steps), Import from Link/JSON, or Load Sample Event.
 */
export class OnboardingWizard {
  private mode: OnboardingMode = 'menu';
  private step: 1 | 2 | 3 = 1;

  private organizationName = '';
  private eventName = '';
  private themeColor = THEME_PRESETS[0].hex;
  private categoriesText = 'Salgados, Bebidas, Doces, Fichas';
  private logoDataUrl: string | undefined = undefined;
  private enabledPaymentMethods = new Set<PaymentMethod>(PAYMENT_METHODS);
  private adminPin = '';
  private draftProducts: DraftProduct[] = [];
  private formError = '';

  private importPreview: SharePayload | null = null;
  private importError = '';

  render(container: HTMLElement, state: UIState, controller: UIController): void {
    if (this.mode === 'menu') {
      this.renderMenu(container, state, controller);
    } else if (this.mode === 'create') {
      this.renderCreateWizard(container, state, controller);
    } else {
      this.renderImportStep(container, state, controller);
    }
  }

  private renderMenu(container: HTMLElement, state: UIState, controller: UIController): void {
    container.innerHTML = `
      <div class="mx-auto flex max-w-lg flex-col gap-5 py-4">
        <div class="rounded-3xl bg-primary-container p-6 text-on-primary-container">
          <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-on-primary">
            <span class="material-symbols-outlined text-2xl">storefront</span>
          </div>
          <h1 class="text-2xl font-bold leading-tight">Bem-vindo ao Caixa da Cantina</h1>
          <p class="mt-1.5 text-sm opacity-90">
            Frente de caixa rápido, 100% offline e personalizável para festas paroquiais e eventos comunitários.
          </p>
        </div>

        <div class="flex flex-col gap-3">
          <button
            type="button"
            id="ob-create-btn"
            class="flex items-center gap-4 rounded-3xl border border-outline-variant bg-surface-container-low p-4 text-left transition-colors active:bg-surface-container"
          >
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-on-primary">
              <span class="material-symbols-outlined">add_business</span>
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-base font-bold text-on-surface">Criar Nova Festa</p>
              <p class="text-xs text-on-surface-variant">Personalize nome, cores, logo e itens iniciais</p>
            </div>
            <span class="material-symbols-outlined text-on-surface-variant">chevron_right</span>
          </button>

          <button
            type="button"
            id="ob-import-btn"
            class="flex items-center gap-4 rounded-3xl border border-outline-variant bg-surface-container-low p-4 text-left transition-colors active:bg-surface-container"
          >
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary-container text-on-secondary-container">
              <span class="material-symbols-outlined">qr_code_scanner</span>
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-base font-bold text-on-surface">Importar de Outro Aparelho</p>
              <p class="text-xs text-on-surface-variant">Cole um link #import= ou abra um arquivo .json</p>
            </div>
            <span class="material-symbols-outlined text-on-surface-variant">chevron_right</span>
          </button>

          <button
            type="button"
            id="ob-sample-btn"
            class="flex items-center gap-4 rounded-3xl border border-outline-variant bg-surface-container-low p-4 text-left transition-colors active:bg-surface-container"
          >
            <div class="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-tertiary-container text-on-tertiary-container">
              <span class="material-symbols-outlined">auto_awesome</span>
            </div>
            <div class="min-w-0 flex-1">
              <p class="text-base font-bold text-on-surface">Carregar Evento de Exemplo</p>
              <p class="text-xs text-on-surface-variant">Teste imediatamente com a Festa da Paróquia São José</p>
            </div>
            <span class="material-symbols-outlined text-on-surface-variant">chevron_right</span>
          </button>
        </div>

        ${
          state.canInstallPwa
            ? `<md-filled-tonal-button id="ob-install-btn">
                <span slot="icon" class="material-symbols-outlined text-[18px]">install_mobile</span>
                Instalar App neste Aparelho
              </md-filled-tonal-button>`
            : ''
        }
      </div>
    `;

    container.querySelector<HTMLElement>('#ob-create-btn')?.addEventListener('click', () => {
      this.mode = 'create';
      this.step = 1;
      this.formError = '';
      this.render(container, controller.getState(), controller);
    });

    container.querySelector<HTMLElement>('#ob-import-btn')?.addEventListener('click', () => {
      this.mode = 'import';
      this.importPreview = null;
      this.importError = '';
      this.render(container, controller.getState(), controller);
    });

    container.querySelector<HTMLElement>('#ob-sample-btn')?.addEventListener('click', () => {
      void controller.loadSampleEvent();
    });

    container.querySelector<HTMLElement>('#ob-install-btn')?.addEventListener('click', () => {
      void controller.promptInstallPwa();
    });
  }

  private renderCreateWizard(
    container: HTMLElement,
    state: UIState,
    controller: UIController,
  ): void {
    const progress = this.step / 3;
    let stepBody = '';

    if (this.step === 1) {
      const activeObPresetClass =
        'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors border-primary bg-primary-container text-on-primary-container';
      const inactiveObPresetClass =
        'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors border-outline-variant bg-surface-container-low text-on-surface';

      const presetsHtml = THEME_PRESETS.map((preset) => {
        const isSelected = this.themeColor.toLowerCase() === preset.hex.toLowerCase();
        return `
          <button
            type="button"
            data-ob-hex="${preset.hex}"
            aria-pressed="${isSelected ? 'true' : 'false'}"
            class="${isSelected ? activeObPresetClass : inactiveObPresetClass}"
          >
            <span class="h-3 w-3 rounded-full" style="background:${preset.hex}"></span>
            <span>${escapeHtml(preset.name)}</span>
          </button>
        `;
      }).join('');

      stepBody = `
        <h2 class="text-lg font-bold text-on-surface">1. Identidade e Tema</h2>
        <md-outlined-text-field
          id="ob-org-input"
          label="Igreja ou Instituição"
          placeholder="Ex: Paróquia São José"
          value="${escapeHtml(this.organizationName)}"
        ></md-outlined-text-field>

        <md-outlined-text-field
          id="ob-event-input"
          label="Nome do Evento"
          placeholder="Ex: Festa Junina 2026"
          value="${escapeHtml(this.eventName)}"
        ></md-outlined-text-field>

        <md-outlined-text-field
          id="ob-categories-input"
          label="Categorias (separadas por vírgula)"
          value="${escapeHtml(this.categoriesText)}"
        ></md-outlined-text-field>

        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Cor Principal
          </p>
          <div class="mb-2 flex flex-wrap gap-1.5">
            ${presetsHtml}
          </div>
          <label class="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm">
            <span>Cor personalizada</span>
            <input id="ob-color-picker" type="color" value="${escapeHtml(this.themeColor)}" class="h-8 w-12 cursor-pointer border-0 bg-transparent" />
          </label>
        </div>

        <div class="flex items-center justify-between rounded-2xl border border-outline-variant p-3">
          <div class="flex items-center gap-2.5">
            ${
              this.logoDataUrl
                ? `<img src="${escapeHtml(this.logoDataUrl)}" alt="Logo" class="h-10 w-10 rounded-xl object-cover" />`
                : `<span class="material-symbols-outlined text-on-surface-variant">image</span>`
            }
            <span class="text-sm font-medium text-on-surface">Logo (opcional)</span>
          </div>
          <label class="cursor-pointer rounded-full bg-secondary-container px-3 py-1.5 text-xs font-semibold text-on-secondary-container">
            Escolher Imagem
            <input id="ob-logo-file" type="file" accept="image/*" class="hidden" />
          </label>
        </div>
      `;
    } else if (this.step === 2) {
      const paymentSwitchesHtml = PAYMENT_METHODS.map(
        (method) => `
          <label class="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm text-on-surface">
            <span class="flex items-center gap-2 font-medium">
              <span class="material-symbols-outlined text-[20px] text-on-surface-variant">${PAYMENT_ICONS[method]}</span>
              <span>${PAYMENT_METHOD_LABELS[method]}</span>
            </span>
            <md-switch
              data-ob-payment="${method}"
              ${this.enabledPaymentMethods.has(method) ? 'selected' : ''}
              aria-label="Habilitar ${PAYMENT_METHOD_LABELS[method]}"
            ></md-switch>
          </label>
        `,
      ).join('');

      stepBody = `
        <h2 class="text-lg font-bold text-on-surface">2. Pagamentos e Segurança</h2>
        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Meios de Pagamento Aceitos
          </p>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-2">
            ${paymentSwitchesHtml}
          </div>
        </div>
        <div class="pt-1">
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            PIN Administrativo (Opcional)
          </p>
          <p class="mb-2 text-xs text-on-surface-variant">
            Protege a Gestão de Produtos e o botão Zerar Vendas. Deixe em branco se não precisar.
          </p>
          <md-outlined-text-field
            id="ob-pin-input"
            label="PIN de 4 dígitos (opcional)"
            inputmode="numeric"
            maxlength="4"
            value="${escapeHtml(this.adminPin)}"
          ></md-outlined-text-field>
        </div>
      `;
    } else {
      const categories = this.getCategories();
      const draftListHtml =
        this.draftProducts.length === 0
          ? `<p class="rounded-2xl bg-surface-container p-3 text-center text-xs text-on-surface-variant">
              Nenhum item adicionado ainda. Você também pode cadastrar depois na aba Gestão.
            </p>`
          : this.draftProducts
              .map(
                (item, idx) => `
                  <div class="flex items-center justify-between rounded-2xl bg-surface-container px-3 py-2">
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-on-surface">
                        ${escapeHtml(item.emoji || '🍽️')} ${escapeHtml(item.name)}
                      </p>
                      <p class="text-xs text-on-surface-variant">
                        ${formatCentsToBRL(item.priceCents)} • ${escapeHtml(item.category)}
                      </p>
                    </div>
                    <md-icon-button data-ob-remove-prod="${idx}" aria-label="Remover item">
                      <span class="material-symbols-outlined text-[18px] text-error">close</span>
                    </md-icon-button>
                  </div>
                `,
              )
              .join('');

      stepBody = `
        <h2 class="text-lg font-bold text-on-surface">3. Itens Iniciais</h2>
        <div class="grid grid-cols-2 gap-2">
          <md-outlined-text-field id="ob-prod-name" label="Nome do item" class="col-span-2"></md-outlined-text-field>
          <md-outlined-text-field id="ob-prod-price" label="Preço (R$)" inputmode="decimal"></md-outlined-text-field>
          <md-outlined-text-field id="ob-prod-emoji" label="Emoji" value="🥟"></md-outlined-text-field>
          <md-outlined-text-field
            id="ob-prod-cat"
            label="Categoria"
            class="col-span-2"
            value="${escapeHtml(categories[0] ?? 'Geral')}"
          ></md-outlined-text-field>
        </div>
        <md-filled-tonal-button id="ob-add-prod-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">add</span>
          Adicionar Item
        </md-filled-tonal-button>

        <div class="max-h-44 space-y-1.5 overflow-y-auto">
          ${draftListHtml}
        </div>
      `;
    }

    container.innerHTML = `
      <div class="mx-auto flex max-w-lg flex-col gap-4 py-2">
        <div class="flex items-center justify-between">
          <md-text-button id="ob-back-btn">Voltar</md-text-button>
          <span class="text-xs font-semibold text-on-surface-variant">Etapa ${this.step} de 3</span>
        </div>

        <md-linear-progress value="${progress}"></md-linear-progress>

        <div class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          ${stepBody}
          ${this.formError ? `<p class="text-xs font-semibold text-error">${escapeHtml(this.formError)}</p>` : ''}
        </div>

        <div class="flex justify-end gap-2">
          ${
            this.step < 3
              ? `<md-filled-button id="ob-next-btn">Continuar</md-filled-button>`
              : `<md-filled-button id="ob-finish-btn">Concluir Configuração</md-filled-button>`
          }
        </div>
      </div>
    `;

    this.bindCreateWizardEvents(container, state, controller);
  }

  private bindCreateWizardEvents(
    container: HTMLElement,
    state: UIState,
    controller: UIController,
  ): void {
    const syncStep1Fields = (): void => {
      const org = container.querySelector<MdTextFieldElement>('#ob-org-input')?.value;
      const ev = container.querySelector<MdTextFieldElement>('#ob-event-input')?.value;
      const cats = container.querySelector<MdTextFieldElement>('#ob-categories-input')?.value;
      if (org !== undefined) this.organizationName = org;
      if (ev !== undefined) this.eventName = ev;
      if (cats !== undefined) this.categoriesText = cats;
    };

    const syncStep2Fields = (): void => {
      const pin = container.querySelector<MdTextFieldElement>('#ob-pin-input')?.value;
      if (pin !== undefined) this.adminPin = pin.trim();
    };

    const activeObPresetClass =
      'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors border-primary bg-primary-container text-on-primary-container';
    const inactiveObPresetClass =
      'flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium transition-colors border-outline-variant bg-surface-container-low text-on-surface';

    const obPresetBtns = container.querySelectorAll<HTMLButtonElement>('[data-ob-hex]');
    const obColorPicker = container.querySelector<HTMLInputElement>('#ob-color-picker');

    const updateObPresetHighlights = (): void => {
      obPresetBtns.forEach((btn) => {
        const isSelected =
          (btn.dataset.obHex ?? '').toLowerCase() === this.themeColor.toLowerCase();
        btn.className = isSelected ? activeObPresetClass : inactiveObPresetClass;
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    };

    obPresetBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        this.themeColor = btn.dataset.obHex ?? this.themeColor;
        if (obColorPicker) {
          obColorPicker.value = this.themeColor;
        }
        updateObPresetHighlights();
        applyM3Theme(this.themeColor, state.config?.colorMode ?? 'light');
      });
    });

    obColorPicker?.addEventListener('input', (ev) => {
      this.themeColor = (ev.target as HTMLInputElement).value;
      updateObPresetHighlights();
      applyM3Theme(this.themeColor, state.config?.colorMode ?? 'light');
    });

    container.querySelector<HTMLInputElement>('#ob-logo-file')?.addEventListener('change', async (ev) => {
      syncStep1Fields();
      const file = (ev.target as HTMLInputElement).files?.[0];
      if (!file) {
        return;
      }
      try {
        this.logoDataUrl = await processLogoImage(file);
        this.render(container, controller.getState(), controller);
      } catch {
        this.formError = 'Não foi possível processar a imagem.';
        this.render(container, controller.getState(), controller);
      }
    });

    container.querySelectorAll<MdSwitchElement>('[data-ob-payment]').forEach((sw) => {
      sw.addEventListener('change', () => {
        const method = sw.dataset.obPayment as PaymentMethod;
        if (!sw.selected) {
          if (this.enabledPaymentMethods.size <= 1 && this.enabledPaymentMethods.has(method)) {
            sw.selected = true;
            controller.showToast('Mantenha pelo menos um meio de pagamento habilitado.', 'error');
            return;
          }
          this.enabledPaymentMethods.delete(method);
        } else {
          this.enabledPaymentMethods.add(method);
        }
      });
    });

    container.querySelector<HTMLElement>('#ob-back-btn')?.addEventListener('click', () => {
      if (this.step === 1) {
        syncStep1Fields();
        this.mode = 'menu';
      } else if (this.step === 2) {
        syncStep2Fields();
        this.step = 1;
      } else {
        this.step = 2;
      }
      this.formError = '';
      this.render(container, controller.getState(), controller);
    });

    container.querySelector<HTMLElement>('#ob-next-btn')?.addEventListener('click', () => {
      if (this.step === 1) {
        syncStep1Fields();
        if (!this.organizationName.trim() || !this.eventName.trim()) {
          this.formError = 'Informe o nome da instituição e do evento.';
          this.render(container, controller.getState(), controller);
          return;
        }
        if (this.getCategories().length === 0) {
          this.formError = 'Informe pelo menos uma categoria.';
          this.render(container, controller.getState(), controller);
          return;
        }
        this.formError = '';
        this.step = 2;
        this.render(container, controller.getState(), controller);
      } else if (this.step === 2) {
        syncStep2Fields();
        if (this.adminPin && !/^\d{4}$/.test(this.adminPin)) {
          this.formError = 'O PIN deve conter exatamente 4 dígitos numéricos.';
          this.render(container, controller.getState(), controller);
          return;
        }
        this.formError = '';
        this.step = 3;
        this.render(container, controller.getState(), controller);
      }
    });

    container.querySelector<HTMLElement>('#ob-add-prod-btn')?.addEventListener('click', () => {
      const name = container.querySelector<MdTextFieldElement>('#ob-prod-name')?.value.trim() ?? '';
      const priceRaw = container.querySelector<MdTextFieldElement>('#ob-prod-price')?.value ?? '';
      const emoji = container.querySelector<MdTextFieldElement>('#ob-prod-emoji')?.value.trim() ?? '';
      const category = container.querySelector<MdTextFieldElement>('#ob-prod-cat')?.value.trim() ?? '';
      const priceCents = parseBRLInputToCents(priceRaw);

      if (!name || !priceCents || priceCents <= 0 || !category) {
        this.formError = 'Preencha nome, preço válido e categoria para adicionar o item.';
        this.render(container, controller.getState(), controller);
        return;
      }

      this.draftProducts.push({
        name,
        priceCents,
        category,
        emoji: emoji || undefined,
        soldOut: false,
      });
      this.formError = '';
      this.render(container, controller.getState(), controller);
    });

    container.querySelectorAll<HTMLElement>('[data-ob-remove-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.dataset.obRemoveProd ?? '-1', 10);
        if (idx >= 0) {
          this.draftProducts.splice(idx, 1);
          this.render(container, controller.getState(), controller);
        }
      });
    });

    container.querySelector<HTMLElement>('#ob-finish-btn')?.addEventListener('click', async () => {
      const categories = Array.from(
        new Set([...this.getCategories(), ...this.draftProducts.map((p) => p.category)]),
      );
      const enabledPaymentMethods = PAYMENT_METHODS.filter((method) =>
        this.enabledPaymentMethods.has(method),
      );
      const errors = await controller.completeOnboarding(
        {
          organizationName: this.organizationName,
          eventName: this.eventName,
          themeColor: this.themeColor,
          categories,
          adminPin: this.adminPin || undefined,
          logoDataUrl: this.logoDataUrl,
          enabledPaymentMethods,
        },
        this.draftProducts as Array<Omit<Product, 'id' | 'order'>>,
      );
      if (errors.length > 0) {
        this.formError = errors.join(' ');
        this.render(container, controller.getState(), controller);
      }
    });
  }

  private renderImportStep(
    container: HTMLElement,
    _state: UIState,
    controller: UIController,
  ): void {
    const previewHtml = this.importPreview
      ? `
        <div class="rounded-2xl border border-primary/40 bg-primary-container/30 p-4">
          <div class="flex items-center gap-3">
            <span class="h-8 w-8 shrink-0 rounded-full" style="background:${escapeHtml(this.importPreview.config.themeColor)}"></span>
            <div class="min-w-0">
              <p class="truncate font-bold text-on-surface">${escapeHtml(this.importPreview.config.eventName)}</p>
              <p class="truncate text-xs text-on-surface-variant">
                ${escapeHtml(this.importPreview.config.organizationName)} • ${this.importPreview.products.length} produtos
              </p>
            </div>
          </div>
          <div class="mt-3 flex justify-end gap-2">
            <md-filled-button id="ob-confirm-import-btn">Confirmar e Abrir Caixa</md-filled-button>
          </div>
        </div>
      `
      : '';

    container.innerHTML = `
      <div class="mx-auto flex max-w-lg flex-col gap-4 py-2">
        <div class="flex items-center justify-between">
          <md-text-button id="ob-import-back-btn">Voltar</md-text-button>
          <span class="text-xs font-semibold text-on-surface-variant">Importar Catálogo</span>
        </div>

        <div class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="text-lg font-bold text-on-surface">Importar de Outro Aparelho</h2>
          <p class="text-xs text-on-surface-variant">
            Cole o link compartilhado (#import=...) ou selecione o arquivo .json exportado pela organização.
          </p>

          <md-outlined-text-field
            id="ob-import-input"
            label="Link #import= ou conteúdo JSON"
            type="textarea"
            rows="3"
          ></md-outlined-text-field>

          <div class="flex flex-wrap gap-2">
            <md-filled-tonal-button id="ob-import-parse-btn">Ler Link</md-filled-tonal-button>
            <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline px-4 py-2 text-sm font-medium text-primary">
              <span class="material-symbols-outlined text-[18px]">upload_file</span>
              <span>Abrir .json</span>
              <input id="ob-import-file" type="file" accept=".json,application/json" class="hidden" />
            </label>
          </div>

          ${this.importError ? `<p class="text-xs font-semibold text-error">${escapeHtml(this.importError)}</p>` : ''}
          ${previewHtml}
        </div>
      </div>
    `;

    container.querySelector<HTMLElement>('#ob-import-back-btn')?.addEventListener('click', () => {
      this.mode = 'menu';
      this.importPreview = null;
      this.importError = '';
      this.render(container, controller.getState(), controller);
    });

    container.querySelector<HTMLElement>('#ob-import-parse-btn')?.addEventListener('click', () => {
      const raw = container.querySelector<MdTextFieldElement>('#ob-import-input')?.value ?? '';
      try {
        this.importPreview = controller.parseImportText(raw);
        this.importError = '';
      } catch (err) {
        this.importPreview = null;
        this.importError = err instanceof Error ? err.message : 'Link inválido.';
      }
      this.render(container, controller.getState(), controller);
    });

    container.querySelector<HTMLInputElement>('#ob-import-file')?.addEventListener('change', async (ev) => {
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
      this.render(container, controller.getState(), controller);
    });

    container.querySelector<HTMLElement>('#ob-confirm-import-btn')?.addEventListener('click', async () => {
      if (!this.importPreview) {
        return;
      }
      await controller.applyImportedPayload(this.importPreview);
    });
  }

  private getCategories(): string[] {
    return Array.from(
      new Set(
        this.categoriesText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
      ),
    );
  }
}
