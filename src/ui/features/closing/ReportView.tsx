import { lazy, Suspense, useMemo, useState } from 'react';
import { getActiveSession, getClosedSessions } from '../../../domain/cash-session';
import { buildSaleSummaryReport } from '../../../domain/report-aggregator';
import type { CashRegisterSession, FiadoDebtorSummary } from '../../../domain/types';
import type { ReportSubTab } from '../../layout/AppShell';
import { PinConfirmDialog } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';
import { ImportClosureDialog } from '../consolidation/ImportClosureDialog';
import { ConsolidateTab } from '../consolidation/ConsolidateTab';
import { ActiveSessionView } from './ActiveSessionView';
import { CloseCashDialog } from './CloseCashDialog';
import { ClosedSessionEmptyView } from './ClosedSessionEmptyView';
import { ClosureDetailDialog } from './ClosureDetailDialog';
import { ClosureHistoryList } from './ClosureHistoryList';
import { OpenCashDialog } from './OpenCashDialog';
import { SettleFiadoDialog } from './SettleFiadoDialog';

const ShareClosureDialog = lazy(() => import('../consolidation/ShareClosureDialog'));
const ScanQrDialog = lazy(() => import('../consolidation/ScanQrDialog'));

type ReportModalState =
  | null
  | { type: 'open-cash' }
  | { type: 'close-cash'; session: CashRegisterSession }
  | { type: 'detail'; session: CashRegisterSession }
  | { type: 'share-qr'; session: CashRegisterSession }
  | { type: 'settle-fiado'; debtor: FiadoDebtorSummary }
  | { type: 'clear-sales' }
  | { type: 'delete-closure'; sessionId: string }
  | { type: 'scan-qr' }
  | { type: 'import-closure' }
  | { type: 'clear-consolidate' };

export interface ReportViewProps {
  subTab: ReportSubTab;
  onSubTabChange: (tab: ReportSubTab) => void;
}

/**
 * Cash Closing & Consolidation view with three sub-tabs ("Caixa Atual",
 * "Fechamentos", "Consolidar") and lazy-loaded QR/camera modals.
 */
