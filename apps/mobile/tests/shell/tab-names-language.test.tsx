import { chooseLanguage, tabTitles } from '../acceptance/language-row-app';
import { startExpenses } from '../acceptance/ledger-expense-app';
import { tabs, tapTab } from '../acceptance/shell-tabs-app';
import { eachTestGetsAPhone } from '../acceptance/sync-app';

// iOS keeps the first label it drew on a tab as what VoiceOver reads, so a new label alone leaves
// the old language there until the next launch. The name given apart from the label does change it.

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
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
  };
});

eachTestGetsAPhone('tab-names-language-');

const spokenNames = () =>
  tabs().map(({ props }) => props.tabBarItemAccessibilityLabel);

test('tells a screen reader the names of the tabs in the language chosen, both ways', async () => {
  await startExpenses();
  await tapTab('Settings');
  expect(spokenNames()).toEqual(['Groups', 'Expenses', 'Settings']);

  await chooseLanguage('繁體中文');
  expect(tabTitles()).toEqual(['群組', '支出', '設定']);
  expect(spokenNames()).toEqual(['群組', '支出', '設定']);

  await chooseLanguage('依照系統');
  expect(spokenNames()).toEqual(['Groups', 'Expenses', 'Settings']);
});
