import { useState } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Button, IconButton, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';
import { GeneralTab } from './GeneralTab';

/**
 * PIN-gate layout guarding all `/app/gestao/*` child routes (`Geral | Produtos` and `/encerrar-evento`).
 */
export function AdminPinGate() {
  const controller = useController();
  const state = useAppState();
  const config = state.config;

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

  return <Outlet />;
}

/**
 * Admin tabs layout wrapping `/app/gestao/geral` and `/app/gestao/produtos`.
 */
export function AdminView() {
  const controller = useController();
  const state = useAppState();
  const config = state.config;

  if (!config) {
    return null;
  }

  const sectionTabs = [
    { to: '/app/gestao/geral', label: 'Geral', icon: 'settings' },
    { to: '/app/gestao/produtos', label: 'Produtos', icon: 'inventory_2' },
  ];

  return (
    <div className="flex flex-col gap-4 pb-8">
      <div className="flex items-center justify-between gap-2">
        <div className="flex flex-1 gap-1.5 rounded-2xl bg-surface-container p-1">
          {sectionTabs.map((tab) => (
            <NavLink
              key={tab.to}
              to={tab.to}
              className={({ isActive }) =>
                `flex flex-1 items-center justify-center gap-1.5 rounded-2xl px-2 py-2.5 text-xs font-semibold transition-colors ${
                  isActive
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-surface-container-low text-on-surface-variant'
                }`
              }
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span className="truncate">{tab.label}</span>
            </NavLink>
          ))}
        </div>

        {config.adminPin ? (
          <IconButton
            icon="lock"
            aria-label="Bloquear gestão"
            onClick={() => controller.lockAdmin()}
          />
        ) : null}
      </div>

      <Outlet />
    </div>
  );
}

/**
 * Nested route for `/gestao/geral`.
 */
export function AdminGeneralRoute() {
  const state = useAppState();
  if (!state.config) {
    return null;
  }
  return <GeneralTab config={state.config} canInstallPwa={state.canInstallPwa} />;
}
