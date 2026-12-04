import { useEffect } from 'react';
import { AppState } from 'react-native';
import type { Database } from '../storage';
import { apiUrl } from './api-address';
import { startDoorbell, type Doorbell } from './doorbell';

/**
 * Keeps the doorbell going while the app is in the foreground (ADR-0052, SYNC-370.2): it
 * starts when the app opens, which is when it starts and when it comes back from the
 * background, and stops when the app goes to the background. An app that is only
 * inactive, and has not been in the background, keeps it. Starting it syncs each shared
 * ledger once (SYNC-89.4). A build that names no API starts none (SYNC-93.1).
 */
export function useDoorbell(database: Database | undefined) {
  useEffect(() => {
    if (!database) return undefined;
    let doorbell: Doorbell | undefined;
    const open = () => {
      const url = apiUrl();
      if (url) doorbell = startDoorbell(database, { apiUrl: url });
    };
    open();
    let away = false;
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'background') {
        away = true;
        doorbell?.stop();
        doorbell = undefined;
      } else if (state === 'active' && away) {
        away = false;
        open();
      }
    });
    return () => {
      appState.remove();
      doorbell?.stop();
    };
  }, [database]);
}
