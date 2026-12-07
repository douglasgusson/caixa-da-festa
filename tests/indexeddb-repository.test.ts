import 'fake-indexeddb/auto';
import { describe, expect, it, vi } from 'vitest';
import type {
  AppConfig,
  CashRegisterSession,
  ConsolidatedClosureEntry,
  Product,
  Sale,
} from '../src/domain/types';
import { IndexedDBRepository } from '../src/infrastructure/storage/indexeddb-repository';

const sampleConfig: AppConfig = {
  id: 'default',
  initialized: true,
  organizationName: 'Paróquia São José',
  eventName: 'Festa 2026',
  themeColor: '#1e40af',
  colorMode: 'light',
  categories: ['Salgados', 'Bebidas'],
};

const productA: Product = {
  id: 'p-a',
  name: 'Pastel',
  priceCents: 1000,
  category: 'Salgados',
  soldOut: false,
  order: 1,
};

const productB: Product = {
  id: 'p-b',
  name: 'Água',
  priceCents: 400,
  category: 'Bebidas',
  soldOut: false,
  order: 0,
};

const saleOlder: Sale = {
  id: 's1',
  timestamp: 1000,
  paymentMethod: 'cash',
  totalCents: 1000,
  amountPaidCents: 1000,
  changeCents: 0,
  items: [{ productId: 'p-a', name: 'Pastel', priceCents: 1000, quantity: 1 }],
};

const saleNewer: Sale = {
  id: 's2',
  timestamp: 2000,
  paymentMethod: 'pix',
  totalCents: 400,
  items: [{ productId: 'p-b', name: 'Água', priceCents: 400, quantity: 1 }],
};

const openSessionSample: CashRegisterSession = {
  id: 'c-open',
  status: 'open',
  openedAt: 1000,
  openingCashCents: 5000,
  label: 'Turno Manhã',
};

const closedSessionSample: CashRegisterSession = {
  id: 'c-closed',
  status: 'closed',
  openedAt: 2000,
  openingCashCents: 10000,
  label: 'Turno Noite',
  operatorName: 'Maria',
  closing: {
    closedAt: 3000,
    expectedCashCents: 12000,
    countedCashCents: 12000,
    cashDifferenceCents: 0,
    closingNotes: 'Caixa batido',
    priorFiadoReceipts: { cash: 0, pix: 0, debit: 0, credit: 0 },
    summary: {
      totalRevenueCents: 2000,
      totalOrders: 1,
      byPaymentMethod: {
        cash: { count: 1, totalCents: 2000, percentage: 100 },
        pix: { count: 0, totalCents: 0, percentage: 0 },
        debit: { count: 0, totalCents: 0, percentage: 0 },
        credit: { count: 0, totalCents: 0, percentage: 0 },
        fiado: { count: 0, totalCents: 0, percentage: 0 },
      },
      productRanking: [{ productId: 'p-a', name: 'Pastel', quantitySold: 2, totalCents: 2000 }],
      fiadoDebtors: [{ debtorName: 'Ana', orderCount: 1, totalCents: 500, saleIds: ['f1'] }],
    },
  },
};

const consolidatedEntryA: ConsolidatedClosureEntry = {
  id: 'c-closed',
  importedAt: 5000,
  source: 'local',
  eventName: 'Festa 2026',
  organizationName: 'Paróquia São José',
  session: closedSessionSample,
};

const consolidatedEntryB: ConsolidatedClosureEntry = {
  id: 'c-remote',
  importedAt: 6000,
  source: 'imported',
  eventName: 'Festa 2026',
  organizationName: 'Paróquia São José',
  session: {
    ...closedSessionSample,
    id: 'c-remote',
    label: 'Barraca Bebidas',
  },
};

