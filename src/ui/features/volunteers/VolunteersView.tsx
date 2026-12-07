import { lazy, Suspense, useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import type { SharePayload } from '../../../domain/types';
import {
  buildShareUrl,
  buildShareWhatsAppInvite,
  createSharePayload,
} from '../../../infrastructure/share/share-service';
import {
  Button,
  copyReportText,
  ProgressBar,
  shareReportText,
  TextField,
} from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';
import { getAppBaseUrl } from '../../store/ui-controller';

const VolunteerQrPanel = lazy(() => import('./VolunteerQrPanel'));
const QrScannerDialog = lazy(() => import('../qr/QrScannerDialog'));

type VolunteerStep = 'choose' | 'qr' | 'whatsapp';

/**
 * Isolated step-by-step route (`/voluntarios`) for sharing the festival setup
 * with volunteers in person (QR Code) or remotely (WhatsApp), plus advanced backup/import.
 */
export function VolunteersView() {
  const controller = useController();
  const state = useAppState();
  const navigate = useNavigate();

  const [step, setStep] = useState<VolunteerStep>('choose');
  const [scannerOpen, setScannerOpen] = useState(false);
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<SharePayload | null>(null);
  const [importError, setImportError] = useState('');

  const config = state.config;

  const inviteText = useMemo(() => {
    if (!config) {
      return '';
    }
    const payload = createSharePayload(config, state.products, false);
    const shareUrl = buildShareUrl(payload, getAppBaseUrl());
    return buildShareWhatsAppInvite(config, state.products.length, shareUrl);
  }, [config, state.products]);

  if (!config) {
    return null;
  }

  return (
    <>
      <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-8">
        <div className="flex items-center gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-low px-4 py-3">
          <span
            className="h-8 w-8 shrink-0 rounded-full"
            style={{ background: config.themeColor }}
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-on-surface">{config.eventName}</p>
            <p className="truncate text-xs text-on-surface-variant">
              {config.organizationName} • {state.products.length}{' '}
              {state.products.length === 1 ? 'produto pronto' : 'produtos prontos'}
            </p>
          </div>
        </div>

        {step === 'choose' ? (
          <>
            <div className="px-1">
              <h1 className="text-lg font-bold text-on-surface">Adicionar Voluntário</h1>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Passe o cardápio pronto para outro celular em menos de 1 minuto.
              </p>
            </div>

            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              <button
                type="button"
                onClick={() => setStep('qr')}
                className="flex items-start gap-3.5 rounded-3xl border border-primary/40 bg-primary-container/25 p-4 text-left transition-colors hover:bg-primary-container/35 active:scale-[0.99]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-on-primary">
                  <span className="material-symbols-outlined text-2xl">qr_code_2</span>
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-base font-bold text-on-surface">
                      Voluntário está aqui comigo
                    </p>
                    <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                      Mais fácil
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Mostre o QR Code na tela para o voluntário apontar a câmera
                  </p>
                </div>
                <span className="material-symbols-outlined shrink-0 self-center text-on-surface-variant">
                  chevron_right
                </span>
              </button>

              <button
                type="button"
                onClick={() => setStep('whatsapp')}
                className="flex items-start gap-3.5 rounded-3xl border border-outline-variant/70 bg-surface-container-low p-4 text-left transition-colors hover:bg-surface-container active:scale-[0.99]"
              >
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary-container text-on-secondary-container">
                  <span className="material-symbols-outlined text-2xl">send</span>
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-base font-bold text-on-surface">Enviar pelo WhatsApp</p>
                  <p className="mt-1 text-xs text-on-surface-variant">
                    Mande o convite pronto no WhatsApp ou no grupo da festa
                  </p>
                </div>
                <span className="material-symbols-outlined shrink-0 self-center text-on-surface-variant">
                  chevron_right
                </span>
              </button>
            </div>

            <details className="group rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 text-sm font-semibold text-on-surface select-none [&::-webkit-details-marker]:hidden">
                <span className="flex items-center gap-2">
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                    tune
                  </span>
                  <span>Mais opções (backup e receber cardápio)</span>
                </span>
                <span className="material-symbols-outlined text-[20px] text-on-surface-variant transition-transform group-open:rotate-180">
                  expand_more
                </span>
              </summary>

              <div className="mt-4 grid grid-cols-1 gap-4 border-t border-outline-variant/40 pt-4 md:grid-cols-2">
                <div className="flex flex-col gap-2.5 rounded-2xl bg-surface-container p-3.5">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                    Backup com logo
                  </h4>
                  <p className="text-xs text-on-surface-variant">
                    Salve um arquivo completo com produtos, cores e a logo do evento para guardar ou
                    enviar manualmente.
                  </p>
                  <Button
                    variant="outlined"
                    icon="download"
                    onClick={() => controller.exportJson()}
                  >
                    Salvar cópia com logo (.json)
                  </Button>
                </div>

                <div className="flex flex-col gap-3 rounded-2xl bg-surface-container p-3.5">
                  <h4 className="text-xs font-bold uppercase tracking-wide text-on-surface-variant">
                    Receber cardápio de outro celular
                  </h4>

                  <Button
                    variant="tonal"
                    icon="qr_code_scanner"
                    onClick={() => setScannerOpen(true)}
                  >
                    Ler QR Code
                  </Button>

                  <TextField
                    label="Colar convite ou link recebido"
                    multiline
                    rows={2}
                    value={importText}
                    onChange={setImportText}
                  />

                  <div className="flex flex-wrap gap-2">
                    <Button
                      variant="outlined"
                      onClick={() => {
                        try {
                          setImportPreview(controller.parseImportText(importText));
                          setImportError('');
                        } catch (err) {
                          setImportPreview(null);
                          setImportError(
                            err instanceof Error
                              ? err.message
                              : 'Falha ao ler convite ou link.',
                          );
                        }
                      }}
                    >
                      Carregar convite
                    </Button>

                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-4 py-2 text-sm font-medium text-primary hover:bg-surface-container-highest/50">
                      <span className="material-symbols-outlined text-[18px]">upload_file</span>
                      <span>Escolher arquivo .json</span>
                      <input
                        type="file"
                        accept=".json,application/json"
                        className="hidden"
                        onChange={async (ev) => {
                          const file = ev.target.files?.[0];
                          ev.target.value = '';
                          if (!file) {
                            return;
                          }
                          try {
                            const text = await file.text();
                            setImportPreview(controller.parseImportText(text));
                            setImportError('');
                          } catch (err) {
                            setImportPreview(null);
                            setImportError(
                              err instanceof Error ? err.message : 'Arquivo .json inválido.',
                            );
                          }
                        }}
                      />
                    </label>
                  </div>

                  {importError ? (
                    <p className="text-xs font-semibold text-error">{importError}</p>
                  ) : null}

                  {importPreview ? (
                    <div className="rounded-2xl border border-primary/40 bg-primary-container/30 p-3 text-sm">
                      <p className="font-bold text-on-surface">
                        {importPreview.config.eventName}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {importPreview.config.organizationName} • {importPreview.products.length}{' '}
                        produtos
                      </p>
                      <p className="mt-1 text-[11px] text-on-surface-variant">
                        Suas vendas já registradas não serão apagadas.
                      </p>
                      <div className="mt-2.5 flex gap-2">
                        <Button
                          onClick={async () => {
                            const payload = importPreview;
                            setImportPreview(null);
                            await controller.applyImportedPayload(payload);
                            void navigate('/app', { replace: true });
                          }}
                        >
                          Atualizar este aparelho
                        </Button>
                        <Button
                          variant="text"
                          onClick={() => {
                            setImportPreview(null);
                            setImportError('');
                          }}
                        >
                          Cancelar
                        </Button>
                      </div>
                    </div>
                  ) : null}
                </div>
              </div>
            </details>
          </>
        ) : null}

        {step === 'qr' ? (
          <>
            <div className="flex items-center">
              <Button variant="text" icon="arrow_back" onClick={() => setStep('choose')}>
                Trocar forma de envio
              </Button>
            </div>
            <Suspense
              fallback={
                <div className="flex flex-col items-center justify-center py-12 text-on-surface-variant">
                  <ProgressBar indeterminate className="mb-3 w-40" />
                  <p className="text-xs font-medium">Preparando QR Code...</p>
                </div>
              }
            >
              <VolunteerQrPanel
                config={config}
                products={state.products}
                onSwitchToWhatsApp={() => setStep('whatsapp')}
                onDone={() => void navigate('/app')}
              />
            </Suspense>
          </>
        ) : null}

        {step === 'whatsapp' ? (
          <>
            <div className="flex items-center">
              <Button variant="text" icon="arrow_back" onClick={() => setStep('choose')}>
                Trocar forma de envio
              </Button>
            </div>

            <section className="flex flex-col gap-3.5 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-5">
              <div>
                <h2 className="text-lg font-bold text-on-surface">Convite pronto para WhatsApp</h2>
                <p className="mt-0.5 text-xs text-on-surface-variant">
                  Quando o voluntário tocar no link azul lá no WhatsApp, o caixa abre pronto!
                </p>
              </div>

              <pre className="max-h-40 overflow-y-auto rounded-2xl border border-outline-variant/50 bg-surface-container p-3 font-mono text-[11px] whitespace-pre-wrap text-on-surface">
                {inviteText}
              </pre>

              <div className="flex flex-col gap-2">
                <Button
                  className="w-full"
                  icon="send"
                  onClick={() =>
                    void shareReportText(`Convite - ${config.eventName}`, inviteText)
                  }
                >
                  Enviar no WhatsApp
                </Button>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <Button
                    variant="outlined"
                    icon="content_copy"
                    onClick={() =>
                      void copyReportText(
                        inviteText,
                        controller,
                        'Convite copiado para a área de transferência!',
                      )
                    }
                  >
                    Copiar convite
                  </Button>
                  <Button variant="tonal" icon="check" onClick={() => void navigate('/app')}>
                    Concluir e voltar ao Caixa
                  </Button>
                </div>
              </div>
            </section>
          </>
        ) : null}
      </div>

      <Suspense fallback={null}>
        {scannerOpen ? (
          <QrScannerDialog
            open
            title="Ler QR da Configuração"
            defaultHint="Aponte a câmera para o QR Code exibido no outro aparelho."
            closeLabel="Cancelar"
            onClose={() => setScannerOpen(false)}
            onDecode={(raw) => {
              try {
                const payload = controller.parseImportText(raw);
                setImportPreview(payload);
                setImportError('');
                return { tone: 'success', text: 'Cardápio lido!', closeAfter: true };
              } catch {
                return {
                  tone: 'error',
                  text: 'QR Code não contém um cardápio válido do Caixa da Quermesse.',
                };
              }
            }}
          />
        ) : null}
      </Suspense>
    </>
  );
}
