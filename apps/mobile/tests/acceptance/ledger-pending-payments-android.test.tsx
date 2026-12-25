import { fireEvent, within } from '@testing-library/react-native';
import { newPhone, removePhones, resetPhones, type Phone } from './backup-app';
import { nameOf, resetPhone } from './ledger-expense-app';
import {
  asRead,
  dotColors,
  emojiIn,
  expectOneFadingLine,
  linesIn,
} from './ledger-expense-list-app';
import {
  bank,
  expectListed,
  expectRows,
  expense,
  open,
  pending,
  record,
  resetPaymentReads,
  row,
  textIn,
  wallet,
  write,
} from './ledger-pending-payments-app';
import { actionLabels } from './ledger-trash-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { selectedTab } from './shell-tabs-app';

// Runs on Android only (apps/mobile/jest.config.cjs). Both platforms share the expense list, so
// ledger-pending-payments.test.tsx checks the rules on iOS; this file checks that Android draws
// the row, reads it out and leaves it without an action. A phone with Android has the payments of
// a backup, whatever the phone they were recorded on. Every shop and card here is made up.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./ledger-pending-payments-app')>(
        './ledger-pending-payments-app',
      )
      .openPhoneDatabaseWithPayments(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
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

// Material Symbols drawn as images come from the symbol font on the phone, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

test('[LEDGER-716.1] [LEDGER-722.1] shows a pending payment among the cards on Android', async () => {
  await write(phone, { expenses: [expense('Lunch')] });
  record(
    phone,
    wallet('Bean Bar, Newtown', { amount: '$6.20' }),
    bank('Payment received', { subtitle: 'Total $31.00' }),
  );
  await open(phone);

  await expectListed([
    'Nov 18, 2026',
    pending('Payment received'),
    pending('Bean Bar'),
    'Lunch',
  ]);
  const shown = row('Bean Bar');
  expect(linesIn(shown).join(' ')).toBe(
    'Bean Bar $6.20 Uncategorized · Everyday Card Pending',
  );
  expect(emojiIn(shown)).toEqual([]);
  expect(dotColors(shown)).toHaveLength(1);
  expectOneFadingLine(textIn(shown, 'Bean Bar'));
});

test('[LEDGER-723.1] reads a pending payment out as one element that does nothing on Android', async () => {
  await write(phone);
  record(phone, wallet('Bean Bar'));
  await open(phone);
  await expectRows(['Bean Bar']);

  const shown = row('Bean Bar');
  expect(asRead(nameOf(shown))).toBe(
    'Bean Bar, $4.50, Pending, Uncategorized, Everyday Card, Nov 18, 2026',
  );
  expect(shown.props.accessibilityRole).not.toBe('button');
  expect(shown.props.accessibilityHint).toBeFalsy();
  expect(within(shown).queryAllByRole('button')).toEqual([]);
  expect(actionLabels(shown)).toEqual([]);

  await fireEvent.press(textIn(shown, 'Bean Bar'));
  expect(selectedTab()).toBe('Expenses');
  await expectListed(['Nov 18, 2026', pending('Bean Bar')]);
});
