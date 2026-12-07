import { useEffect, useRef, type ReactNode } from 'react';

export interface DialogProps {
  open: boolean;
  onClose: () => void;
  headline: ReactNode;
  children: ReactNode;
  actions?: ReactNode;
  maxWidthClass?: string;
  id?: string;
}

/**
 * Declarative Material Design 3 modal backed by native `<dialog>` with jsdom-safe fallback.
 */
export function Dialog({
  open,
  onClose,
  headline,
  children,
  actions,
  maxWidthClass = 'max-w-[460px]',
  id,
}: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const el = dialogRef.current;
    if (!el) {
      return;
    }

    if (open) {
      if (typeof el.showModal === 'function') {
        if (!el.open) {
          el.showModal();
        }
      } else {
        el.setAttribute('open', '');
      }
    } else if (typeof el.close === 'function' && el.open) {
      el.close();
    } else {
      el.removeAttribute('open');
    }
  }, [open]);

  if (!open) {
    return null;
  }

  return (
    <dialog
      ref={dialogRef}
      id={id}
      aria-modal="true"
      onCancel={(event) => {
        event.preventDefault();
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) {
          onClose();
        }
      }}
      className={`m3-dialog flex w-[min(94vw,460px)] ${maxWidthClass} max-h-[min(92dvh,720px)] flex-col overflow-hidden rounded-[28px] shadow-2xl`}
    >
      <div className="shrink-0 px-6 pt-5 pb-2 text-lg font-bold text-on-surface">{headline}</div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 py-2">{children}</div>
      {actions ? (
        <div className="flex shrink-0 flex-wrap items-center justify-end gap-2 px-6 pt-3 pb-5">
          {actions}
        </div>
      ) : null}
    </dialog>
  );
}
