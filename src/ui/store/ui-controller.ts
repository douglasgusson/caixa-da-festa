import {
  addItem,
  calculateCartTotalCents,
  calculateChangeCents,
  calculateTotalItems,
  clearCart,
  decrementItem,
} from '../../domain/cart';
import {
  closeCashSession as buildClosedCashSession,
  formatCashDifferenceLabel,
  getActiveSession as findActiveCashSession,
  openCashSession as buildOpenCashSession,
  validateCloseSessionInput,
  validateOpenSessionInput,
} from '../../domain/cash-session';
import {
  closurePayloadToEntry,
  createClosureSharePayload,
} from '../../domain/consolidation';
import { formatCentsToBRL } from '../../domain/currency';
import type { IStorageRepository } from '../../domain/ports';
import { getSaleRemainingFiadoCents, settleFiadoSales } from '../../domain/report-aggregator';
import { createSampleEvent } from '../../domain/sample-event';
import {
  PAYMENT_METHOD_LABELS,
  resolveEnabledPaymentMethods,
  type AppConfig,
  type CartItem,
  type CashRegisterSession,
  type ClosureSharePayload,
  type ColorSchemeMode,
  type ConsolidatedClosureEntry,
  type PaymentMethod,
  type Product,
  type Sale,
  type SettledPaymentMethod,
  type SharePayload,
} from '../../domain/types';
import { validateAppConfigInput, validateProductInput } from '../../domain/validators';
import { PWAManager } from '../../infrastructure/pwa/pwa-manager';
import {
  CLOSURE_HASH_KEY,
  exportClosureJsonFile,
  parseClosureShareInput,
} from '../../infrastructure/share/closure-share-service';
import {
  buildShareUrl,
  createSharePayload,
  exportJsonFile,
  parseJson,
  parseShareInput,
} from '../../infrastructure/share/share-service';
import { applyM3Theme } from '../../infrastructure/theme/m3-theme-manager';

export interface ToastMessage {
  id: number;
  text: string;
  tone: 'info' | 'success' | 'error';
}

export interface UIState {
  ready: boolean;
  config: AppConfig | undefined;
  products: Product[];
  sales: Sale[];
  sessions: CashRegisterSession[];
  consolidatedClosures: ConsolidatedClosureEntry[];
  cart: CartItem[];
  selectedCategory: string;
  isOnline: boolean;
  isMemoryFallback: boolean;
  canInstallPwa: boolean;
  updateAvailable: boolean;
  adminUnlocked: boolean;
  pendingImport: SharePayload | null;
  pendingClosureImport: ClosureSharePayload | null;
  toast: ToastMessage | null;
}

export type UIStateListener = (state: UIState) => void;

const ALL_CATEGORY = 'Todos';

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function generateId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

/**
 * Returns the canonical `/app` URL so shared `#import=` and `#closure=` links
 * resolve directly into the operational app even when generated from nested routes.
 */
export function getAppBaseUrl(): string {
  const base = import.meta.env.BASE_URL || '/';
  const appPath = `${base.replace(/\/?$/, '/')}app`;
  if (window.location.origin && window.location.origin !== 'null') {
    return new URL(appPath, window.location.origin).toString();
  }
  return window.location.href.split('#')[0];
}

/**
 * Coordinates UI state, persistence repository, M3 theme updates, cart, and PWA lifecycle.
 */
export class UIController {
  private readonly repository: IStorageRepository;
  private readonly pwaManager: PWAManager;
  private readonly listeners = new Set<UIStateListener>();
  private applySwUpdateFn: (() => Promise<void>) | null = null;
  private toastTimer: number | undefined;
  private toastSeq = 0;
  private readonly handleOnline = (): void => this.setState({ isOnline: true });
  private readonly handleOffline = (): void => this.setState({ isOnline: false });
  private readonly handleHashChange = (): void => this.checkUrlImportHash();

