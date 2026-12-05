import { formatCentsToBRL } from './currency';
import { buildSaleSummaryReport } from './report-aggregator';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  SETTLED_PAYMENT_METHODS,
  type AppConfig,
  type CashRegisterSession,
  type Sale,
  type SaleSummaryReport,
  type SettledPaymentMethod,
  type ValidationResult,
} from './types';

export interface CashSessionMetrics {
  sessionSales: Sale[];
  report: SaleSummaryReport;
  priorFiadoReceipts: Record<SettledPaymentMethod, number>;
  priorFiadoTotalCents: number;
  cashInflowsCents: number;
  expectedCashCents: number;
}

function createEmptySettledReceipts(): Record<SettledPaymentMethod, number> {
  return {
    cash: 0,
    pix: 0,
    debit: 0,
    credit: 0,
  };
}

function normalizeOptionalText(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function formatDateTimePTBR(timestamp: number): string {
  const date = new Date(timestamp);
  const dateStr = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' });
  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dateStr} às ${timeStr}`;
}

/**
 * Validates fields required to open a cash register session.
 */
export function validateOpenSessionInput(input: {
  openingCashCents?: unknown;
  label?: unknown;
  operatorName?: unknown;
}): ValidationResult<{
  openingCashCents: number;
  label?: string;
  operatorName?: string;
}> {
  const { openingCashCents } = input;
  if (
    typeof openingCashCents !== 'number' ||
    !Number.isInteger(openingCashCents) ||
    openingCashCents < 0
  ) {
    return {
      valid: false,
      errors: ['Informe um saldo inicial válido (zero ou positivo).'],
    };
  }

  const label = normalizeOptionalText(input.label);
  const operatorName = normalizeOptionalText(input.operatorName);

  return {
    valid: true,
    data: {
      openingCashCents,
      ...(label ? { label } : {}),
      ...(operatorName ? { operatorName } : {}),
    },
  };
}

/**
 * Validates fields required to close a cash register session.
 */
export function validateCloseSessionInput(input: {
  countedCashCents?: unknown;
  closingNotes?: unknown;
}): ValidationResult<{
  countedCashCents: number;
  closingNotes?: string;
}> {
  const { countedCashCents } = input;
  if (
    typeof countedCashCents !== 'number' ||
    !Number.isInteger(countedCashCents) ||
    countedCashCents < 0
  ) {
    return {
      valid: false,
      errors: ['Informe o valor contado em dinheiro no caixa.'],
    };
  }

  const closingNotes = normalizeOptionalText(input.closingNotes);

  return {
    valid: true,
    data: {
      countedCashCents,
      ...(closingNotes ? { closingNotes } : {}),
    },
  };
}

/**
 * Creates a new open cash register session.
 */
export function openCashSession(input: {
  id: string;
  openingCashCents: number;
  label?: string;
  operatorName?: string;
  openedAt?: number;
}): CashRegisterSession {
  const label = normalizeOptionalText(input.label);
  const operatorName = normalizeOptionalText(input.operatorName);

  return {
    id: input.id,
    status: 'open',
    openedAt: input.openedAt ?? Date.now(),
    openingCashCents: input.openingCashCents,
    ...(label ? { label } : {}),
    ...(operatorName ? { operatorName } : {}),
  };
}

/**
 * Computes live sales metrics, prior-session fiado collections, and expected drawer cash for a session.
 */
export function computeSessionMetrics(
  session: CashRegisterSession,
  allSales: readonly Sale[],
): CashSessionMetrics {
  const sessionSales = allSales.filter((sale) => sale.sessionId === session.id);
  const report = buildSaleSummaryReport(sessionSales);
  const priorFiadoReceipts = createEmptySettledReceipts();

  for (const sale of allSales) {
    if (sale.sessionId === session.id || sale.paymentMethod !== 'fiado') {
      continue;
    }
    for (const payment of sale.fiadoPayments ?? []) {
      if (payment.sessionId === session.id) {
        priorFiadoReceipts[payment.paymentMethod] += payment.amountCents;
      }
    }
  }

  const priorFiadoTotalCents = SETTLED_PAYMENT_METHODS.reduce(
    (sum, method) => sum + priorFiadoReceipts[method],
    0,
  );
  const cashInflowsCents = report.byPaymentMethod.cash.totalCents + priorFiadoReceipts.cash;
  const expectedCashCents = session.openingCashCents + cashInflowsCents;

  return {
    sessionSales,
    report,
    priorFiadoReceipts,
    priorFiadoTotalCents,
    cashInflowsCents,
    expectedCashCents,
  };
}

/**
 * Freezes an open session's snapshot with counted cash and drawer reconciliation difference.
 */
export function closeCashSession(
  session: CashRegisterSession,
  allSales: readonly Sale[],
  input: {
    countedCashCents: number;
    closingNotes?: string;
    closedAt?: number;
  },
): CashRegisterSession {
  const metrics = computeSessionMetrics(session, allSales);
  const closedAt = input.closedAt ?? Date.now();
  const closingNotes = normalizeOptionalText(input.closingNotes);

  return {
    ...session,
    status: 'closed',
    closing: {
      closedAt,
      expectedCashCents: metrics.expectedCashCents,
      countedCashCents: input.countedCashCents,
      cashDifferenceCents: input.countedCashCents - metrics.expectedCashCents,
      ...(closingNotes ? { closingNotes } : {}),
      priorFiadoReceipts: metrics.priorFiadoReceipts,
      summary: metrics.report,
    },
  };
}

/**
 * Returns the currently open session, choosing the most recently opened if multiple exist.
 */
export function getActiveSession(
  sessions: readonly CashRegisterSession[],
): CashRegisterSession | undefined {
  return [...sessions]
    .filter((session) => session.status === 'open')
    .sort((a, b) => b.openedAt - a.openedAt)[0];
}

/**
 * Returns all closed sessions sorted descending by closing timestamp.
 */
export function getClosedSessions(
  sessions: readonly CashRegisterSession[],
): CashRegisterSession[] {
  return sessions
    .filter((session) => session.status === 'closed')
    .sort((a, b) => (b.closing?.closedAt ?? b.openedAt) - (a.closing?.closedAt ?? a.openedAt));
}

/**
 * Formats cash reconciliation difference (counted - expected) for UI badges and reports.
 */
export function formatCashDifferenceLabel(differenceCents: number): {
  status: 'exact' | 'surplus' | 'shortage';
  label: string;
} {
  if (differenceCents === 0) {
    return { status: 'exact', label: 'Batido (R$ 0,00)' };
  }
  if (differenceCents > 0) {
    return { status: 'surplus', label: `Sobra de +${formatCentsToBRL(differenceCents)}` };
  }
  return { status: 'shortage', label: `Falta de -${formatCentsToBRL(Math.abs(differenceCents))}` };
}

/**
 * Formats a WhatsApp-ready summary for either a closed session snapshot or a live open session.
 */
export function formatSessionWhatsAppReport(
  config: AppConfig,
  session: CashRegisterSession,
  allSales: readonly Sale[] = [],
  generatedAt: Date = new Date(),
): string {
  const isClosed = session.status === 'closed' && Boolean(session.closing);
  const liveMetrics = isClosed ? null : computeSessionMetrics(session, allSales);

  const report = isClosed ? session.closing!.summary : liveMetrics!.report;
  const priorFiadoReceipts = isClosed
    ? session.closing!.priorFiadoReceipts
    : liveMetrics!.priorFiadoReceipts;
  const priorFiadoTotalCents = SETTLED_PAYMENT_METHODS.reduce(
    (sum, method) => sum + priorFiadoReceipts[method],
    0,
  );
  const cashInflowsCents = report.byPaymentMethod.cash.totalCents + priorFiadoReceipts.cash;
  const expectedCashCents = isClosed
    ? session.closing!.expectedCashCents
    : liveMetrics!.expectedCashCents;

  const lines: string[] = [
    `*${isClosed ? 'FECHAMENTO DE CAIXA' : 'PARCIAL DE CAIXA'} - ${config.eventName}*`,
    config.organizationName,
  ];

  if (session.label) {
    lines.push(`Turno: ${session.label}`);
  }
  if (session.operatorName) {
    lines.push(`Responsável: ${session.operatorName}`);
  }

  lines.push(`Abertura: ${formatDateTimePTBR(session.openedAt)}`);
  if (isClosed && session.closing) {
    lines.push(`Fechamento: ${formatDateTimePTBR(session.closing.closedAt)}`);
  } else {
    lines.push(`Gerado em: ${formatDateTimePTBR(generatedAt.getTime())}`);
  }

  lines.push('');
  lines.push('*Conferência de Dinheiro:*');
  lines.push(`- Saldo Inicial: ${formatCentsToBRL(session.openingCashCents)}`);
  lines.push(`- Entradas em Dinheiro: ${formatCentsToBRL(cashInflowsCents)}`);
  lines.push(`- Esperado em Caixa: ${formatCentsToBRL(expectedCashCents)}`);
  if (isClosed && session.closing) {
    const diff = formatCashDifferenceLabel(session.closing.cashDifferenceCents);
    lines.push(`- Contado em Caixa: ${formatCentsToBRL(session.closing.countedCashCents)}`);
    lines.push(`- Diferença: ${diff.label}`);
  }

  if (priorFiadoTotalCents > 0) {
    lines.push('');
    lines.push('*Recebimentos de Fiado Anterior:*');
    for (const method of SETTLED_PAYMENT_METHODS) {
      const value = priorFiadoReceipts[method];
      if (value > 0) {
        lines.push(`- ${PAYMENT_METHOD_LABELS[method]}: ${formatCentsToBRL(value)}`);
      }
    }
  }

  lines.push('');
  lines.push(`*Total Arrecadado (Turno):* ${formatCentsToBRL(report.totalRevenueCents)}`);
  lines.push(`*Pedidos Realizados:* ${report.totalOrders}`);
  lines.push('');
  lines.push('*Por Forma de Pagamento:*');

  for (const method of PAYMENT_METHODS) {
    const summary = report.byPaymentMethod[method];
    lines.push(
      `- ${PAYMENT_METHOD_LABELS[method]}: ${formatCentsToBRL(summary.totalCents)} (${summary.count}x • ${summary.percentage}%)`,
    );
  }

  lines.push('');
  lines.push('*Itens Mais Vendidos:*');

  if (report.productRanking.length === 0) {
    lines.push('- Nenhuma venda registrada.');
  } else {
    report.productRanking.forEach((item, index) => {
      lines.push(
        `${index + 1}. ${item.name}: ${item.quantitySold} un (${formatCentsToBRL(item.totalCents)})`,
      );
    });
  }

  if (report.fiadoDebtors.length > 0) {
    lines.push('');
    lines.push('*Fiado (A Receber neste Turno):*');
    for (const debtor of report.fiadoDebtors) {
      const ordersLabel = debtor.orderCount === 1 ? '1 pedido' : `${debtor.orderCount} pedidos`;
      lines.push(
        `- ${debtor.debtorName}: ${formatCentsToBRL(debtor.totalCents)} (${ordersLabel})`,
      );
    }
  }

  if (isClosed && session.closing?.closingNotes) {
    lines.push('');
    lines.push(`*Observações:* ${session.closing.closingNotes}`);
  }

  return lines.join('\n');
}
