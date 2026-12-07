import { forwardRef, useId, type HTMLAttributes, type HTMLInputTypeAttribute, type KeyboardEvent } from 'react';

export interface TextFieldProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  multiline?: boolean;
  rows?: number;
  supportingText?: string;
  error?: boolean;
  placeholder?: string;
  type?: HTMLInputTypeAttribute;
  inputMode?: HTMLAttributes<HTMLInputElement>['inputMode'];
  maxLength?: number;
  autoFocus?: boolean;
  disabled?: boolean;
  className?: string;
  onKeyDown?: (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => void;
}

/**
 * Outlined Material Design 3 text field / textarea supporting native labels and refs.
 */
export const TextField = forwardRef<HTMLInputElement | HTMLTextAreaElement, TextFieldProps>(
  function TextField(
    {
      id,
      label,
      value,
      onChange,
      multiline = false,
      rows = 3,
      supportingText,
      error = false,
      placeholder,
      type = 'text',
      inputMode,
      maxLength,
      autoFocus,
      disabled = false,
      className = '',
      onKeyDown,
    },
    ref,
  ) {
    const generatedId = useId();
    const fieldId = id ?? generatedId;

    const borderClasses = error
      ? 'border-error focus:border-error focus:ring-error/25'
      : 'border-outline focus:border-primary focus:ring-primary/20';

    const sharedClasses = `w-full rounded-xl border bg-transparent px-3.5 py-2.5 text-sm text-on-surface placeholder:text-on-surface-variant/60 transition-colors focus:outline-none focus:ring-2 disabled:opacity-50 ${borderClasses}`;

    return (
      <div className={`flex w-full flex-col gap-1 ${className}`}>
        <label
          htmlFor={fieldId}
          className={`text-xs font-semibold ${error ? 'text-error' : 'text-on-surface-variant'}`}
        >
          {label}
        </label>
        {multiline ? (
          <textarea
            ref={ref as React.Ref<HTMLTextAreaElement>}
            id={fieldId}
            rows={rows}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            maxLength={maxLength}
            autoFocus={autoFocus}
            disabled={disabled}
            className={`${sharedClasses} resize-y`}
          />
        ) : (
          <input
            ref={ref as React.Ref<HTMLInputElement>}
            id={fieldId}
            type={type}
            inputMode={inputMode}
            value={value}
            onChange={(event) => onChange(event.target.value)}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            maxLength={maxLength}
            autoFocus={autoFocus}
            disabled={disabled}
            className={sharedClasses}
          />
        )}
        {supportingText ? (
          <p className={`px-1 text-[11px] ${error ? 'text-error' : 'text-on-surface-variant'}`}>
            {supportingText}
          </p>
        ) : null}
      </div>
    );
  },
);
