import LZString from 'lz-string';
import { formatCashDifferenceLabel } from '../../domain/cash-session';
import { createClosureSharePayload, validateClosureSharePayload } from '../../domain/consolidation';
import { formatCentsToBRL } from '../../domain/currency';
import type { AppConfig, CashRegisterSession, ClosureSharePayload } from '../../domain/types';
import { slugifyEventName } from './share-service';

export const CLOSURE_HASH_KEY = 'closure=';
export const MAX_QR_PAYLOAD_LENGTH = 1800;

/**
 * Encodes a ClosureSharePayload into a compressed `#closure=...` URL.
 */
export function buildClosureShareUrl(payload: ClosureSharePayload, baseUrl: string): string {
  const compressed = LZString.compressToEncodedURIComponent(JSON.stringify(payload));
  const cleanBase = baseUrl.split('#')[0];
  return `${cleanBase}#${CLOSURE_HASH_KEY}${compressed}`;
}

/**
 * Checks whether an encoded closure string fits comfortably inside a fast-scan QR Code.
 */
export function isWithinQrLimit(content: string): boolean {
  return content.length <= MAX_QR_PAYLOAD_LENGTH;
}

/**
 * Parses a closure payload from a raw JSON string, full URL, WhatsApp message containing
 * `#closure=...`, hash fragment, or raw compressed token.
 */
export function parseClosureShareInput(input: string): ClosureSharePayload {
  const trimmed = input.trim();
  if (!trimmed) {
    throw new Error('Link ou arquivo de fechamento vazio.');
  }

  if (trimmed.startsWith('{')) {
    let parsedJson: unknown;
    try {
      parsedJson = JSON.parse(trimmed);
    } catch {
      throw new Error('Arquivo JSON de fechamento inválido ou corrompido.');
    }
    const validation = validateClosureSharePayload(parsedJson);
    if (!validation.valid) {
      throw new Error(validation.errors.join(' '));
    }
    return validation.data;
  }

  let token = trimmed;
  const keyIndex = trimmed.indexOf(CLOSURE_HASH_KEY);
  if (keyIndex !== -1) {
    const afterKey = trimmed.slice(keyIndex + CLOSURE_HASH_KEY.length);
    const match = /^([^\s#]+)/.exec(afterKey);
    token = match ? match[1] : '';
  }

  const decompressed = LZString.decompressFromEncodedURIComponent(token);
  if (!decompressed) {
    throw new Error('Não foi possível decodificar o link de fechamento.');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(decompressed);
  } catch {
    throw new Error('Conteúdo do link de fechamento não é um JSON válido.');
  }

  const validation = validateClosureSharePayload(parsed);
  if (!validation.valid) {
    throw new Error(validation.errors.join(' '));
  }

  return validation.data;
}

/**
 * Serializes a ClosureSharePayload into formatted JSON.
 */
export function serializeClosureJson(payload: ClosureSharePayload): string {
  return JSON.stringify(payload, null, 2);
}

/**
 * Triggers browser download of `fechamento-<eventSlug>-<shiftSlug>.json`.
 */
export function exportClosureJsonFile(config: AppConfig, session: CashRegisterSession): string {
  const payload = createClosureSharePayload(config, session);
  const content = serializeClosureJson(payload);
  const eventSlug = slugifyEventName(config.eventName);
  const shiftSlug = slugifyEventName(
    session.label || new Date(session.openedAt).toLocaleDateString('pt-BR'),
  );
  const filename = `fechamento-${eventSlug}-${shiftSlug}.json`;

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

/**
 * Builds a friendly WhatsApp message containing closure summary and the clickable `#closure=` link.
 */
export function buildClosureWhatsAppInvite(
  payload: ClosureSharePayload,
  shareUrl: string,
): string {
  const { session } = payload;
  const shiftTitle =
    session.label || `Turno de ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;
  const diff = formatCashDifferenceLabel(session.cashDifferenceCents);

  const lines: string[] = [
    `*FECHAMENTO PARA CONSOLIDAÇÃO - ${payload.eventName}*`,
    `Caixa: ${shiftTitle}${session.operatorName ? ` (${session.operatorName})` : ''}`,
    `Total de Vendas: ${formatCentsToBRL(session.summary.totalRevenueCents)} (${session.summary.totalOrders} ped.)`,
    `Dinheiro Contado: ${formatCentsToBRL(session.countedCashCents)} • ${diff.label}`,
    '',
    'Toque no link abaixo para somar este caixa no Fechamento Geral:',
    shareUrl,
  ];

  return lines.join('\n');
}
