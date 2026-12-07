import { useState, type ReactNode } from 'react';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { TextField } from './TextField';

export interface PinConfirmDialogProps {
  open: boolean;
  headline: string;
  description: string;
  requiresPin: boolean;
  confirmLabel?: string;
  preview?: ReactNode;
  onClose: () => void;
  onConfirm: (pin: string) => Promise<{ ok: boolean; error?: string }>;
}

/**
 * Reusable confirmation modal with optional 4-digit admin PIN verification.
 */
export function PinConfirmDialog({
  open,
  headline,
  description,
  requiresPin,
  confirmLabel = 'Confirmar',
  preview,
  onClose,
  onConfirm,
}: PinConfirmDialogProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleClose = (): void => {
    setPin('');
    setError('');
    setSubmitting(false);
    onClose();
  };

  const handleConfirm = async (): Promise<void> => {
    if (submitting) {
      return;
    }
    setSubmitting(true);
    const result = await onConfirm(pin);
    setSubmitting(false);
    if (!result.ok) {
      setError(result.error ?? 'Não foi possível concluir a ação.');
      return;
    }
    handleClose();
  };

  return (
    <Dialog
      open={open}
      onClose={handleClose}
      headline={headline}
      actions={
        <>
          <Button variant="text" onClick={handleClose} disabled={submitting}>
            Cancelar
          </Button>
          <Button onClick={() => void handleConfirm()} disabled={submitting}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3">
        <p className="text-sm text-on-surface-variant">{description}</p>
        {preview}
        {requiresPin ? (
          <TextField
            label="Digite o PIN administrativo (4 dígitos)"
            type="password"
            inputMode="numeric"
            maxLength={4}
            value={pin}
            autoFocus
            onChange={(val) => {
              setPin(val);
              setError('');
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                event.preventDefault();
                void handleConfirm();
              }
            }}
          />
        ) : null}
        {error ? <p className="text-xs font-semibold text-error">{error}</p> : null}
      </div>
    </Dialog>
  );
}
