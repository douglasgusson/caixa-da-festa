import { Button } from '../primitives';
import { useAppState, useController } from '../store/controller-context';

/**
 * Displays non-intrusive status banners for RAM fallback mode or pending PWA updates.
 */
export function AppBanners() {
  const controller = useController();
  const { isMemoryFallback, updateAvailable } = useAppState();

  if (!isMemoryFallback && !updateAvailable) {
    return null;
  }

  return (
    <div className="space-y-2 pb-3">
      {isMemoryFallback ? (
        <div className="flex items-center gap-2 rounded-2xl bg-error-container px-3 py-2 text-xs font-medium text-on-error-container">
          <span className="material-symbols-outlined text-[18px]">warning</span>
          <span>Armazenamento local restrito: operando em memória RAM temporária.</span>
        </div>
      ) : null}

      {updateAvailable ? (
        <div className="flex items-center justify-between gap-2 rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container">
          <span>Nova versão do Caixa disponível.</span>
          <Button variant="tonal" onClick={() => void controller.applySwUpdate()}>
            Atualizar
          </Button>
        </div>
      ) : null}
    </div>
  );
}
