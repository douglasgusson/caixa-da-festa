import { formatCentsToBRL, multiplyCents } from '../../domain/currency';
import { getSaleRemainingFiadoCents } from '../../domain/report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentMethod,
  type Sale,
} from '../../domain/types';
import { escapeHtml, type UIController, type UIState } from '../store/ui-controller';

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

type MdTextFieldElement = HTMLElement & {
  value: string;
};

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

function formatSaleTimestamp(timestamp: number): string {
  const date = new Date(timestamp);
  const dateStr = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dateStr} • ${timeStr}`;
}

/**
 * Stateful Sales History view allowing filtering by payment method and removing/refunding
 * individual sales (with optional PIN protection).
 */
export class SalesView {
  private filterMethod: PaymentMethod | 'all' = 'all';
  private scopeFilter: 'current' | 'all' = 'current';

  render(container: HTMLElement, state: UIState, controller: UIController): void {
    const activeSession = controller.getActiveSession();
    const hasOtherSales = Boolean(
      activeSession && state.sales.some((sale) => sale.sessionId !== activeSession.id),
    );
    const closedSessionIds = new Set(
      state.sessions.filter((s) => s.status === 'closed').map((s) => s.id),
    );

    const scopedBase =
      activeSession && (this.scopeFilter === 'current' || !hasOtherSales)
        ? state.sales.filter((sale) => sale.sessionId === activeSession.id)
        : state.sales;

    const allSales = [...scopedBase].sort((a, b) => b.timestamp - a.timestamp);
    const filteredSales =
      this.filterMethod === 'all'
        ? allSales
        : allSales.filter((sale) => {
            if (this.filterMethod === 'fiado') {
              return (
                sale.paymentMethod === 'fiado' &&
                (getSaleRemainingFiadoCents(sale) > 0 || !(sale.fiadoPayments && sale.fiadoPayments.length > 0))
              );
            }
            return (
              sale.paymentMethod === this.filterMethod ||
              Boolean(sale.fiadoPayments?.some((payment) => payment.paymentMethod === this.filterMethod))
            );
          });

    const filteredTotalCents = filteredSales.reduce((sum, sale) => sum + sale.totalCents, 0);
    const requiresPin = Boolean(state.config?.adminPin);

    const filterOptions: Array<{ id: PaymentMethod | 'all'; label: string }> = [
      { id: 'all', label: 'Todas' },
      ...PAYMENT_METHODS.map((method) => ({ id: method, label: PAYMENT_METHOD_LABELS[method] })),
    ];

    const filterChipsHtml = filterOptions
      .map((option) => {
        const active = option.id === this.filterMethod;
        return `
          <button
            type="button"
            data-sales-filter="${option.id}"
            class="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
              active
                ? 'bg-primary text-on-primary shadow-sm'
                : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
            }"
          >
            ${escapeHtml(option.label)}
          </button>
        `;
      })
      .join('');

    const salesListHtml =
      filteredSales.length === 0
        ? `
          <div class="flex flex-col items-center justify-center rounded-3xl bg-surface-container-low px-4 py-12 text-center">
            <span class="material-symbols-outlined mb-2 text-4xl text-on-surface-variant">receipt_long</span>
            <p class="text-sm font-medium text-on-surface-variant">
              ${
                allSales.length === 0
                  ? 'Nenhuma venda registrada ainda.'
                  : 'Nenhuma venda nesta forma de pagamento.'
              }
            </p>
          </div>
        `
        : filteredSales
            .map((sale) => {
              const itemsHtml = sale.items
                .map(
                  (item) => `
                    <div class="flex justify-between text-xs text-on-surface-variant">
                      <span class="truncate pr-2">${item.quantity}x ${escapeHtml(item.name)}</span>
                      <span class="shrink-0 font-medium">${formatCentsToBRL(multiplyCents(item.priceCents, item.quantity))}</span>
                    </div>
                  `,
                )
                .join('');

              let extraInfoHtml = '';
              let statusBadgeHtml = '';
              if (sale.paymentMethod === 'cash' && sale.amountPaidCents !== undefined) {
                extraInfoHtml = `
                  <p class="text-xs text-on-surface-variant">
                    Recebido: ${formatCentsToBRL(sale.amountPaidCents)} • Troco: ${formatCentsToBRL(sale.changeCents ?? 0)}
                  </p>
                `;
              } else if (sale.paymentMethod === 'fiado') {
                const debtorLabel = escapeHtml(sale.debtorName?.trim() || 'Não informado');
                const payments = sale.fiadoPayments ?? [];
                if (payments.length > 0) {
                  const remaining = getSaleRemainingFiadoCents(sale);
                  const settledCents = sale.totalCents - remaining;
                  const breakdown = payments
                    .map(
                      (p) => `${PAYMENT_METHOD_LABELS[p.paymentMethod]} ${formatCentsToBRL(p.amountCents)}`,
                    )
                    .join(' + ');
                  if (remaining === 0) {
                    statusBadgeHtml = `
                      <span class="rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                        Quitado
                      </span>
                    `;
                    extraInfoHtml = `
                      <p class="text-xs font-semibold text-primary">Fiado (${debtorLabel}) • Quitado: ${escapeHtml(breakdown)}</p>
                    `;
                  } else {
                    extraInfoHtml = `
                      <p class="text-xs font-semibold text-primary">
                        Fiado: ${debtorLabel} • Abatido ${formatCentsToBRL(settledCents)} (${escapeHtml(breakdown)}) • Restam ${formatCentsToBRL(remaining)}
                      </p>
                    `;
                  }
                } else {
                  extraInfoHtml = `
                    <p class="text-xs font-semibold text-primary">
                      Fiado: ${debtorLabel}
                    </p>
                  `;
                }
              }

              const isClosedSessionSale = Boolean(
                sale.sessionId && closedSessionIds.has(sale.sessionId),
              );

              return `
                <article class="flex flex-col gap-2.5 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex flex-wrap items-center gap-2">
                      <span class="inline-flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-semibold text-on-secondary-container">
                        <span class="material-symbols-outlined text-[15px]">${PAYMENT_ICONS[sale.paymentMethod]}</span>
                        <span>${PAYMENT_METHOD_LABELS[sale.paymentMethod]}</span>
                      </span>
                      ${statusBadgeHtml}
                      ${
                        isClosedSessionSale
                          ? `<span class="rounded-full bg-surface-container-highest px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                              Turno fechado
                            </span>`
                          : ''
                      }
                      <span class="text-xs font-medium text-on-surface-variant">
                        ${formatSaleTimestamp(sale.timestamp)}
                      </span>
                    </div>
                    <span class="shrink-0 text-base font-bold text-on-surface">
                      ${formatCentsToBRL(sale.totalCents)}
                    </span>
                  </div>

                  <div class="space-y-1 rounded-2xl bg-surface-container px-3 py-2">
                    ${itemsHtml}
                  </div>

                  <div class="flex flex-wrap items-center justify-between gap-2">
                    <div class="min-w-0">
                      ${extraInfoHtml}
                    </div>
                    ${
                      isClosedSessionSale
                        ? ''
                        : `<md-text-button data-delete-sale="${escapeHtml(sale.id)}" class="shrink-0">
                            <span slot="icon" class="material-symbols-outlined text-[18px] text-error">delete</span>
                            <span class="text-error">Estornar / Remover</span>
                          </md-text-button>`
                    }
                  </div>
                </article>
              `;
            })
            .join('');

    const scopeToggleHtml =
      activeSession && hasOtherSales
        ? `
          <div class="flex gap-2">
            <button
              type="button"
              data-sales-scope="current"
              class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                this.scopeFilter === 'current'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
              }"
            >
              Turno atual
            </button>
            <button
              type="button"
              data-sales-scope="all"
              class="rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                this.scopeFilter === 'all'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
              }"
            >
              Todas as vendas
            </button>
          </div>
        `
        : '';

    container.innerHTML = `
      <div class="flex flex-col gap-3 pb-6">
        <div class="flex items-center justify-between rounded-3xl bg-secondary-container px-4 py-3 text-on-secondary-container">
          <div>
            <p class="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              ${filteredSales.length} ${filteredSales.length === 1 ? 'venda' : 'vendas'}
            </p>
            <p class="text-lg font-bold">${formatCentsToBRL(filteredTotalCents)}</p>
          </div>
          <span class="material-symbols-outlined text-2xl opacity-80">history</span>
        </div>

        ${scopeToggleHtml}

        <div class="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          ${filterChipsHtml}
        </div>

        <div class="grid grid-cols-1 gap-3 md:grid-cols-2">
          ${salesListHtml}
        </div>
      </div>

      <div id="sales-dialog-host"></div>
    `;

    container.querySelectorAll<HTMLButtonElement>('[data-sales-scope]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.scopeFilter = btn.dataset.salesScope as 'current' | 'all';
        this.render(container, controller.getState(), controller);
      });
    });

    container.querySelectorAll<HTMLButtonElement>('[data-sales-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.filterMethod = btn.dataset.salesFilter as PaymentMethod | 'all';
        this.render(container, controller.getState(), controller);
      });
    });

    const dialogHost = container.querySelector<HTMLElement>('#sales-dialog-host');
    if (dialogHost) {
      container.querySelectorAll<HTMLElement>('[data-delete-sale]').forEach((btn) => {
        btn.addEventListener('click', () => {
          const saleId = btn.dataset.deleteSale;
          const targetSale = allSales.find((sale) => sale.id === saleId);
          if (targetSale) {
            this.openDeleteDialog(dialogHost, targetSale, requiresPin, controller);
          }
        });
      });
    }
  }

  private openDeleteDialog(
    dialogHost: HTMLElement,
    sale: Sale,
    requiresPin: boolean,
    controller: UIController,
  ): void {
    const itemsSummary = sale.items
      .map(
        (item) =>
          `<div class="flex justify-between text-xs text-on-surface-variant">
            <span class="truncate pr-2">${item.quantity}x ${escapeHtml(item.name)}</span>
            <span class="shrink-0 font-medium">${formatCentsToBRL(multiplyCents(item.priceCents, item.quantity))}</span>
          </div>`,
      )
      .join('');

    dialogHost.innerHTML = `
      <md-dialog id="delete-sale-dialog">
        <div slot="headline">Remover esta venda?</div>
        <div slot="content" class="flex flex-col gap-3">
          <p class="text-sm text-on-surface-variant">
            Use esta opção quando a venda foi lançada por engano ou os itens/fichas foram devolvidos. O valor será abatido do fechamento.
          </p>

          <div class="space-y-1.5 rounded-2xl bg-surface-container-low p-3">
            <div class="flex items-center justify-between text-xs font-semibold text-on-surface">
              <span>${PAYMENT_METHOD_LABELS[sale.paymentMethod]} • ${formatSaleTimestamp(sale.timestamp)}</span>
              <span>${formatCentsToBRL(sale.totalCents)}</span>
            </div>
            ${itemsSummary}
          </div>

          ${
            requiresPin
              ? `<md-outlined-text-field
                  id="delete-sale-pin-input"
                  label="Digite o PIN administrativo (4 dígitos)"
                  type="password"
                  inputmode="numeric"
                  maxlength="4"
                ></md-outlined-text-field>`
              : ''
          }
          <p id="delete-sale-error" class="hidden text-xs font-semibold text-error"></p>
        </div>
        <div slot="actions">
          <md-text-button id="delete-sale-cancel">Cancelar</md-text-button>
          <md-filled-button id="delete-sale-confirm">Remover Venda</md-filled-button>
        </div>
      </md-dialog>
    `;

    const dialog = dialogHost.querySelector<MdDialogElement>('#delete-sale-dialog');
    const pinInput = dialogHost.querySelector<MdTextFieldElement>('#delete-sale-pin-input');
    const errEl = dialogHost.querySelector<HTMLElement>('#delete-sale-error');

    dialogHost.querySelector<HTMLElement>('#delete-sale-cancel')?.addEventListener('click', () => {
      dialog?.close();
    });

    dialogHost
      .querySelector<HTMLElement>('#delete-sale-confirm')
      ?.addEventListener('click', async () => {
        const result = await controller.deleteSale(sale.id, pinInput?.value ?? '');
        if (!result.ok) {
          if (errEl) {
            errEl.textContent = result.error ?? 'Erro ao remover venda.';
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
}
