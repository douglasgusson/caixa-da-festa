import { formatCashDifferenceLabel, formatSessionWhatsAppReport } from '../../../domain/cash-session';
import { formatCentsToBRL } from '../../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  SETTLED_PAYMENT_METHODS,
  type AppConfig,
  type CashRegisterSession,
} from '../../../domain/types';
import {
  Button,
  copyReportText,
  Dialog,
  formatSessionDateTime,
  getDiffBadgeClasses,
  PaymentMethodBars,
  ProductRankingList,
  shareReportText,
} from '../../primitives';
import { useController } from '../../store/controller-context';

export interface ClosureDetailDialogProps {
  open: boolean;
  session: CashRegisterSession | undefined;
  config: AppConfig | undefined;
  onClose: () => void;
  onShareQr: (session: CashRegisterSession) => void;
}

/**
 * Declarative read-only modal presenting a closed shift's immutable snapshot
 * with WhatsApp, Copy, and QR/Consolidate handoff actions.
 */
export function ClosureDetailDialog({
  open,
  session,
  config,
  onClose,
  onShareQr,
}: ClosureDetailDialogProps) {
  const controller = useController();

  if (!open || !session?.closing) {
    return null;
  }

  const { closing } = session;
  const diffInfo = formatCashDifferenceLabel(closing.cashDifferenceCents);
  const titleLabel =
    session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;

  const priorMethods = SETTLED_PAYMENT_METHODS.filter(
    (method) => closing.priorFiadoReceipts[method] > 0,
  );
  const reportText = config ? formatSessionWhatsAppReport(config, session) : '';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center justify-between gap-2">
          <span className="truncate">{titleLabel}</span>
          <span
            className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${getDiffBadgeClasses(diffInfo.status)}`}
          >
            {diffInfo.label}
          </span>
        </div>
      }
      actions={
        <>
          {config ? (
            <Button variant="outlined" onClick={() => onShareQr(session)}>
              QR / Consolidar
            </Button>
          ) : null}
          <Button
            variant="text"
            onClick={() =>
              void copyReportText(
                reportText,
                controller,
                'Fechamento copiado para a área de transferência!',
              )
            }
          >
            Copiar
          </Button>
          <Button
            variant="tonal"
            onClick={() =>
              void shareReportText(`Fechamento - ${config?.eventName ?? 'Cantina'}`, reportText)
            }
          >
            WhatsApp
          </Button>
          <Button onClick={onClose}>Fechar</Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="space-y-1 rounded-2xl bg-surface-container-low p-3 text-xs text-on-surface-variant">
          <p>
            <span className="font-semibold text-on-surface">Abertura:</span>{' '}
            {formatSessionDateTime(session.openedAt)} •{' '}
            <span className="font-semibold text-on-surface">Fechamento:</span>{' '}
            {formatSessionDateTime(closing.closedAt)}
          </p>
          {session.operatorName ? (
            <p>
              <span className="font-semibold text-on-surface">Responsável:</span>{' '}
              {session.operatorName}
            </p>
          ) : null}
        </div>

        <div className="grid grid-cols-2 gap-2.5">
          <div className="rounded-2xl bg-primary-container p-3 text-on-primary-container">
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">
              Total do Turno
            </p>
            <p className="mt-0.5 text-lg font-bold">
              {formatCentsToBRL(closing.summary.totalRevenueCents)}
            </p>
          </div>
          <div className="rounded-2xl bg-secondary-container p-3 text-on-secondary-container">
            <p className="text-[11px] font-semibold uppercase tracking-wide opacity-80">Pedidos</p>
            <p className="mt-0.5 text-lg font-bold">{closing.summary.totalOrders}</p>
          </div>
        </div>

        <div className="space-y-1.5 rounded-2xl bg-surface-container-low p-3 text-xs">
          <p className="font-bold uppercase tracking-wide text-on-surface-variant">
            Conferência de Dinheiro
          </p>
          <div className="flex justify-between text-on-surface-variant">
            <span>Saldo inicial</span>
            <span className="font-semibold text-on-surface">
              {formatCentsToBRL(session.openingCashCents)}
            </span>
          </div>
          <div className="flex justify-between text-on-surface-variant">
            <span>Esperado em caixa</span>
            <span className="font-semibold text-on-surface">
              {formatCentsToBRL(closing.expectedCashCents)}
            </span>
          </div>
          <div className="flex justify-between text-on-surface-variant">
            <span>Contado no fechamento</span>
            <span className="font-bold text-on-surface">
              {formatCentsToBRL(closing.countedCashCents)}
            </span>
          </div>
        </div>

        {priorMethods.length > 0 ? (
          <div className="space-y-1 rounded-2xl bg-surface-container-low p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
              Recebimentos de Fiado Anterior
            </p>
            {priorMethods.map((method) => (
              <div key={method} className="flex justify-between text-xs text-on-surface-variant">
                <span>{PAYMENT_METHOD_LABELS[method]}</span>
                <span className="font-semibold text-on-surface">
                  {formatCentsToBRL(closing.priorFiadoReceipts[method])}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        <div className="space-y-2.5 rounded-2xl bg-surface-container-low p-3">
          <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Por Forma de Pagamento
          </p>
          <PaymentMethodBars summary={closing.summary} />
        </div>

        <div className="rounded-2xl bg-surface-container-low p-3">
          <p className="mb-1.5 text-xs font-bold uppercase tracking-wide text-on-surface-variant">
            Itens Mais Vendidos
          </p>
          <ProductRankingList
            ranking={closing.summary.productRanking}
            emptyText="Nenhuma venda registrada neste turno."
          />
        </div>

        {closing.summary.fiadoDebtors.length > 0 ? (
          <div className="space-y-1.5 rounded-2xl bg-surface-container-low p-3">
            <p className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
              Fiado em Aberto no Turno
            </p>
            {closing.summary.fiadoDebtors.map((debtor) => (
              <div key={debtor.debtorName} className="flex justify-between text-xs">
                <span className="truncate pr-2 text-on-surface">{debtor.debtorName}</span>
                <span className="shrink-0 font-semibold text-primary">
                  {formatCentsToBRL(debtor.totalCents)}
                </span>
              </div>
            ))}
          </div>
        ) : null}

        {closing.closingNotes ? (
          <div className="rounded-2xl bg-surface-container-low p-3 text-xs text-on-surface-variant">
            <p className="mb-0.5 font-bold uppercase tracking-wide">Observações</p>
            <p className="text-on-surface">{closing.closingNotes}</p>
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
