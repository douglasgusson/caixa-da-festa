import { describe, expect, it } from 'vitest';
import {
  addItem,
  calculateCartTotalCents,
  calculateChangeCents,
  calculateTotalItems,
  clearCart,
  decrementItem,
  getItemQuantity,
  removeItem,
  suggestCashAmountsCents,
} from '../src/domain/cart';
import type { Product } from '../src/domain/types';

const pastel: Product = {
  id: 'p1',
  name: 'Pastel',
  priceCents: 1000,
  category: 'Salgados',
  soldOut: false,
  order: 0,
};

const refri: Product = {
  id: 'p2',
  name: 'Refrigerante',
  priceCents: 650,
  category: 'Bebidas',
  soldOut: false,
  order: 1,
};

const soldOutItem: Product = {
  id: 'p3',
  name: 'Espetinho',
  priceCents: 1500,
  category: 'Salgados',
  soldOut: true,
  order: 2,
};

describe('cart', () => {
  it('adds new items, increments existing items, and ignores sold-out products', () => {
    let cart = addItem([], pastel);
    expect(cart).toHaveLength(1);
    expect(cart[0].quantity).toBe(1);

    cart = addItem(cart, pastel);
    cart = addItem(cart, refri);
    expect(cart).toHaveLength(2);
    expect(getItemQuantity(cart, 'p1')).toBe(2);
    expect(getItemQuantity(cart, 'p2')).toBe(1);
    expect(getItemQuantity(cart, 'missing')).toBe(0);

    const unchanged = addItem(cart, soldOutItem);
    expect(unchanged).toEqual(cart);
  });

  it('decrements quantities and removes the item when reaching zero', () => {
    let cart = addItem([], pastel);
    cart = addItem(cart, pastel);
    cart = addItem(cart, refri);

    cart = decrementItem(cart, 'p1');
    expect(getItemQuantity(cart, 'p1')).toBe(1);

    cart = decrementItem(cart, 'p1');
    expect(getItemQuantity(cart, 'p1')).toBe(0);
    expect(cart).toHaveLength(1);

    // Decrementing a non-existent item returns identical contents
    expect(decrementItem(cart, 'unknown')).toEqual(cart);
  });

  it('removes items and clears the cart', () => {
    let cart = addItem([], pastel);
    cart = addItem(cart, refri);
    cart = removeItem(cart, 'p1');
    expect(cart).toHaveLength(1);
    expect(cart[0].productId).toBe('p2');

    expect(clearCart()).toEqual([]);
  });

  it('calculates total cents and total items accurately', () => {
    let cart = addItem([], pastel);
    cart = addItem(cart, pastel);
    cart = addItem(cart, refri);
    expect(calculateCartTotalCents(cart)).toBe(2650);
    expect(calculateTotalItems(cart)).toBe(3);
  });

  it('calculates change for exact, greater, and insufficient cash payments', () => {
    expect(calculateChangeCents(2650, 2650)).toEqual({
      sufficient: true,
      changeCents: 0,
      missingCents: 0,
    });
    expect(calculateChangeCents(2650, 5000)).toEqual({
      sufficient: true,
      changeCents: 2350,
      missingCents: 0,
    });
    expect(calculateChangeCents(2650, 2000)).toEqual({
      sufficient: false,
      changeCents: 0,
      missingCents: 650,
    });
  });

  it('suggests up to 4 rounded-up cash amounts strictly above total', () => {
    expect(suggestCashAmountsCents(0)).toEqual([]);
    expect(suggestCashAmountsCents(-500)).toEqual([]);
    expect(suggestCashAmountsCents(700)).toEqual([1000, 2000, 5000, 10000]);
    expect(suggestCashAmountsCents(2400)).toEqual([2500, 3000, 5000, 10000]);
    expect(suggestCashAmountsCents(6500)).toEqual([7000, 10000, 20000]);
    expect(suggestCashAmountsCents(12000)).toEqual([13000, 20000]);
    expect(suggestCashAmountsCents(25000)).toEqual([26000]);
  });
});
