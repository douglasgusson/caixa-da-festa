import {
  computeSessionMetrics,
  formatCashDifferenceLabel,
  formatSessionWhatsAppReport,
} from '../../domain/cash-session';
import {
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  SETTLED_PAYMENT_METHODS,
  type AppConfig,
  type CashRegisterSession,
  type ProductRankingItem,
  type Sale,
  type SaleSummaryReport,
} from '../../domain/types';
import { escapeHtml, type UIController } from '../store/ui-controller';
import { openShareClosureDialog } from './consolidation-dialogs';

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

type MdTextFieldElement = HTMLElement & {
  value: string;
  focus: () => void;
};

const QUICK_OPENING_CASH_CENTS = [0, 5000, 10000, 15000, 20000] as const;

export function formatSessionDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const dateStr = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dateStr} • ${timeStr}`;
}

export function renderPaymentMethodBars(summary: SaleSummaryReport): string {
  return PAYMENT_METHODS.map((method) => {
    const item = summary.byPaymentMethod[method];
    return `
      <div class="space-y-1">
        <div class="flex items-center justify-between text-sm">
          <span class="font-medium text-on-surface">${PAYMENT_METHOD_LABELS[method]}</span>
          <span class="font-semibold text-on-surface">
            ${formatCentsToBRL(item.totalCents)}
            <span class="text-xs font-normal text-on-surface-variant">(${item.count}x • ${item.percentage}%)</span>
          </span>
        </div>
        <div class="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
          <div
            class="h-full rounded-full bg-primary transition-all"
            style="width: ${Math.min(100, Math.max(0, item.percentage))}%"
          ></div>
        </div>
      </div>
    `;
  }).join('');
}

export function renderProductRankingRows(
  ranking: readonly ProductRankingItem[],
  emptyText = 'Nenhuma venda registrada neste turno.',
): string {
  if (ranking.length === 0) {
    return `<p class="text-sm text-on-surface-variant">${escapeHtml(emptyText)}</p>`;
  }
  return ranking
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
}

export async function shareReportText(title: string, text: string): Promise<void> {
  if (!text) {
    return;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

export async function copyReportText(
  text: string,
  controller: UIController,
  successMsg = 'Resumo copiado para a área de transferência!',
): Promise<void> {
  if (!text) {
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    controller.showToast(successMsg, 'success');
  } catch {
    controller.showToast('Não foi possível copiar o resumo.', 'error');
  }
}

export function getDiffBadgeClasses(status: 'exact' | 'surplus' | 'shortage'): string {
  if (status === 'exact') {
    return 'bg-primary-container text-on-primary-container';
  }
  if (status === 'surplus') {
    return 'bg-secondary-container text-on-secondary-container';
  }
  return 'bg-error-container text-on-error-container';
}

/**
 * Opens the modal to initialize a cash register session with an opening cash balance (fundo de troco).
 */
export function openOpenCashSessionDialog(
  host: HTMLElement,
  controller: UIController,
  onOpened?: (session: CashRegisterSession) => void,
): void {
  let openingCashText = '0,00';
  let selectedQuickCents: number | null = 0;
  let submitting = false;
  let pendingAfterClose: (() => void) | null = null;

  const activeChipClass =
    'rounded-full border border-primary bg-primary-container px-3 py-1.5 text-xs font-semibold text-on-primary-container transition-colors';
  const inactiveChipClass =
    'rounded-full border border-outline-variant bg-surface-container-low px-3 py-1.5 text-xs font-semibold text-on-surface transition-colors';

  const quickChipsHtml = QUICK_OPENING_CASH_CENTS.map((cents) => {
    const isSelected = selectedQuickCents === cents;
    return `
      <button
        type="button"
        data-open-quick-cash="${cents}"
        aria-pressed="${isSelected ? 'true' : 'false'}"
        class="${isSelected ? activeChipClass : inactiveChipClass}"
      >
        ${cents === 0 ? 'R$ 0' : formatCentsCompactBRL(cents)}
      </button>
    `;
  }).join('');

  host.innerHTML = `
    <md-dialog id="open-cash-session-dialog">
      <div slot="headline" class="flex items-center gap-2 text-lg font-bold text-on-surface">
        <span class="material-symbols-outlined text-primary">lock_open</span>
        <span>Abrir Caixa</span>
      </div>
      <div slot="content" class="flex flex-col gap-3.5">
        <p class="text-xs text-on-surface-variant">
          Informe quanto há em dinheiro na gaveta/caixa para troco no início do turno.
        </p>

        <div>
          <p class="mb-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Atalhos de Fundo de Troco
          </p>
          <div class="flex flex-wrap gap-1.5">
            ${quickChipsHtml}
          </div>
        </div>

        <md-outlined-text-field
          id="open-cash-amount-input"
          label="Saldo inicial em dinheiro (R$)"
          inputmode="decimal"
          value="${escapeHtml(openingCashText)}"
        ></md-outlined-text-field>

        <md-outlined-text-field
          id="open-cash-label-input"
          label="Identificação do turno (opcional)"
          placeholder="Ex.: Sábado Manhã, Barraca 1"
          maxlength="40"
        ></md-outlined-text-field>

        <md-outlined-text-field
          id="open-cash-operator-input"
          label="Responsável (opcional)"
          placeholder="Ex.: Maria"
          maxlength="40"
        ></md-outlined-text-field>

        <p id="open-cash-error" class="hidden text-xs font-semibold text-error"></p>
      </div>
      <div slot="actions" class="flex items-center justify-end gap-2">
        <md-text-button id="open-cash-cancel-btn">Cancelar</md-text-button>
        <md-filled-button id="open-cash-confirm-btn">Abrir Caixa</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#open-cash-session-dialog');
  const amountInput = host.querySelector<MdTextFieldElement>('#open-cash-amount-input');
  const labelInput = host.querySelector<MdTextFieldElement>('#open-cash-label-input');
  const operatorInput = host.querySelector<MdTextFieldElement>('#open-cash-operator-input');
  const errEl = host.querySelector<HTMLElement>('#open-cash-error');
  const confirmBtn = host.querySelector<HTMLElement & { disabled: boolean }>('#open-cash-confirm-btn');
  const quickBtns = host.querySelectorAll<HTMLButtonElement>('[data-open-quick-cash]');

  const syncChipHighlights = (): void => {
    quickBtns.forEach((btn) => {
      const cents = Number.parseInt(btn.dataset.openQuickCash ?? '-1', 10);
      const isSelected = selectedQuickCents === cents;
      btn.className = isSelected ? activeChipClass : inactiveChipClass;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
  };

  quickBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cents = Number.parseInt(btn.dataset.openQuickCash ?? '0', 10);
      selectedQuickCents = cents;
      openingCashText = formatCentsToInput(cents);
      if (amountInput) {
        amountInput.value = openingCashText;
      }
      if (errEl) {
        errEl.classList.add('hidden');
      }
      syncChipHighlights();
    });
  });

  amountInput?.addEventListener('input', () => {
    openingCashText = amountInput.value;
    const parsed = parseBRLInputToCents(openingCashText);
    selectedQuickCents =
      parsed !== null && (QUICK_OPENING_CASH_CENTS as readonly number[]).includes(parsed)
        ? parsed
        : null;
    if (errEl) {
      errEl.classList.add('hidden');
    }
    syncChipHighlights();
  });

  const submitOpen = async (): Promise<void> => {
    if (submitting) {
      return;
    }
    const parsed = parseBRLInputToCents(amountInput?.value ?? openingCashText);
    if (parsed === null || parsed < 0) {
      if (errEl) {
        errEl.textContent = 'Informe um saldo inicial válido (ex.: 0,00 ou 100,00).';
        errEl.classList.remove('hidden');
      }
      return;
    }

    submitting = true;
    if (confirmBtn) {
      confirmBtn.disabled = true;
    }
    const result = await controller.openCashSession({
      openingCashCents: parsed,
      label: labelInput?.value,
      operatorName: operatorInput?.value,
    });
    submitting = false;
    if (confirmBtn) {
      confirmBtn.disabled = false;
    }

    if (!result.ok || !result.session) {
      if (errEl) {
        errEl.textContent = result.error ?? 'Não foi possível abrir o caixa.';
        errEl.classList.remove('hidden');
      }
      return;
    }

    const openedSession = result.session;
    pendingAfterClose = () => {
      onOpened?.(openedSession);
    };
    dialog?.close();
  };

  [amountInput, labelInput, operatorInput].forEach((field) => {
    field?.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void submitOpen();
      }
    });
  });

  host.querySelector<HTMLElement>('#open-cash-cancel-btn')?.addEventListener('click', () => {
    dialog?.close();
  });

  confirmBtn?.addEventListener('click', () => {
    void submitOpen();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
    const cb = pendingAfterClose;
    pendingAfterClose = null;
    cb?.();
  });

  dialog?.show();
}

