import type {
  AppConfig,
  CashRegisterSession,
  ConsolidatedClosureEntry,
  Product,
  Sale,
  SharePayload,
} from './types';

/**
 * Persistence port for local-first storage (IndexedDB with RAM fallback).
 */
export interface IStorageRepository {
  getConfig(): Promise<AppConfig | undefined>;
  saveConfig(config: AppConfig): Promise<void>;
  getProducts(): Promise<Product[]>;
  saveProduct(product: Product): Promise<void>;
  deleteProduct(id: string): Promise<void>;
  replaceAllProducts(products: Product[]): Promise<void>;
  getSales(): Promise<Sale[]>;
  addSale(sale: Sale): Promise<void>;
  updateSales(sales: Sale[]): Promise<void>;
  deleteSale(id: string): Promise<void>;
  clearSales(): Promise<void>;
  getSessions(): Promise<CashRegisterSession[]>;
  saveSession(session: CashRegisterSession): Promise<void>;
  deleteSession(id: string): Promise<void>;
  clearSessions(): Promise<void>;
  getConsolidatedClosures(): Promise<ConsolidatedClosureEntry[]>;
  saveConsolidatedClosure(entry: ConsolidatedClosureEntry): Promise<void>;
  deleteConsolidatedClosure(id: string): Promise<void>;
  clearConsolidatedClosures(): Promise<void>;
  resetAllData(): Promise<void>;
  isUsingMemoryFallback(): boolean;
}

/**
 * Serialization port for URL link sharing and JSON file export/import.
 */
export interface IShareCodec {
  buildShareUrl(payload: SharePayload, baseUrl: string): string;
  parseShareInput(input: string): SharePayload;
  serializeJson(payload: SharePayload): string;
  parseJson(jsonText: string): SharePayload;
}
