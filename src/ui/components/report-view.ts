import { calculateChangeCents, suggestCashAmountsCents } from '../../domain/cart';
import {
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../domain/currency';
import { buildSaleSummaryReport, formatWhatsAppReport } from '../../domain/report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  resolveEnabledPaymentMethods,
  SETTLED_PAYMENT_METHODS,
  type FiadoDebtorSummary,
  type SettledPaymentMethod,
} from '../../domain/types';
import { escapeHtml, type UIController, type UIState } from '../store/ui-controller';

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

type MdTextFieldElement = HTMLElement & {
  value: string;
};

const SETTLE_ICONS: Record<SettledPaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
};

function openSettleFiadoDialog(
  host: HTMLElement,
  debtor: FiadoDebtorSummary,
  state: UIState,
  controller: UIController,
): void {
  const configuredNonFiado = resolveEnabledPaymentMethods(state.config).filter(
    (method): method is SettledPaymentMethod => method !== 'fiado',
  );
  const availableMethods: readonly SettledPaymentMethod[] =
    configuredNonFiado.length > 0 ? configuredNonFiado : SETTLED_PAYMENT_METHODS;

  const quickCashAmounts = suggestCashAmountsCents(debtor.totalCents);
  let selectedMethod: SettledPaymentMethod = availableMethods[0];
  let amountPaidText = formatCentsToInput(debtor.totalCents);
  let selectedQuickKey: string | null = 'exact';
  let submitting = false;

  const activeMethodClass =
    'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors border-primary bg-primary-container text-on-primary-container';
  const inactiveMethodClass =
    'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors border-outline-variant bg-surface-container-low text-on-surface';

  const activeQuickClass =
    'rounded-full border border-primary bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary-container transition-colors';
  const inactiveQuickClass =
    'rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors';

  const methodButtons = availableMethods
    .map(
      (method) => `
        <button
          type="button"
          data-settle-method="${method}"
          class="${method === selectedMethod ? activeMethodClass : inactiveMethodClass}"
        >
          <span class="material-symbols-outlined text-[20px]">${SETTLE_ICONS[method]}</span>
          <span>${PAYMENT_METHOD_LABELS[method]}</span>
        </button>
      `,
    )
    .join('');

  const quickChips = quickCashAmounts.map((cents) => {
    const key = String(cents);
    return `
      <button
        type="button"
        data-settle-quick-cash="${cents}"
        data-settle-quick-key="${key}"
        aria-pressed="false"
        class="${inactiveQuickClass}"
      >
        ${formatCentsCompactBRL(cents)}
      </button>
    `;
  }).join('');

  host.innerHTML = `
    <md-dialog id="settle-fiado-dialog">
      <div slot="headline" class="flex items-center justify-between gap-2 text-lg font-bold text-on-surface">
        <span>Quitar Fiado</span>
        <span class="shrink-0 rounded-full bg-primary-container px-3 py-0.5 text-sm font-bold text-on-primary-container">
          ${formatCentsToBRL(debtor.totalCents)}
        </span>
      </div>
      <div slot="content" class="flex flex-col gap-4">
        <div class="rounded-2xl bg-surface-container-low px-3.5 py-2.5">
          <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(debtor.debtorName)}</p>
          <p class="text-xs text-on-surface-variant">
            ${debtor.orderCount === 1 ? '1 pedido pendente' : `${debtor.orderCount} pedidos pendentes`}
          </p>
        </div>

        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Converter para
          </p>
          <div class="grid ${availableMethods.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2">
            ${methodButtons}
          </div>
        </div>

        <div id="settle-cash-section" class="${selectedMethod === 'cash' ? 'flex flex-col gap-3' : 'hidden'}">
          <div>
            <p class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Atalhos de Valor Recebido
            </p>
            <div class="flex flex-wrap gap-1.5">
              <button
                type="button"
                data-settle-quick-cash="${debtor.totalCents}"
                data-settle-quick-key="exact"
                aria-pressed="true"
                class="${activeQuickClass}"
              >
                Exato
              </button>
              ${quickChips}
            </div>
          </div>

          <md-outlined-text-field
            id="settle-cash-input"
            label="Valor recebido (R$)"
            inputmode="decimal"
            value="${escapeHtml(amountPaidText)}"
          ></md-outlined-text-field>

          <div
            id="settle-cash-banner"
            class="flex items-center justify-between rounded-2xl bg-primary-container px-4 py-3 text-sm font-bold text-on-primary-container"
          >
            <span>Troco</span>
            <span class="text-base">${formatCentsToBRL(0)}</span>
          </div>
        </div>
      </div>
      <div slot="actions" class="flex items-center justify-end gap-2">
        <md-text-button id="settle-cancel-btn">Cancelar</md-text-button>
        <md-filled-button id="settle-confirm-btn">Confirmar Pagamento</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#settle-fiado-dialog');
  const confirmBtn = host.querySelector<HTMLElement & { disabled: boolean }>('#settle-confirm-btn');
  const cancelBtn = host.querySelector<HTMLElement>('#settle-cancel-btn');
  const cashInput = host.querySelector<MdTextFieldElement>('#settle-cash-input');
  const cashBanner = host.querySelector<HTMLElement>('#settle-cash-banner');
  const cashSection = host.querySelector<HTMLElement>('#settle-cash-section');
  const methodBtns = host.querySelectorAll<HTMLButtonElement>('[data-settle-method]');
  const quickBtns = host.querySelectorAll<HTMLButtonElement>('[data-settle-quick-cash]');

  const updateFeedback = (): void => {
    const parsed = parseBRLInputToCents(amountPaidText);
    const calc = calculateChangeCents(debtor.totalCents, parsed ?? 0);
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
      confirmBtn.disabled =
        submitting || (selectedMethod === 'cash' && (parsed === null || !calc.sufficient));
    }
  };

  const updateQuickHighlights = (): void => {
    quickBtns.forEach((btn) => {
      const isSelected = (btn.dataset.settleQuickKey ?? null) === selectedQuickKey;
      btn.className = isSelected ? activeQuickClass : inactiveQuickClass;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
  };

  methodBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMethod = btn.dataset.settleMethod as SettledPaymentMethod;
      methodBtns.forEach((candidate) => {
        candidate.className =
          candidate.dataset.settleMethod === selectedMethod ? activeMethodClass : inactiveMethodClass;
      });
      if (cashSection) {
        cashSection.className = selectedMethod === 'cash' ? 'flex flex-col gap-3' : 'hidden';
      }
      updateFeedback();
    });
  });

  quickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cents = Number.parseInt(btn.dataset.settleQuickCash ?? '0', 10);
      selectedQuickKey = btn.dataset.settleQuickKey ?? null;
      amountPaidText = formatCentsToInput(cents);
      if (cashInput) {
        cashInput.value = amountPaidText;
      }
      updateQuickHighlights();
      updateFeedback();
    });
  });

  cashInput?.addEventListener('input', () => {
    amountPaidText = cashInput.value;
    const parsed = parseBRLInputToCents(amountPaidText);
    if (parsed === debtor.totalCents) {
      selectedQuickKey = 'exact';
    } else if (parsed !== null && quickCashAmounts.includes(parsed)) {
      selectedQuickKey = String(parsed);
    } else {
      selectedQuickKey = null;
    }
    updateQuickHighlights();
    updateFeedback();
  });

  const confirmSettlement = async (): Promise<void> => {
    if (submitting || confirmBtn?.disabled) {
      return;
    }
    submitting = true;
    const paid =
      selectedMethod === 'cash' ? (parseBRLInputToCents(amountPaidText) ?? debtor.totalCents) : undefined;
    const ok = await controller.settleFiadoDebt(
      debtor.debtorName,
      debtor.saleIds,
      selectedMethod,
      paid,
    );
    submitting = false;
    if (ok) {
      dialog?.close();
    }
  };

  cashInput?.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void confirmSettlement();
    }
  });

  cancelBtn?.addEventListener('click', () => {
    dialog?.close();
  });

  confirmBtn?.addEventListener('click', () => {
    void confirmSettlement();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
  });

  updateFeedback();
  dialog?.show();
}

/**
 * Renders the cash-closing report view with summary cards, ranking, WhatsApp sharing,
 * and PIN-protected sales reset.
 */
export function renderReportView(
  container: HTMLElement,
  state: UIState,
  controller: UIController,
): void {
  const report = buildSaleSummaryReport(state.sales);
  const config = state.config;
  const requiresPin = Boolean(config?.adminPin);

  const paymentRows = PAYMENT_METHODS.map((method) => {
    const summary = report.byPaymentMethod[method];
    return `
      <div class="space-y-1">
        <div class="flex items-center justify-between text-sm">
          <span class="font-medium text-on-surface">${PAYMENT_METHOD_LABELS[method]}</span>
          <span class="font-semibold text-on-surface">
            ${formatCentsToBRL(summary.totalCents)}
            <span class="text-xs font-normal text-on-surface-variant">(${summary.count}x • ${summary.percentage}%)</span>
          </span>
        </div>
        <div class="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
          <div
            class="h-full rounded-full bg-primary transition-all"
            style="width: ${Math.min(100, Math.max(0, summary.percentage))}%"
          ></div>
        </div>
      </div>
    `;
  }).join('');

  const rankingRows =
    report.productRanking.length === 0
      ? `<p class="text-sm text-on-surface-variant">Nenhuma venda registrada ainda.</p>`
      : report.productRanking
          .map(
            (item, idx) => `
              <div class="flex items-center justify-between border-b border-outline-variant/40 py-2 last:border-b-0">
                <div class="flex min-w-0 items-center gap-2.5">
                  <span class="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary-container text-xs font-bold text-on-secondary-container">
                    ${idx + 1}
                  </span>
                  <span class="truncate text-sm font-medium text-on-surface">${escapeHtml(item.name)}</span>
                </div>
                <div class="shrink-0 pl-2 text-right">
                  <p class="text-sm font-bold text-on-surface">${item.quantitySold} un</p>
                  <p class="text-xs text-on-surface-variant">${formatCentsToBRL(item.totalCents)}</p>
                </div>
              </div>
            `,
          )
          .join('');

  const fiadoSection =
    report.fiadoDebtors.length === 0
      ? ''
      : `
        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Fiado — A Receber
          </h2>
          <div>
            ${report.fiadoDebtors
              .map(
                (debtor, idx) => `
                  <div class="flex items-center justify-between gap-2 border-b border-outline-variant/40 py-2.5 last:border-b-0">
                    <div class="min-w-0">
                      <p class="truncate text-sm font-semibold text-on-surface">${escapeHtml(debtor.debtorName)}</p>
                      <p class="text-xs text-on-surface-variant">
                        ${debtor.orderCount === 1 ? '1 pedido' : `${debtor.orderCount} pedidos`} •
                        <span class="font-semibold text-primary">${formatCentsToBRL(debtor.totalCents)}</span>
                      </p>
                    </div>
                    <md-filled-tonal-button data-settle-fiado="${idx}" class="shrink-0">
                      Quitar
                    </md-filled-tonal-button>
                  </div>
                `,
              )
              .join('')}
          </div>
        </section>
      `;

  container.innerHTML = `
    <div class="flex flex-col gap-4 pb-6">
      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-3xl bg-primary-container p-4 text-on-primary-container">
          <p class="text-xs font-semibold uppercase tracking-wide opacity-80">Total Arrecadado</p>
          <p class="mt-1 text-2xl font-bold">${formatCentsToBRL(report.totalRevenueCents)}</p>
        </div>
        <div class="rounded-3xl bg-secondary-container p-4 text-on-secondary-container">
          <p class="text-xs font-semibold uppercase tracking-wide opacity-80">Pedidos</p>
          <p class="mt-1 text-2xl font-bold">${report.totalOrders}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento
          </h2>
          <div class="space-y-3">
            ${paymentRows}
          </div>
        </section>

        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Ranking de Produtos
          </h2>
          <div>
            ${rankingRows}
          </div>
        </section>
      </div>

      ${fiadoSection}

      <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <md-filled-button id="report-whatsapp-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">share</span>
          Compartilhar no WhatsApp
        </md-filled-button>

        <md-outlined-button id="report-copy-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">content_copy</span>
          Copiar Resumo
        </md-outlined-button>

        <md-text-button id="report-clear-btn" ${report.totalOrders === 0 ? 'disabled' : ''}>
          <span slot="icon" class="material-symbols-outlined text-[18px] text-error">delete_forever</span>
          <span class="text-error">Zerar Vendas</span>
        </md-text-button>
      </div>
    </div>

    <md-dialog id="clear-sales-dialog">
      <div slot="headline">Zerar todas as vendas?</div>
      <div slot="content" class="space-y-3">
        <p class="text-sm text-on-surface-variant">
          Esta ação apaga o histórico de vendas deste aparelho. Os produtos e configurações do evento serão mantidos.
        </p>
        ${
          requiresPin
            ? `<md-outlined-text-field
                id="clear-sales-pin-input"
                label="Digite o PIN administrativo (4 dígitos)"
                type="password"
                inputmode="numeric"
                maxlength="4"
              ></md-outlined-text-field>`
            : ''
        }
        <p id="clear-sales-error" class="hidden text-xs font-semibold text-error"></p>
      </div>
      <div slot="actions">
        <md-text-button id="clear-sales-cancel">Cancelar</md-text-button>
        <md-filled-button id="clear-sales-confirm">Confirmar</md-filled-button>
      </div>
    </md-dialog>

    <div id="settle-fiado-dialog-host"></div>
  `;

  const getReportText = (): string => {
    if (!config) {
      return '';
    }
    return formatWhatsAppReport(config, report);
  };

  container.querySelector<HTMLElement>('#report-whatsapp-btn')?.addEventListener('click', async () => {
    const text = getReportText();
    if (!text) {
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: `Fechamento - ${config?.eventName ?? 'Cantina'}`, text });
        return;
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') {
          return;
        }
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
  });

  container.querySelector<HTMLElement>('#report-copy-btn')?.addEventListener('click', async () => {
    const text = getReportText();
    if (!text) {
      return;
    }
    try {
      await navigator.clipboard.writeText(text);
      controller.showToast('Resumo copiado para a área de transferência!', 'success');
    } catch {
      controller.showToast('Não foi possível copiar o resumo.', 'error');
    }
  });

  const settleHost = container.querySelector<HTMLElement>('#settle-fiado-dialog-host');
  if (settleHost) {
    container.querySelectorAll<HTMLElement>('[data-settle-fiado]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number.parseInt(btn.dataset.settleFiado ?? '-1', 10);
        const debtor = report.fiadoDebtors[idx];
        if (debtor) {
          openSettleFiadoDialog(settleHost, debtor, state, controller);
        }
      });
    });
  }

  const dialog = container.querySelector<MdDialogElement>('#clear-sales-dialog');
  const pinInput = container.querySelector<MdTextFieldElement>('#clear-sales-pin-input');
  const errEl = container.querySelector<HTMLElement>('#clear-sales-error');

  container.querySelector<HTMLElement>('#report-clear-btn')?.addEventListener('click', () => {
    if (pinInput) {
      pinInput.value = '';
    }
    if (errEl) {
      errEl.classList.add('hidden');
      errEl.textContent = '';
    }
    dialog?.show();
  });

  container.querySelector<HTMLElement>('#clear-sales-cancel')?.addEventListener('click', () => {
    dialog?.close();
  });

  container.querySelector<HTMLElement>('#clear-sales-confirm')?.addEventListener('click', async () => {
    const result = await controller.clearAllSales(pinInput?.value ?? '');
    if (!result.ok) {
      if (errEl) {
        errEl.textContent = result.error ?? 'Erro ao zerar vendas.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    dialog?.close();
  });
}
