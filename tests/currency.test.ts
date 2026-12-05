import { describe, expect, it } from 'vitest';
import {
  addCents,
  formatCentsCompactBRL,
  formatCentsToBRL,
  formatCentsToInput,
  multiplyCents,
  parseBRLInputToCents,
} from '../src/domain/currency';

describe('currency', () => {
  describe('formatCentsToBRL', () => {
    it('formats zero, small values, thousands, and negative values accurately', () => {
      expect(formatCentsToBRL(0)).toBe('R$ 0,00');
      expect(formatCentsToBRL(5)).toBe('R$ 0,05');
      expect(formatCentsToBRL(1250)).toBe('R$ 12,50');
      expect(formatCentsToBRL(125090)).toBe('R$ 1.250,90');
      expect(formatCentsToBRL(100000000)).toBe('R$ 1.000.000,00');
      expect(formatCentsToBRL(-500)).toBe('-R$ 5,00');
    });

    it('handles non-finite numbers safely as zero', () => {
      expect(formatCentsToBRL(Number.NaN)).toBe('R$ 0,00');
      expect(formatCentsToBRL(Number.POSITIVE_INFINITY)).toBe('R$ 0,00');
    });
  });

  describe('formatCentsCompactBRL', () => {
    it('omits decimal zero on whole reais and preserves fractional cents', () => {
      expect(formatCentsCompactBRL(2500)).toBe('R$ 25');
      expect(formatCentsCompactBRL(120000)).toBe('R$ 1.200');
      expect(formatCentsCompactBRL(-500)).toBe('-R$ 5');
      expect(formatCentsCompactBRL(1250)).toBe('R$ 12,50');
      expect(formatCentsCompactBRL(Number.NaN)).toBe('R$ 0');
    });
  });

  describe('formatCentsToInput', () => {
    it('formats positive cents without currency symbol and clamps negatives to 0,00', () => {
      expect(formatCentsToInput(1250)).toBe('12,50');
      expect(formatCentsToInput(0)).toBe('0,00');
      expect(formatCentsToInput(-100)).toBe('0,00');
      expect(formatCentsToInput(Number.NaN)).toBe('0,00');
    });
  });

  describe('parseBRLInputToCents', () => {
    it('parses Brazilian and decimal formats without floating-point drift', () => {
      expect(parseBRLInputToCents('R$ 12,50')).toBe(1250);
      expect(parseBRLInputToCents('1.250,90')).toBe(125090);
      expect(parseBRLInputToCents('12.50')).toBe(1250);
      expect(parseBRLInputToCents('12,5')).toBe(1250);
      expect(parseBRLInputToCents('12')).toBe(1200);
      expect(parseBRLInputToCents('19,99')).toBe(1999);
      expect(parseBRLInputToCents('1.250')).toBe(125000);
      expect(parseBRLInputToCents('1,250.90')).toBe(125090);
      expect(parseBRLInputToCents('0,00')).toBe(0);
    });

    it('returns null for empty, negative, or malformed inputs', () => {
      expect(parseBRLInputToCents('')).toBeNull();
      expect(parseBRLInputToCents('   ')).toBeNull();
      expect(parseBRLInputToCents('-10,00')).toBeNull();
      expect(parseBRLInputToCents('abc')).toBeNull();
      expect(parseBRLInputToCents('12,345')).toBeNull();
      expect(parseBRLInputToCents('12,3,4')).toBeNull();
      expect(parseBRLInputToCents('12.3456')).toBeNull();
      expect(parseBRLInputToCents('R$ ')).toBeNull();
    });
  });

  describe('integer arithmetic helpers', () => {
    it('adds and multiplies cents without floating-point inaccuracies', () => {
      expect(addCents(10, 20)).toBe(30);
      expect(addCents(1999, 1001, 500)).toBe(3500);
      expect(multiplyCents(1999, 3)).toBe(5997);
    });
  });
});
