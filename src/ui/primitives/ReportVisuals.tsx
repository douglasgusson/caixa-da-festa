import { formatCentsToBRL } from '../../domain/currency';
import {
  PAYMENT_METHOD_LABELS,
  PAYMENT_METHODS,
  type ProductRankingItem,
  type SaleSummaryReport,
} from '../../domain/types';
import type { UIController } from '../store/ui-controller';

export function formatSessionDateTime(timestamp: number): string {
  const date = new Date(timestamp);
  const dateStr = date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
  const timeStr = date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return `${dateStr} • ${timeStr}`;
}

export function getDiffBadgeClasses(status: 'exact' | 'surplus' | 'shortage'): string {
  if (status === 'exact') {
    return 'bg-primary-container text-on-primary-container';
  }
  if (status === 'surplus') {
    return 'bg-secondary-container text-on-secondary-container';
  }
  return 'bg-error-container text-on-error-container';
}

export async function shareReportText(title: string, text: string): Promise<void> {
  if (!text) {
    return;
  }
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title, text });
      return;
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
    }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank', 'noopener,noreferrer');
}

export async function copyReportText(
  text: string,
  controller: UIController,
  successMsg = 'Resumo copiado para a área de transferência!',
): Promise<void> {
  if (!text) {
    return;
  }
  try {
    await navigator.clipboard.writeText(text);
    controller.showToast(successMsg, 'success');
  } catch {
    controller.showToast('Não foi possível copiar o resumo.', 'error');
  }
}

export function PaymentMethodBars({ summary }: { summary: SaleSummaryReport }) {
  return (
    <div className="space-y-3">
      {PAYMENT_METHODS.map((method) => {
        const item = summary.byPaymentMethod[method];
        const widthPct = Math.min(100, Math.max(0, item.percentage));
        return (
          <div key={method} className="space-y-1">
            <div className="flex items-center justify-between text-sm">
              <span className="font-medium text-on-surface">{PAYMENT_METHOD_LABELS[method]}</span>
              <span className="font-semibold text-on-surface">
                {formatCentsToBRL(item.totalCents)}{' '}
                <span className="text-xs font-normal text-on-surface-variant">
                  ({item.count}x • {item.percentage}%)
                </span>
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-surface-container-highest">
              <div
                className="h-full rounded-full bg-primary transition-all"
                style={{ width: `${widthPct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function ProductRankingList({
  ranking,
  emptyText = 'Nenhuma venda registrada ainda.',
}: {
  ranking: readonly ProductRankingItem[];
  emptyText?: string;
}) {
  if (ranking.length === 0) {
    return <p className="text-sm text-on-surface-variant">{emptyText}</p>;
  }

  return (
    <div>
      {ranking.map((item, idx) => (
        <div
          key={`${item.productId}-${item.name}`}
          className="flex items-center justify-between border-b border-outline-variant/40 py-2 last:border-b-0"
        >
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-secondary-container text-xs font-bold text-on-secondary-container">
              {idx + 1}
            </span>
            <span className="truncate text-sm font-medium text-on-surface">{item.name}</span>
          </div>
          <div className="shrink-0 pl-2 text-right">
            <p className="text-sm font-bold text-on-surface">{item.quantitySold} un</p>
            <p className="text-xs text-on-surface-variant">{formatCentsToBRL(item.totalCents)}</p>
          </div>
        </div>
      ))}
    </div>
  );
}