/**
 * Opens the modal to reconcile counted cash and finalize/close the active cash register session.
 */
export function openCloseCashSessionDialog(
  host: HTMLElement,
  session: CashRegisterSession,
  allSales: readonly Sale[],
  controller: UIController,
  onClosed?: (closedSession: CashRegisterSession) => void,
): void {
  const metrics = computeSessionMetrics(session, allSales);
  let countedCashText = '';
  let submitting = false;
  let pendingAfterClose: (() => void) | null = null;

  const cashFromSales = metrics.report.byPaymentMethod.cash.totalCents;
  const cashFromPriorFiado = metrics.priorFiadoReceipts.cash;

  host.innerHTML = `
    <md-dialog id="close-cash-session-dialog">
      <div slot="headline" class="flex items-center gap-2 text-lg font-bold text-on-surface">
        <span class="material-symbols-outlined text-primary">lock</span>
        <span>Fechar Caixa</span>
      </div>
      <div slot="content" class="flex flex-col gap-3.5">
        <div class="space-y-1.5 rounded-2xl bg-surface-container-low p-3.5 text-xs">
          <p class="font-bold uppercase tracking-wide text-on-surface-variant">Conferência de Dinheiro</p>
          <div class="flex justify-between text-on-surface-variant">
            <span>Saldo inicial (fundo de troco)</span>
            <span class="font-semibold text-on-surface">${formatCentsToBRL(session.openingCashCents)}</span>
          </div>
          <div class="flex justify-between text-on-surface-variant">
            <span>Entradas em dinheiro (vendas)</span>
            <span class="font-semibold text-on-surface">+ ${formatCentsToBRL(cashFromSales)}</span>
          </div>
          ${
            cashFromPriorFiado > 0
              ? `<div class="flex justify-between text-on-surface-variant">
                  <span>Recebimentos de fiado anterior (dinheiro)</span>
                  <span class="font-semibold text-on-surface">+ ${formatCentsToBRL(cashFromPriorFiado)}</span>
                </div>`
              : ''
          }
          <div class="flex justify-between border-t border-outline-variant/60 pt-1.5 text-sm font-bold text-on-surface">
            <span>Esperado em dinheiro</span>
            <span class="text-primary">${formatCentsToBRL(metrics.expectedCashCents)}</span>
          </div>
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2">
          <span class="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Contagem Física
          </span>
          <button
            type="button"
            id="close-cash-exact-chip"
            class="rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container"
          >
            Bateu exato (${formatCentsToBRL(metrics.expectedCashCents)})
          </button>
        </div>

        <md-outlined-text-field
          id="close-cash-counted-input"
          label="Dinheiro contado no caixa (R$)"
          inputmode="decimal"
          placeholder="${escapeHtml(formatCentsToInput(metrics.expectedCashCents))}"
          value=""
        ></md-outlined-text-field>

        <div
          id="close-cash-diff-banner"
          class="flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant"
        >
          <span>Informe o valor contado na gaveta</span>
          <span>—</span>
        </div>

        <md-outlined-text-field
          id="close-cash-notes-input"
          label="Observações do fechamento (opcional)"
          placeholder="Ex.: Retirada de troco, observação de diferença..."
          maxlength="160"
        ></md-outlined-text-field>

        <p id="close-cash-error" class="hidden text-xs font-semibold text-error"></p>
      </div>
      <div slot="actions" class="flex items-center justify-end gap-2">
        <md-text-button id="close-cash-cancel-btn">Cancelar</md-text-button>
        <md-filled-button id="close-cash-confirm-btn" disabled>Confirmar Fechamento</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#close-cash-session-dialog');
  const countedInput = host.querySelector<MdTextFieldElement>('#close-cash-counted-input');
  const notesInput = host.querySelector<MdTextFieldElement>('#close-cash-notes-input');
  const diffBanner = host.querySelector<HTMLElement>('#close-cash-diff-banner');
  const errEl = host.querySelector<HTMLElement>('#close-cash-error');
  const confirmBtn = host.querySelector<HTMLElement & { disabled: boolean }>('#close-cash-confirm-btn');
  const exactChip = host.querySelector<HTMLButtonElement>('#close-cash-exact-chip');

  const exactChipActive =
    'rounded-full border border-primary bg-primary-container px-3 py-1 text-xs font-semibold text-on-primary-container transition-colors';
  const exactChipInactive =
    'rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 text-xs font-semibold text-on-surface transition-colors hover:bg-surface-container';

  const updateDifferenceFeedback = (): void => {
    const trimmed = countedCashText.trim();
    const parsed = trimmed.length > 0 ? parseBRLInputToCents(trimmed) : null;

    if (exactChip) {
      exactChip.className =
        parsed === metrics.expectedCashCents ? exactChipActive : exactChipInactive;
    }

    if (diffBanner) {
      if (parsed === null || parsed < 0) {
        diffBanner.className =
          'flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant';
        diffBanner.innerHTML = '<span>Informe o valor contado na gaveta</span><span>—</span>';
      } else {
        const diff = parsed - metrics.expectedCashCents;
        const diffInfo = formatCashDifferenceLabel(diff);
        diffBanner.className = `flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${getDiffBadgeClasses(diffInfo.status)}`;
        diffBanner.innerHTML = `<span>Diferença de caixa</span><span>${escapeHtml(diffInfo.label)}</span>`;
      }
    }

    if (confirmBtn) {
      confirmBtn.disabled = submitting || parsed === null || parsed < 0;
    }
  };

  exactChip?.addEventListener('click', () => {
    countedCashText = formatCentsToInput(metrics.expectedCashCents);
    if (countedInput) {
      countedInput.value = countedCashText;
    }
    if (errEl) {
      errEl.classList.add('hidden');
    }
    updateDifferenceFeedback();
  });

  countedInput?.addEventListener('input', () => {
    countedCashText = countedInput.value;
    if (errEl) {
      errEl.classList.add('hidden');
    }
    updateDifferenceFeedback();
  });

  const submitClose = async (): Promise<void> => {
    const parsed = countedCashText.trim().length > 0 ? parseBRLInputToCents(countedCashText) : null;
    if (submitting || parsed === null || parsed < 0) {
      return;
    }

    submitting = true;
    updateDifferenceFeedback();
    const result = await controller.closeCashSession({
      countedCashCents: parsed,
      closingNotes: notesInput?.value,
    });
    submitting = false;

    if (!result.ok || !result.session) {
      if (errEl) {
        errEl.textContent = result.error ?? 'Erro ao fechar caixa.';
        errEl.classList.remove('hidden');
      }
      updateDifferenceFeedback();
      return;
    }

    const closedSession = result.session;
    pendingAfterClose = () => {
      onClosed?.(closedSession);
    };
    dialog?.close();
  };

  [countedInput, notesInput].forEach((field) => {
    field?.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        void submitClose();
      }
    });
  });

  host.querySelector<HTMLElement>('#close-cash-cancel-btn')?.addEventListener('click', () => {
    dialog?.close();
  });

  confirmBtn?.addEventListener('click', () => {
    void submitClose();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
    const cb = pendingAfterClose;
    pendingAfterClose = null;
    cb?.();
  });

  updateDifferenceFeedback();
  dialog?.show();
}

/**
 * Opens a read-only detail dialog displaying a closed session's immutable snapshot and sharing actions.
 */
export function openClosureDetailDialog(
  host: HTMLElement,
  session: CashRegisterSession,
  config: AppConfig | undefined,
  controller: UIController,
): void {
  const closing = session.closing;
  if (!closing) {
    return;
  }

  const diffInfo = formatCashDifferenceLabel(closing.cashDifferenceCents);
  const titleLabel =
    session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;

  const priorFiadoItems = SETTLED_PAYMENT_METHODS.filter(
    (method) => closing.priorFiadoReceipts[method] > 0,
  )
    .map(
      (method) =>
        `<div class="flex justify-between text-xs text-on-surface-variant">
          <span>${PAYMENT_METHOD_LABELS[method]}</span>
          <span class="font-semibold text-on-surface">${formatCentsToBRL(closing.priorFiadoReceipts[method])}</span>
        </div>`,
    )
    .join('');

  const fiadoDebtorsHtml =
    closing.summary.fiadoDebtors.length === 0
      ? ''
      : `
        <div class="space-y-1.5 rounded-2xl bg-surface-container-low p-3">
          <p class="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Fiado em Aberto no Turno
          </p>
          ${closing.summary.fiadoDebtors
            .map(
              (debtor) => `
                <div class="flex justify-between text-xs">
                  <span class="truncate pr-2 text-on-surface">${escapeHtml(debtor.debtorName)}</span>
                  <span class="shrink-0 font-semibold text-primary">${formatCentsToBRL(debtor.totalCents)}</span>
                </div>
              `,
            )
            .join('')}
        </div>
      `;

  host.innerHTML = `
    <md-dialog id="closure-detail-dialog">
      <div slot="headline" class="flex items-center justify-between gap-2 text-lg font-bold text-on-surface">
        <span class="truncate">${escapeHtml(titleLabel)}</span>
        <span class="shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${getDiffBadgeClasses(diffInfo.status)}">
          ${escapeHtml(diffInfo.label)}
        </span>
      </div>
      <div slot="content" class="flex flex-col gap-3.5">
        <div class="space-y-1 rounded-2xl bg-surface-container-low p-3 text-xs text-on-surface-variant">
          <p>
            <span class="font-semibold text-on-surface">Abertura:</span> ${formatSessionDateTime(session.openedAt)}
            • <span class="font-semibold text-on-surface">Fechamento:</span> ${formatSessionDateTime(closing.closedAt)}
          </p>
          ${
            session.operatorName
              ? `<p><span class="font-semibold text-on-surface">Responsável:</span> ${escapeHtml(session.operatorName)}</p>`
              : ''
          }
        </div>

        <div class="grid grid-cols-2 gap-2.5">
          <div class="rounded-2xl bg-primary-container p-3 text-on-primary-container">
            <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">Total do Turno</p>
            <p class="mt-0.5 text-lg font-bold">${formatCentsToBRL(closing.summary.totalRevenueCents)}</p>
          </div>
          <div class="rounded-2xl bg-secondary-container p-3 text-on-secondary-container">
            <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">Pedidos</p>
            <p class="mt-0.5 text-lg font-bold">${closing.summary.totalOrders}</p>
          </div>
        </div>

        <div class="space-y-1.5 rounded-2xl bg-surface-container-low p-3 text-xs">
          <p class="font-bold uppercase tracking-wide text-on-surface-variant">Conferência de Dinheiro</p>
          <div class="flex justify-between text-on-surface-variant">
            <span>Saldo inicial</span>
            <span class="font-semibold text-on-surface">${formatCentsToBRL(session.openingCashCents)}</span>
          </div>
          <div class="flex justify-between text-on-surface-variant">
            <span>Esperado em caixa</span>
            <span class="font-semibold text-on-surface">${formatCentsToBRL(closing.expectedCashCents)}</span>
          </div>
          <div class="flex justify-between text-on-surface-variant">
            <span>Contado no fechamento</span>
            <span class="font-bold text-on-surface">${formatCentsToBRL(closing.countedCashCents)}</span>
          </div>
        </div>

        ${
          priorFiadoItems
            ? `<div class="space-y-1 rounded-2xl bg-surface-container-low p-3">
                <p class="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                  Recebimentos de Fiado Anterior
                </p>
                ${priorFiadoItems}
              </div>`
            : ''
        }

        <div class="space-y-2.5 rounded-2xl bg-surface-container-low p-3">
          <p class="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento
          </p>
          ${renderPaymentMethodBars(closing.summary)}
        </div>

        <div class="rounded-2xl bg-surface-container-low p-3">
          <p class="mb-1.5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Itens Mais Vendidos
          </p>
          ${renderProductRankingRows(closing.summary.productRanking)}
        </div>

        ${fiadoDebtorsHtml}

        ${
          closing.closingNotes
            ? `<div class="rounded-2xl bg-surface-container-low p-3 text-xs text-on-surface-variant">
                <p class="mb-0.5 font-bold uppercase tracking-wide">Observações</p>
                <p class="text-on-surface">${escapeHtml(closing.closingNotes)}</p>
              </div>`
            : ''
        }
      </div>
      <div slot="actions" class="flex flex-wrap items-center justify-end gap-2">
        ${
          config
            ? `<md-outlined-button id="closure-detail-share">QR / Consolidar</md-outlined-button>`
            : ''
        }
        <md-text-button id="closure-detail-copy">Copiar</md-text-button>
        <md-filled-tonal-button id="closure-detail-whatsapp">WhatsApp</md-filled-tonal-button>
        <md-filled-button id="closure-detail-close">Fechar</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#closure-detail-dialog');
  let pendingAfterClose: (() => void) | null = null;
  const getText = (): string =>
    config ? formatSessionWhatsAppReport(config, session) : '';

  host.querySelector<HTMLElement>('#closure-detail-share')?.addEventListener('click', () => {
    if (!config) {
      return;
    }
    pendingAfterClose = () => {
      openShareClosureDialog(host, session, config, controller);
    };
    dialog?.close();
  });

  host.querySelector<HTMLElement>('#closure-detail-copy')?.addEventListener('click', async () => {
    await copyReportText(getText(), controller, 'Fechamento copiado para a área de transferência!');
  });

  host.querySelector<HTMLElement>('#closure-detail-whatsapp')?.addEventListener('click', async () => {
    await shareReportText(`Fechamento - ${config?.eventName ?? 'Cantina'}`, getText());
  });

  host.querySelector<HTMLElement>('#closure-detail-close')?.addEventListener('click', () => {
    dialog?.close();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
    const cb = pendingAfterClose;
    pendingAfterClose = null;
    cb?.();
  });

  dialog?.show();
}
