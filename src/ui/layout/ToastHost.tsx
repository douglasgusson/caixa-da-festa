import { useAppState } from '../store/controller-context';

/**
 * Floating top toast displaying transient feedback from UIController.
 */
export function ToastHost() {
  const { toast } = useAppState();

  if (!toast) {
    return null;
  }

  const toneClasses =
    toast.tone === 'error'
      ? 'bg-error-container text-on-error-container'
      : 'bg-inverse-surface text-inverse-on-surface';

  return (
    <div className="pointer-events-none fixed top-16 left-3 right-3 z-50" role="status" aria-live="polite">
      <div
        className={`pointer-events-auto mx-auto max-w-sm rounded-2xl px-4 py-2.5 text-center text-xs font-semibold shadow-lg ${toneClasses}`}
      >
        {toast.text}
      </div>
    </div>
  );
}
