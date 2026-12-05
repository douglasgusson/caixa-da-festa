import { registerSW } from 'virtual:pwa-register';

export interface PWARegistrationCallbacks {
  onNeedRefresh: (applyUpdate: () => Promise<void>) => void;
  onOfflineReady?: () => void;
}

/**
 * Registers the Service Worker in prompt mode so updates never interrupt an active sale.
 */
export function registerAppSW(callbacks: PWARegistrationCallbacks): void {
  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      callbacks.onNeedRefresh(() => updateSW(true));
    },
    onOfflineReady() {
      callbacks.onOfflineReady?.();
    },
  });
}