export function ReportView({ subTab, onSubTabChange }: ReportViewProps) {
  const controller = useController();
  const state = useAppState();
  const [activeModal, setActiveModal] = useState<ReportModalState>(null);

  const activeSession = getActiveSession(state.sessions);
  const closedSessions = useMemo(() => getClosedSessions(state.sessions), [state.sessions]);
  const globalReport = useMemo(() => buildSaleSummaryReport(state.sales), [state.sales]);
  const config = state.config;
  const requiresPin = Boolean(config?.adminPin);

  const tabs: Array<{ id: ReportSubTab; label: string }> = [
    { id: 'current', label: 'Caixa Atual' },
    { id: 'history', label: `Fechamentos (${closedSessions.length})` },
    { id: 'consolidate', label: `Consolidar (${state.consolidatedClosures.length})` },
  ];

  return (
    <>
      <div className="flex flex-col gap-4 pb-6">
        <div className="no-scrollbar flex gap-2 overflow-x-auto pb-0.5">
          {tabs.map((tab) => {
            const active = subTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => onSubTabChange(tab.id)}
                className={`shrink-0 rounded-full px-4 py-2 text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'border border-outline-variant bg-surface-container-low text-on-surface-variant'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {subTab === 'current' ? (
          activeSession ? (
            <ActiveSessionView
              session={activeSession}
              allSales={state.sales}
              config={config}
              fiadoDebtors={globalReport.fiadoDebtors}
              onCloseCash={(session) => setActiveModal({ type: 'close-cash', session })}
              onSettleFiado={(debtor) => setActiveModal({ type: 'settle-fiado', debtor })}
              onClearSales={() => setActiveModal({ type: 'clear-sales' })}
            />
          ) : (
            <ClosedSessionEmptyView
              allSales={state.sales}
              closedCount={closedSessions.length}
              config={config}
              fiadoDebtors={globalReport.fiadoDebtors}
              onOpenCash={() => setActiveModal({ type: 'open-cash' })}
              onGoHistory={() => onSubTabChange('history')}
              onSettleFiado={(debtor) => setActiveModal({ type: 'settle-fiado', debtor })}
            />
          )
        ) : null}

        {subTab === 'history' ? (
          <ClosureHistoryList
            closedSessions={closedSessions}
            config={config}
            onGoCurrent={() => onSubTabChange('current')}
            onDetail={(session) => setActiveModal({ type: 'detail', session })}
            onShareQr={(session) => setActiveModal({ type: 'share-qr', session })}
            onDelete={(sessionId) => setActiveModal({ type: 'delete-closure', sessionId })}
          />
        ) : null}

        {subTab === 'consolidate' ? (
          <ConsolidateTab
            consolidatedEntries={state.consolidatedClosures}
            localClosedSessions={closedSessions}
            config={config}
            onScanQr={() => setActiveModal({ type: 'scan-qr' })}
            onImportManual={() => setActiveModal({ type: 'import-closure' })}
            onClearAll={() => setActiveModal({ type: 'clear-consolidate' })}
          />
        ) : null}
      </div>

      <OpenCashDialog
        open={activeModal?.type === 'open-cash'}
        onClose={() => setActiveModal(null)}
      />

      <CloseCashDialog
        open={activeModal?.type === 'close-cash'}
        session={activeModal?.type === 'close-cash' ? activeModal.session : undefined}
        allSales={state.sales}
        onClose={() => setActiveModal(null)}
        onClosed={(closedSession) => {
          onSubTabChange('history');
          setActiveModal({ type: 'detail', session: closedSession });
        }}
      />

      <ClosureDetailDialog
        open={activeModal?.type === 'detail'}
        session={activeModal?.type === 'detail' ? activeModal.session : undefined}
        config={config}
        onClose={() => setActiveModal(null)}
        onShareQr={(session) => setActiveModal({ type: 'share-qr', session })}
      />

      <SettleFiadoDialog
        open={activeModal?.type === 'settle-fiado'}
        debtor={activeModal?.type === 'settle-fiado' ? activeModal.debtor : undefined}
        onClose={() => setActiveModal(null)}
      />

      <PinConfirmDialog
        open={activeModal?.type === 'clear-sales'}
        headline="Zerar todas as vendas?"
        description="Esta ação apaga o histórico de vendas deste aparelho. Os produtos, configurações e registros de fechamentos anteriores serão mantidos."
        requiresPin={requiresPin}
        onClose={() => setActiveModal(null)}
        onConfirm={(pin) => controller.clearAllSales(pin)}
      />

      <PinConfirmDialog
        open={activeModal?.type === 'delete-closure'}
        headline="Remover este fechamento?"
        description="O registro consolidado deste turno será apagado do histórico de fechamentos."
        requiresPin={requiresPin}
        onClose={() => setActiveModal(null)}
        onConfirm={(pin) =>
          controller.deleteClosedSession(
            activeModal?.type === 'delete-closure' ? activeModal.sessionId : '',
            pin,
          )
        }
      />

      <PinConfirmDialog
        open={activeModal?.type === 'clear-consolidate'}
        headline="Limpar consolidação?"
        description="Remove os fechamentos somados nesta tela de consolidação. Os seus fechamentos locais na aba Fechamentos não serão apagados."
        requiresPin={false}
        onClose={() => setActiveModal(null)}
        onConfirm={async () => {
          await controller.clearConsolidatedClosures();
          return { ok: true };
        }}
      />

      <ImportClosureDialog
        open={activeModal?.type === 'import-closure'}
        onClose={() => setActiveModal(null)}
      />

      <Suspense fallback={null}>
        {activeModal?.type === 'share-qr' ? (
          <ShareClosureDialog
            open
            session={activeModal.session}
            config={config}
            onClose={() => setActiveModal(null)}
          />
        ) : null}

        {activeModal?.type === 'scan-qr' ? (
          <ScanQrDialog
            open
            onClose={() => setActiveModal(null)}
            onOpenManualImport={() => setActiveModal({ type: 'import-closure' })}
          />
        ) : null}
      </Suspense>
    </>
  );
}
