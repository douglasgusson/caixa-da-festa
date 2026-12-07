import { useController } from '../../store/controller-context';
import QrScannerDialog, { type QrScanOutcome } from '../qr/QrScannerDialog';

export interface ScanQrDialogProps {
  open: boolean;
  onClose: () => void;
  onOpenManualImport: () => void;
}

/**
 * Lazy-loaded QR scanner configured for summing multi-device cash closures sequentially.
 */
export default function ScanQrDialog({
  open,
  onClose,
  onOpenManualImport,
}: ScanQrDialogProps) {
  const controller = useController();

  const handleDecode = async (rawValue: string): Promise<QrScanOutcome> => {
    try {
      const payload = controller.parseClosureInput(rawValue);
      const result = await controller.importClosurePayload(payload, 'imported');
      const shiftTitle = payload.session.label || payload.session.operatorName || 'Fechamento';
      if (result.ok) {
        return {
          text: `"${shiftTitle}" somado! Você pode escanear o próximo caixa ou concluir.`,
          tone: 'success',
        };
      }
      if (result.duplicate) {
        return {
          text: `"${shiftTitle}" já estava incluído na consolidação.`,
          tone: 'info',
        };
      }
      return {
        text: result.error ?? 'Não foi possível incluir este fechamento.',
        tone: 'error',
      };
    } catch {
      return {
        text: 'QR Code lido não contém um fechamento válido do Caixa da Quermesse.',
        tone: 'error',
      };
    }
  };

  return (
    <QrScannerDialog
      open={open}
      onClose={onClose}
      title="Ler QR de Fechamento"
      defaultHint="Aponte a câmera para o QR Code exibido no outro celular."
      closeLabel="Concluir"
      manualActionLabel="Colar Link / .json"
      onOpenManual={onOpenManualImport}
      onDecode={handleDecode}
    />
  );
}
