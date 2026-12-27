import { useLayoutEffect, useSyncExternalStore } from 'react';
import { useIsFocused } from 'expo-router/react-navigation';

/**
 * How many open sheets and dialogs are no routes, such as Join Group. The navigation does not know of
 * them, so the screen under one still counts as focused.
 */
let sheets = 0;
const listeners = new Set<() => void>();

function count(step: 1 | -1) {
  sheets += step;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** For a sheet or a dialog that is no route: while it is `open`, no screen is in front. */
export function useCoversScreens(open: boolean) {
  useLayoutEffect(() => {
    if (!open) return;
    count(1);
    return () => count(-1);
  }, [open]);
}

/** Whether no other screen and no sheet covers the screen that asks (LEDGER-670.2). */
export function useInFront() {
  const isCovered = useSyncExternalStore(subscribe, () => sheets > 0);
  return useIsFocused() && !isCovered;
}
