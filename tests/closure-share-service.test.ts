import LZString from 'lz-string';
import { describe, expect, it, vi } from 'vitest';
import { createClosureSharePayload } from '../src/domain/consolidation';
import type { AppConfig, CashRegisterSession } from '../src/domain/types';
import {
  buildClosureShareUrl,
  buildClosureWhatsAppInvite,
  exportClosureJsonFile,
  isWithinQrLimit,
  MAX_QR_PAYLOAD_LENGTH,
  parseClosureShareInput,
  serializeClosureJson,
} from '../src/infrastructure/share/closure-share-service';

const config: AppConfig = {
  id: 'default',
  initialized: true,
  organizationName: 'Paróquia São José',
  eventName: 'Festa do Padroeiro 2026',
  themeColor: '#1e40af',
  colorMode: 'light',
  categories: ['Salgados', 'Bebidas'],
};

const closedSession: CashRegisterSession = {
  id: 'caixa-10',
  status: 'closed',
  openedAt: 1_780_000_000_000,
  openingCashCents: 10000,
  label: 'Sábado Noite',
  operatorName: 'Maria',
  closing: {
    closedAt: 1_780_010_000_000,
    expectedCashCents: 15000,
    countedCashCents: 15000,
    cashDifferenceCents: 0,
    priorFiadoReceipts: { cash: 0, pix: 0, debit: 0, credit: 0 },
    summary: {
      totalRevenueCents: 5000,
      totalOrders: 2,
      byPaymentMethod: {
        cash: { count: 2, totalCents: 5000, percentage: 100 },
        pix: { count: 0, totalCents: 0, percentage: 0 },
        debit: { count: 0, totalCents: 0, percentage: 0 },
        credit: { count: 0, totalCents: 0, percentage: 0 },
        fiado: { count: 0, totalCents: 0, percentage: 0 },
      },
      productRanking: [{ productId: 'p1', name: 'Pastel', quantitySold: 5, totalCents: 5000 }],
      fiadoDebtors: [],
    },
  },
};

describe('closure-share-service', () => {
  it('encodes closure URLs and parses links, WhatsApp invites, raw tokens, and JSON', () => {
    const payload = createClosureSharePayload(config, closedSession);
    const url = buildClosureShareUrl(payload, 'https://cantina.example.com/#ignored');

    expect(url.startsWith('https://cantina.example.com/#closure=')).toBe(true);
    expect(isWithinQrLimit(url)).toBe(true);
    expect(isWithinQrLimit('x'.repeat(MAX_QR_PAYLOAD_LENGTH + 1))).toBe(false);

    expect(parseClosureShareInput(url)).toEqual(payload);

    const hashOnly = url.slice(url.indexOf('#'));
    expect(parseClosureShareInput(hashOnly)).toEqual(payload);

    const rawToken = url.split('#closure=')[1];
    expect(parseClosureShareInput(rawToken)).toEqual(payload);

    const whatsappMsg = buildClosureWhatsAppInvite(payload, url);
    expect(whatsappMsg).toContain('*FECHAMENTO PARA CONSOLIDAÇÃO - Festa do Padroeiro 2026*');
    expect(whatsappMsg).toContain('Caixa: Sábado Noite (Maria)');
    expect(parseClosureShareInput(whatsappMsg)).toEqual(payload);

    const jsonText = serializeClosureJson(payload);
    expect(parseClosureShareInput(jsonText)).toEqual(payload);
  });

  it('rejects empty, malformed, or invalid closure payloads', () => {
    expect(() => parseClosureShareInput('   ')).toThrow();
    expect(() => parseClosureShareInput('#closure=')).toThrow();
    expect(() => parseClosureShareInput('{invalid-json')).toThrow();
    expect(() => parseClosureShareInput('{"version":1,"type":"wrong"}')).toThrow();
    expect(() => parseClosureShareInput('#closure=not_valid_lzstring')).toThrow();

    const invalidCompressedJson = LZString.compressToEncodedURIComponent('not-json');
    expect(() => parseClosureShareInput(invalidCompressedJson)).toThrow();

    const invalidCompressedSchema = LZString.compressToEncodedURIComponent(
      JSON.stringify({ version: 1, type: 'wrong' }),
    );
    expect(() => parseClosureShareInput(`#closure=${invalidCompressedSchema}`)).toThrow();
  });

  it('triggers closure JSON file download cleanly and falls back when label/operator are omitted', () => {
    const createObjectUrl = vi.fn(() => 'blob:mock-closure-url');
    const revokeObjectUrl = vi.fn();
    Object.defineProperty(URL, 'createObjectURL', { value: createObjectUrl, writable: true });
    Object.defineProperty(URL, 'revokeObjectURL', { value: revokeObjectUrl, writable: true });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);

    const filename = exportClosureJsonFile(config, closedSession);
    expect(filename).toBe('fechamento-festa-do-padroeiro-2026-sabado-noite.json');
    expect(createObjectUrl).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectUrl).toHaveBeenCalledWith('blob:mock-closure-url');

    const minimalSession: CashRegisterSession = {
      ...closedSession,
      label: undefined,
      operatorName: undefined,
    };
    const minimalFilename = exportClosureJsonFile(config, minimalSession);
    expect(minimalFilename).toMatch(/^fechamento-festa-do-padroeiro-2026-/);
    const minimalPayload = createClosureSharePayload(config, minimalSession);
    const minimalInvite = buildClosureWhatsAppInvite(minimalPayload, 'https://x.test/#closure=1');
    expect(minimalInvite).toContain('Caixa: Turno de ');

    clickSpy.mockRestore();
  });
});
