import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/infrastructure/theme/m3-theme-manager', () => ({
  applyM3Theme: vi.fn(),
  processLogoImage: vi.fn().mockResolvedValue('data:image/webp;base64,mock'),
}));

import { createClosureSharePayload } from '../src/domain/consolidation';
import { createSampleEvent } from '../src/domain/sample-event';
import type { CashRegisterSession } from '../src/domain/types';
import { PWAManager } from '../src/infrastructure/pwa/pwa-manager';
import { buildClosureShareUrl } from '../src/infrastructure/share/closure-share-service';
import { buildShareUrl, createSharePayload } from '../src/infrastructure/share/share-service';
import { IndexedDBRepository } from '../src/infrastructure/storage/indexeddb-repository';
import { createAppRoutes } from '../src/ui/router/routes';
import { ControllerProvider } from '../src/ui/store/controller-context';
import { UIController } from '../src/ui/store/ui-controller';

const mountedControllers: UIController[] = [];

async function mountTestApp(initialEntries: string[] = ['/app']) {
  const repository = new IndexedDBRepository({
    dbName: `ui-flow-${Date.now()}-${Math.random()}`,
  });
  const pwaManager = new PWAManager(window);
  const controller = new UIController(repository, pwaManager);
  mountedControllers.push(controller);
  const router = createMemoryRouter(createAppRoutes(), { initialEntries });

  const utils = render(
    <ControllerProvider controller={controller}>
      <RouterProvider router={router} />
    </ControllerProvider>,
  );

  await controller.init();
  return { controller, router, ...utils };
}