  private state: UIState = {
    ready: false,
    config: undefined,
    products: [],
    sales: [],
    sessions: [],
    consolidatedClosures: [],
    cart: [],
    selectedCategory: ALL_CATEGORY,
    isOnline: typeof navigator !== 'undefined' ? navigator.onLine : true,
    isMemoryFallback: false,
    canInstallPwa: false,
    updateAvailable: false,
    adminUnlocked: false,
    pendingImport: null,
    pendingClosureImport: null,
    toast: null,
  };

  constructor(repository: IStorageRepository, pwaManager: PWAManager) {
    this.repository = repository;
    this.pwaManager = pwaManager;
  }

  getState(): UIState {
    return this.state;
  }

  subscribe(listener: UIStateListener): () => void {
    this.listeners.add(listener);
    listener(this.state);
    return () => {
      this.listeners.delete(listener);
    };
  }

  private setState(patch: Partial<UIState>): void {
    this.state = { ...this.state, ...patch };
    for (const listener of this.listeners) {
      listener(this.state);
    }
  }

  showToast(text: string, tone: ToastMessage['tone'] = 'info', durationMs = 3200): void {
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
    }
    const id = ++this.toastSeq;
    this.setState({ toast: { id, text, tone } });
    this.toastTimer = window.setTimeout(() => {
      if (this.state.toast?.id === id) {
        this.setState({ toast: null });
      }
    }, durationMs);
  }

  dismissToast(): void {
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = undefined;
    }
    this.setState({ toast: null });
  }

  notifyMemoryFallback(): void {
    if (!this.state.isMemoryFallback) {
      this.setState({ isMemoryFallback: true });
    }
  }

  setUpdateAvailable(applyUpdate: () => Promise<void>): void {
    this.applySwUpdateFn = applyUpdate;
    this.setState({ updateAvailable: true });
  }

  async applySwUpdate(): Promise<void> {
    if (this.applySwUpdateFn) {
      await this.applySwUpdateFn();
    }
  }

  async init(): Promise<void> {
    const [config, products, sales, sessions, consolidatedClosures] = await Promise.all([
      this.repository.getConfig(),
      this.repository.getProducts(),
      this.repository.getSales(),
      this.repository.getSessions(),
      this.repository.getConsolidatedClosures(),
    ]);

    const colorMode: ColorSchemeMode = config?.colorMode ?? 'light';
    const themeColor = config?.themeColor ?? '#1e40af';
    applyM3Theme(themeColor, colorMode);

    window.addEventListener('online', this.handleOnline);
    window.addEventListener('offline', this.handleOffline);
    window.addEventListener('hashchange', this.handleHashChange);

    this.pwaManager.onInstallAvailabilityChange((canInstall) => {
      this.setState({ canInstallPwa: canInstall });
    });

    this.pwaManager.registerFileLaunchHandler((jsonText) => {
      try {
        const raw = JSON.parse(jsonText) as { type?: unknown };
        if (raw && typeof raw === 'object' && raw.type === 'closure') {
          const closurePayload = parseClosureShareInput(jsonText);
          this.setState({ pendingClosureImport: closurePayload });
          return;
        }
        const payload = parseJson(jsonText);
        this.setState({ pendingImport: payload });
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Arquivo inválido.';
        this.showToast(message, 'error');
      }
    });

    this.setState({
      ready: true,
      config,
      products,
      sales,
      sessions,
      consolidatedClosures,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });

    this.checkUrlImportHash();
  }

  /**
   * Detaches global window listeners and pending timers registered during `init()`.
   */
  destroy(): void {
    if (this.toastTimer !== undefined) {
      window.clearTimeout(this.toastTimer);
      this.toastTimer = undefined;
    }
    window.removeEventListener('online', this.handleOnline);
    window.removeEventListener('offline', this.handleOffline);
    window.removeEventListener('hashchange', this.handleHashChange);
  }

  private checkUrlImportHash(): void {
    const hash = window.location.hash;
    if (!hash) {
      return;
    }

    if (hash.includes(CLOSURE_HASH_KEY)) {
      try {
        const closurePayload = parseClosureShareInput(hash);
        this.setState({ pendingClosureImport: closurePayload });
        history.replaceState(history.state, '', window.location.pathname + window.location.search);
      } catch (err) {
        const message = err instanceof Error ? err.message : 'Link de fechamento inválido.';
        this.showToast(message, 'error');
      }
      return;
    }

    if (!hash.includes('import=')) {
      return;
    }
    try {
      const payload = parseShareInput(hash);
      this.setState({ pendingImport: payload });
      history.replaceState(history.state, '', window.location.pathname + window.location.search);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Link de importação inválido.';
      this.showToast(message, 'error');
    }
  }

  async promptInstallPwa(): Promise<void> {
    const result = await this.pwaManager.promptInstall();
    if (result === 'accepted') {
      this.showToast('Aplicativo instalado com sucesso!', 'success');
    }
  }

  async toggleColorMode(): Promise<void> {
    const currentConfig = this.state.config;
    const currentMode: ColorSchemeMode =
      currentConfig?.colorMode ??
      (document.documentElement.dataset.colorMode === 'dark' ? 'dark' : 'light');
    const nextMode: ColorSchemeMode = currentMode === 'light' ? 'dark' : 'light';
    const themeColor = currentConfig?.themeColor ?? '#1e40af';

    applyM3Theme(themeColor, nextMode);

    if (currentConfig) {
      const updated: AppConfig = { ...currentConfig, colorMode: nextMode };
      await this.repository.saveConfig(updated);
      this.setState({
        config: updated,
        isMemoryFallback: this.repository.isUsingMemoryFallback(),
      });
    }
  }

  setSelectedCategory(category: string): void {
    this.setState({ selectedCategory: category });
  }

  addProductToCart(product: Product): void {
    if (product.soldOut) {
      return;
    }
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(25);
    }
    const nextCart = addItem(this.state.cart, product);
    this.setState({ cart: nextCart });
  }

  decrementProductFromCart(productId: string): void {
    const nextCart = decrementItem(this.state.cart, productId);
    this.setState({ cart: nextCart });
  }

  clearCurrentCart(): void {
    this.setState({ cart: clearCart() });
  }

  getCartTotals(): { totalCents: number; totalItems: number } {
    return {
      totalCents: calculateCartTotalCents(this.state.cart),
      totalItems: calculateTotalItems(this.state.cart),
    };
  }

  getActiveSession(): CashRegisterSession | undefined {
    return findActiveCashSession(this.state.sessions);
  }

  async openCashSession(input: {
    openingCashCents: number;
    label?: string;
    operatorName?: string;
  }): Promise<{ ok: boolean; error?: string; session?: CashRegisterSession }> {
    if (this.getActiveSession()) {
      return { ok: false, error: 'Já existe um caixa aberto.' };
    }

    const validation = validateOpenSessionInput(input);
    if (!validation.valid) {
      return { ok: false, error: validation.errors[0] };
    }

    const session = buildOpenCashSession({
      id: generateId('caixa'),
      openingCashCents: validation.data.openingCashCents,
      label: validation.data.label,
      operatorName: validation.data.operatorName,
    });

    await this.repository.saveSession(session);
    const sessions = await this.repository.getSessions();

    this.setState({
      sessions,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(
      `Caixa aberto • Saldo inicial: ${formatCentsToBRL(session.openingCashCents)}`,
      'success',
    );
    return { ok: true, session };
  }

  async closeCashSession(input: {
    countedCashCents: number;
    closingNotes?: string;
  }): Promise<{ ok: boolean; error?: string; session?: CashRegisterSession }> {
    const active = this.getActiveSession();
    if (!active) {
      return { ok: false, error: 'Nenhum caixa aberto no momento.' };
    }

    const validation = validateCloseSessionInput(input);
    if (!validation.valid) {
      return { ok: false, error: validation.errors[0] };
    }

    const closed = buildClosedCashSession(active, this.state.sales, validation.data);
    await this.repository.saveSession(closed);
    const sessions = await this.repository.getSessions();

    this.setState({
      sessions,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });

    const diffInfo = formatCashDifferenceLabel(closed.closing?.cashDifferenceCents ?? 0);
    this.showToast(`Caixa fechado • ${diffInfo.label}`, 'success');
    return { ok: true, session: closed };
  }

  async deleteClosedSession(
    sessionId: string,
    pinInput?: string,
  ): Promise<{ ok: boolean; error?: string }> {
    const requiredPin = this.state.config?.adminPin;
    if (requiredPin && pinInput !== requiredPin) {
      return { ok: false, error: 'PIN incorreto.' };
    }

    const target = this.state.sessions.find((session) => session.id === sessionId);
    if (!target) {
      return { ok: false, error: 'Registro de fechamento não encontrado.' };
    }
    if (target.status === 'open') {
      return { ok: false, error: 'Feche o caixa antes de remover o registro.' };
    }

    await this.repository.deleteSession(sessionId);
    const sessions = await this.repository.getSessions();

    this.setState({
      sessions,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Registro de fechamento removido.', 'info');
    return { ok: true };
  }

  async checkoutSale(
    paymentMethod: PaymentMethod,
    amountPaidCents?: number,
    debtorName?: string,
  ): Promise<boolean> {
    if (this.state.cart.length === 0) {
      return false;
    }

    const activeSession = this.getActiveSession();
    if (!activeSession) {
      this.showToast('Abra o caixa antes de registrar vendas.', 'error');
      return false;
    }

    const enabledMethods = resolveEnabledPaymentMethods(this.state.config);
    if (!enabledMethods.includes(paymentMethod)) {
      this.showToast('Meio de pagamento desabilitado nas configurações.', 'error');
      return false;
    }

    const totalCents = calculateCartTotalCents(this.state.cart);
    let changeCents: number | undefined;
    let normalizedDebtorName: string | undefined;

    if (paymentMethod === 'cash') {
      const paid = amountPaidCents ?? totalCents;
      const calc = calculateChangeCents(totalCents, paid);
      if (!calc.sufficient) {
        this.showToast(`Faltam ${formatCentsToBRL(calc.missingCents)} para concluir.`, 'error');
        return false;
      }
      changeCents = calc.changeCents;
    } else if (paymentMethod === 'fiado') {
      const trimmed = debtorName?.trim() ?? '';
      if (!trimmed) {
        this.showToast('Informe o nome de quem ficou devendo.', 'error');
        return false;
      }
      normalizedDebtorName = trimmed;
    }

    const sale: Sale = {
      id: generateId('sale'),
      timestamp: Date.now(),
      items: this.state.cart.map((item) => ({ ...item })),
      totalCents,
      paymentMethod,
      sessionId: activeSession.id,
      ...(paymentMethod === 'cash' ? { amountPaidCents: amountPaidCents ?? totalCents, changeCents } : {}),
      ...(normalizedDebtorName ? { debtorName: normalizedDebtorName } : {}),
    };

    await this.repository.addSale(sale);
    const sales = await this.repository.getSales();

    this.setState({
      sales,
      cart: clearCart(),
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });

    const changeSuffix =
      paymentMethod === 'cash' && changeCents && changeCents > 0
        ? ` • Troco: ${formatCentsToBRL(changeCents)}`
        : '';
    const fiadoSuffix = normalizedDebtorName ? ` • Fiado: ${normalizedDebtorName}` : '';
    this.showToast(
      `Venda registrada (${formatCentsToBRL(totalCents)})${changeSuffix}${fiadoSuffix}`,
      'success',
    );
    return true;
  }

  async settleFiadoDebt(
    debtorName: string,
    saleIds: readonly string[],
    paymentMethod: SettledPaymentMethod,
    amountPaidCents?: number,
    amountToSettleCents?: number,
  ): Promise<boolean> {
    const targetIdSet = new Set(saleIds);
    const targets = this.state.sales.filter(
      (sale) => targetIdSet.has(sale.id) && getSaleRemainingFiadoCents(sale) > 0,
    );
    if (targets.length === 0) {
      return false;
    }

    const totalOpenCents = targets.reduce((sum, sale) => sum + getSaleRemainingFiadoCents(sale), 0);
    const toSettleCents =
      amountToSettleCents === undefined ? totalOpenCents : Math.trunc(amountToSettleCents);

    if (toSettleCents <= 0 || toSettleCents > totalOpenCents) {
      this.showToast(
        `Informe um valor entre R$ 0,01 e ${formatCentsToBRL(totalOpenCents)}.`,
        'error',
      );
      return false;
    }

    let changeCents = 0;

    if (paymentMethod === 'cash') {
      const paid = amountPaidCents ?? toSettleCents;
      const calc = calculateChangeCents(toSettleCents, paid);
      if (!calc.sufficient) {
        this.showToast(`Faltam ${formatCentsToBRL(calc.missingCents)} para receber.`, 'error');
        return false;
      }
      changeCents = calc.changeCents;
    }

    const activeSessionId = this.getActiveSession()?.id;
    const updatedSales = settleFiadoSales(
      this.state.sales,
      saleIds,
      paymentMethod,
      amountPaidCents,
      toSettleCents,
      Date.now(),
      activeSessionId,
    );
    await this.repository.updateSales(updatedSales);
    const sales = await this.repository.getSales();

    this.setState({
      sales,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });

    const changeSuffix =
      paymentMethod === 'cash' && changeCents > 0
        ? ` • Troco: ${formatCentsToBRL(changeCents)}`
        : '';
    const remainingCents = totalOpenCents - toSettleCents;

    if (remainingCents === 0) {
      this.showToast(
        `Fiado de ${debtorName} quitado em ${PAYMENT_METHOD_LABELS[paymentMethod]} (${formatCentsToBRL(toSettleCents)})${changeSuffix}`,
        'success',
      );
    } else {
      this.showToast(
        `Abatido ${formatCentsToBRL(toSettleCents)} do fiado de ${debtorName} • Restam ${formatCentsToBRL(remainingCents)}${changeSuffix}`,
        'success',
      );
    }
    return true;
  }

  async loadSampleEvent(): Promise<void> {
    const { config, products } = createSampleEvent();
    const colorMode = this.state.config?.colorMode ?? config.colorMode;
    const nextConfig: AppConfig = { ...config, colorMode };

    await this.repository.saveConfig(nextConfig);
    await this.repository.replaceAllProducts(products);
    applyM3Theme(nextConfig.themeColor, nextConfig.colorMode);

    this.setState({
      config: nextConfig,
      products,
      cart: clearCart(),
      selectedCategory: ALL_CATEGORY,
      adminUnlocked: false,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Evento de exemplo carregado!', 'success');
  }

  async completeOnboarding(
    configInput: Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>,
    initialProducts: Array<Omit<Product, 'id' | 'order'>>,
  ): Promise<string[]> {
    const configValidation = validateAppConfigInput(configInput);
    if (!configValidation.valid) {
      return configValidation.errors;
    }

    const colorMode = this.state.config?.colorMode ?? 'light';
    const nextConfig: AppConfig = {
      id: 'default',
      initialized: true,
      colorMode,
      ...configValidation.data,
    };

    const products: Product[] = [];
    for (let i = 0; i < initialProducts.length; i++) {
      const prodValidation = validateProductInput(initialProducts[i]);
      if (!prodValidation.valid) {
        return prodValidation.errors;
      }
      products.push({
        id: generateId('prod'),
        name: prodValidation.data.name,
        priceCents: prodValidation.data.priceCents,
        category: prodValidation.data.category,
        emoji: prodValidation.data.emoji,
        soldOut: prodValidation.data.soldOut,
        order: i,
      });
    }

    await this.repository.saveConfig(nextConfig);
    await this.repository.replaceAllProducts(products);
    applyM3Theme(nextConfig.themeColor, nextConfig.colorMode);

    this.setState({
      config: nextConfig,
      products,
      cart: clearCart(),
      selectedCategory: ALL_CATEGORY,
      adminUnlocked: false,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Quermesse configurada com sucesso!', 'success');
    return [];
  }

  async applyImportedPayload(payload: SharePayload): Promise<void> {
    const colorMode = this.state.config?.colorMode ?? 'light';
    const nextConfig: AppConfig = {
      id: 'default',
      initialized: true,
      colorMode,
      ...payload.config,
    };

    const sortedProducts = [...payload.products]
      .sort((a, b) => a.order - b.order)
      .map((p, idx) => ({ ...p, order: idx }));

    await this.repository.saveConfig(nextConfig);
    await this.repository.replaceAllProducts(sortedProducts);
    applyM3Theme(nextConfig.themeColor, nextConfig.colorMode);

    this.setState({
      config: nextConfig,
      products: sortedProducts,
      cart: clearCart(),
      selectedCategory: ALL_CATEGORY,
      pendingImport: null,
      adminUnlocked: false,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(`Evento "${nextConfig.eventName}" importado!`, 'success');
  }

  async confirmPendingImport(): Promise<void> {
    if (!this.state.pendingImport) {
      return;
    }
    await this.applyImportedPayload(this.state.pendingImport);
  }

  cancelPendingImport(): void {
    this.setState({ pendingImport: null });
  }

  parseImportText(raw: string): SharePayload {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{')) {
      return parseJson(trimmed);
    }
    return parseShareInput(trimmed);
  }

  unlockAdmin(pinInput: string): boolean {
    const requiredPin = this.state.config?.adminPin;
    if (!requiredPin || pinInput === requiredPin) {
      this.setState({ adminUnlocked: true });
      return true;
    }
    return false;
  }

  lockAdmin(): void {
    this.setState({ adminUnlocked: false });
  }

  async toggleProductSoldOut(productId: string): Promise<void> {
    const target = this.state.products.find((p) => p.id === productId);
    if (!target) {
      return;
    }
    const updated: Product = { ...target, soldOut: !target.soldOut };
    await this.repository.saveProduct(updated);
    const products = await this.repository.getProducts();

    // Remove soldOut item from active cart if marked sold out
    const cart = updated.soldOut
      ? this.state.cart.filter((item) => item.productId !== productId)
      : this.state.cart;

    this.setState({
      products,
      cart,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(
      updated.soldOut ? `${updated.name} marcado como esgotado.` : `${updated.name} disponível.`,
      'info',
    );
  }

  async saveProduct(input: Partial<Product>): Promise<string[]> {
    const validation = validateProductInput(input);
    if (!validation.valid) {
      return validation.errors;
    }

    const existing = validation.data.id
      ? this.state.products.find((p) => p.id === validation.data.id)
      : undefined;

    const nextOrder = existing?.order ?? this.state.products.length;
    const product: Product = {
      id: existing?.id ?? generateId('prod'),
      name: validation.data.name,
      priceCents: validation.data.priceCents,
      category: validation.data.category,
      emoji: validation.data.emoji,
      soldOut: validation.data.soldOut,
      order: validation.data.order ?? nextOrder,
    };

    await this.repository.saveProduct(product);
    const products = await this.repository.getProducts();

    // Also add category to config.categories if new
    if (this.state.config && !this.state.config.categories.includes(product.category)) {
      const updatedConfig: AppConfig = {
        ...this.state.config,
        categories: [...this.state.config.categories, product.category],
      };
      await this.repository.saveConfig(updatedConfig);
      this.setState({ config: updatedConfig });
    }

    this.setState({
      products,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(existing ? 'Produto atualizado!' : 'Produto adicionado!', 'success');
    return [];
  }

  async removeProduct(productId: string): Promise<void> {
    await this.repository.deleteProduct(productId);
    const products = await this.repository.getProducts();
    const cart = this.state.cart.filter((item) => item.productId !== productId);
    this.setState({
      products,
      cart,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Produto removido.', 'info');
  }

  async updateEventConfig(
    input: Omit<AppConfig, 'id' | 'initialized' | 'colorMode'>,
  ): Promise<string[]> {
    const validation = validateAppConfigInput(input);
    if (!validation.valid) {
      return validation.errors;
    }

    const colorMode = this.state.config?.colorMode ?? 'light';
    const nextConfig: AppConfig = {
      id: 'default',
      initialized: true,
      colorMode,
      ...validation.data,
    };

    await this.repository.saveConfig(nextConfig);
    applyM3Theme(nextConfig.themeColor, nextConfig.colorMode);

    this.setState({
      config: nextConfig,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Configurações do evento salvas!', 'success');
    return [];
  }

  async deleteSale(saleId: string, pinInput?: string): Promise<{ ok: boolean; error?: string }> {
    const targetSale = this.state.sales.find((sale) => sale.id === saleId);
    if (targetSale?.sessionId) {
      const parentSession = this.state.sessions.find((s) => s.id === targetSale.sessionId);
      if (parentSession?.status === 'closed') {
        return { ok: false, error: 'Não é possível remover vendas de um caixa já fechado.' };
      }
    }

    const requiredPin = this.state.config?.adminPin;
    if (requiredPin && pinInput !== requiredPin) {
      return { ok: false, error: 'PIN incorreto.' };
    }

    await this.repository.deleteSale(saleId);
    const sales = await this.repository.getSales();

    this.setState({
      sales,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Venda removida do histórico.', 'info');
    return { ok: true };
  }

  async clearAllSales(pinInput?: string): Promise<{ ok: boolean; error?: string }> {
    const requiredPin = this.state.config?.adminPin;
    if (requiredPin && pinInput !== requiredPin) {
      return { ok: false, error: 'PIN incorreto.' };
    }

    await this.repository.clearSales();
    this.setState({
      sales: [],
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Vendas zeradas.', 'info');
    return { ok: true };
  }

  async startNewEvent(options: {
    eventName: string;
    keepProducts: boolean;
    resetSoldOut?: boolean;
  }): Promise<{ ok: boolean; error?: string }> {
    const trimmedName = options.eventName.trim();
    if (!trimmedName) {
      return { ok: false, error: 'Informe o nome do novo evento.' };
    }
    if (!this.state.config) {
      return { ok: false, error: 'Configuração atual não encontrada.' };
    }

    const nextConfig: AppConfig = {
      ...this.state.config,
      eventName: trimmedName,
    };
    const nextProducts: Product[] = options.keepProducts
      ? this.state.products.map((product) => ({
          ...product,
          soldOut: options.resetSoldOut === false ? product.soldOut : false,
        }))
      : [];

    await this.repository.saveConfig(nextConfig);
    await this.repository.replaceAllProducts(nextProducts);
    await this.repository.clearSales();
    await this.repository.clearSessions();
    await this.repository.clearConsolidatedClosures();

    this.setState({
      config: nextConfig,
      products: nextProducts,
      sales: [],
      sessions: [],
      consolidatedClosures: [],
      cart: clearCart(),
      selectedCategory: ALL_CATEGORY,
      pendingImport: null,
      pendingClosureImport: null,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(`Novo evento "${trimmedName}" iniciado!`, 'success');
    return { ok: true };
  }

  async resetAll(): Promise<void> {
    await this.repository.resetAllData();
    applyM3Theme('#1e40af', 'light');
    this.setState({
      config: undefined,
      products: [],
      sales: [],
      sessions: [],
      consolidatedClosures: [],
      cart: [],
      selectedCategory: ALL_CATEGORY,
      pendingImport: null,
      pendingClosureImport: null,
      adminUnlocked: false,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Todos os dados locais foram apagados.', 'info');
  }

  parseClosureInput(raw: string): ClosureSharePayload {
    return parseClosureShareInput(raw);
  }

  async importClosurePayload(
    payload: ClosureSharePayload,
    source: 'local' | 'imported' = 'imported',
  ): Promise<{ ok: boolean; duplicate?: boolean; error?: string }> {
    const title =
      payload.session.label || payload.session.operatorName || 'Este fechamento';
    const exists = this.state.consolidatedClosures.some(
      (entry) => entry.id === payload.session.id,
    );
    if (exists) {
      this.showToast(`"${title}" já foi incluído na consolidação.`, 'info');
      return { ok: false, duplicate: true };
    }

    const entry = closurePayloadToEntry(payload, source);
    await this.repository.saveConsolidatedClosure(entry);
    const consolidatedClosures = await this.repository.getConsolidatedClosures();

    this.setState({
      consolidatedClosures,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(`Fechamento "${title}" somado à consolidação!`, 'success');
    return { ok: true };
  }

  async confirmPendingClosureImport(): Promise<boolean> {
    const payload = this.state.pendingClosureImport;
    if (!payload) {
      return false;
    }
    this.setState({ pendingClosureImport: null });
    const result = await this.importClosurePayload(payload, 'imported');
    return result.ok;
  }

  cancelPendingClosureImport(): void {
    this.setState({ pendingClosureImport: null });
  }

  async includeLocalClosedSession(
    sessionId: string,
  ): Promise<{ ok: boolean; duplicate?: boolean; error?: string }> {
    const config = this.state.config;
    const session = this.state.sessions.find((s) => s.id === sessionId);
    if (!config || !session || session.status !== 'closed' || !session.closing) {
      return { ok: false, error: 'Fechamento local inválido.' };
    }
    const payload = createClosureSharePayload(config, session);
    return this.importClosurePayload(payload, 'local');
  }

  async includeAllLocalClosedSessions(): Promise<number> {
    const config = this.state.config;
    if (!config) {
      return 0;
    }
    const existingIds = new Set(this.state.consolidatedClosures.map((entry) => entry.id));
    const missing = this.state.sessions.filter(
      (session) => session.status === 'closed' && session.closing && !existingIds.has(session.id),
    );
    if (missing.length === 0) {
      this.showToast('Todos os fechamentos deste aparelho já foram incluídos.', 'info');
      return 0;
    }

    for (const session of missing) {
      const payload = createClosureSharePayload(config, session);
      await this.repository.saveConsolidatedClosure(closurePayloadToEntry(payload, 'local'));
    }

    const consolidatedClosures = await this.repository.getConsolidatedClosures();
    this.setState({
      consolidatedClosures,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast(
      missing.length === 1
        ? '1 fechamento deste aparelho incluído!'
        : `${missing.length} fechamentos deste aparelho incluídos!`,
      'success',
    );
    return missing.length;
  }

  async removeConsolidatedClosure(id: string): Promise<void> {
    await this.repository.deleteConsolidatedClosure(id);
    const consolidatedClosures = await this.repository.getConsolidatedClosures();
    this.setState({
      consolidatedClosures,
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Fechamento removido da consolidação.', 'info');
  }

  async clearConsolidatedClosures(): Promise<void> {
    await this.repository.clearConsolidatedClosures();
    this.setState({
      consolidatedClosures: [],
      isMemoryFallback: this.repository.isUsingMemoryFallback(),
    });
    this.showToast('Consolidação limpa.', 'info');
  }

  exportClosureJson(session: CashRegisterSession): void {
    if (!this.state.config || session.status !== 'closed' || !session.closing) {
      return;
    }
    const filename = exportClosureJsonFile(this.state.config, session);
    this.showToast(`Arquivo ${filename} exportado!`, 'success');
  }

  async copyShareLink(): Promise<boolean> {
    if (!this.state.config) {
      return false;
    }
    const payload = createSharePayload(this.state.config, this.state.products, false);
    const baseUrl = getAppBaseUrl();
    const url = buildShareUrl(payload, baseUrl);
    try {
      await navigator.clipboard.writeText(url);
      this.showToast('Link de importação copiado! (Sem logo para manter curto)', 'success');
      return true;
    } catch {
      this.showToast('Não foi possível copiar automaticamente. Use Exportar .json.', 'error');
      return false;
    }
  }

  exportJson(): void {
    if (!this.state.config) {
      return;
    }
    const filename = exportJsonFile(this.state.config, this.state.products);
    this.showToast(`Arquivo ${filename} exportado!`, 'success');
  }
}
