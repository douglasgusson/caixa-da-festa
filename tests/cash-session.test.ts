import { describe, expect, it } from 'vitest';
import {
  closeCashSession,
  computeSessionMetrics,
  formatCashDifferenceLabel,
  formatSessionWhatsAppReport,
  getActiveSession,
  getClosedSessions,
  openCashSession,
  validateCloseSessionInput,
  validateOpenSessionInput,
} from '../src/domain/cash-session';
import type { AppConfig, CashRegisterSession, Sale } from '../src/domain/types';

const sampleConfig: AppConfig = {
  id: 'default',
  initialized: true,
  organizationName: 'Paróquia São José',
  eventName: 'Festa do Padroeiro',
  themeColor: '#1e40af',
  colorMode: 'light',
  categories: ['Salgados', 'Bebidas'],
};

describe('cash-session', () => {
  it('validates opening and closing session inputs', () => {
    expect(validateOpenSessionInput({ openingCashCents: -1 }).valid).toBe(false);
    expect(validateOpenSessionInput({ openingCashCents: 10.5 }).valid).toBe(false);
    expect(validateOpenSessionInput({ openingCashCents: '100' }).valid).toBe(false);

    const validOpenZero = validateOpenSessionInput({
      openingCashCents: 0,
      label: '   ',
      operatorName: 123,
    });
    expect(validOpenZero).toEqual({
      valid: true,
      data: { openingCashCents: 0 },
    });

    const validOpenFull = validateOpenSessionInput({
      openingCashCents: 10000,
      label: '  Sábado Noite  ',
      operatorName: '  Maria  ',
    });
    expect(validOpenFull).toEqual({
      valid: true,
      data: {
        openingCashCents: 10000,
        label: 'Sábado Noite',
        operatorName: 'Maria',
      },
    });

    expect(validateCloseSessionInput({ countedCashCents: -50 }).valid).toBe(false);
    expect(validateCloseSessionInput({ countedCashCents: Number.NaN }).valid).toBe(false);

    expect(validateCloseSessionInput({ countedCashCents: 0, closingNotes: '  ' })).toEqual({
      valid: true,
      data: { countedCashCents: 0 },
    });

    expect(
      validateCloseSessionInput({
        countedCashCents: 25500,
        closingNotes: '  Retirada de R$ 50  ',
      }),
    ).toEqual({
      valid: true,
      data: { countedCashCents: 25500, closingNotes: 'Retirada de R$ 50' },
    });
  });

  it('opens sessions, computes expected drawer cash with prior fiado receipts, and closes with reconciliation', () => {
    const session = openCashSession({
      id: 'caixa-2',
      openingCashCents: 10000, // R$ 100,00
      label: 'Domingo Almoço',
      operatorName: 'João',
      openedAt: 1_780_000_000_000,
    });

    expect(session.status).toBe('open');
    expect(session.openingCashCents).toBe(10000);

    const fallbackTimestampSession = openCashSession({
      id: 'caixa-temp',
      openingCashCents: 0,
    });
    expect(fallbackTimestampSession.openedAt).toBeGreaterThan(0);

    const sales: Sale[] = [
      // Sale from current session paid in cash (R$ 25,00)
      {
        id: 's1',
        sessionId: 'caixa-2',
        timestamp: 1_780_000_100_000,
        paymentMethod: 'cash',
        totalCents: 2500,
        amountPaidCents: 5000,
        changeCents: 2500,
        items: [{ productId: 'p1', name: 'Pastel', priceCents: 1250, quantity: 2 }],
      },
      // Sale from current session paid via Pix (R$ 15,00)
      {
        id: 's2',
        sessionId: 'caixa-2',
        timestamp: 1_780_000_200_000,
        paymentMethod: 'pix',
        totalCents: 1500,
        items: [{ productId: 'p2', name: 'Refri', priceCents: 750, quantity: 2 }],
      },
      // Fiado opened in current session (R$ 10,00)
      {
        id: 's3',
        sessionId: 'caixa-2',
        timestamp: 1_780_000_300_000,
        paymentMethod: 'fiado',
        debtorName: 'Ana',
        totalCents: 1000,
        items: [{ productId: 'p3', name: 'Canjica', priceCents: 1000, quantity: 1 }],
      },
      // Prior session fiado partially/fully settled during caixa-2 (R$ 20 cash + R$ 10 pix)
      {
        id: 's-old-fiado',
        sessionId: 'caixa-1',
        timestamp: 1_779_900_000_000,
        paymentMethod: 'fiado',
        debtorName: 'Pedro',
        totalCents: 3000,
        items: [{ productId: 'p4', name: 'Espetinho', priceCents: 1500, quantity: 2 }],
        fiadoPayments: [
          {
            id: 'fp-1',
            sessionId: 'caixa-2',
            timestamp: 1_780_000_400_000,
            paymentMethod: 'cash',
            amountCents: 2000,
          },
          {
            id: 'fp-2',
            sessionId: 'caixa-2',
            timestamp: 1_780_000_500_000,
            paymentMethod: 'pix',
            amountCents: 1000,
          },
          {
            id: 'fp-other',
            sessionId: 'caixa-3',
            timestamp: 1_780_000_600_000,
            paymentMethod: 'cash',
            amountCents: 500,
          },
        ],
      },
      // Sale from another session (should not enter caixa-2 summary)
      {
        id: 's-other',
        sessionId: 'caixa-1',
        timestamp: 1_779_910_000_000,
        paymentMethod: 'cash',
        totalCents: 9900,
        items: [{ productId: 'p1', name: 'Pastel', priceCents: 1000, quantity: 9 }],
      },
    ];

    const metrics = computeSessionMetrics(session, sales);
    expect(metrics.sessionSales.map((s) => s.id)).toEqual(['s1', 's2', 's3']);
    expect(metrics.report.totalOrders).toBe(3);
    expect(metrics.report.totalRevenueCents).toBe(5000);
    expect(metrics.priorFiadoReceipts).toEqual({
      cash: 2000,
      pix: 1000,
      debit: 0,
      credit: 0,
    });
    expect(metrics.priorFiadoTotalCents).toBe(3000);
    expect(metrics.cashInflowsCents).toBe(4500); // R$ 25,00 sales + R$ 20,00 prior fiado
    expect(metrics.expectedCashCents).toBe(14500); // R$ 100,00 initial + R$ 45,00 cash

    const liveText = formatSessionWhatsAppReport(
      sampleConfig,
      session,
      sales,
      new Date(1_780_000_900_000),
    );
    expect(liveText).toContain('*PARCIAL DE CAIXA - Festa do Padroeiro*');
    expect(liveText).toContain('Turno: Domingo Almoço');
    expect(liveText).toContain('Responsável: João');
    expect(liveText).toContain('- Saldo Inicial: R$ 100,00');
    expect(liveText).toContain('- Entradas em Dinheiro: R$ 45,00');
    expect(liveText).toContain('- Esperado em Caixa: R$ 145,00');
    expect(liveText).toContain('*Recebimentos de Fiado Anterior:*');
    expect(liveText).toContain('- Dinheiro: R$ 20,00');
    expect(liveText).toContain('- Pix: R$ 10,00');
    expect(liveText).toContain('*Fiado (A Receber neste Turno):*');
    expect(liveText).toContain('- Ana: R$ 10,00 (1 pedido)');

    // Close with a R$ 5,00 surplus (counted R$ 150,00)
    const closed = closeCashSession(session, sales, {
      countedCashCents: 15000,
      closingNotes: 'Sobra de troco conferida',
      closedAt: 1_780_001_000_000,
    });

    expect(closed.status).toBe('closed');
    expect(closed.closing).toMatchObject({
      closedAt: 1_780_001_000_000,
      expectedCashCents: 14500,
      countedCashCents: 15000,
      cashDifferenceCents: 500,
      closingNotes: 'Sobra de troco conferida',
    });

    const closedText = formatSessionWhatsAppReport(sampleConfig, closed);
    expect(closedText).toContain('*FECHAMENTO DE CAIXA - Festa do Padroeiro*');
    expect(closedText).toContain('- Contado em Caixa: R$ 150,00');
    expect(closedText).toContain('- Diferença: Sobra de +R$ 5,00');
    expect(closedText).toContain('*Observações:* Sobra de troco conferida');
  });

  it('handles empty open session reports, difference labels, and active/closed sorting', () => {
    expect(formatCashDifferenceLabel(0)).toEqual({
      status: 'exact',
      label: 'Batido (R$ 0,00)',
    });
    expect(formatCashDifferenceLabel(350)).toEqual({
      status: 'surplus',
      label: 'Sobra de +R$ 3,50',
    });
    expect(formatCashDifferenceLabel(-200)).toEqual({
      status: 'shortage',
      label: 'Falta de -R$ 2,00',
    });

    const open1 = openCashSession({ id: 'o1', openingCashCents: 0, openedAt: 1000 });
    const open2 = openCashSession({ id: 'o2', openingCashCents: 5000, openedAt: 2000 });
    const closedOlder = closeCashSession(
      openCashSession({ id: 'c1', openingCashCents: 0, openedAt: 500 }),
      [],
      { countedCashCents: 0, closedAt: 900 },
    );
    const closedNewer = closeCashSession(
      openCashSession({ id: 'c2', openingCashCents: 5000, openedAt: 1500 }),
      [],
      { countedCashCents: 5000 },
    );
    const closedNoMeta: CashRegisterSession = {
      id: 'c0',
      status: 'closed',
      openedAt: 100,
      openingCashCents: 0,
    };

    expect(getActiveSession([closedOlder])).toBeUndefined();
    expect(getActiveSession([open1, open2, closedOlder])?.id).toBe('o2');
    expect(getClosedSessions([open1, closedOlder, closedNewer, closedNoMeta]).map((s) => s.id)).toEqual([
      'c2',
      'c1',
      'c0',
    ]);

    const emptyOpenText = formatSessionWhatsAppReport(sampleConfig, open1, [], new Date(5000));
    expect(emptyOpenText).toContain('Nenhuma venda registrada.');
    expect(emptyOpenText).not.toContain('Recebimentos de Fiado Anterior');
  });
});
