import { formatCentsToBRL } from '../../../domain/currency';
import { buildSaleSummaryReport, formatWhatsAppReport } from '../../../domain/report-aggregator';
import type { AppConfig, FiadoDebtorSummary, Sale } from '../../../domain/types';
import { Button, copyReportText, shareReportText } from '../../primitives';
import { useController } from '../../store/controller-context';
import { FiadoDebtorsCard } from './ActiveSessionView';

export interface ClosedSessionEmptyViewProps {
  allSales: readonly Sale[];
  closedCount: number;
  config: AppConfig | undefined;
  fiadoDebtors: readonly FiadoDebtorSummary[];
  onOpenCash: () => void;
  onGoHistory: () => void;
  onSettleFiado: (debtor: FiadoDebtorSummary) => void;
}

/**
 * Empty CTA view shown under "Caixa Atual" when no shift is open,
 * preserving access to open Fiado collections and unassigned legacy sales.
 */
export function ClosedSessionEmptyView({
  allSales,
  closedCount,
  config,
  fiadoDebtors,
  onOpenCash,
  onGoHistory,
  onSettleFiado,
}: ClosedSessionEmptyViewProps) {
  const controller = useController();
  const unassignedSales = allSales.filter((sale) => !sale.sessionId);
  const unassignedSummary =
    unassignedSales.length > 0 ? buildSaleSummaryReport(unassignedSales) : null;
  const legacyText =
    config && unassignedSummary ? formatWhatsAppReport(config, unassignedSummary) : '';

  return (
    <>
      <section className="flex flex-col items-center rounded-3xl border border-outline-variant/60 bg-surface-container-low px-5 py-8 text-center">
        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
          <span className="material-symbols-outlined text-[26px]">point_of_sale</span>
        </div>
        <h2 className="text-base font-bold text-on-surface">Caixa fechado</h2>
        <p className="mt-1 max-w-md text-xs text-on-surface-variant">
          Abra o caixa definindo o saldo inicial em dinheiro (fundo de troco) para registrar vendas
          e fazer a conferência ao final do turno.
        </p>
        <div className="mt-4 flex flex-wrap justify-center gap-2.5">
          <Button icon="lock_open" onClick={onOpenCash}>
            Abrir Caixa
          </Button>
          {closedCount > 0 ? (
            <Button variant="outlined" onClick={onGoHistory}>
              Ver {closedCount} {closedCount === 1 ? 'fechamento' : 'fechamentos'}
            </Button>
          ) : null}
        </div>
      </section>

      <FiadoDebtorsCard debtors={fiadoDebtors} onSettle={onSettleFiado} />

      {unassignedSummary ? (
        <section className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
                Vendas sem turno vinculado
              </h2>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                {unassignedSummary.totalOrders}{' '}
                {unassignedSummary.totalOrders === 1 ? 'pedido' : 'pedidos'} •{' '}
                <span className="font-bold text-on-surface">
                  {formatCentsToBRL(unassignedSummary.totalRevenueCents)}
                </span>
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outlined" onClick={() => void copyReportText(legacyText, controller)}>
                Copiar
              </Button>
              <Button
                variant="tonal"
                onClick={() =>
                  void shareReportText(`Resumo - ${config?.eventName ?? 'Quermesse'}`, legacyText)
                }
              >
                WhatsApp
              </Button>
            </div>
          </div>
        </section>
      ) : null}
    </>
  );
}
