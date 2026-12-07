import { useState } from 'react';
import { useNavigate } from 'react-router';
import type { SharePayload } from '../../../domain/types';
import { Button, TextField } from '../../primitives';
import { useController } from '../../store/controller-context';

/**
 * Event configuration & product catalog sharing tab (`#import=...` URL & `.json` export/import).
 */
export function ShareTab() {
  const controller = useController();
  const navigate = useNavigate();
  const [importText, setImportText] = useState('');
  const [importPreview, setImportPreview] = useState<SharePayload | null>(null);
  const [importError, setImportError] = useState('');

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <section className="flex flex-col gap-2.5 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <h3 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
          Enviar para Voluntários
        </h3>
        <p className="text-xs text-on-surface-variant">
          O link comprimido compartilha nome, cores, categorias e catálogo. O arquivo .json também
          inclui a logo.
        </p>
        <Button icon="link" onClick={() => void controller.copyShareLink()}>
          Copiar Link de Importação
        </Button>
        <Button variant="outlined" icon="download" onClick={() => controller.exportJson()}>
          Exportar .json
        </Button>
      </section>

      <section className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
        <h3 className="text-sm font-bold uppercase tracking-wide text-on-surface-variant">
          Importar Configuração
        </h3>

        <TextField
          label="Colar link (#import=...) ou JSON"
          multiline
          rows={2}
          value={importText}
          onChange={setImportText}
        />

        <div className="flex flex-wrap gap-2">
          <Button
            variant="tonal"
            onClick={() => {
              try {
                setImportPreview(controller.parseImportText(importText));
                setImportError('');
              } catch (err) {
                setImportPreview(null);
                setImportError(err instanceof Error ? err.message : 'Falha ao ler link/JSON.');
              }
            }}
          >
            Pré-visualizar Link
          </Button>

          <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-outline px-4 py-2 text-sm font-medium text-primary hover:bg-surface-container">
            <span className="material-symbols-outlined text-[18px]">upload_file</span>
            <span>Escolher .json</span>
            <input
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={async (ev) => {
                const file = ev.target.files?.[0];
                ev.target.value = '';
                if (!file) {
                  return;
                }
                try {
                  const text = await file.text();
                  setImportPreview(controller.parseImportText(text));
                  setImportError('');
                } catch (err) {
                  setImportPreview(null);
                  setImportError(err instanceof Error ? err.message : 'Arquivo .json inválido.');
                }
              }}
            />
          </label>
        </div>

        {importError ? <p className="text-xs font-semibold text-error">{importError}</p> : null}

        {importPreview ? (
          <div className="rounded-2xl border border-primary/40 bg-primary-container/30 p-3 text-sm">
            <p className="font-bold text-on-surface">{importPreview.config.eventName}</p>
            <p className="text-xs text-on-surface-variant">
              {importPreview.config.organizationName} • {importPreview.products.length} produtos
            </p>
            <div className="mt-2.5 flex gap-2">
              <Button
                onClick={async () => {
                  const payload = importPreview;
                  setImportPreview(null);
                  await controller.applyImportedPayload(payload);
                  void navigate('/', { replace: true });
                }}
              >
                Aplicar Importação
              </Button>
              <Button
                variant="text"
                onClick={() => {
                  setImportPreview(null);
                  setImportError('');
                }}
              >
                Cancelar
              </Button>
            </div>
          </div>
        ) : null}
      </section>
    </div>
  );
}
