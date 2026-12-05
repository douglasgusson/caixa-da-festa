import { argbFromHex, hexFromArgb, themeFromSourceColor } from '@material/material-color-utilities';
import type { ColorSchemeMode } from '../../domain/types';
import { isValidHexColor } from '../../domain/validators';

const DEFAULT_SOURCE_HEX = '#1e40af';
const MAX_LOGO_DIMENSION = 256;

function camelToKebab(key: string): string {
  return key.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

/**
 * Generates Material Design 3 dynamic light/dark CSS tokens from a source hex color
 * and updates `<meta name="theme-color">`.
 */
export function applyM3Theme(sourceHex: string, colorMode: ColorSchemeMode): void {
  const validHex = isValidHexColor(sourceHex) ? sourceHex : DEFAULT_SOURCE_HEX;
  const theme = themeFromSourceColor(argbFromHex(validHex));
  const scheme = colorMode === 'dark' ? theme.schemes.dark : theme.schemes.light;
  const root = document.documentElement;

  const schemeJson = scheme.toJSON() as Record<string, number>;
  for (const [key, argb] of Object.entries(schemeJson)) {
    root.style.setProperty(`--md-sys-color-${camelToKebab(key)}`, hexFromArgb(argb));
  }

  // Derive M3 surface container tonal hierarchy from the neutral palette
  const neutral = theme.palettes.neutral;
  const tones =
    colorMode === 'dark'
      ? {
          'surface-dim': 6,
          surface: 6,
          'surface-bright': 24,
          'surface-container-lowest': 4,
          'surface-container-low': 10,
          'surface-container': 12,
          'surface-container-high': 17,
          'surface-container-highest': 22,
        }
      : {
          'surface-dim': 87,
          surface: 98,
          'surface-bright': 98,
          'surface-container-lowest': 100,
          'surface-container-low': 96,
          'surface-container': 94,
          'surface-container-high': 92,
          'surface-container-highest': 90,
        };

  for (const [tokenName, tone] of Object.entries(tones)) {
    root.style.setProperty(`--md-sys-color-${tokenName}`, hexFromArgb(neutral.tone(tone)));
  }

  root.dataset.colorMode = colorMode;
  root.style.colorScheme = colorMode;

  const themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
  if (themeMeta) {
    themeMeta.content = hexFromArgb(scheme.primary);
  }
}

/**
 * Resizes an uploaded logo image to at most 256x256px and encodes it as a WebP Data URL.
 */
export async function processLogoImage(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  try {
    const scale = Math.min(1, MAX_LOGO_DIMENSION / Math.max(bitmap.width, bitmap.height));
    const width = Math.max(1, Math.round(bitmap.width * scale));
    const height = Math.max(1, Math.round(bitmap.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Contexto 2D indisponível para processar a imagem.');
    }

    ctx.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL('image/webp', 0.82);
  } finally {
    bitmap.close();
  }
}