describe('React UI critical flows', () => {
  afterEach(() => {
    while (mountedControllers.length > 0) {
      mountedControllers.pop()?.destroy();
    }
    cleanup();
    window.history.replaceState(null, '', '/');
  });

  it('walks through onboarding, cash opening, cash & fiado checkout, partial fiado settlement, cash closing, and consolidation', async () => {
    const { router } = await mountTestApp();

    // 1. Onboarding: redirected to /app/onboarding, load sample event -> back to /app
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/onboarding');
    });
    const sampleBtn = await screen.findByText('Quero só testar o aplicativo');
    fireEvent.click(sampleBtn);

    expect(await screen.findByText('Caixa fechado')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app');
    expect(screen.getByText('Pastel de Carne')).toBeInTheDocument();

    // 2. Open cash register with R$ 100,00 initial balance and shift label
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Caixa' }));
    const openDialog = await screen.findByRole('dialog');
    fireEvent.click(within(openDialog).getByRole('button', { name: 'R$ 100' }));
    fireEvent.change(within(openDialog).getByLabelText('Identificação do turno (opcional)'), {
      target: { value: 'Turno Teste' },
    });
    fireEvent.click(within(openDialog).getByRole('button', { name: 'Abrir Caixa' }));

    await waitFor(() => {
      expect(screen.queryByText('Caixa fechado')).not.toBeInTheDocument();
    });

    // 3. Add items to cart and checkout in cash (R$ 14,00 paid with R$ 20,00 -> R$ 6,00 change)
    fireEvent.click(screen.getByRole('button', { name: /Pastel de Carne/ }));
    fireEvent.click(screen.getByRole('button', { name: /Água Mineral/ }));
    expect(screen.getByText('2 itens')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }));
    const payDialog1 = await screen.findByRole('dialog');
    fireEvent.click(within(payDialog1).getByRole('button', { name: 'R$ 20' }));
    expect(within(payDialog1).getByText('R$ 6,00')).toBeInTheDocument();
    fireEvent.click(within(payDialog1).getByRole('button', { name: /Confirmar • R\$ 14,00/ }));

    await waitFor(() => {
      expect(screen.getByText('Carrinho vazio')).toBeInTheDocument();
    });

    // 4. Register a Fiado sale (R$ 10,00 for Maria)
    fireEvent.click(screen.getByRole('button', { name: /Pastel de Carne/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }));
    const payDialog2 = await screen.findByRole('dialog');
    fireEvent.click(within(payDialog2).getByRole('button', { name: 'Fiado' }));
    fireEvent.change(within(payDialog2).getByLabelText('Nome de quem ficou devendo'), {
      target: { value: 'Maria' },
    });
    fireEvent.click(within(payDialog2).getByRole('button', { name: 'Registrar Fiado' }));

    await waitFor(() => {
      expect(screen.getByText('Carrinho vazio')).toBeInTheDocument();
    });

    // 5. Navigate to Sales history (lazy Data route /app/vendas)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Vendas/ }));

    expect(await screen.findByText('2 vendas')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/vendas');
    expect(screen.getByText('R$ 24,00')).toBeInTheDocument();
    expect(screen.getByText('Fiado: Maria')).toBeInTheDocument();

    // 6. Navigate to Fechamento (lazy Data route /app/fechamento/atual), verify Caixa Aberto and partially settle Maria's fiado
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Fechamento/ }));

    expect(await screen.findByText('Caixa Aberto')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/fechamento/atual');
    expect(screen.getByText('R$ 114,00')).toBeInTheDocument(); // 100 initial + 14 cash

    fireEvent.click(screen.getByRole('button', { name: 'Receber' }));
    const settleDialog = await screen.findByRole('dialog');
    fireEvent.click(within(settleDialog).getByRole('button', { name: /50%/ }));
    fireEvent.click(within(settleDialog).getByRole('button', { name: 'Pix' }));
    fireEvent.click(within(settleDialog).getByRole('button', { name: /Abater • R\$ 5,00/ }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 7. Close cash register with exact counted cash
    fireEvent.click(screen.getByRole('button', { name: 'Fechar Caixa' }));
    const closeDialog = await screen.findByRole('dialog');
    fireEvent.click(within(closeDialog).getByRole('button', { name: /Bateu exato/ }));
    fireEvent.click(within(closeDialog).getByRole('button', { name: 'Confirmar Fechamento' }));

    const detailDialog = await waitFor(() => {
      const dialog = screen.getByRole('dialog');
      expect(within(dialog).getByText('Turno Teste')).toBeInTheDocument();
      return dialog;
    });
    expect(within(detailDialog).getByText('Batido (R$ 0,00)')).toBeInTheDocument();
    fireEvent.click(within(detailDialog).getByRole('button', { name: 'Fechar' }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });
    expect(router.state.location.pathname).toBe('/app/fechamento/historico');
    expect(screen.getByRole('link', { name: 'Fechamentos (1)' })).toBeInTheDocument();

    // Streamlined card actions: Detalhes + Enviar + Remover fechamento icon (no cluttered WhatsApp/Copiar)
    expect(screen.getByRole('button', { name: 'Remover fechamento' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Detalhes' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Enviar' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'WhatsApp' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Copiar' })).not.toBeInTheDocument();

    // Unified Enviar Fechamento hub with "Para Consolidar" and "Resumo em Texto" tabs
    fireEvent.click(screen.getByRole('button', { name: 'Enviar' }));
    const sendDialog = await screen.findByRole('dialog');
    expect(within(sendDialog).getByText('Enviar Fechamento')).toBeInTheDocument();
    expect(within(sendDialog).getByRole('tab', { name: /Para Consolidar/ })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await waitFor(() => {
      expect(sendDialog.querySelector('svg')).not.toBeNull();
    });
    fireEvent.click(within(sendDialog).getByRole('tab', { name: /Resumo em Texto/ }));
    expect(
      within(sendDialog).getByRole('button', { name: 'Enviar resumo no WhatsApp' }),
    ).toBeInTheDocument();
    expect(within(sendDialog).getByRole('button', { name: 'Copiar texto' })).toBeInTheDocument();
    fireEvent.click(within(sendDialog).getByRole('button', { name: 'Fechar' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    // 8. Consolidate the local closed session cleanly without duplication
    fireEvent.click(screen.getByRole('link', { name: 'Consolidar (0)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Incluir (+1)' }));
    expect(router.state.location.pathname).toBe('/app/fechamento/consolidar');

    expect(await screen.findByRole('link', { name: 'Consolidar (1)' })).toBeInTheDocument();
    expect(screen.getByText('Caixas Incluídos (1)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Incluir \(/ })).not.toBeInTheDocument();
  });

  it('supports 2-tap cart clear confirmation and Admin Esgotado toggling with full-width Geral tab', async () => {
    const { router } = await mountTestApp();

    fireEvent.click(await screen.findByText('Quero só testar o aplicativo'));
    const pastelCard = await screen.findByRole('button', { name: /Pastel de Carne/ });
    fireEvent.click(pastelCard);

    // 2-tap cart clear confirmation
    fireEvent.click(screen.getByRole('button', { name: 'Limpar carrinho' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar limpar carrinho' }));
    expect(screen.getByText('Carrinho vazio')).toBeInTheDocument();

    // Navigate to Admin -> verify full-width Geral card -> switch to Produtos and toggle Esgotado
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Gestão/ }));

    const orgInput = await screen.findByLabelText('Igreja ou Instituição');
    expect(router.state.location.pathname).toBe('/app/gestao/geral');
    const geralCard = orgInput.closest('.rounded-3xl');
    expect(geralCard).toHaveClass('w-full');
    expect(geralCard).not.toHaveClass('max-w-3xl');

    fireEvent.click(screen.getByRole('link', { name: 'Produtos' }));
    const switchBtn = await screen.findByRole('switch', {
      name: 'Marcar Pastel de Carne como esgotado',
    });
    expect(router.state.location.pathname).toBe('/app/gestao/produtos');
    fireEvent.click(switchBtn);
    await waitFor(() => {
      expect(switchBtn).toHaveAttribute('aria-checked', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao caixa' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
      expect(screen.getByRole('button', { name: /Pastel de Carne/ })).toBeDisabled();
    });
  });

  it('handles Data Mode guards, browser back navigation, fallback redirect, and #closure import routing', async () => {
    // 1. Deep link while uninitialized redirects cleanly to /app/onboarding
    const { router } = await mountTestApp(['/app/gestao/produtos']);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/onboarding');
    });

    // 2. Initialize sample event and test navigating between routes + back (-1)
    fireEvent.click(await screen.findByText('Quero só testar o aplicativo'));
    expect(await screen.findByText('Pastel de Carne')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app');

    await router.navigate('/app/vendas');
    expect(await screen.findByText('0 vendas')).toBeInTheDocument();

    await router.navigate('/app/fechamento/consolidar');
    expect(await screen.findByRole('button', { name: /Ler QR Code/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/fechamento/consolidar');

    await router.navigate(-1);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/vendas');
    });

    // 3. Unknown /app route redirects cleanly back to POS /app
    await router.navigate('/app/rota-inexistente');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
    });

    // 4. Incoming #closure= link opens modal and redirects to /fechamento/consolidar upon confirmation
    const sample = createSampleEvent();
    const closedSession: CashRegisterSession = {
      id: 'sess-external-1',
      openedAt: 1_700_000_000_000,
      openingCashCents: 10_000,
      label: 'Barraca Pastel',
      operatorName: 'João',
      status: 'closed',
      closing: {
        closedAt: 1_700_010_000_000,
        countedCashCents: 15_000,
        expectedCashCents: 15_000,
        cashDifferenceCents: 0,
        priorFiadoReceipts: { cash: 0, pix: 0, debit: 0, credit: 0 },
        summary: {
          totalRevenueCents: 5_000,
          totalOrders: 4,
          byPaymentMethod: {
            cash: { count: 4, totalCents: 5_000, percentage: 100 },
            pix: { count: 0, totalCents: 0, percentage: 0 },
            debit: { count: 0, totalCents: 0, percentage: 0 },
            credit: { count: 0, totalCents: 0, percentage: 0 },
            fiado: { count: 0, totalCents: 0, percentage: 0 },
          },
          productRanking: [],
          fiadoDebtors: [],
        },
      },
    };
    const closureUrl = buildClosureShareUrl(
      createClosureSharePayload(sample.config, closedSession),
      'https://cantina.example.com/',
    );
    window.location.hash = `#${closureUrl.split('#')[1]}`;
    fireEvent(window, new Event('hashchange'));

    const closureDialog = await screen.findByRole('dialog');
    expect(within(closureDialog).getByText('Somar Fechamento Recebido?')).toBeInTheDocument();
    fireEvent.click(within(closureDialog).getByRole('button', { name: 'Somar na Consolidação' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/fechamento/consolidar');
    });
    expect(await screen.findByText('Caixas Incluídos (1)')).toBeInTheDocument();
  });

  it('supports Volunteer onboarding, #import= arrival flow, and isolated /app/voluntarios menu shortcut', async () => {
    const { router } = await mountTestApp();

    // 1. Onboarding role selection: Volunteer option opens guided camera/WhatsApp setup
    fireEvent.click(await screen.findByText('Sou voluntário — vou ajudar na festa'));
    expect(
      await screen.findByRole('button', { name: 'Apontar câmera para o QR Code' }),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Voltar' }));

    // 2. Incoming #import= on uninitialized device shows welcoming 1-tap arrival modal
    const sample = createSampleEvent();
    const shareUrl = buildShareUrl(
      createSharePayload(sample.config, sample.products, false),
      'https://cantina.example.com/',
    );
    window.location.hash = `#${shareUrl.split('#')[1]}`;
    fireEvent(window, new Event('hashchange'));

    const welcomeDialog = await screen.findByRole('dialog');
    expect(within(welcomeDialog).getByText('Bem-vindo à equipe!')).toBeInTheDocument();
    fireEvent.click(within(welcomeDialog).getByRole('button', { name: 'Começar a Vender' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
    });
    expect(await screen.findByText('Pastel de Carne')).toBeInTheDocument();

    // 3. Direct shortcut in top menu opens isolated /app/voluntarios route
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Voluntários/ }));

    expect(await screen.findByText('Adicionar Voluntário')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/voluntarios');

    // 4. Step "Voluntário está aqui comigo" renders inline QR + 2-step guide
    fireEvent.click(screen.getByRole('button', { name: /Voluntário está aqui comigo/ }));
    const qrHeading = await screen.findByText('Mostre este QR Code ao voluntário');
    const qrSection = qrHeading.closest('section');
    expect(qrSection).not.toBeNull();
    await waitFor(() => {
      expect(qrSection?.querySelector('svg')).not.toBeNull();
    });
    fireEvent.click(screen.getByRole('button', { name: /Trocar forma de envio/ }));

    // 5. Step "Enviar pelo WhatsApp" shows invite actions
    fireEvent.click(await screen.findByRole('button', { name: /Enviar pelo WhatsApp/ }));
    expect(await screen.findByRole('button', { name: 'Enviar no WhatsApp' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Copiar convite' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Trocar forma de envio/ }));

    // 6. Expanding "Mais opções" reveals Ler QR Code and .json backup
    fireEvent.click(await screen.findByText('Mais opções (backup e receber cardápio)'));
    expect(screen.getByRole('button', { name: 'Ler QR Code' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Salvar cópia com logo (.json)' }),
    ).toBeInTheDocument();

    // 7. Legacy /app/gestao/compartilhar redirects cleanly to /app/voluntarios
    await router.navigate('/app/gestao/compartilhar');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/voluntarios');
    });
  });

  it('renders public landing page at /, runs interactive mini-caixa, avoids jargon, and handles #import= redirect', async () => {
    const { router } = await mountTestApp(['/']);

    // 1. Stays on / without redirecting to /app/onboarding and displays Caixa da Quermesse
    expect(await screen.findByText(/O caixa rápido e sem internet/)).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');

    const pageText = document.body.textContent ?? '';
    expect(pageText).toContain('Caixa da Quermesse');
    expect(pageText).not.toMatch(/\b(PWA|offline-first|IndexedDB)\b/i);

    // 2. Interactive mini-caixa adds items, simulates checkout, and clears
    expect(screen.getByText('R$ 22,00')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Espetinho/ }));
    expect(screen.getByText('R$ 34,00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Finalizar →' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Venda de R$ 34,00 simulada!');
    expect(screen.getByText('R$ 0,00')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Pastel/ }));
    expect(screen.getByText('1 item')).toBeInTheDocument();
    expect(screen.getAllByText('R$ 8,00')).toHaveLength(2);
    fireEvent.click(screen.getByRole('button', { name: 'Limpar' }));
    expect(screen.getByText('R$ 0,00')).toBeInTheDocument();

    // 3. Clicking "Testar festa de exemplo" loads sample event and goes to /app
    fireEvent.click(screen.getByRole('button', { name: 'Testar festa de exemplo' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
    });
    expect(await screen.findByText('Pastel de Carne')).toBeInTheDocument();

    // 4. Revisiting / when already initialized shows "Abrir meu caixa" without resetting event
    await router.navigate('/');
    expect(await screen.findByRole('button', { name: 'Continuar no meu caixa' })).toBeInTheDocument();
    const [openMyPosBtn] = screen.getAllByRole('button', { name: 'Abrir meu caixa' });
    expect(screen.queryByRole('button', { name: 'Testar festa de exemplo' })).not.toBeInTheDocument();
    fireEvent.click(openMyPosBtn);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
    });

    // 5. Opening / with #import= redirects to /app and displays import dialog
    await router.navigate('/');
    await screen.findByRole('button', { name: 'Continuar no meu caixa' });
    const sample = createSampleEvent();
    const shareUrl = buildShareUrl(
      createSharePayload(sample.config, sample.products, false),
      'https://quermesse.example.com/app',
    );
    window.location.hash = `#${shareUrl.split('#')[1]}`;
    fireEvent(window, new Event('hashchange'));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
    });
    expect(await screen.findByRole('dialog')).toBeInTheDocument();
  });

  it('supports isolated End Event flow: forces open cash, starts new event keeping/resetting products, and resets device', async () => {
    const { router } = await mountTestApp();

    // 1. Load sample event, open cash, register 1 sale, and mark Pastel as sold out
    fireEvent.click(await screen.findByText('Quero só testar o aplicativo'));
    expect(await screen.findByText('Pastel de Carne')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Abrir Caixa' }));
    const openDialog = await screen.findByRole('dialog');
    fireEvent.click(within(openDialog).getByRole('button', { name: 'R$ 100' }));
    fireEvent.click(within(openDialog).getByRole('button', { name: 'Abrir Caixa' }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole('button', { name: /Pastel de Carne/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Cobrar' }));
    const payDialog = await screen.findByRole('dialog');
    fireEvent.click(within(payDialog).getByRole('button', { name: /Confirmar • R\$ 10,00/ }));
    await waitFor(() => {
      expect(screen.getByText('Carrinho vazio')).toBeInTheDocument();
    });

    await router.navigate('/app/gestao/produtos');
    const switchBtn = await screen.findByRole('switch', {
      name: 'Marcar Pastel de Carne como esgotado',
    });
    fireEvent.click(switchBtn);
    await waitFor(() => {
      expect(switchBtn).toHaveAttribute('aria-checked', 'true');
    });

    // 2. Navigate to Geral -> click "Finalizar Evento e Iniciar Novo" -> isolated /app/gestao/encerrar-evento
    fireEvent.click(screen.getByRole('link', { name: 'Geral' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Finalizar Evento e Iniciar Novo' }));

    expect(await screen.findByText('Há um caixa aberto neste momento')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/app/gestao/encerrar-evento');
    expect(screen.getByRole('button', { name: 'Ir fechar o caixa' })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: 'Produtos' })).not.toBeInTheDocument();

    // 3. Force continuation -> step 2 -> keep products and start "Festa do Padroeiro 2027"
    fireEvent.click(screen.getByRole('button', { name: 'Continuar para novo evento' }));
    expect(
      screen.getByRole('radio', { name: /Novo evento com o mesmo cardápio/ }),
    ).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByText(/incluindo o caixa aberto agora/)).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Nome do novo evento'), {
      target: { value: 'Festa do Padroeiro 2027' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar e Iniciar Novo Evento' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app');
    });
    expect(await screen.findByText('Festa do Padroeiro 2027')).toBeInTheDocument();
    expect(screen.getByText('Caixa fechado')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Pastel de Carne/ })).not.toBeDisabled();

    await router.navigate('/app/vendas');
    expect(await screen.findByText('0 vendas')).toBeInTheDocument();

    // 4. Fresh products option wipes products and lands on /app/gestao/produtos
    await router.navigate('/app/gestao/encerrar-evento');
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar para novo evento' }));
    fireEvent.click(screen.getByRole('radio', { name: /Novo evento com cardápio do zero/ }));
    fireEvent.change(screen.getByLabelText('Nome do novo evento'), {
      target: { value: 'Quermesse Nova' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar e Cadastrar Produtos' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/gestao/produtos');
    });
    expect(await screen.findByRole('link', { name: 'Produtos' })).toBeInTheDocument();
    expect(screen.queryByText('Pastel de Carne')).not.toBeInTheDocument();

    // 5. Full reset option clears everything and returns to /app/onboarding
    await router.navigate('/app/gestao/encerrar-evento');
    fireEvent.click(await screen.findByRole('button', { name: 'Continuar para novo evento' }));
    fireEvent.click(screen.getByRole('radio', { name: /Zerar aparelho completamente/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Zerar Aparelho Completamente' }));

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/app/onboarding');
    });
    expect(await screen.findByText('Sou voluntário — vou ajudar na festa')).toBeInTheDocument();
  });
});
