import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { IStorageRepository } from '../../domain/ports';
import type {
  AppConfig,
  CashRegisterSession,
  ConsolidatedClosureEntry,
  Product,
  Sale,
} from '../../domain/types';

export interface CantinaDBSchema extends DBSchema {
  config: {
    key: 'default';
    value: AppConfig;
  };
  products: {
    key: string;
    value: Product;
  };
  sales: {
    key: string;
    value: Sale;
  };
  sessions: {
    key: string;
    value: CashRegisterSession;
  };
  consolidatedClosures: {
    key: string;
    value: ConsolidatedClosureEntry;
  };
}

export interface IndexedDBRepositoryOptions {
  dbName?: string;
  openDbFn?: () => Promise<IDBPDatabase<CantinaDBSchema>>;
  onFallback?: (error: unknown) => void;
}

const DEFAULT_DB_NAME = 'caixa-quermesse-db';
const DB_VERSION = 3;

/**
 * Local-first repository backed by IndexedDB with automatic RAM fallback when
 * browser storage quota or private-mode restrictions block IndexedDB access.
 */
export class IndexedDBRepository implements IStorageRepository {
  private readonly dbName: string;
  private readonly openDbFn?: () => Promise<IDBPDatabase<CantinaDBSchema>>;
  private readonly onFallback?: (error: unknown) => void;

  private dbPromise: Promise<IDBPDatabase<CantinaDBSchema>> | null = null;
  private usingMemoryFallback = false;

  private memoryConfig: AppConfig | undefined = undefined;
  private readonly memoryProducts = new Map<string, Product>();
  private readonly memorySales = new Map<string, Sale>();
  private readonly memorySessions = new Map<string, CashRegisterSession>();
  private readonly memoryConsolidatedClosures = new Map<string, ConsolidatedClosureEntry>();

  constructor(options: IndexedDBRepositoryOptions = {}) {
    this.dbName = options.dbName ?? DEFAULT_DB_NAME;
    this.openDbFn = options.openDbFn;
    this.onFallback = options.onFallback;
  }

  isUsingMemoryFallback(): boolean {
    return this.usingMemoryFallback;
  }

