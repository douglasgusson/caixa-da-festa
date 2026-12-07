import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { formatCentsToBRL } from '../../../domain/currency';
import { THEME_PRESETS, type ColorSchemeMode } from '../../../domain/types';
import { applyM3Theme } from '../../../infrastructure/theme/m3-theme-manager';
import { BrandLogo, Button, IconButton } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

interface DemoProduct {
  id: string;
  emoji: string;
  name: string;
  priceCents: number;
}

const DEMO_PRODUCTS: readonly DemoProduct[] = [
  { id: 'pastel', emoji: '🥟', name: 'Pastel', priceCents: 800 },
  { id: 'espetinho', emoji: '🍢', name: 'Espetinho', priceCents: 1200 },
  { id: 'refri', emoji: '🥤', name: 'Refrigerante', priceCents: 600 },
  { id: 'quentao', emoji: '☕', name: 'Quentão', priceCents: 700 },
  { id: 'bolo', emoji: '🍰', name: 'Bolo', priceCents: 500 },
  { id: 'pescaria', emoji: '🎣', name: 'Pescaria', priceCents: 500 },
];

const INITIAL_DEMO_CART: Record<string, number> = {
  pastel: 2,
  refri: 1,
};

const HOW_IT_WORKS_STEPS = [
  {
    number: '1',
    title: 'Configure ou copie em 1 toque',
    description:
      'Cadastre nome, logo, cores e produtos em um celular. Depois passe o cardápio pronto para toda a equipe apontando a câmera para o QR Code ou enviando um link no WhatsApp.',
  },
  {
    number: '2',
    title: 'Atenda a fila sem travar',
    description:
      'Botões grandes pensados para usar com uma mão. Toque para somar, marque itens como Esgotado em 1 toque e receba em Dinheiro (com cálculo de troco), Pix, Cartão ou Fiado.',
  },
  {
    number: '3',
    title: 'Feche e junte no WhatsApp',
    description:
      'Gere a prestação de contas com totais por pagamento, ranking dos mais vendidos e fiados pendentes — e junte o fechamento de vários caixas em um só resumo.',
  },
] as const;

const FEATURE_CARDS = [
  {
    icon: 'wifi_off',
    title: 'Funciona sem internet',
    description:
      'Caiu o Wi-Fi ou o sinal do celular ficou fraco? O caixa continua vendendo normalmente com tudo salvo no aparelho.',
  },
  {
    icon: 'payments',
    title: 'Troco sem conta de cabeça',
    description:
      'Atalhos inteligentes de notas acima do total da compra com o valor do troco em destaque na tela.',
  },
  {
    icon: 'receipt_long',
    title: 'Controle de Fiado parcial',
    description:
      'Anote quem ficou devendo na hora e dê baixa total ou aos poucos depois, em dinheiro, Pix ou cartão.',
  },
  {
    icon: 'qr_code_2',
    title: 'Sem cadastro nem senha',
    description:
      'Compartilhe o cardápio entre voluntários por QR Code ou link direto no WhatsApp, sem criar conta.',
  },
  {
    icon: 'assessment',
    title: 'Soma de vários caixas',
    description:
      'A tesouraria lê o QR Code de cada barraca e junta todas as vendas da quermesse em um único resumo.',
  },
  {
    icon: 'lock',
    title: 'Proteção com senha opcional',
    description:
      'Proteja alterações de preços, cancelamentos e limpeza de vendas com uma senha numérica de 4 números.',
  },
] as const;

const FAQ_ITEMS = [
  {
    q: 'Precisa de internet durante a quermesse?',
    a: 'Não! Depois de abrir a página uma vez (ou salvar na tela inicial do celular), todas as vendas, trocos, fiados e fechamentos funcionam normalmente sem internet.',
  },
  {
    q: 'É gratuito mesmo? Tem limite de vendas ou voluntários?',
    a: 'Sim, 100% gratuito, sem cadastro e sem limite de produtos, vendas ou celulares usando ao mesmo tempo.',
  },
  {
    q: 'Funciona em Android e iPhone?',
    a: 'Sim. Funciona direto no navegador do celular ou tablet e pode ser adicionado à tela inicial para abrir em tela cheia como um aplicativo.',
  },
  {
    q: 'Onde ficam salvos os dados das vendas?',
    a: 'Tudo fica guardado direto no próprio celular. Nenhuma venda é enviada para fora — e, no fim da festa, você compartilha o fechamento pronto pelo WhatsApp.',
  },
] as const;

