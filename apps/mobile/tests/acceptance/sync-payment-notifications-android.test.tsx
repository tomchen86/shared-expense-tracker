import { AppState, type AppStateStatus } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { setPhoneClock } from './ledger-expense-app';
import { comesToForeground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import { openApp, selectedTab } from './shell-tabs-app';
import { eachTestGetsAPhone } from './sync-app';

// Runs on Android, where the system can call the app that the user has just opened a
// background app at first. What an app does that iOS has started in the background is in
// sync-payment-notifications.test.tsx.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('launch-android-');

/** What the system says of an app that has heard of no change yet. */
function phoneSays(state: AppStateStatus) {
  (AppState as { currentState: AppStateStatus }).currentState = state;
}

afterEach(() => phoneSays('active'));

test('[SYNC-575.1] opens when the system calls the app active only a moment after the user has opened it', async () => {
  jest.useFakeTimers();
  setPhoneClock('Asia/Taipei', '2026-10-30T04:00:00Z');
  phoneSays('background');
  await openApp('/');
  await settle();

  await comesToForeground();

  await waitFor(() =>
    expect(screen.queryByLabelText('Restoring local data')).toBeNull(),
  );
  expect(selectedTab()).toBe('Expenses');
});
