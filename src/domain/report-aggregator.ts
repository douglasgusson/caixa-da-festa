import { calculateChangeCents } from './cart';
import { formatCentsToBRL, multiplyCents } from './currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type AppConfig,
  type FiadoDebtorSummary,
  type PaymentMethod,
  type PaymentMethodSummary,
  type ProductRankingItem,
  type Sale,
  type SaleSummaryReport,
  type SettledPaymentMethod,
} from './types';

/**
 * Converts selected fiado sales into a settled payment method, clearing `debtorName`
 * and recording cash tendered/change invariants when settled in cash.
 */
export function settleFiadoSales(
  sales: readonly Sale[],
  saleIds: readonly string[],
  paymentMethod: SettledPaymentMethod,
  amountPaidCents?: number,
): Sale[] {
  const targetIdSet = new Set(saleIds);
  const targets = sales.filter((sale) => targetIdSet.has(sale.id) && sale.paymentMethod === 'fiado');
  if (targets.length === 0) {
    return [];
  }

  const totalDebtCents = targets.reduce((sum, sale) => sum + sale.totalCents, 0);
  const changeInfo =
    paymentMethod === 'cash'
      ? calculateChangeCents(totalDebtCents, amountPaidCents ?? totalDebtCents)
      : null;

  return targets.map((sale, index) => {
    const { debtorName: _debtor, amountPaidCents: _paid, changeCents: _change, ...baseSale } = sale;
    const base: Sale = {
      ...baseSale,
      items: sale.items.map((line) => ({ ...line })),
      paymentMethod,
    };

    if (paymentMethod === 'cash') {
      const isLast = index === targets.length - 1;
      const changeCents = isLast ? (changeInfo?.changeCents ?? 0) : 0;
      return {
        ...base,
        amountPaidCents: sale.totalCents + changeCents,
        changeCents,
      };
    }

    return base;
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
    const methodBucket = byPaymentMethod[sale.paymentMethod];
    methodBucket.count += 1;
    methodBucket.totalCents += sale.totalCents;

    if (sale.paymentMethod === 'fiado') {
      const displayName = sale.debtorName?.trim() || 'Não informado';
      const normalizedKey = displayName.toLowerCase();
      const existingDebtor = fiadoMap.get(normalizedKey);
      if (existingDebtor) {
        existingDebtor.orderCount += 1;
        existingDebtor.totalCents += sale.totalCents;
        existingDebtor.saleIds.push(sale.id);
      } else {
        fiadoMap.set(normalizedKey, {
          debtorName: displayName,
          orderCount: 1,
          totalCents: sale.totalCents,
          saleIds: [sale.id],
        });
      }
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
