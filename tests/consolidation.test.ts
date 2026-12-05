import { describe, expect, it } from 'vitest';
import {
  buildConsolidatedReport,
  closurePayloadToEntry,
  createClosureSharePayload,
  formatConsolidatedWhatsAppReport,
  validateClosureSharePayload,
} from '../src/domain/consolidation';
import type { CashRegisterSession, ConsolidatedClosureEntry } from '../src/domain/types';

const eventConfig = {
  eventName: 'Festa Junina',
  organizationName: 'Paróquia São José',
};

const closedSessionA: CashRegisterSession = {
  id: 'caixa-a',
  status: 'closed',
  openedAt: 1_780_000_000_000,
  openingCashCents: 10000,
  label: 'Barraca Pastel',
  operatorName: 'Maria',
  closing: {
    closedAt: 1_780_010_000_000,
    expectedCashCents: 15000,
    countedCashCents: 15500,
    cashDifferenceCents: 500,
    closingNotes: 'Sobra de troco',
    priorFiadoReceipts: { cash: 1000, pix: 500, debit: 0, credit: 0 },
    summary: {
      totalRevenueCents: 10000,
      totalOrders: 4,
      byPaymentMethod: {
        cash: { count: 2, totalCents: 4000, percentage: 40 },
        pix: { count: 1, totalCents: 3000, percentage: 30 },
        debit: { count: 0, totalCents: 0, percentage: 0 },
        credit: { count: 0, totalCents: 0, percentage: 0 },
        fiado: { count: 1, totalCents: 3000, percentage: 30 },
      },
      productRanking: [
        { productId: 'p1', name: 'Pastel', quantitySold: 4, totalCents: 6000 },
        { productId: 'p2', name: 'Água', quantitySold: 4, totalCents: 4000 },
      ],
      fiadoDebtors: [
        { debtorName: 'Carlos Silva', orderCount: 1, totalCents: 3000, saleIds: ['s1'] },
      ],
    },
  },
};

const closedSessionB: CashRegisterSession = {
  id: 'caixa-b',
  status: 'closed',
  openedAt: 1_780_002_000_000,
  openingCashCents: 5000,
  label: 'Bebidas',
  operatorName: 'João',
  closing: {
    closedAt: 1_780_008_000_000,
    expectedCashCents: 7000,
    countedCashCents: 7000,
    cashDifferenceCents: 0,
    priorFiadoReceipts: { cash: 0, pix: 0, debit: 0, credit: 0 },
    summary: {
      totalRevenueCents: 10000,
      totalOrders: 5,
      byPaymentMethod: {
        cash: { count: 1, totalCents: 2000, percentage: 20 },
        pix: { count: 2, totalCents: 5000, percentage: 50 },
        debit: { count: 1, totalCents: 1500, percentage: 15 },
        credit: { count: 0, totalCents: 0, percentage: 0 },
        fiado: { count: 1, totalCents: 1500, percentage: 15 },
      },
      productRanking: [
        { productId: 'b-pastel', name: '  pastel ', quantitySold: 2, totalCents: 3000 },
        { productId: 'b-refri', name: 'Refrigerante', quantitySold: 3, totalCents: 7000 },
      ],
      fiadoDebtors: [
        { debtorName: 'carlos silva', orderCount: 1, totalCents: 1000, saleIds: ['s9'] },
        { debtorName: 'Ana', orderCount: 1, totalCents: 500, saleIds: ['s10'] },
      ],
    },
  },
};

