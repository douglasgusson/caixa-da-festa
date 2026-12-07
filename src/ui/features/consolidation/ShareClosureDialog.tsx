import { useEffect, useMemo, useState } from 'react';
import {
  formatCashDifferenceLabel,
  formatSessionWhatsAppReport,
} from '../../../domain/cash-session';
import { createClosureSharePayload } from '../../../domain/consolidation';
import { formatCentsToBRL } from '../../../domain/currency';
import type { AppConfig, CashRegisterSession } from '../../../domain/types';
import { renderQrSvg } from '../../../infrastructure/qr/qr-service';
import {
  buildClosureShareUrl,
  buildClosureWhatsAppInvite,
  isWithinQrLimit,
} from '../../../infrastructure/share/closure-share-service';
import { Button, copyReportText, Dialog, shareReportText } from '../../primitives';
import { useController } from '../../store/controller-context';
import { getAppBaseUrl } from '../../store/ui-controller';

export interface ShareClosureDialogProps {
  open: boolean;
  session: CashRegisterSession | undefined;
  config: AppConfig | undefined;
  onClose: () => void;
}

type ShareClosureMode = 'consolidate' | 'summary';

/**
 * Lazy-loaded unified "Enviar Fechamento" hub separating machine consolidation
 * (QR Code, WhatsApp link, .json) from human text summary (WhatsApp/Copy).
 */
export default function ShareClosureDialog({
  open,
  session,
  config,
  onClose,
}: ShareClosureDialogProps) {
  const controller = useController();
  const [mode, setMode] = useState<ShareClosureMode>('consolidate');
  const [qrSvg, setQrSvg] = useState<string>('');
  const [qrError, setQrError] = useState(false);

  useEffect(() => {
    if (open) {
      setMode('consolidate');
    }
  }, [open]);

  const shareData = useMemo(() => {
    if (!open || !session?.closing || session.status !== 'closed' || !config) {
      return null;
    }
    const payload = createClosureSharePayload(config, session);
    const baseUrl = getAppBaseUrl();
    const shareUrl = buildClosureShareUrl(payload, baseUrl);
    const inviteText = buildClosureWhatsAppInvite(payload, shareUrl);
    const reportText = formatSessionWhatsAppReport(config, session);
    const fitsQr = isWithinQrLimit(shareUrl);
    return { payload, shareUrl, inviteText, reportText, fitsQr };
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

  const modes: Array<{ id: ShareClosureMode; label: string; icon: string }> = [
    { id: 'consolidate', label: 'Para Consolidar', icon: 'qr_code_2' },
    { id: 'summary', label: 'Resumo em Texto', icon: 'description' },
  ];

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">share</span>
          <span>Enviar Fechamento</span>
        </div>
      }
      actions={
        <Button variant="text" onClick={onClose}>
          Fechar
        </Button>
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

        <div role="tablist" className="grid grid-cols-2 gap-1.5 rounded-2xl bg-surface-container p-1">
          {modes.map((tab) => {
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setMode(tab.id)}
                className={`flex items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary shadow-xs'
                    : 'text-on-surface-variant hover:bg-surface-container-low'
                }`}
              >
                <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {mode === 'consolidate' ? (
          <div className="flex flex-col gap-3">
            <p className="text-center text-xs text-on-surface-variant">
              Use para somar este caixa no aparelho do tesoureiro.
            </p>

            {shareData.fitsQr ? (
              <div className="flex flex-col items-center gap-2 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-3.5 text-center">
                <div className="flex h-[220px] w-[220px] items-center justify-center overflow-hidden rounded-2xl bg-white p-2 shadow-xs">
                  {qrError ? (
                    <span className="px-3 text-xs text-error">
                      Não foi possível gerar o QR Code. Use o link ou .json abaixo.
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
              </div>
            ) : (
              <div className="rounded-2xl bg-secondary-container p-3 text-xs text-on-secondary-container">
                <p className="font-bold">Turno com muitos itens para QR Code único</p>
                <p className="mt-0.5 opacity-90">
                  Envie o link pelo WhatsApp ou baixe o arquivo <code>.json</code> abaixo.
                </p>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <Button
                className="w-full"
                icon="send"
                onClick={() => void shareReportText(`Fechamento - ${titleLabel}`, shareData.inviteText)}
              >
                Enviar link pelo WhatsApp
              </Button>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outlined"
                  icon="link"
                  onClick={() =>
                    void copyReportText(
                      shareData.shareUrl,
                      controller,
                      'Link de fechamento copiado!',
                    )
                  }
                >
                  Copiar link
                </Button>
                <Button
                  variant="outlined"
                  icon="download"
                  onClick={() => controller.exportClosureJson(session)}
                >
                  Baixar .json
                </Button>
              </div>
            </div>
          </div>
        ) : (
          <div className="flex flex-col gap-3">
            <p className="text-center text-xs text-on-surface-variant">
              Relatório pronto para prestação de contas no grupo.
            </p>

            <pre className="max-h-44 overflow-y-auto rounded-2xl border border-outline-variant/50 bg-surface-container p-3 font-mono text-[11px] whitespace-pre-wrap text-on-surface">
              {shareData.reportText}
            </pre>

            <div className="flex flex-col gap-2">
              <Button
                className="w-full"
                icon="share"
                onClick={() =>
                  void shareReportText(
                    `Fechamento - ${config.eventName ?? 'Quermesse'}`,
                    shareData.reportText,
                  )
                }
              >
                Enviar resumo no WhatsApp
              </Button>
              <Button
                variant="outlined"
                className="w-full"
                icon="content_copy"
                onClick={() =>
                  void copyReportText(
                    shareData.reportText,
                    controller,
                    'Fechamento copiado para a área de transferência!',
                  )
                }
              >
                Copiar texto
              </Button>
            </div>
          </div>
        )}
      </div>
    </Dialog>
  );
}
