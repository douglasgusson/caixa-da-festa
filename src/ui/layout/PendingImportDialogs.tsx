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
  const { config, pendingImport, pendingClosureImport, consolidatedClosures } = useAppState();
  const isFirstSetup = !config?.initialized;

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
        headline={
          isFirstSetup ? 'Bem-vindo à equipe!' : 'Atualizar cardápio deste aparelho?'
        }
        actions={
          <>
            <Button variant="text" onClick={() => controller.cancelPendingImport()}>
              {isFirstSetup ? 'Agora não' : 'Cancelar'}
            </Button>
            <Button
              onClick={async () => {
                await controller.confirmPendingImport();
                void navigate('/app', { replace: true });
              }}
            >
              {isFirstSetup ? 'Começar a Vender' : 'Atualizar Cardápio'}
            </Button>
          </>
        }
      >
        {pendingImport ? (
          <div className="space-y-3">
            <p className="text-sm text-on-surface-variant">
              {isFirstSetup
                ? 'Você recebeu o cardápio pronto para ajudar no caixa:'
                : 'Os produtos e preços deste aparelho serão atualizados para a versão abaixo. Suas vendas já registradas não serão apagadas.'}
            </p>
            <div className="space-y-2.5 rounded-2xl bg-surface-container-low p-3.5">
              <div className="flex items-center gap-3">
                <span
                  className="h-8 w-8 shrink-0 rounded-full"
                  style={{ background: pendingImport.config.themeColor }}
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-on-surface">
                    {pendingImport.config.eventName}
                  </p>
                  <p className="truncate text-xs text-on-surface-variant">
                    {pendingImport.config.organizationName} • {pendingImport.products.length}{' '}
                    {pendingImport.products.length === 1 ? 'produto' : 'produtos'}
                  </p>
                </div>
              </div>

              {pendingImport.products.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {pendingImport.products.slice(0, 4).map((product) => (
                    <span
                      key={product.id}
                      className="rounded-full bg-surface-container px-2.5 py-1 text-[11px] font-medium text-on-surface"
                    >
                      {product.emoji ? `${product.emoji} ` : ''}
                      {product.name}
                    </span>
                  ))}
                  {pendingImport.products.length > 4 ? (
                    <span className="rounded-full bg-surface-container-highest px-2.5 py-1 text-[11px] font-semibold text-on-surface-variant">
                      +{pendingImport.products.length - 4} itens
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>

            {isFirstSetup ? (
              <p className="text-xs font-medium text-primary">
                Não precisa cadastrar nada — você já entra pronto para atender.
              </p>
            ) : null}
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
                void navigate('/app/fechamento/consolidar');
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
