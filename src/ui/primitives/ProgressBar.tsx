export interface ProgressBarProps {
  value?: number;
  indeterminate?: boolean;
  className?: string;
}

/**
 * Material Design 3 linear progress bar (determinate or indeterminate).
 */
export function ProgressBar({
  value = 0,
  indeterminate = false,
  className = '',
}: ProgressBarProps) {
  const clampedPct = Math.min(100, Math.max(0, Math.round(value * 100)));

  return (
    <div
      role="progressbar"
      aria-valuenow={indeterminate ? undefined : clampedPct}
      aria-valuemin={0}
      aria-valuemax={100}
      className={`h-1.5 w-full overflow-hidden rounded-full bg-surface-container-highest ${className}`}
    >
      {indeterminate ? (
        <div className="animate-linear-indeterminate h-full w-1/3 rounded-full bg-primary" />
      ) : (
        <div
          className="h-full rounded-full bg-primary transition-all duration-200"
          style={{ width: `${clampedPct}%` }}
        />
      )}
    </div>
  );
}
