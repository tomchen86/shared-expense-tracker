import { Linking } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  appLanguage,
  restart,
  setAppLanguage,
  setPhoneLanguage,
  setRegionCurrency,
  startExpenses,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { showGroup } from './group-balances-app';
import {
  chooseLanguage,
  languageOptions,
  languageRow,
  tabTitles,
} from './language-row-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { startWithGroups } from './ledger-group-expense-app';
import { settle } from './shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import * as phone from './sync-app';
import { eachTestGetsAPhone, startShared, unsent } from './sync-app';

// Runs on iOS; interface-language-choice-android.test.tsx covers Android's sheet and its two kinds
// of phone. The phone's side of the choice is a stand-in: what the app selects, or the user selects
// in the phone's settings, is first among the phone's preferred languages, as iOS reports it to the
// app. The phone sends no notice when the app selects a language: the app itself knows that it did.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
jest.mock('expo-localization', () => {
  const settings = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => settings().phoneLocales(),
    getCalendars: () => settings().phoneCalendars(),
    useLocales: () => settings().phoneLocales(),
    useCalendars: () => settings().phoneCalendars(),
  };
});

jest.mock('../../src/ui/i18n/system-locales', () => {
  const settings = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => settings().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      settings().setAppLanguage(language),
  };
});

eachTestGetsAPhone('language-choice-');

const ENGLISH = ['Groups', 'Expenses', 'Settings'];
const CHINESE = ['群組', '支出', '設定'];

/** Starts the app and shows Settings, in whichever language the app starts in. */
async function startOnSettings() {
  const app = await startExpenses();
  await tapTab(tabTitles()[2]);
  return app;
}

// The row

test('[SHELL-92.1] shows Language as System while nothing is selected for the app, with each language by its own name', async () => {
  setPhoneLanguage('zh-Hant-TW', 'en');

  await startOnSettings();

  expect(languageRow()).toBe('語言，依照系統');
  expect(await languageOptions()).toEqual([
    ['依照系統', true],
    ['English', false],
    ['繁體中文', false],
  ]);
});

test("[SHELL-92.1] [SHELL-77.2] shows 繁體中文 once it is selected for the app in the phone's settings while the app is in the background", async () => {
  setPhoneLanguage('en-US', 'zh-Hant-TW');
  await startOnSettings();
  expect(languageRow()).toBe('Language, System');
  expect(await languageOptions()).toEqual([
    ['System', true],
    ['English', false],
    ['繁體中文', false],
  ]);

  await leaveAndComeBack(() => setAppLanguage('zh-Hant-TW'));
  expect(languageRow()).toBe('語言，繁體中文');
  expect(await languageOptions()).toEqual([
    ['依照系統', false],
    ['English', false],
    ['繁體中文', true],
  ]);
});

test('[SHELL-92.1] [SHELL-77.2] shows English once it is selected in the settings of a phone in Traditional Chinese while the app is in the background', async () => {
  setPhoneLanguage('zh-Hant-TW', 'en');
  await startOnSettings();
  expect(languageRow()).toBe('語言，依照系統');

  await leaveAndComeBack(() => setAppLanguage('en-AU'));
  expect(languageRow()).toBe('Language, English');
  expect(await languageOptions()).toEqual([
    ['System', false],
    ['English', true],
    ['繁體中文', false],
  ]);
});

test("[SHELL-92.1] [SHELL-77.2] follows what is selected in the phone's settings after a choice in the app, and its removal there, also after a relaunch", async () => {
  setPhoneLanguage('zh-Hant-TW', 'en');
  const app = await startOnSettings();
  await chooseLanguage('繁體中文');
  expect(tabTitles()).toEqual(CHINESE);

  await leaveAndComeBack(() => setAppLanguage('en-AU'));
  const selectedThere = async () => {
    expect(tabTitles()).toEqual(ENGLISH);
    expect(languageRow()).toBe('Language, English');
    expect(await languageOptions()).toEqual([
      ['System', false],
      ['English', true],
      ['繁體中文', false],
    ]);
  };
  await selectedThere();
  const again = await restart(app);
  await tapTab('Settings');
  await selectedThere();

  await leaveAndComeBack(() => setAppLanguage(null));
  const removedThere = async () => {
    expect(tabTitles()).toEqual(CHINESE);
    expect(languageRow()).toBe('語言，依照系統');
    expect(await languageOptions()).toEqual([
      ['依照系統', true],
      ['English', false],
      ['繁體中文', false],
    ]);
  };
  await removedThere();
  await restart(again);
  await tapTab('設定');
  await removedThere();
});

