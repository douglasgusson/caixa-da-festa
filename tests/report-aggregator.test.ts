import { describe, expect, it } from 'vitest';
import {
  buildSaleSummaryReport,
  formatWhatsAppReport,
  settleFiadoSales,
} from '../src/domain/report-aggregator';
import type { AppConfig, Sale } from '../src/domain/types';

const sampleConfig: AppConfig = {
  id: 'default',
  initialized: true,
  organizationName: 'Paróquia São José',
  eventName: 'Festa do Padroeiro',
  themeColor: '#1e40af',
  colorMode: 'light',
  categories: ['Salgados', 'Bebidas'],
};

describe('report-aggregator', () => {
  it('builds an empty report when there are no sales', () => {
    const report = buildSaleSummaryReport([]);
    expect(report.totalRevenueCents).toBe(0);
    expect(report.totalOrders).toBe(0);
    expect(report.productRanking).toEqual([]);
    expect(report.fiadoDebtors).toEqual([]);
    expect(report.byPaymentMethod.cash).toEqual({ count: 0, totalCents: 0, percentage: 0 });
    expect(report.byPaymentMethod.pix).toEqual({ count: 0, totalCents: 0, percentage: 0 });
    expect(report.byPaymentMethod.fiado).toEqual({ count: 0, totalCents: 0, percentage: 0 });

    const text = formatWhatsAppReport(sampleConfig, report, new Date('2026-06-15T18:30:00'));
    expect(text).toContain('*FECHAMENTO DE CAIXA - Festa do Padroeiro*');
    expect(text).toContain('Nenhuma venda registrada.');
    expect(text).not.toContain('*Fiado (A Receber):*');
  });

  it('aggregates multiple sales across payment methods and sorts product ranking', () => {
    const sales: Sale[] = [
      {
        id: 's1',
        timestamp: 1000,
        paymentMethod: 'cash',
        totalCents: 2000,
        amountPaidCents: 5000,
        changeCents: 3000,
        items: [{ productId: 'p1', name: 'Pastel', priceCents: 1000, quantity: 2 }],
      },
      {
        id: 's2',
        timestamp: 2000,
        paymentMethod: 'pix',
        totalCents: 1600,
        items: [
          { productId: 'p1', name: 'Pastel', priceCents: 1000, quantity: 1 },
          { productId: 'p2', name: 'Refri', priceCents: 600, quantity: 1 },
        ],
      },
      {
        id: 's3',
        timestamp: 3000,
        paymentMethod: 'debit',
        totalCents: 1400,
        items: [{ productId: 'p3', name: 'Espetinho', priceCents: 1400, quantity: 1 }],
      },
      {
        id: 's4',
        timestamp: 4000,
        paymentMethod: 'credit',
        totalCents: 5000,
        items: [{ productId: 'p4', name: 'Bolo', priceCents: 2500, quantity: 2 }],
      },
    ];

    const report = buildSaleSummaryReport(sales);
    expect(report.totalOrders).toBe(4);
    expect(report.totalRevenueCents).toBe(10000);
    expect(report.byPaymentMethod.cash).toEqual({ count: 1, totalCents: 2000, percentage: 20 });
    expect(report.byPaymentMethod.pix).toEqual({ count: 1, totalCents: 1600, percentage: 16 });
    expect(report.byPaymentMethod.debit).toEqual({ count: 1, totalCents: 1400, percentage: 14 });
    expect(report.byPaymentMethod.credit).toEqual({ count: 1, totalCents: 5000, percentage: 50 });

    // Ranking: Pastel (3), Bolo (2, 5000), Espetinho (1, 1400), Refri (1, 600)
    expect(report.productRanking.map((item) => item.name)).toEqual([
      'Pastel',
      'Bolo',
      'Espetinho',
      'Refri',
    ]);

    // Also test alphabetical tie-breaker when quantitySold and totalCents match
    const tied = buildSaleSummaryReport([
      {
        id: 't1',
        timestamp: 1,
        paymentMethod: 'cash',
        totalCents: 2000,
        items: [
          { productId: 'b', name: 'Zebra Doce', priceCents: 1000, quantity: 1 },
          { productId: 'a', name: 'Agua', priceCents: 1000, quantity: 1 },
        ],
      },
    ]);
    expect(tied.productRanking.map((p) => p.name)).toEqual(['Agua', 'Zebra Doce']);

    const whatsapp = formatWhatsAppReport(sampleConfig, report, new Date('2026-06-15T20:05:00'));
    expect(whatsapp).toContain('Paróquia São José');
    expect(whatsapp).toContain('*Total Arrecadado:* R$ 100,00');
    expect(whatsapp).toContain('- Dinheiro: R$ 20,00 (1x • 20%)');
    expect(whatsapp).toContain('1. Pastel: 3 un (R$ 30,00)');
  });

  it('aggregates fiado sales by debtor name (case-insensitive) and includes them in WhatsApp report', () => {
    const sales: Sale[] = [
      {
        id: 'f1',
        timestamp: 1000,
        paymentMethod: 'fiado',
        totalCents: 1200,
        debtorName: 'Maria Silva',
        items: [{ productId: 'p1', name: 'Pastel', priceCents: 1200, quantity: 1 }],
      },
      {
        id: 'f2',
        timestamp: 2000,
        paymentMethod: 'fiado',
        totalCents: 800,
        debtorName: '  maria silva  ',
        items: [{ productId: 'p2', name: 'Canjica', priceCents: 800, quantity: 1 }],
      },
      {
        id: 'f3',
        timestamp: 3000,
        paymentMethod: 'fiado',
        totalCents: 2500,
        debtorName: 'João Pedro',
        items: [{ productId: 'p3', name: 'Espetinho', priceCents: 2500, quantity: 1 }],
      },
      {
        id: 'f4',
        timestamp: 4000,
        paymentMethod: 'fiado',
        totalCents: 500,
        items: [{ productId: 'p4', name: 'Água', priceCents: 500, quantity: 1 }],
      },
    ];

    const report = buildSaleSummaryReport(sales);
    expect(report.totalRevenueCents).toBe(5000);
    expect(report.byPaymentMethod.fiado).toEqual({ count: 4, totalCents: 5000, percentage: 100 });
    expect(report.fiadoDebtors).toEqual([
      { debtorName: 'João Pedro', orderCount: 1, totalCents: 2500, saleIds: ['f3'] },
      { debtorName: 'Maria Silva', orderCount: 2, totalCents: 2000, saleIds: ['f1', 'f2'] },
      { debtorName: 'Não informado', orderCount: 1, totalCents: 500, saleIds: ['f4'] },
    ]);

    const whatsapp = formatWhatsAppReport(sampleConfig, report, new Date('2026-06-15T21:00:00'));
    expect(whatsapp).toContain('- Fiado: R$ 50,00 (4x • 100%)');
    expect(whatsapp).toContain('*Fiado (A Receber):*');
    expect(whatsapp).toContain('- João Pedro: R$ 25,00 (1 pedido)');
    expect(whatsapp).toContain('- Maria Silva: R$ 20,00 (2 pedidos)');
    expect(whatsapp).toContain('- Não informado: R$ 5,00 (1 pedido)');
  });

  it('settles fiado sales into cash or digital methods preserving revenue and invariants', () => {
    const initialSales: Sale[] = [
      {
        id: 'f1',
        timestamp: 1000,
        paymentMethod: 'fiado',
        totalCents: 1200,
        debtorName: 'Maria',
        items: [{ productId: 'p1', name: 'Pastel', priceCents: 1200, quantity: 1 }],
      },
      {
        id: 'f2',
        timestamp: 2000,
        paymentMethod: 'fiado',
        totalCents: 800,
        debtorName: 'Maria',
        items: [{ productId: 'p2', name: 'Canjica', priceCents: 800, quantity: 1 }],
      },
      {
        id: 'f3',
        timestamp: 3000,
        paymentMethod: 'fiado',
        totalCents: 1500,
        debtorName: 'João',
        items: [{ productId: 'p3', name: 'Espetinho', priceCents: 1500, quantity: 1 }],
      },
    ];

    // Settle Maria's 2 orders (R$ 20,00) in cash with R$ 50,00 tendered (R$ 30,00 change)
    const cashSettled = settleFiadoSales(initialSales, ['f1', 'f2'], 'cash', 5000);
    expect(cashSettled).toHaveLength(2);
    expect(cashSettled[0]).toMatchObject({
      id: 'f1',
      paymentMethod: 'cash',
      amountPaidCents: 1200,
      changeCents: 0,
    });
    expect(cashSettled[0].debtorName).toBeUndefined();
    expect(cashSettled[1]).toMatchObject({
      id: 'f2',
      paymentMethod: 'cash',
      amountPaidCents: 3800,
      changeCents: 3000,
    });

    // Settle João's order in Pix
    const pixSettled = settleFiadoSales(initialSales, ['f3'], 'pix');
    expect(pixSettled).toHaveLength(1);
    expect(pixSettled[0].paymentMethod).toBe('pix');
    expect(pixSettled[0].debtorName).toBeUndefined();
    expect(pixSettled[0].amountPaidCents).toBeUndefined();

    // Non-matching / already-settled IDs return empty list
    expect(settleFiadoSales(pixSettled, ['f3'], 'debit')).toEqual([]);

    // Re-aggregating after settling moves values out of fiado while keeping total revenue identical
    const updatedReport = buildSaleSummaryReport([...cashSettled, ...pixSettled]);
    expect(updatedReport.totalRevenueCents).toBe(3500);
    expect(updatedReport.byPaymentMethod.cash).toEqual({
      count: 2,
      totalCents: 2000,
      percentage: 57.1,
    });
    expect(updatedReport.byPaymentMethod.pix).toEqual({
      count: 1,
      totalCents: 1500,
      percentage: 42.9,
    });
    expect(updatedReport.byPaymentMethod.fiado).toEqual({
      count: 0,
      totalCents: 0,
      percentage: 0,
    });
    expect(updatedReport.fiadoDebtors).toEqual([]);
  });
});
