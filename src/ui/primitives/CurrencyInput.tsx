import { forwardRef, type ReactNode } from 'react';
import { TextField, type TextFieldProps } from './TextField';

export interface CurrencyInputProps extends Omit<TextFieldProps, 'inputMode' | 'type'> {
  quickChips?: ReactNode;
}

/**
 * Reusable BRL currency field with optional quick-amount chips bar.
 */
export const CurrencyInput = forwardRef<HTMLInputElement, CurrencyInputProps>(
  function CurrencyInput({ quickChips, ...rest }, ref) {
    return (
      <div className="flex flex-col gap-2">
        {quickChips ? <div className="flex flex-wrap gap-1.5">{quickChips}</div> : null}
        <TextField ref={ref} inputMode="decimal" {...rest} />
      </div>
    );
  },
);
