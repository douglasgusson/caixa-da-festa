import { formatCashDifferenceLabel, formatSessionWhatsAppReport } from '../../../domain/cash-session';
import { formatCentsToBRL } from '../../../domain/currency';
import type { AppConfig, CashRegisterSession } from '../../../domain/types';
import {
  Button,
  copyReportText,
  formatSessionDateTime,
  getDiffBadgeClasses,
  shareReportText,
} from '../../primitives';
import { useController } from '../../store/controller-context';

export interface ClosureHistoryListProps {
  closedSessions: readonly CashRegisterSession[];
  config: AppConfig | undefined;
  onGoCurrent: () => void;
  onDetail: (session: CashRegisterSession) => void;
  onShareQr: (session: CashRegisterSession) => void;
  onDelete: (sessionId: string) => void;
}

/**
 * Displays immutable closed cash register records with details, WhatsApp,
 * Copy, QR/Consolidate handoff, and PIN-gated delete actions.
 */
export function ClosureHistoryList({
  closedSessions,
  config,
  onGoCurrent,
  onDetail,
  onShareQr,
  onDelete,
}: ClosureHistoryListProps) {
  const controller = useController();

  if (closedSessions.length === 0) {
    return (
      <section className="flex flex-col items-center rounded-3xl border border-outline-variant/60 bg-surface-container-low px-5 py-10 text-center">
        <span className="material-symbols-outlined mb-2 text-4xl text-on-surface-variant">
          receipt_long
        </span>
        <p className="text-sm font-bold text-on-surface">Nenhum fechamento registrado ainda</p>
        <p className="mt-1 max-w-md text-xs text-on-surface-variant">
          Quando você fechar um turno aberto, o registro completo com valores esperados, contados e
          vendas ficará salvo aqui.
        </p>
        <div className="mt-4">
          <Button variant="outlined" onClick={onGoCurrent}>
            Ir para Caixa Atual
          </Button>
        </div>
      </section>
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
      {closedSessions.map((session) => {
        const closing = session.closing;
        if (!closing) {
          return null;
        }
        const diffInfo = formatCashDifferenceLabel(closing.cashDifferenceCents);
        const title =
          session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;
        const reportText = config ? formatSessionWhatsAppReport(config, session) : '';

        return (
          <article
            key={session.id}
            className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-bold text-on-surface">{title}</h3>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  {formatSessionDateTime(session.openedAt)} →{' '}
                  {formatSessionDateTime(closing.closedAt)}
                </p>
                {session.operatorName ? (
                  <p className="text-xs text-on-surface-variant">Resp.: {session.operatorName}</p>
                ) : null}
              </div>
              <span
                className={`shrink-0 rounded-full px-2.5 py-0.5 text-[11px] font-bold ${getDiffBadgeClasses(diffInfo.status)}`}
              >
                {diffInfo.label}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-surface-container p-3 text-xs sm:grid-cols-4">
              <div>
                <p className="text-[11px] text-on-surface-variant">Vendas</p>
                <p className="font-bold text-on-surface">
                  {formatCentsToBRL(closing.summary.totalRevenueCents)}
                </p>
                <p className="text-[11px] text-on-surface-variant">
                  {closing.summary.totalOrders}{' '}
                  {closing.summary.totalOrders === 1 ? 'ped.' : 'peds.'}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-on-surface-variant">Saldo Inicial</p>
                <p className="font-bold text-on-surface">
                  {formatCentsToBRL(session.openingCashCents)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-on-surface-variant">Esperado</p>
                <p className="font-bold text-on-surface">
                  {formatCentsToBRL(closing.expectedCashCents)}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-on-surface-variant">Contado</p>
                <p className="font-bold text-primary">
                  {formatCentsToBRL(closing.countedCashCents)}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-1.5">
              <Button variant="text" danger onClick={() => onDelete(session.id)}>
                Remover
              </Button>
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
                variant="outlined"
                onClick={() =>
                  void shareReportText(`Fechamento - ${config?.eventName ?? 'Cantina'}`, reportText)
                }
              >
                WhatsApp
              </Button>
              <Button variant="outlined" onClick={() => onShareQr(session)}>
                QR / Consolidar
              </Button>
              <Button variant="tonal" onClick={() => onDetail(session)}>
                Detalhes
              </Button>
            </div>
          </article>
        );
      })}
    </div>
  );
}
