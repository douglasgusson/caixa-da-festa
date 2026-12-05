import { addCents, multiplyCents } from './currency';
import type { CartItem, Product } from './types';

export interface ChangeCalculation {
  sufficient: boolean;
  changeCents: number;
  missingCents: number;
}

/**
 * Returns a new cart with one unit of the product added.
 */
export function addItem(cart: readonly CartItem[], product: Product): CartItem[] {
  if (product.soldOut) {
    return [...cart];
  }

  const existingIndex = cart.findIndex((item) => item.productId === product.id);
  if (existingIndex === -1) {
    return [
      ...cart,
      {
        productId: product.id,
        name: product.name,
        priceCents: product.priceCents,
        quantity: 1,
      },
    ];
  }

  return cart.map((item, idx) =>
    idx === existingIndex ? { ...item, quantity: item.quantity + 1 } : item,
  );
}

/**
 * Returns a new cart with the given product decremented by 1, removing it at 0.
 */
export function decrementItem(cart: readonly CartItem[], productId: string): CartItem[] {
  const existing = cart.find((item) => item.productId === productId);
  if (!existing) {
    return [...cart];
  }

  if (existing.quantity <= 1) {
    return cart.filter((item) => item.productId !== productId);
  }

  return cart.map((item) =>
    item.productId === productId ? { ...item, quantity: item.quantity - 1 } : item,
  );
}

/**
 * Returns a new cart with the given product removed completely.
 */
export function removeItem(cart: readonly CartItem[], productId: string): CartItem[] {
  return cart.filter((item) => item.productId !== productId);
}

/**
 * Returns an empty cart.
 */
export function clearCart(): CartItem[] {
  return [];
}

/**
 * Calculates the total cart value in integer cents.
 */
export function calculateCartTotalCents(cart: readonly CartItem[]): number {
  return addCents(...cart.map((item) => multiplyCents(item.priceCents, item.quantity)));
}

/**
 * Calculates the total number of item units in the cart.
 */
export function calculateTotalItems(cart: readonly CartItem[]): number {
  let count = 0;
  for (const item of cart) {
    count += item.quantity;
  }
  return count;
}

/**
 * Returns the quantity of a specific product currently in the cart.
 */
export function getItemQuantity(cart: readonly CartItem[], productId: string): number {
  return cart.find((item) => item.productId === productId)?.quantity ?? 0;
}

/**
 * Computes change or remaining amount due for cash payments using integer cents.
 */
export function calculateChangeCents(
  totalCents: number,
  amountPaidCents: number,
): ChangeCalculation {
  const safeTotal = Math.max(0, Math.trunc(totalCents));
  const safePaid = Math.max(0, Math.trunc(amountPaidCents));
  const diff = safePaid - safeTotal;

  if (diff >= 0) {
    return {
      sufficient: true,
      changeCents: diff,
      missingCents: 0,
    };
  }

  return {
    sufficient: false,
    changeCents: 0,
    missingCents: Math.abs(diff),
  };
}
