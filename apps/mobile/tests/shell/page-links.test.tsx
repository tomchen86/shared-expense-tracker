import { Alert } from 'react-native';
import {
  close,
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
import { saveName } from '../acceptance/groups-app';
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
  welcomeCanBeRead,
} from '../acceptance/shell-welcome-app';

// Links to screens that are not the first of their tab, while the welcome page is open. The links of the
// acceptance tests lead to a tab's first screen, under which there is nothing.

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

test('of two links that come while the page is open, the last one opens', async () => {
  await launch(phone);
  await receiveLink(link('/settings/trash'));
  await receiveLink(link('/groups/new'));
  await tapContinue();
  expect(isOpen('New Group')).toBe(true);
  expect(isOpen('Trash')).toBe(false);
});

test('a link that waited opens once, whatever the app saves later', async () => {
  await launch(phone);
  await receiveLink(link('/settings/trash'));
  await tapContinue();
  await goBackFrom('Trash');
  await saveName('Taylor');
  expect(isOpen('Trash')).toBe(false);
});

test('a link that comes after Continue opens at once', async () => {
  await launch(phone);
  await tapContinue();
  await receiveLink(link('/settings/trash'));
  expect(isOpen('Trash')).toBe(true);
});

test('a link that waited opens no more at a later launch, whether it was opened or the app was left', async () => {
  const opened = await launch(phone);
  await receiveLink(link('/settings/trash'));
  await tapContinue();
  await close(opened);
  const again = await launch(phone);
  expect(isOpen('Trash')).toBe(false);
  expect(selectedTab()).toBe('Expenses');
  await close(again);

  phone = newPhone();
  const left = await launch(phone);
  await receiveLink(link('/settings/trash'));
  await close(left);
  // The page does not come again then.
  welcomeCanBeRead(false);
  await launch(phone);
  expect(isWelcomed()).toBe(false);
  expect(isOpen('Trash')).toBe(false);
  expect(selectedTab()).toBe('Expenses');
});
