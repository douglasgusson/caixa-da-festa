import { computeSessionMetrics, formatSessionWhatsAppReport } from '../../../domain/cash-session';
import { formatCentsToBRL } from '../../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  SETTLED_PAYMENT_METHODS,
  type AppConfig,
  type CashRegisterSession,
  type FiadoDebtorSummary,
  type Sale,
} from '../../../domain/types';
import {
  Button,
  copyReportText,
  formatSessionDateTime,
  PaymentMethodBars,
  ProductRankingList,
  shareReportText,
} from '../../primitives';
import { useController } from '../../store/controller-context';

export interface FiadoDebtorsCardProps {
  debtors: readonly FiadoDebtorSummary[];
  onSettle: (debtor: FiadoDebtorSummary) => void;
}

export function FiadoDebtorsCard({ debtors, onSettle }: FiadoDebtorsCardProps) {
  if (debtors.length === 0) {
    return null;
  }

  return (
    <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
      <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
        Fiado — A Receber
      </h2>
      <div>
        {debtors.map((debtor) => (
          <div
            key={debtor.debtorName}
            className="flex items-center justify-between gap-2 border-b border-outline-variant/40 py-2.5 last:border-b-0"
          >
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-on-surface">{debtor.debtorName}</p>
              <p className="text-xs text-on-surface-variant">
                {debtor.orderCount === 1 ? '1 pedido' : `${debtor.orderCount} pedidos`} •{' '}
                <span className="font-semibold text-primary">
                  {formatCentsToBRL(debtor.totalCents)}
                </span>
              </p>
            </div>
            <Button variant="tonal" className="shrink-0" onClick={() => onSettle(debtor)}>
              Receber
            </Button>
          </div>
        ))}
      </div>
    </section>
  );
}

export interface ActiveSessionViewProps {
  session: CashRegisterSession;
  allSales: readonly Sale[];
  config: AppConfig | undefined;
  fiadoDebtors: readonly FiadoDebtorSummary[];
  onCloseCash: (session: CashRegisterSession) => void;
  onSettleFiado: (debtor: FiadoDebtorSummary) => void;
  onClearSales: () => void;
}

/**
 * Displays live cash drawer reconciliation, shift KPIs, payment bars,
 * product ranking, open fiados, and partial sharing actions for an open shift.
 */
export function ActiveSessionView({
  session,
  allSales,
  config,
  fiadoDebtors,
  onCloseCash,
  onSettleFiado,
  onClearSales,
}: ActiveSessionViewProps) {
  const controller = useController();
  const metrics = computeSessionMetrics(session, allSales);
  const { report } = metrics;

  const priorMethods = SETTLED_PAYMENT_METHODS.filter(
    (method) => metrics.priorFiadoReceipts[method] > 0,
  );
  const sessionReportText = config ? formatSessionWhatsAppReport(config, session, allSales) : '';

  return (
    <>
      <section className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-full bg-primary-container px-2.5 py-0.5 text-[11px] font-bold text-on-primary-container">
                <span className="h-1.5 w-1.5 rounded-full bg-primary" />
                Caixa Aberto
              </span>
              <span className="text-sm font-bold text-on-surface">
                {session.label || 'Turno atual'}
              </span>
            </div>
            <p className="mt-1 text-xs text-on-surface-variant">
              Aberto em {formatSessionDateTime(session.openedAt)}
              {session.operatorName ? ` • Resp.: ${session.operatorName}` : ''}
            </p>
          </div>

          <Button icon="lock" className="shrink-0" onClick={() => onCloseCash(session)}>
            Fechar Caixa
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl bg-surface-container p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Saldo Inicial
            </p>
            <p className="mt-0.5 text-lg font-bold text-on-surface">
              {formatCentsToBRL(session.openingCashCents)}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-container p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Dinheiro Recebido
            </p>
            <p className="mt-0.5 text-lg font-bold text-on-surface">
              {formatCentsToBRL(metrics.cashInflowsCents)}
            </p>
          </div>
          <div className="rounded-2xl bg-primary-container/75 p-3 text-on-primary-container">
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              Esperado em Caixa
            </p>
            <p className="mt-0.5 text-lg font-bold">
              {formatCentsToBRL(metrics.expectedCashCents)}
            </p>
          </div>
        </div>

        {metrics.priorFiadoTotalCents > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary-container/70 px-3.5 py-2 text-xs text-on-secondary-container">
            <span className="font-semibold">
              +{formatCentsToBRL(metrics.priorFiadoTotalCents)} recebidos de fiado anterior neste
              turno
            </span>
            <span>
              {priorMethods
                .map((m) => `${PAYMENT_METHOD_LABELS[m]} ${formatCentsToBRL(metrics.priorFiadoReceipts[m])}`)
                .join(' • ')}
            </span>
          </div>
        ) : null}
      </section>

      <div className="grid grid-cols-2 gap-3">
        <div className="rounded-3xl bg-primary-container p-4 text-on-primary-container">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">Total Arrecadado</p>
          <p className="mt-1 text-2xl font-bold">{formatCentsToBRL(report.totalRevenueCents)}</p>
        </div>
        <div className="rounded-3xl bg-secondary-container p-4 text-on-secondary-container">
          <p className="text-xs font-semibold uppercase tracking-wide opacity-80">
            Pedidos do Turno
          </p>
          <p className="mt-1 text-2xl font-bold">{report.totalOrders}</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento
          </h2>
          <PaymentMethodBars summary={report} />
        </section>

        <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Ranking de Produtos
          </h2>
          <ProductRankingList
            ranking={report.productRanking}
            emptyText="Nenhuma venda registrada ainda."
          />
        </section>
      </div>

      <FiadoDebtorsCard debtors={fiadoDebtors} onSettle={onSettleFiado} />

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <Button
          variant="tonal"
          icon="share"
          onClick={() =>
            void shareReportText(
              `Parcial de Caixa - ${config?.eventName ?? 'Quermesse'}`,
              sessionReportText,
            )
          }
        >
          Compartilhar Parcial (WhatsApp)
        </Button>

        <Button
          variant="outlined"
          icon="content_copy"
          onClick={() => void copyReportText(sessionReportText, controller)}
        >
          Copiar Resumo
        </Button>

        <Button
          variant="text"
          danger
          icon="delete_forever"
          disabled={allSales.length === 0}
          onClick={onClearSales}
        >
          Zerar Vendas
        </Button>
      </div>
    </>
  );
}
