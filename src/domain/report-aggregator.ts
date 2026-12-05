import { calculateChangeCents } from './cart';
import { formatCentsToBRL, multiplyCents } from './currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type AppConfig,
  type FiadoDebtorSummary,
  type FiadoPaymentRecord,
  type PaymentMethod,
  type PaymentMethodSummary,
  type ProductRankingItem,
  type Sale,
  type SaleSummaryReport,
  type SettledPaymentMethod,
} from './types';

/**
 * Returns the remaining unpaid amount in cents for a fiado sale.
 */
export function getSaleRemainingFiadoCents(sale: Sale): number {
  if (sale.paymentMethod !== 'fiado') {
    return 0;
  }
  const settledCents = (sale.fiadoPayments ?? []).reduce((sum, p) => sum + p.amountCents, 0);
  return Math.max(0, sale.totalCents - settledCents);
}

/**
 * Applies a full or partial payment (`amountToSettleCents`) FIFO across selected open fiado sales.
 * Full settlement of an untouched order converts it directly to `paymentMethod`; partial payments
 * (or completions of partially settled orders) append a `FiadoPaymentRecord`.
 */
export function settleFiadoSales(
  sales: readonly Sale[],
  saleIds: readonly string[],
  paymentMethod: SettledPaymentMethod,
  amountPaidCents?: number,
  amountToSettleCents?: number,
  settledAt: number = Date.now(),
  settlementSessionId?: string,
): Sale[] {
  const targetIdSet = new Set(saleIds);
  const targets = sales
    .filter((sale) => targetIdSet.has(sale.id) && getSaleRemainingFiadoCents(sale) > 0)
    .sort((a, b) => a.timestamp - b.timestamp);

  if (targets.length === 0) {
    return [];
  }

  const totalOpenCents = targets.reduce((sum, sale) => sum + getSaleRemainingFiadoCents(sale), 0);
  const toApplyCents =
    amountToSettleCents === undefined
      ? totalOpenCents
      : Math.min(totalOpenCents, Math.max(0, Math.trunc(amountToSettleCents)));

  if (toApplyCents <= 0) {
    return [];
  }

  const changeInfo =
    paymentMethod === 'cash'
      ? calculateChangeCents(toApplyCents, amountPaidCents ?? toApplyCents)
      : null;

  const allocations: Array<{ sale: Sale; apply: number }> = [];
  let left = toApplyCents;
  for (const sale of targets) {
    if (left <= 0) {
      break;
    }
    const open = getSaleRemainingFiadoCents(sale);
    const apply = Math.min(open, left);
    if (apply > 0) {
      allocations.push({ sale, apply });
      left -= apply;
    }
  }

  return allocations.map(({ sale, apply }, index) => {
    const isLast = index === allocations.length - 1;
    const cashChange = paymentMethod === 'cash' && isLast ? (changeInfo?.changeCents ?? 0) : 0;
    const hadPriorPayments = Boolean(sale.fiadoPayments && sale.fiadoPayments.length > 0);
    const sameSession =
      settlementSessionId === undefined || sale.sessionId === settlementSessionId;

    if (!hadPriorPayments && apply === sale.totalCents && sameSession) {
      const {
        debtorName: _debtor,
        fiadoPayments: _payments,
        amountPaidCents: _paid,
        changeCents: _change,
        ...baseSale
      } = sale;
      const converted: Sale = {
        ...baseSale,
        items: sale.items.map((line) => ({ ...line })),
        paymentMethod,
      };
      if (paymentMethod === 'cash') {
        converted.amountPaidCents = sale.totalCents + cashChange;
        converted.changeCents = cashChange;
      }
      return converted;
    }

    const existingPayments = (sale.fiadoPayments ?? []).map((p) => ({ ...p }));
    const record: FiadoPaymentRecord = {
      id: `fp-${sale.id}-${existingPayments.length + 1}`,
      timestamp: settledAt,
      paymentMethod,
      amountCents: apply,
      ...(paymentMethod === 'cash'
        ? { amountPaidCents: apply + cashChange, changeCents: cashChange }
        : {}),
      ...(settlementSessionId ? { sessionId: settlementSessionId } : {}),
    };

    return {
      ...sale,
      items: sale.items.map((line) => ({ ...line })),
      fiadoPayments: [...existingPayments, record],
    };
  });
}

