import type { ButtonHTMLAttributes } from 'react';

export interface IconButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  icon: string;
  iconClassName?: string;
  'aria-label': string;
}

/**
 * Circular Material Design 3 icon button with 40x40 tap target.
 */
export function IconButton({
  icon,
  iconClassName = '',
  type = 'button',
  className = '',
  ...rest
}: IconButtonProps) {
  return (
    <button
      type={type}
      className={`inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-on-surface-variant transition-colors hover:bg-surface-container-highest/70 active:scale-95 disabled:pointer-events-none disabled:opacity-45 ${className}`}
      {...rest}
    >
      <span className={`material-symbols-outlined text-[20px] ${iconClassName}`} aria-hidden="true">
        {icon}
      </span>
    </button>
  );
}
