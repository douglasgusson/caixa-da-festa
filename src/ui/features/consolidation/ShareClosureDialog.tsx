import { useEffect, useMemo, useState } from 'react';
import { formatCashDifferenceLabel } from '../../../domain/cash-session';
import { createClosureSharePayload } from '../../../domain/consolidation';
import { formatCentsToBRL } from '../../../domain/currency';
import type { AppConfig, CashRegisterSession } from '../../../domain/types';
import { renderQrSvg } from '../../../infrastructure/qr/qr-service';
import {
  buildClosureShareUrl,
  buildClosureWhatsAppInvite,
  isWithinQrLimit,
} from '../../../infrastructure/share/closure-share-service';
import { Button, Dialog } from '../../primitives';
import { useController } from '../../store/controller-context';
import { getAppBaseUrl } from '../../store/ui-controller';

export interface ShareClosureDialogProps {
  open: boolean;
  session: CashRegisterSession | undefined;
  config: AppConfig | undefined;
  onClose: () => void;
}

/**
 * Lazy-loaded modal rendering an offline QR Code, WhatsApp share link (`#closure=`),
 * and `.json` export for consolidating a closed shift onto the coordinator's device.
 */
export default function ShareClosureDialog({
  open,
  session,
  config,
  onClose,
}: ShareClosureDialogProps) {
  const controller = useController();
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrError, setQrError] = useState(false);

  const shareData = useMemo(() => {
    if (!open || !session?.closing || session.status !== 'closed' || !config) {
      return null;
    }
    const payload = createClosureSharePayload(config, session);
    const baseUrl = getAppBaseUrl();
    const shareUrl = buildClosureShareUrl(payload, baseUrl);
    const inviteText = buildClosureWhatsAppInvite(payload, shareUrl);
    const fitsQr = isWithinQrLimit(shareUrl);
    return { payload, shareUrl, inviteText, fitsQr };
  }, [open, session, config]);

  useEffect(() => {
    if (!shareData?.fitsQr) {
      setQrSvg('');
      setQrError(false);
      return;
    }
    let cancelled = false;
    setQrSvg('');
    setQrError(false);

    void renderQrSvg(shareData.shareUrl)
      .then((svg) => {
        if (!cancelled) {
          setQrSvg(svg);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setQrError(true);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [shareData]);

  if (!open || !session?.closing || !config || !shareData) {
    return null;
  }

  const titleLabel =
    session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;
  const diffInfo = formatCashDifferenceLabel(session.closing.cashDifferenceCents);

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">qr_code_2</span>
          <span>Enviar para Consolidação</span>
        </div>
      }
      actions={
        <>
          <Button variant="text" onClick={onClose}>
            Fechar
          </Button>
          <Button variant="outlined" onClick={() => controller.exportClosureJson(session)}>
            Exportar .json
          </Button>
          <Button
            variant="outlined"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(shareData.shareUrl);
                controller.showToast('Link de fechamento copiado!', 'success');
              } catch {
                controller.showToast(
                  'Não foi possível copiar o link. Use Exportar .json.',
                  'error',
                );
              }
            }}
          >
            Copiar Link
          </Button>
          <Button
            icon="share"
            onClick={async () => {
              if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
                try {
                  await navigator.share({
                    title: `Fechamento - ${titleLabel}`,
                    text: shareData.inviteText,
                  });
                  return;
                } catch (err) {
                  if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                  }
                }
              }
              window.open(
                `https://wa.me/?text=${encodeURIComponent(shareData.inviteText)}`,
                '_blank',
                'noopener,noreferrer',
              );
            }}
          >
            WhatsApp
          </Button>
        </>
      }
    >
      <div className="flex flex-col gap-3.5">
        <div className="rounded-2xl bg-surface-container-low p-3 text-xs">
          <p className="truncate text-sm font-bold text-on-surface">{titleLabel}</p>
          <p className="mt-0.5 text-on-surface-variant">
            {session.operatorName ? `Resp.: ${session.operatorName} • ` : ''}
            Vendas:{' '}
            <span className="font-semibold text-on-surface">
              {formatCentsToBRL(session.closing.summary.totalRevenueCents)}
            </span>{' '}
            • Contado:{' '}
            <span className="font-semibold text-on-surface">
              {formatCentsToBRL(session.closing.countedCashCents)}
            </span>
          </p>
          <p className="mt-0.5 text-[11px] font-semibold text-primary">{diffInfo.label}</p>
        </div>

        {shareData.fitsQr ? (
          <div className="flex flex-col items-center gap-2 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4 text-center">
            <div className="flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-2xl bg-white p-2 shadow-xs">
              {qrError ? (
                <span className="px-3 text-xs text-error">
                  Não foi possível gerar o QR Code. Use o link ou .json.
                </span>
              ) : qrSvg ? (
                <div
                  className="h-full w-full [&_svg]:h-full [&_svg]:w-full"
                  dangerouslySetInnerHTML={{ __html: qrSvg }}
                />
              ) : (
                <span className="text-xs text-slate-500">Gerando QR Code...</span>
              )}
            </div>
            <p className="max-w-xs text-[11px] text-on-surface-variant">
              Mostre este QR Code presencialmente para o tesoureiro ler (funciona 100% offline), ou
              envie o link pelo WhatsApp.
            </p>
          </div>
        ) : (
          <div className="rounded-2xl bg-secondary-container p-3 text-xs text-on-secondary-container">
            <p className="font-bold">Turno com muitos produtos diferentes para QR Code único</p>
            <p className="mt-0.5 opacity-90">
              Use <strong>WhatsApp</strong>, <strong>Copiar Link</strong> ou{' '}
              <strong>Exportar .json</strong> abaixo.
            </p>
          </div>
        )}
      </div>
    </Dialog>
  );
}
