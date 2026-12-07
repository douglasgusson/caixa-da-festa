import { useState } from 'react';
import { getActiveSession } from '../../../domain/cash-session';
import { formatCentsToBRL, multiplyCents } from '../../../domain/currency';
import { getSaleRemainingFiadoCents } from '../../../domain/report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type PaymentMethod,
  type Sale,
} from '../../../domain/types';
import { Button, PinConfirmDialog } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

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
 * Sales History view with shift scope toggle, payment method filters,
 * partial/full fiado breakdown, closed-shift immutability badge, and PIN-gated removal.
 */
export function SalesView() {
  const controller = useController();
  const state = useAppState();

  const [filterMethod, setFilterMethod] = useState<PaymentMethod | 'all'>('all');
  const [scopeFilter, setScopeFilter] = useState<'current' | 'all'>('current');
  const [saleToDelete, setSaleToDelete] = useState<Sale | null>(null);

  const activeSession = getActiveSession(state.sessions);
  const hasOtherSales = Boolean(
    activeSession && state.sales.some((sale) => sale.sessionId !== activeSession.id),
  );
  const closedSessionIds = new Set(
    state.sessions.filter((s) => s.status === 'closed').map((s) => s.id),
  );

  const scopedBase =
    activeSession && (scopeFilter === 'current' || !hasOtherSales)
      ? state.sales.filter((sale) => sale.sessionId === activeSession.id)
      : state.sales;

  const allSales = [...scopedBase].sort((a, b) => b.timestamp - a.timestamp);
  const filteredSales =
    filterMethod === 'all'
      ? allSales
      : allSales.filter((sale) => {
          if (filterMethod === 'fiado') {
            return (
              sale.paymentMethod === 'fiado' &&
              (getSaleRemainingFiadoCents(sale) > 0 ||
                !(sale.fiadoPayments && sale.fiadoPayments.length > 0))
            );
          }
          return (
            sale.paymentMethod === filterMethod ||
            Boolean(sale.fiadoPayments?.some((payment) => payment.paymentMethod === filterMethod))
          );
        });

  const filteredTotalCents = filteredSales.reduce((sum, sale) => sum + sale.totalCents, 0);
  const requiresPin = Boolean(state.config?.adminPin);

  const filterOptions: Array<{ id: PaymentMethod | 'all'; label: string }> = [
    { id: 'all', label: 'Todas' },
    ...PAYMENT_METHODS.map((method) => ({ id: method, label: PAYMENT_METHOD_LABELS[method] })),
  ];

  return (
    <>
      <div className="flex flex-col gap-3 pb-6">
        <div className="flex items-center justify-between rounded-3xl bg-secondary-container px-4 py-3 text-on-secondary-container">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              {filteredSales.length} {filteredSales.length === 1 ? 'venda' : 'vendas'}
            </p>
            <p className="text-lg font-bold">{formatCentsToBRL(filteredTotalCents)}</p>
          </div>
          <span className="material-symbols-outlined text-2xl opacity-80">history</span>
        </div>

        {activeSession && hasOtherSales ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setScopeFilter('current')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                scopeFilter === 'current'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
              }`}
            >
              Turno atual
            </button>
            <button
              type="button"
              onClick={() => setScopeFilter('all')}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                scopeFilter === 'all'
                  ? 'bg-primary-container text-on-primary-container'
                  : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
              }`}
            >
              Todas as vendas
            </button>
          </div>
        ) : null}

        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {filterOptions.map((option) => {
            const active = option.id === filterMethod;
            return (
              <button
                key={option.id}
                type="button"
                onClick={() => setFilterMethod(option.id)}
                className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
                }`}
              >
                {option.label}
              </button>
            );
          })}
        </div>

        {filteredSales.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-surface-container-low px-4 py-12 text-center">
            <span className="material-symbols-outlined mb-2 text-4xl text-on-surface-variant">
              receipt_long
            </span>
            <p className="text-sm font-medium text-on-surface-variant">
              {allSales.length === 0
                ? 'Nenhuma venda registrada ainda.'
                : 'Nenhuma venda nesta forma de pagamento.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {filteredSales.map((sale) => {
              const isClosedSessionSale = Boolean(
                sale.sessionId && closedSessionIds.has(sale.sessionId),
              );
              const payments = sale.fiadoPayments ?? [];
              const remainingFiado = sale.paymentMethod === 'fiado' ? getSaleRemainingFiadoCents(sale) : 0;
              const settledCents = sale.totalCents - remainingFiado;
              const fiadoBreakdown = payments
                .map((p) => `${PAYMENT_METHOD_LABELS[p.paymentMethod]} ${formatCentsToBRL(p.amountCents)}`)
                .join(' + ');
              const debtorLabel = sale.debtorName?.trim() || 'Não informado';
              const isFullySettledFiado =
                sale.paymentMethod === 'fiado' && payments.length > 0 && remainingFiado === 0;

              return (
                <article
                  key={sale.id}
                  className="flex flex-col gap-2.5 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded-full bg-secondary-container px-2.5 py-0.5 text-xs font-semibold text-on-secondary-container">
                        <span className="material-symbols-outlined text-[15px]">
                          {PAYMENT_ICONS[sale.paymentMethod]}
                        </span>
                        <span>{PAYMENT_METHOD_LABELS[sale.paymentMethod]}</span>
                      </span>

                      {isFullySettledFiado ? (
                        <span className="rounded-full bg-primary-container px-2 py-0.5 text-[11px] font-semibold text-on-primary-container">
                          Quitado
                        </span>
                      ) : null}

                      {isClosedSessionSale ? (
                        <span className="rounded-full bg-surface-container-highest px-2 py-0.5 text-[11px] font-semibold text-on-surface-variant">
                          Turno fechado
                        </span>
                      ) : null}

                      <span className="text-xs font-medium text-on-surface-variant">
                        {formatSaleTimestamp(sale.timestamp)}
                      </span>
                    </div>
                    <span className="shrink-0 text-base font-bold text-on-surface">
                      {formatCentsToBRL(sale.totalCents)}
                    </span>
                  </div>

                  <div className="space-y-1 rounded-2xl bg-surface-container px-3 py-2">
                    {sale.items.map((item, idx) => (
                      <div
                        key={`${sale.id}-${item.productId}-${idx}`}
                        className="flex justify-between text-xs text-on-surface-variant"
                      >
                        <span className="truncate pr-2">
                          {item.quantity}x {item.name}
                        </span>
                        <span className="shrink-0 font-medium">
                          {formatCentsToBRL(multiplyCents(item.priceCents, item.quantity))}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="min-w-0">
                      {sale.paymentMethod === 'cash' && sale.amountPaidCents !== undefined ? (
                        <p className="text-xs text-on-surface-variant">
                          Recebido: {formatCentsToBRL(sale.amountPaidCents)} • Troco:{' '}
                          {formatCentsToBRL(sale.changeCents ?? 0)}
                        </p>
                      ) : null}

                      {sale.paymentMethod === 'fiado' ? (
                        payments.length > 0 ? (
                          remainingFiado === 0 ? (
                            <p className="text-xs font-semibold text-primary">
                              Fiado ({debtorLabel}) • Quitado: {fiadoBreakdown}
                            </p>
                          ) : (
                            <p className="text-xs font-semibold text-primary">
                              Fiado: {debtorLabel} • Abatido {formatCentsToBRL(settledCents)} (
                              {fiadoBreakdown}) • Restam {formatCentsToBRL(remainingFiado)}
                            </p>
                          )
                        ) : (
                          <p className="text-xs font-semibold text-primary">Fiado: {debtorLabel}</p>
                        )
                      ) : null}
                    </div>

                    {!isClosedSessionSale ? (
                      <Button
                        variant="text"
                        danger
                        icon="delete"
                        className="shrink-0"
                        onClick={() => setSaleToDelete(sale)}
                      >
                        Estornar / Remover
                      </Button>
                    ) : null}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      <PinConfirmDialog
        open={Boolean(saleToDelete)}
        headline="Remover esta venda?"
        description="Use esta opção quando a venda foi lançada por engano ou os itens/fichas foram devolvidos. O valor será abatido do fechamento."
        confirmLabel="Remover Venda"
        requiresPin={requiresPin}
        preview={
          saleToDelete ? (
            <div className="space-y-1.5 rounded-2xl bg-surface-container-low p-3">
              <div className="flex items-center justify-between text-xs font-semibold text-on-surface">
                <span>
                  {PAYMENT_METHOD_LABELS[saleToDelete.paymentMethod]} •{' '}
                  {formatSaleTimestamp(saleToDelete.timestamp)}
                </span>
                <span>{formatCentsToBRL(saleToDelete.totalCents)}</span>
              </div>
              {saleToDelete.items.map((item, idx) => (
                <div
                  key={`${saleToDelete.id}-preview-${idx}`}
                  className="flex justify-between text-xs text-on-surface-variant"
                >
                  <span className="truncate pr-2">
                    {item.quantity}x {item.name}
                  </span>
                  <span className="shrink-0 font-medium">
                    {formatCentsToBRL(multiplyCents(item.priceCents, item.quantity))}
                  </span>
                </div>
              ))}
            </div>
          ) : null
        }
        onClose={() => setSaleToDelete(null)}
        onConfirm={(pin) => controller.deleteSale(saleToDelete!.id, pin)}
      />
    </>
  );
}
