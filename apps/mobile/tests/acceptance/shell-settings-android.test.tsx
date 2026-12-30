import { screen } from '@testing-library/react-native';
import { isOpen, textsOn } from './group-details-app';
import { inOrder, settle } from './shell-appearance-app';
import { push, startApp } from './shell-tabs-app';

// Runs on Android only (apps/mobile/jest.config.cjs). An Android phone has no sign-in: no
// row "Account" in Settings, and a page that says nothing (SHELL-16.5, SHELL-169.1). Nothing
// stands in for src/accounts/apple here.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../../src/storage/node')>(
        '../../src/storage/node',
      )
      .openNodeDatabase(':memory:'),
}));

// Material Symbols reach the tab bar as images, as in shell-tabs-android.test.tsx.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const LAYOUT = [
  'Profile',
  'Your Name',
  'Used to identify you in shared expenses and balances.',
  'App',
  'Language',
  'Manage Categories',
  'Archived Groups',
  'Trash',
];

test('[SHELL-16.5] shows Profile with the name field and its note, then App with four rows, and no Account', async () => {
  await startApp('/settings');
  await settle();

  expect(inOrder([...LAYOUT, 'Account'])).toEqual(LAYOUT);
});

test('[SHELL-169.1] has no row Account, and a page with its title and nothing else', async () => {
  await startApp('/settings');
  await settle();
  expect(screen.queryAllByRole('button', { name: /^Account/ })).toEqual([]);

  await push('/settings/account');
  await settle();

  expect(isOpen('Account')).toBe(true);
  expect(textsOn('Account')).toEqual([]);
});
