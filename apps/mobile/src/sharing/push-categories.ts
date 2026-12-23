import { useEffect } from 'react';
import { AppState } from 'react-native';
import { useMessages } from '../ui/i18n/provider';
import { namePushCategories } from './push';

/**
 * Keeps Android's three notification categories, named as the switches of Members are, in
 * the interface language: at launch, on each return from the background, and when the
 * language changes meanwhile, whatever the phone shares or allows (SHARING-468.1).
 */
export function PushCategories() {
  const t = useMessages();
  useEffect(() => {
    const name = () =>
      void namePushCategories({
        'join-requests': t('notifications.joinRequests'),
        'new-expenses': t('notifications.newExpenses'),
        repayments: t('notifications.repayments'),
      }).catch(() => undefined);
    name();
    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') name();
    });
    return () => appState.remove();
  }, [t]);
  return null;
}