/**
 * Aggregates sales into total revenue, per-payment-method breakdown, product ranking, and fiado debtors.
 */
export function buildSaleSummaryReport(sales: readonly Sale[]): SaleSummaryReport {
  const byPaymentMethod: Record<PaymentMethod, PaymentMethodSummary> = {
    cash: { count: 0, totalCents: 0, percentage: 0 },
    pix: { count: 0, totalCents: 0, percentage: 0 },
    debit: { count: 0, totalCents: 0, percentage: 0 },
    credit: { count: 0, totalCents: 0, percentage: 0 },
    fiado: { count: 0, totalCents: 0, percentage: 0 },
  };

  const productMap = new Map<string, ProductRankingItem>();
  const fiadoMap = new Map<string, FiadoDebtorSummary>();
  let totalRevenueCents = 0;

  for (const sale of sales) {
    totalRevenueCents += sale.totalCents;

    if (sale.paymentMethod === 'fiado') {
      for (const payment of sale.fiadoPayments ?? []) {
        const settledBucket = byPaymentMethod[payment.paymentMethod];
        settledBucket.count += 1;
        settledBucket.totalCents += payment.amountCents;
      }

      const remaining = getSaleRemainingFiadoCents(sale);
      if (remaining > 0) {
        byPaymentMethod.fiado.count += 1;
        byPaymentMethod.fiado.totalCents += remaining;

        const displayName = sale.debtorName?.trim() || 'Não informado';
        const normalizedKey = displayName.toLowerCase();
        const existingDebtor = fiadoMap.get(normalizedKey);
        if (existingDebtor) {
          existingDebtor.orderCount += 1;
          existingDebtor.totalCents += remaining;
          existingDebtor.saleIds.push(sale.id);
        } else {
          fiadoMap.set(normalizedKey, {
            debtorName: displayName,
            orderCount: 1,
            totalCents: remaining,
            saleIds: [sale.id],
          });
        }
      }
    } else {
      const methodBucket = byPaymentMethod[sale.paymentMethod];
      methodBucket.count += 1;
      methodBucket.totalCents += sale.totalCents;
    }

    for (const item of sale.items) {
      const existing = productMap.get(item.productId);
      const itemTotal = multiplyCents(item.priceCents, item.quantity);
      if (existing) {
        existing.quantitySold += item.quantity;
        existing.totalCents += itemTotal;
      } else {
        productMap.set(item.productId, {
          productId: item.productId,
          name: item.name,
          quantitySold: item.quantity,
          totalCents: itemTotal,
        });
      }
    }
  }

  if (totalRevenueCents > 0) {
    for (const method of PAYMENT_METHODS) {
      const bucket = byPaymentMethod[method];
      bucket.percentage = Math.round((bucket.totalCents / totalRevenueCents) * 1000) / 10;
    }
  }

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
    totalRevenueCents,
    totalOrders: sales.length,
    byPaymentMethod,
    productRanking,
    fiadoDebtors,
  };
}

/**
 * Formats a clean WhatsApp closure summary message for sharing with organizers.
 */
export function formatWhatsAppReport(
  config: AppConfig,
  report: SaleSummaryReport,
  generatedAt: Date = new Date(),
): string {
  const dateStr = generatedAt.toLocaleDateString('pt-BR');
  const timeStr = generatedAt.toLocaleTimeString('pt-BR', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const lines: string[] = [
    `*FECHAMENTO DE CAIXA - ${config.eventName}*`,
    `${config.organizationName}`,
    `Data: ${dateStr} às ${timeStr}`,
    '',
    `*Total Arrecadado:* ${formatCentsToBRL(report.totalRevenueCents)}`,
    `*Pedidos Realizados:* ${report.totalOrders}`,
    '',
    '*Por Forma de Pagamento:*',
  ];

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
    lines.push('*Fiado (A Receber):*');
    for (const debtor of report.fiadoDebtors) {
      const ordersLabel = debtor.orderCount === 1 ? '1 pedido' : `${debtor.orderCount} pedidos`;
      lines.push(
        `- ${debtor.debtorName}: ${formatCentsToBRL(debtor.totalCents)} (${ordersLabel})`,
      );
    }
  }

  return lines.join('\n');
}
