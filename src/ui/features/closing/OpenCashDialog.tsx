import { useEffect, useState } from 'react';
import {
  formatCentsCompactBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../../domain/currency';
import type { CashRegisterSession } from '../../../domain/types';
import { Button, Chip, CurrencyInput, Dialog, TextField } from '../../primitives';
import { useController } from '../../store/controller-context';

const QUICK_OPENING_CASH_CENTS = [0, 5000, 10000, 15000, 20000] as const;

export interface OpenCashDialogProps {
  open: boolean;
  onClose: () => void;
  onOpened?: (session: CashRegisterSession) => void;
}

/**
 * Declarative modal to open a cash register session with opening cash balance (fundo de troco).
 */
export function OpenCashDialog({ open, onClose, onOpened }: OpenCashDialogProps) {
  const controller = useController();

  const [openingCashText, setOpeningCashText] = useState('0,00');
  const [selectedQuickCents, setSelectedQuickCents] = useState<number | null>(0);
  const [label, setLabel] = useState('');
  const [operatorName, setOperatorName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) {
      return;
    }
    setOpeningCashText('0,00');
    setSelectedQuickCents(0);
    setLabel('');
    setOperatorName('');
    setError('');
    setSubmitting(false);
  }, [open]);

  const handleSubmit = async (): Promise<void> => {
    if (submitting) {
      return;
    }
    const parsed = parseBRLInputToCents(openingCashText);
    if (parsed === null || parsed < 0) {
      setError('Informe um saldo inicial válido (ex.: 0,00 ou 100,00).');
      return;
    }

    setSubmitting(true);
    const result = await controller.openCashSession({
      openingCashCents: parsed,
      label,
      operatorName,
    });
    setSubmitting(false);

    if (!result.ok || !result.session) {
      setError(result.error ?? 'Não foi possível abrir o caixa.');
      return;
    }

    if (onOpened) {
      onOpened(result.session);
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
          <span className="material-symbols-outlined text-primary">lock_open</span>
          <span>Abrir Caixa</span>
        </div>
      }
      actions={
        <>
          <Button variant="text" onClick={onClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void handleSubmit()} disabled={submitting}>
            Abrir Caixa
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <p className="text-xs text-on-surface-variant">
          Informe quanto há em dinheiro na gaveta/caixa para troco no início do turno.
        </p>

        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Atalhos de Fundo de Troco
          </p>
          <CurrencyInput
            label="Saldo inicial em dinheiro (R$)"
            value={openingCashText}
            onChange={(val) => {
              setOpeningCashText(val);
              const parsed = parseBRLInputToCents(val);
              setSelectedQuickCents(
                parsed !== null && (QUICK_OPENING_CASH_CENTS as readonly number[]).includes(parsed)
                  ? parsed
                  : null,
              );
              setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void handleSubmit();
              }
            }}
            quickChips={QUICK_OPENING_CASH_CENTS.map((cents) => (
              <Chip
                key={cents}
                selected={selectedQuickCents === cents}
                onClick={() => {
                  setSelectedQuickCents(cents);
                  setOpeningCashText(formatCentsToInput(cents));
                  setError('');
                }}
              >
                {cents === 0 ? 'R$ 0' : formatCentsCompactBRL(cents)}
              </Chip>
            ))}
          />
        </div>

        <TextField
          label="Identificação do turno (opcional)"
          placeholder="Ex.: Sábado Manhã, Barraca 1"
          maxLength={40}
          value={label}
          onChange={setLabel}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleSubmit();
            }
          }}
        />

        <TextField
          label="Responsável (opcional)"
          placeholder="Ex.: Maria"
          maxLength={40}
          value={operatorName}
          onChange={setOperatorName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              void handleSubmit();
            }
          }}
        />

        {error ? <p className="text-xs font-semibold text-error">{error}</p> : null}
      </div>
    </Dialog>
  );
}
