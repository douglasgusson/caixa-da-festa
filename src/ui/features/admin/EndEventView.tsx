import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';
import { getActiveSession, getClosedSessions } from '../../../domain/cash-session';
import {
  buildConsolidatedReport,
  formatConsolidatedWhatsAppReport,
} from '../../../domain/consolidation';
import { formatCentsToBRL } from '../../../domain/currency';
import { buildSaleSummaryReport, formatWhatsAppReport } from '../../../domain/report-aggregator';
import { Button, copyReportText, shareReportText, TextField } from '../../primitives';
import { useAppState, useController } from '../../store/controller-context';

type EndEventStep = 'review' | 'choose';
type NextEventMode = 'keep-products' | 'fresh-products' | 'reset-all';

/**
 * Isolated 2-step flow (`/app/gestao/encerrar-evento`) to review warnings/backups
 * and transition cleanly from the finished festival to the next event or a full reset.
 */
export function EndEventView() {
  const controller = useController();
  const state = useAppState();
  const navigate = useNavigate();

  const [step, setStep] = useState<EndEventStep>('review');
  const [mode, setMode] = useState<NextEventMode>('keep-products');
  const [nextEventName, setNextEventName] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const config = state.config;
  const activeSession = getActiveSession(state.sessions);
  const closedSessions = useMemo(() => getClosedSessions(state.sessions), [state.sessions]);
  const globalReport = useMemo(() => buildSaleSummaryReport(state.sales), [state.sales]);

  const fiadoTotalCents = useMemo(
    () => globalReport.fiadoDebtors.reduce((sum, debtor) => sum + debtor.totalCents, 0),
    [globalReport.fiadoDebtors],
  );

  const hasConsolidated = state.consolidatedClosures.length > 0;
  const summaryReportText = useMemo(() => {
    if (!config) {
      return '';
    }
    if (hasConsolidated) {
      const consolidated = buildConsolidatedReport(state.consolidatedClosures);
      return formatConsolidatedWhatsAppReport(config, consolidated);
    }
    return formatWhatsAppReport(config, globalReport);
  }, [config, hasConsolidated, state.consolidatedClosures, globalReport]);

  if (!config) {
    return null;
  }

  const handleConfirm = async (): Promise<void> => {
    if (submitting) {
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      if (mode === 'reset-all') {
        await controller.resetAll();
        return;
      }

      const keepProducts = mode === 'keep-products';
      const result = await controller.startNewEvent({
        eventName: nextEventName,
        keepProducts,
      });

      if (!result.ok) {
        setError(result.error ?? 'Não foi possível iniciar o novo evento.');
        return;
      }

      void navigate(keepProducts ? '/app' : '/app/gestao/produtos', { replace: true });
    } finally {
      setSubmitting(false);
    }
  };

  const options: Array<{
    id: NextEventMode;
    title: string;
    description: string;
    icon: string;
    badge?: string;
    danger?: boolean;
  }> = [
    {
      id: 'keep-products',
      title: 'Novo evento com o mesmo cardápio',
      badge: 'Recomendado',
      icon: 'inventory_2',
      description: `Mantém instituição, logo, cores, PIN e os ${state.products.length} produtos (todos liberados). Apaga vendas, turnos e fechamentos.`,
    },
    {
      id: 'fresh-products',
      title: 'Novo evento com cardápio do zero',
      icon: 'playlist_add',
      description:
        'Mantém instituição, logo, cores e PIN. Apaga vendas, turnos, fechamentos e todos os produtos.',
    },
    {
      id: 'reset-all',
      title: 'Zerar aparelho completamente',
      icon: 'delete_forever',
      danger: true,
      description:
        'Apaga tudo (configurações, logo, produtos, vendas e fechamentos) e volta à tela inicial.',
    },
  ];

  const totalSessionsCount = state.sessions.length;
  const clearedParts = [
    `${state.sales.length} ${state.sales.length === 1 ? 'venda' : 'vendas'}`,
    `${totalSessionsCount} ${totalSessionsCount === 1 ? 'turno/fechamento' : 'turnos/fechamentos'}${
      activeSession ? ' (incluindo o caixa aberto agora)' : ''
    }`,
    `${state.consolidatedClosures.length} ${
      state.consolidatedClosures.length === 1 ? 'caixa consolidado' : 'caixas consolidados'
    }`,
    ...(mode !== 'keep-products'
      ? [`${state.products.length} ${state.products.length === 1 ? 'produto' : 'produtos'}`]
      : []),
    ...(mode === 'reset-all' ? ['configurações, logo, cores e PIN da festa'] : []),
  ];

  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 pb-8">
      <div className="flex items-center">
        {step === 'review' ? (
          <Button
            variant="text"
            icon="arrow_back"
            onClick={() => void navigate('/app/gestao/geral')}
          >
            Voltar para Gestão
          </Button>
        ) : (
          <Button
            variant="text"
            icon="arrow_back"
            onClick={() => {
              setStep('review');
              setError('');
            }}
          >
            Voltar para conferência
          </Button>
        )}
      </div>

      <div className="flex items-center gap-3 rounded-2xl border border-outline-variant/60 bg-surface-container-low px-4 py-3">
        <span
          className="h-8 w-8 shrink-0 rounded-full"
          style={{ background: config.themeColor }}
        />
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-bold text-on-surface">{config.eventName}</p>
          <p className="truncate text-xs text-on-surface-variant">
            {config.organizationName} • {state.sales.length}{' '}
            {state.sales.length === 1 ? 'venda' : 'vendas'} • {closedSessions.length}{' '}
            {closedSessions.length === 1 ? 'fechamento' : 'fechamentos'} • {state.products.length}{' '}
            {state.products.length === 1 ? 'produto' : 'produtos'}
            {hasConsolidated ? ` • ${state.consolidatedClosures.length} consolidado(s)` : ''}
          </p>
        </div>
      </div>

      {step === 'review' ? (
        <>
          {activeSession ? (
            <div className="flex flex-col gap-3 rounded-2xl border border-error/40 bg-error-container/40 p-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-2.5">
                <span className="material-symbols-outlined shrink-0 text-[20px] text-error">
                  warning
                </span>
                <div>
                  <p className="text-xs font-bold text-on-error-container">
                    Há um caixa aberto neste momento
                  </p>
                  <p className="mt-0.5 text-xs text-on-error-container/90">
                    Você pode fechar o caixa antes ou continuar mesmo assim para forçar o
                    encerramento.
                  </p>
                </div>
              </div>
              <Button
                variant="tonal"
                icon="lock"
                className="shrink-0"
                onClick={() => void navigate('/app/fechamento/atual')}
              >
                Ir fechar o caixa
              </Button>
            </div>
          ) : null}

          {fiadoTotalCents > 0 ? (
            <div className="flex items-start gap-2.5 rounded-2xl border border-outline-variant/70 bg-secondary-container/50 p-3.5 text-on-secondary-container">
              <span className="material-symbols-outlined shrink-0 text-[20px]">receipt_long</span>
              <p className="text-xs">
                Há <strong>{formatCentsToBRL(fiadoTotalCents)}</strong> em fiado a receber (
                {globalReport.fiadoDebtors.length}{' '}
                {globalReport.fiadoDebtors.length === 1 ? 'pessoa' : 'pessoas'}). Lembre-se de
                enviar ou anotar o relatório antes de apagar.
              </p>
            </div>
          ) : null}

          <section className="flex flex-col gap-3 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
            <div>
              <h2 className="text-sm font-bold text-on-surface">
                Guardar resumo antes de apagar (opcional)
              </h2>
              <p className="mt-0.5 text-xs text-on-surface-variant">
                Salve a prestação de contas ou uma cópia do cardápio antes de limpar os dados do
                evento atual.
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="tonal"
                icon="send"
                onClick={() =>
                  void shareReportText(`Resumo Final - ${config.eventName}`, summaryReportText)
                }
              >
                Enviar resumo no WhatsApp
              </Button>
              <Button
                variant="outlined"
                icon="content_copy"
                onClick={() =>
                  void copyReportText(
                    summaryReportText,
                    controller,
                    'Resumo final copiado para a área de transferência!',
                  )
                }
              >
                Copiar resumo
              </Button>
              <Button
                variant="outlined"
                icon="download"
                onClick={() => controller.exportJson()}
              >
                Salvar backup (.json)
              </Button>
            </div>
          </section>

          <div className="flex items-start gap-2.5 rounded-2xl border border-outline-variant/60 bg-surface-container p-3.5 text-xs text-on-surface-variant">
            <span className="material-symbols-outlined shrink-0 text-[18px] text-primary">
              info
            </span>
            <p>
              Ao finalizar este evento, as vendas, turnos e fechamentos salvos neste aparelho serão
              apagados definitivamente.
            </p>
          </div>

          <Button className="w-full" icon="arrow_forward" onClick={() => setStep('choose')}>
            Continuar para novo evento
          </Button>
        </>
      ) : (
        <>
          <div className="px-1">
            <h1 className="text-lg font-bold text-on-surface">
              Como deseja iniciar o próximo evento?
            </h1>
            <p className="mt-0.5 text-xs text-on-surface-variant">
              Escolha o que deve ser mantido e o que será apagado deste aparelho.
            </p>
          </div>

          <div role="radiogroup" className="flex flex-col gap-2.5">
            {options.map((option) => {
              const selected = mode === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  role="radio"
                  aria-checked={selected}
                  onClick={() => {
                    setMode(option.id);
                    setError('');
                  }}
                  className={`flex items-start gap-3.5 rounded-3xl border p-4 text-left transition-colors ${
                    selected
                      ? option.danger
                        ? 'border-error bg-error-container/25'
                        : 'border-primary bg-primary-container/25'
                      : 'border-outline-variant/70 bg-surface-container-low hover:bg-surface-container'
                  }`}
                >
                  <div
                    className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                      selected
                        ? option.danger
                          ? 'bg-error text-on-error'
                          : 'bg-primary text-on-primary'
                        : 'bg-surface-container-highest text-on-surface-variant'
                    }`}
                  >
                    <span className="material-symbols-outlined text-[20px]">{option.icon}</span>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="text-sm font-bold text-on-surface">{option.title}</p>
                      {option.badge ? (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                          {option.badge}
                        </span>
                      ) : null}
                    </div>
                    <p className="mt-0.5 text-xs text-on-surface-variant">{option.description}</p>
                  </div>
                </button>
              );
            })}
          </div>

          {mode !== 'reset-all' ? (
            <div className="rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4">
              <TextField
                label="Nome do novo evento"
                placeholder="Ex: Festa do Padroeiro 2026"
                value={nextEventName}
                onChange={(val) => {
                  setNextEventName(val);
                  setError('');
                }}
              />
            </div>
          ) : null}

          <section className="space-y-2 rounded-3xl border border-outline-variant/60 bg-surface-container-low p-4 text-xs">
            <h2 className="font-bold uppercase tracking-wide text-on-surface-variant">
              Resumo do que vai acontecer
            </h2>
            <p className="text-on-surface">
              <strong>O que será apagado:</strong> {clearedParts.join(', ')}.
            </p>
            <p className="text-on-surface-variant">
              <strong>O que será mantido:</strong>{' '}
              {mode === 'reset-all'
                ? 'Nada será mantido — o aparelho volta ao zero.'
                : mode === 'keep-products'
                  ? `Instituição (${config.organizationName}), logo, cores, PIN e ${state.products.length} produtos (disponíveis para venda).`
                  : `Instituição (${config.organizationName}), logo, cores, categorias e PIN.`}
            </p>
          </section>

          {error ? <p className="text-xs font-semibold text-error">{error}</p> : null}

          {mode === 'keep-products' ? (
            <Button
              className="w-full"
              icon="event_available"
              disabled={submitting}
              onClick={() => void handleConfirm()}
            >
              Finalizar e Iniciar Novo Evento
            </Button>
          ) : mode === 'fresh-products' ? (
            <Button
              className="w-full"
              icon="playlist_add"
              disabled={submitting}
              onClick={() => void handleConfirm()}
            >
              Finalizar e Cadastrar Produtos
            </Button>
          ) : (
            <Button
              className="w-full"
              danger
              icon="delete_forever"
              disabled={submitting}
              onClick={() => void handleConfirm()}
            >
              Zerar Aparelho Completamente
            </Button>
          )}
        </>
      )}
    </div>
  );
}
