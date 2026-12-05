import { describe, expect, it } from 'vitest';
import { isPaymentMethod, resolveEnabledPaymentMethods } from '../src/domain/types';
import {
  isValidHexColor,
  isValidPin,
  validateAppConfigInput,
  validateProductInput,
  validateSharePayload,
} from '../src/domain/validators';

describe('validators', () => {
  it('validates 4-digit numeric PINs and 6-digit hex colors', () => {
    expect(isValidPin('1234')).toBe(true);
    expect(isValidPin('0000')).toBe(true);
    expect(isValidPin('123')).toBe(false);
    expect(isValidPin('12345')).toBe(false);
    expect(isValidPin('12a4')).toBe(false);

    expect(isValidHexColor('#1e40af')).toBe(true);
    expect(isValidHexColor('#ABCDEF')).toBe(true);
    expect(isValidHexColor('1e40af')).toBe(false);
    expect(isValidHexColor('#123')).toBe(false);
    expect(isValidHexColor('#zzzzzz')).toBe(false);
  });

  it('validates product inputs', () => {
    const valid = validateProductInput({
      name: '  Pastel  ',
      priceCents: 1000,
      category: ' Salgados ',
      emoji: '🥟',
      soldOut: false,
    });
    expect(valid.valid).toBe(true);
    if (valid.valid) {
      expect(valid.data.name).toBe('Pastel');
      expect(valid.data.category).toBe('Salgados');
    }

    const invalid = validateProductInput({
      name: '   ',
      priceCents: 0,
      category: '',
    });
    expect(invalid.valid).toBe(false);
    if (!invalid.valid) {
      expect(invalid.errors).toHaveLength(3);
    }

    const negative = validateProductInput({
      name: 'Refri',
      priceCents: -100,
      category: 'Bebidas',
    });
    expect(negative.valid).toBe(false);
  });

  it('validates app config inputs including optional PIN, categories, and logo URL', () => {
    const valid = validateAppConfigInput({
      organizationName: 'Paróquia',
      eventName: 'Quermesse',
      themeColor: '#1e40af',
      categories: ['Salgados', 'Salgados', ' Doces '],
      adminPin: '4321',
      logoDataUrl: 'data:image/webp;base64,AAAA',
    });
    expect(valid.valid).toBe(true);
    if (valid.valid) {
      expect(valid.data.categories).toEqual(['Salgados', 'Doces']);
      expect(valid.data.adminPin).toBe('4321');
    }

    const invalid = validateAppConfigInput({
      organizationName: '',
      eventName: '',
      themeColor: 'blue',
      categories: ['  '],
      adminPin: '12',
      logoDataUrl: 'https://evil.example/logo.png',
    });
    expect(invalid.valid).toBe(false);
    if (!invalid.valid) {
      expect(invalid.errors.length).toBeGreaterThanOrEqual(5);
    }

    expect(isPaymentMethod('pix')).toBe(true);
    expect(isPaymentMethod('fiado')).toBe(true);
    expect(isPaymentMethod('bitcoin')).toBe(false);
    expect(resolveEnabledPaymentMethods(undefined)).toEqual([
      'cash',
      'pix',
      'debit',
      'credit',
      'fiado',
    ]);
    expect(resolveEnabledPaymentMethods({ enabledPaymentMethods: [] })).toEqual([
      'cash',
      'pix',
      'debit',
      'credit',
      'fiado',
    ]);
    expect(resolveEnabledPaymentMethods({ enabledPaymentMethods: ['credit', 'pix', 'credit'] })).toEqual([
      'pix',
      'credit',
    ]);

    const withSubset = validateAppConfigInput({
      organizationName: 'Paróquia',
      eventName: 'Quermesse',
      themeColor: '#1e40af',
      categories: ['Salgados'],
      enabledPaymentMethods: ['credit', 'cash', 'credit'],
    });
    expect(withSubset.valid).toBe(true);
    if (withSubset.valid) {
      expect(withSubset.data.enabledPaymentMethods).toEqual(['cash', 'credit']);
    }

    const emptyMethods = validateAppConfigInput({
      organizationName: 'Paróquia',
      eventName: 'Quermesse',
      themeColor: '#1e40af',
      categories: ['Salgados'],
      enabledPaymentMethods: [],
    });
    expect(emptyMethods.valid).toBe(false);

    const invalidMethod = validateAppConfigInput({
      organizationName: 'Paróquia',
      eventName: 'Quermesse',
      themeColor: '#1e40af',
      categories: ['Salgados'],
      enabledPaymentMethods: ['pix', 'boleto' as never],
    });
    expect(invalidMethod.valid).toBe(false);

    const nonArrayMethods = validateAppConfigInput({
      organizationName: 'Paróquia',
      eventName: 'Quermesse',
      themeColor: '#1e40af',
      categories: ['Salgados'],
      enabledPaymentMethods: 'pix' as never,
    });
    expect(nonArrayMethods.valid).toBe(false);
  });

  it('validates SharePayload structure strictly', () => {
    const validPayload = {
      version: 1,
      config: {
        organizationName: 'Paróquia São José',
        eventName: 'Festa 2026',
        themeColor: '#1e40af',
        categories: ['Salgados'],
        enabledPaymentMethods: ['cash', 'pix'],
      },
      products: [
        {
          id: 'p1',
          name: 'Pastel',
          priceCents: 1000,
          category: 'Salgados',
          soldOut: false,
          order: 0,
        },
      ],
    };

    expect(validateSharePayload(validPayload).valid).toBe(true);
    expect(validateSharePayload(null).valid).toBe(false);
    expect(validateSharePayload([]).valid).toBe(false);
    expect(validateSharePayload({ ...validPayload, version: 2 }).valid).toBe(false);
    expect(validateSharePayload({ version: 1 }).valid).toBe(false);
    expect(validateSharePayload({ ...validPayload, products: 'bad' }).valid).toBe(false);
    expect(validateSharePayload({ ...validPayload, products: [null] }).valid).toBe(false);
    expect(
      validateSharePayload({
        ...validPayload,
        products: [{ name: 'No ID', priceCents: 500, category: 'Salgados', soldOut: false }],
      }).valid,
    ).toBe(false);
    expect(
      validateSharePayload({
        ...validPayload,
        products: [{ id: 'p1', name: '', priceCents: -1, category: '', soldOut: false }],
      }).valid,
    ).toBe(false);
  });
});
