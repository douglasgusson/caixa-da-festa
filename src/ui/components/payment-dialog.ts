import { calculateChangeCents } from '../../domain/cart';
import { formatCentsToBRL, formatCentsToInput, parseBRLInputToCents } from '../../domain/currency';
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
};

const QUICK_CASH_AMOUNTS = [1000, 2000, 5000, 10000] as const;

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
  let selectedMethod: PaymentMethod = enabledMethods[0];
  let amountPaidText = formatCentsToInput(totalCents);
  let selectedQuickKey: string | null = 'exact';
  let debtorName = '';
  let submitting = false;

  const renderContent = (): void => {
    const parsedPaid = parseBRLInputToCents(amountPaidText);
    const paidCents = parsedPaid ?? 0;
    const changeInfo = calculateChangeCents(totalCents, paidCents);
    const canConfirm =
      !submitting &&
      (selectedMethod === 'cash'
        ? parsedPaid !== null && changeInfo.sufficient
        : selectedMethod === 'fiado'
          ? debtorName.trim().length > 0
          : true);

    const methodButtons = enabledMethods.map((method) => {
      const active = method === selectedMethod;
      return `
        <button
          type="button"
          data-method="${method}"
          class="flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors ${
            active
              ? 'border-primary bg-primary-container text-on-primary-container'
              : 'border-outline-variant bg-surface-container-low text-on-surface'
          }"
        >
          <span class="material-symbols-outlined text-[20px]">${PAYMENT_ICONS[method]}</span>
          <span>${PAYMENT_METHOD_LABELS[method]}</span>
        </button>
      `;
    }).join('');

    const activeQuickClass =
      'rounded-full border border-primary bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary-container transition-colors';
    const inactiveQuickClass =
      'rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors';

    const quickChips = QUICK_CASH_AMOUNTS.map(
      (cents) => {
        const key = String(cents);
        const isSelected = selectedQuickKey === key;
        return `
        <button
          type="button"
          data-quick-cash="${cents}"
          data-quick-key="${key}"
          aria-pressed="${isSelected ? 'true' : 'false'}"
          class="${isSelected ? activeQuickClass : inactiveQuickClass}"
        >
          ${formatCentsToBRL(cents)}
        </button>
      `;
      },
    ).join('');

    const itemsPreview = state.cart
      .map(
        (item) =>
          `<div class="flex justify-between text-xs text-on-surface-variant">
            <span class="truncate pr-2">${item.quantity}x ${escapeHtml(item.name)}</span>
            <span class="shrink-0 font-medium">${formatCentsToBRL(item.priceCents * item.quantity)}</span>
          </div>`,
      )
      .join('');

    container.innerHTML = `
      <md-dialog id="payment-md-dialog">
        <div slot="headline" class="flex items-center justify-between gap-2 text-lg font-bold text-on-surface">
          <span>Finalizar Venda</span>
          <span class="shrink-0 rounded-full bg-primary-container px-3 py-0.5 text-sm font-bold text-on-primary-container">
            ${formatCentsToBRL(totalCents)}
          </span>
        </div>
        <div slot="content" class="flex flex-col gap-4">
          <div class="max-h-24 space-y-1 overflow-y-auto rounded-xl bg-surface-container-low p-2.5">
            ${itemsPreview}
          </div>

          <div>
            <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Forma de Pagamento
            </p>
            <div class="grid ${enabledMethods.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2">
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
                  aria-pressed="${selectedQuickKey === 'exact' ? 'true' : 'false'}"
                  class="${selectedQuickKey === 'exact' ? activeQuickClass : inactiveQuickClass}"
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
              class="flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${
                parsedPaid !== null && changeInfo.sufficient
                  ? 'bg-primary-container text-on-primary-container'
                  : 'bg-error-container text-on-error-container'
              }"
            >
              <span>${
                parsedPaid === null
                  ? 'Informe o valor'
                  : changeInfo.sufficient
                    ? 'Troco'
                    : 'Faltam'
              }</span>
              <span class="text-base">${
                parsedPaid === null
                  ? '—'
                  : formatCentsToBRL(changeInfo.sufficient ? changeInfo.changeCents : changeInfo.missingCents)
              }</span>
            </div>
          </div>

          <div id="fiado-section" class="${selectedMethod === 'fiado' ? 'flex flex-col gap-2' : 'hidden'}">
            <md-outlined-text-field
              id="fiado-debtor-input"
              label="Nome de quem ficou devendo"
              placeholder="Ex: João da Silva"
              value="${escapeHtml(debtorName)}"
              supporting-text="Obrigatório para registrar venda fiado"
            ></md-outlined-text-field>
          </div>
        </div>
        <div slot="actions" class="flex items-center justify-end gap-2">
          <md-text-button id="payment-cancel-btn">Cancelar</md-text-button>
          <md-filled-button id="payment-confirm-btn" ${canConfirm ? '' : 'disabled'}>
            Confirmar Venda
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

    const updatePaymentFeedback = (): void => {
      const parsed = parseBRLInputToCents(amountPaidText);
      const calc = calculateChangeCents(totalCents, parsed ?? 0);
      if (cashBanner) {
        const ok = parsed !== null && calc.sufficient;
        cashBanner.className = `flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${
          ok
            ? 'bg-primary-container text-on-primary-container'
            : 'bg-error-container text-on-error-container'
        }`;
        const label = parsed === null ? 'Informe o valor' : calc.sufficient ? 'Troco' : 'Faltam';
        const val =
          parsed === null
            ? '—'
            : formatCentsToBRL(calc.sufficient ? calc.changeCents : calc.missingCents);
        cashBanner.innerHTML = `<span>${label}</span><span class="text-base">${val}</span>`;
      }
      if (confirmBtn) {
        const cashInvalid = selectedMethod === 'cash' && (parsed === null || !calc.sufficient);
        const fiadoInvalid = selectedMethod === 'fiado' && debtorName.trim().length === 0;
        confirmBtn.disabled = submitting || cashInvalid || fiadoInvalid;
      }
    };

    const methodBtns = container.querySelectorAll<HTMLButtonElement>('[data-method]');
    const cashSection = container.querySelector<HTMLElement>('#cash-section');
    const fiadoSection = container.querySelector<HTMLElement>('#fiado-section');

    const activeMethodClass =
      'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors border-primary bg-primary-container text-on-primary-container';
    const inactiveMethodClass =
      'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors border-outline-variant bg-surface-container-low text-on-surface';

    methodBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedMethod = btn.dataset.method as PaymentMethod;
        methodBtns.forEach((candidate) => {
          candidate.className =
            candidate.dataset.method === selectedMethod ? activeMethodClass : inactiveMethodClass;
        });
        if (cashSection) {
          cashSection.className = selectedMethod === 'cash' ? 'flex flex-col gap-3' : 'hidden';
        }
        if (fiadoSection) {
          fiadoSection.className = selectedMethod === 'fiado' ? 'flex flex-col gap-2' : 'hidden';
        }
        updatePaymentFeedback();
      });
    });

    const quickBtns = container.querySelectorAll<HTMLButtonElement>('[data-quick-cash]');

    const updateQuickChipHighlights = (): void => {
      quickBtns.forEach((btn) => {
        const isSelected = (btn.dataset.quickKey ?? null) === selectedQuickKey;
        btn.className = isSelected ? activeQuickClass : inactiveQuickClass;
        btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
    };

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
      } else if (parsed !== null && (QUICK_CASH_AMOUNTS as readonly number[]).includes(parsed)) {
        selectedQuickKey = String(parsed);
      } else {
        selectedQuickKey = null;
      }
      updateQuickChipHighlights();
      updatePaymentFeedback();
    });

    fiadoInput?.addEventListener('input', () => {
      debtorName = fiadoInput.value;
      updatePaymentFeedback();
    });

    cancelBtn?.addEventListener('click', () => {
      dialog?.close();
    });

    confirmBtn?.addEventListener('click', async () => {
      if (submitting) {
        return;
      }
      submitting = true;
      const paid = selectedMethod === 'cash' ? (parseBRLInputToCents(amountPaidText) ?? totalCents) : undefined;
      const debtor = selectedMethod === 'fiado' ? debtorName : undefined;
      const ok = await controller.checkoutSale(selectedMethod, paid, debtor);
      submitting = false;
      if (ok) {
        dialog?.close();
      }
    });

    dialog?.addEventListener('closed', () => {
      container.innerHTML = '';
    });

    dialog?.show();
  };

  renderContent();
}
