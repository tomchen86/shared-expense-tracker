import { useEffect, useLayoutEffect, useReducer, useRef } from 'react';
import { AppState } from 'react-native';
import { today } from './list-period';

/**
 * Today where the phone is, for a screen that shows something that depends on it: the screen
 * renders again when the user comes back to the app, which can be on another day. `onReturn` is
 * called then too, with that day. Neither happens while the app stays in front.
 */
export function useToday(onReturn?: (day: string) => void): string {
  const [, renderAgain] = useReducer((returns: number) => returns + 1, 0);
  const latest = useRef(onReturn);
  useLayoutEffect(() => {
    latest.current = onReturn;
  });
  useEffect(() => {
    let away = false;
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') away = true;
      else if (state === 'active' && away) {
        away = false;
        renderAgain();
        latest.current?.(today());
      }
    });
    return () => subscription.remove();
  }, []);
  return today();
}
