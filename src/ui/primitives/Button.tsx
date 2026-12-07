import type { ButtonHTMLAttributes, ReactNode } from 'react';

export type ButtonVariant = 'filled' | 'tonal' | 'outlined' | 'text';

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  danger?: boolean;
  icon?: string;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  filled:
    'bg-primary text-on-primary shadow-xs hover:brightness-105 active:scale-[0.98]',
  tonal:
    'bg-secondary-container text-on-secondary-container hover:brightness-97 active:scale-[0.98]',
  outlined:
    'border border-outline-variant bg-transparent text-primary hover:bg-surface-container-low active:scale-[0.98]',
  text:
    'bg-transparent text-primary hover:bg-surface-container-low/80 active:scale-[0.98]',
};

/**
 * Material Design 3 action button styled with dynamic M3 CSS tokens.
 */
export function Button({
  variant = 'filled',
  danger = false,
  icon,
  type = 'button',
  className = '',
  disabled = false,
  children,
  ...rest
}: ButtonProps) {
  const dangerOverride = danger
    ? variant === 'filled'
      ? 'bg-error text-on-error'
      : 'text-error'
    : '';

  const paddingClass =
    variant === 'text' ? (icon ? 'px-3 py-2.5' : 'px-3 py-2.5') : icon ? 'pl-4 pr-5 py-2.5' : 'px-5 py-2.5';

  return (
    <button
      type={type}
      disabled={disabled}
      className={`inline-flex items-center justify-center gap-2 rounded-full text-sm font-semibold transition-all disabled:pointer-events-none disabled:opacity-45 ${paddingClass} ${VARIANT_CLASSES[variant]} ${dangerOverride} ${className}`}
      {...rest}
    >
      {icon ? (
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {icon}
        </span>
      ) : null}
      <span>{children}</span>
    </button>
  );
}
