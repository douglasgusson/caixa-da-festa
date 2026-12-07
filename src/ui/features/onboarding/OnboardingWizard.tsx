import { lazy, Suspense, useState, type ChangeEvent } from 'react';
import { formatCentsToBRL, parseBRLInputToCents } from '../../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  THEME_PRESETS,
  type PaymentMethod,
  type Product,
  type SharePayload,
} from '../../../domain/types';
import { applyM3Theme, processLogoImage } from '../../../infrastructure/theme/m3-theme-manager';
import { Button, Chip, IconButton, ProgressBar, Switch, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

const QrScannerDialog = lazy(() => import('../qr/QrScannerDialog'));

type OnboardingMode = 'menu' | 'create' | 'import';

const PAYMENT_ICONS: Record<PaymentMethod, string> = {
  cash: 'payments',
  pix: 'qr_code_2',
  debit: 'credit_card',
  credit: 'credit_score',
  fiado: 'receipt_long',
};

interface DraftProduct {
  name: string;
  priceCents: number;
  category: string;
  emoji?: string;
  soldOut: boolean;
}

/**
 * First-access Onboarding Wizard offering 3 setup paths:
 * Create New Event (3 steps), Import from Link/JSON, or Load Sample Event.
 */
export function OnboardingWizard() {
  const controller = useController();
  const state = useAppState();

  const [mode, setMode] = useState<OnboardingMode>('menu');
  const [step, setStep] = useState<1 | 2 | 3>(1);

  const [organizationName, setOrganizationName] = useState('');
  const [eventName, setEventName] = useState('');
  const [themeColor, setThemeColor] = useState<string>(THEME_PRESETS[0].hex);
  const [categoriesText, setCategoriesText] = useState('Salgados, Bebidas, Doces, Fichas');
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(undefined);
  const [enabledPaymentMethods, setEnabledPaymentMethods] = useState<Set<PaymentMethod>>(
    () => new Set(PAYMENT_METHODS),
  );
  const [adminPin, setAdminPin] = useState('');
  const [draftProducts, setDraftProducts] = useState<DraftProduct[]>([]);
  const [formError, setFormError] = useState('');

  // Step 3 product draft inputs
  const [prodName, setProdName] = useState('');
  const [prodPrice, setProdPrice] = useState('');
  const [prodEmoji, setProdEmoji] = useState('🥟');
  const [prodCat, setProdCat] = useState('');

  // Import state
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<SharePayload | null>(null);
  const [importError, setImportError] = useState('');
  const [scannerOpen, setScannerOpen] = useState(false);

  const getCategories = (): string[] =>
    Array.from(
      new Set(
        categoriesText
          .split(',')
          .map((c) => c.trim())
          .filter(Boolean),
      ),
    );

  const handleThemeSelect = (hex: string): void => {
    setThemeColor(hex);
    applyM3Theme(hex, state.config?.colorMode ?? 'light');
  };

  const handleLogoUpload = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) {
      return;
    }
    try {
      const resized = await processLogoImage(file);
      setLogoDataUrl(resized);
      setFormError('');
    } catch {
      setFormError('Não foi possível processar a imagem.');
    }
  };

  const handleTogglePayment = (method: PaymentMethod, nextChecked: boolean): void => {
    if (!nextChecked) {
      if (enabledPaymentMethods.size <= 1 && enabledPaymentMethods.has(method)) {
        controller.showToast('Mantenha pelo menos um meio de pagamento habilitado.', 'error');
        return;
      }
      setEnabledPaymentMethods((prev) => {
        const next = new Set(prev);
        next.delete(method);
        return next;
      });
    } else {
      setEnabledPaymentMethods((prev) => {
        const next = new Set(prev);
        next.add(method);
        return next;
      });
    }
  };

  const handleNext = (): void => {
    if (step === 1) {
      if (!organizationName.trim() || !eventName.trim()) {
        setFormError('Informe o nome da instituição e do evento.');
        return;
      }
      const cats = getCategories();
      if (cats.length === 0) {
        setFormError('Informe pelo menos uma categoria.');
        return;
      }
      setFormError('');
      setProdCat((prev) => prev || cats[0] || 'Geral');
      setStep(2);
    } else if (step === 2) {
      const trimmedPin = adminPin.trim();
      if (trimmedPin && !/^\d{4}$/.test(trimmedPin)) {
        setFormError('O PIN deve conter exatamente 4 dígitos numéricos.');
        return;
      }
      setAdminPin(trimmedPin);
      setFormError('');
      const cats = getCategories();
      setProdCat((prev) => prev || cats[0] || 'Geral');
      setStep(3);
    }
  };

  const handleAddDraftProduct = (): void => {
    const name = prodName.trim();
    const category = (prodCat || getCategories()[0] || 'Geral').trim();
    const emoji = prodEmoji.trim();
    const priceCents = parseBRLInputToCents(prodPrice);

    if (!name || !priceCents || priceCents <= 0 || !category) {
      setFormError('Preencha nome, preço válido e categoria para adicionar o item.');
      return;
    }

    setDraftProducts((prev) => [
      ...prev,
      {
        name,
        priceCents,
        category,
        emoji: emoji || undefined,
        soldOut: false,
      },
    ]);
    setProdName('');
    setProdPrice('');
    setFormError('');
  };

  const handleFinish = async (): Promise<void> => {
    const categories = Array.from(
      new Set([...getCategories(), ...draftProducts.map((p) => p.category)]),
    );
    const methods = PAYMENT_METHODS.filter((method) => enabledPaymentMethods.has(method));
    const errors = await controller.completeOnboarding(
      {
        organizationName,
        eventName,
        themeColor,
        categories,
        adminPin: adminPin.trim() || undefined,
        logoDataUrl,
        enabledPaymentMethods: methods,
      },
      draftProducts as Array<Omit<Product, 'id' | 'order'>>,
    );
    if (errors.length > 0) {
      setFormError(errors.join(' '));
    }
  };

  if (mode === 'menu') {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-5 py-4">
        <div className="rounded-3xl bg-primary-container p-6 text-on-primary-container">
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-primary text-on-primary">
            <span className="material-symbols-outlined text-2xl">storefront</span>
          </div>
          <h1 className="text-2xl font-bold leading-tight">Bem-vindo ao Caixa da Cantina</h1>
          <p className="mt-1.5 text-sm opacity-90">
            Frente de caixa rápido, 100% offline e personalizável para festas paroquiais e eventos
            comunitários.
          </p>
        </div>

        <div className="flex flex-col gap-3">
          <p className="px-1 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
            Como você vai usar o aplicativo hoje?
          </p>

          <button
            type="button"
            onClick={() => {
              setMode('import');
              setImportPreview(null);
              setImportError('');
            }}
            className="flex items-center gap-4 rounded-3xl border border-primary/40 bg-primary-container/25 p-4 text-left transition-colors active:bg-primary-container/40"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-primary text-on-primary">
              <span className="material-symbols-outlined">qr_code_scanner</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-on-surface">
                Sou voluntário — vou ajudar na festa
              </p>
              <p className="text-xs text-on-surface-variant">
                Receba o cardápio pronto do organizador pela câmera ou WhatsApp
              </p>
            </div>
            <span className="material-symbols-outlined text-on-surface-variant">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setMode('create');
              setStep(1);
              setFormError('');
            }}
            className="flex items-center gap-4 rounded-3xl border border-outline-variant bg-surface-container-low p-4 text-left transition-colors active:bg-surface-container"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-secondary-container text-on-secondary-container">
              <span className="material-symbols-outlined">add_business</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-on-surface">
                Sou organizador — criar nova festa
              </p>
              <p className="text-xs text-on-surface-variant">
                Cadastre nome, cores, logo e os produtos da cantina
              </p>
            </div>
            <span className="material-symbols-outlined text-on-surface-variant">
              chevron_right
            </span>
          </button>

          <button
            type="button"
            onClick={() => void controller.loadSampleEvent()}
            className="flex items-center gap-4 rounded-3xl border border-outline-variant bg-surface-container-low p-4 text-left transition-colors active:bg-surface-container"
          >
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-tertiary-container text-on-tertiary-container">
              <span className="material-symbols-outlined">auto_awesome</span>
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-base font-bold text-on-surface">Quero só testar o aplicativo</p>
              <p className="text-xs text-on-surface-variant">
                Abrir com uma festa de exemplo (Paróquia São José)
              </p>
            </div>
            <span className="material-symbols-outlined text-on-surface-variant">
              chevron_right
            </span>
          </button>
        </div>

        {state.canInstallPwa ? (
          <Button
            variant="tonal"
            icon="install_mobile"
            onClick={() => void controller.promptInstallPwa()}
          >
            Instalar App neste Aparelho
          </Button>
        ) : null}
      </div>
    );
  }

  if (mode === 'import') {
    return (
      <div className="mx-auto flex max-w-lg flex-col gap-4 py-2">
        <div className="flex items-center justify-between">
          <Button
            variant="text"
            onClick={() => {
              setMode('menu');
              setImportPreview(null);
              setImportError('');
            }}
          >
            Voltar
          </Button>
          <span className="text-xs font-semibold text-on-surface-variant">
            Entrar como Voluntário
          </span>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-bold text-on-surface">Entrar na Festa como Voluntário</h2>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Você não precisa cadastrar nada. Escolha como recebeu o convite do organizador:
            </p>
          </div>

          <section className="flex flex-col gap-2.5 rounded-3xl border border-primary/40 bg-primary-container/25 p-4">
            <p className="text-xs font-bold uppercase tracking-wide text-primary">
              Está perto do organizador?
            </p>
            <Button className="w-full" icon="qr_code_scanner" onClick={() => setScannerOpen(true)}>
              Apontar câmera para o QR Code
            </Button>
          </section>

          <section className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
            <p className="text-xs text-on-surface-variant">
              <strong>Recebeu no WhatsApp?</strong> Basta tocar no link azul da mensagem lá — o
              caixa abre sozinho! Se preferir, cole a mensagem abaixo:
            </p>

            <TextField
              label="Colar mensagem ou link do organizador"
              multiline
              rows={2}
              value={importText}
              onChange={setImportText}
            />

            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="tonal"
                onClick={() => {
                  try {
                    setImportPreview(controller.parseImportText(importText));
                    setImportError('');
                  } catch (err) {
                    setImportPreview(null);
                    setImportError(err instanceof Error ? err.message : 'Convite inválido.');
                  }
                }}
              >
                Carregar convite
              </Button>

              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline px-4 py-2 text-sm font-medium text-primary hover:bg-surface-container">
                <span className="material-symbols-outlined text-[18px]">upload_file</span>
                <span>Tenho um arquivo .json</span>
                <input
                  type="file"
                  accept=".json,application/json"
                  className="hidden"
                  onChange={async (ev) => {
                    const file = ev.target.files?.[0];
                    ev.target.value = '';
                    if (!file) {
                      return;
                    }
                    try {
                      const text = await file.text();
                      setImportPreview(controller.parseImportText(text));
                      setImportError('');
                    } catch (err) {
                      setImportPreview(null);
                      setImportError(
                        err instanceof Error ? err.message : 'Arquivo .json inválido.',
                      );
                    }
                  }}
                />
              </label>
            </div>
          </section>

          {importError ? <p className="text-xs font-semibold text-error">{importError}</p> : null}

          {importPreview ? (
            <div className="space-y-3 rounded-3xl border border-primary/40 bg-primary-container/30 p-4">
              <div className="flex items-center gap-3">
                <span
                  className="h-8 w-8 shrink-0 rounded-full"
                  style={{ background: importPreview.config.themeColor }}
                />
                <div className="min-w-0">
                  <p className="truncate font-bold text-on-surface">
                    {importPreview.config.eventName}
                  </p>
                  <p className="truncate text-xs text-on-surface-variant">
                    {importPreview.config.organizationName} • {importPreview.products.length}{' '}
                    {importPreview.products.length === 1 ? 'produto' : 'produtos'}
                  </p>
                </div>
              </div>

              {importPreview.products.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {importPreview.products.slice(0, 4).map((product) => (
                    <span
                      key={product.id}
                      className="rounded-full bg-surface-container-low px-2.5 py-1 text-[11px] font-medium text-on-surface"
                    >
                      {product.emoji ? `${product.emoji} ` : ''}
                      {product.name}
                    </span>
                  ))}
                  {importPreview.products.length > 4 ? (
                    <span className="rounded-full bg-surface-container-highest px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
                      +{importPreview.products.length - 4} itens
                    </span>
                  ) : null}
                </div>
              ) : null}

              <Button
                className="w-full"
                onClick={() => void controller.applyImportedPayload(importPreview)}
              >
                Tudo certo! Começar a Vender
              </Button>
            </div>
          ) : null}
        </div>

        <Suspense fallback={null}>
          {scannerOpen ? (
            <QrScannerDialog
              open
              title="Ler QR da Configuração"
              defaultHint="Aponte a câmera para o código na tela do organizador."
              closeLabel="Cancelar"
              onClose={() => setScannerOpen(false)}
              onDecode={(raw) => {
                try {
                  const payload = controller.parseImportText(raw);
                  setImportPreview(payload);
                  setImportError('');
                  return { tone: 'success', text: 'Configuração lida!', closeAfter: true };
                } catch {
                  return {
                    tone: 'error',
                    text: 'QR Code não contém um cardápio válido do Caixa da Cantina.',
                  };
                }
              }}
            />
          ) : null}
        </Suspense>
      </div>
    );
  }

  const categories = getCategories();

  return (
    <div className="mx-auto flex max-w-lg flex-col gap-4 py-2">
      <div className="flex items-center justify-between">
        <Button
          variant="text"
          onClick={() => {
            setFormError('');
            if (step === 1) {
              setMode('menu');
            } else if (step === 2) {
              setStep(1);
            } else {
              setStep(2);
            }
          }}
        >
          Voltar
        </Button>
        <span className="text-xs font-semibold text-on-surface-variant">Etapa {step} de 3</span>
      </div>

      <ProgressBar value={step / 3} />

      <div className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        {step === 1 ? (
          <>
            <h2 className="text-lg font-bold text-on-surface">1. Identidade e Tema</h2>
            <TextField
              label="Igreja ou Instituição"
              placeholder="Ex: Paróquia São José"
              value={organizationName}
              onChange={setOrganizationName}
            />
            <TextField
              label="Nome do Evento"
              placeholder="Ex: Festa Junina 2026"
              value={eventName}
              onChange={setEventName}
            />
            <TextField
              label="Categorias (separadas por vírgula)"
              value={categoriesText}
              onChange={setCategoriesText}
            />

            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Cor Principal
              </p>
              <div className="mb-2 flex flex-wrap gap-1.5">
                {THEME_PRESETS.map((preset) => {
                  const selected = themeColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <Chip
                      key={preset.hex}
                      selected={selected}
                      onClick={() => handleThemeSelect(preset.hex)}
                    >
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{ background: preset.hex }}
                      />
                      <span>{preset.name}</span>
                    </Chip>
                  );
                })}
              </div>
              <label className="flex items-center justify-between rounded-2xl border border-outline-variant px-3 py-2 text-sm">
                <span>Cor personalizada</span>
                <input
                  type="color"
                  value={themeColor}
                  onChange={(ev) => handleThemeSelect(ev.target.value)}
                  className="h-8 w-12 cursor-pointer border-0 bg-transparent"
                />
              </label>
            </div>

            <div className="flex items-center justify-between rounded-2xl border border-outline-variant p-3">
              <div className="flex items-center gap-2.5">
                {logoDataUrl ? (
                  <img
                    src={logoDataUrl}
                    alt="Logo"
                    className="h-10 w-10 rounded-xl object-cover"
                  />
                ) : (
                  <span className="material-symbols-outlined text-on-surface-variant">image</span>
                )}
                <span className="text-sm font-medium text-on-surface">Logo (opcional)</span>
              </div>
              <label className="cursor-pointer rounded-full bg-secondary-container px-3 py-1.5 text-xs font-semibold text-on-secondary-container">
                Escolher Imagem
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(ev) => void handleLogoUpload(ev)}
                />
              </label>
            </div>
          </>
        ) : null}

        {step === 2 ? (
          <>
            <h2 className="text-lg font-bold text-on-surface">2. Pagamentos e Segurança</h2>
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                Meios de Pagamento Aceitos
              </p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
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
                      checked={enabledPaymentMethods.has(method)}
                      onChange={(checked) => handleTogglePayment(method, checked)}
                      aria-label={`Habilitar ${PAYMENT_METHOD_LABELS[method]}`}
                    />
                  </div>
                ))}
              </div>
            </div>

            <div className="pt-1">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-on-surface-variant">
                PIN Administrativo (Opcional)
              </p>
              <p className="mb-2 text-xs text-on-surface-variant">
                Protege a Gestão de Produtos e o botão Zerar Vendas. Deixe em branco se não precisar.
              </p>
              <TextField
                label="PIN de 4 dígitos (opcional)"
                inputMode="numeric"
                maxLength={4}
                value={adminPin}
                onChange={setAdminPin}
              />
            </div>
          </>
        ) : null}

        {step === 3 ? (
          <>
            <h2 className="text-lg font-bold text-on-surface">3. Itens Iniciais</h2>
            <div className="grid grid-cols-2 gap-2">
              <TextField
                label="Nome do item"
                className="col-span-2"
                value={prodName}
                onChange={setProdName}
              />
              <TextField
                label="Preço (R$)"
                inputMode="decimal"
                value={prodPrice}
                onChange={setProdPrice}
              />
              <TextField label="Emoji" value={prodEmoji} onChange={setProdEmoji} />
              <TextField
                label="Categoria"
                className="col-span-2"
                value={prodCat || (categories[0] ?? 'Geral')}
                onChange={setProdCat}
              />
            </div>

            <Button variant="tonal" icon="add" onClick={handleAddDraftProduct}>
              Adicionar Item
            </Button>

            <div className="max-h-44 space-y-1.5 overflow-y-auto">
              {draftProducts.length === 0 ? (
                <p className="rounded-2xl bg-surface-container p-3 text-center text-xs text-on-surface-variant">
                  Nenhum item adicionado ainda. Você também pode cadastrar depois na aba Gestão.
                </p>
              ) : (
                draftProducts.map((item, idx) => (
                  <div
                    key={`${item.name}-${idx}`}
                    className="flex items-center justify-between rounded-2xl bg-surface-container px-3 py-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-on-surface">
                        {item.emoji || '🍽️'} {item.name}
                      </p>
                      <p className="text-xs text-on-surface-variant">
                        {formatCentsToBRL(item.priceCents)} • {item.category}
                      </p>
                    </div>
                    <IconButton
                      icon="close"
                      iconClassName="text-[18px] text-error"
                      aria-label="Remover item"
                      onClick={() =>
                        setDraftProducts((prev) => prev.filter((_, i) => i !== idx))
                      }
                    />
                  </div>
                ))
              )}
            </div>
          </>
        ) : null}

        {formError ? <p className="text-xs font-semibold text-error">{formError}</p> : null}
      </div>

      <div className="flex justify-end gap-2">
        {step < 3 ? (
          <Button onClick={handleNext}>Continuar</Button>
        ) : (
          <Button onClick={() => void handleFinish()}>Concluir Configuração</Button>
        )}
      </div>
    </div>
  );
}
