export interface SwitchProps {
  id?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  'aria-label': string;
  disabled?: boolean;
}

/**
 * Accessible Material Design 3 pill switch.
 */
export function Switch({
  id,
  checked,
  onChange,
  'aria-label': ariaLabel,
  disabled = false,
}: SwitchProps) {
  return (
    <button
      id={id}
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel}
      disabled={disabled}
      onClick={(event) => {
        event.stopPropagation();
        onChange(!checked);
      }}
      className={`relative inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full border-2 transition-colors focus:outline-none focus:ring-2 focus:ring-primary/30 disabled:cursor-not-allowed disabled:opacity-45 ${
        checked
          ? 'border-primary bg-primary'
          : 'border-outline bg-surface-container-highest'
      }`}
    >
      <span
        className={`pointer-events-none inline-block rounded-full transition-transform ${
          checked
            ? 'h-5 w-5 translate-x-5 bg-on-primary shadow-xs'
            : 'h-3.5 w-3.5 translate-x-1 bg-outline'
        }`}
      />
    </button>
  );
}
