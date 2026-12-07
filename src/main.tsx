import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { RouterProvider } from 'react-router';
import { PWAManager } from './infrastructure/pwa/pwa-manager';
import { registerAppSW } from './infrastructure/pwa/register-pwa';
import { IndexedDBRepository } from './infrastructure/storage/indexeddb-repository';
import './style.css';
import { createAppRouter } from './ui/router/routes';
import { ControllerProvider } from './ui/store/controller-context';
import { UIController } from './ui/store/ui-controller';

function bootstrap(): void {
  const rootEl = document.getElementById('app');
  if (!rootEl) {
    return;
  }

  let controller!: UIController;
  const repository = new IndexedDBRepository({
    onFallback() {
      controller?.notifyMemoryFallback();
    },
  });
  const pwaManager = new PWAManager(window);
  controller = new UIController(repository, pwaManager);

  registerAppSW({
    onNeedRefresh(applyUpdate) {
      controller.setUpdateAvailable(applyUpdate);
    },
  });

  const router = createAppRouter();

  createRoot(rootEl).render(
    <StrictMode>
      <ControllerProvider controller={controller}>
        <RouterProvider router={router} />
      </ControllerProvider>
    </StrictMode>,
  );

  void controller.init();
}

bootstrap();
