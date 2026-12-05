import { calculateChangeCents, suggestCashAmountsCents } from '../../domain/cart';
import {
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../domain/currency';
import { buildSaleSummaryReport } from '../../domain/report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  resolveEnabledPaymentMethods,
  type PaymentMethod,
} from '../../domain/types';
import { escapeHtml, type UIController } from '../store/ui-controller';

type MdDialogElement = HTMLElement & {
  open: boolean;
  show: () => void;
  close: () => void;
};

type MdTextFieldElement = HTMLElement & {
  value: string;
  focus: () => void;
};

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

/**
 * Opens the Material Design 3 payment modal inside `container` for the active cart.
 */
export function openPaymentDialog(container: HTMLElement, controller: UIController): void {
  const state = controller.getState();
  const { totalCents, totalItems } = controller.getCartTotals();
  if (totalItems === 0) {
    return;
  }

  const enabledMethods = resolveEnabledPaymentMethods(state.config);
  const quickCashAmounts = suggestCashAmountsCents(totalCents);
  const existingFiadoDebtors = buildSaleSummaryReport(state.sales)
    .fiadoDebtors.map((d) => d.debtorName)
    .filter((name) => name !== 'Não informado')
    .slice(0, 6);

  let selectedMethod: PaymentMethod = enabledMethods[0];
  let amountPaidText = formatCentsToInput(totalCents);
  let selectedQuickKey: string | null = 'exact';
  let debtorName = '';
  let itemsExpanded = false;
  let submitting = false;

  const isCompactGrid = enabledMethods.length >= 3 && enabledMethods.length !== 4;
  const gridColsClass =
    enabledMethods.length === 1
      ? 'grid-cols-1'
      : isCompactGrid
        ? 'grid-cols-3'
        : 'grid-cols-2';

  const activeMethodClass = isCompactGrid
    ? 'flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-semibold transition-colors border-primary bg-primary-container text-on-primary-container shadow-xs'
    : 'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors border-primary bg-primary-container text-on-primary-container shadow-xs';

  const inactiveMethodClass = isCompactGrid
    ? 'flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-semibold transition-colors border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container'
    : 'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container';

  const activeQuickClass =
    'rounded-full border border-primary bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary-container transition-colors';
  const inactiveQuickClass =
    'rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors';

  const methodButtons = enabledMethods
    .map((method) => {
      const active = method === selectedMethod;
      return `
        <button
          type="button"
          data-method="${method}"
          aria-pressed="${active ? 'true' : 'false'}"
          class="${active ? activeMethodClass : inactiveMethodClass}"
        >
          <span class="material-symbols-outlined text-[20px]">${PAYMENT_ICONS[method]}</span>
          <span>${PAYMENT_METHOD_LABELS[method]}</span>
        </button>
      `;
    })
    .join('');

  const quickChips = quickCashAmounts
    .map((cents) => {
      const key = String(cents);
      return `
        <button
          type="button"
          data-quick-cash="${cents}"
          data-quick-key="${key}"
          aria-pressed="false"
          class="${inactiveQuickClass}"
        >
          ${formatCentsCompactBRL(cents)}
        </button>
      `;
    })
    .join('');

  const itemsPreview = state.cart
    .map(
      (item) =>
        `<div class="flex justify-between text-xs text-on-surface-variant">
          <span class="truncate pr-2">${item.quantity}x ${escapeHtml(item.name)}</span>
          <span class="shrink-0 font-medium">${formatCentsToBRL(item.priceCents * item.quantity)}</span>
        </div>`,
    )
    .join('');

  const fiadoSuggestionsHtml =
    existingFiadoDebtors.length > 0
      ? `
        <div>
          <p class="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Nomes já registrados
          </p>
          <div class="flex flex-wrap gap-1.5">
            ${existingFiadoDebtors
              .map(
                (name) => `
                  <button
                    type="button"
                    data-fiado-suggestion="${escapeHtml(name)}"
                    class="rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 text-xs font-medium text-on-surface active:bg-primary-container"
                  >
                    ${escapeHtml(name)}
                  </button>
                `,
              )
              .join('')}
          </div>
        </div>
      `
      : '';

  container.innerHTML = `
    <md-dialog id="payment-md-dialog">
      <div slot="headline" class="flex items-center justify-between gap-2 text-lg font-bold text-on-surface">
        <span>Finalizar Venda</span>
        <span class="shrink-0 rounded-full bg-primary-container px-3 py-0.5 text-sm font-bold text-on-primary-container">
          ${formatCentsToBRL(totalCents)}
        </span>
      </div>

      <div slot="content" class="flex flex-col gap-3.5">
        <div class="rounded-2xl bg-surface-container-low">
          <button
            type="button"
            id="payment-items-toggle"
            aria-expanded="false"
            class="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-on-surface-variant"
          >
            <span>${totalItems} ${totalItems === 1 ? 'item' : 'itens'} no pedido</span>
            <span class="inline-flex items-center gap-1 text-primary">
              <span id="payment-items-toggle-label">Ver itens</span>
              <span id="payment-items-chevron" class="material-symbols-outlined text-[18px] transition-transform">expand_more</span>
            </span>
          </button>
          <div
            id="payment-items-list"
            class="hidden max-h-32 space-y-1 overflow-y-auto border-t border-outline-variant/40 px-3 py-2"
          >
            ${itemsPreview}
          </div>
        </div>

        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Forma de Pagamento
          </p>
          <div class="grid ${gridColsClass} gap-2">
            ${methodButtons}
          </div>
        </div>

        <div id="cash-section" class="${selectedMethod === 'cash' ? 'flex flex-col gap-3' : 'hidden'}">
          <div>
            <p class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Atalhos de Valor Recebido
            </p>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-quick-cash="${totalCents}"
                data-quick-key="exact"
                aria-pressed="true"
                class="${activeQuickClass}"
              >
                Exato
              </button>
              ${quickChips}
            </div>
          </div>

          <md-outlined-text-field
            id="cash-received-input"
            label="Valor recebido (R$)"
            inputmode="decimal"
            value="${escapeHtml(amountPaidText)}"
          ></md-outlined-text-field>

          <div
            id="cash-change-banner"
            class="flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant"
          >
            <span>Valor exato</span><span>Sem troco</span>
          </div>
        </div>

        <div id="fiado-section" class="${selectedMethod === 'fiado' ? 'flex flex-col gap-2.5' : 'hidden'}">
          <md-outlined-text-field
            id="fiado-debtor-input"
            label="Nome de quem ficou devendo"
            placeholder="Ex: João da Silva"
            value="${escapeHtml(debtorName)}"
            supporting-text="Obrigatório para registrar venda fiado"
          ></md-outlined-text-field>
          ${fiadoSuggestionsHtml}
        </div>
      </div>

      <div slot="actions" class="flex items-center justify-end gap-2">
        <md-text-button id="payment-cancel-btn">Cancelar</md-text-button>
        <md-filled-button id="payment-confirm-btn">
          Confirmar • ${formatCentsToBRL(totalCents)}
        </md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = container.querySelector<MdDialogElement>('#payment-md-dialog');
  const confirmBtn = container.querySelector<HTMLElement & { disabled: boolean }>('#payment-confirm-btn');
  const cancelBtn = container.querySelector<HTMLElement>('#payment-cancel-btn');
  const cashInput = container.querySelector<MdTextFieldElement>('#cash-received-input');
  const cashBanner = container.querySelector<HTMLElement>('#cash-change-banner');
  const fiadoInput = container.querySelector<MdTextFieldElement>('#fiado-debtor-input');
  const itemsToggle = container.querySelector<HTMLButtonElement>('#payment-items-toggle');
  const itemsToggleLabel = container.querySelector<HTMLElement>('#payment-items-toggle-label');
  const itemsChevron = container.querySelector<HTMLElement>('#payment-items-chevron');
  const itemsList = container.querySelector<HTMLElement>('#payment-items-list');
  const methodBtns = container.querySelectorAll<HTMLButtonElement>('[data-method]');
  const cashSection = container.querySelector<HTMLElement>('#cash-section');
  const fiadoSection = container.querySelector<HTMLElement>('#fiado-section');
  const quickBtns = container.querySelectorAll<HTMLButtonElement>('[data-quick-cash]');

  const updatePaymentFeedback = (): void => {
    const parsed = parseBRLInputToCents(amountPaidText);
    const calc = calculateChangeCents(totalCents, parsed ?? 0);

    if (cashBanner) {
      if (parsed === null) {
        cashBanner.className =
          'flex items-center justify-between rounded-2xl bg-error-container px-4 py-3 text-sm font-bold text-on-error-container';
        cashBanner.innerHTML = '<span>Informe o valor recebido</span><span class="text-base">—</span>';
      } else if (!calc.sufficient) {
        cashBanner.className =
          'flex items-center justify-between rounded-2xl bg-error-container px-4 py-3 text-sm font-bold text-on-error-container';
        cashBanner.innerHTML = `<span>Faltam</span><span class="text-lg font-extrabold">${formatCentsToBRL(calc.missingCents)}</span>`;
      } else if (calc.changeCents > 0) {
        cashBanner.className =
          'flex items-center justify-between rounded-2xl bg-primary-container px-4 py-3 text-on-primary-container';
        cashBanner.innerHTML = `<span class="text-sm font-bold uppercase tracking-wide">Troco</span><span class="text-xl font-extrabold">${formatCentsToBRL(calc.changeCents)}</span>`;
      } else {
        cashBanner.className =
          'flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant';
        cashBanner.innerHTML = '<span>Valor exato</span><span>Sem troco</span>';
      }
    }

    if (confirmBtn) {
      const cashInvalid = selectedMethod === 'cash' && (parsed === null || !calc.sufficient);
      const fiadoInvalid = selectedMethod === 'fiado' && debtorName.trim().length === 0;
      confirmBtn.disabled = submitting || cashInvalid || fiadoInvalid;
      confirmBtn.textContent =
        selectedMethod === 'fiado'
          ? 'Registrar Fiado'
          : `Confirmar • ${formatCentsToBRL(totalCents)}`;
    }
  };

  const updateQuickChipHighlights = (): void => {
    quickBtns.forEach((btn) => {
      const isSelected = (btn.dataset.quickKey ?? null) === selectedQuickKey;
      btn.className = isSelected ? activeQuickClass : inactiveQuickClass;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
  };

  const submitSale = async (): Promise<void> => {
    if (submitting || confirmBtn?.disabled) {
      return;
    }
    submitting = true;
    updatePaymentFeedback();
    const paid =
      selectedMethod === 'cash' ? (parseBRLInputToCents(amountPaidText) ?? totalCents) : undefined;
    const debtor = selectedMethod === 'fiado' ? debtorName : undefined;
    const ok = await controller.checkoutSale(selectedMethod, paid, debtor);
    submitting = false;
    if (ok) {
      dialog?.close();
    } else {
      updatePaymentFeedback();
    }
  };

  itemsToggle?.addEventListener('click', () => {
    itemsExpanded = !itemsExpanded;
    itemsToggle.setAttribute('aria-expanded', itemsExpanded ? 'true' : 'false');
    itemsList?.classList.toggle('hidden', !itemsExpanded);
    if (itemsToggleLabel) {
      itemsToggleLabel.textContent = itemsExpanded ? 'Ocultar itens' : 'Ver itens';
    }
    if (itemsChevron) {
      itemsChevron.style.transform = itemsExpanded ? 'rotate(180deg)' : '';
    }
  });

  methodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMethod = btn.dataset.method as PaymentMethod;
      methodBtns.forEach((candidate) => {
        const active = candidate.dataset.method === selectedMethod;
        candidate.className = active ? activeMethodClass : inactiveMethodClass;
        candidate.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      if (cashSection) {
        cashSection.className = selectedMethod === 'cash' ? 'flex flex-col gap-3' : 'hidden';
      }
      if (fiadoSection) {
        fiadoSection.className = selectedMethod === 'fiado' ? 'flex flex-col gap-2.5' : 'hidden';
      }
      updatePaymentFeedback();
      if (selectedMethod === 'fiado') {
        requestAnimationFrame(() => fiadoInput?.focus());
      }
    });
  });

  quickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cents = Number.parseInt(btn.dataset.quickCash ?? '0', 10);
      selectedQuickKey = btn.dataset.quickKey ?? null;
      amountPaidText = formatCentsToInput(cents);
      if (cashInput) {
        cashInput.value = amountPaidText;
      }
      updateQuickChipHighlights();
      updatePaymentFeedback();
    });
  });

  cashInput?.addEventListener('input', () => {
    amountPaidText = cashInput.value;
    const parsed = parseBRLInputToCents(amountPaidText);
    if (parsed === totalCents) {
      selectedQuickKey = 'exact';
    } else if (parsed !== null && quickCashAmounts.includes(parsed)) {
      selectedQuickKey = String(parsed);
    } else {
      selectedQuickKey = null;
    }
    updateQuickChipHighlights();
    updatePaymentFeedback();
  });

  cashInput?.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void submitSale();
    }
  });

  fiadoInput?.addEventListener('input', () => {
    debtorName = fiadoInput.value;
    updatePaymentFeedback();
  });

  fiadoInput?.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void submitSale();
    }
  });

  container.querySelectorAll<HTMLButtonElement>('[data-fiado-suggestion]').forEach((btn) => {
    btn.addEventListener('click', () => {
      debtorName = btn.dataset.fiadoSuggestion ?? '';
      if (fiadoInput) {
        fiadoInput.value = debtorName;
      }
      updatePaymentFeedback();
    });
  });

  cancelBtn?.addEventListener('click', () => {
    dialog?.close();
  });

  confirmBtn?.addEventListener('click', () => {
    void submitSale();
  });

  dialog?.addEventListener('closed', () => {
    container.innerHTML = '';
  });

  updatePaymentFeedback();
  dialog?.show();
  if (selectedMethod === 'fiado') {
    requestAnimationFrame(() => fiadoInput?.focus());
  }
}
