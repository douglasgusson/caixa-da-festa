import { formatCashDifferenceLabel } from './cash-session';
import { formatCentsToBRL } from './currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  SETTLED_PAYMENT_METHODS,
  type AppConfig,
  type CashRegisterSession,
  type ClosureSharePayload,
  type CompactFiadoDebtorSummary,
  type CompactPaymentMethodSummary,
  type ConsolidatedClosureEntry,
  type ConsolidatedReport,
  type PaymentMethod,
  type PaymentMethodSummary,
  type ProductRankingItem,
  type SettledPaymentMethod,
  type ValidationResult,
} from './types';

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonNegativeInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0;
}

function normalizeOptionalString(value: unknown): string | undefined {
  if (typeof value !== 'string') {
    return undefined;
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function computePercentage(partCents: number, totalCents: number): number {
  if (totalCents <= 0) {
    return 0;
  }
  return Math.round((partCents / totalCents) * 1000) / 10;
}

/**
 * Converts a closed CashRegisterSession into a compact ClosureSharePayload
 * suitable for `#closure=` links, `.json` exports, and QR Codes.
 */
export function createClosureSharePayload(
  config: Pick<AppConfig, 'eventName' | 'organizationName'>,
  session: CashRegisterSession,
): ClosureSharePayload {
  if (session.status !== 'closed' || !session.closing) {
    throw new Error('Apenas fechamentos concluídos podem ser compartilhados.');
  }

  const { closing } = session;
  const compactByPaymentMethod = {} as Record<PaymentMethod, CompactPaymentMethodSummary>;
  for (const method of PAYMENT_METHODS) {
    const bucket = closing.summary.byPaymentMethod[method];
    compactByPaymentMethod[method] = {
      count: bucket.count,
      totalCents: bucket.totalCents,
    };
  }

  return {
    version: 1,
    type: 'closure',
    eventName: config.eventName,
    organizationName: config.organizationName,
    session: {
      id: session.id,
      openedAt: session.openedAt,
      closedAt: closing.closedAt,
      openingCashCents: session.openingCashCents,
      expectedCashCents: closing.expectedCashCents,
      countedCashCents: closing.countedCashCents,
      cashDifferenceCents: closing.cashDifferenceCents,
      ...(session.label ? { label: session.label } : {}),
      ...(session.operatorName ? { operatorName: session.operatorName } : {}),
      ...(closing.closingNotes ? { closingNotes: closing.closingNotes } : {}),
      priorFiadoReceipts: { ...closing.priorFiadoReceipts },
      summary: {
        totalRevenueCents: closing.summary.totalRevenueCents,
        totalOrders: closing.summary.totalOrders,
        byPaymentMethod: compactByPaymentMethod,
        productRanking: closing.summary.productRanking.map((item) => ({ ...item })),
        fiadoDebtors: closing.summary.fiadoDebtors.map((debtor) => ({
          debtorName: debtor.debtorName,
          orderCount: debtor.orderCount,
          totalCents: debtor.totalCents,
        })),
      },
    },
  };
}

/**
 * Validates raw decoded JSON against the ClosureSharePayload contract before consolidating.
 */
export function validateClosureSharePayload(data: unknown): ValidationResult<ClosureSharePayload> {
  if (!isPlainRecord(data)) {
    return { valid: false, errors: ['Payload de fechamento inválido.'] };
  }

  const errors: string[] = [];

  if (data.version !== 1 || data.type !== 'closure') {
    errors.push('Formato ou versão de fechamento não suportado.');
  }

  const eventName = normalizeOptionalString(data.eventName);
  if (!eventName) {
    errors.push('Nome do evento ausente no fechamento.');
  }

  const organizationName = normalizeOptionalString(data.organizationName);
  if (!organizationName) {
    errors.push('Nome da instituição ausente no fechamento.');
  }

  if (!isPlainRecord(data.session)) {
    errors.push('Dados da sessão de caixa ausentes.');
    return { valid: false, errors };
  }

  const rawSession = data.session;
  const sessionId = normalizeOptionalString(rawSession.id);
  if (!sessionId) {
    errors.push('Identificador do fechamento ausente.');
  }

  if (!isNonNegativeInt(rawSession.openedAt) || !isNonNegativeInt(rawSession.closedAt)) {
    errors.push('Datas de abertura/fechamento inválidas.');
  }

  if (
    !isNonNegativeInt(rawSession.openingCashCents) ||
    !isNonNegativeInt(rawSession.expectedCashCents) ||
    !isNonNegativeInt(rawSession.countedCashCents) ||
    typeof rawSession.cashDifferenceCents !== 'number' ||
    !Number.isInteger(rawSession.cashDifferenceCents)
  ) {
    errors.push('Valores de conferência em dinheiro inválidos.');
  }

  const priorFiadoReceipts = { cash: 0, pix: 0, debit: 0, credit: 0 } as Record<
    SettledPaymentMethod,
    number
  >;
  if (!isPlainRecord(rawSession.priorFiadoReceipts)) {
    errors.push('Recebimentos de fiado anterior inválidos.');
  } else {
    for (const method of SETTLED_PAYMENT_METHODS) {
      const value = rawSession.priorFiadoReceipts[method];
      if (!isNonNegativeInt(value)) {
        errors.push(`Recebimento de fiado inválido para ${method}.`);
      } else {
        priorFiadoReceipts[method] = value;
      }
    }
  }

  if (!isPlainRecord(rawSession.summary)) {
    errors.push('Resumo de vendas do fechamento ausente.');
    return { valid: false, errors };
  }

  const rawSummary = rawSession.summary;
  if (!isNonNegativeInt(rawSummary.totalRevenueCents) || !isNonNegativeInt(rawSummary.totalOrders)) {
    errors.push('Totais do resumo inválidos.');
  }

  const byPaymentMethod = {} as Record<PaymentMethod, CompactPaymentMethodSummary>;
  if (!isPlainRecord(rawSummary.byPaymentMethod)) {
    errors.push('Detalhamento por forma de pagamento ausente.');
  } else {
    for (const method of PAYMENT_METHODS) {
      const bucket = rawSummary.byPaymentMethod[method];
      if (
        !isPlainRecord(bucket) ||
        !isNonNegativeInt(bucket.count) ||
        !isNonNegativeInt(bucket.totalCents)
      ) {
        errors.push(`Totais inválidos para forma de pagamento ${method}.`);
      } else {
        byPaymentMethod[method] = {
          count: bucket.count,
          totalCents: bucket.totalCents,
        };
      }
    }
  }

  const productRanking: ProductRankingItem[] = [];
  if (!Array.isArray(rawSummary.productRanking)) {
    errors.push('Ranking de produtos ausente ou inválido.');
  } else {
    rawSummary.productRanking.forEach((rawItem, idx) => {
      if (!isPlainRecord(rawItem)) {
        errors.push(`Item de ranking #${idx + 1} inválido.`);
        return;
      }
      const name = normalizeOptionalString(rawItem.name);
      if (!name || !isNonNegativeInt(rawItem.quantitySold) || !isNonNegativeInt(rawItem.totalCents)) {
        errors.push(`Item de ranking #${idx + 1} com dados inválidos.`);
        return;
      }
      const productId = normalizeOptionalString(rawItem.productId) ?? `prod-${idx + 1}`;
      productRanking.push({
        productId,
        name,
        quantitySold: rawItem.quantitySold,
        totalCents: rawItem.totalCents,
      });
    });
  }

  const fiadoDebtors: CompactFiadoDebtorSummary[] = [];
  if (!Array.isArray(rawSummary.fiadoDebtors)) {
    errors.push('Lista de fiados ausente ou inválida.');
  } else {
    rawSummary.fiadoDebtors.forEach((rawDebtor, idx) => {
      if (!isPlainRecord(rawDebtor)) {
        errors.push(`Devedor fiado #${idx + 1} inválido.`);
        return;
      }
      const debtorName = normalizeOptionalString(rawDebtor.debtorName);
      if (
        !debtorName ||
        !isNonNegativeInt(rawDebtor.orderCount) ||
        !isNonNegativeInt(rawDebtor.totalCents)
      ) {
        errors.push(`Devedor fiado #${idx + 1} com dados inválidos.`);
        return;
      }
      fiadoDebtors.push({
        debtorName,
        orderCount: rawDebtor.orderCount,
        totalCents: rawDebtor.totalCents,
      });
    });
  }

  if (errors.length > 0 || !eventName || !organizationName || !sessionId) {
    return { valid: false, errors };
  }

  const label = normalizeOptionalString(rawSession.label);
  const operatorName = normalizeOptionalString(rawSession.operatorName);
  const closingNotes = normalizeOptionalString(rawSession.closingNotes);

  return {
    valid: true,
    data: {
      version: 1,
      type: 'closure',
      eventName,
      organizationName,
      session: {
        id: sessionId,
        openedAt: rawSession.openedAt as number,
        closedAt: rawSession.closedAt as number,
        openingCashCents: rawSession.openingCashCents as number,
        expectedCashCents: rawSession.expectedCashCents as number,
        countedCashCents: rawSession.countedCashCents as number,
        cashDifferenceCents: rawSession.cashDifferenceCents as number,
        ...(label ? { label } : {}),
        ...(operatorName ? { operatorName } : {}),
        ...(closingNotes ? { closingNotes } : {}),
        priorFiadoReceipts,
        summary: {
          totalRevenueCents: rawSummary.totalRevenueCents as number,
          totalOrders: rawSummary.totalOrders as number,
          byPaymentMethod,
          productRanking,
          fiadoDebtors,
        },
      },
    },
  };
}

/**
 * Hydrates a validated ClosureSharePayload into a stored ConsolidatedClosureEntry.
 */
export function closurePayloadToEntry(
  payload: ClosureSharePayload,
  source: 'local' | 'imported',
  importedAt: number = Date.now(),
): ConsolidatedClosureEntry {
  const { session } = payload;
  const byPaymentMethod = {} as Record<PaymentMethod, PaymentMethodSummary>;

  for (const method of PAYMENT_METHODS) {
    const compact = session.summary.byPaymentMethod[method];
    byPaymentMethod[method] = {
      count: compact.count,
      totalCents: compact.totalCents,
      percentage: computePercentage(compact.totalCents, session.summary.totalRevenueCents),
    };
  }

  return {
    id: session.id,
    importedAt,
    source,
    eventName: payload.eventName,
    organizationName: payload.organizationName,
    session: {
      id: session.id,
      status: 'closed',
      openedAt: session.openedAt,
      openingCashCents: session.openingCashCents,
      ...(session.label ? { label: session.label } : {}),
      ...(session.operatorName ? { operatorName: session.operatorName } : {}),
      closing: {
        closedAt: session.closedAt,
        expectedCashCents: session.expectedCashCents,
        countedCashCents: session.countedCashCents,
        cashDifferenceCents: session.cashDifferenceCents,
        ...(session.closingNotes ? { closingNotes: session.closingNotes } : {}),
        priorFiadoReceipts: { ...session.priorFiadoReceipts },
        summary: {
          totalRevenueCents: session.summary.totalRevenueCents,
          totalOrders: session.summary.totalOrders,
          byPaymentMethod,
          productRanking: session.summary.productRanking.map((item) => ({ ...item })),
          fiadoDebtors: session.summary.fiadoDebtors.map((debtor) => ({
            debtorName: debtor.debtorName,
            orderCount: debtor.orderCount,
            totalCents: debtor.totalCents,
            saleIds: [],
          })),
        },
      },
    },
  };
}

/**
 * Aggregates multiple closure entries into one consolidated multi-device report,
 * deduplicating by `entry.id` and merging products & fiado debtors by normalized name.
 */
export function buildConsolidatedReport(
  entries: readonly ConsolidatedClosureEntry[],
): ConsolidatedReport {
  const dedupedMap = new Map<string, ConsolidatedClosureEntry>();
  for (const entry of entries) {
    const existing = dedupedMap.get(entry.id);
    if (!existing || entry.importedAt >= existing.importedAt) {
      dedupedMap.set(entry.id, entry);
    }
  }

  const dedupedEntries = Array.from(dedupedMap.values()).sort(
    (a, b) =>
      (b.session.closing?.closedAt ?? b.session.openedAt) -
      (a.session.closing?.closedAt ?? a.session.openedAt),
  );

  const byPaymentMethod: Record<PaymentMethod, PaymentMethodSummary> = {
    cash: { count: 0, totalCents: 0, percentage: 0 },
    pix: { count: 0, totalCents: 0, percentage: 0 },
    debit: { count: 0, totalCents: 0, percentage: 0 },
    credit: { count: 0, totalCents: 0, percentage: 0 },
    fiado: { count: 0, totalCents: 0, percentage: 0 },
  };
  const priorFiadoReceipts: Record<SettledPaymentMethod, number> = {
    cash: 0,
    pix: 0,
    debit: 0,
    credit: 0,
  };

  let totalRevenueCents = 0;
  let totalOrders = 0;
  let totalOpeningCashCents = 0;
  let totalExpectedCashCents = 0;
  let totalCountedCashCents = 0;
  let totalCashDifferenceCents = 0;

  const productMap = new Map<string, ProductRankingItem>();
  const fiadoMap = new Map<string, CompactFiadoDebtorSummary>();

  for (const entry of dedupedEntries) {
    const { session } = entry;
    const closing = session.closing;
    totalOpeningCashCents += session.openingCashCents;

    if (!closing) {
      continue;
    }

    totalExpectedCashCents += closing.expectedCashCents;
    totalCountedCashCents += closing.countedCashCents;
    totalCashDifferenceCents += closing.cashDifferenceCents;
    totalRevenueCents += closing.summary.totalRevenueCents;
    totalOrders += closing.summary.totalOrders;

    for (const method of SETTLED_PAYMENT_METHODS) {
      priorFiadoReceipts[method] += closing.priorFiadoReceipts[method];
    }

    for (const method of PAYMENT_METHODS) {
      byPaymentMethod[method].count += closing.summary.byPaymentMethod[method].count;
      byPaymentMethod[method].totalCents += closing.summary.byPaymentMethod[method].totalCents;
    }

    for (const item of closing.summary.productRanking) {
      const trimmedName = item.name.trim();
      const normalizedKey = trimmedName.toLowerCase();
      const existing = productMap.get(normalizedKey);
      if (existing) {
        existing.quantitySold += item.quantitySold;
        existing.totalCents += item.totalCents;
      } else {
        productMap.set(normalizedKey, { ...item, name: trimmedName });
      }
    }

    for (const debtor of closing.summary.fiadoDebtors) {
      const trimmedDebtor = debtor.debtorName.trim();
      const normalizedKey = trimmedDebtor.toLowerCase();
      const existing = fiadoMap.get(normalizedKey);
      if (existing) {
        existing.orderCount += debtor.orderCount;
        existing.totalCents += debtor.totalCents;
      } else {
        fiadoMap.set(normalizedKey, {
          debtorName: trimmedDebtor,
          orderCount: debtor.orderCount,
          totalCents: debtor.totalCents,
        });
      }
    }
  }

  for (const method of PAYMENT_METHODS) {
    byPaymentMethod[method].percentage = computePercentage(
      byPaymentMethod[method].totalCents,
      totalRevenueCents,
    );
  }

  const priorFiadoTotalCents = SETTLED_PAYMENT_METHODS.reduce(
    (sum, method) => sum + priorFiadoReceipts[method],
    0,
  );

  const productRanking = Array.from(productMap.values()).sort((a, b) => {
    if (b.quantitySold !== a.quantitySold) {
      return b.quantitySold - a.quantitySold;
    }
    if (b.totalCents !== a.totalCents) {
      return b.totalCents - a.totalCents;
    }
    return a.name.localeCompare(b.name, 'pt-BR');
  });

  const fiadoDebtors = Array.from(fiadoMap.values()).sort((a, b) => {
    if (b.totalCents !== a.totalCents) {
      return b.totalCents - a.totalCents;
    }
    return a.debtorName.localeCompare(b.debtorName, 'pt-BR');
  });

  return {
    closureCount: dedupedEntries.length,
    totalRevenueCents,
    totalOrders,
    totalOpeningCashCents,
    totalExpectedCashCents,
    totalCountedCashCents,
    totalCashDifferenceCents,
    priorFiadoReceipts,
    priorFiadoTotalCents,
    byPaymentMethod,
    productRanking,
    fiadoDebtors,
    entries: dedupedEntries,
  };
}

/**
 * Formats a WhatsApp-ready consolidated general summary combining multiple cash registers.
 */
export function formatConsolidatedWhatsAppReport(
  config: Pick<AppConfig, 'eventName' | 'organizationName'>,
  report: ConsolidatedReport,
  generatedAt: Date = new Date(),
): string {
  const dateStr = generatedAt.toLocaleDateString('pt-BR');
  const timeStr = generatedAt.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });
  const totalDiff = formatCashDifferenceLabel(report.totalCashDifferenceCents);

  const lines: string[] = [
    `*FECHAMENTO GERAL CONSOLIDADO - ${config.eventName}*`,
    config.organizationName,
    `Gerado em: ${dateStr} às ${timeStr}`,
    `*Caixas Consolidados:* ${report.closureCount}`,
    '',
    '*Resumo por Caixa:*',
  ];

  if (report.entries.length === 0) {
    lines.push('- Nenhum caixa consolidado.');
  } else {
    for (const entry of report.entries) {
      const { session } = entry;
      const closing = session.closing;
      const title =
        session.label || `Turno ${new Date(session.openedAt).toLocaleDateString('pt-BR')}`;
      const ownerSuffix = session.operatorName ? ` (${session.operatorName})` : '';
      if (closing) {
        const diff = formatCashDifferenceLabel(closing.cashDifferenceCents);
        lines.push(
          `- ${title}${ownerSuffix}: Vendas ${formatCentsToBRL(closing.summary.totalRevenueCents)} • Contado ${formatCentsToBRL(closing.countedCashCents)} • ${diff.label}`,
        );
      }
    }
  }

  lines.push('');
  lines.push('*Conferência Geral de Dinheiro:*');
  lines.push(`- Saldo Inicial Total: ${formatCentsToBRL(report.totalOpeningCashCents)}`);
  lines.push(`- Esperado em Caixa: ${formatCentsToBRL(report.totalExpectedCashCents)}`);
  lines.push(`- Contado em Caixa: ${formatCentsToBRL(report.totalCountedCashCents)}`);
  lines.push(`- Diferença Geral: ${totalDiff.label}`);

  if (report.priorFiadoTotalCents > 0) {
    lines.push('');
    lines.push('*Recebimentos de Fiado Anterior:*');
    for (const method of SETTLED_PAYMENT_METHODS) {
      const value = report.priorFiadoReceipts[method];
      if (value > 0) {
        lines.push(`- ${PAYMENT_METHOD_LABELS[method]}: ${formatCentsToBRL(value)}`);
      }
    }
  }

  lines.push('');
  lines.push(`*Total Geral Arrecadado:* ${formatCentsToBRL(report.totalRevenueCents)}`);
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
    lines.push('*Fiado (A Receber Consolidado):*');
    for (const debtor of report.fiadoDebtors) {
      const ordersLabel = debtor.orderCount === 1 ? '1 pedido' : `${debtor.orderCount} pedidos`;
      lines.push(
        `- ${debtor.debtorName}: ${formatCentsToBRL(debtor.totalCents)} (${ordersLabel})`,
      );
    }
  }

  return lines.join('\n');
}
