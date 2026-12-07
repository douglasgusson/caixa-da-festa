import { useState } from 'react';
import { Button, IconButton, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';
import { GeneralTab } from './GeneralTab';
import { ProductsTab } from './ProductsTab';
import { ShareTab } from './ShareTab';

type AdminSection = 'event' | 'products' | 'share';

/**
 * Admin view gated by optional 4-digit PIN, organized into three sub-tabs:
 * Geral | Produtos | Compartilhar.
 */
export function AdminView() {
  const controller = useController();
  const state = useAppState();
  const config = state.config;

  const [activeSection, setActiveSection] = useState<AdminSection>('event');
  const [pinInput, setPinInput] = useState('');
  const [pinError, setPinError] = useState(false);

  if (!config) {
    return null;
  }

  if (config.adminPin && !state.adminUnlocked) {
    const tryUnlock = (): void => {
      if (!controller.unlockAdmin(pinInput)) {
        setPinError(true);
      } else {
        setPinInput('');
        setPinError(false);
      }
    };

    return (
      <div className="mx-auto mt-4 flex max-w-sm flex-col gap-4 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-primary-container text-on-primary-container">
          <span className="material-symbols-outlined text-3xl">lock</span>
        </div>
        <div>
          <h2 className="text-lg font-bold text-on-surface">Área de Gestão</h2>
          <p className="mt-1 text-sm text-on-surface-variant">
            Digite o PIN de 4 dígitos para gerenciar produtos, tema e exportação.
          </p>
        </div>

        <TextField
          label="PIN administrativo"
          type="password"
          inputMode="numeric"
          maxLength={4}
          value={pinInput}
          onChange={(val) => {
            setPinInput(val);
            setPinError(false);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              tryUnlock();
            }
          }}
        />

        {pinError ? (
          <p className="text-xs font-semibold text-error">PIN incorreto. Tente novamente.</p>
        ) : null}

        <Button onClick={tryUnlock}>Desbloquear</Button>
      </div>
    );
  }

  const sectionTabs: Array<{ id: AdminSection; label: string; icon: string }> = [
    { id: 'event', label: 'Geral', icon: 'settings' },
    { id: 'products', label: 'Produtos', icon: 'inventory_2' },
    { id: 'share', label: 'Compartilhar', icon: 'share' },
  ];

  return (
    <div className="flex flex-col gap-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-1.5 rounded-2xl bg-surface-container p-1">
          {sectionTabs.map((tab) => {
            const active = tab.id === activeSection;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveSection(tab.id)}
                className={`flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant'
                }`}
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {tab.icon}
                </span>
                <span className="truncate">{tab.label}</span>
              </button>
            );
          })}
        </div>

        {config.adminPin ? (
          <IconButton
            icon="lock"
            aria-label="Bloquear gestão"
            onClick={() => controller.lockAdmin()}
          />
        ) : null}
      </div>

      {activeSection === 'event' ? (
        <GeneralTab config={config} canInstallPwa={state.canInstallPwa} />
      ) : null}
      {activeSection === 'products' ? <ProductsTab /> : null}
      {activeSection === 'share' ? <ShareTab /> : null}
    </div>
  );
}
