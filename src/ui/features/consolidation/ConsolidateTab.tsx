import { formatCashDifferenceLabel } from '../../../domain/cash-session';
import {
  buildConsolidatedReport,
  formatConsolidatedWhatsAppReport,
} from '../../../domain/consolidation';
import { formatCentsToBRL } from '../../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  SETTLED_PAYMENT_METHODS,
  type AppConfig,
  type CashRegisterSession,
  type ConsolidatedClosureEntry,
} from '../../../domain/types';
import {
  Button,
  copyReportText,
  formatSessionDateTime,
  getDiffBadgeClasses,
  IconButton,
  PaymentMethodBars,
  ProductRankingList,
  shareReportText,
} from '../../primitives';
import { useController } from '../../store/controller-context';

export interface ConsolidateTabProps {
  consolidatedEntries: readonly ConsolidatedClosureEntry[];
  localClosedSessions: readonly CashRegisterSession[];
  config: AppConfig | undefined;
  onScanQr: () => void;
  onImportManual: () => void;
  onClearAll: () => void;
}

/**
 * Multi-device closing consolidation tab showing unified cash totals,
 * included devices/shifts, consolidated payment bars, ranking, and WhatsApp summary.
 */
export function ConsolidateTab({
  consolidatedEntries,
  localClosedSessions,
  config,
  onScanQr,
  onImportManual,
  onClearAll,
}: ConsolidateTabProps) {
  const controller = useController();

  const includedIds = new Set(consolidatedEntries.map((entry) => entry.id));
  const missingLocalCount = localClosedSessions.filter((s) => !includedIds.has(s.id)).length;

  const localPromptBanner =
    missingLocalCount > 0 ? (
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-primary/30 bg-primary-container/35 px-3.5 py-2.5">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="material-symbols-outlined shrink-0 text-[20px] text-primary">
            smartphone
          </span>
          <p className="text-xs font-semibold text-on-surface">
            Este aparelho tem {missingLocalCount}{' '}
            {missingLocalCount === 1 ? 'fechamento pronto' : 'fechamentos prontos'}
          </p>
        </div>
        <Button
          variant="tonal"
          onClick={() => void controller.includeAllLocalClosedSessions()}
        >
          Incluir (+{missingLocalCount})
        </Button>
      </div>
    ) : null;

  if (consolidatedEntries.length === 0) {
    return (
      <>
        {localPromptBanner}

        <section className="flex flex-col items-center rounded-3xl border border-outline-variant/60 bg-surface-container-low px-5 py-10 text-center">
          <span className="material-symbols-outlined mb-2 text-4xl text-primary">hub</span>
          <h2 className="text-base font-bold text-on-surface">Consolidar Vários Caixas</h2>
          <p className="mt-1 max-w-md text-xs text-on-surface-variant">
            Leia o <strong>QR Code</strong> dos outros aparelhos ou importe links do WhatsApp e
            arquivos <code>.json</code> para somar tudo em um só relatório.
          </p>
          <div className="mt-4 flex w-full max-w-xs flex-col gap-2">
            <Button className="w-full" icon="qr_code_scanner" onClick={onScanQr}>
              Ler QR Code
            </Button>
            <Button variant="outlined" className="w-full" icon="input" onClick={onImportManual}>
              Usar link ou arquivo .json
            </Button>
          </div>
        </section>
      </>
    );
  }

  const actionsBar = (
    <div className="grid grid-cols-2 gap-2 sm:flex sm:items-center">
      <Button icon="qr_code_scanner" onClick={onScanQr}>
        Ler QR Code
      </Button>

      <Button variant="tonal" icon="input" onClick={onImportManual}>
        Link / .json
      </Button>
    </div>
  );

  const report = buildConsolidatedReport(consolidatedEntries);
  const totalDiff = formatCashDifferenceLabel(report.totalCashDifferenceCents);
  const priorMethods = SETTLED_PAYMENT_METHODS.filter(
    (method) => report.priorFiadoReceipts[method] > 0,
  );
  const consolidatedText = config ? formatConsolidatedWhatsAppReport(config, report) : '';

  return (
    <>
      {localPromptBanner}
      {actionsBar}

      <div className="grid grid-cols-3 gap-2.5">
        <div className="rounded-3xl bg-primary-container p-3.5 text-on-primary-container">
          <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Total Geral</p>
          <p className="mt-0.5 text-xl font-bold">{formatCentsToBRL(report.totalRevenueCents)}</p>
        </div>
        <div className="rounded-3xl bg-secondary-container p-3.5 text-on-secondary-container">
          <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Pedidos</p>
          <p className="mt-0.5 text-xl font-bold">{report.totalOrders}</p>
        </div>
        <div className="rounded-3xl bg-surface-container-high p-3.5 text-on-surface">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
            Caixas
          </p>
          <p className="mt-0.5 text-xl font-bold">{report.closureCount}</p>
        </div>
      </div>

      <section className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Conferência Geral de Dinheiro
          </h2>
          <span
            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${getDiffBadgeClasses(totalDiff.status)}`}
          >
            {totalDiff.label}
          </span>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          <div className="rounded-2xl bg-surface-container p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Saldo Inicial
            </p>
            <p className="mt-0.5 text-base font-bold text-on-surface">
              {formatCentsToBRL(report.totalOpeningCashCents)}
            </p>
          </div>
          <div className="rounded-2xl bg-surface-container p-3">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
              Esperado
            </p>
            <p className="mt-0.5 text-base font-bold text-on-surface">
              {formatCentsToBRL(report.totalExpectedCashCents)}
            </p>
          </div>
          <div className="rounded-2xl bg-primary-container/75 p-3 text-on-primary-container">
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              Contado Geral
            </p>
            <p className="mt-0.5 text-base font-bold">
              {formatCentsToBRL(report.totalCountedCashCents)}
            </p>
          </div>
        </div>

        {report.priorFiadoTotalCents > 0 ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-secondary-container/70 px-3.5 py-2 text-xs text-on-secondary-container">
            <span className="font-semibold">
              +{formatCentsToBRL(report.priorFiadoTotalCents)} recebidos de fiado anterior
            </span>
            <span>
              {priorMethods
                .map((m) => `${PAYMENT_METHOD_LABELS[m]} ${formatCentsToBRL(report.priorFiadoReceipts[m])}`)
                .join(' • ')}
            </span>
          </div>
        ) : null}
      </section>

      <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
          Caixas Incluídos ({report.closureCount})
        </h2>
        <div>
          {report.entries.map((entry) => {
            const { session } = entry;
            const closing = session.closing;
            if (!closing) {
              return null;
            }
            const diff = formatCashDifferenceLabel(closing.cashDifferenceCents);
            const title =
              session.label ||
              `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;

            return (
              <div
                key={entry.id}
                className="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/40 py-2.5 last:border-b-0"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="truncate text-sm font-bold text-on-surface">{title}</p>
                    <span className="rounded-full bg-surface-container-highest px-2 py-0.5 text-[10px] font-semibold text-on-surface-variant">
                      {entry.source === 'local' ? 'Este aparelho' : 'Importado'}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getDiffBadgeClasses(diff.status)}`}
                    >
                      {diff.label}
                    </span>
                  </div>
                  <p className="text-xs text-on-surface-variant">
                    {session.operatorName ? `${session.operatorName} • ` : ''}
                    Vendas:{' '}
                    <span className="font-semibold text-on-surface">
                      {formatCentsToBRL(closing.summary.totalRevenueCents)}
                    </span>{' '}
                    • Contado:{' '}
                    <span className="font-semibold text-on-surface">
                      {formatCentsToBRL(closing.countedCashCents)}
                    </span>{' '}
                    ({formatSessionDateTime(closing.closedAt)})
                  </p>
                </div>

                <IconButton
                  icon="close"
                  iconClassName="text-[18px] text-error"
                  aria-label="Remover caixa da consolidação"
                  onClick={() => void controller.removeConsolidatedClosure(entry.id)}
                />
              </div>
            );
          })}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 className="mb-3 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento (Geral)
          </h2>
          <PaymentMethodBars
            summary={{
              totalRevenueCents: report.totalRevenueCents,
              totalOrders: report.totalOrders,
              byPaymentMethod: report.byPaymentMethod,
              productRanking: report.productRanking,
              fiadoDebtors: [],
            }}
          />
        </section>

        <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Ranking Geral de Produtos
          </h2>
          <ProductRankingList
            ranking={report.productRanking}
            emptyText="Nenhum item vendido nos caixas incluídos."
          />
        </section>
      </div>

      {report.fiadoDebtors.length > 0 ? (
        <section className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
          <h2 className="mb-2 text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Fiado — A Receber Consolidado
          </h2>
          <div>
            {report.fiadoDebtors.map((debtor) => (
              <div
                key={debtor.debtorName}
                className="flex items-center justify-between border-b border-outline-variant/40 py-2 last:border-b-0"
              >
                <span className="truncate pr-2 text-sm font-medium text-on-surface">
                  {debtor.debtorName}
                </span>
                <span className="shrink-0 text-xs font-semibold text-primary">
                  {formatCentsToBRL(debtor.totalCents)} (
                  {debtor.orderCount === 1 ? '1 ped.' : `${debtor.orderCount} peds.`})
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
        <Button
          icon="share"
          disabled={!config}
          onClick={() =>
            config &&
            void shareReportText(`Fechamento Geral - ${config.eventName}`, consolidatedText)
          }
        >
          Compartilhar Resumo
        </Button>

        <Button
          variant="outlined"
          icon="content_copy"
          disabled={!config}
          onClick={() =>
            void copyReportText(
              consolidatedText,
              controller,
              'Resumo geral copiado para a área de transferência!',
            )
          }
        >
          Copiar Texto
        </Button>

        <Button variant="text" danger icon="delete_sweep" onClick={onClearAll}>
          Limpar
        </Button>
      </div>
    </>
  );
}
