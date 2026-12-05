import { describe, expect, it, vi } from 'vitest';
import { PWAManager, type BeforeInstallPromptEvent } from '../src/infrastructure/pwa/pwa-manager';

describe('PWAManager', () => {
  it('captures beforeinstallprompt, prompts installation, and resets after appinstalled', async () => {
    const manager = new PWAManager(window);
    const listener = vi.fn();
    const unsubscribe = manager.onInstallAvailabilityChange(listener);

    expect(manager.canInstall()).toBe(false);
    expect(listener).toHaveBeenLastCalledWith(false);
    expect(await manager.promptInstall()).toBe('unavailable');

    const promptMock = vi.fn().mockResolvedValue(undefined);
    const installEvent = new Event('beforeinstallprompt', {
      cancelable: true,
    }) as BeforeInstallPromptEvent;
    installEvent.prompt = promptMock;
    installEvent.userChoice = Promise.resolve({ outcome: 'accepted', platform: 'web' });

    window.dispatchEvent(installEvent);
    expect(installEvent.defaultPrevented).toBe(true);
    expect(manager.canInstall()).toBe(true);
    expect(listener).toHaveBeenLastCalledWith(true);

    const outcome = await manager.promptInstall();
    expect(outcome).toBe('accepted');
    expect(promptMock).toHaveBeenCalledTimes(1);
    expect(manager.canInstall()).toBe(false);
    expect(listener).toHaveBeenLastCalledWith(false);

    // Trigger another beforeinstallprompt and clear via appinstalled
    const secondEvent = new Event('beforeinstallprompt', {
      cancelable: true,
    }) as BeforeInstallPromptEvent;
    secondEvent.prompt = vi.fn().mockResolvedValue(undefined);
    secondEvent.userChoice = Promise.resolve({ outcome: 'dismissed', platform: 'web' });

    window.dispatchEvent(secondEvent);
    expect(manager.canInstall()).toBe(true);

    window.dispatchEvent(new Event('appinstalled'));
    expect(manager.canInstall()).toBe(false);

    unsubscribe();
    manager.dispose();
  });

  it('registers launchQueue File Handling API consumer and reads JSON files', async () => {
    let registeredConsumer:
      | ((params: { files?: Array<{ getFile: () => Promise<File> }> }) => Promise<void> | void)
      | null = null;

    const fakeWin = window as Window & {
      launchQueue?: {
        setConsumer: (cb: typeof registeredConsumer) => void;
      };
    };

    // Absent launchQueue returns false safely
    delete fakeWin.launchQueue;
    const manager = new PWAManager(window);
    expect(manager.registerFileLaunchHandler(() => {})).toBe(false);

    // Present launchQueue registers consumer and reads file text
    fakeWin.launchQueue = {
      setConsumer(cb) {
        registeredConsumer = cb;
      },
    };

    const onJsonText = vi.fn();
    expect(manager.registerFileLaunchHandler(onJsonText)).toBe(true);
    expect(registeredConsumer).not.toBeNull();

    const mockFile = {
      name: 'cantina-festa.json',
      text: vi.fn().mockResolvedValue('{"version":1}'),
    } as unknown as File;

    await registeredConsumer!({
      files: [{ getFile: async () => mockFile }],
    });

    expect(onJsonText).toHaveBeenCalledWith('{"version":1}', 'cantina-festa.json');

    delete fakeWin.launchQueue;
    manager.dispose();
  });
});
