import LZString from 'lz-string';
import type { IShareCodec } from '../../domain/ports';
import type { AppConfig, Product, SharePayload } from '../../domain/types';
import { validateSharePayload } from '../../domain/validators';

const IMPORT_HASH_KEY = 'import=';

/**
 * Builds a SharePayload from app configuration and product list.
 */
export function createSharePayload(
  config: AppConfig,
  products: readonly Product[],
  includeLogo: boolean,
): SharePayload {
  const { id: _id, initialized: _initialized, colorMode: _colorMode, logoDataUrl, ...rest } = config;
  return {
    version: 1,
    config: {
      ...rest,
      categories: [...rest.categories],
      ...(rest.enabledPaymentMethods
        ? { enabledPaymentMethods: [...rest.enabledPaymentMethods] }
        : {}),
      ...(includeLogo && logoDataUrl ? { logoDataUrl } : {}),
    },
    products: products.map((product) => ({ ...product })),
  };
}

/**
 * Encodes a SharePayload into a compressed `#import=...` URL (omitting logoDataUrl for brevity).
 */
export function buildShareUrl(payload: SharePayload, baseUrl: string): string {
  const { logoDataUrl: _omitted, ...configWithoutLogo } = payload.config;
  const compactPayload: SharePayload = {
    version: 1,
    config: configWithoutLogo,
    products: payload.products,
  };
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(compactPayload));
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}#${IMPORT_HASH_KEY}${compressed}`;
}

/**
 * Formats a friendly Portuguese WhatsApp invite message containing the `#import=` link.
 */
export function buildShareWhatsAppInvite(
  config: Pick<AppConfig, 'eventName' | 'organizationName'>,
  productCount: number,
  shareUrl: string,
): string {
  return [
    `Olá! Você foi convidado para ajudar no caixa de *${config.eventName}* (${config.organizationName}).`,
    `Cardápio pronto com ${productCount} ${productCount === 1 ? 'produto' : 'produtos'}.`,
    '',
    'É só tocar no link abaixo e depois em "Começar a Vender":',
    shareUrl,
  ].join('\n');
}

/**
 * Extracts compressed payload from a full URL, hash fragment, or raw compressed token,
 * then decompresses and validates it against SharePayload rules.
 */
export function parseShareInput(input: string): SharePayload {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Link ou código de importação vazio.');
  }

  let token = trimmed;
  const keyIndex = trimmed.indexOf(IMPORT_HASH_KEY);
  if (keyIndex !== -1) {
    const afterKey = trimmed.slice(keyIndex + IMPORT_HASH_KEY.length);
    const match = /^([^\s#]+)/.exec(afterKey);
    token = match ? match[1] : '';
  } else {
    const hashIndex = trimmed.indexOf('#');
    if (hashIndex !== -1) {
      token = trimmed.slice(hashIndex + 1);
    }
    const match = /^([^\s#]+)/.exec(token);
    token = match ? match[1] : '';
  }

  const decompressed = LZString.decompressFromEncodedURIComponent(token);
  if (!decompressed) {
    throw new Error('Não foi possível decodificar o link de importação.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decompressed);
  } catch {
    throw new Error('Conteúdo do link de importação não é um JSON válido.');
  }

  const validation = validateSharePayload(parsed);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  return validation.data;
}

/**
 * Serializes a SharePayload into formatted JSON (preserving logoDataUrl).
 */
export function serializeJson(payload: SharePayload): string {
  return JSON.stringify(payload, null, 2);
}

/**
 * Parses and validates a JSON string representing an exported quermesse configuration.
 */
export function parseJson(jsonText: string): SharePayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(jsonText);
  } catch {
    throw new Error('Arquivo JSON inválido ou corrompido.');
  }

  const validation = validateSharePayload(parsed);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  return validation.data;
}

/**
 * Generates a URL-safe filename slug from an event name.
 */
export function slugifyEventName(eventName: string): string {
  const slug = eventName
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || 'evento';
}

/**
 * Triggers browser download of `quermesse-<slug>.json` including the logoDataUrl when set.
 */
export function exportJsonFile(config: AppConfig, products: readonly Product[]): string {
  const payload = createSharePayload(config, products, true);
  const content = serializeJson(payload);
  const filename = `quermesse-${slugifyEventName(config.eventName)}.json`;

  const blob = new Blob([content], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);

  return filename;
}

export class ShareService implements IShareCodec {
  buildShareUrl(payload: SharePayload, baseUrl: string): string {
    return buildShareUrl(payload, baseUrl);
  }

  parseShareInput(input: string): SharePayload {
    return parseShareInput(input);
  }

  serializeJson(payload: SharePayload): string {
    return serializeJson(payload);
  }

  parseJson(jsonText: string): SharePayload {
    return parseJson(jsonText);
  }
}
