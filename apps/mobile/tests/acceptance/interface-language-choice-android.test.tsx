import { BackHandler, Linking } from 'react-native';
import { fireEvent, screen, within } from '@testing-library/react-native';
import {
  nameOf,
  restart,
  setPhoneLanguage,
  setRegionCurrency,
  startExpenses,
} from './ledger-expense-app';
import {
  chooseLanguage,
  languageOptions,
  languageRow,
  languageSheet,
  openLanguageSheet,
  pressInLanguageSheet,
  tabTitles,
} from './language-row-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { appearanceGroup, settle } from './shell-appearance-app';
import { selectedTab, tapTab } from './shell-tabs-app';
import { eachTestGetsAPhone } from './sync-app';
import type { androidLocaleSettings } from '../../src/ui/i18n/system-locales';

// Runs on Android only (apps/mobile/jest.config.cjs). From Android 13 on the phone keeps the
// language selected for the app, and reports it apart from its own languages; before, the phone
// has no such setting and reports only its own languages, while the app keeps the selection
// (ADR-0076). Both are stand-ins here. Neither tells the app when the app selects a language.

let mockAndroid: ReturnType<typeof androidLocaleSettings>;
/** What the app selected on a phone before Android 13. */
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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('language-choice-android-');

const ENGLISH = ['Groups', 'Expenses', 'Settings'];
const CHINESE = ['群組', '支出', '設定'];

type Version = 'Android 13' | 'Android 12';

/** Makes the phone one of `version` whose own languages are `languages`, with nothing selected for the app. */
function phoneOf(version: Version, ...languages: string[]) {
  setPhoneLanguage(languages[0], ...languages.slice(1));
  mockKept = null;
  mockAndroid =
    version === 'Android 13'
      ? {
          appLanguage: null,
          systemLanguages: languages,
          region: 'US',
          currency: 'USD',
        }
      : null;
}

/** Starts the app and shows Settings, in whichever language the app starts in. */
async function startOnSettings() {
  const app = await startExpenses();
  await tapTab(tabTitles()[2]);
  return app;
}

test('[SHELL-92.2] opens the languages in a sheet titled Language with Cancel, which changes nothing', async () => {
  phoneOf('Android 13', 'en-US');
  await startOnSettings();
  expect(languageRow()).toBe('Language, System');
  expect(languageSheet()).toBeUndefined();

  const sheet = await openLanguageSheet();
  expect(within(sheet).getByRole('header', { name: 'Language' })).toBeTruthy();
  expect(within(sheet).queryAllByRole('button').map(nameOf)).toEqual([
    'Cancel',
    'System',
    'English',
    '繁體中文',
  ]);
  await pressInLanguageSheet('Cancel');

  expect(languageRow()).toBe('Language, System');
  expect(tabTitles()).toEqual(ENGLISH);
  expect(await languageOptions()).toEqual([
    ['System', true],
    ['English', false],
    ['繁體中文', false],
  ]);
});

test('[SHELL-26.2] [SHELL-92.2] calls System 系統 in Traditional Chinese, in the group 外觀 and in the Language row', async () => {
  phoneOf('Android 13', 'zh-Hant-TW', 'en-US');
  await startOnSettings();

  const options = within(appearanceGroup('外觀')).getAllByRole('radio');
  expect(options.map(nameOf)).toEqual(['系統', '淺色', '深色']);
  expect(
    options.map((option) => option.props.accessibilityState?.checked),
  ).toEqual([true, false, false]);
  expect(languageRow()).toBe('語言，系統');
});

test.each<Version>(['Android 13', 'Android 12'])(
  "[SHELL-93.2] [SHELL-94.1] [SHELL-77.2] shows the language chosen at once and after a relaunch, and the phone's again once 系統 is chosen, on %s",
  async (version) => {
    const opened = jest
      .spyOn(Linking, 'openSettings')
      .mockResolvedValue(undefined);
    const left = jest
      .spyOn(BackHandler, 'exitApp')
      .mockImplementation(() => undefined);
    phoneOf(version, 'en-US');
    const app = await startOnSettings();

    await chooseLanguage('繁體中文');

    expect(tabTitles()).toEqual(CHINESE);
    expect(selectedTab()).toBe('設定');
    expect(languageRow()).toBe('語言，繁體中文');
    expect(await languageOptions()).toEqual([
      ['系統', false],
      ['English', false],
      ['繁體中文', true],
    ]);

    const again = await restart(app);
    expect(tabTitles()).toEqual(CHINESE);
    await tapTab('設定');
    await chooseLanguage('系統');
    expect(tabTitles()).toEqual(ENGLISH);
    expect(languageRow()).toBe('Language, System');

    await restart(again);
    expect(tabTitles()).toEqual(ENGLISH);
    expect(opened).not.toHaveBeenCalled();
    expect(left).not.toHaveBeenCalled();
  },
);

