import {
  createContext,
  useContext,
  useRef,
  useSyncExternalStore,
  type ReactNode,
} from 'react';
import type { UIController, UIState } from './ui-controller';

const ControllerContext = createContext<UIController | null>(null);

export interface ControllerProviderProps {
  controller: UIController;
  children: ReactNode;
}

/**
 * Provides the UIController instance to the React UI tree.
 */
export function ControllerProvider({ controller, children }: ControllerProviderProps) {
  return <ControllerContext.Provider value={controller}>{children}</ControllerContext.Provider>;
}

/**
 * Returns the active UIController instance from context.
 */
export function useController(): UIController {
  const controller = useContext(ControllerContext);
  if (!controller) {
    throw new Error('useController must be used inside ControllerProvider');
  }
  return controller;
}

/**
 * Subscribes to the entire UIState via React 19's useSyncExternalStore.
 */
export function useAppState(): UIState {
  const controller = useController();
  return useSyncExternalStore(
    (onStoreChange) => {
      let initialized = false;
      const unsubscribe = controller.subscribe(() => {
        if (initialized) {
          onStoreChange();
        }
      });
      initialized = true;
      return unsubscribe;
    },
    () => controller.getState(),
  );
}

/**
 * Subscribes to a derived slice of UIState using referential equality.
 */
export function useAppSelector<T>(selector: (state: UIState) => T): T {
  const state = useAppState();
  const prevRef = useRef<T | undefined>(undefined);
  const next = selector(state);
  if (prevRef.current !== undefined && Object.is(prevRef.current, next)) {
    return prevRef.current;
  }
  prevRef.current = next;
  return next;
}
