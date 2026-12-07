import { useEffect, useState } from 'react';
import { getItemQuantity } from '../../../domain/cart';
import { getActiveSession } from '../../../domain/cash-session';
import { formatCentsToBRL } from '../../../domain/currency';
import { Button } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';
import { OpenCashDialog } from '../closing/OpenCashDialog';
import { PaymentDialog } from './PaymentDialog';

const ALL_CATEGORY = 'Todos';

type PosModal = null | 'open-cash' | 'payment';

/**
 * One-handed portrait/landscape POS view with product grid, category chips,
 * thumb-zone cart dock, 2-tap clear confirmation, and open-session chaining.
 */
export function PosView() {
  const controller = useController();
  const state = useAppState();

  const [clearArmed, setClearArmed] = useState(false);
  const [activeModal, setActiveModal] = useState<PosModal>(null);
  const [openThenPay, setOpenThenPay] = useState(false);

  const activeSession = getActiveSession(state.sessions);
  const categories = [ALL_CATEGORY, ...(state.config?.categories ?? [])];
  const activeCategory = categories.includes(state.selectedCategory)
    ? state.selectedCategory
    : ALL_CATEGORY;

  const filteredProducts =
    activeCategory === ALL_CATEGORY
      ? state.products
      : state.products.filter((product) => product.category === activeCategory);

  const { totalCents, totalItems } = controller.getCartTotals();

  useEffect(() => {
    if (!clearArmed) {
      return;
    }
    const timer = window.setTimeout(() => {
      setClearArmed(false);
    }, 3000);
    return () => window.clearTimeout(timer);
  }, [clearArmed]);

  useEffect(() => {
    if (totalItems === 0 && clearArmed) {
      setClearArmed(false);
    }
  }, [totalItems, clearArmed]);

  const handleCheckoutClick = (): void => {
    if (totalItems === 0) {
      return;
    }
    if (!activeSession) {
      setOpenThenPay(true);
      setActiveModal('open-cash');
      return;
    }
    setActiveModal('payment');
  };

  return (
    <>
      <div className="flex flex-col pb-36">
        {!activeSession ? (
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2.5 rounded-2xl border border-outline-variant/60 bg-surface-container-low px-3.5 py-2.5">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="material-symbols-outlined shrink-0 text-[22px] text-primary">
                lock
              </span>
              <div className="min-w-0">
                <p className="text-xs font-bold text-on-surface">Caixa fechado</p>
                <p className="text-[11px] text-on-surface-variant">
                  Defina o saldo inicial em dinheiro para começar a registrar vendas.
                </p>
              </div>
            </div>
            <Button
              variant="tonal"
              className="shrink-0"
              onClick={() => {
                setOpenThenPay(false);
                setActiveModal('open-cash');
              }}
            >
              Abrir Caixa
            </Button>
          </div>
        ) : null}

        {filteredProducts.length === 0 ? (
          <div className="flex flex-col items-center justify-center rounded-3xl bg-surface-container-low px-4 py-12 text-center">
            <span className="material-symbols-outlined mb-2 text-4xl text-on-surface-variant">
              inventory_2
            </span>
            <p className="text-sm font-medium text-on-surface-variant">
              Nenhum item nesta categoria.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
            {filteredProducts.map((product) => {
              const qty = getItemQuantity(state.cart, product.id);
              const soldOut = product.soldOut;

              return (
                <div key={product.id} className="relative flex flex-col">
                  <button
                    type="button"
                    disabled={soldOut}
                    aria-disabled={soldOut}
                    onClick={() => controller.addProductToCart(product)}
                    className={`group relative flex min-h-[124px] w-full flex-col justify-between rounded-2xl border p-3 text-left transition-transform active:scale-[0.97] ${
                      soldOut
                        ? 'cursor-not-allowed border-outline-variant/60 bg-surface-container opacity-50'
                        : qty > 0
                          ? 'border-primary bg-primary-container/35 shadow-sm'
                          : 'border-outline-variant bg-surface-container-low hover:bg-surface-container'
                    }`}
                  >
                    <div className="flex w-full items-start justify-between gap-1">
                      <span className="text-2xl leading-none">{product.emoji || '🛍️'}</span>
                      {soldOut ? (
                        <span className="rounded-full bg-error-container px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide text-on-error-container">
                          Esgotado
                        </span>
                      ) : qty > 0 ? (
                        <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-bold text-on-primary shadow-sm">
                          {qty}
                        </span>
                      ) : null}
                    </div>
                    <div className="mt-2">
                      <p className="line-clamp-2 text-sm font-semibold leading-tight text-on-surface">
                        {product.name}
                      </p>
                      <p className="mt-1 text-base font-bold text-primary">
                        {formatCentsToBRL(product.priceCents)}
                      </p>
                    </div>
                  </button>

                  {!soldOut && qty > 0 ? (
                    <button
                      type="button"
                      aria-label={`Remover uma unidade de ${product.name}`}
                      onClick={(event) => {
                        event.stopPropagation();
                        controller.decrementProductFromCart(product.id);
                      }}
                      className="absolute -bottom-2 -right-1 z-10 flex h-8 w-8 items-center justify-center rounded-full border border-outline-variant bg-surface-container-highest text-on-surface shadow-md active:scale-95"
                    >
                      <span className="material-symbols-outlined text-[18px]">remove</span>
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Thumb-zone bottom dock anchored at bottom of viewport */}
      <div className="fixed bottom-0 left-0 right-0 z-20 border-t border-outline-variant/60 bg-surface-container/95 backdrop-blur-md">
        <div className="mx-auto max-w-6xl px-3 pt-2 pb-[calc(10px+env(safe-area-inset-bottom,0px))] sm:px-5">
          <div className="no-scrollbar mb-2 flex gap-2 overflow-x-auto pb-0.5">
            {categories.map((category) => {
              const isActive = category === activeCategory;
              return (
                <button
                  key={category}
                  type="button"
                  onClick={() => controller.setSelectedCategory(category)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    isActive
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
                  }`}
                >
                  {category}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between gap-2 rounded-2xl bg-surface-container-highest px-3 py-2 shadow-sm">
            <div className="flex min-w-0 items-center gap-2">
              {totalItems > 0 ? (
                <button
                  type="button"
                  aria-label={clearArmed ? 'Confirmar limpar carrinho' : 'Limpar carrinho'}
                  onClick={() => {
                    if (!clearArmed) {
                      setClearArmed(true);
                      return;
                    }
                    setClearArmed(false);
                    controller.clearCurrentCart();
                  }}
                  className={
                    clearArmed
                      ? 'flex h-9 shrink-0 items-center gap-1 rounded-full bg-error-container px-2.5 text-xs font-bold text-on-error-container transition-all active:scale-95'
                      : 'flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-surface-container-low text-on-surface-variant transition-all active:scale-95'
                  }
                >
                  <span className="material-symbols-outlined text-[18px]">
                    {clearArmed ? 'delete_forever' : 'delete_sweep'}
                  </span>
                  {clearArmed ? <span>Limpar?</span> : null}
                </button>
              ) : (
                <span className="material-symbols-outlined text-on-surface-variant">
                  shopping_basket
                </span>
              )}

              <div className="min-w-0">
                <p className="text-[11px] font-medium text-on-surface-variant">
                  {totalItems === 0
                    ? 'Carrinho vazio'
                    : `${totalItems} ${totalItems === 1 ? 'item' : 'itens'}`}
                </p>
                <p className="truncate text-base font-bold text-on-surface">
                  {formatCentsToBRL(totalCents)}
                </p>
              </div>
            </div>

            <Button
              icon="point_of_sale"
              disabled={totalItems === 0}
              onClick={handleCheckoutClick}
            >
              Cobrar
            </Button>
          </div>
        </div>
      </div>

      <OpenCashDialog
        open={activeModal === 'open-cash'}
        onClose={() => {
          setOpenThenPay(false);
          setActiveModal(null);
        }}
        onOpened={() => {
          if (openThenPay && controller.getCartTotals().totalItems > 0) {
            setOpenThenPay(false);
            setActiveModal('payment');
          } else {
            setOpenThenPay(false);
            setActiveModal(null);
          }
        }}
      />

      <PaymentDialog
        open={activeModal === 'payment'}
        onClose={() => setActiveModal(null)}
      />
    </>
  );
}
