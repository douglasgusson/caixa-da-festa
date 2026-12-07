import { useEffect, useMemo, useState } from 'react';
import type { AppConfig, Product } from '../../../domain/types';
import { renderQrSvg } from '../../../infrastructure/qr/qr-service';
import { isWithinQrLimit } from '../../../infrastructure/share/closure-share-service';
import { buildShareUrl, createSharePayload } from '../../../infrastructure/share/share-service';
import { Button } from '../../primitives';
import { useController } from '../../store/controller-context';
import { getAppBaseUrl } from '../../store/ui-controller';

export interface VolunteerQrPanelProps {
  config: AppConfig;
  products: readonly Product[];
  onSwitchToWhatsApp: () => void;
  onDone: () => void;
}

/**
 * Lazy-loaded full-screen-friendly QR Code card with a numbered 2-step guide
 * so an organizer can hand off the festival setup in person without opening extra modals.
 */
export default function VolunteerQrPanel({
  config,
  products,
  onSwitchToWhatsApp,
  onDone,
}: VolunteerQrPanelProps) {
  const controller = useController();
  const [qrSvg, setQrSvg] = useState('');
  const [qrError, setQrError] = useState(false);

  const qrData = useMemo(() => {
    const payload = createSharePayload(config, products, false);
    const shareUrl = buildShareUrl(payload, getAppBaseUrl());
    const fitsQr = isWithinQrLimit(shareUrl);
    return { shareUrl, fitsQr };
  }, [config, products]);

  useEffect(() => {
    if (!qrData.fitsQr) {
      setQrSvg('');
      setQrError(false);
      return;
    }
    let cancelled = false;
    setQrSvg('');
    setQrError(false);

    void renderQrSvg(qrData.shareUrl)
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
  }, [qrData]);

  return (
    <section className="flex flex-col items-center gap-4 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-5">
      <div className="text-center">
        <h2 className="text-lg font-bold text-on-surface">Mostre este QR Code ao voluntário</h2>
        <p className="mt-0.5 text-xs text-on-surface-variant">
          Funciona mesmo sem internet — basta apontar a câmera do outro celular.
        </p>
      </div>

      {qrData.fitsQr ? (
        <div className="flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-3xl bg-white p-3 shadow-xs">
          {qrError ? (
            <span className="px-3 text-center text-xs text-error">
              Não foi possível gerar o QR Code. Use o envio pelo WhatsApp abaixo.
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
      ) : (
        <div className="w-full max-w-md rounded-2xl bg-secondary-container p-4 text-xs text-on-secondary-container">
          <p className="font-bold">Cardápio grande demais para um único QR Code</p>
          <p className="mt-1 opacity-90">
            Como a festa tem muitos produtos, envie o convite pelo <strong>WhatsApp</strong> ou
            salve um arquivo <code>.json</code>.
          </p>
          <div className="mt-3">
            <Button variant="tonal" icon="download" onClick={() => controller.exportJson()}>
              Salvar arquivo .json
            </Button>
          </div>
        </div>
      )}

      {qrData.fitsQr ? (
        <ol className="w-full max-w-md space-y-2 rounded-2xl bg-surface-container p-3.5 text-xs text-on-surface-variant">
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-on-primary">
              1
            </span>
            <span>
              Peça ao voluntário para abrir a <strong>câmera do celular</strong> (ou tocar em
              &quot;Sou voluntário&quot; no app) e apontar para este código.
            </span>
          </li>
          <li className="flex items-start gap-2.5">
            <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary text-[11px] font-bold text-on-primary">
              2
            </span>
            <span>
              No celular dele, basta tocar em <strong>&quot;Começar a Vender&quot;</strong> —
              pronto!
            </span>
          </li>
        </ol>
      ) : null}

      <div className="flex w-full max-w-md flex-col gap-2 pt-1 sm:flex-row">
        <Button className="flex-1" icon="check" onClick={onDone}>
          Concluir e voltar ao Caixa
        </Button>
        <Button
          variant="outlined"
          className="flex-1"
          icon="send"
          onClick={onSwitchToWhatsApp}
        >
          Enviar pelo WhatsApp
        </Button>
      </div>
    </section>
  );
}
