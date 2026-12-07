import { describe, expect, it, vi } from 'vitest';
import type { AppConfig, Product } from '../src/domain/types';
import {
  buildShareUrl,
  buildShareWhatsAppInvite,
  createSharePayload,
  exportJsonFile,
  parseJson,
  parseShareInput,
  serializeJson,
  ShareService,
  slugifyEventName,
} from '../src/infrastructure/share/share-service';

const baseConfig: AppConfig = {
  id: 'default',
  initialized: true,
  organizationName: 'Paróquia São José',
  eventName: 'Festa Junina 2026!',
  themeColor: '#1e40af',
  colorMode: 'dark',
  logoDataUrl: 'data:image/webp;base64,UklGRh4AAABXRUJQVlA4',
  adminPin: '1234',
  categories: ['Salgados', 'Bebidas'],
  enabledPaymentMethods: ['cash', 'pix'],
};

const baseProducts: Product[] = [
  {
    id: 'p1',
    name: 'Pastel',
    priceCents: 1000,
    category: 'Salgados',
    emoji: '🥟',
    soldOut: false,
    order: 0,
  },
];

describe('share-service', () => {
  it('omits logoDataUrl in share URLs and round-trips full URL, hash, and raw token', () => {
    const codec = new ShareService();
    const payloadWithLogo = createSharePayload(baseConfig, baseProducts, true);
    expect(payloadWithLogo.config.logoDataUrl).toBe(baseConfig.logoDataUrl);

    const payloadWithoutLogo = createSharePayload(baseConfig, baseProducts, false);
    expect(payloadWithoutLogo.config.logoDataUrl).toBeUndefined();

    const fullUrl = codec.buildShareUrl(payloadWithLogo, 'https://cantina.example.com/?v=1#old');
    expect(fullUrl).toContain('https://cantina.example.com/?v=1#import=');

    const fromFullUrl = codec.parseShareInput(fullUrl);
    expect(fromFullUrl.config.logoDataUrl).toBeUndefined();
    expect(fromFullUrl.config.organizationName).toBe('Paróquia São José');
    expect(fromFullUrl.config.enabledPaymentMethods).toEqual(['cash', 'pix']);
    expect(fromFullUrl.products).toEqual(baseProducts);

    const hashOnly = `#${fullUrl.split('#')[1]}`;
    expect(parseShareInput(hashOnly).config.eventName).toBe('Festa Junina 2026!');

    const importKeyOnly = fullUrl.split('#')[1];
    expect(parseShareInput(importKeyOnly).products).toHaveLength(1);

    const rawToken = fullUrl.split('#import=')[1];
    expect(parseShareInput(rawToken).config.adminPin).toBe('1234');
  });

  it('preserves logoDataUrl in JSON serialization and parsing', () => {
    const codec = new ShareService();
    const payload = createSharePayload(baseConfig, baseProducts, true);
    const json = codec.serializeJson(payload);
    const parsed = codec.parseJson(json);

    expect(parsed.config.logoDataUrl).toBe(baseConfig.logoDataUrl);
    expect(parsed.config.enabledPaymentMethods).toEqual(['cash', 'pix']);
    expect(parsed.products).toEqual(baseProducts);
  });

  it('throws descriptive errors for invalid or corrupted share inputs and JSON', () => {
    expect(() => parseShareInput('   ')).toThrow(/vazio/);
    expect(() => parseShareInput('#import=!!!invalid!!!')).toThrow();
    expect(() => parseJson('not-json')).toThrow(/inválido/);
    expect(() => parseJson('{"version":99}')).toThrow();
    expect(() => buildShareUrl(createSharePayload(baseConfig, baseProducts, false), 'https://a.b')).not.toThrow();
    expect(serializeJson(createSharePayload(baseConfig, baseProducts, false))).toContain('"version": 1');
  });

  it('slugifies event names and exports a downloadable JSON file', () => {
    expect(slugifyEventName('Festa de São João 2026!')).toBe('festa-de-sao-joao-2026');
    expect(slugifyEventName('   ')).toBe('evento');

    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });

    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const filename = exportJsonFile(baseConfig, baseProducts);
    expect(filename).toBe('quermesse-festa-junina-2026.json');
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    clickSpy.mockRestore();
    vi.unstubAllGlobals();
  });

  it('extracts #import= payload directly from multi-line WhatsApp invite text', () => {
    const payload = createSharePayload(baseConfig, baseProducts, false);
    const shareUrl = buildShareUrl(payload, 'https://cantina.example.com/');
    const invite = buildShareWhatsAppInvite(baseConfig, baseProducts.length, shareUrl);

    expect(invite).toContain('*Festa Junina 2026!*');
    expect(invite).toContain('Paróquia São José');
    expect(invite).toContain('1 produto.');
    expect(invite).toContain('Começar a Vender');

    const wrappedText = `${invite}\nQualquer dúvida me avise!`;
    const parsed = parseShareInput(wrappedText);
    expect(parsed.config.eventName).toBe('Festa Junina 2026!');
    expect(parsed.products).toEqual(baseProducts);
  });
});