// Choosing

test("[SHELL-93.1] [SHELL-77.2] shows the whole open app in the language chosen, at once, without leaving Settings or opening the phone's settings", async () => {
  const opened = [
    jest.spyOn(Linking, 'openSettings').mockResolvedValue(undefined),
    jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined),
  ];
  await startWithGroups({ Brisbane: ['Casey'] });
  await showGroup('Brisbane');
  await tapTab('Settings');

  await chooseLanguage('繁體中文');

  expect(tabTitles()).toEqual(CHINESE);
  expect(selectedTab()).toBe('設定');
  expect(navigationBarTitles(tab('設定'))).toEqual(['設定']);
  expect(languageRow()).toBe('語言，繁體中文');
  expect(await languageOptions()).toEqual([
    ['依照系統', false],
    ['English', false],
    ['繁體中文', true],
  ]);
  for (const open of opened) expect(open).not.toHaveBeenCalled();
  await tapTab('群組');
  expect(navigationBarTitles(tab('群組'))).toEqual(['群組', 'Brisbane']);

  await tapTab('設定');
  await chooseLanguage('English');

  expect(tabTitles()).toEqual(ENGLISH);
  expect(selectedTab()).toBe('Settings');
  expect(languageRow()).toBe('Language, English');
});

test("[SHELL-93.1] [SHELL-77.2] goes back to the first of the phone's languages the app has once System is chosen", async () => {
  setPhoneLanguage('fr-FR', 'zh-Hant-TW', 'en');
  setAppLanguage('en');
  await startOnSettings();
  expect(tabTitles()).toEqual(ENGLISH);

  await chooseLanguage('System');

  expect(appLanguage()).toBeNull();
  expect(tabTitles()).toEqual(CHINESE);
  expect(languageRow()).toBe('語言，依照系統');
});

test('[SHELL-93.1] [SHELL-77.2] shows English once 依照系統 is chosen on a phone in a language the app does not have', async () => {
  setPhoneLanguage('ja-JP');
  setAppLanguage('zh-Hant');
  await startOnSettings();
  expect(tabTitles()).toEqual(CHINESE);

  await chooseLanguage('依照系統');

  expect(tabTitles()).toEqual(ENGLISH);
  expect(languageRow()).toBe('Language, System');
});

test("[SHELL-93.1] keeps English chosen on a phone in English after the phone's language changes", async () => {
  await startOnSettings();

  await chooseLanguage('English');
  expect(tabTitles()).toEqual(ENGLISH);
  expect(languageRow()).toBe('Language, English');

  await leaveAndComeBack(() => setPhoneLanguage('zh-Hant-TW'));
  expect(tabTitles()).toEqual(ENGLISH);
  expect(languageRow()).toBe('Language, English');
});

test("[SHELL-85.2] keeps the currency of the phone's region on New Expense after 繁體中文 is chosen", async () => {
  setPhoneLanguage('en-AU');
  setRegionCurrency('AUD');
  await startOnSettings();

  await chooseLanguage('繁體中文');
  await tapTab('支出');
  await fireEvent.press(screen.getByRole('button', { name: '新增支出' }));
  await settle();

  expect(screen.getByLabelText(/^(Amount in |金額（)/).props).toMatchObject({
    accessibilityLabel: '金額（AUD）',
  });
});

// Where the selection stays

test('[SHELL-94.1] keeps the language chosen after a relaunch, also when the local data cannot be opened', async () => {
  const app = await startOnSettings();
  await chooseLanguage('繁體中文');

  const again = await restart(app);
  expect(tabTitles()).toEqual(CHINESE);

  const failure = jest.spyOn(phone, 'openPhone').mockImplementation(() => {
    throw new Error('Read failed');
  });
  await restart(again);
  failure.mockRestore();
  expect(linesIn(screen.container)).toEqual([
    '無法載入本機資料',
    '你的資料未變更。',
  ]);
});

test('[SHELL-94.1] writes no sync event when a language is chosen', async () => {
  await startShared();
  const before = await unsent();
  await tapTab('Settings');

  await chooseLanguage('繁體中文');
  await chooseLanguage('依照系統');

  expect(tabTitles()).toEqual(ENGLISH);
  expect(await unsent()).toEqual(before);
});
