import jsQR from 'jsqr';
import QRCode from 'qrcode';

interface BarcodeDetectorInstance {
  detect(source: ImageBitmapSource): Promise<Array<{ rawValue?: string }>>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

/**
 * Renders a compact QR Code SVG markup string suitable for embedding inline.
 */
export async function renderQrSvg(text: string): Promise<string> {
  return QRCode.toString(text, {
    type: 'svg',
    errorCorrectionLevel: 'L',
    margin: 2,
    width: 280,
    color: {
      dark: '#0f172a',
      light: '#ffffff',
    },
  });
}

/**
 * Decodes a QR Code string directly from raw RGBA pixel data.
 */
export function decodeQrFromImageData(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): string | null {
  const result = jsQR(data, width, height, {
    inversionAttempts: 'dontInvert',
  });
  return result?.data ?? null;
}

/**
 * Decodes a QR Code from a user-selected or photographed image file.
 */
export async function decodeQrFromFile(file: File): Promise<string | null> {
  const bitmap = await createImageBitmap(file);
  try {
    const maxEdge = 1600;
    const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) {
      return null;
    }
    ctx.drawImage(bitmap, 0, 0, width, height);
    const imageData = ctx.getImageData(0, 0, width, height);
    return decodeQrFromImageData(imageData.data, width, height);
  } finally {
    bitmap.close();
  }
}

/**
 * Starts rear-camera QR scanning on `videoEl` and returns an idempotent cleanup function
 * that stops animation frames and releases all camera tracks.
 */
export async function startCameraQrScanner(
  videoEl: HTMLVideoElement,
  onDetect: (rawValue: string) => void,
  onError: (message: string) => void,
): Promise<() => void> {
  if (typeof navigator === 'undefined' || !navigator.mediaDevices?.getUserMedia) {
    onError('Câmera indisponível neste navegador. Use "Ler QR de Imagem" ou "Colar Link / .json".');
    return () => undefined;
  }

  let stopped = false;
  let rafId = 0;
  let stream: MediaStream | null = null;

  const stop = (): void => {
    if (stopped) {
      return;
    }
    stopped = true;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
    if (stream) {
      for (const track of stream.getTracks()) {
        track.stop();
      }
      stream = null;
    }
    videoEl.srcObject = null;
  };

  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: { ideal: 'environment' } },
      audio: false,
    });
  } catch {
    onError(
      'Permissão da câmera negada ou indisponível. Use "Ler QR de Imagem" ou "Colar Link / .json".',
    );
    return stop;
  }

  if (stopped) {
    stop();
    return stop;
  }

  videoEl.srcObject = stream;
  try {
    await videoEl.play();
  } catch {
    stop();
    onError('Não foi possível iniciar a visualização da câmera.');
    return stop;
  }

  const BarcodeDetectorCtor = (
    window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
  ).BarcodeDetector;
  const detector = BarcodeDetectorCtor
    ? new BarcodeDetectorCtor({ formats: ['qr_code'] })
    : null;

  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  let lastScanAt = 0;
  let detecting = false;

  const tick = (now: number): void => {
    if (stopped) {
      return;
    }

    if (!detecting && now - lastScanAt >= 150 && videoEl.readyState >= 2 && videoEl.videoWidth > 0) {
      lastScanAt = now;
      detecting = true;

      if (detector) {
        void detector
          .detect(videoEl)
          .then((codes) => {
            if (stopped) {
              return;
            }
            const firstValue = codes.find((code) => Boolean(code.rawValue))?.rawValue;
            if (firstValue) {
              onDetect(firstValue);
            }
          })
          .catch(() => undefined)
          .finally(() => {
            detecting = false;
          });
      } else if (ctx) {
        const vw = videoEl.videoWidth;
        const vh = videoEl.videoHeight;
        if (canvas.width !== vw || canvas.height !== vh) {
          canvas.width = vw;
          canvas.height = vh;
        }
        ctx.drawImage(videoEl, 0, 0, vw, vh);
        const imageData = ctx.getImageData(0, 0, vw, vh);
        const raw = decodeQrFromImageData(imageData.data, vw, vh);
        detecting = false;
        if (raw) {
          onDetect(raw);
        }
      } else {
        detecting = false;
      }
    }

    rafId = window.requestAnimationFrame(tick);
  };

  rafId = window.requestAnimationFrame(tick);
  return stop;
}