  private async getDb(): Promise<IDBPDatabase<CantinaDBSchema> | null> {
    if (this.usingMemoryFallback) {
      return null;
    }

    try {
      if (!this.dbPromise) {
        this.dbPromise = this.openDbFn
          ? this.openDbFn()
          : openDB<CantinaDBSchema>(this.dbName, DB_VERSION, {
              upgrade(db) {
                if (!db.objectStoreNames.contains('config')) {
                  db.createObjectStore('config', { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains('products')) {
                  db.createObjectStore('products', { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains('sales')) {
                  db.createObjectStore('sales', { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains('sessions')) {
                  db.createObjectStore('sessions', { keyPath: 'id' });
                }
                if (!db.objectStoreNames.contains('consolidatedClosures')) {
                  db.createObjectStore('consolidatedClosures', { keyPath: 'id' });
                }
              },
            });
      }
      return await this.dbPromise;
    } catch (error) {
      this.activateFallback(error);
      return null;
    }
  }

  private activateFallback(error: unknown): void {
    const firstActivation = !this.usingMemoryFallback;
    this.usingMemoryFallback = true;
    this.dbPromise = null;
    if (firstActivation) {
      this.onFallback?.(error);
    }
  }

  private async executeWithFallback<T>(
    dbOp: (db: IDBPDatabase<CantinaDBSchema>) => Promise<T>,
    memoryOp: () => T,
  ): Promise<T> {
    const db = await this.getDb();
    if (!db) {
      return memoryOp();
    }

    try {
      const result = await dbOp(db);
      return result;
    } catch (error) {
      this.activateFallback(error);
      return memoryOp();
    }
  }

  private cloneConfig(config: AppConfig): AppConfig {
    return {
      ...config,
      categories: [...config.categories],
      ...(config.enabledPaymentMethods
        ? { enabledPaymentMethods: [...config.enabledPaymentMethods] }
        : {}),
    };
  }

  async getConfig(): Promise<AppConfig | undefined> {
    return this.executeWithFallback(
      async (db) => {
        const cfg = await db.get('config', 'default');
        this.memoryConfig = cfg ? this.cloneConfig(cfg) : undefined;
        return cfg;
      },
      () => (this.memoryConfig ? this.cloneConfig(this.memoryConfig) : undefined),
    );
  }

  async saveConfig(config: AppConfig): Promise<void> {
    const cloned = this.cloneConfig(config);
    this.memoryConfig = cloned;

    await this.executeWithFallback(
      async (db) => {
        await db.put('config', cloned);
      },
      () => undefined,
    );
  }

  async getProducts(): Promise<Product[]> {
    return this.executeWithFallback(
      async (db) => {
        const items = await db.getAll('products');
        this.memoryProducts.clear();
        for (const item of items) {
          this.memoryProducts.set(item.id, { ...item });
        }
        return items.sort((a, b) => a.order - b.order);
      },
      () => Array.from(this.memoryProducts.values(), (p) => ({ ...p })).sort((a, b) => a.order - b.order),
    );
  }

  async saveProduct(product: Product): Promise<void> {
    const cloned: Product = { ...product };
    this.memoryProducts.set(cloned.id, cloned);

    await this.executeWithFallback(
      async (db) => {
        await db.put('products', cloned);
      },
      () => undefined,
    );
  }

  async deleteProduct(id: string): Promise<void> {
    this.memoryProducts.delete(id);

    await this.executeWithFallback(
      async (db) => {
        await db.delete('products', id);
      },
      () => undefined,
    );
  }

  async replaceAllProducts(products: Product[]): Promise<void> {
    this.memoryProducts.clear();
    const cloned = products.map((p) => ({ ...p }));
    for (const item of cloned) {
      this.memoryProducts.set(item.id, item);
    }

    await this.executeWithFallback(
      async (db) => {
        const tx = db.transaction('products', 'readwrite');
        await tx.store.clear();
        for (const item of cloned) {
          await tx.store.put(item);
        }
        await tx.done;
      },
      () => undefined,
    );
  }

  private cloneSale(sale: Sale): Sale {
    return {
      ...sale,
      items: sale.items.map((line) => ({ ...line })),
      ...(sale.fiadoPayments
        ? { fiadoPayments: sale.fiadoPayments.map((payment) => ({ ...payment })) }
        : {}),
    };
  }

  async getSales(): Promise<Sale[]> {
    return this.executeWithFallback(
      async (db) => {
        const items = await db.getAll('sales');
        this.memorySales.clear();
        for (const item of items) {
          this.memorySales.set(item.id, this.cloneSale(item));
        }
        return items.sort((a, b) => b.timestamp - a.timestamp);
      },
      () =>
        Array.from(this.memorySales.values(), (sale) => this.cloneSale(sale)).sort(
          (a, b) => b.timestamp - a.timestamp,
        ),
    );
  }

  async addSale(sale: Sale): Promise<void> {
    const cloned = this.cloneSale(sale);
    this.memorySales.set(cloned.id, cloned);

    await this.executeWithFallback(
      async (db) => {
        await db.put('sales', cloned);
      },
      () => undefined,
    );
  }

  async updateSales(sales: Sale[]): Promise<void> {
    if (sales.length === 0) {
      return;
    }

    const cloned = sales.map((sale) => this.cloneSale(sale));

    for (const sale of cloned) {
      this.memorySales.set(sale.id, sale);
    }

    await this.executeWithFallback(
      async (db) => {
        const tx = db.transaction('sales', 'readwrite');
        for (const sale of cloned) {
          await tx.store.put(sale);
        }
        await tx.done;
      },
      () => undefined,
    );
  }

  async deleteSale(id: string): Promise<void> {
    this.memorySales.delete(id);

    await this.executeWithFallback(
      async (db) => {
        await db.delete('sales', id);
      },
      () => undefined,
    );
  }

  async clearSales(): Promise<void> {
    this.memorySales.clear();

    await this.executeWithFallback(
      async (db) => {
        await db.clear('sales');
      },
      () => undefined,
    );
  }

  private cloneSession(session: CashRegisterSession): CashRegisterSession {
    if (!session.closing) {
      return { ...session };
    }
    const { closing } = session;
    return {
      ...session,
      closing: {
        ...closing,
        priorFiadoReceipts: { ...closing.priorFiadoReceipts },
        summary: {
          ...closing.summary,
          byPaymentMethod: {
            cash: { ...closing.summary.byPaymentMethod.cash },
            pix: { ...closing.summary.byPaymentMethod.pix },
            debit: { ...closing.summary.byPaymentMethod.debit },
            credit: { ...closing.summary.byPaymentMethod.credit },
            fiado: { ...closing.summary.byPaymentMethod.fiado },
          },
          productRanking: closing.summary.productRanking.map((item) => ({ ...item })),
          fiadoDebtors: closing.summary.fiadoDebtors.map((debtor) => ({
            ...debtor,
            saleIds: [...debtor.saleIds],
          })),
        },
      },
    };
  }

  async getSessions(): Promise<CashRegisterSession[]> {
    return this.executeWithFallback(
      async (db) => {
        const items = await db.getAll('sessions');
        this.memorySessions.clear();
        for (const item of items) {
          this.memorySessions.set(item.id, this.cloneSession(item));
        }
        return items.sort((a, b) => b.openedAt - a.openedAt);
      },
      () =>
        Array.from(this.memorySessions.values(), (session) => this.cloneSession(session)).sort(
          (a, b) => b.openedAt - a.openedAt,
        ),
    );
  }

  async saveSession(session: CashRegisterSession): Promise<void> {
    const cloned = this.cloneSession(session);
    this.memorySessions.set(cloned.id, cloned);

    await this.executeWithFallback(
      async (db) => {
        await db.put('sessions', cloned);
      },
      () => undefined,
    );
  }

  async deleteSession(id: string): Promise<void> {
    this.memorySessions.delete(id);

    await this.executeWithFallback(
      async (db) => {
        await db.delete('sessions', id);
      },
      () => undefined,
    );
  }

  async clearSessions(): Promise<void> {
    this.memorySessions.clear();

    await this.executeWithFallback(
      async (db) => {
        await db.clear('sessions');
      },
      () => undefined,
    );
  }

  private cloneConsolidatedClosure(entry: ConsolidatedClosureEntry): ConsolidatedClosureEntry {
    return {
      ...entry,
      session: this.cloneSession(entry.session),
    };
  }

  async getConsolidatedClosures(): Promise<ConsolidatedClosureEntry[]> {
    return this.executeWithFallback(
      async (db) => {
        const items = await db.getAll('consolidatedClosures');
        this.memoryConsolidatedClosures.clear();
        for (const item of items) {
          this.memoryConsolidatedClosures.set(item.id, this.cloneConsolidatedClosure(item));
        }
        return items.sort((a, b) => b.importedAt - a.importedAt);
      },
      () =>
        Array.from(this.memoryConsolidatedClosures.values(), (entry) =>
          this.cloneConsolidatedClosure(entry),
        ).sort((a, b) => b.importedAt - a.importedAt),
    );
  }

  async saveConsolidatedClosure(entry: ConsolidatedClosureEntry): Promise<void> {
    const cloned = this.cloneConsolidatedClosure(entry);
    this.memoryConsolidatedClosures.set(cloned.id, cloned);

    await this.executeWithFallback(
      async (db) => {
        await db.put('consolidatedClosures', cloned);
      },
      () => undefined,
    );
  }

  async deleteConsolidatedClosure(id: string): Promise<void> {
    this.memoryConsolidatedClosures.delete(id);

    await this.executeWithFallback(
      async (db) => {
        await db.delete('consolidatedClosures', id);
      },
      () => undefined,
    );
  }

  async clearConsolidatedClosures(): Promise<void> {
    this.memoryConsolidatedClosures.clear();

    await this.executeWithFallback(
      async (db) => {
        await db.clear('consolidatedClosures');
      },
      () => undefined,
    );
  }

  async resetAllData(): Promise<void> {
    this.memoryConfig = undefined;
    this.memoryProducts.clear();
    this.memorySales.clear();
    this.memorySessions.clear();
    this.memoryConsolidatedClosures.clear();

    await this.executeWithFallback(
      async (db) => {
        const tx = db.transaction(
          ['config', 'products', 'sales', 'sessions', 'consolidatedClosures'],
          'readwrite',
        );
        await Promise.all([
          tx.objectStore('config').clear(),
          tx.objectStore('products').clear(),
          tx.objectStore('sales').clear(),
          tx.objectStore('sessions').clear(),
          tx.objectStore('consolidatedClosures').clear(),
          tx.done,
        ]);
      },
      () => undefined,
    );
  }
}
