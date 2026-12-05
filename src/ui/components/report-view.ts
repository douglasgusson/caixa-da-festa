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

  let selectedMethod: SettledPaymentMethod = availableMethods[0];
  let amountToSettleText = formatCentsToInput(debtor.totalCents);
  let amountPaidText = formatCentsToInput(debtor.totalCents);
  let selectedQuickKey: string | null = 'exact';
  let submitting = false;

  const halfCents = debtor.totalCents >= 200 ? Math.floor(debtor.totalCents / 2) : null;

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

  const renderCashChipsHtml = (targetCents: number): string => {
    const safeTarget = Math.max(0, targetCents);
    const suggested = suggestCashAmountsCents(safeTarget);
    const chips = suggested
      .map((cents) => {
        const key = String(cents);
        const isSelected = selectedQuickKey === key;
        return `
          <button
            type="button"
            data-settle-quick-cash="${cents}"
            data-settle-quick-key="${key}"
            aria-pressed="${isSelected ? 'true' : 'false'}"
            class="${isSelected ? activeQuickClass : inactiveQuickClass}"
          >
            ${formatCentsCompactBRL(cents)}
          </button>
        `;
      })
      .join('');

    return `
      <button
        type="button"
        data-settle-quick-cash="${safeTarget}"
        data-settle-quick-key="exact"
        aria-pressed="${selectedQuickKey === 'exact' ? 'true' : 'false'}"
        class="${selectedQuickKey === 'exact' ? activeQuickClass : inactiveQuickClass}"
      >
        Exato
      </button>
      ${chips}
    `;
  };

  host.innerHTML = `
    <md-dialog id="settle-fiado-dialog">
      <div slot="headline" class="flex items-center justify-between gap-2 text-lg font-bold text-on-surface">
        <span>Receber Fiado</span>
        <span class="shrink-0 rounded-full bg-primary-container px-3 py-0.5 text-sm font-bold text-on-primary-container">
          ${formatCentsToBRL(debtor.totalCents)}
        </span>
      </div>
      <div slot="content" class="flex flex-col gap-3.5">
        <div class="rounded-2xl bg-surface-container-low px-3.5 py-2.5">
          <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(debtor.debtorName)}</p>
          <p class="text-xs text-on-surface-variant">
            ${debtor.orderCount === 1 ? '1 pedido em aberto' : `${debtor.orderCount} pedidos em aberto`} •
            Em aberto: <span class="font-semibold text-on-surface">${formatCentsToBRL(debtor.totalCents)}</span>
          </p>
        </div>

        <div class="flex flex-col gap-2">
          <div class="flex flex-wrap items-center justify-between gap-1.5">
            <span class="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Quanto vai pagar agora?
            </span>
            <div class="flex gap-1.5">
              ${
                halfCents !== null
                  ? `<button
                      type="button"
                      data-settle-preset="${halfCents}"
                      class="rounded-full border border-outline-variant bg-surface-container-low px-2.5 py-1 text-[11px] font-semibold text-on-surface"
                    >
                      50% (${formatCentsCompactBRL(halfCents)})
                    </button>`
                  : ''
              }
              <button
                type="button"
                data-settle-preset="${debtor.totalCents}"
                class="rounded-full border border-primary bg-primary-container px-2.5 py-1 text-[11px] font-semibold text-on-primary-container"
              >
                Total (${formatCentsCompactBRL(debtor.totalCents)})
              </button>
            </div>
          </div>

          <md-outlined-text-field
            id="settle-amount-input"
            label="Valor a pagar agora (R$)"
            inputmode="decimal"
            value="${escapeHtml(amountToSettleText)}"
          ></md-outlined-text-field>

          <div
            id="settle-debt-status"
            class="flex items-center justify-between rounded-2xl bg-surface-container px-3.5 py-2 text-xs font-semibold text-on-surface-variant"
          >
            <span>Quitação total</span>
          </div>
        </div>

        <div>
          <p class="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Forma de Pagamento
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
            <div id="settle-cash-chips" class="flex flex-wrap gap-1.5">
              ${renderCashChipsHtml(debtor.totalCents)}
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
            class="flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant"
          >
            <span>Valor exato</span><span>Sem troco</span>
          </div>
        </div>
      </div>
      <div slot="actions" class="flex items-center justify-end gap-2">
        <md-text-button id="settle-cancel-btn">Cancelar</md-text-button>
        <md-filled-button id="settle-confirm-btn">Quitar • ${formatCentsToBRL(debtor.totalCents)}</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#settle-fiado-dialog');
  const confirmBtn = host.querySelector<HTMLElement & { disabled: boolean }>('#settle-confirm-btn');
  const cancelBtn = host.querySelector<HTMLElement>('#settle-cancel-btn');
  const settleAmountInput = host.querySelector<MdTextFieldElement>('#settle-amount-input');
  const debtStatusEl = host.querySelector<HTMLElement>('#settle-debt-status');
  const cashInput = host.querySelector<MdTextFieldElement>('#settle-cash-input');
  const cashChipsWrap = host.querySelector<HTMLElement>('#settle-cash-chips');
  const cashBanner = host.querySelector<HTMLElement>('#settle-cash-banner');
  const cashSection = host.querySelector<HTMLElement>('#settle-cash-section');
  const methodBtns = host.querySelectorAll<HTMLButtonElement>('[data-settle-method]');

  const getValidSettleCents = (): number | null => {
    const parsed = parseBRLInputToCents(amountToSettleText);
    if (parsed === null || parsed <= 0 || parsed > debtor.totalCents) {
      return null;
    }
    return parsed;
  };

  const bindCashChips = (): void => {
    const quickBtns = host.querySelectorAll<HTMLButtonElement>('[data-settle-quick-cash]');
    quickBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        const cents = Number.parseInt(btn.dataset.settleQuickCash ?? '0', 10);
        selectedQuickKey = btn.dataset.settleQuickKey ?? null;
        amountPaidText = formatCentsToInput(cents);
        if (cashInput) {
          cashInput.value = amountPaidText;
        }
        quickBtns.forEach((candidate) => {
          const isSelected = (candidate.dataset.settleQuickKey ?? null) === selectedQuickKey;
          candidate.className = isSelected ? activeQuickClass : inactiveQuickClass;
          candidate.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
        });
        updateFeedback();
      });
    });
  };

  const refreshCashChipsForTarget = (targetCents: number): void => {
    if (selectedQuickKey === 'exact') {
      amountPaidText = formatCentsToInput(targetCents);
      if (cashInput) {
        cashInput.value = amountPaidText;
      }
    }
    if (cashChipsWrap) {
      cashChipsWrap.innerHTML = renderCashChipsHtml(targetCents);
      bindCashChips();
    }
  };

  const updateFeedback = (): void => {
    const settleCents = getValidSettleCents();

    if (debtStatusEl) {
      if (settleCents === null) {
        debtStatusEl.className =
          'flex items-center justify-between rounded-2xl bg-error-container px-3.5 py-2 text-xs font-semibold text-on-error-container';
        debtStatusEl.innerHTML = `<span>Informe entre R$ 0,01 e ${formatCentsToBRL(debtor.totalCents)}</span>`;
      } else if (settleCents === debtor.totalCents) {
        debtStatusEl.className =
          'flex items-center justify-between rounded-2xl bg-primary-container/60 px-3.5 py-2 text-xs font-semibold text-on-primary-container';
        debtStatusEl.innerHTML = '<span>Quitação total</span><span>Restará R$ 0,00</span>';
      } else {
        const remaining = debtor.totalCents - settleCents;
        debtStatusEl.className =
          'flex items-center justify-between rounded-2xl bg-secondary-container px-3.5 py-2 text-xs font-semibold text-on-secondary-container';
        debtStatusEl.innerHTML = `<span>Abatimento parcial</span><span>Restará ${formatCentsToBRL(remaining)}</span>`;
      }
    }

    const effectiveTarget = settleCents ?? 0;
    const parsedPaid = parseBRLInputToCents(amountPaidText);
    const calc = calculateChangeCents(effectiveTarget, parsedPaid ?? 0);

    if (cashBanner) {
      if (parsedPaid === null) {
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
      const cashInvalid =
        selectedMethod === 'cash' && (parsedPaid === null || !calc.sufficient);
      confirmBtn.disabled = submitting || settleCents === null || cashInvalid;
      if (settleCents === null) {
        confirmBtn.textContent = 'Confirmar Pagamento';
      } else if (settleCents < debtor.totalCents) {
        confirmBtn.textContent = `Abater • ${formatCentsToBRL(settleCents)}`;
      } else {
        confirmBtn.textContent = `Quitar • ${formatCentsToBRL(settleCents)}`;
      }
    }
  };

  host.querySelectorAll<HTMLButtonElement>('[data-settle-preset]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const cents = Number.parseInt(btn.dataset.settlePreset ?? '0', 10);
      amountToSettleText = formatCentsToInput(cents);
      if (settleAmountInput) {
        settleAmountInput.value = amountToSettleText;
      }
      refreshCashChipsForTarget(cents);
      updateFeedback();
    });
  });

  settleAmountInput?.addEventListener('input', () => {
    amountToSettleText = settleAmountInput.value;
    const valid = getValidSettleCents();
    if (valid !== null) {
      refreshCashChipsForTarget(valid);
    }
    updateFeedback();
  });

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

  bindCashChips();

  cashInput?.addEventListener('input', () => {
    amountPaidText = cashInput.value;
    const parsed = parseBRLInputToCents(amountPaidText);
    const target = getValidSettleCents() ?? debtor.totalCents;
    const suggested = suggestCashAmountsCents(target);
    if (parsed === target) {
      selectedQuickKey = 'exact';
    } else if (parsed !== null && suggested.includes(parsed)) {
      selectedQuickKey = String(parsed);
    } else {
      selectedQuickKey = null;
    }
    host.querySelectorAll<HTMLButtonElement>('[data-settle-quick-cash]').forEach((btn) => {
      const isSelected = (btn.dataset.settleQuickKey ?? null) === selectedQuickKey;
      btn.className = isSelected ? activeQuickClass : inactiveQuickClass;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
    updateFeedback();
  });

  const confirmSettlement = async (): Promise<void> => {
    const settleCents = getValidSettleCents();
    if (submitting || confirmBtn?.disabled || settleCents === null) {
      return;
    }
    submitting = true;
    updateFeedback();
    const paid =
      selectedMethod === 'cash' ? (parseBRLInputToCents(amountPaidText) ?? settleCents) : undefined;
    const ok = await controller.settleFiadoDebt(
      debtor.debtorName,
      debtor.saleIds,
      selectedMethod,
      paid,
      settleCents,
    );
    submitting = false;
    if (ok) {
      dialog?.close();
    } else {
      updateFeedback();
    }
  };

  settleAmountInput?.addEventListener('keydown', (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void confirmSettlement();
    }
  });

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
                      Receber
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
