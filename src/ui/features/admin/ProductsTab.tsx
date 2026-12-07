import { useEffect, useState } from 'react';
import {
  formatCentsToBRL,
  formatCentsToInput,
  parseBRLInputToCents,
} from '../../../domain/currency';
import type { Product } from '../../../domain/types';
import { Button, Dialog, IconButton, Switch, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

interface ProductModalState {
  open: boolean;
  editing?: Product;
}

/**
 * Product management tab with 1-tap "Esgotado" switches and create/edit modal.
 */
export function ProductsTab() {
  const controller = useController();
  const state = useAppState();
  const [modalState, setModalState] = useState<ProductModalState>({ open: false });

  const [name, setName] = useState('');
  const [priceText, setPriceText] = useState('');
  const [emoji, setEmoji] = useState('🍽️');
  const [category, setCategory] = useState('Geral');
  const [soldOut, setSoldOut] = useState(false);
  const [formError, setFormError] = useState('');

  const defaultCategory = state.config?.categories[0] ?? 'Geral';
  const categoriesHint = (state.config?.categories ?? []).join(', ');

  useEffect(() => {
    if (!modalState.open) {
      return;
    }
    const existing = modalState.editing;
    setName(existing?.name ?? '');
    setPriceText(existing ? formatCentsToInput(existing.priceCents) : '');
    setEmoji(existing?.emoji ?? '🍽️');
    setCategory(existing?.category ?? defaultCategory);
    setSoldOut(Boolean(existing?.soldOut));
    setFormError('');
  }, [modalState, defaultCategory]);

  const handleSave = async (): Promise<void> => {
    const priceCents = parseBRLInputToCents(priceText);
    const errors = await controller.saveProduct({
      id: modalState.editing?.id,
      order: modalState.editing?.order,
      name,
      priceCents: priceCents ?? 0,
      category,
      emoji,
      soldOut,
    });

    if (errors.length > 0) {
      setFormError(errors.join(' '));
      return;
    }
    setModalState({ open: false });
  };

  return (
    <>
      <div className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-on-surface-variant">
            {state.products.length} {state.products.length === 1 ? 'produto' : 'produtos'}
          </p>
          <Button icon="add" onClick={() => setModalState({ open: true })}>
            Novo Produto
          </Button>
        </div>

        {state.products.length === 0 ? (
          <div className="rounded-3xl bg-surface-container-low p-6 text-center text-sm text-on-surface-variant">
            Nenhum produto cadastrado ainda.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {state.products.map((product) => (
              <div
                key={product.id}
                className="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-low p-3"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="text-2xl">{product.emoji || '🛍️'}</span>
                  <div className="min-w-0">
                    <p
                      className={`truncate text-sm font-semibold text-on-surface ${
                        product.soldOut ? 'line-through opacity-60' : ''
                      }`}
                    >
                      {product.name}
                    </p>
                    <p className="text-xs text-on-surface-variant">
                      {formatCentsToBRL(product.priceCents)} • {product.category}
                    </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-1">
                  <div className="flex items-center gap-1.5 pr-1 text-[11px] font-medium text-on-surface-variant">
                    <span>Esgotado</span>
                    <Switch
                      checked={product.soldOut}
                      onChange={() => void controller.toggleProductSoldOut(product.id)}
                      aria-label={`Marcar ${product.name} como esgotado`}
                    />
                  </div>
                  <IconButton
                    icon="edit"
                    aria-label={`Editar ${product.name}`}
                    onClick={() => setModalState({ open: true, editing: product })}
                  />
                  <IconButton
                    icon="delete"
                    iconClassName="text-error"
                    aria-label={`Excluir ${product.name}`}
                    onClick={() => void controller.removeProduct(product.id)}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <Dialog
        open={modalState.open}
        onClose={() => setModalState({ open: false })}
        headline={modalState.editing ? 'Editar Produto' : 'Novo Produto'}
        actions={
          <>
            <Button variant="text" onClick={() => setModalState({ open: false })}>
              Cancelar
            </Button>
            <Button onClick={() => void handleSave()}>Salvar</Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <TextField label="Nome do produto" value={name} onChange={setName} />

          <div className="grid grid-cols-2 gap-2.5">
            <TextField
              label="Preço (R$)"
              inputMode="decimal"
              value={priceText}
              onChange={setPriceText}
            />
            <TextField label="Emoji (opcional)" value={emoji} onChange={setEmoji} />
          </div>

          <TextField
            label="Categoria"
            supportingText={`Existentes: ${categoriesHint}`}
            value={category}
            onChange={setCategory}
          />

          <div className="flex items-center justify-between rounded-2xl bg-surface-container-low px-3 py-2 text-sm text-on-surface">
            <span>Produto esgotado</span>
            <Switch
              checked={soldOut}
              onChange={setSoldOut}
              aria-label="Produto esgotado"
            />
          </div>

          {formError ? <p className="text-xs font-semibold text-error">{formError}</p> : null}
        </div>
      </Dialog>
    </>
  );
}