test.each<Version>(['Android 13', 'Android 12'])(
  "[SHELL-93.2] [SHELL-77.2] goes back to the first of the phone's languages the app has once System is chosen on %s",
  async (version) => {
    phoneOf(version, 'fr-FR', 'zh-Hant-TW', 'en');
    await startOnSettings();
    await chooseLanguage('English');
    expect(tabTitles()).toEqual(ENGLISH);

    await chooseLanguage('System');

    expect(tabTitles()).toEqual(CHINESE);
    expect(languageRow()).toBe('語言，系統');
  },
);

test.each<Version>(['Android 13', 'Android 12'])(
  "[SHELL-93.2] keeps English chosen after the phone's own language changes on %s",
  async (version) => {
    phoneOf(version, 'en-US');
    await startOnSettings();
    await chooseLanguage('English');

    await leaveAndComeBack(() => {
      setPhoneLanguage('zh-Hant-TW');
      if (mockAndroid) mockAndroid.systemLanguages = ['zh-Hant-TW'];
    });

    expect(tabTitles()).toEqual(ENGLISH);
    expect(languageRow()).toBe('Language, English');
  },
);

test("[SHELL-92.2] shows what is selected for the app in the phone's settings on Android 13", async () => {
  phoneOf('Android 13', 'en-US', 'zh-Hant-TW');
  await startOnSettings();

  await leaveAndComeBack(() => {
    mockAndroid!.appLanguage = 'zh-Hant-TW';
  });

  expect(languageRow()).toBe('語言，繁體中文');
  expect(await languageOptions()).toEqual([
    ['系統', false],
    ['English', false],
    ['繁體中文', true],
  ]);
});

test("[SHELL-92.2] [SHELL-77.2] follows what is selected in the phone's settings after a choice in the app, and its reset there, also after a relaunch, on Android 13", async () => {
  phoneOf('Android 13', 'zh-Hant-TW', 'en');
  const app = await startOnSettings();
  await chooseLanguage('繁體中文');
  expect(tabTitles()).toEqual(CHINESE);

  await leaveAndComeBack(() => {
    mockAndroid!.appLanguage = 'en-AU';
  });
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

  await leaveAndComeBack(() => {
    mockAndroid!.appLanguage = null;
  });
  const resetThere = async () => {
    expect(tabTitles()).toEqual(CHINESE);
    expect(languageRow()).toBe('語言，系統');
    expect(await languageOptions()).toEqual([
      ['系統', true],
      ['English', false],
      ['繁體中文', false],
    ]);
  };
  await resetThere();
  await restart(again);
  await tapTab('設定');
  await resetThere();
});

test.each<[Version, string, string, string]>([
  ['Android 13', '繁體中文', '金額（AUD）', '2026年10月30日'],
  ['Android 12', '繁體中文', '金額（AUD）', '2026年10月30日'],
  ['Android 13', 'English', 'Amount in AUD', '30 Oct 2026'],
  ['Android 12', 'English', 'Amount in AUD', '30 Oct 2026'],
])(
  "[SHELL-85.2] keeps the currency and the date format of the phone's region on New Expense on %s after %s is chosen",
  async (version, choice, amount, date) => {
    phoneOf(version, 'en-AU');
    setRegionCurrency('AUD');
    if (mockAndroid) {
      mockAndroid.region = 'AU';
      mockAndroid.currency = 'AUD';
    }
    await startOnSettings();

    await chooseLanguage(choice);
    await tapTab(tabTitles()[1]);
    await fireEvent.press(
      screen.getByRole('button', { name: /^(Add expense|新增支出)$/ }),
    );
    await settle();

    expect({
      amount:
        screen.getByLabelText(/^(Amount in |金額（)/).props.accessibilityLabel,
      date: screen.getByLabelText(/^(Date|日期)$/).props.accessibilityValue
        ?.text,
    }).toEqual({ amount, date });
  },
);
