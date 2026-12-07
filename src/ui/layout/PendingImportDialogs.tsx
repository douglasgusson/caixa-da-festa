import { useNavigate } from 'react-router';
import { formatCashDifferenceLabel } from '../../domain/cash-session';
import { formatCentsToBRL } from '../../domain/currency';
import { Button, Dialog } from '../primitives';
import { useAppState, useController } from '../store/controller-context';

/**
 * Declarative confirmation modals triggered automatically by `#import=`, `#closure=`,
 * or OS-level `.json` file launchQueue events.
 */
export function PendingImportDialogs() {
  const controller = useController();
  const navigate = useNavigate();
  const { pendingImport, pendingClosureImport, consolidatedClosures } = useAppState();

  const closureSession = pendingClosureImport?.session;
  const shiftTitle = closureSession
    ? closureSession.label ||
      `Turno de ${new Date(closureSession.openedAt).toLocaleDateString('pt-BR')}`
    : '';
  const alreadyIncluded = closureSession
    ? consolidatedClosures.some((entry) => entry.id === closureSession.id)
    : false;
  const diffInfo = closureSession
    ? formatCashDifferenceLabel(closureSession.cashDifferenceCents)
    : null;

  return (
    <>
      <Dialog
        open={Boolean(pendingImport)}
        onClose={() => controller.cancelPendingImport()}
        headline="Importar Evento Recebido?"
        actions={
          <>
            <Button variant="text" onClick={() => controller.cancelPendingImport()}>
              Cancelar
            </Button>
            <Button
              onClick={async () => {
                await controller.confirmPendingImport();
                void navigate('/', { replace: true });
              }}
            >
              Importar
            </Button>
          </>
        }
      >
        {pendingImport ? (
          <div className="space-y-3">
            <p className="text-sm text-on-surface-variant">
              Este link/arquivo irá substituir a configuração e o catálogo de produtos atuais:
            </p>
            <div className="flex items-center gap-3 rounded-2xl bg-surface-container-low p-3">
              <span
                className="h-8 w-8 shrink-0 rounded-full"
                style={{ background: pendingImport.config.themeColor }}
              />
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-on-surface">
                  {pendingImport.config.eventName}
                </p>
                <p className="truncate text-xs text-on-surface-variant">
                  {pendingImport.config.organizationName} • {pendingImport.products.length} produtos
                </p>
              </div>
            </div>
          </div>
        ) : null}
      </Dialog>

      <Dialog
        open={Boolean(pendingClosureImport)}
        onClose={() => controller.cancelPendingClosureImport()}
        headline="Somar Fechamento Recebido?"
        actions={
          <>
            <Button variant="text" onClick={() => controller.cancelPendingClosureImport()}>
              Cancelar
            </Button>
            <Button
              onClick={async () => {
                await controller.confirmPendingClosureImport();
                void navigate('/fechamento/consolidar');
              }}
            >
              {alreadyIncluded ? 'Ver Consolidação' : 'Somar na Consolidação'}
            </Button>
          </>
        }
      >
        {pendingClosureImport && closureSession && diffInfo ? (
          <div className="space-y-3">
            <p className="text-sm text-on-surface-variant">
              Este link contém o fechamento de caixa abaixo para consolidar com os demais:
            </p>
            <div className="space-y-1 rounded-2xl bg-surface-container-low p-3">
              <p className="truncate text-sm font-bold text-on-surface">{shiftTitle}</p>
              <p className="text-xs text-on-surface-variant">
                {pendingClosureImport.eventName} • {pendingClosureImport.organizationName}
              </p>
              {closureSession.operatorName ? (
                <p className="text-xs text-on-surface-variant">
                  Responsável: {closureSession.operatorName}
                </p>
              ) : null}
              <p className="pt-1 text-xs font-semibold text-on-surface">
                Vendas: {formatCentsToBRL(closureSession.summary.totalRevenueCents)} (
                {closureSession.summary.totalOrders} ped.) • Contado:{' '}
                {formatCentsToBRL(closureSession.countedCashCents)} ({diffInfo.label})
              </p>
            </div>
            {alreadyIncluded ? (
              <p className="rounded-2xl bg-secondary-container px-3 py-2 text-xs font-semibold text-on-secondary-container">
                Este fechamento já foi somado anteriormente na consolidação.
              </p>
            ) : null}
          </div>
        ) : null}
      </Dialog>
    </>
  );
}
