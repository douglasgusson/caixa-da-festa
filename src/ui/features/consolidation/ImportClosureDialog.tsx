import { useEffect, useState } from 'react';
import { Button, Dialog, TextField } from '../../primitives';
import { useController } from '../../store/controller-context';

export interface ImportClosureDialogProps {
  open: boolean;
  onClose: () => void;
}

interface FeedbackState {
  text: string;
  tone: 'success' | 'info' | 'error';
}

/**
 * Manual closure import modal supporting pasted `#closure=` links, WhatsApp messages,
 * JSON strings, and multi-file `.json` selection.
 */
export function ImportClosureDialog({ open, onClose }: ImportClosureDialogProps) {
  const controller = useController();
  const [rawInput, setRawInput] = useState('');
  const [feedback, setFeedback] = useState<FeedbackState | null>(null);

  useEffect(() => {
    if (!open) {
      return;
    }
    setRawInput('');
    setFeedback(null);
  }, [open]);

  if (!open) {
    return null;
  }

  const handleImportText = async (): Promise<void> => {
    try {
      const payload = controller.parseClosureInput(rawInput);
      const result = await controller.importClosurePayload(payload, 'imported');
      if (result.ok) {
        setRawInput('');
        const shiftTitle = payload.session.label || payload.session.operatorName || 'Fechamento';
        setFeedback({
          text: `"${shiftTitle}" somado à consolidação!`,
          tone: 'success',
        });
      } else if (result.duplicate) {
        setFeedback({
          text: 'Este fechamento já foi incluído anteriormente.',
          tone: 'info',
        });
      }
    } catch (err) {
      setFeedback({
        text: err instanceof Error ? err.message : 'Link ou conteúdo inválido.',
        tone: 'error',
      });
    }
  };

  const handleFilesSelected = async (fileList: FileList | null): Promise<void> => {
    const files = fileList ? Array.from(fileList) : [];
    if (files.length === 0) {
      return;
    }

    let added = 0;
    let duplicates = 0;
    let invalid = 0;

    for (const file of files) {
      try {
        const text = await file.text();
        const payload = controller.parseClosureInput(text);
        const result = await controller.importClosurePayload(payload, 'imported');
        if (result.ok) {
          added += 1;
        } else if (result.duplicate) {
          duplicates += 1;
        }
      } catch {
        invalid += 1;
      }
    }

    const parts: string[] = [];
    if (added > 0) {
      parts.push(`${added} ${added === 1 ? 'somado' : 'somados'}`);
    }
    if (duplicates > 0) {
      parts.push(`${duplicates} ${duplicates === 1 ? 'já incluído' : 'já incluídos'}`);
    }
    if (invalid > 0) {
      parts.push(`${invalid} ${invalid === 1 ? 'arquivo inválido' : 'arquivos inválidos'}`);
    }

    setFeedback({
      text: parts.join(' • ') || 'Nenhum arquivo processado.',
      tone: added > 0 ? 'success' : invalid > 0 ? 'error' : 'info',
    });
  };

  const feedbackClass =
    feedback?.tone === 'error'
      ? 'bg-error-container text-on-error-container'
      : feedback?.tone === 'success'
        ? 'bg-primary-container text-on-primary-container'
        : 'bg-secondary-container text-on-secondary-container';

  return (
    <Dialog
      open={open}
      onClose={onClose}
      headline={
        <div className="flex items-center gap-2">
          <span className="material-symbols-outlined text-primary">input</span>
          <span>Importar Fechamento</span>
        </div>
      }
      actions={<Button onClick={onClose}>Concluir</Button>}
    >
      <div className="flex flex-col gap-3.5">
        <p className="text-xs text-on-surface-variant">
          Cole a mensagem/link recebido pelo WhatsApp ou selecione um ou mais arquivos{' '}
          <code>.json</code> exportados pelos outros caixas.
        </p>

        <TextField
          label="Link #closure=..., mensagem ou JSON"
          multiline
          rows={3}
          value={rawInput}
          onChange={setRawInput}
        />

        <div className="flex items-center justify-between gap-2">
          <Button variant="tonal" onClick={() => void handleImportText()}>
            Somar Link Colado
          </Button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline-variant bg-surface-container-low px-3.5 py-2 text-xs font-semibold text-on-surface hover:bg-surface-container">
            <span className="material-symbols-outlined text-[18px]">upload_file</span>
            <span>Escolher .json</span>
            <input
              type="file"
              accept=".json,application/json"
              multiple
              className="hidden"
              onChange={(ev) => {
                const files = ev.target.files;
                void handleFilesSelected(files).then(() => {
                  ev.target.value = '';
                });
              }}
            />
          </label>
        </div>

        {feedback ? (
          <p className={`rounded-2xl px-3 py-2 text-xs font-semibold ${feedbackClass}`}>
            {feedback.text}
          </p>
        ) : null}
      </div>
    </Dialog>
  );
}