/**
 * Public landing page at `/` introducing Caixa da Quermesse with an interactive
 * mini-caixa demo, live color theme switcher, 3-step guide, feature cards, and FAQ.
 */
export function LandingView() {
  const controller = useController();
  const state = useAppState();
  const navigate = useNavigate();

  const isInitialized = Boolean(state.config?.initialized);
  const [previewColor, setPreviewColor] = useState<string>(
    () => state.config?.themeColor ?? THEME_PRESETS[0].hex,
  );
  const [hasCustomPreviewColor, setHasCustomPreviewColor] = useState(false);
  const [isDark, setIsDark] = useState<boolean>(
    () =>
      state.config?.colorMode === 'dark' ||
      (typeof document !== 'undefined' && document.documentElement.dataset.colorMode === 'dark'),
  );
  const [startingSample, setStartingSample] = useState(false);

  const [demoCart, setDemoCart] = useState<Record<string, number>>(INITIAL_DEMO_CART);
  const [demoFeedback, setDemoFeedback] = useState<string | null>(null);
  const [openFaqIdx, setOpenFaqIdx] = useState<number>(0);

  const savedConfigRef = useRef(state.config);
  savedConfigRef.current = state.config;

  // Redirect incoming shared #import= / #closure= links straight to /app
  useEffect(() => {
    if (state.pendingImport || state.pendingClosureImport) {
      void navigate('/app', { replace: true });
    }
  }, [state.pendingImport, state.pendingClosureImport, navigate]);

  // Sync theme color and mode from saved config once loaded (unless user picked a preview)
  useEffect(() => {
    if (state.config?.colorMode) {
      setIsDark(state.config.colorMode === 'dark');
    }
    if (state.config?.themeColor && !hasCustomPreviewColor) {
      setPreviewColor(state.config.themeColor);
    }
  }, [state.config?.colorMode, state.config?.themeColor, hasCustomPreviewColor]);

  // Restore saved/default theme when leaving the landing page
  useEffect(() => {
    return () => {
      const cfg = savedConfigRef.current;
      applyM3Theme(cfg?.themeColor ?? THEME_PRESETS[0].hex, cfg?.colorMode ?? 'light');
    };
  }, []);

  const handleSelectThemeColor = (hex: string): void => {
    setHasCustomPreviewColor(true);
    setPreviewColor(hex);
    applyM3Theme(hex, isDark ? 'dark' : 'light');
  };

  const handleToggleColorMode = async (): Promise<void> => {
    const nextMode: ColorSchemeMode = isDark ? 'light' : 'dark';
    setIsDark(!isDark);
    await controller.toggleColorMode();
    applyM3Theme(previewColor, nextMode);
  };

  const handleLoadSampleAndOpen = async (): Promise<void> => {
    if (startingSample) {
      return;
    }
    setStartingSample(true);
    try {
      await controller.loadSampleEvent();
      void navigate('/app');
    } finally {
      setStartingSample(false);
    }
  };

  const handleDemoAdd = (productId: string): void => {
    setDemoFeedback(null);
    setDemoCart((prev) => ({
      ...prev,
      [productId]: (prev[productId] ?? 0) + 1,
    }));
  };

  const handleDemoClear = (): void => {
    setDemoCart({});
    setDemoFeedback(null);
  };

  let demoTotalCount = 0;
  let demoTotalCents = 0;
  for (const item of DEMO_PRODUCTS) {
    const qty = demoCart[item.id] ?? 0;
    demoTotalCount += qty;
    demoTotalCents += qty * item.priceCents;
  }

  const handleDemoCheckout = (): void => {
    if (demoTotalCents === 0) {
      setDemoFeedback('Toque em um produto acima para montar um pedido.');
      return;
    }
    const formattedTotal = formatCentsToBRL(demoTotalCents);
    setDemoCart({});
    setDemoFeedback(
      `Venda de ${formattedTotal} simulada! No aplicativo, o troco e o Pix aparecem na hora.`,
    );
  };

  return (
    <div className="min-h-[100dvh] bg-surface text-on-surface">
      {/* Sticky Navbar */}
      <header className="sticky top-0 z-30 border-b border-outline-variant/50 bg-surface/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <a href="#topo" className="flex min-w-0 items-center gap-2.5 text-on-surface">
            <BrandLogo className="h-10 w-10 shrink-0 rounded-2xl shadow-xs" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-sm font-bold tracking-tight sm:text-base">
                Caixa da Quermesse
              </p>
              <p className="truncate text-xs text-on-surface-variant">
                Gratuito e funciona sem internet
              </p>
            </div>
          </a>

          <nav
            aria-label="Navegação da página"
            className="hidden items-center gap-6 text-sm font-medium text-on-surface-variant md:flex"
          >
            <a href="#como-funciona" className="transition-colors hover:text-on-surface">
              Como funciona
            </a>
            <a href="#recursos" className="transition-colors hover:text-on-surface">
              Recursos
            </a>
            <a href="#personalizacao" className="transition-colors hover:text-on-surface">
              Personalização
            </a>
            <a href="#duvidas" className="transition-colors hover:text-on-surface">
              Dúvidas
            </a>
          </nav>

          <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
            <IconButton
              icon={isDark ? 'light_mode' : 'dark_mode'}
              aria-label="Alternar tema claro/escuro"
              onClick={() => void handleToggleColorMode()}
            />
            <Button className="px-4 py-2 text-xs sm:text-sm" onClick={() => void navigate('/app')}>
              {isInitialized ? 'Continuar no meu caixa' : 'Abrir o Caixa'}
            </Button>
          </div>
        </div>
      </header>

      <main>
        {/* Hero */}
        <section id="topo" className="mx-auto max-w-6xl px-4 pt-8 pb-12 sm:px-6 lg:pt-14 lg:pb-16">
          <div className="grid items-center gap-10 lg:grid-cols-12">
            {/* Left Copy */}
            <div className="space-y-6 lg:col-span-7">
              <div className="inline-flex flex-wrap items-center gap-2 rounded-full bg-primary-container px-3.5 py-1.5 text-xs font-semibold text-on-primary-container">
                <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
                <span>100% Gratuito • Sem cadastro • Funciona sem internet</span>
              </div>

              <h1 className="text-3xl font-extrabold leading-tight tracking-tight text-on-surface sm:text-5xl">
                O caixa rápido e sem internet para a sua{' '}
                <span className="text-primary">quermesse</span>
              </h1>

              <p className="max-w-xl text-base leading-relaxed text-on-surface-variant sm:text-lg">
                Transforme qualquer celular ou tablet dos voluntários em um caixa rápido em menos
                de 1 minuto. Sem mensalidade, sem depender do Wi-Fi da barraca e com fechamento
                pronto para enviar no WhatsApp.
              </p>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {isInitialized ? (
                  <Button
                    className="px-6 py-3"
                    icon="point_of_sale"
                    onClick={() => void navigate('/app')}
                  >
                    Abrir meu caixa
                  </Button>
                ) : (
                  <>
                    <Button
                      className="px-6 py-3"
                      icon="arrow_forward"
                      onClick={() => void navigate('/app/onboarding')}
                    >
                      Começar agora
                    </Button>
                    <Button
                      className="px-6 py-3"
                      variant="outlined"
                      icon="auto_awesome"
                      disabled={startingSample}
                      onClick={() => void handleLoadSampleAndOpen()}
                    >
                      Testar festa de exemplo
                    </Button>
                  </>
                )}
              </div>

              {/* Trust Strip */}
              <div className="grid grid-cols-3 gap-2.5 pt-1 sm:max-w-lg sm:gap-3">
                <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-low p-3">
                  <div className="text-sm font-extrabold text-on-surface sm:text-base">
                    &lt; 1 min
                  </div>
                  <div className="text-xs text-on-surface-variant">para abrir o caixa</div>
                </div>
                <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-low p-3">
                  <div className="text-sm font-extrabold text-on-surface sm:text-base">
                    Sem internet
                  </div>
                  <div className="text-xs text-on-surface-variant">não trava na barraca</div>
                </div>
                <div className="rounded-2xl border border-outline-variant/50 bg-surface-container-low p-3">
                  <div className="text-sm font-extrabold text-on-surface sm:text-base">R$ 0</div>
                  <div className="text-xs text-on-surface-variant">sem taxa ou plano</div>
                </div>
              </div>
            </div>

            {/* Right Interactive Mini-Caixa */}
            <div className="lg:col-span-5">
              <div className="mx-auto max-w-sm">
                <div className="rounded-[32px] border border-outline-variant/70 bg-surface-container-lowest p-3 shadow-lg">
                  <div className="overflow-hidden rounded-[24px] border border-outline-variant/50 bg-surface">
                    {/* Phone Header */}
                    <div className="flex items-center justify-between gap-2 border-b border-outline-variant/50 px-4 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <span
                          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-primary-container text-sm"
                          aria-hidden="true"
                        >
                          🎉
                        </span>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-on-surface">
                            Quermesse São José
                          </p>
                          <p className="truncate text-[11px] text-on-surface-variant">
                            Paróquia São José
                          </p>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-container px-2.5 py-1 text-[11px] font-semibold text-on-primary-container">
                        <span className="h-1.5 w-1.5 rounded-full bg-primary" aria-hidden="true" />
                        Sem internet OK
                      </span>
                    </div>

                    {/* Hint + Clear */}
                    <div className="flex items-center justify-between px-3.5 pt-2.5 pb-1">
                      <span className="text-xs font-medium text-on-surface-variant">
                        Toque nos itens para testar:
                      </span>
                      <button
                        type="button"
                        onClick={handleDemoClear}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        Limpar
                      </button>
                    </div>

                    {/* Product Grid */}
                    <div className="grid grid-cols-2 gap-2 p-3">
                      {DEMO_PRODUCTS.map((item) => {
                        const qty = demoCart[item.id] ?? 0;
                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleDemoAdd(item.id)}
                            aria-label={`${item.name} ${formatCentsToBRL(item.priceCents)}`}
                            className={`relative flex flex-col items-start rounded-2xl border p-2.5 text-left transition-transform active:scale-95 ${
                              qty > 0
                                ? 'border-primary bg-primary-container/25 ring-1 ring-primary'
                                : 'border-outline-variant/60 bg-surface-container-low hover:bg-surface-container'
                            }`}
                          >
                            {qty > 0 ? (
                              <span className="absolute top-2 right-2 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-xs font-bold text-on-primary">
                                {qty}
                              </span>
                            ) : null}
                            <span className="text-xl" aria-hidden="true">
                              {item.emoji}
                            </span>
                            <span className="mt-1 text-xs font-bold leading-tight text-on-surface">
                              {item.name}
                            </span>
                            <span className="text-xs tabular-nums text-on-surface-variant">
                              {formatCentsToBRL(item.priceCents)}
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    {demoFeedback ? (
                      <div
                        role="status"
                        className="mx-3 mb-2 rounded-2xl bg-secondary-container px-3 py-2 text-xs font-medium text-on-secondary-container"
                      >
                        {demoFeedback}
                      </div>
                    ) : null}

                    {/* Bottom Checkout Bar */}
                    <div className="p-3 pt-1">
                      <div className="flex items-center justify-between rounded-2xl bg-primary px-4 py-3 text-on-primary shadow-sm">
                        <div>
                          <div className="text-xs opacity-90">
                            {demoTotalCount} {demoTotalCount === 1 ? 'item' : 'itens'}
                          </div>
                          <div className="text-base font-bold tabular-nums">
                            {formatCentsToBRL(demoTotalCents)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleDemoCheckout}
                          className="rounded-xl bg-on-primary/20 px-3.5 py-2 text-xs font-bold text-on-primary transition hover:bg-on-primary/30"
                        >
                          Finalizar →
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
                <p className="mt-3 text-center text-xs text-on-surface-variant">
                  Simulação interativa da frente de caixa (toque nos produtos acima)
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Live Theme Personalization Strip */}
        <section id="personalizacao" className="mx-auto max-w-6xl px-4 pb-12 sm:px-6">
          <div className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-5 sm:p-7">
            <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
              <div className="space-y-1">
                <p className="text-xs font-bold uppercase tracking-wider text-primary">
                  Personalize do seu jeito
                </p>
                <h2 className="text-lg font-bold text-on-surface sm:text-xl">
                  Com a cor e a identidade da sua paróquia ou festa
                </h2>
                <p className="text-sm text-on-surface-variant">
                  Experimente trocar a cor abaixo — no aplicativo, todo o visual muda automaticamente
                  para combinar com a sua festa.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {THEME_PRESETS.map((preset) => {
                  const selected = previewColor.toLowerCase() === preset.hex.toLowerCase();
                  return (
                    <button
                      key={preset.hex}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => handleSelectThemeColor(preset.hex)}
                      className={`inline-flex items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                        selected
                          ? 'border-primary bg-primary text-on-primary shadow-xs'
                          : 'border-outline-variant bg-surface-container-lowest text-on-surface hover:bg-surface-container'
                      }`}
                    >
                      <span
                        className="h-3 w-3 rounded-full border border-white/60"
                        style={{ backgroundColor: preset.hex }}
                        aria-hidden="true"
                      />
                      <span>{preset.name}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        {/* How it works */}
        <section id="como-funciona" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Simples para qualquer voluntário
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
              Como funciona em 3 passos
            </h2>
          </div>

          <div className="grid gap-4 md:grid-cols-3">
            {HOW_IT_WORKS_STEPS.map((step) => (
              <article
                key={step.number}
                className="space-y-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-6"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-container text-sm font-extrabold text-on-primary-container">
                  {step.number}
                </div>
                <h3 className="text-base font-bold text-on-surface">{step.title}</h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  {step.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* Features Bento */}
        <section id="recursos" className="mx-auto max-w-6xl px-4 py-12 sm:px-6">
          <div className="mb-8 max-w-2xl">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Pensado para o ritmo real da barraca
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-on-surface sm:text-3xl">
              Tudo o que a equipe precisa, sem complicação
            </h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((feature) => (
              <article
                key={feature.title}
                className="space-y-2.5 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-5"
              >
                <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-primary-container text-on-primary-container">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                    {feature.icon}
                  </span>
                </div>
                <h3 className="text-sm font-bold text-on-surface">{feature.title}</h3>
                <p className="text-sm leading-relaxed text-on-surface-variant">
                  {feature.description}
                </p>
              </article>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section id="duvidas" className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
          <div className="mb-6 text-center">
            <p className="text-xs font-bold uppercase tracking-wider text-primary">
              Dúvidas frequentes
            </p>
            <h2 className="mt-1 text-2xl font-extrabold tracking-tight text-on-surface">
              Antes da festa começar
            </h2>
          </div>

          <div className="space-y-2.5">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaqIdx === idx;
              return (
                <div
                  key={item.q}
                  className="overflow-hidden rounded-2xl border border-outline-variant/60 bg-surface-container-low"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIdx(isOpen ? -1 : idx)}
                    className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-bold text-on-surface"
                  >
                    <span>{item.q}</span>
                    <span
                      className="material-symbols-outlined shrink-0 text-primary"
                      aria-hidden="true"
                    >
                      {isOpen ? 'remove' : 'add'}
                    </span>
                  </button>
                  {isOpen ? (
                    <div className="px-5 pb-4 text-sm leading-relaxed text-on-surface-variant">
                      {item.a}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 pt-6 pb-16 sm:px-6">
          <div className="rounded-3xl bg-primary p-8 text-center text-on-primary shadow-md sm:p-12">
            <h2 className="text-2xl font-extrabold tracking-tight sm:text-3xl">
              Pronto para organizar o caixa da próxima quermesse?
            </h2>
            <p className="mx-auto mt-3 max-w-xl text-sm opacity-90 sm:text-base">
              Abra direto no navegador, teste com a festa de exemplo e salve na tela inicial do
              celular.
            </p>
            <div className="mt-6 flex justify-center">
              <Button
                className="px-7 py-3.5 shadow-sm"
                variant="tonal"
                icon="point_of_sale"
                onClick={() => void navigate('/app')}
              >
                {isInitialized ? 'Abrir meu caixa' : 'Abrir o Caixa da Quermesse'}
              </Button>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-outline-variant/50 px-4 py-6 text-center text-xs text-on-surface-variant">
        Caixa da Quermesse • Feito para facilitar as vendas de paróquias, quermesses e festas
        comunitárias
      </footer>
    </div>
  );
}
