import { formatCashDifferenceLabel } from '../../domain/cash-session';
import { createClosureSharePayload } from '../../domain/consolidation';
import { formatCentsToBRL } from '../../domain/currency';
import type { AppConfig, CashRegisterSession } from '../../domain/types';
import {
  decodeQrFromFile,
  renderQrSvg,
  startCameraQrScanner,
} from '../../infrastructure/qr/qr-service';
import {
  buildClosureShareUrl,
  buildClosureWhatsAppInvite,
  isWithinQrLimit,
} from '../../infrastructure/share/closure-share-service';
import { escapeHtml, type UIController } from '../store/ui-controller';

type MdDialogElement = HTMLElement & {
  show: () => void;
  close: () => void;
};

type MdTextFieldElement = HTMLElement & {
  value: string;
};

/**
 * Opens a dialog to send a closed shift via WhatsApp link, `.json` file, or offline QR Code.
 */
export function openShareClosureDialog(
  host: HTMLElement,
  session: CashRegisterSession,
  config: AppConfig,
  controller: UIController,
): void {
  if (session.status !== 'closed' || !session.closing) {
    return;
  }

  const payload = createClosureSharePayload(config, session);
  const baseUrl = window.location.origin + window.location.pathname;
  const shareUrl = buildClosureShareUrl(payload, baseUrl);
  const inviteText = buildClosureWhatsAppInvite(payload, shareUrl);
  const fitsQr = isWithinQrLimit(shareUrl);

  const titleLabel =
    session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;
  const diffInfo = formatCashDifferenceLabel(session.closing.cashDifferenceCents);

  host.innerHTML = `
    <md-dialog id="share-closure-dialog">
      <div slot="headline" class="flex items-center gap-2 text-lg font-bold text-on-surface">
        <span class="material-symbols-outlined text-primary">qr_code_2</span>
        <span>Enviar para Consolidação</span>
      </div>
      <div slot="content" class="flex flex-col gap-3.5">
        <div class="rounded-2xl bg-surface-container-low p-3 text-xs">
          <p class="truncate text-sm font-bold text-on-surface">${escapeHtml(titleLabel)}</p>
          <p class="mt-0.5 text-on-surface-variant">
            ${session.operatorName ? `Resp.: ${escapeHtml(session.operatorName)} • ` : ''}
            Vendas: <span class="font-semibold text-on-surface">${formatCentsToBRL(session.closing.summary.totalRevenueCents)}</span> •
            Contado: <span class="font-semibold text-on-surface">${formatCentsToBRL(session.closing.countedCashCents)}</span>
          </p>
          <p class="mt-0.5 text-[11px] font-semibold text-primary">${escapeHtml(diffInfo.label)}</p>
        </div>

        ${
          fitsQr
            ? `
              <div class="flex flex-col items-center gap-2 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4 text-center">
                <div
                  id="share-closure-qr-wrap"
                  class="flex h-[240px] w-[240px] items-center justify-center overflow-hidden rounded-2xl bg-white p-2 shadow-xs"
                >
                  <span class="text-xs text-slate-500">Gerando QR Code...</span>
                </div>
                <p class="max-w-xs text-[11px] text-on-surface-variant">
                  Mostre este QR Code presencialmente para o tesoureiro ler (funciona 100% offline), ou envie o link pelo WhatsApp.
                </p>
              </div>
            `
            : `
              <div class="rounded-2xl bg-secondary-container p-3 text-xs text-on-secondary-container">
                <p class="font-bold">Turno com muitos produtos diferentes para QR Code único</p>
                <p class="mt-0.5 opacity-90">
                  Use <strong>Enviar no WhatsApp</strong>, <strong>Copiar Link</strong> ou <strong>Exportar .json</strong> abaixo.
                </p>
              </div>
            `
        }
      </div>
      <div slot="actions" class="flex flex-wrap items-center justify-end gap-2">
        <md-text-button id="share-closure-close-btn">Fechar</md-text-button>
        <md-outlined-button id="share-closure-json-btn">Exportar .json</md-outlined-button>
        <md-outlined-button id="share-closure-copy-btn">Copiar Link</md-outlined-button>
        <md-filled-button id="share-closure-whatsapp-btn">
          <span slot="icon" class="material-symbols-outlined text-[18px]">share</span>
          WhatsApp
        </md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#share-closure-dialog');
  const qrWrap = host.querySelector<HTMLElement>('#share-closure-qr-wrap');

  if (fitsQr && qrWrap) {
    void renderQrSvg(shareUrl)
      .then((svg) => {
        if (qrWrap.isConnected) {
          qrWrap.innerHTML = svg;
          const svgEl = qrWrap.querySelector('svg');
          if (svgEl) {
            svgEl.setAttribute('class', 'h-full w-full');
          }
        }
      })
      .catch(() => {
        if (qrWrap.isConnected) {
          qrWrap.innerHTML =
            '<span class="px-3 text-xs text-error">Não foi possível gerar o QR Code. Use o link ou .json.</span>';
        }
      });
  }

  host.querySelector<HTMLElement>('#share-closure-copy-btn')?.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      controller.showToast('Link de fechamento copiado!', 'success');
    } catch {
      controller.showToast('Não foi possível copiar o link. Use Exportar .json.', 'error');
    }
  });

  host.querySelector<HTMLElement>('#share-closure-json-btn')?.addEventListener('click', () => {
    controller.exportClosureJson(session);
  });

  host
    .querySelector<HTMLElement>('#share-closure-whatsapp-btn')
    ?.addEventListener('click', async () => {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        try {
          await navigator.share({
            title: `Fechamento - ${titleLabel}`,
            text: inviteText,
          });
          return;
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') {
            return;
          }
        }
      }
      window.open(
        `https://wa.me/?text=${encodeURIComponent(inviteText)}`,
        '_blank',
        'noopener,noreferrer',
      );
    });

  host.querySelector<HTMLElement>('#share-closure-close-btn')?.addEventListener('click', () => {
    dialog?.close();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
  });

  dialog?.show();
}

