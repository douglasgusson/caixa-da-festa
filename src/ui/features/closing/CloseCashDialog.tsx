import { useEffect, useMemo, useState } from 'react';
import { computeSessionMetrics, formatCashDifferenceLabel } from '../../../domain/cash-session';
import {
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../../domain/currency';
import type { CashRegisterSession, Sale } from '../../../domain/types';
import { Button, Chip, Dialog, getDiffBadgeClasses, TextField } from '../../primitives';
import { useController } from '../../store/controller-context';

export interface CloseCashDialogProps {
  open: boolean;
  session: CashRegisterSession | undefined;
  allSales: readonly Sale[];
  onClose: () => void;
  onClosed?: (closedSession: CashRegisterSession) => void;
}

/**
 * Declarative modal for physical cash reconciliation and finalizing the open shift.
 */
export function CloseCashDialog({
  open,
  session,
  allSales,
  onClose,
  onClosed,
}: CloseCashDialogProps) {
  const controller = useController();

  const [countedCashText, setCountedCashText] = useState('');
  const [closingNotes, setClosingNotes] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const metrics = useMemo(
    () => (session ? computeSessionMetrics(session, allSales) : null),
    [session, allSales],
  );

  useEffect(() => {
    if (!open) {
      return;
    }
    setCountedCashText('');
    setClosingNotes('');
    setError('');
    setSubmitting(false);
  }, [open]);

  if (!open || !session || !metrics) {
    return null;
  }

  const cashFromSales = metrics.report.byPaymentMethod.cash.totalCents;
  const cashFromPriorFiado = metrics.priorFiadoReceipts.cash;
  const trimmed = countedCashText.trim();
  const parsedCounted = trimmed.length > 0 ? parseBRLInputToCents(trimmed) : null;
  const diffInfo =
    parsedCounted !== null && parsedCounted >= 0
      ? formatCashDifferenceLabel(parsedCounted - metrics.expectedCashCents)
      : null;

  const isConfirmDisabled = submitting || parsedCounted === null || parsedCounted < 0;

  const handleConfirm = async (): Promise<void> => {
    if (isConfirmDisabled || parsedCounted === null) {
      return;
    }
    setSubmitting(true);
    const result = await controller.closeCashSession({
      countedCashCents: parsedCounted,
      closingNotes,
    });
    setSubmitting(false);

    if (!result.ok || !result.session) {
      setError(result.error ?? 'Erro ao fechar caixa.');
      return;
    }

    if (onClosed) {
      onClosed(result.session);
    } else {
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">lock</span>
          <span>Fechar Caixa</span>
        </div>
      }
      actions={
        <>
          <Button variant="text" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={isConfirmDisabled}>
            Confirmar Fechamento
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="space-y-1.5 rounded-2xl bg-surface-container-low p-3.5 text-xs">
          <p className="font-bold uppercase tracking-wide text-on-surface-variant">
            Conferência de Dinheiro
          </p>
          <div className="flex justify-between text-on-surface-variant">
            <span>Saldo inicial (fundo de troco)</span>
            <span className="font-semibold text-on-surface">
              {formatCentsToBRL(session.openingCashCents)}
            </span>
          </div>
          <div className="flex justify-between text-on-surface-variant">
            <span>Entradas em dinheiro (vendas)</span>
            <span className="font-semibold text-on-surface">
              + {formatCentsToBRL(cashFromSales)}
            </span>
          </div>
          {cashFromPriorFiado > 0 ? (
            <div className="flex justify-between text-on-surface-variant">
              <span>Recebimentos de fiado anterior (dinheiro)</span>
              <span className="font-semibold text-on-surface">
                + {formatCentsToBRL(cashFromPriorFiado)}
              </span>
            </div>
          ) : null}
          <div className="flex justify-between border-t border-outline-variant/60 pt-1.5 text-sm font-bold text-on-surface">
            <span>Esperado em dinheiro</span>
            <span className="text-primary">{formatCentsToBRL(metrics.expectedCashCents)}</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Contagem Física
          </span>
          <Chip
            selected={parsedCounted === metrics.expectedCashCents}
            onClick={() => {
              setCountedCashText(formatCentsToInput(metrics.expectedCashCents));
              setError('');
            }}
          >
            Bateu exato ({formatCentsToBRL(metrics.expectedCashCents)})
          </Chip>
        </div>

        <TextField
          label="Dinheiro contado no caixa (R$)"
          inputMode="decimal"
          placeholder={formatCentsToInput(metrics.expectedCashCents)}
          value={countedCashText}
          onChange={(val) => {
            setCountedCashText(val);
            setError('');
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleConfirm();
            }
          }}
        />

        {diffInfo ? (
          <div
            className={`flex items-center justify-between rounded-2xl px-4 py-3 text-sm font-bold ${getDiffBadgeClasses(diffInfo.status)}`}
          >
            <span>Diferença de caixa</span>
            <span>{diffInfo.label}</span>
          </div>
        ) : (
          <div className="flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant">
            <span>Informe o valor contado na gaveta</span>
            <span>—</span>
          </div>
        )}

        <TextField
          label="Observações do fechamento (opcional)"
          placeholder="Ex.: Retirada de troco, observação de diferença..."
          maxLength={160}
          value={closingNotes}
          onChange={setClosingNotes}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleConfirm();
            }
          }}
        />

        {error ? <p className="text-xs font-semibold text-error">{error}</p> : null}
      </div>
    </Dialog>
  );
}
