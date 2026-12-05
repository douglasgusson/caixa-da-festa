import { getItemQuantity } from '../../domain/cart';
import { formatCentsToBRL } from '../../domain/currency';
import type { Product } from '../../domain/types';
import { escapeHtml, type UIController, type UIState } from '../store/ui-controller';

const ALL_CATEGORY = 'Todos';

let clearConfirmTimer: number | undefined;

/**
 * Renders the one-handed portrait POS view with product grid and thumb-zone controls.
 */
export function renderPosView(
  container: HTMLElement,
  state: UIState,
  controller: UIController,
  onOpenPayment: () => void,
  onOpenCashSession: () => void,
): void {
  if (clearConfirmTimer !== undefined) {
    window.clearTimeout(clearConfirmTimer);
    clearConfirmTimer = undefined;
  }
  const activeSession = controller.getActiveSession();
  const categories = [ALL_CATEGORY, ...(state.config?.categories ?? [])];
  const activeCategory = categories.includes(state.selectedCategory)
    ? state.selectedCategory
    : ALL_CATEGORY;

  const filteredProducts =
    activeCategory === ALL_CATEGORY
      ? state.products
      : state.products.filter((product) => product.category === activeCategory);

  const { totalCents, totalItems } = controller.getCartTotals();

  const productCards =
    filteredProducts.length === 0
      ? `<div class="col-span-full flex flex-col items-center justify-center rounded-3xl bg-surface-container-low px-4 py-12 text-center">
          <span class="material-symbols-outlined mb-2 text-4xl text-on-surface-variant">inventory_2</span>
          <p class="text-sm font-medium text-on-surface-variant">
            Nenhum item nesta categoria.
          </p>
        </div>`
      : filteredProducts
          .map((product: Product) => {
            const qty = getItemQuantity(state.cart, product.id);
            const soldOut = product.soldOut;

            return `
              <div class="relative flex flex-col">
                <button
                  type="button"
                  data-add-product="${escapeHtml(product.id)}"
                  ${soldOut ? 'disabled aria-disabled="true"' : ''}
                  class="group relative flex min-h-[124px] w-full flex-col justify-between rounded-2xl border p-3 text-left transition-transform active:scale-[0.97] ${
                    soldOut
                      ? 'cursor-not-allowed border-outline-variant/60 bg-surface-container opacity-50'
                      : qty > 0
                        ? 'border-primary bg-primary-container/35 shadow-sm'
                        : 'border-outline-variant bg-surface-container-low hover:bg-surface-container'
                  }"
                >
                  <div class="flex w-full items-start justify-between gap-1">
                    <span class="text-2xl leading-none">${escapeHtml(product.emoji || '🛍️')}</span>
                    ${
                      soldOut
                        ? `<span class="rounded-full bg-error-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-error-container">
                            Esgotado
                          </span>`
                        : qty > 0
                          ? `<span class="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary shadow-sm">
                              ${qty}
                            </span>`
                          : ''
                    }
                  </div>
                  <div class="mt-2">
                    <p class="line-clamp-2 text-sm font-semibold leading-tight text-on-surface">
                      ${escapeHtml(product.name)}
                    </p>
                    <p class="mt-1 text-base font-bold text-primary">
                      ${formatCentsToBRL(product.priceCents)}
                    </p>
                  </div>
                </button>
                ${
                  !soldOut && qty > 0
                    ? `<button
                        type="button"
                        data-dec-product="${escapeHtml(product.id)}"
                        aria-label="Remover uma unidade de ${escapeHtml(product.name)}"
                        class="absolute -bottom-2 -right-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-surface-container-highest text-on-surface shadow-md active:scale-95"
                      >
                        <span class="material-symbols-outlined text-[18px]">remove</span>
                      </button>`
                    : ''
                }
              </div>
            `;
          })
          .join('');

  const categoryChips = categories
    .map((category) => {
      const isActive = category === activeCategory;
      return `
        <button
          type="button"
          data-category="${escapeHtml(category)}"
          class="shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
            isActive
              ? 'bg-primary text-on-primary shadow-sm'
              : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
          }"
        >
          ${escapeHtml(category)}
        </button>
      `;
    })
    .join('');

  const closedBannerHtml = !activeSession
    ? `
      <div class="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-outline-variant/60 bg-surface-container-low px-3.5 py-2.5">
        <div class="flex min-w-0 items-center gap-2.5">
          <span class="material-symbols-outlined shrink-0 text-[22px] text-primary">lock</span>
          <div class="min-w-0">
            <p class="text-xs font-bold text-on-surface">Caixa fechado</p>
            <p class="text-[11px] text-on-surface-variant">
              Defina o saldo inicial em dinheiro para começar a registrar vendas.
            </p>
          </div>
        </div>
        <md-filled-tonal-button id="pos-open-cash-btn" class="shrink-0">
          Abrir Caixa
        </md-filled-tonal-button>
      </div>
    `
    : '';

  container.innerHTML = `
    <div class="flex flex-col pb-36">
      ${closedBannerHtml}
      <div class="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
        ${productCards}
      </div>
    </div>

    <!-- Thumb-zone bottom dock anchored at bottom of viewport -->
    <div
      class="fixed bottom-0 left-0 right-0 z-20 border-t border-outline-variant/60 bg-surface-container/95 backdrop-blur-md"
    >
      <div class="mx-auto max-w-6xl px-3 pt-2 pb-[calc(10px+env(safe-area-inset-bottom,0px))] sm:px-5">
        <div class="no-scrollbar mb-2 flex gap-2 overflow-x-auto pb-0.5">
          ${categoryChips}
        </div>

        <div class="flex items-center justify-between gap-2 rounded-2xl bg-surface-container-highest px-3 py-2 shadow-sm">
          <div class="flex min-w-0 items-center gap-2">
            ${
              totalItems > 0
                ? `<button
                    type="button"
                    id="pos-clear-cart-btn"
                    aria-label="Limpar carrinho"
                    class="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant active:scale-95"
                  >
                    <span class="material-symbols-outlined text-[20px]">delete_sweep</span>
                  </button>`
                : `<span class="material-symbols-outlined text-on-surface-variant">shopping_basket</span>`
            }
            <div class="min-w-0">
              <p class="text-[11px] font-medium text-on-surface-variant">
                ${totalItems === 0 ? 'Carrinho vazio' : `${totalItems} ${totalItems === 1 ? 'item' : 'itens'}`}
              </p>
              <p class="truncate text-base font-bold text-on-surface">
                ${formatCentsToBRL(totalCents)}
              </p>
            </div>
          </div>

          <md-filled-button id="pos-checkout-btn" ${totalItems === 0 ? 'disabled' : ''}>
            <span slot="icon" class="material-symbols-outlined text-[18px]">point_of_sale</span>
            Cobrar
          </md-filled-button>
        </div>
      </div>
    </div>
  `;

  container.querySelectorAll<HTMLButtonElement>('[data-add-product]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const id = btn.dataset.addProduct;
      const product = state.products.find((p) => p.id === id);
      if (product) {
        controller.addProductToCart(product);
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-dec-product]').forEach((btn) => {
    btn.addEventListener('click', (event) => {
      event.stopPropagation();
      const id = btn.dataset.decProduct;
      if (id) {
        controller.decrementProductFromCart(id);
      }
    });
  });

  container.querySelectorAll<HTMLButtonElement>('[data-category]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const category = btn.dataset.category;
      if (category) {
        controller.setSelectedCategory(category);
      }
    });
  });

  const clearCartBtn = container.querySelector<HTMLButtonElement>('#pos-clear-cart-btn');
  if (clearCartBtn) {
    let armed = false;

    const resetClearButton = (): void => {
      armed = false;
      if (clearConfirmTimer !== undefined) {
        window.clearTimeout(clearConfirmTimer);
        clearConfirmTimer = undefined;
      }
      clearCartBtn.className =
        'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant transition-all active:scale-95';
      clearCartBtn.setAttribute('aria-label', 'Limpar carrinho');
      clearCartBtn.innerHTML =
        '<span class="material-symbols-outlined text-[20px]">delete_sweep</span>';
    };

    clearCartBtn.addEventListener('click', () => {
      if (!armed) {
        armed = true;
        clearCartBtn.className =
          'flex h-9 shrink-0 items-center gap-1 rounded-full bg-error-container px-2.5 text-xs font-bold text-on-error-container transition-all active:scale-95';
        clearCartBtn.setAttribute('aria-label', 'Confirmar limpar carrinho');
        clearCartBtn.innerHTML =
          '<span class="material-symbols-outlined text-[18px]">delete_forever</span><span>Limpar?</span>';
        clearConfirmTimer = window.setTimeout(resetClearButton, 3000);
        return;
      }

      if (clearConfirmTimer !== undefined) {
        window.clearTimeout(clearConfirmTimer);
        clearConfirmTimer = undefined;
      }
      controller.clearCurrentCart();
    });
  }

  container.querySelector<HTMLElement>('#pos-open-cash-btn')?.addEventListener('click', () => {
    onOpenCashSession();
  });

  container.querySelector<HTMLElement>('#pos-checkout-btn')?.addEventListener('click', () => {
    if (totalItems > 0) {
      if (!controller.getActiveSession()) {
        onOpenCashSession();
        return;
      }
      onOpenPayment();
    }
  });
}
