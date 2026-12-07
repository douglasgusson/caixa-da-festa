import { useEffect, useMemo, useRef, useState } from 'react';
import { calculateChangeCents, suggestCashAmountsCents } from '../../../domain/cart';
import {
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../../domain/currency';
import { buildSaleSummaryReport } from '../../../domain/report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  resolveEnabledPaymentMethods,
  type PaymentMethod,
} from '../../../domain/types';
import { Button, Chip, CurrencyInput, Dialog, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

export interface PaymentDialogProps {
  open: boolean;
  onClose: () => void;
}

/**
 * Declarative checkout payment modal supporting configured methods,
 * smart cash rounding shortcuts, live change banner, and fiado debtor autocomplete.
 */
export function PaymentDialog({ open, onClose }: PaymentDialogProps) {
  const controller = useController();
  const state = useAppState();
  const { totalCents, totalItems } = controller.getCartTotals();

  const enabledMethods = useMemo(
    () => resolveEnabledPaymentMethods(state.config),
    [state.config],
  );
  const quickCashAmounts = useMemo(() => suggestCashAmountsCents(totalCents), [totalCents]);
  const existingFiadoDebtors = useMemo(
    () =>
      buildSaleSummaryReport(state.sales)
        .fiadoDebtors.map((d) => d.debtorName)
        .filter((name) => name !== 'Não informado')
        .slice(0, 6),
    [state.sales],
  );

  const [selectedMethod, setSelectedMethod] = useState<PaymentMethod>(enabledMethods[0]);
  const [amountPaidText, setAmountPaidText] = useState(() => formatCentsToInput(totalCents));
  const [selectedQuickKey, setSelectedQuickKey] = useState<string | null>('exact');
  const [debtorName, setDebtorName] = useState('');
  const [itemsExpanded, setItemsExpanded] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const fiadoInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    const defaultMethod = enabledMethods[0];
    setSelectedMethod(defaultMethod);
    setAmountPaidText(formatCentsToInput(totalCents));
    setSelectedQuickKey('exact');
    setDebtorName('');
    setItemsExpanded(false);
    setSubmitting(false);

    if (defaultMethod === 'fiado') {
      requestAnimationFrame(() => fiadoInputRef.current?.focus());
    }
  }, [open, enabledMethods, totalCents]);

  if (!open || totalItems === 0) {
    return null;
  }

  const parsedPaid = parseBRLInputToCents(amountPaidText);
  const calc = calculateChangeCents(totalCents, parsedPaid ?? 0);
  const cashInvalid = selectedMethod === 'cash' && (parsedPaid === null || !calc.sufficient);
  const fiadoInvalid = selectedMethod === 'fiado' && debtorName.trim().length === 0;
  const isConfirmDisabled = submitting || cashInvalid || fiadoInvalid;

  const isCompactGrid = enabledMethods.length >= 3 && enabledMethods.length !== 4;
  const gridColsClass =
    enabledMethods.length === 1
      ? 'grid-cols-1'
      : isCompactGrid
        ? 'grid-cols-3'
        : 'grid-cols-2';

  const handleSelectMethod = (method: PaymentMethod): void => {
    setSelectedMethod(method);
    if (method === 'fiado') {
      requestAnimationFrame(() => fiadoInputRef.current?.focus());
    }
  };

  const handleCashInputChange = (val: string): void => {
    setAmountPaidText(val);
    const parsed = parseBRLInputToCents(val);
    if (parsed === totalCents) {
      setSelectedQuickKey('exact');
    } else if (parsed !== null && quickCashAmounts.includes(parsed)) {
      setSelectedQuickKey(String(parsed));
    } else {
      setSelectedQuickKey(null);
    }
  };

  const handleConfirm = async (): Promise<void> => {
    if (isConfirmDisabled) {
      return;
    }
    setSubmitting(true);
    const paid =
      selectedMethod === 'cash' ? (parsedPaid ?? totalCents) : undefined;
    const debtor = selectedMethod === 'fiado' ? debtorName : undefined;
    const ok = await controller.checkoutSale(selectedMethod, paid, debtor);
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
          <span>Finalizar Venda</span>
          <span className="shrink-0 rounded-full bg-primary-container px-3 py-0.5 text-sm font-bold text-on-primary-container">
            {formatCentsToBRL(totalCents)}
          </span>
        </div>
      }
      actions={
        <>
          <Button variant="text" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={isConfirmDisabled}>
            {selectedMethod === 'fiado'
              ? 'Registrar Fiado'
              : `Confirmar • ${formatCentsToBRL(totalCents)}`}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="rounded-2xl bg-surface-container-low">
          <button
            type="button"
            aria-expanded={itemsExpanded}
            onClick={() => setItemsExpanded((prev) => !prev)}
            className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-semibold text-on-surface-variant"
          >
            <span>
              {totalItems} {totalItems === 1 ? 'item' : 'itens'} no pedido
            </span>
            <span className="inline-flex items-center gap-1 text-primary">
              <span>{itemsExpanded ? 'Ocultar itens' : 'Ver itens'}</span>
              <span
                className={`material-symbols-outlined text-[18px] transition-transform ${
                  itemsExpanded ? 'rotate-180' : ''
                }`}
              >
                expand_more
              </span>
            </span>
          </button>

          {itemsExpanded ? (
            <div className="max-h-32 space-y-1 overflow-y-auto border-t border-outline-variant/40 px-3 py-2">
              {state.cart.map((item) => (
                <div
                  key={item.productId}
                  className="flex justify-between text-xs text-on-surface-variant"
                >
                  <span className="truncate pr-2">
                    {item.quantity}x {item.name}
                  </span>
                  <span className="shrink-0 font-medium">
                    {formatCentsToBRL(item.priceCents * item.quantity)}
                  </span>
                </div>
              ))}
            </div>
          ) : null}
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Forma de Pagamento
          </p>
          <div className={`grid ${gridColsClass} gap-2`}>
            {enabledMethods.map((method) => {
              const active = method === selectedMethod;
              const layoutClass = isCompactGrid
                ? 'flex flex-col items-center justify-center gap-1 rounded-2xl border px-2 py-2.5 text-xs font-semibold transition-colors'
                : 'flex items-center justify-center gap-2 rounded-2xl border px-3 py-3 text-sm font-semibold transition-colors';
              const toneClass = active
                ? 'border-primary bg-primary-container text-on-primary-container shadow-xs'
                : 'border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container';

              return (
                <button
                  key={method}
                  type="button"
                  aria-pressed={active}
                  onClick={() => handleSelectMethod(method)}
                  className={`${layoutClass} ${toneClass}`}
                >
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {PAYMENT_ICONS[method]}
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
                        setSelectedQuickKey('exact');
                        setAmountPaidText(formatCentsToInput(totalCents));
                      }}
                    >
                      Exato
                    </Chip>
                    {quickCashAmounts.map((cents) => {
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

        {selectedMethod === 'fiado' ? (
          <div className="flex flex-col gap-2.5">
            <TextField
              ref={fiadoInputRef}
              label="Nome de quem ficou devendo"
              placeholder="Ex: João da Silva"
              supportingText="Obrigatório para registrar venda fiado"
              value={debtorName}
              onChange={setDebtorName}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void handleConfirm();
                }
              }}
            />

            {existingFiadoDebtors.length > 0 ? (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-on-surface-variant">
                  Nomes já registrados
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {existingFiadoDebtors.map((name) => (
                    <button
                      key={name}
                      type="button"
                      onClick={() => setDebtorName(name)}
                      className="rounded-full border border-outline-variant bg-surface-container-low px-3 py-1 text-xs font-medium text-on-surface active:bg-primary-container"
                    >
                      {name}
                    </button>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </Dialog>
  );
}
