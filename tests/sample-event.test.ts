import { describe, expect, it } from 'vitest';
import { createSampleEvent } from '../src/domain/sample-event';
import { PAYMENT_METHODS } from '../src/domain/types';
import { validateAppConfigInput, validateProductInput } from '../src/domain/validators';

describe('sample-event', () => {
  it('generates a valid config and 8 consistent sample products', () => {
    const { config, products } = createSampleEvent();

    expect(config.id).toBe('default');
    expect(config.initialized).toBe(true);
    expect(config.organizationName).toBe('Paróquia São José');
    expect(config.eventName).toBe('Festa do Padroeiro');
    expect(config.enabledPaymentMethods).toEqual([...PAYMENT_METHODS]);

    const configCheck = validateAppConfigInput(config);
    expect(configCheck.valid).toBe(true);

    expect(products).toHaveLength(8);
    const ids = new Set<string>();

    products.forEach((product, idx) => {
      expect(ids.has(product.id)).toBe(false);
      ids.add(product.id);

      expect(product.order).toBe(idx);
      expect(product.soldOut).toBe(false);
      expect(config.categories).toContain(product.category);
      expect(validateProductInput(product).valid).toBe(true);
    });
  });
});
