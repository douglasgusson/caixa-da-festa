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
import { IndexedDBRepository } from '../src/infrastructure/storage/indexeddb-repository';
import { createAppRoutes } from '../src/ui/router/routes';
import { ControllerProvider } from '../src/ui/store/controller-context';
import { UIController } from '../src/ui/store/ui-controller';

const mountedControllers: UIController[] = [];

async function mountTestApp(initialEntries: string[] = ['/']) {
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

    // 1. Onboarding: redirected to /onboarding, load sample event -> back to /
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/onboarding');
    });
    const sampleBtn = await screen.findByText('Carregar Evento de Exemplo');
    fireEvent.click(sampleBtn);

    expect(await screen.findByText('Caixa fechado')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');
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

    // 5. Navigate to Sales history (lazy Data route /vendas)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Vendas/ }));

    expect(await screen.findByText('2 vendas')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/vendas');
    expect(screen.getByText('R$ 24,00')).toBeInTheDocument();
    expect(screen.getByText('Fiado: Maria')).toBeInTheDocument();

    // 6. Navigate to Fechamento (lazy Data route /fechamento/atual), verify Caixa Aberto and partially settle Maria's fiado
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Fechamento/ }));

    expect(await screen.findByText('Caixa Aberto')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/fechamento/atual');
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
    expect(router.state.location.pathname).toBe('/fechamento/historico');
    expect(screen.getByRole('link', { name: 'Fechamentos (1)' })).toBeInTheDocument();

    // 8. Consolidate the local closed session cleanly without duplication
    fireEvent.click(screen.getByRole('link', { name: 'Consolidar (0)' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Incluir Deste Aparelho (+1)' }));
    expect(router.state.location.pathname).toBe('/fechamento/consolidar');

    expect(await screen.findByRole('link', { name: 'Consolidar (1)' })).toBeInTheDocument();
    expect(screen.getByText('Caixas Incluídos (1)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Incluir Deste Aparelho/ })).not.toBeInTheDocument();
  });

  it('supports 2-tap cart clear confirmation and Admin Esgotado toggling with full-width Geral tab', async () => {
    const { router } = await mountTestApp();

    fireEvent.click(await screen.findByText('Carregar Evento de Exemplo'));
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
    expect(router.state.location.pathname).toBe('/gestao/geral');
    const geralCard = orgInput.closest('.rounded-3xl');
    expect(geralCard).toHaveClass('w-full');
    expect(geralCard).not.toHaveClass('max-w-3xl');

    fireEvent.click(screen.getByRole('link', { name: 'Produtos' }));
    const switchBtn = await screen.findByRole('switch', {
      name: 'Marcar Pastel de Carne como esgotado',
    });
    expect(router.state.location.pathname).toBe('/gestao/produtos');
    fireEvent.click(switchBtn);
    await waitFor(() => {
      expect(switchBtn).toHaveAttribute('aria-checked', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao caixa' }));
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
      expect(screen.getByRole('button', { name: /Pastel de Carne/ })).toBeDisabled();
    });
  });

  it('handles Data Mode guards, browser back navigation, fallback redirect, and #closure import routing', async () => {
    // 1. Deep link while uninitialized redirects cleanly to /onboarding
    const { router } = await mountTestApp(['/gestao/produtos']);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/onboarding');
    });

    // 2. Initialize sample event and test navigating between routes + back (-1)
    fireEvent.click(await screen.findByText('Carregar Evento de Exemplo'));
    expect(await screen.findByText('Pastel de Carne')).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/');

    await router.navigate('/vendas');
    expect(await screen.findByText('0 vendas')).toBeInTheDocument();

    await router.navigate('/fechamento/consolidar');
    expect(await screen.findByRole('button', { name: /Ler QR Code/ })).toBeInTheDocument();
    expect(router.state.location.pathname).toBe('/fechamento/consolidar');

    await router.navigate(-1);
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/vendas');
    });

    // 3. Unknown route redirects cleanly back to POS /
    await router.navigate('/rota-inexistente');
    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/');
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
      expect(router.state.location.pathname).toBe('/fechamento/consolidar');
    });
    expect(await screen.findByText('Caixas Incluídos (1)')).toBeInTheDocument();
  });
});
