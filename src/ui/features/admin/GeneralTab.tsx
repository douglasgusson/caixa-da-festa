import { useEffect, useState, type ChangeEvent } from 'react';
import { useNavigate } from 'react-router';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  resolveEnabledPaymentMethods,
  THEME_PRESETS,
  type AppConfig,
  type PaymentMethod,
} from '../../../domain/types';
import { applyM3Theme, processLogoImage } from '../../../infrastructure/theme/m3-theme-manager';
import { Button, Chip, IconButton, Switch, TextField } from '../../primitives';
import { useController } from '../../store/controller-context';

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

export interface GeneralTabProps {
  config: AppConfig;
  canInstallPwa: boolean;
}

/**
 * Full-width general configuration tab managing event identity, live M3 theme color
 * and logo previews (automatically reverted if left unsaved), payment toggles, and event lifecycle link.
 */
export function GeneralTab({ config, canInstallPwa }: GeneralTabProps) {
  const controller = useController();
  const navigate = useNavigate();

  const [organizationName, setOrganizationName] = useState(config.organizationName);
  const [eventName, setEventName] = useState(config.eventName);
  const [categoriesText, setCategoriesText] = useState(config.categories.join(', '));
  const [adminPin, setAdminPin] = useState(config.adminPin ?? '');
  const [selectedHex, setSelectedHex] = useState(config.themeColor);
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(config.logoDataUrl);
  const [enabledMethods, setEnabledMethods] = useState<Set<PaymentMethod>>(
    () => new Set(resolveEnabledPaymentMethods(config)),
  );
  const [error, setError] = useState('');

  // Sync form state when saved config updates (e.g. after save or import)
  useEffect(() => {
    setOrganizationName(config.organizationName);
    setEventName(config.eventName);
    setCategoriesText(config.categories.join(', '));
    setAdminPin(config.adminPin ?? '');
    setSelectedHex(config.themeColor);
    setLogoDataUrl(config.logoDataUrl);
    setEnabledMethods(new Set(resolveEnabledPaymentMethods(config)));
    setError('');
  }, [config]);

  // Revert unsaved theme preview when unmounting / leaving Geral tab
  useEffect(() => {
    return () => {
      const latest = controller.getState().config;
      if (latest) {
        applyM3Theme(latest.themeColor, latest.colorMode);
      }
    };
  }, [controller]);

  const isThemePreviewActive = selectedHex.toLowerCase() !== config.themeColor.toLowerCase();
  const isLogoPreviewActive = logoDataUrl !== config.logoDataUrl;

  const applyColorPreview = (hex: string): void => {
    setSelectedHex(hex);
    const currentColorMode = controller.getState().config?.colorMode ?? config.colorMode;
    applyM3Theme(hex, currentColorMode);
  };

  const handleLogoFileChange = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const resized = await processLogoImage(file);
      setLogoDataUrl(resized);
    } catch {
      controller.showToast('Não foi possível processar a imagem.', 'error');
    }
  };

  const handleTogglePayment = (method: PaymentMethod, nextChecked: boolean): void => {
    if (!nextChecked) {
      if (enabledMethods.size <= 1 && enabledMethods.has(method)) {
        controller.showToast('Mantenha pelo menos um meio de pagamento habilitado.', 'error');
        return;
      }
      setEnabledMethods((prev) => {
        const next = new Set(prev);
        next.delete(method);
        return next;
      });
    } else {
      setEnabledMethods((prev) => {
        const next = new Set(prev);
        next.add(method);
        return next;
      });
    }
  };

  const handleSave = async (): Promise<void> => {
    const categories = categoriesText
      .split(',')
      .map((c) => c.trim())
      .filter(Boolean);
    const enabledPaymentMethods = PAYMENT_METHODS.filter((method) => enabledMethods.has(method));

    const errors = await controller.updateEventConfig({
      organizationName,
      eventName,
      themeColor: selectedHex,
      categories,
      adminPin: adminPin.trim() || undefined,
      logoDataUrl,
      enabledPaymentMethods,
    });

    if (errors.length > 0) {
      setError(errors.join(' '));
    } else {
      setError('');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex w-full flex-col gap-4 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <TextField
            label="Igreja ou Instituição"
            value={organizationName}
            onChange={setOrganizationName}
          />
          <TextField label="Nome do Evento" value={eventName} onChange={setEventName} />
          <TextField
            label="Categorias (separadas por vírgula)"
            value={categoriesText}
            onChange={setCategoriesText}
          />
          <TextField
            label="PIN administrativo (4 dígitos, vazio remove)"
            inputMode="numeric"
            maxLength={4}
            value={adminPin}
            onChange={setAdminPin}
          />
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Cor do Tema (Material Design 3)
          </p>
          <div className="mb-2.5 flex flex-wrap gap-1.5">
            {THEME_PRESETS.map((preset) => {
              const selected = selectedHex.toLowerCase() === preset.hex.toLowerCase();
              return (
                <Chip
                  key={preset.hex}
                  title={preset.name}
                  selected={selected}
                  onClick={() => applyColorPreview(preset.hex)}
                >
                  <span className="h-3.5 w-3.5 rounded-full" style={{ background: preset.hex }} />
                  <span>{preset.name}</span>
                </Chip>
              );
            })}
          </div>
          <label className="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm">
            <span>Cor personalizada</span>
            <input
              type="color"
              value={selectedHex}
              onChange={(ev) => applyColorPreview(ev.target.value)}
              className="h-8 w-12 cursor-pointer rounded border-0 bg-transparent"
            />
          </label>
          {isThemePreviewActive ? (
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container">
              <span>Pré-visualização não salva</span>
              <button
                type="button"
                onClick={() => applyColorPreview(config.themeColor)}
                className="font-bold text-primary underline"
              >
                Restaurar cor salva
              </button>
            </div>
          ) : null}
        </div>

        <div>
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-outline-variant p-3">
            <div className="flex items-center gap-3">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt="Logo"
                  className="h-11 w-11 rounded-xl object-cover"
                />
              ) : (
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container-highest text-on-surface-variant">
                  <span className="material-symbols-outlined">image</span>
                </div>
              )}
              <div>
                <p className="text-sm font-semibold text-on-surface">Logo do Evento</p>
                <p className="text-xs text-on-surface-variant">Redimensionada para 256×256 WebP</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <label className="cursor-pointer rounded-full bg-secondary-container px-3 py-1.5 text-xs font-semibold text-on-secondary-container">
                Enviar
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(ev) => void handleLogoFileChange(ev)}
                />
              </label>
              {logoDataUrl ? (
                <IconButton
                  icon="close"
                  iconClassName="text-[18px]"
                  aria-label="Remover logo"
                  onClick={() => setLogoDataUrl(undefined)}
                />
              ) : null}
            </div>
          </div>

          {isLogoPreviewActive ? (
            <div className="mt-2 flex items-center justify-between rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container">
              <span>Logo não salva</span>
              <button
                type="button"
                onClick={() => setLogoDataUrl(config.logoDataUrl)}
                className="font-bold text-primary underline"
              >
                Restaurar logo salva
              </button>
            </div>
          ) : null}
        </div>

        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Meios de Pagamento Habilitados
          </p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {PAYMENT_METHODS.map((method) => (
              <div
                key={method}
                className="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm text-on-surface"
              >
                <span className="flex items-center gap-2 font-medium">
                  <span className="material-symbols-outlined text-[20px] text-on-surface-variant">
                    {PAYMENT_ICONS[method]}
                  </span>
                  <span>{PAYMENT_METHOD_LABELS[method]}</span>
                </span>
                <Switch
                  checked={enabledMethods.has(method)}
                  onChange={(checked) => handleTogglePayment(method, checked)}
                  aria-label={`Habilitar ${PAYMENT_METHOD_LABELS[method]}`}
                />
              </div>
            ))}
          </div>
        </div>

        {error ? <p className="text-xs font-semibold text-error">{error}</p> : null}

        <div className="flex flex-col gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
          <Button onClick={() => void handleSave()}>Salvar Alterações</Button>

          {canInstallPwa ? (
            <Button
              variant="tonal"
              icon="install_mobile"
              onClick={() => void controller.promptInstallPwa()}
            >
              Instalar App no Aparelho
            </Button>
          ) : null}
        </div>
      </div>

      <section className="flex w-full flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4 sm:p-5">
        <div>
          <h3 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
            Ciclo do Evento
          </h3>
          <p className="mt-1 text-xs text-on-surface-variant">
            Finalizar a festa atual e começar uma nova — você escolhe se quer reaproveitar o
            cardápio, cadastrar novos produtos ou zerar o aparelho.
          </p>
        </div>

        <div className="flex">
          <Button
            variant="outlined"
            icon="event_repeat"
            onClick={() => void navigate('/app/gestao/encerrar-evento')}
          >
            Finalizar Evento e Iniciar Novo
          </Button>
        </div>
      </section>
    </div>
  );
}
