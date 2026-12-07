import '@testing-library/jest-dom/vitest';
import 'fake-indexeddb/auto';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('../src/infrastructure/theme/m3-theme-manager', () => ({
  applyM3Theme: vi.fn(),
  processLogoImage: vi.fn().mockResolvedValue('data:image/webp;base64,mock'),
}));

import { PWAManager } from '../src/infrastructure/pwa/pwa-manager';
import { IndexedDBRepository } from '../src/infrastructure/storage/indexeddb-repository';
import { AppShell } from '../src/ui/layout/AppShell';
import { ControllerProvider } from '../src/ui/store/controller-context';
import { UIController } from '../src/ui/store/ui-controller';

async function mountTestApp() {
  const repository = new IndexedDBRepository({
    dbName: `ui-flow-${Date.now()}-${Math.random()}`,
  });
  const pwaManager = new PWAManager(window);
  const controller = new UIController(repository, pwaManager);

  const utils = render(
    <ControllerProvider controller={controller}>
      <AppShell />
    </ControllerProvider>,
  );

  await controller.init();
  return { controller, ...utils };
}

describe('React UI critical flows', () => {
  afterEach(() => {
    cleanup();
  });

  it('walks through onboarding, cash opening, cash & fiado checkout, partial fiado settlement, cash closing, and consolidation', async () => {
    await mountTestApp();

    // 1. Onboarding: load sample event
    const sampleBtn = await screen.findByText('Carregar Evento de Exemplo');
    fireEvent.click(sampleBtn);

    expect(await screen.findByText('Caixa fechado')).toBeInTheDocument();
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

    // 5. Navigate to Sales history (lazy-loaded)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Vendas/ }));

    expect(await screen.findByText('2 vendas')).toBeInTheDocument();
    expect(screen.getByText('R$ 24,00')).toBeInTheDocument();
    expect(screen.getByText('Fiado: Maria')).toBeInTheDocument();

    // 6. Navigate to Fechamento (lazy-loaded), verify Caixa Aberto and partially settle Maria's fiado
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: /Fechamento/ }));

    expect(await screen.findByText('Caixa Aberto')).toBeInTheDocument();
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
    expect(screen.getByRole('button', { name: 'Fechamentos (1)' })).toBeInTheDocument();

    // 8. Consolidate the local closed session cleanly without duplication
    fireEvent.click(screen.getByRole('button', { name: 'Consolidar (0)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Incluir Deste Aparelho (+1)' }));

    expect(await screen.findByRole('button', { name: 'Consolidar (1)' })).toBeInTheDocument();
    expect(screen.getByText('Caixas Incluídos (1)')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Incluir Deste Aparelho/ })).not.toBeInTheDocument();
  });

  it('supports 2-tap cart clear confirmation and Admin Esgotado toggling with full-width Geral tab', async () => {
    await mountTestApp();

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
    const geralCard = orgInput.closest('.rounded-3xl');
    expect(geralCard).toHaveClass('w-full');
    expect(geralCard).not.toHaveClass('max-w-3xl');

    fireEvent.click(screen.getByRole('button', { name: 'Produtos' }));
    const switchBtn = await screen.findByRole('switch', {
      name: 'Marcar Pastel de Carne como esgotado',
    });
    fireEvent.click(switchBtn);
    await waitFor(() => {
      expect(switchBtn).toHaveAttribute('aria-checked', 'true');
    });

    fireEvent.click(screen.getByRole('button', { name: 'Voltar ao caixa' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /Pastel de Carne/ })).toBeDisabled();
    });
  });
});
