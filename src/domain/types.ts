export type PaymentMethod = 'cash' | 'pix' | 'debit' | 'credit' | 'fiado';
export type SettledPaymentMethod = Exclude<PaymentMethod, 'fiado'>;
export type ColorSchemeMode = 'light' | 'dark';
export type AppTab = 'pos' | 'sales' | 'report' | 'admin';

export interface AppConfig {
  id: 'default';
  initialized: boolean;
  organizationName: string;
  eventName: string;
  themeColor: string;
  colorMode: ColorSchemeMode;
  logoDataUrl?: string;
  adminPin?: string;
  categories: string[];
  enabledPaymentMethods?: PaymentMethod[];
}

export interface Product {
  id: string;
  name: string;
  priceCents: number;
  category: string;
  emoji?: string;
  soldOut: boolean;
  order: number;
}

export interface CartItem {
  productId: string;
  name: string;
  priceCents: number;
  quantity: number;
}

export interface FiadoPaymentRecord {
  id: string;
  timestamp: number;
  paymentMethod: SettledPaymentMethod;
  amountCents: number;
  amountPaidCents?: number;
  changeCents?: number;
  sessionId?: string;
}

export interface Sale {
  id: string;
  timestamp: number;
  items: CartItem[];
  totalCents: number;
  paymentMethod: PaymentMethod;
  amountPaidCents?: number;
  changeCents?: number;
  debtorName?: string;
  fiadoPayments?: FiadoPaymentRecord[];
  sessionId?: string;
}

export type CashSessionStatus = 'open' | 'closed';

export interface CashSessionClosingData {
  closedAt: number;
  expectedCashCents: number;
  countedCashCents: number;
  cashDifferenceCents: number;
  closingNotes?: string;
  priorFiadoReceipts: Record<SettledPaymentMethod, number>;
  summary: SaleSummaryReport;
}

export interface CashRegisterSession {
  id: string;
  status: CashSessionStatus;
  openedAt: number;
  openingCashCents: number;
  label?: string;
  operatorName?: string;
  closing?: CashSessionClosingData;
}

export interface CompactPaymentMethodSummary {
  count: number;
  totalCents: number;
}

export interface CompactFiadoDebtorSummary {
  debtorName: string;
  orderCount: number;
  totalCents: number;
}

export interface ClosureShareSessionData {
  id: string;
  openedAt: number;
  closedAt: number;
  openingCashCents: number;
  expectedCashCents: number;
  countedCashCents: number;
  cashDifferenceCents: number;
  label?: string;
  operatorName?: string;
  closingNotes?: string;
  priorFiadoReceipts: Record<SettledPaymentMethod, number>;
  summary: {
    totalRevenueCents: number;
    totalOrders: number;
    byPaymentMethod: Record<PaymentMethod, CompactPaymentMethodSummary>;
    productRanking: ProductRankingItem[];
    fiadoDebtors: CompactFiadoDebtorSummary[];
  };
}

export interface ClosureSharePayload {
  version: 1;
  type: 'closure';
  eventName: string;
  organizationName: string;
  session: ClosureShareSessionData;
}

export interface ConsolidatedClosureEntry {
  id: string;
  importedAt: number;
  source: 'local' | 'imported';
  eventName: string;
  organizationName: string;
  session: CashRegisterSession;
}

export interface ConsolidatedReport {
  closureCount: number;
  totalRevenueCents: number;
  totalOrders: number;
  totalOpeningCashCents: number;
  totalExpectedCashCents: number;
  totalCountedCashCents: number;
  totalCashDifferenceCents: number;
  priorFiadoReceipts: Record<SettledPaymentMethod, number>;
  priorFiadoTotalCents: number;
  byPaymentMethod: Record<PaymentMethod, PaymentMethodSummary>;
  productRanking: ProductRankingItem[];
  fiadoDebtors: CompactFiadoDebtorSummary[];
  entries: ConsolidatedClosureEntry[];
}

export interface SharePayload {
  version: 1;
  config: Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>;
  products: Product[];
}

export interface PaymentMethodSummary {
  count: number;
  totalCents: number;
  percentage: number;
}

export interface ProductRankingItem {
  productId: string;
  name: string;
  quantitySold: number;
  totalCents: number;
}

export interface FiadoDebtorSummary {
  debtorName: string;
  orderCount: number;
  totalCents: number;
  saleIds: string[];
}

export interface SaleSummaryReport {
  totalRevenueCents: number;
  totalOrders: number;
  byPaymentMethod: Record<PaymentMethod, PaymentMethodSummary>;
  productRanking: ProductRankingItem[];
  fiadoDebtors: FiadoDebtorSummary[];
}

export type ValidationResult<T> =
  | { valid: true; data: T }
  | { valid: false; errors: string[] };

export interface ThemePreset {
  name: string;
  hex: string;
}

export const THEME_PRESETS: readonly ThemePreset[] = [
  { name: 'Azul Mariano', hex: '#1e40af' },
  { name: 'Vermelho Festivo', hex: '#b91c1c' },
  { name: 'Verde Esperança', hex: '#15803d' },
  { name: 'Dourado / Amarelo', hex: '#b45309' },
  { name: 'Roxo Litúrgico', hex: '#6d28d9' },
  { name: 'Neutro Grafite', hex: '#334155' },
] as const;

export const PAYMENT_METHODS: readonly PaymentMethod[] = [
  'cash',
  'pix',
  'debit',
  'credit',
  'fiado',
] as const;

export const SETTLED_PAYMENT_METHODS: readonly SettledPaymentMethod[] = [
  'cash',
  'pix',
  'debit',
  'credit',
] as const;

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'Dinheiro',
  pix: 'Pix',
  debit: 'Débito',
  credit: 'Crédito',
  fiado: 'Fiado',
};

/**
 * Type guard verifying a value is a supported PaymentMethod.
 */
export function isPaymentMethod(value: unknown): value is PaymentMethod {
  return typeof value === 'string' && (PAYMENT_METHODS as readonly string[]).includes(value);
}

/**
 * Resolves enabled payment methods in canonical order, defaulting to all methods when unset/empty.
 */
export function resolveEnabledPaymentMethods(
  config?: Pick<AppConfig, 'enabledPaymentMethods'>,
): PaymentMethod[] {
  const configured = config?.enabledPaymentMethods;
  if (!configured || configured.length === 0) {
    return [...PAYMENT_METHODS];
  }
  const allowed = new Set(configured);
  const resolved = PAYMENT_METHODS.filter((method) => allowed.has(method));
  return resolved.length > 0 ? resolved : [...PAYMENT_METHODS];
}