describe('consolidation domain', () => {
  it('creates compact payloads only from closed sessions and validates payloads strictly', () => {
    expect(() =>
      createClosureSharePayload(eventConfig, {
        id: 'open-1',
        status: 'open',
        openedAt: 1000,
        openingCashCents: 0,
      }),
    ).toThrow('Apenas fechamentos concluídos podem ser compartilhados.');

    const payload = createClosureSharePayload(eventConfig, closedSessionA);
    expect(payload.type).toBe('closure');
    expect(payload.version).toBe(1);
    expect(payload.session.summary.fiadoDebtors).toEqual([
      { debtorName: 'Carlos Silva', orderCount: 1, totalCents: 3000 },
    ]);

    const validated = validateClosureSharePayload(payload);
    expect(validated.valid).toBe(true);

    // Non-object & broken shapes
    expect(validateClosureSharePayload(null).valid).toBe(false);
    expect(validateClosureSharePayload([]).valid).toBe(false);
    expect(validateClosureSharePayload({ version: 2, type: 'closure' }).valid).toBe(false);
    expect(
      validateClosureSharePayload({
        ...payload,
        eventName: ' ',
        organizationName: '',
        session: {
          ...payload.session,
          id: ' ',
          openedAt: -1,
          openingCashCents: 12.5,
          priorFiadoReceipts: { cash: -1, pix: 0, debit: 0, credit: 0 },
          summary: {
            totalRevenueCents: -10,
            totalOrders: 1,
            byPaymentMethod: {},
            productRanking: [null, { name: '', quantitySold: -1, totalCents: 0 }],
            fiadoDebtors: [null, { debtorName: '', orderCount: 1, totalCents: -1 }],
          },
        },
      }).valid,
    ).toBe(false);

    // Missing summary/priorFiado/ranking/debtors branches
    expect(
      validateClosureSharePayload({
        ...payload,
        session: {
          ...payload.session,
          priorFiadoReceipts: null,
          summary: {
            totalRevenueCents: 0,
            totalOrders: 0,
            byPaymentMethod: null,
            productRanking: 'bad',
            fiadoDebtors: 'bad',
          },
        },
      }).valid,
    ).toBe(false);
  });

  it('hydrates entries, deduplicates by id, merges products/fiados, and formats WhatsApp summary', () => {
    const payloadA = createClosureSharePayload(eventConfig, closedSessionA);
    const payloadB = createClosureSharePayload(eventConfig, closedSessionB);

    const entryA = closurePayloadToEntry(payloadA, 'local', 100);
    const entryADuplicateOlder = closurePayloadToEntry(payloadA, 'imported', 50);
    const entryB = closurePayloadToEntry(payloadB, 'imported', 200);
    const entryZero: ConsolidatedClosureEntry = closurePayloadToEntry(
      createClosureSharePayload(eventConfig, {
        id: 'caixa-zero',
        status: 'closed',
        openedAt: 1_780_005_000_000,
        openingCashCents: 0,
        closing: {
          closedAt: 1_780_006_000_000,
          expectedCashCents: 0,
          countedCashCents: 0,
          cashDifferenceCents: 0,
          priorFiadoReceipts: { cash: 0, pix: 0, debit: 0, credit: 0 },
          summary: {
            totalRevenueCents: 0,
            totalOrders: 0,
            byPaymentMethod: {
              cash: { count: 0, totalCents: 0, percentage: 0 },
              pix: { count: 0, totalCents: 0, percentage: 0 },
              debit: { count: 0, totalCents: 0, percentage: 0 },
              credit: { count: 0, totalCents: 0, percentage: 0 },
              fiado: { count: 0, totalCents: 0, percentage: 0 },
            },
            productRanking: [],
            fiadoDebtors: [],
          },
        },
      }),
      'imported',
      150,
    );

    const report = buildConsolidatedReport([entryADuplicateOlder, entryA, entryB, entryZero]);

    expect(report.closureCount).toBe(3);
    expect(report.entries.map((e) => e.id)).toEqual(['caixa-a', 'caixa-b', 'caixa-zero']);
    expect(report.totalRevenueCents).toBe(20000);
    expect(report.totalOrders).toBe(9);
    expect(report.totalOpeningCashCents).toBe(15000);
    expect(report.totalExpectedCashCents).toBe(22000);
    expect(report.totalCountedCashCents).toBe(22500);
    expect(report.totalCashDifferenceCents).toBe(500);
    expect(report.priorFiadoReceipts).toEqual({ cash: 1000, pix: 500, debit: 0, credit: 0 });
    expect(report.priorFiadoTotalCents).toBe(1500);
    expect(report.byPaymentMethod.cash).toEqual({ count: 3, totalCents: 6000, percentage: 30 });
    expect(report.byPaymentMethod.pix).toEqual({ count: 3, totalCents: 8000, percentage: 40 });

    // Pastel (4 + 2 = 6), Água (4), Refrigerante (3)
    expect(report.productRanking.map((p) => [p.name, p.quantitySold, p.totalCents])).toEqual([
      ['Pastel', 6, 9000],
      ['Água', 4, 4000],
      ['Refrigerante', 3, 7000],
    ]);

    // Carlos Silva merged (3000 + 1000 = 4000, 2 orders), Ana (500, 1 order)
    expect(report.fiadoDebtors).toEqual([
      { debtorName: 'Carlos Silva', orderCount: 2, totalCents: 4000 },
      { debtorName: 'Ana', orderCount: 1, totalCents: 500 },
    ]);

    const whatsapp = formatConsolidatedWhatsAppReport(
      eventConfig,
      report,
      new Date('2026-06-15T22:00:00'),
    );
    expect(whatsapp).toContain('*FECHAMENTO GERAL CONSOLIDADO - Festa Junina*');
    expect(whatsapp).toContain('*Caixas Consolidados:* 3');
    expect(whatsapp).toContain('- Bebidas (João): Vendas R$ 100,00 • Contado R$ 70,00');
    expect(whatsapp).toContain('- Diferença Geral: Sobra de +R$ 5,00');
    expect(whatsapp).toContain('*Recebimentos de Fiado Anterior:*');
    expect(whatsapp).toContain('1. Pastel: 6 un (R$ 90,00)');
    expect(whatsapp).toContain('- Carlos Silva: R$ 40,00 (2 pedidos)');

    // Empty consolidated report branch
    const emptyReport = buildConsolidatedReport([]);
    expect(emptyReport.closureCount).toBe(0);
    expect(emptyReport.byPaymentMethod.cash.percentage).toBe(0);
    const emptyText = formatConsolidatedWhatsAppReport(eventConfig, emptyReport);
    expect(emptyText).toContain('- Nenhum caixa consolidado.');
    expect(emptyText).toContain('- Nenhuma venda registrada.');
  });
});