/**
 * Opens a manual import dialog accepting `#closure=...` links, WhatsApp messages, JSON text,
 * or selecting one or multiple exported `.json` closure files at once.
 */
export function openImportClosureDialog(
  host: HTMLElement,
  controller: UIController,
  onImported?: () => void,
): void {
  host.innerHTML = `
    <md-dialog id="import-closure-dialog">
      <div slot="headline" class="flex items-center gap-2 text-lg font-bold text-on-surface">
        <span class="material-symbols-outlined text-primary">input</span>
        <span>Importar Fechamento</span>
      </div>
      <div slot="content" class="flex flex-col gap-3.5">
        <p class="text-xs text-on-surface-variant">
          Cole a mensagem/link recebido pelo WhatsApp ou selecione um ou mais arquivos <code>.json</code> exportados pelos outros caixas.
        </p>

        <md-outlined-text-field
          id="import-closure-text"
          label="Link #closure=..., mensagem ou JSON"
          type="textarea"
          rows="3"
        ></md-outlined-text-field>

        <div class="flex items-center justify-between gap-2">
          <md-filled-tonal-button id="import-closure-add-text-btn">
            Somar Link Colado
          </md-filled-tonal-button>

          <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container">
            <span class="material-symbols-outlined text-[18px]">upload_file</span>
            <span>Escolher .json</span>
            <input
              id="import-closure-files-input"
              type="file"
              accept=".json,application/json"
              multiple
              class="hidden"
            />
          </label>
        </div>

        <p id="import-closure-feedback" class="hidden rounded-2xl px-3 py-2 text-xs font-semibold"></p>
      </div>
      <div slot="actions">
        <md-filled-button id="import-closure-done-btn">Concluir</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#import-closure-dialog');
  const textInput = host.querySelector<MdTextFieldElement>('#import-closure-text');
  const filesInput = host.querySelector<HTMLInputElement>('#import-closure-files-input');
  const feedbackEl = host.querySelector<HTMLElement>('#import-closure-feedback');

  const showFeedback = (text: string, tone: 'success' | 'info' | 'error'): void => {
    if (!feedbackEl) {
      return;
    }
    const toneClass =
      tone === 'error'
        ? 'bg-error-container text-on-error-container'
        : tone === 'success'
          ? 'bg-primary-container text-on-primary-container'
          : 'bg-secondary-container text-on-secondary-container';
    feedbackEl.className = `rounded-2xl px-3 py-2 text-xs font-semibold ${toneClass}`;
    feedbackEl.textContent = text;
  };

  host
    .querySelector<HTMLElement>('#import-closure-add-text-btn')
    ?.addEventListener('click', async () => {
      const raw = textInput?.value ?? '';
      try {
        const payload = controller.parseClosureInput(raw);
        const result = await controller.importClosurePayload(payload, 'imported');
        if (result.ok) {
          if (textInput) {
            textInput.value = '';
          }
          const shiftTitle = payload.session.label || payload.session.operatorName || 'Fechamento';
          showFeedback(`"${shiftTitle}" somado à consolidação!`, 'success');
          onImported?.();
        } else if (result.duplicate) {
          showFeedback('Este fechamento já foi incluído anteriormente.', 'info');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Link ou conteúdo inválido.';
        showFeedback(message, 'error');
      }
    });

  filesInput?.addEventListener('change', async () => {
    const files = filesInput.files ? Array.from(filesInput.files) : [];
    if (files.length === 0) {
      return;
    }

    let added = 0;
    let duplicates = 0;
    let invalid = 0;

    for (const file of files) {
      try {
        const text = await file.text();
        const payload = controller.parseClosureInput(text);
        const result = await controller.importClosurePayload(payload, 'imported');
        if (result.ok) {
          added += 1;
        } else if (result.duplicate) {
          duplicates += 1;
        }
      } catch {
        invalid += 1;
      }
    }

    filesInput.value = '';

    const parts: string[] = [];
    if (added > 0) {
      parts.push(`${added} ${added === 1 ? 'somado' : 'somados'}`);
      onImported?.();
    }
    if (duplicates > 0) {
      parts.push(`${duplicates} ${duplicates === 1 ? 'já incluído' : 'já incluídos'}`);
    }
    if (invalid > 0) {
      parts.push(`${invalid} ${invalid === 1 ? 'arquivo inválido' : 'arquivos inválidos'}`);
    }

    showFeedback(
      parts.join(' • ') || 'Nenhum arquivo processado.',
      added > 0 ? 'success' : invalid > 0 ? 'error' : 'info',
    );
  });

  host.querySelector<HTMLElement>('#import-closure-done-btn')?.addEventListener('click', () => {
    dialog?.close();
  });

  dialog?.addEventListener('closed', () => {
    host.innerHTML = '';
  });

  dialog?.show();
}

/**
 * Opens the camera / image QR scanner to quickly add one or multiple device closures offline.
 */
export function openScanQrClosureDialog(
  host: HTMLElement,
  controller: UIController,
  onImported?: () => void,
): void {
  let stopScanner: (() => void) | null = null;
  let pendingAfterClose: (() => void) | null = null;
  let lastScannedToken = '';
  let lastScannedAt = 0;
  let processing = false;

  host.innerHTML = `
    <md-dialog id="scan-qr-closure-dialog">
      <div slot="headline" class="flex items-center gap-2 text-lg font-bold text-on-surface">
        <span class="material-symbols-outlined text-primary">qr_code_scanner</span>
        <span>Ler QR de Fechamento</span>
      </div>
      <div slot="content" class="flex flex-col gap-3">
        <div class="relative aspect-square w-full max-w-[300px] self-center overflow-hidden rounded-3xl bg-slate-950">
          <video
            id="qr-scanner-video"
            playsinline
            muted
            autoplay
            class="h-full w-full object-cover"
          ></video>
          <div class="pointer-events-none absolute inset-6 rounded-2xl border-2 border-white/75 shadow-[0_0_0_9999px_rgba(0,0,0,0.28)]"></div>
        </div>

        <div
          id="qr-scanner-status"
          class="rounded-2xl bg-surface-container px-3.5 py-2.5 text-center text-xs font-semibold text-on-surface-variant"
        >
          Aponte a câmera para o QR Code exibido no outro celular.
        </div>

        <div class="flex flex-wrap items-center justify-center gap-2">
          <label class="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container">
            <span class="material-symbols-outlined text-[18px]">image</span>
            <span>Ler QR de Imagem</span>
            <input id="qr-image-file-input" type="file" accept="image/*" class="hidden" />
          </label>

          <md-outlined-button id="qr-fallback-manual-btn">
            Colar Link / .json
          </md-outlined-button>
        </div>
      </div>
      <div slot="actions">
        <md-filled-button id="qr-scanner-close-btn">Concluir</md-filled-button>
      </div>
    </md-dialog>
  `;

  const dialog = host.querySelector<MdDialogElement>('#scan-qr-closure-dialog');
  const videoEl = host.querySelector<HTMLVideoElement>('#qr-scanner-video');
  const statusEl = host.querySelector<HTMLElement>('#qr-scanner-status');
  const imageInput = host.querySelector<HTMLInputElement>('#qr-image-file-input');

  const setStatus = (text: string, tone: 'neutral' | 'success' | 'info' | 'error'): void => {
    if (!statusEl) {
      return;
    }
    const toneClass =
      tone === 'success'
        ? 'bg-primary-container text-on-primary-container'
        : tone === 'error'
          ? 'bg-error-container text-on-error-container'
          : tone === 'info'
            ? 'bg-secondary-container text-on-secondary-container'
            : 'bg-surface-container text-on-surface-variant';
    statusEl.className = `rounded-2xl px-3.5 py-2.5 text-center text-xs font-semibold ${toneClass}`;
    statusEl.textContent = text;
  };

  const handleRawQr = async (rawValue: string): Promise<void> => {
    const now = Date.now();
    if (processing || (rawValue === lastScannedToken && now - lastScannedAt < 2500)) {
      return;
    }
    processing = true;
    lastScannedToken = rawValue;
    lastScannedAt = now;

    try {
      const payload = controller.parseClosureInput(rawValue);
      const result = await controller.importClosurePayload(payload, 'imported');
      const shiftTitle = payload.session.label || payload.session.operatorName || 'Fechamento';
      if (result.ok) {
        setStatus(
          `"${shiftTitle}" somado! Você pode escanear o próximo caixa ou concluir.`,
          'success',
        );
        onImported?.();
      } else if (result.duplicate) {
        setStatus(`"${shiftTitle}" já estava incluído na consolidação.`, 'info');
      }
    } catch {
      setStatus('QR Code lido não contém um fechamento válido do Caixa da Cantina.', 'error');
    } finally {
      processing = false;
    }
  };

  if (videoEl) {
    void startCameraQrScanner(
      videoEl,
      (raw) => {
        void handleRawQr(raw);
      },
      (errMessage) => {
        setStatus(errMessage, 'error');
      },
    ).then((stopFn) => {
      if (!dialog?.isConnected) {
        stopFn();
        return;
      }
      stopScanner = stopFn;
    });
  }

  imageInput?.addEventListener('change', async () => {
    const file = imageInput.files?.[0];
    imageInput.value = '';
    if (!file) {
      return;
    }
    try {
      const raw = await decodeQrFromFile(file);
      if (!raw) {
        setStatus('Nenhum QR Code reconhecido nessa imagem.', 'error');
        return;
      }
      await handleRawQr(raw);
    } catch {
      setStatus('Não foi possível ler a imagem selecionada.', 'error');
    }
  });

  host.querySelector<HTMLElement>('#qr-fallback-manual-btn')?.addEventListener('click', () => {
    pendingAfterClose = () => {
      openImportClosureDialog(host, controller, onImported);
    };
    dialog?.close();
  });

  host.querySelector<HTMLElement>('#qr-scanner-close-btn')?.addEventListener('click', () => {
    dialog?.close();
  });

  dialog?.addEventListener('closed', () => {
    stopScanner?.();
    stopScanner = null;
    host.innerHTML = '';
    const cb = pendingAfterClose;
    pendingAfterClose = null;
    cb?.();
  });

  dialog?.show();
}
