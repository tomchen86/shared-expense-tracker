import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  chooseFile,
  close,
  dataIn,
  exportData,
  exportFrom,
  newPhone,
  nextAlert,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  writeSamsData,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import { resetPhone, setAppLanguage } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { chooseLanguage, languageRow, tabTitles } from './language-row-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { selectedTab, tab, tapTab } from './shell-tabs-app';

// Runs on iOS, as backup-import.test.tsx does, each test on phones of its own (backup-app). The
// language selected for the app is the phone's, as in interface-language-choice.test.tsx.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

test('[SHELL-94.1] exports the same data whichever language is chosen', async () => {
  await writeTaylorsData(phone);
  const app = await startOn(phone);

  // All three at one time, so that the files are the same down to the export's own tables.
  const time = Date.now();
  const exportedIn = async (row: 'Export Data' | '匯出資料') => {
    jest.setSystemTime(time);
    return dataIn((await exportData(row)).copy);
  };
  const system = await exportedIn('Export Data');
  await chooseLanguage('繁體中文');
  const chinese = await exportedIn('匯出資料');
  await chooseLanguage('English');
  const english = await exportedIn('Export Data');
  await close(app);

  // Guards the comparison: the files hold Taylor's data.
  expect(JSON.stringify(system)).toContain('Taylor');
  expect(chinese).toEqual(system);
  expect(english).toEqual(system);
});

test('[SHELL-94.1] keeps the language chosen on this phone when the data of a phone in English replaces its own', async () => {
  const other = newPhone();
  await writeTaylorsData(other);
  setAppLanguage('en');
  const { file } = await exportFrom(other);
  setAppLanguage(null);
  await writeSamsData(phone);
  const app = await startOn(phone);
  await chooseLanguage('繁體中文');

  await chooseFile(file, '匯入資料');
  expect((await nextAlert(1))[0]).toBe('要取代所有資料嗎？');
  await pressAlertButton('取代');
  await waitFor(() => expect(selectedTab()).toBe('支出'));
  await settle();

  expect(alertsShown()).toHaveLength(1);
  // The data is Taylor's now, and no longer Sam's.
  const shown = linesIn(tab('支出'));
  expect(shown).toContain('Coffee run');
  expect(shown).not.toContain('Bus');
  expect(tabTitles()).toEqual(['群組', '支出', '設定']);
  await tapTab('設定');
  expect(languageRow()).toBe('語言，繁體中文');

  await close(app);
  await startOn(phone);
  expect(tabTitles()).toEqual(['群組', '支出', '設定']);
  expect(languageRow()).toBe('語言，繁體中文');
});
