import { useCallback, useEffect, useRef, useState } from 'react';
import { decodeQrFromFile, startCameraQrScanner } from '../../../infrastructure/qr/qr-service';
import { Button, Dialog } from '../../primitives';

export interface QrScanOutcome {
  tone: 'success' | 'info' | 'error';
  text: string;
  closeAfter?: boolean;
}

export interface QrScannerDialogProps {
  open: boolean;
  onClose: () => void;
  title: string;
  defaultHint?: string;
  closeLabel?: string;
  manualActionLabel?: string;
  onOpenManual?: () => void;
  onDecode: (rawValue: string) => Promise<QrScanOutcome> | QrScanOutcome;
}

interface StatusBanner {
  text: string;
  tone: 'neutral' | 'success' | 'info' | 'error';
}

const FALLBACK_HINT = 'Aponte a câmera para o QR Code exibido no outro celular.';

/**
 * Reusable lazy-loaded camera & gallery image QR scanner modal with automatic stream cleanup
 * and duplicate-frame cooldown so sequential or single-shot scans run cleanly.
 */
export default function QrScannerDialog({
  open,
  onClose,
  title,
  defaultHint = FALLBACK_HINT,
  closeLabel = 'Concluir',
  manualActionLabel,
  onOpenManual,
  onDecode,
}: QrScannerDialogProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const lastScanRef = useRef<{ token: string; at: number }>({ token: '', at: 0 });
  const processingRef = useRef(false);
  const onDecodeRef = useRef(onDecode);
  const onCloseRef = useRef(onClose);

  onDecodeRef.current = onDecode;
  onCloseRef.current = onClose;

  const [status, setStatus] = useState<StatusBanner>({ text: defaultHint, tone: 'neutral' });

  const handleRawQr = useCallback(async (rawValue: string): Promise<void> => {
    const now = Date.now();
    if (
      processingRef.current ||
      (rawValue === lastScanRef.current.token && now - lastScanRef.current.at < 2500)
    ) {
      return;
    }

    processingRef.current = true;
    lastScanRef.current = { token: rawValue, at: now };

    try {
      const outcome = await onDecodeRef.current(rawValue);
      setStatus({ text: outcome.text, tone: outcome.tone });
      if (outcome.closeAfter) {
        onCloseRef.current();
      }
    } finally {
      processingRef.current = false;
    }
  }, []);

  useEffect(() => {
    if (!open) {
      return;
    }

    setStatus({ text: defaultHint, tone: 'neutral' });
    lastScanRef.current = { token: '', at: 0 };
    processingRef.current = false;

    const videoEl = videoRef.current;
    if (!videoEl) {
      return;
    }

    let cancelled = false;
    let stopScanner: (() => void) | null = null;

    void startCameraQrScanner(
      videoEl,
      (raw) => {
        void handleRawQr(raw);
      },
      (errMessage) => {
        if (!cancelled) {
          setStatus({ text: errMessage, tone: 'error' });
        }
      },
    ).then((stopFn) => {
      if (cancelled) {
        stopFn();
        return;
      }
      stopScanner = stopFn;
    });

    return () => {
      cancelled = true;
      stopScanner?.();
      stopScanner = null;
    };
  }, [open, defaultHint, handleRawQr]);

  if (!open) {
    return null;
  }

  const toneClass =
    status.tone === 'success'
      ? 'bg-primary-container text-on-primary-container'
      : status.tone === 'error'
        ? 'bg-error-container text-on-error-container'
        : status.tone === 'info'
          ? 'bg-secondary-container text-on-secondary-container'
          : 'bg-surface-container text-on-surface-variant';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">qr_code_scanner</span>
          <span>{title}</span>
        </div>
      }
      actions={<Button onClick={onClose}>{closeLabel}</Button>}
    >
      <div className="flex flex-col gap-3">
        <div className="relative aspect-square w-full max-w-[300px] self-center overflow-hidden rounded-3xl bg-slate-950">
          <video
            ref={videoRef}
            playsInline
            muted
            autoPlay
            className="h-full w-full object-cover"
          />
          <div className="pointer-events-none absolute inset-6 rounded-2xl border-2 border-white/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]" />
        </div>

        <div className={`rounded-2xl px-3.5 py-2.5 text-center text-xs font-semibold ${toneClass}`}>
          {status.text}
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container">
            <span className="material-symbols-outlined text-[18px]">image</span>
            <span>Ler QR de Imagem</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={async (ev) => {
                const file = ev.target.files?.[0];
                ev.target.value = '';
                if (!file) {
                  return;
                }
                try {
                  const raw = await decodeQrFromFile(file);
                  if (!raw) {
                    setStatus({
                      text: 'Nenhum QR Code reconhecido nessa imagem.',
                      tone: 'error',
                    });
                    return;
                  }
                  await handleRawQr(raw);
                } catch {
                  setStatus({
                    text: 'Não foi possível ler a imagem selecionada.',
                    tone: 'error',
                  });
                }
              }}
            />
          </label>

          {manualActionLabel && onOpenManual ? (
            <Button variant="outlined" onClick={onOpenManual}>
              {manualActionLabel}
            </Button>
          ) : null}
        </div>
      </div>
    </Dialog>
  );
}
