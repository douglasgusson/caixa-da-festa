export interface BeforeInstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface LaunchParamsLike {
  files?: Array<{
    getFile(): Promise<File>;
  }>;
}

interface LaunchQueueLike {
  setConsumer(consumer: (launchParams: LaunchParamsLike) => void | Promise<void>): void;
}

type WindowWithPWA = Window & {
  launchQueue?: LaunchQueueLike;
};

/**
 * Manages PWA installation prompt (`beforeinstallprompt`) and OS File Handling (`launchQueue`).
 */
export class PWAManager {
  private readonly targetWindow: WindowWithPWA;
  private deferredPrompt: BeforeInstallPromptEvent | null = null;
  private readonly installListeners = new Set<(canInstall: boolean) => void>();

  private readonly handleBeforeInstallPrompt = (event: Event): void => {
    event.preventDefault();
    this.deferredPrompt = event as BeforeInstallPromptEvent;
    this.notifyInstallListeners();
  };

  private readonly handleAppInstalled = (): void => {
    this.deferredPrompt = null;
    this.notifyInstallListeners();
  };

  constructor(targetWindow: Window = window) {
    this.targetWindow = targetWindow as WindowWithPWA;
    this.targetWindow.addEventListener('beforeinstallprompt', this.handleBeforeInstallPrompt);
    this.targetWindow.addEventListener('appinstalled', this.handleAppInstalled);
  }

  canInstall(): boolean {
    return this.deferredPrompt !== null;
  }

  onInstallAvailabilityChange(listener: (canInstall: boolean) => void): () => void {
    this.installListeners.add(listener);
    listener(this.canInstall());
    return () => {
      this.installListeners.delete(listener);
    };
  }

  private notifyInstallListeners(): void {
    const available = this.canInstall();
    for (const listener of this.installListeners) {
      listener(available);
    }
  }

  async promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!this.deferredPrompt) {
      return 'unavailable';
    }

    const promptEvent = this.deferredPrompt;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    this.deferredPrompt = null;
    this.notifyInstallListeners();
    return outcome;
  }

  registerFileLaunchHandler(
    onJsonText: (text: string, fileName: string) => void | Promise<void>,
  ): boolean {
    const launchQueue = this.targetWindow.launchQueue;
    if (!launchQueue || typeof launchQueue.setConsumer !== 'function') {
      return false;
    }

    launchQueue.setConsumer(async (launchParams) => {
      const handles = launchParams.files ?? [];
      for (const handle of handles) {
        const file = await handle.getFile();
        const text = await file.text();
        await onJsonText(text, file.name);
      }
    });

    return true;
  }

  dispose(): void {
    this.targetWindow.removeEventListener('beforeinstallprompt', this.handleBeforeInstallPrompt);
    this.targetWindow.removeEventListener('appinstalled', this.handleAppInstalled);
    this.installListeners.clear();
  }
}
