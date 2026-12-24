import { AppState } from 'react-native';

/**
 * Until the user has come back to the app, or `signal` is aborted: Android never shows an
 * alert that comes while the app is in the background.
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
