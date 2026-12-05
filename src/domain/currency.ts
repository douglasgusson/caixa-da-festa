/**
 * Formats an integer amount in cents into a BRL currency string using ASCII space
 * (e.g., 1250 -> "R$ 12,50", -500 -> "-R$ 5,00").
 */
export function formatCentsToBRL(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  const isNegative = safeCents < 0;
  const absCents = Math.abs(safeCents);

  const integerPart = Math.floor(absCents / 100).toString();
  const decimalPart = (absCents % 100).toString().padStart(2, '0');
  const groupedInteger = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, '.');

  return `${isNegative ? '-' : ''}R$ ${groupedInteger},${decimalPart}`;
}

/**
 * Formats integer cents compactly, omitting ",00" on exact whole-real amounts
 * (e.g., 2500 -> "R$ 25", 1250 -> "R$ 12,50").
 */
export function formatCentsCompactBRL(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.trunc(cents) : 0;
  if (safeCents % 100 === 0) {
    const isNegative = safeCents < 0;
    const absReais = Math.floor(Math.abs(safeCents) / 100).toString();
    const groupedInteger = absReais.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${isNegative ? '-' : ''}R$ ${groupedInteger}`;
  }
  return formatCentsToBRL(safeCents);
}

/**
 * Formats integer cents into an editable BRL decimal string without currency prefix
 * (e.g., 1250 -> "12,50").
 */
export function formatCentsToInput(cents: number): string {
  const safeCents = Number.isFinite(cents) ? Math.max(0, Math.trunc(cents)) : 0;
  const integerPart = Math.floor(safeCents / 100).toString();
  const decimalPart = (safeCents % 100).toString().padStart(2, '0');
  return `${integerPart},${decimalPart}`;
}

/**
 * Parses a user-entered monetary string into integer cents without floating-point arithmetic.
 * Accepts "R$ 12,50", "1.250,90", "12.50", "12,5", "12". Returns null when invalid or negative.
 */
export function parseBRLInputToCents(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) {
    return null;
  }

  const withoutPrefix = trimmed.replace(/^R\$\s*/i, '').replace(/\s+/g, '');
  if (!withoutPrefix || withoutPrefix.startsWith('-')) {
    return null;
  }

  // Reject characters other than digits, comma, and dot
  if (!/^[\d.,]+$/.test(withoutPrefix)) {
    return null;
  }

  const lastComma = withoutPrefix.lastIndexOf(',');
  const lastDot = withoutPrefix.lastIndexOf('.');

  let integerDigits: string;
  let decimalDigits = '00';

  if (lastComma !== -1 && lastDot !== -1) {
    // Both present: whichever separator appears last is the decimal separator
    if (lastComma > lastDot) {
      integerDigits = withoutPrefix.slice(0, lastComma).replace(/[.,]/g, '');
      decimalDigits = withoutPrefix.slice(lastComma + 1);
    } else {
      integerDigits = withoutPrefix.slice(0, lastDot).replace(/[.,]/g, '');
      decimalDigits = withoutPrefix.slice(lastDot + 1);
    }
  } else if (lastComma !== -1) {
    const parts = withoutPrefix.split(',');
    if (parts.length > 2) {
      return null;
    }
    integerDigits = parts[0].replace(/\./g, '');
    decimalDigits = parts[1];
  } else if (lastDot !== -1) {
    const parts = withoutPrefix.split('.');
    if (parts.length === 2 && parts[1].length <= 2) {
      // Single dot with 1-2 trailing digits is treated as decimal separator (e.g., "12.50")
      integerDigits = parts[0];
      decimalDigits = parts[1];
    } else if (parts.every((part, idx) => (idx === 0 ? part.length >= 1 && part.length <= 3 : part.length === 3))) {
      // Brazilian thousands grouping (e.g., "1.250" or "1.250.000")
      integerDigits = parts.join('');
    } else {
      return null;
    }
  } else {
    integerDigits = withoutPrefix;
  }

  if (!/^\d+$/.test(integerDigits) || !/^\d{0,2}$/.test(decimalDigits)) {
    return null;
  }

  const paddedDecimals = decimalDigits.padEnd(2, '0');
  const cents = Number.parseInt(integerDigits, 10) * 100 + Number.parseInt(paddedDecimals, 10);
  return Number.isSafeInteger(cents) ? cents : null;
}

/**
 * Safely sums integer cent amounts.
 */
export function addCents(...values: number[]): number {
  let total = 0;
  for (const value of values) {
    total += Math.trunc(value);
  }
  return total;
}

/**
 * Safely multiplies an integer unit price in cents by an integer quantity.
 */
export function multiplyCents(priceCents: number, quantity: number): number {
  return Math.trunc(priceCents) * Math.trunc(quantity);
}
