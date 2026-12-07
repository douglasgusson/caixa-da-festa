import type { ButtonHTMLAttributes, ReactNode } from 'react';

export interface ChipProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  selected?: boolean;
  tone?: 'primary' | 'container';
  children: ReactNode;
}

/**
 * Selectable Material Design 3 pill chip with aria-pressed state.
 */
export function Chip({
  selected = false,
  tone = 'container',
  type = 'button',
  className = '',
  children,
  ...rest
}: ChipProps) {
  const activeStyle =
    tone === 'primary'
      ? 'border-primary bg-primary text-on-primary shadow-sm'
      : 'border-primary bg-primary-container text-on-primary-container';

  const inactiveStyle =
    'border-outline-variant bg-surface-container-low text-on-surface hover:bg-surface-container';

  return (
    <button
      type={type}
      aria-pressed={selected}
      className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors ${
        selected ? activeStyle : inactiveStyle
      } ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
