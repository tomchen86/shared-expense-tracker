import { Alert } from 'react-native';
import {
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from '../acceptance/backup-app';
import {
  goBackFrom,
  isOpen,
  pressOnBar,
} from '../acceptance/group-details-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { receiveLink } from '../acceptance/sharing-invite-link-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { selectedTab } from '../acceptance/shell-tabs-app';
import {
  isWelcomed,
  launch,
  resetWelcome,
  tapContinue,
} from '../acceptance/shell-welcome-app';

// As in page-links.test.tsx, on Android, which has a page button, tabs and forms of its own.

jest.mock(
  '../../src/shell/welcome-mark',
  () =>
    jest.requireActual<typeof import('../acceptance/shell-welcome-app')>(
      '../acceptance/shell-welcome-app',
    ).welcomeMark,
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/shell-welcome-app')>(
        '../acceptance/shell-welcome-app',
      )
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

// Not virtual, as in the expense form's acceptance tests.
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

// As in the acceptance tests: Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const link = (path: string) => `shared-expense-tracker://${path}`;

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWelcome();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

test('a link to a screen inside a tab, while the page is open, leads to it with the first screen of the tab under it', async () => {
  await launch(phone);
  await receiveLink(link('/settings/trash'));
  expect(isWelcomed()).toBe(true);
  await tapContinue();
  expect(isOpen('Trash')).toBe(true);
  await goBackFrom('Trash');
  expect(isOpen('Trash')).toBe(false);
  expect(isOpen('Settings')).toBe(true);
  expect(selectedTab()).toBe('Settings');
});

test('a link to a form, while the page is open, leads to it with the tabs under it', async () => {
  await launch(phone);
  await receiveLink(link('/expenses/new'));
  await tapContinue();
  expect(isOpen('New Expense')).toBe(true);
  expect(selectedTab()).toBe('Expenses');
  await pressOnBar('New Expense', 'Cancel');
  expect(isOpen('New Expense')).toBe(false);
  expect(selectedTab()).toBe('Expenses');
});
