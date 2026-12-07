import { useEffect, useMemo, useState } from 'react';
import { calculateChangeCents, suggestCashAmountsCents } from '../../../domain/cart';
import {
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  resolveEnabledPaymentMethods,
  SETTLED_PAYMENT_METHODS,
  type FiadoDebtorSummary,
  type SettledPaymentMethod,
} from '../../../domain/types';
import { Button, Chip, CurrencyInput, Dialog, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

const SETTLE_ICONS: Record<SettledPaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
};

export interface SettleFiadoDialogProps {
  open: boolean;
  debtor: FiadoDebtorSummary | undefined;
  onClose: () => void;
}

/**
 * Declarative modal for partial or full FIFO settlement of a debtor's open fiado orders.
 */
export function SettleFiadoDialog({ open, debtor, onClose }: SettleFiadoDialogProps) {
  const controller = useController();
  const state = useAppState();

  const availableMethods = useMemo<readonly SettledPaymentMethod[]>(() => {
    const configured = resolveEnabledPaymentMethods(state.config).filter(
      (method): method is SettledPaymentMethod => method !== 'fiado',
    );
    return configured.length > 0 ? configured : SETTLED_PAYMENT_METHODS;
  }, [state.config]);

  const [selectedMethod, setSelectedMethod] = useState<SettledPaymentMethod>(availableMethods[0]);
  const [amountToSettleText, setAmountToSettleText] = useState('');
  const [amountPaidText, setAmountPaidText] = useState('');
  const [selectedQuickKey, setSelectedQuickKey] = useState<string | null>('exact');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !debtor) {
      return;
    }
    const formatted = formatCentsToInput(debtor.totalCents);
    setSelectedMethod(availableMethods[0]);
    setAmountToSettleText(formatted);
    setAmountPaidText(formatted);
    setSelectedQuickKey('exact');
    setSubmitting(false);
  }, [open, debtor, availableMethods]);

  if (!open || !debtor) {
    return null;
  }

  const halfCents = debtor.totalCents >= 200 ? Math.floor(debtor.totalCents / 2) : null;
  const parsedSettle = parseBRLInputToCents(amountToSettleText);
  const validSettleCents =
    parsedSettle !== null && parsedSettle > 0 && parsedSettle <= debtor.totalCents
      ? parsedSettle
      : null;

  const effectiveTarget = validSettleCents ?? 0;
  const suggestedCash = suggestCashAmountsCents(Math.max(0, validSettleCents ?? debtor.totalCents));
  const parsedPaid = parseBRLInputToCents(amountPaidText);
  const calc = calculateChangeCents(effectiveTarget, parsedPaid ?? 0);
  const cashInvalid = selectedMethod === 'cash' && (parsedPaid === null || !calc.sufficient);
  const isConfirmDisabled = submitting || validSettleCents === null || cashInvalid;

  const handleSettleAmountChange = (val: string): void => {
    setAmountToSettleText(val);
    const parsed = parseBRLInputToCents(val);
    if (
      parsed !== null &&
      parsed > 0 &&
      parsed <= debtor.totalCents &&
      selectedQuickKey === 'exact'
    ) {
      setAmountPaidText(formatCentsToInput(parsed));
    }
  };

  const handleSettlePreset = (cents: number): void => {
    const formatted = formatCentsToInput(cents);
    setAmountToSettleText(formatted);
    if (selectedQuickKey === 'exact') {
      setAmountPaidText(formatted);
    }
  };

  const handleCashInputChange = (val: string): void => {
    setAmountPaidText(val);
    const parsed = parseBRLInputToCents(val);
    const target = validSettleCents ?? debtor.totalCents;
    const suggested = suggestCashAmountsCents(target);
    if (parsed === target) {
      setSelectedQuickKey('exact');
    } else if (parsed !== null && suggested.includes(parsed)) {
      setSelectedQuickKey(String(parsed));
    } else {
      setSelectedQuickKey(null);
    }
  };

  const handleConfirm = async (): Promise<void> => {
    if (isConfirmDisabled || validSettleCents === null) {
      return;
    }
    setSubmitting(true);
    const paid =
      selectedMethod === 'cash' ? (parsedPaid ?? validSettleCents) : undefined;
    const ok = await controller.settleFiadoDebt(
      debtor.debtorName,
      debtor.saleIds,
      selectedMethod,
      paid,
      validSettleCents,
    );
    setSubmitting(false);
    if (ok) {
      onClose();
    }
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center justify-between gap-2">
          <span>Receber Fiado</span>
          <span className="shrink-0 rounded-full bg-primary-container px-3 py-0.5 text-sm font-bold text-on-primary-container">
            {formatCentsToBRL(debtor.totalCents)}
          </span>
        </div>
      }
      actions={
        <>
          <Button variant="text" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={isConfirmDisabled}>
            {validSettleCents === null
              ? 'Confirmar Pagamento'
              : validSettleCents < debtor.totalCents
                ? `Abater • ${formatCentsToBRL(validSettleCents)}`
                : `Quitar • ${formatCentsToBRL(validSettleCents)}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="rounded-2xl bg-surface-container-low px-3.5 py-2.5">
          <p className="truncate text-sm font-bold text-on-surface">{debtor.debtorName}</p>
          <p className="text-xs text-on-surface-variant">
            {debtor.orderCount === 1
              ? '1 pedido em aberto'
              : `${debtor.orderCount} pedidos em aberto`}{' '}
            • Em aberto:{' '}
            <span className="font-semibold text-on-surface">
              {formatCentsToBRL(debtor.totalCents)}
            </span>
          </p>
        </div>

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
              Quanto vai pagar agora?
            </span>
            <div className="flex gap-1.5">
              {halfCents !== null ? (
                <button
                  type="button"
                  onClick={() => handleSettlePreset(halfCents)}
                  className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                    validSettleCents === halfCents
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface-container-low text-on-surface'
                  }`}
                >
                  50% ({formatCentsCompactBRL(halfCents)})
                </button>
              ) : null}
              <button
                type="button"
                onClick={() => handleSettlePreset(debtor.totalCents)}
                className={`rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                  validSettleCents === debtor.totalCents
                    ? 'border-primary bg-primary-container text-on-primary-container'
                    : 'border-outline-variant bg-surface-container-low text-on-surface'
                }`}
              >
                Total ({formatCentsCompactBRL(debtor.totalCents)})
              </button>
            </div>
          </div>

          <TextField
            label="Valor a pagar agora (R$)"
            inputMode="decimal"
            value={amountToSettleText}
            onChange={handleSettleAmountChange}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void handleConfirm();
              }
            }}
          />

          {validSettleCents === null ? (
            <div className="flex items-center justify-between rounded-2xl bg-error-container px-3.5 py-2 text-xs font-semibold text-on-error-container">
              <span>Informe entre R$ 0,01 e {formatCentsToBRL(debtor.totalCents)}</span>
            </div>
          ) : validSettleCents === debtor.totalCents ? (
            <div className="flex items-center justify-between rounded-2xl bg-primary-container/60 px-3.5 py-2 text-xs font-semibold text-on-primary-container">
              <span>Quitação total</span>
              <span>Restará R$ 0,00</span>
            </div>
          ) : (
            <div className="flex items-center justify-between rounded-2xl bg-secondary-container px-3.5 py-2 text-xs font-semibold text-on-secondary-container">
              <span>Abatimento parcial</span>
              <span>Restará {formatCentsToBRL(debtor.totalCents - validSettleCents)}</span>
            </div>
          )}
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Forma de Pagamento
          </p>
          <div className={`grid ${availableMethods.length === 1 ? 'grid-cols-1' : 'grid-cols-2'} gap-2`}>
            {availableMethods.map((method) => {
              const active = method === selectedMethod;
              return (
                <button
                  key={method}
                  type="button"
                  onClick={() => setSelectedMethod(method)}
                  className={`flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors ${
                    active
                      ? 'border-primary bg-primary-container text-on-primary-container'
                      : 'border-outline-variant bg-surface-container-low text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {SETTLE_ICONS[method]}
                  </span>
                  <span>{PAYMENT_METHOD_LABELS[method]}</span>
                </button>
              );
            })}
          </div>
        </div>

        {selectedMethod === 'cash' ? (
          <div className="flex flex-col gap-3">
            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Atalhos de Valor Recebido
              </p>
              <CurrencyInput
                label="Valor recebido (R$)"
                value={amountPaidText}
                onChange={handleCashInputChange}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    void handleConfirm();
                  }
                }}
                quickChips={
                  <>
                    <Chip
                      selected={selectedQuickKey === 'exact'}
                      onClick={() => {
                        const target = validSettleCents ?? debtor.totalCents;
                        setSelectedQuickKey('exact');
                        setAmountPaidText(formatCentsToInput(target));
                      }}
                    >
                      Exato
                    </Chip>
                    {suggestedCash.map((cents) => {
                      const key = String(cents);
                      return (
                        <Chip
                          key={key}
                          selected={selectedQuickKey === key}
                          onClick={() => {
                            setSelectedQuickKey(key);
                            setAmountPaidText(formatCentsToInput(cents));
                          }}
                        >
                          {formatCentsCompactBRL(cents)}
                        </Chip>
                      );
                    })}
                  </>
                }
              />
            </div>

            {parsedPaid === null ? (
              <div className="flex items-center justify-between rounded-2xl bg-error-container px-4 py-3 text-sm font-bold text-on-error-container">
                <span>Informe o valor recebido</span>
                <span className="text-base">—</span>
              </div>
            ) : !calc.sufficient ? (
              <div className="flex items-center justify-between rounded-2xl bg-error-container px-4 py-3 text-sm font-bold text-on-error-container">
                <span>Faltam</span>
                <span className="text-lg font-extrabold">
                  {formatCentsToBRL(calc.missingCents)}
                </span>
              </div>
            ) : calc.changeCents > 0 ? (
              <div className="flex items-center justify-between rounded-2xl bg-primary-container px-4 py-3 text-on-primary-container">
                <span className="text-sm font-bold uppercase tracking-wide">Troco</span>
                <span className="text-xl font-extrabold">
                  {formatCentsToBRL(calc.changeCents)}
                </span>
              </div>
            ) : (
              <div className="flex items-center justify-between rounded-2xl bg-surface-container px-4 py-2.5 text-xs font-semibold text-on-surface-variant">
                <span>Valor exato</span>
                <span>Sem troco</span>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
