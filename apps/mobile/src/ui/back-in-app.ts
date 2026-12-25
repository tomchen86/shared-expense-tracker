import { AppState } from 'react-native';

/**
 * Until the user is in the app, or `signal` is aborted: Android never shows an alert that
 * comes while the app is in the background, and an app that the system has started there does
 * nothing until the user opens it (SYNC-575.1). Only the background waits. A launch by the
 * user can begin inactive, or without a state, and would hang.
 */
export const untilInFront = (signal?: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal?.aborted || AppState.currentState !== 'background')
      return resolve();
    const goOn = () => {
      listener.remove();
      signal?.removeEventListener('abort', goOn);
      resolve();
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') goOn();
    });
    signal?.addEventListener('abort', goOn);
  });
