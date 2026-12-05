import { calculateChangeCents, suggestCashAmountsCents } from '../../domain/cart';
import {
  computeSessionMetrics,
  formatCashDifferenceLabel,
  formatSessionWhatsAppReport,
  getClosedSessions,
} from '../../domain/cash-session';
import {
  buildConsolidatedReport,
  formatConsolidatedWhatsAppReport,
} from '../../domain/consolidation';
import {
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../domain/currency';
import { buildSaleSummaryReport, formatWhatsAppReport } from '../../domain/report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  resolveEnabledPaymentMethods,
  SETTLED_PAYMENT_METHODS,
  type CashRegisterSession,
  type ConsolidatedClosureEntry,
  type FiadoDebtorSummary,
  type SettledPaymentMethod,
} from '../../domain/types';
import { escapeHtml, type UIController, type UIState } from '../store/ui-controller';
import {
  copyReportText,
  formatSessionDateTime,
  getDiffBadgeClasses,
  openCloseCashSessionDialog,
  openClosureDetailDialog,
  openOpenCashSessionDialog,
  renderPaymentMethodBars,
  renderProductRankingRows,
  shareReportText,
} from './cash-session-dialogs';
import {
  openImportClosureDialog,
  openScanQrClosureDialog,
  openShareClosureDialog,
} from './consolidation-dialogs';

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

