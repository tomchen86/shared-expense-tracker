import { waitFor } from '@testing-library/react-native';
import { chooseLanguage, tabTitles } from '../acceptance/language-row-app';
import {
  setPhoneLanguage,
  startExpenses,
} from '../acceptance/ledger-expense-app';
import { mistakes, removeWorld, resetWorld } from '../acceptance/sharing-app';
import {
  promptsShown,
  pushCategories,
  resetPush,
} from '../acceptance/sharing-push-app';
import { tapTab } from '../acceptance/shell-tabs-app';
import { eachTestGetsAPhone } from '../acceptance/sync-app';
import type { androidLocaleSettings } from '../../src/ui/i18n/system-locales';

// The phone keeps the language selected for the app from Android 13 on, and the app itself
// before (ADR-0076). Neither tells the app of a selection the app makes.
let mockAndroid: ReturnType<typeof androidLocaleSettings>;
let mockKept: string | null;

jest.mock('../../src/ui/i18n/system-locales', () => ({
  androidLocaleSettings: () => mockAndroid && { ...mockAndroid },
  chosenAppLanguage: () => (mockAndroid ? mockAndroid.appLanguage : mockKept),
  chooseAppLanguage: (language: string | null) => {
    if (mockAndroid) mockAndroid.appLanguage = language;
    else mockKept = language;
  },
}));

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
  { virtual: true },
);

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-push-app')>(
      '../acceptance/sharing-push-app',
    ).pushStandIn,
);

// As in the tab bar's tests: an image is named after its symbol.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('push-categories-android-');

beforeEach(() => {
  resetWorld();
  resetPush();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const ENGLISH = {
  'join-requests': 'Join Requests',
  'new-expenses': 'New Expenses',
  repayments: 'Repayments',
};
const CHINESE = {
  'join-requests': '加入申請',
  'new-expenses': '新支出',
  repayments: '還款',
};

test.each([
  ['Android 13', true],
  ['Android 12', false],
])(
  "a language chosen in the app's Settings renames the categories at once on %s",
  async (_, phoneKeepsIt) => {
    setPhoneLanguage('en-US');
    mockKept = null;
    mockAndroid = phoneKeepsIt
      ? {
          appLanguage: null,
          systemLanguages: ['en-US'],
          region: 'US',
          currency: 'USD',
        }
      : null;
    await startExpenses();
    await tapTab('Settings');
    await waitFor(() => expect(pushCategories()).toEqual(ENGLISH));

    await chooseLanguage('繁體中文');

    expect(tabTitles()[2]).toBe('設定');
    expect(pushCategories()).toEqual(CHINESE);
    await chooseLanguage('依照系統');
    expect(pushCategories()).toEqual(ENGLISH);
    expect(promptsShown()).toBe(0);
  },
);