describe('IndexedDBRepository', () => {
  it('performs full CRUD for config, products (ordered), and sales (descending), plus clears and resets', async () => {
    const dbName = `test-db-${Date.now()}-${Math.random()}`;
    const repo = new IndexedDBRepository({ dbName });

    expect(repo.isUsingMemoryFallback()).toBe(false);
    expect(await repo.getConfig()).toBeUndefined();

    await repo.saveConfig(sampleConfig);
    expect(await repo.getConfig()).toEqual(sampleConfig);

    await repo.saveProduct(productA);
    await repo.saveProduct(productB);
    const ordered = await repo.getProducts();
    expect(ordered.map((p) => p.id)).toEqual(['p-b', 'p-a']);

    await repo.deleteProduct('p-b');
    expect((await repo.getProducts()).map((p) => p.id)).toEqual(['p-a']);

    await repo.replaceAllProducts([productB]);
    expect((await repo.getProducts()).map((p) => p.id)).toEqual(['p-b']);

    await repo.addSale(saleOlder);
    await repo.addSale(saleNewer);
    const sales = await repo.getSales();
    expect(sales.map((s) => s.id)).toEqual(['s2', 's1']);

    await repo.updateSales([]);
    await repo.updateSales([
      {
        ...saleNewer,
        paymentMethod: 'fiado',
        debtorName: 'Maria',
        fiadoPayments: [{ id: 'fp-1', timestamp: 2500, paymentMethod: 'debit', amountCents: 200 }],
      },
    ]);
    const updatedSales = await repo.getSales();
    expect(updatedSales.find((s) => s.id === 's2')?.fiadoPayments).toHaveLength(1);

    await repo.deleteSale('s1');
    expect((await repo.getSales()).map((s) => s.id)).toEqual(['s2']);

    await repo.clearSales();
    expect(await repo.getSales()).toEqual([]);
    expect(await repo.getConfig()).toEqual(sampleConfig);

    await repo.saveSession(openSessionSample);
    await repo.saveSession(closedSessionSample);
    const sessions = await repo.getSessions();
    expect(sessions.map((s) => s.id)).toEqual(['c-closed', 'c-open']);
    expect(sessions[0].closing?.summary.fiadoDebtors).toHaveLength(1);

    await repo.deleteSession('c-open');
    expect((await repo.getSessions()).map((s) => s.id)).toEqual(['c-closed']);

    await repo.clearSessions();
    expect(await repo.getSessions()).toEqual([]);

    await repo.saveConsolidatedClosure(consolidatedEntryA);
    await repo.saveConsolidatedClosure(consolidatedEntryB);
    expect((await repo.getConsolidatedClosures()).map((c) => c.id)).toEqual([
      'c-remote',
      'c-closed',
    ]);

    await repo.deleteConsolidatedClosure('c-closed');
    expect((await repo.getConsolidatedClosures()).map((c) => c.id)).toEqual(['c-remote']);

    await repo.clearConsolidatedClosures();
    expect(await repo.getConsolidatedClosures()).toEqual([]);

    await repo.saveConsolidatedClosure(consolidatedEntryA);
    await repo.resetAllData();
    expect(await repo.getConfig()).toBeUndefined();
    expect(await repo.getProducts()).toEqual([]);
    expect(await repo.getSales()).toEqual([]);
    expect(await repo.getSessions()).toEqual([]);
    expect(await repo.getConsolidatedClosures()).toEqual([]);
    expect(repo.isUsingMemoryFallback()).toBe(false);
  });

  it('automatically falls back to RAM when IndexedDB open fails', async () => {
    const onFallback = vi.fn();
    const repo = new IndexedDBRepository({
      openDbFn: () => Promise.reject(new DOMException('QuotaExceededError')),
      onFallback,
    });

    expect(await repo.getConfig()).toBeUndefined();
    expect(repo.isUsingMemoryFallback()).toBe(true);
    expect(onFallback).toHaveBeenCalledTimes(1);

    await repo.saveConfig(sampleConfig);
    expect(await repo.getConfig()).toEqual(sampleConfig);

    await repo.saveProduct(productA);
    await repo.saveProduct(productB);
    expect((await repo.getProducts()).map((p) => p.id)).toEqual(['p-b', 'p-a']);

    await repo.deleteProduct('p-a');
    expect((await repo.getProducts()).map((p) => p.id)).toEqual(['p-b']);

    await repo.replaceAllProducts([productA, productB]);
    expect(await repo.getProducts()).toHaveLength(2);

    await repo.addSale(saleOlder);
    await repo.addSale(saleNewer);
    expect((await repo.getSales()).map((s) => s.id)).toEqual(['s2', 's1']);

    await repo.updateSales([{ ...saleOlder, paymentMethod: 'pix' }]);
    expect((await repo.getSales()).find((s) => s.id === 's1')?.paymentMethod).toBe('pix');

    await repo.deleteSale('s2');
    expect((await repo.getSales()).map((s) => s.id)).toEqual(['s1']);

    await repo.clearSales();
    expect(await repo.getSales()).toEqual([]);

    await repo.saveSession(openSessionSample);
    await repo.saveSession(closedSessionSample);
    expect((await repo.getSessions()).map((s) => s.id)).toEqual(['c-closed', 'c-open']);

    await repo.deleteSession('c-open');
    expect((await repo.getSessions()).map((s) => s.id)).toEqual(['c-closed']);

    await repo.clearSessions();
    expect(await repo.getSessions()).toEqual([]);

    await repo.saveConsolidatedClosure(consolidatedEntryA);
    await repo.saveConsolidatedClosure(consolidatedEntryB);
    expect((await repo.getConsolidatedClosures()).map((c) => c.id)).toEqual([
      'c-remote',
      'c-closed',
    ]);

    await repo.deleteConsolidatedClosure('c-closed');
    expect((await repo.getConsolidatedClosures()).map((c) => c.id)).toEqual(['c-remote']);

    await repo.clearConsolidatedClosures();
    expect(await repo.getConsolidatedClosures()).toEqual([]);

    await repo.resetAllData();
    expect(await repo.getConfig()).toBeUndefined();
    expect(await repo.getProducts()).toEqual([]);
    expect(await repo.getSessions()).toEqual([]);
    expect(await repo.getConsolidatedClosures()).toEqual([]);
  });

  it('switches to RAM fallback seamlessly when a DB operation throws mid-session', async () => {
    const onFallback = vi.fn();
    const fakeBrokenDb = {
      get: vi.fn().mockRejectedValue(new Error('Disk full')),
      put: vi.fn().mockRejectedValue(new Error('Disk full')),
    };

    const repo = new IndexedDBRepository({
      openDbFn: async () => fakeBrokenDb as never,
      onFallback,
    });

    await repo.saveConfig(sampleConfig);
    expect(repo.isUsingMemoryFallback()).toBe(true);
    expect(onFallback).toHaveBeenCalledTimes(1);
    expect(await repo.getConfig()).toEqual(sampleConfig);
  });
});