function openPinConfirmDialog(
  host: HTMLElement,
  options: {
    headline: string;
    description: string;
    requiresPin: boolean;
    onConfirm: (pin: string) => Promise<{ ok: boolean; error?: string }>;
  },
): void {
  host.innerHTML = `
    <md-dialog id="report-pin-confirm-dialog">
      <div slot="headline">${escapeHtml(options.headline)}</div>
      <div slot="content" class="space-y-3">
        <p class="text-sm text-on-surface-variant">${escapeHtml(options.description)}</p>
        ${
          options.requiresPin
            ? `<md-outlined-text-field
                id="report-pin-input"
                label="Digite o PIN administrativo (4 dígitos)"
                type="password"
                inputmode="numeric"
                maxlength="4"
              ></md-outlined-text-field>`
            : ''
        }
        <p id="report-pin-error" class="hidden text-xs font-semibold text-error"></p>
      </div>
      <div slot="actions">
        <md-text-button id="report-pin-cancel">Cancelar</md-text-button>
        <md-filled-button id="report-pin-confirm">Confirmar</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#report-pin-confirm-dialog');
  const pinInput = host.querySelector<MdTextFieldElement>('#report-pin-input');
  const errEl = host.querySelector<HTMLElement>('#report-pin-error');

  host.querySelector<HTMLElement>('#report-pin-cancel')?.addEventListener('click', () => {
    dialog?.close();
  });

  host.querySelector<HTMLElement>('#report-pin-confirm')?.addEventListener('click', async () => {
    const result = await options.onConfirm(pinInput?.value ?? '');
    if (!result.ok) {
      if (errEl) {
        errEl.textContent = result.error ?? 'Não foi possível concluir a ação.';
        errEl.classList.remove('hidden');
      }
      return;
    }
    dialog?.close();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
  });

  dialog?.show();
}

/**
 * Stateful Cash Register Closing view managing active cash shifts ("Caixa Atual")
 * and immutable historical closures ("Fechamentos").
 */
export class ReportView {
  private activeSubTab: 'current' | 'history' | 'consolidate' = 'current';

  setSubTab(tab: 'current' | 'history' | 'consolidate'): void {
    this.activeSubTab = tab;
  }

  render(
    container: HTMLElement,
    state: UIState,
    controller: UIController,
    sessionDialogHost: HTMLElement,
  ): void {
    const activeSession = controller.getActiveSession();
    const closedSessions = getClosedSessions(state.sessions);
    const config = state.config;
    const requiresPin = Boolean(config?.adminPin);
    const globalReport = buildSaleSummaryReport(state.sales);

    const subTabsHtml = `
      <div class="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
        <button
          type="button"
          data-report-subtab="current"
          class="shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            this.activeSubTab === 'current'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
          }"
        >
          Caixa Atual
        </button>
        <button
          type="button"
          data-report-subtab="history"
          class="shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            this.activeSubTab === 'history'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
          }"
        >
          Fechamentos (${closedSessions.length})
        </button>
        <button
          type="button"
          data-report-subtab="consolidate"
          class="shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
            this.activeSubTab === 'consolidate'
              ? 'bg-primary text-on-primary shadow-sm'
              : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
          }"
        >
          Consolidar (${state.consolidatedClosures.length})
        </button>
      </div>
    `;

    const fiadoSectionHtml =
      globalReport.fiadoDebtors.length === 0
        ? ''
        : `
          <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
            <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Fiado — A Receber
            </h2>
            <div>
              ${globalReport.fiadoDebtors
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

    let bodyHtml = '';
    if (this.activeSubTab === 'current') {
      if (activeSession) {
        bodyHtml = this.renderActiveSessionSection(
          activeSession,
          state.sales,
          fiadoSectionHtml,
          state.sales.length,
        );
      } else {
        bodyHtml = this.renderClosedStateSection(
          state.sales,
          closedSessions.length,
          fiadoSectionHtml,
        );
      }
    } else if (this.activeSubTab === 'history') {
      bodyHtml = this.renderHistorySection(closedSessions);
    } else {
      bodyHtml = this.renderConsolidationSection(state.consolidatedClosures, closedSessions);
    }

    container.innerHTML = `
      <div class="flex flex-col gap-4 pb-6">
        ${subTabsHtml}
        ${bodyHtml}
      </div>
      <div id="report-local-dialog-host"></div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-report-subtab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeSubTab = btn.dataset.reportSubtab as 'current' | 'history' | 'consolidate';
        this.render(container, controller.getState(), controller, sessionDialogHost);
      });
    });

    container.querySelector<HTMLElement>('#report-go-current-btn')?.addEventListener('click', () => {
      this.activeSubTab = 'current';
      this.render(container, controller.getState(), controller, sessionDialogHost);
    });

    container.querySelector<HTMLElement>('#report-go-history-btn')?.addEventListener('click', () => {
      this.activeSubTab = 'history';
      this.render(container, controller.getState(), controller, sessionDialogHost);
    });

    container.querySelector<HTMLElement>('#report-open-cash-btn')?.addEventListener('click', () => {
      openOpenCashSessionDialog(sessionDialogHost, controller);
    });

    if (activeSession) {
      const getCurrentSessionText = (): string =>
        config ? formatSessionWhatsAppReport(config, activeSession, state.sales) : '';

      container
        .querySelector<HTMLElement>('#report-close-cash-btn')
        ?.addEventListener('click', () => {
          openCloseCashSessionDialog(
            sessionDialogHost,
            activeSession,
            state.sales,
            controller,
            (closedSession) => {
              this.activeSubTab = 'history';
              const fresh = controller.getState();
              this.render(container, fresh, controller, sessionDialogHost);
              openClosureDetailDialog(sessionDialogHost, closedSession, fresh.config, controller);
            },
          );
        });

      container
        .querySelector<HTMLElement>('#report-whatsapp-btn')
        ?.addEventListener('click', async () => {
          await shareReportText(
            `Parcial de Caixa - ${config?.eventName ?? 'Cantina'}`,
            getCurrentSessionText(),
          );
        });

      container
        .querySelector<HTMLElement>('#report-copy-btn')
        ?.addEventListener('click', async () => {
          await copyReportText(getCurrentSessionText(), controller);
        });
    }

    const unassignedSales = state.sales.filter((sale) => !sale.sessionId);
    if (!activeSession && unassignedSales.length > 0) {
      const unassignedReport = buildSaleSummaryReport(unassignedSales);
      const getUnassignedText = (): string =>
        config ? formatWhatsAppReport(config, unassignedReport) : '';

      container
        .querySelector<HTMLElement>('#report-legacy-whatsapp-btn')
        ?.addEventListener('click', async () => {
          await shareReportText(
            `Resumo - ${config?.eventName ?? 'Cantina'}`,
            getUnassignedText(),
          );
        });

      container
        .querySelector<HTMLElement>('#report-legacy-copy-btn')
        ?.addEventListener('click', async () => {
          await copyReportText(getUnassignedText(), controller);
        });
    }

    const localDialogHost = container.querySelector<HTMLElement>('#report-local-dialog-host');
    if (localDialogHost) {
      container.querySelectorAll<HTMLElement>('[data-settle-fiado]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const idx = Number.parseInt(btn.dataset.settleFiado ?? '-1', 10);
          const debtor = globalReport.fiadoDebtors[idx];
          if (debtor) {
            openSettleFiadoDialog(localDialogHost, debtor, state, controller);
          }
        });
      });

      container.querySelector<HTMLElement>('#report-clear-btn')?.addEventListener('click', () => {
        openPinConfirmDialog(localDialogHost, {
          headline: 'Zerar todas as vendas?',
          description:
            'Esta ação apaga o histórico de vendas deste aparelho. Os produtos, configurações e registros de fechamentos anteriores serão mantidos.',
          requiresPin,
          onConfirm: (pin) => controller.clearAllSales(pin),
        });
      });

      container.querySelectorAll<HTMLElement>('[data-delete-closure]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const sessionId = btn.dataset.deleteClosure;
          if (!sessionId) {
            return;
          }
          openPinConfirmDialog(localDialogHost, {
            headline: 'Remover este fechamento?',
            description:
              'O registro consolidado deste turno será apagado do histórico de fechamentos.',
            requiresPin,
            onConfirm: (pin) => controller.deleteClosedSession(sessionId, pin),
          });
        });
      });
    }

    container.querySelectorAll<HTMLElement>('[data-detail-closure]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sessionId = btn.dataset.detailClosure;
        const target = closedSessions.find((s) => s.id === sessionId);
        if (target) {
          openClosureDetailDialog(sessionDialogHost, target, config, controller);
        }
      });
    });

    container.querySelectorAll<HTMLElement>('[data-share-closure]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sessionId = btn.dataset.shareClosure;
        const target = closedSessions.find((s) => s.id === sessionId);
        if (target && config) {
          openShareClosureDialog(sessionDialogHost, target, config, controller);
        }
      });
    });

    container.querySelector<HTMLElement>('#consolidate-scan-qr-btn')?.addEventListener('click', () => {
      openScanQrClosureDialog(sessionDialogHost, controller);
    });

    container
      .querySelector<HTMLElement>('#consolidate-import-btn')
      ?.addEventListener('click', () => {
        openImportClosureDialog(sessionDialogHost, controller);
      });

    container
      .querySelector<HTMLElement>('#consolidate-include-local-btn')
      ?.addEventListener('click', () => {
        void controller.includeAllLocalClosedSessions();
      });

    container.querySelectorAll<HTMLElement>('[data-remove-consolidated]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const entryId = btn.dataset.removeConsolidated;
        if (entryId) {
          void controller.removeConsolidatedClosure(entryId);
        }
      });
    });

    if (state.consolidatedClosures.length > 0 && config) {
      const consolidatedReport = buildConsolidatedReport(state.consolidatedClosures);
      const getConsolidatedText = (): string =>
        formatConsolidatedWhatsAppReport(config, consolidatedReport);

      container
        .querySelector<HTMLElement>('#consolidate-whatsapp-btn')
        ?.addEventListener('click', async () => {
          await shareReportText(
            `Fechamento Geral - ${config.eventName}`,
            getConsolidatedText(),
          );
        });

      container
        .querySelector<HTMLElement>('#consolidate-copy-btn')
        ?.addEventListener('click', async () => {
          await copyReportText(
            getConsolidatedText(),
            controller,
            'Resumo geral copiado para a área de transferência!',
          );
        });
    }

    if (localDialogHost) {
      container.querySelector<HTMLElement>('#consolidate-clear-btn')?.addEventListener('click', () => {
        openPinConfirmDialog(localDialogHost, {
          headline: 'Limpar consolidação?',
          description:
            'Remove os fechamentos somados nesta tela de consolidação. Os seus fechamentos locais na aba Fechamentos não serão apagados.',
          requiresPin: false,
          onConfirm: async () => {
            await controller.clearConsolidatedClosures();
            return { ok: true };
          },
        });
      });
    }

    container.querySelectorAll<HTMLElement>('[data-whatsapp-closure]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sessionId = btn.dataset.whatsappClosure;
        const target = closedSessions.find((s) => s.id === sessionId);
        if (target && config) {
          await shareReportText(
            `Fechamento - ${config.eventName}`,
            formatSessionWhatsAppReport(config, target),
          );
        }
      });
    });

    container.querySelectorAll<HTMLElement>('[data-copy-closure]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const sessionId = btn.dataset.copyClosure;
        const target = closedSessions.find((s) => s.id === sessionId);
        if (target && config) {
          await copyReportText(
            formatSessionWhatsAppReport(config, target),
            controller,
            'Fechamento copiado para a área de transferência!',
          );
        }
      });
    });
  }

  private renderActiveSessionSection(
    session: CashRegisterSession,
    allSales: readonly UIState['sales'][number][],
    fiadoSectionHtml: string,
    totalSalesCount: number,
  ): string {
    const metrics = computeSessionMetrics(session, allSales);
    const { report } = metrics;
    const priorCashNote =
      metrics.priorFiadoTotalCents > 0
        ? `
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary-container/70 px-3.5 py-2 text-xs text-on-secondary-container">
            <span class="font-semibold">
              +${formatCentsToBRL(metrics.priorFiadoTotalCents)} recebidos de fiado anterior neste turno
            </span>
            <span>
              ${SETTLED_PAYMENT_METHODS.filter((m) => metrics.priorFiadoReceipts[m] > 0)
                .map((m) => `${PAYMENT_METHOD_LABELS[m]} ${formatCentsToBRL(metrics.priorFiadoReceipts[m])}`)
                .join(' • ')}
            </span>
          </div>
        `
        : '';

    return `
      <section class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <div class="flex flex-wrap items-start justify-between gap-2">
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-2">
              <span class="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-0.5 text-[11px] font-bold text-on-primary-container">
                <span class="h-1.5 w-1.5 rounded-full bg-primary"></span>
                Caixa Aberto
              </span>
              <span class="text-sm font-bold text-on-surface">
                ${escapeHtml(session.label || 'Turno atual')}
              </span>
            </div>
            <p class="mt-1 text-xs text-on-surface-variant">
              Aberto em ${formatSessionDateTime(session.openedAt)}
              ${session.operatorName ? ` • Resp.: ${escapeHtml(session.operatorName)}` : ''}
            </p>
          </div>
          <md-filled-button id="report-close-cash-btn" class="shrink-0">
            <span slot="icon" class="material-symbols-outlined text-[18px]">lock</span>
            Fechar Caixa
          </md-filled-button>
        </div>

        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div class="rounded-2xl bg-surface-container p-3">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Saldo Inicial
            </p>
            <p class="mt-0.5 text-lg font-bold text-on-surface">
              ${formatCentsToBRL(session.openingCashCents)}
            </p>
          </div>
          <div class="rounded-2xl bg-surface-container p-3">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Dinheiro Recebido
            </p>
            <p class="mt-0.5 text-lg font-bold text-on-surface">
              ${formatCentsToBRL(metrics.cashInflowsCents)}
            </p>
          </div>
          <div class="rounded-2xl bg-primary-container/75 p-3 text-on-primary-container">
            <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              Esperado em Caixa
            </p>
            <p class="mt-0.5 text-lg font-bold">
              ${formatCentsToBRL(metrics.expectedCashCents)}
            </p>
          </div>
        </div>

        ${priorCashNote}
      </section>

      <div class="grid grid-cols-2 gap-3">
        <div class="rounded-3xl bg-primary-container p-4 text-on-primary-container">
          <p class="text-xs font-semibold uppercase tracking-wide opacity-80">Total Arrecadado</p>
          <p class="mt-1 text-2xl font-bold">${formatCentsToBRL(report.totalRevenueCents)}</p>
        </div>
        <div class="rounded-3xl bg-secondary-container p-4 text-on-secondary-container">
          <p class="text-xs font-semibold uppercase tracking-wide opacity-80">Pedidos do Turno</p>
          <p class="mt-1 text-2xl font-bold">${report.totalOrders}</p>
        </div>
      </div>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento
          </h2>
          <div class="space-y-3">
            ${renderPaymentMethodBars(report)}
          </div>
        </section>

        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Ranking de Produtos
          </h2>
          <div>
            ${renderProductRankingRows(report.productRanking)}
          </div>
        </section>
      </div>

      ${fiadoSectionHtml}

      <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <md-filled-tonal-button id="report-whatsapp-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">share</span>
          Compartilhar Parcial (WhatsApp)
        </md-filled-tonal-button>

        <md-outlined-button id="report-copy-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">content_copy</span>
          Copiar Resumo
        </md-outlined-button>

        <md-text-button id="report-clear-btn" ${totalSalesCount === 0 ? 'disabled' : ''}>
          <span slot="icon" class="material-symbols-outlined text-[18px] text-error">delete_forever</span>
          <span class="text-error">Zerar Vendas</span>
        </md-text-button>
      </div>
    `;
  }

  private renderClosedStateSection(
    allSales: readonly UIState['sales'][number][],
    closedCount: number,
    fiadoSectionHtml: string,
  ): string {
    const unassignedSales = allSales.filter((sale) => !sale.sessionId);
    const unassignedSummary =
      unassignedSales.length > 0 ? buildSaleSummaryReport(unassignedSales) : null;

    const legacyCard = unassignedSummary
      ? `
        <section class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 class="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
                Vendas sem turno vinculado
              </h2>
              <p class="mt-0.5 text-xs text-on-surface-variant">
                ${unassignedSummary.totalOrders} ${unassignedSummary.totalOrders === 1 ? 'pedido' : 'pedidos'} •
                <span class="font-bold text-on-surface">${formatCentsToBRL(unassignedSummary.totalRevenueCents)}</span>
              </p>
            </div>
            <div class="flex flex-wrap gap-2">
              <md-outlined-button id="report-legacy-copy-btn">Copiar</md-outlined-button>
              <md-filled-tonal-button id="report-legacy-whatsapp-btn">WhatsApp</md-filled-tonal-button>
            </div>
          </div>
        </section>
      `
      : '';

    return `
      <section class="flex flex-col items-center rounded-3xl border border-outline-variant/60 bg-surface-container-low px-5 py-8 text-center">
        <div class="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
          <span class="material-symbols-outlined text-[26px]">point_of_sale</span>
        </div>
        <h2 class="text-base font-bold text-on-surface">Caixa fechado</h2>
        <p class="mt-1 max-w-md text-xs text-on-surface-variant">
          Abra o caixa definindo o saldo inicial em dinheiro (fundo de troco) para registrar vendas e fazer a conferência ao final do turno.
        </p>
        <div class="mt-4 flex flex-wrap justify-center gap-2.5">
          <md-filled-button id="report-open-cash-btn">
            <span slot="icon" class="material-symbols-outlined text-[18px]">lock_open</span>
            Abrir Caixa
          </md-filled-button>
          ${
            closedCount > 0
              ? `<md-outlined-button id="report-go-history-btn">
                  Ver ${closedCount} ${closedCount === 1 ? 'fechamento' : 'fechamentos'}
                </md-outlined-button>`
              : ''
          }
        </div>
      </section>

      ${fiadoSectionHtml}
      ${legacyCard}
    `;
  }

  private renderHistorySection(closedSessions: readonly CashRegisterSession[]): string {
    if (closedSessions.length === 0) {
      return `
        <section class="flex flex-col items-center rounded-3xl border border-outline-variant/60 bg-surface-container-low px-5 py-10 text-center">
          <span class="material-symbols-outlined mb-2 text-4xl text-on-surface-variant">receipt_long</span>
          <p class="text-sm font-bold text-on-surface">Nenhum fechamento registrado ainda</p>
          <p class="mt-1 max-w-md text-xs text-on-surface-variant">
            Quando você fechar um turno aberto, o registro completo com valores esperados, contados e vendas ficará salvo aqui.
          </p>
          <div class="mt-4">
            <md-outlined-button id="report-go-current-btn">Ir para Caixa Atual</md-outlined-button>
          </div>
        </section>
      `;
    }

    return `
      <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
        ${closedSessions
          .map((session) => {
            const closing = session.closing;
            if (!closing) {
              return '';
            }
            const diffInfo = formatCashDifferenceLabel(closing.cashDifferenceCents);
            const title =
              session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;

            return `
              <article class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
                <div class="flex items-start justify-between gap-2">
                  <div class="min-w-0">
                    <h3 class="truncate text-sm font-bold text-on-surface">${escapeHtml(title)}</h3>
                    <p class="mt-0.5 text-xs text-on-surface-variant">
                      ${formatSessionDateTime(session.openedAt)} → ${formatSessionDateTime(closing.closedAt)}
                    </p>
                    ${
                      session.operatorName
                        ? `<p class="text-xs text-on-surface-variant">Resp.: ${escapeHtml(session.operatorName)}</p>`
                        : ''
                    }
                  </div>
                  <span class="shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getDiffBadgeClasses(diffInfo.status)}">
                    ${escapeHtml(diffInfo.label)}
                  </span>
                </div>

                <div class="grid grid-cols-2 gap-2 rounded-2xl bg-surface-container p-3 text-xs sm:grid-cols-4">
                  <div>
                    <p class="text-[11px] text-on-surface-variant">Vendas</p>
                    <p class="font-bold text-on-surface">${formatCentsToBRL(closing.summary.totalRevenueCents)}</p>
                    <p class="text-[11px] text-on-surface-variant">
                      ${closing.summary.totalOrders} ${closing.summary.totalOrders === 1 ? 'ped.' : 'peds.'}
                    </p>
                  </div>
                  <div>
                    <p class="text-[11px] text-on-surface-variant">Saldo Inicial</p>
                    <p class="font-bold text-on-surface">${formatCentsToBRL(session.openingCashCents)}</p>
                  </div>
                  <div>
                    <p class="text-[11px] text-on-surface-variant">Esperado</p>
                    <p class="font-bold text-on-surface">${formatCentsToBRL(closing.expectedCashCents)}</p>
                  </div>
                  <div>
                    <p class="text-[11px] text-on-surface-variant">Contado</p>
                    <p class="font-bold text-primary">${formatCentsToBRL(closing.countedCashCents)}</p>
                  </div>
                </div>

                <div class="flex flex-wrap items-center justify-end gap-1.5">
                  <md-text-button data-delete-closure="${escapeHtml(session.id)}">
                    <span class="text-error">Remover</span>
                  </md-text-button>
                  <md-text-button data-copy-closure="${escapeHtml(session.id)}">
                    Copiar
                  </md-text-button>
                  <md-outlined-button data-whatsapp-closure="${escapeHtml(session.id)}">
                    WhatsApp
                  </md-outlined-button>
                  <md-outlined-button data-share-closure="${escapeHtml(session.id)}">
                    QR / Consolidar
                  </md-outlined-button>
                  <md-filled-tonal-button data-detail-closure="${escapeHtml(session.id)}">
                    Detalhes
                  </md-filled-tonal-button>
                </div>
              </article>
            `;
          })
          .join('')}
      </div>
    `;
  }

  private renderConsolidationSection(
    consolidatedEntries: readonly ConsolidatedClosureEntry[],
    localClosedSessions: readonly CashRegisterSession[],
  ): string {
    const includedIds = new Set(consolidatedEntries.map((entry) => entry.id));
    const missingLocalCount = localClosedSessions.filter((s) => !includedIds.has(s.id)).length;

    const actionsBarHtml = `
      <div class="flex flex-wrap items-center gap-2">
        <md-filled-button id="consolidate-scan-qr-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">qr_code_scanner</span>
          Ler QR Code
        </md-filled-button>

        <md-filled-tonal-button id="consolidate-import-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">input</span>
          Importar Link / .json
        </md-filled-tonal-button>

        ${
          missingLocalCount > 0
            ? `<md-outlined-button id="consolidate-include-local-btn">
                Incluir Deste Aparelho (+${missingLocalCount})
              </md-outlined-button>`
            : ''
        }
      </div>
    `;

    if (consolidatedEntries.length === 0) {
      return `
        ${actionsBarHtml}

        <section class="flex flex-col items-center rounded-3xl border border-outline-variant/60 bg-surface-container-low px-5 py-10 text-center">
          <span class="material-symbols-outlined mb-2 text-4xl text-primary">hub</span>
          <h2 class="text-base font-bold text-on-surface">Consolidar Fechamentos de Vários Caixas</h2>
          <p class="mt-1 max-w-md text-xs text-on-surface-variant">
            Junte o fechamento de vários celulares em um só relatório: leia o <strong>QR Code</strong> presencialmente na entrega do dinheiro, toque nos <strong>links de WhatsApp</strong> recebidos ou importe arquivos <code>.json</code>.
          </p>
        </section>
      `;
    }

    const report = buildConsolidatedReport(consolidatedEntries);
    const totalDiff = formatCashDifferenceLabel(report.totalCashDifferenceCents);

    const priorNoteHtml =
      report.priorFiadoTotalCents > 0
        ? `
          <div class="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary-container/70 px-3.5 py-2 text-xs text-on-secondary-container">
            <span class="font-semibold">
              +${formatCentsToBRL(report.priorFiadoTotalCents)} recebidos de fiado anterior
            </span>
            <span>
              ${SETTLED_PAYMENT_METHODS.filter((m) => report.priorFiadoReceipts[m] > 0)
                .map((m) => `${PAYMENT_METHOD_LABELS[m]} ${formatCentsToBRL(report.priorFiadoReceipts[m])}`)
                .join(' • ')}
            </span>
          </div>
        `
        : '';

    const entriesListHtml = report.entries
      .map((entry) => {
        const { session } = entry;
        const closing = session.closing;
        if (!closing) {
          return '';
        }
        const diff = formatCashDifferenceLabel(closing.cashDifferenceCents);
        const title =
          session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;

        return `
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 py-2.5 last:border-b-0">
            <div class="min-w-0">
              <div class="flex flex-wrap items-center gap-1.5">
                <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(title)}</p>
                <span class="rounded-full bg-surface-container-highest px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                  ${entry.source === 'local' ? 'Este aparelho' : 'Importado'}
                </span>
                <span class="rounded-full px-2 py-0.5 text-[10px] font-bold ${getDiffBadgeClasses(diff.status)}">
                  ${escapeHtml(diff.label)}
                </span>
              </div>
              <p class="text-xs text-on-surface-variant">
                ${session.operatorName ? `${escapeHtml(session.operatorName)} • ` : ''}
                Vendas: <span class="font-semibold text-on-surface">${formatCentsToBRL(closing.summary.totalRevenueCents)}</span>
                • Contado: <span class="font-semibold text-on-surface">${formatCentsToBRL(closing.countedCashCents)}</span>
                (${formatSessionDateTime(closing.closedAt)})
              </p>
            </div>
            <md-icon-button
              data-remove-consolidated="${escapeHtml(entry.id)}"
              aria-label="Remover caixa da consolidação"
            >
              <span class="material-symbols-outlined text-[18px] text-error">close</span>
            </md-icon-button>
          </div>
        `;
      })
      .join('');

    const fiadoHtml =
      report.fiadoDebtors.length === 0
        ? ''
        : `
          <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
            <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
              Fiado — A Receber Consolidado
            </h2>
            <div>
              ${report.fiadoDebtors
                .map(
                  (debtor) => `
                    <div class="flex items-center justify-between border-b border-outline-variant/40 py-2 last:border-b-0">
                      <span class="truncate pr-2 text-sm font-medium text-on-surface">${escapeHtml(debtor.debtorName)}</span>
                      <span class="shrink-0 text-xs font-semibold text-primary">
                        ${formatCentsToBRL(debtor.totalCents)} (${debtor.orderCount === 1 ? '1 ped.' : `${debtor.orderCount} peds.`})
                      </span>
                    </div>
                  `,
                )
                .join('')}
            </div>
          </section>
        `;

    return `
      ${actionsBarHtml}

      <div class="grid grid-cols-3 gap-2.5">
        <div class="rounded-3xl bg-primary-container p-3.5 text-on-primary-container">
          <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">Total Geral</p>
          <p class="mt-0.5 text-xl font-bold">${formatCentsToBRL(report.totalRevenueCents)}</p>
        </div>
        <div class="rounded-3xl bg-secondary-container p-3.5 text-on-secondary-container">
          <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">Pedidos</p>
          <p class="mt-0.5 text-xl font-bold">${report.totalOrders}</p>
        </div>
        <div class="rounded-3xl bg-surface-container-high p-3.5 text-on-surface">
          <p class="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Caixas</p>
          <p class="mt-0.5 text-xl font-bold">${report.closureCount}</p>
        </div>
      </div>

      <section class="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <h2 class="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Conferência Geral de Dinheiro
          </h2>
          <span class="rounded-full px-2.5 py-0.5 text-xs font-bold ${getDiffBadgeClasses(totalDiff.status)}">
            ${escapeHtml(totalDiff.label)}
          </span>
        </div>
        <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div class="rounded-2xl bg-surface-container p-3">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Saldo Inicial</p>
            <p class="mt-0.5 text-base font-bold text-on-surface">${formatCentsToBRL(report.totalOpeningCashCents)}</p>
          </div>
          <div class="rounded-2xl bg-surface-container p-3">
            <p class="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">Esperado</p>
            <p class="mt-0.5 text-base font-bold text-on-surface">${formatCentsToBRL(report.totalExpectedCashCents)}</p>
          </div>
          <div class="rounded-2xl bg-primary-container/75 p-3 text-on-primary-container">
            <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">Contado Geral</p>
            <p class="mt-0.5 text-base font-bold">${formatCentsToBRL(report.totalCountedCashCents)}</p>
          </div>
        </div>
        ${priorNoteHtml}
      </section>

      <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
          Caixas Incluídos (${report.closureCount})
        </h2>
        <div>
          ${entriesListHtml}
        </div>
      </section>

      <div class="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento (Geral)
          </h2>
          <div class="space-y-3">
            ${renderPaymentMethodBars({
              totalRevenueCents: report.totalRevenueCents,
              totalOrders: report.totalOrders,
              byPaymentMethod: report.byPaymentMethod,
              productRanking: report.productRanking,
              fiadoDebtors: [],
            })}
          </div>
        </section>

        <section class="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 class="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Ranking Geral de Produtos
          </h2>
          <div>
            ${renderProductRankingRows(report.productRanking, 'Nenhum item vendido nos caixas incluídos.')}
          </div>
        </section>
      </div>

      ${fiadoHtml}

      <div class="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <md-filled-button id="consolidate-whatsapp-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">share</span>
          Compartilhar Geral no WhatsApp
        </md-filled-button>

        <md-outlined-button id="consolidate-copy-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">content_copy</span>
          Copiar Resumo Geral
        </md-outlined-button>

        <md-text-button id="consolidate-clear-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px] text-error">delete_sweep</span>
          <span class="text-error">Limpar Consolidação</span>
        </md-text-button>
      </div>
    `;
  }
}
