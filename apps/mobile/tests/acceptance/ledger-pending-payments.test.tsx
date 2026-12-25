import { StyleSheet } from 'react-native';
import {
  fireEvent,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { listCategories } from '../../src/categories/repository';
import { listGroups } from '../../src/groups';
import { listExpenses } from '../../src/ledger';
import { saveExpense } from '../../src/ledger/expenses';
import type { LocalIdentity } from '../../src/shell/identity';
import type { Database } from '../../src/storage';
import { useThemeColors } from '../../src/ui/theme';
import {
  inTheApp,
  newPhone,
  removePhones,
  resetPhones,
  type Phone,
} from './backup-app';
import { openGroup, screenOf } from './group-details-app';
import { expectInsights, openInsights } from './insights-app';
import {
  addExpense,
  editCategory,
  editExpense,
  inTreeOrder,
  nameOf,
  resetPhone,
  setPhoneLanguage,
  setRegionCurrency,
} from './ledger-expense-app';
import {
  EMPTY_LIST,
  asRead,
  cards,
  dotColors,
  emojiIn,
  emojiTexts,
  expectOneFadingLine,
  expensesRoot,
  linesIn,
  listTotal,
} from './ledger-expense-list-app';
import {
  noMatchesTitle,
  removeInFilters,
  sameColor,
  setAmounts,
} from './ledger-list-filter-app';
import {
  chooseSort,
  dateHeadings,
  endSearch,
  listCount,
  sortArrows,
  sortName,
  sortOnDateLine,
  typeSearch,
} from './ledger-list-find-app';
import {
  chooseLastMonth,
  choosePeriod,
  emptyPeriodTitle,
  showEarlierButton,
} from './ledger-list-period-app';
import {
  NO_AMOUNT,
  TODAY,
  UTC_OFFSET,
  at,
  bank,
  expectListed,
  expectRows,
  expense,
  failPayments,
  holdPayments,
  listed,
  open,
  pending,
  record,
  resetPaymentReads,
  row,
  rowsIn,
  scrollToTheEnd,
  textIn,
  wallet,
  write,
  writeWith,
} from './ledger-pending-payments-app';
import { actionLabels, deleteByAction, pressUndo } from './ledger-trash-app';
import { actionRecords, resetNotifications } from './payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { nativeViews, selectedTab, tab, tapTab } from './shell-tabs-app';

// Runs on iOS. Each test writes expenses and recorded payments to a phone of its own, starts the
// app on it (ledger-pending-payments-app) and reads the expense list. A test of what does not show
// waits for a payment that does, so that it does not pass before the payments have been read.
// Every notification, card and shop here is made up.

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

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetNotifications();
  resetPaymentReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

const day = (back: number) =>
  new Date(Date.parse(`${TODAY}T00:00:00Z`) - back * 86_400_000)
    .toISOString()
    .slice(0, 10);

/** A payment of today that no expense here takes off, so that its row shows that they were read. */
const CONTROL = 'Night Market';
const control = () =>
  wallet(CONTROL, { amount: '$77.00', arrivedAt: at('00:30') });

const allTime = () => choosePeriod('Expenses', 'All Time');

describe('the rows in the list', () => {
  test('[LEDGER-716.1] stand among the cards, under the date of their day', async () => {
    await write(phone, {
      expenses: [expense('Taxi', { date: day(1) }), expense('Lunch')],
    });
    record(phone, wallet('Bean Bar, Newtown', { amount: '$6.20' }));
    await open(phone);

    await expectListed([
      'Nov 18, 2026',
      pending('Bean Bar'),
      'Lunch',
      'Nov 17, 2026',
      'Taxi',
    ]);
  });

  test('[LEDGER-716.1] are one for a payment that two apps told of', async () => {
    await write(phone);
    record(
      phone,
      bank('You spent $4.50 at BEAN BAR 1234', { arrivedAt: at('12:00') }),
      wallet('Bean Bar', { arrivedAt: at('12:14') }),
    );
    await open(phone);

    await expectListed(['Nov 18, 2026', pending('Bean Bar')]);
  });

  test('[LEDGER-716.1] are there for a payment without an amount too', async () => {
    await write(phone);
    record(phone, bank(NO_AMOUNT));
    await open(phone);

    await expectListed(['Nov 18, 2026', pending(NO_AMOUNT)]);
  });

  test('[LEDGER-716.1] are those of the period', async () => {
    await write(phone);
    record(
      phone,
      wallet('Bean Bar'),
      wallet('Green Grocer', { arrivedAt: at('12:00', '2026-10-05') }),
    );
    await open(phone);
    await expectListed(['Nov 18, 2026', pending('Bean Bar')]);

    await chooseLastMonth('Expenses');
    await expectListed(['Oct 5, 2026', pending('Green Grocer')]);

    await allTime();
    await expectListed([
      'Nov 18, 2026',
      pending('Bean Bar'),
      'Oct 5, 2026',
      pending('Green Grocer'),
    ]);
  });

  test('[LEDGER-716.1] stand on the day that it was where the phone was then', async () => {
    await write(phone);
    record(
      phone,
      wallet('Bean Bar', {
        arrivedAt: Date.parse('2026-11-01T06:30:00Z'),
        utcOffsetMinutes: -420,
      }),
    );
    await open(phone, undefined, 'Asia/Taipei');
    await chooseLastMonth('Expenses');

    await expectListed(['Oct 31, 2026', pending('Bean Bar')]);
  });

  test('[LEDGER-716.1] stay away after a flight once they are entered', async () => {
    await write(phone, { expenses: [expense('Coffee')] });
    record(
      phone,
      // 9:00 on November 18 in Sydney, and still November 17 in Los Angeles.
      wallet('Bean Bar', {
        arrivedAt: Date.parse('2026-11-17T22:00:00Z'),
        utcOffsetMinutes: 660,
      }),
      control(),
    );
    await open(phone);

    await expectListed(['Nov 18, 2026', pending(CONTROL), 'Coffee']);
  });

  test('[LEDGER-716.1] stand alone on a phone without expenses', async () => {
    await write(phone);
    record(phone, wallet('Bean Bar'));
    await open(phone);

    await expectListed(['Nov 18, 2026', pending('Bean Bar')]);
    expect(linesIn(expensesRoot())).not.toContain(EMPTY_LIST);
    expect(emptyPeriodTitle(expensesRoot())).toBeUndefined();
  });
});

describe('the sort orders', () => {
  /** The list without its dates. */
  const items = () => listed().filter((name) => !/\d{4}$/.test(name));
  const expectItems = (expected: string[]) =>
    waitFor(() => expect(items()).toEqual(expected));

  test('[LEDGER-717.1] each put the payments in their place among the cards', async () => {
    await write(
      phone,
      { expenses: [expense('Lunch', { amount: '12' })] },
      at('12:00'),
    );
    await write(
      phone,
      { expenses: [expense('Taxi', { amount: '30', date: day(1) })] },
      at('14:00'),
    );
    record(
      phone,
      wallet('Green Grocer', { amount: '$20.00', arrivedAt: at('13:00') }),
      wallet('Bean Bar', { arrivedAt: at('09:00') }),
      wallet('Night Market', {
        amount: '$40.00',
        arrivedAt: at('20:00', day(1)),
      }),
    );
    await open(phone);
    const [bar, grocer, market] = [
      'Bean Bar',
      'Green Grocer',
      'Night Market',
    ].map(pending);

    await expectItems([grocer, bar, 'Lunch', market, 'Taxi']);
    for (const [order, expected] of [
      ['Oldest First', ['Taxi', market, 'Lunch', bar, grocer]],
      ['Recently Edited', ['Taxi', grocer, 'Lunch', bar, market]],
      ['Highest Amount', [market, 'Taxi', grocer, 'Lunch', bar]],
      ['Lowest Amount', [bar, 'Lunch', grocer, 'Taxi', market]],
      ['Newest First', [grocer, bar, 'Lunch', market, 'Taxi']],
    ] as const) {
      await chooseSort(expensesRoot(), order);
      await expectItems([...expected]);
    }
  });

  test('[LEDGER-717.1] put a payment above a card of the same number', async () => {
    await write(phone, { expenses: [expense('Lunch')] });
    record(phone, wallet('Bean Bar', { amount: 'A$4.50' }));
    await open(phone);

    for (const order of ['Highest Amount', 'Lowest Amount', 'Newest First']) {
      await waitFor(() => expect(cards()).toHaveLength(1));
      await chooseSort(expensesRoot(), order);
      await expectItems([pending('Bean Bar'), 'Lunch']);
    }
  });

  test('[LEDGER-717.1] put a payment without an amount last by amount', async () => {
    const none = 'You spent $1.00. Available balance $99.00';
    await write(phone, { expenses: [expense('Lunch', { amount: '12' })] });
    record(
      phone,
      wallet('Bean Bar', { arrivedAt: at('09:00') }),
      bank(none, { arrivedAt: at('13:00') }),
    );
    await open(phone);
    await expectItems([pending(none), pending('Bean Bar'), 'Lunch']);

    await chooseSort(expensesRoot(), 'Highest Amount');
    await expectItems(['Lunch', pending('Bean Bar'), pending(none)]);
    await chooseSort(expensesRoot(), 'Lowest Amount');
    await expectItems([pending('Bean Bar'), 'Lunch', pending(none)]);
  });

  test('[LEDGER-717.1] keep a payment’s place in a list that is read as it is scrolled', async () => {
    // Expense 1 is of today, and each one after it of a day earlier.
    const numbers = Array.from({ length: 150 }, (_, index) => index + 1);
    await write(phone, {
      expenses: numbers
        .map((number) =>
          expense(`Expense ${number}`, { amount: '1', date: day(number - 1) }),
        )
        .reverse(),
    });
    record(
      phone,
      wallet('Bean Bar', { arrivedAt: at('12:00', day(59)) }),
      wallet('Green Grocer', { arrivedAt: at('12:00', day(129)) }),
    );
    await open(phone);
    await allTime();

    const expected = numbers.flatMap((number) => [
      ...(number === 60 ? [pending('Bean Bar')] : []),
      ...(number === 130 ? [pending('Green Grocer')] : []),
      `Expense ${number}`,
    ]);
    const steps = await scrollToTheEnd();
    const seen = steps.map((step) =>
      step.filter((name) => !/, \d{4}$/.test(name)),
    );
    expect(seen).toEqual(seen.map(({ length }) => expected.slice(0, length)));
    expect(seen.at(-1)).toEqual(expected);
  }, 60_000);
});

test('[LEDGER-718.1] keeps a payment of two years ago in the list', async () => {
  await write(phone);
  record(phone, wallet('Bean Bar', { arrivedAt: at('12:00', '2024-11-05') }));
  await open(phone);
  await allTime();

  await expectListed(['Nov 5, 2024', pending('Bean Bar')]);
});

describe('a search and a filter', () => {
  beforeEach(async () => {
    await write(phone, {
      expenses: [expense('Bean soup', { amount: '8.75' })],
    });
  });

  test('[LEDGER-719.1] leave the payments out while the user searches', async () => {
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);

    await typeSearch('Expenses', 'bean');
    await expectListed(['Nov 18, 2026', 'Bean soup']);
    expect(listCount(expensesRoot())).toBe('1 item');

    await endSearch('Expenses');
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Bean soup']);
  });

  test('[LEDGER-719.1] leave the payments out while a filter is on', async () => {
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);

    await setAmounts('Expenses', '1');
    await expectListed(['Nov 18, 2026', 'Bean soup']);
    expect(listCount(expensesRoot())).toBe('1 item');

    await removeInFilters('Expenses');
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Bean soup']);
  });

  test('[LEDGER-719.1] say that no expense matches, whatever payment would', async () => {
    record(phone, wallet('Bean Bar', { amount: '$200.00' }));
    await open(phone);
    await expectRows(['Bean Bar']);

    await setAmounts('Expenses', '100');

    await waitFor(() => expect(noMatchesTitle(expensesRoot())).toBeTruthy());
    expect(listed()).toEqual([]);
  });
});

/** Dinner of 60.00 in the only group, today: you paid 20.00 and Casey 40.00, for all three. */
async function writeDinnerPaidByTwo(
  database: Database,
  identity: LocalIdentity,
) {
  const [{ id: groupId, members }] = await listGroups(database);
  const you = members.find((member) => member.userId === identity.userId)!;
  const casey = members.find(({ name }) => name === 'Casey')!;
  const [category] = await listCategories(database, groupId);
  await saveExpense(
    database,
    identity,
    {
      title: 'Dinner',
      amountMinor: 6000,
      currency: 'USD',
      date: TODAY,
      categoryId: category.id,
    },
    undefined,
    {
      groupId,
      payments: [
        { participant: you.id, amountMinor: 2000 },
        { participant: casey.id, amountMinor: 4000 },
      ],
      participants: members.map(({ id }) => id),
    },
  );
}

describe('an expense that takes a payment off', () => {
  test('[LEDGER-720.1] is one that the user adds by hand', async () => {
    await write(phone);
    record(phone, wallet('Bean Bar'), control());
    await open(phone);
    await expectRows(['Bean Bar', CONTROL]);

    await addExpense({ title: 'Coffee', amount: '4.50' });

    await expectListed(['Nov 18, 2026', pending(CONTROL), 'Coffee']);
  });

  test('[LEDGER-720.1] is one that was there before the notification', async () => {
    await write(phone, { expenses: [expense('Coffee')] });
    record(phone, wallet('Bean Bar'), control());
    await open(phone);

    await expectListed(['Nov 18, 2026', pending(CONTROL), 'Coffee']);
  });

  test('[LEDGER-720.1] takes one of two equal payments, and a second expense the other', async () => {
    await write(phone, { expenses: [expense('Coffee')] });
    record(
      phone,
      wallet('Bean Bar', { arrivedAt: at('09:00') }),
      wallet('Green Grocer', { arrivedAt: at('12:00') }),
      control(),
    );
    await open(phone);
    await expectRows(['Green Grocer', CONTROL]);

    await addExpense({ title: 'Tea', amount: '4.50' });
    await expectRows([CONTROL]);
  });

  test('[LEDGER-720.1] has the day, the amount and the currency of the payment', async () => {
    await write(phone, {
      expenses: [
        expense('Yesterday', { date: day(1) }),
        expense('More', { amount: '4.60' }),
      ],
    });
    await writeWith(phone, 'Australian', { currency: 'AUD' });
    record(phone, wallet('Bean Bar'));
    await open(phone);

    await expectRows(['Bean Bar']);
  });

  test('[LEDGER-708.1] [LEDGER-720.1] has the currency of the region that the phone was in then', async () => {
    await writeWith(phone, 'Coffee', { currency: 'AUD' });
    setPhoneLanguage('en-NZ');
    setRegionCurrency('NZD');
    record(
      phone,
      wallet('Bean Bar', { regionCurrency: 'AUD' }),
      wallet('Green Grocer', { amount: '$6.20', regionCurrency: null }),
    );
    await open(phone);

    await expectListed(['18 Nov 2026', pending('Green Grocer'), 'Coffee']);
    // New Zealand's own dollars: others would have letters before the sign.
    expect(linesIn(row('Green Grocer'))).toContain('$6.20');
  });

  test('[LEDGER-720.1] is a group’s, by its whole amount and not your share', async () => {
    const seed = {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
      expenses: [expense('Dinner', { amount: '60', group: 'Brisbane' })],
    };
    await write(phone, seed);
    record(
      phone,
      wallet('Bean Bar', { amount: '$60.00' }),
      wallet('Green Grocer', { amount: '$20.00' }),
    );
    await open(phone);

    // The card shows your share, $20.00, which is another payment's amount.
    await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Dinner']);
  });

  test('[LEDGER-720.1] is a group’s that you paid for others', async () => {
    await write(phone, {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
      expenses: [
        expense('Dinner', {
          amount: '60',
          group: 'Brisbane',
          splitBetween: ['Casey', 'Blake'],
        }),
      ],
    });
    record(phone, wallet('Bean Bar', { amount: '$60.00' }), control());
    await open(phone);

    await expectListed(['Nov 18, 2026', pending(CONTROL), 'Dinner']);
  });

  test('[LEDGER-720.1] is a group’s by what you paid of it too, and takes one payment then as well', async () => {
    await write(
      phone,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
      },
      undefined,
      writeDinnerPaidByTwo,
    );
    record(
      phone,
      wallet('Bean Bar', { amount: '$20.00', arrivedAt: at('09:00') }),
      wallet('Green Grocer', { amount: '$60.00', arrivedAt: at('12:00') }),
    );
    await open(phone);

    await expectListed(['Nov 18, 2026', pending('Green Grocer'), 'Dinner']);
  });

  test('[LEDGER-720.1] is not a group’s in which you have no part', async () => {
    await write(phone, {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
      expenses: [
        expense('Dinner', {
          amount: '60',
          group: 'Brisbane',
          paidBy: 'Casey',
          splitBetween: ['Blake'],
        }),
      ],
    });
    record(phone, wallet('Bean Bar', { amount: '$60.00' }));
    await open(phone);

    await expectListed(['Nov 18, 2026', pending('Bean Bar')]);
  });

  test('[LEDGER-720.1] gives the payment back when it goes to the trash, and takes it again', async () => {
    await write(phone, { expenses: [expense('Coffee')] });
    record(phone, wallet('Bean Bar'), control());
    await open(phone);
    await expectRows([CONTROL]);

    await deleteByAction('Coffee');
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), pending(CONTROL)]);

    await pressUndo('Coffee');
    await expectListed(['Nov 18, 2026', pending(CONTROL), 'Coffee']);
  });

  test('[LEDGER-720.1] is one of many of that day', async () => {
    // Far from the first of them, whichever end the app begins at.
    const amounts: Record<number, string> = { 10: '4.50', 140: '6.20' };
    await write(phone, {
      expenses: Array.from({ length: 150 }, (_, index) =>
        expense(`Expense ${index + 1}`, { amount: amounts[index + 1] ?? '1' }),
      ),
    });
    record(
      phone,
      wallet('Bean Bar'),
      wallet('Green Grocer', { amount: '$6.20' }),
      control(),
    );
    await open(phone);

    await expectRows([CONTROL]);
  });

  test('[LEDGER-720.1] has one of the amounts that a payment without an amount may be', async () => {
    await write(phone, { expenses: [expense('Coffee')] });
    record(phone, bank(NO_AMOUNT), control());
    await open(phone);

    await expectListed(['Nov 18, 2026', pending(CONTROL), 'Coffee']);
  });
});

describe('which payment an expense takes off', () => {
  const twoPayments = () =>
    record(
      phone,
      wallet('Bean Bar', { arrivedAt: at('09:00') }),
      wallet('Green Grocer', { arrivedAt: at('12:00') }),
    );

  test('[LEDGER-721.1] is the one with its title for a shop, before an earlier one', async () => {
    await write(phone, { expenses: [expense('GREEN GROCER')] });
    twoPayments();
    await open(phone);

    await expectRows(['Bean Bar']);
  });

  test('[LEDGER-721.1] is the one of its store, before an earlier one', async () => {
    await writeWith(phone, 'Fruit', { store: 'Green Grocer' });
    twoPayments();
    await open(phone);

    await expectRows(['Bean Bar']);
  });

  test('[LEDGER-721.1] is the earliest when none has its name', async () => {
    await write(phone, { expenses: [expense('Snack')] });
    twoPayments();
    await open(phone);

    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-721.1] is another one for each expense', async () => {
    await write(phone, {
      expenses: [expense('Green Grocer'), expense('Snack')],
    });
    twoPayments();
    record(phone, wallet('Night Market', { arrivedAt: at('14:00') }));
    await open(phone);

    await expectRows(['Night Market']);
  });

  test('[LEDGER-721.1] is chosen first by the expense that was added first', async () => {
    await write(phone, { expenses: [expense('Snack'), expense('Bean Bar')] });
    twoPayments();
    record(phone, wallet('Bean Bar', { arrivedAt: at('14:00') }));
    await open(phone);

    // The other way round, Snack would take Green Grocer's.
    await expectRows(['Green Grocer']);
  });

  test('[LEDGER-721.1] is one with an amount before an earlier one without', async () => {
    await write(phone, { expenses: [expense('Snack')] });
    record(
      phone,
      bank(NO_AMOUNT, { arrivedAt: at('09:00') }),
      wallet('Bean Bar', { arrivedAt: at('10:00') }),
    );
    await open(phone);

    await expectRows([NO_AMOUNT]);
  });
});

/** The color a text is drawn in. */
const colorOf = (view: Parameters<typeof nameOf>[0]) =>
  StyleSheet.flatten(view.props.style)?.color;

describe('a row', () => {
  test('[LEDGER-722.1] is a card with the shop, a gray amount, the category and Pending', async () => {
    // Before the app starts: a hook's render becomes what `screen` queries.
    const { text, textMuted } = (await renderHook(() => useThemeColors()))
      .result.current;
    await write(phone, {
      expenses: [
        expense('Bean Bar', { category: 'Shopping', date: '2026-10-01' }),
      ],
    });
    record(phone, wallet('Bean Bar, Newtown'));
    await open(phone);
    await expectRows(['Bean Bar']);

    const shown = row('Bean Bar');
    expect(linesIn(shown).join(' ')).toBe('Bean Bar $4.50 Shopping Pending');
    expect(emojiIn(shown)).toEqual(['🛍️']);
    const [emoji] = emojiTexts(shown);
    expect(inTreeOrder(emoji, textIn(shown, 'Bean Bar'))).toBe(true);
    expect(colorOf(textIn(shown, '$4.50'))).toEqual(textMuted);
    expect(colorOf(textIn(shown, 'Pending'))).toEqual(textMuted);
    expect(sameColor(colorOf(textIn(shown, 'Bean Bar')), text)).toBe(true);
    expect(dotColors(shown)).toHaveLength(1);
    await allTime();
    await waitFor(() => expect(cards()).toHaveLength(1));
    expect(dotColors(row('Bean Bar'))).toEqual(dotColors(cards()[0]));
  });

  test('[LEDGER-722.1] leaves the place of an amount that is not told empty', async () => {
    await write(phone);
    record(phone, bank(NO_AMOUNT));
    await open(phone);
    await expectRows([NO_AMOUNT]);

    expect(linesIn(row(NO_AMOUNT))).toEqual([
      NO_AMOUNT,
      'Uncategorized',
      'Pending',
    ]);
    expect(emojiIn(row(NO_AMOUNT))).toEqual(['🏷️']);
  });

  test('[LEDGER-722.1] says Payment when nothing but the amount is known', async () => {
    await write(phone);
    record(phone, { title: '$4.50' });
    await open(phone);
    await expectRows(['Payment']);

    expect(linesIn(row('Payment'))).toEqual([
      'Payment',
      '$4.50',
      'Uncategorized',
      'Pending',
    ]);
  });

  test('[LEDGER-722.1] fades the shop and the category, and shows the amount and Pending in full', async () => {
    const shop = 'Shop '.repeat(12).trim();
    await write(phone);
    record(phone, wallet(shop));
    await open(phone);
    await expectRows([shop]);

    const shown = row(shop);
    expectOneFadingLine(textIn(shown, shop));
    expectOneFadingLine(textIn(shown, 'Uncategorized'));
    for (const full of ['$4.50', 'Pending'])
      expect(textIn(shown, full).props.numberOfLines).toBeFalsy();
  });

  test('[LEDGER-722.1] is in the language of the app', async () => {
    setPhoneLanguage('zh-Hant-TW');
    await write(phone);
    record(phone, { title: 'US$4.50' });
    await open(phone);

    const [list] = nativeViews(/^RNSScreen$/, tab('支出'));
    await waitFor(() => expect(rowsIn(list, '待確認')).toHaveLength(1));
    const lines = linesIn(rowsIn(list, '待確認')[0]);
    expect([lines[0], ...lines.slice(2)]).toEqual(['付款', '未分類', '待確認']);
  });
});

describe('a row for a screen reader', () => {
  test('[LEDGER-723.1] is one element with its texts and its day, without the emoji', async () => {
    await write(phone, {
      expenses: [
        expense('Bean Bar', { category: 'Shopping', date: '2026-10-01' }),
      ],
    });
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);

    const shown = row('Bean Bar');
    expect(emojiIn(shown)).toEqual(['🛍️']);
    expect(asRead(nameOf(shown))).toBe(
      'Bean Bar, $4.50, Pending, Shopping, Nov 18, 2026',
    );
    expect(shown.props.accessibilityHint).toBeFalsy();
    expect(shown.props.accessibilityRole).not.toBe('button');
    expect(within(shown).queryAllByRole('button')).toEqual([]);
    expect(actionLabels(shown)).toEqual([]);
    expect(
      shown
        .queryAll((view) => view.props.accessible === true)
        .map((view) => nameOf(view)),
    ).toEqual([]);
  });

  test('[LEDGER-723.1] leaves out an amount that the row does not show', async () => {
    await write(phone);
    record(phone, { title: NO_AMOUNT });
    await open(phone);
    await expectRows([NO_AMOUNT]);

    expect(asRead(nameOf(row(NO_AMOUNT)))).toBe(
      `${NO_AMOUNT}, Pending, Uncategorized, Nov 18, 2026`,
    );
  });

  test('[LEDGER-723.1] does nothing when it is tapped', async () => {
    await write(phone);
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);
    const before = JSON.stringify(screen.toJSON());

    await fireEvent.press(textIn(row('Bean Bar'), 'Bean Bar'));

    expect(selectedTab()).toBe('Expenses');
    expect(JSON.stringify(screen.toJSON())).toBe(before);
  });
});

describe('a payment’s category', () => {
  const categoryLine = (title: string) => linesIn(row(title)).join(' ');

  test('[LEDGER-724.1] is that of the last expense at its shop', async () => {
    await write(phone, {
      expenses: [
        expense('Bean Bar', { category: 'Shopping', date: day(17) }),
        expense('Taxi', { category: 'Transportation' }),
      ],
    });
    record(phone, wallet('BEAN BAR', { amount: '$6.20' }));
    await open(phone);
    await expectRows(['BEAN BAR']);

    expect(categoryLine('BEAN BAR')).toContain('Shopping');
    const { color } = (await inTheApp(listCategories)).find(
      ({ name }) => name === 'Shopping',
    )!;
    expect(dotColors(row('BEAN BAR'))).toEqual([color.toUpperCase()]);
  });

  test('[LEDGER-724.1] is that of a merchant on the list when there is no expense', async () => {
    await write(phone);
    record(phone, wallet('STARBUCKS 45678'));
    await open(phone);
    await expectRows(['STARBUCKS 45678']);

    expect(categoryLine('STARBUCKS 45678')).toContain('Food & Dining');
  });

  test('[LEDGER-724.1] is looked up without the control characters of the notification', async () => {
    await write(phone, {
      expenses: [expense('Bean Bar', { category: 'Shopping', date: day(17) })],
    });
    record(phone, wallet('Bean\tBar', { amount: '$6.20' }));
    await open(phone);
    await expectRows(['Bean Bar']);

    expect(categoryLine('Bean Bar')).toContain('Shopping');
  });

  test('[LEDGER-725.1] is Uncategorized for a shop that is not known, not the category of the last expense', async () => {
    await write(phone, {
      expenses: [expense('Taxi', { category: 'Transportation' })],
    });
    record(phone, wallet('Bean Bar', { amount: '$6.20' }));
    await open(phone);
    await expectRows(['Bean Bar']);

    expect(categoryLine('Bean Bar')).toContain('Uncategorized');
    expect(dotColors(row('Bean Bar'))).toHaveLength(1);
    expect(dotColors(row('Bean Bar'))).not.toEqual(dotColors(cards()[0]));
  });

  test('[LEDGER-725.1] is Uncategorized for a payment without a title, whatever an expense called Payment has', async () => {
    await write(phone, {
      expenses: [expense('Payment', { category: 'Shopping', date: day(17) })],
    });
    record(phone, { title: '$6.20' });
    await open(phone);
    await expectRows(['Payment']);

    expect(categoryLine('Payment')).toContain('Uncategorized');
  });
});

describe('what does not count a payment', () => {
  test('[LEDGER-726.1] is the total, and the number of items', async () => {
    await write(phone, { expenses: [expense('Lunch', { amount: '12' })] });
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);
    expect(listTotal()).toEqual(['$12.00']);

    await allTime();
    await expectRows(['Bean Bar']);
    expect(listTotal()).toEqual(['1 item']);
  });

  test('[LEDGER-726.1] is the total of a phone without expenses', async () => {
    await write(phone);
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);

    expect(listTotal()).toEqual(['—']);
  });

  test('[LEDGER-726.1] is the way to an earlier period', async () => {
    await write(phone, {
      expenses: [expense('Lunch', { date: '2026-08-15' })],
    });
    record(phone, wallet('Bean Bar', { arrivedAt: at('12:00', '2026-10-05') }));
    await open(phone);
    expect(nameOf(showEarlierButton(expensesRoot())!)).toBe('Show August 2026');

    await chooseLastMonth('Expenses');
    await expectRows(['Bean Bar']);
  });

  test('[LEDGER-726.1] is a group’s screen, and Insights', async () => {
    await write(phone, {
      name: 'Taylor',
      groups: [{ name: 'Brisbane', members: ['Casey'] }],
      expenses: [expense('Dinner', { amount: '60', group: 'Brisbane' })],
    });
    record(phone, wallet('Bean Bar'));
    await open(phone);
    await expectRows(['Bean Bar']);

    await openInsights();
    await expectInsights();
    const insights = linesIn(tab('Expenses')).slice(
      linesIn(expensesRoot()).length,
    );
    expect(insights.join(' ')).toContain('$30.00');
    expect(insights.join(' ')).not.toMatch(/Bean Bar|\$34\.50|\$4\.50|Pending/);

    await tapTab('Groups');
    await openGroup('Brisbane');
    const group = linesIn(screenOf('Brisbane')).join(' ');
    expect(group).toContain('Dinner');
    expect(group).not.toMatch(/Bean Bar|\$64\.50|\$4\.50|Pending/);
  });
});

test('[LEDGER-32.4] says that there are no expenses only while the list shows no payment either', async () => {
  await write(phone);
  record(phone, wallet('Bean Bar'));
  await open(phone);
  const shown = () => ({
    message: linesIn(expensesRoot()).includes(EMPTY_LIST),
    listed: listed(),
  });

  await waitFor(() =>
    expect(shown()).toEqual({
      message: false,
      listed: ['Nov 18, 2026', pending('Bean Bar')],
    }),
  );
  await chooseLastMonth('Expenses');
  await waitFor(() => expect(shown()).toEqual({ message: true, listed: [] }));
});

test('[LEDGER-71.4] shows the payment again, and not that there are no expenses, once the expense that took it off is in the trash', async () => {
  await write(phone, { expenses: [expense('Coffee')] });
  record(phone, wallet('Bean Bar'));
  await open(phone);
  await expectListed(['Nov 18, 2026', 'Coffee']);

  await deleteByAction('Coffee');

  await expectListed(['Nov 18, 2026', pending('Bean Bar')]);
  expect(linesIn(expensesRoot())).not.toContain(EMPTY_LIST);
  expect(listTotal()).toEqual(['—']);
});

test('[LEDGER-102.2] puts the date above each run of payments and cards of that day', async () => {
  await write(phone, {
    expenses: [
      expense('Taxi', { amount: '30', date: day(2) }),
      expense('Lunch', { amount: '12' }),
    ],
  });
  record(
    phone,
    wallet('Bean Bar', { arrivedAt: at('09:00') }),
    wallet('Green Grocer', { amount: '$35.00', arrivedAt: at('13:00') }),
    wallet('Night Market', {
      amount: '$40.00',
      arrivedAt: at('12:00', day(1)),
    }),
  );
  await open(phone);

  await expectListed([
    'Nov 18, 2026',
    pending('Green Grocer'),
    pending('Bean Bar'),
    'Lunch',
    'Nov 17, 2026',
    pending('Night Market'),
    'Nov 16, 2026',
    'Taxi',
  ]);
  expect(dateHeadings(expensesRoot())).toEqual([
    'Nov 18, 2026',
    'Nov 17, 2026',
    'Nov 16, 2026',
  ]);

  await chooseSort(expensesRoot(), 'Lowest Amount');
  await expectListed([
    'Nov 18, 2026',
    pending('Bean Bar'),
    'Lunch',
    'Nov 16, 2026',
    'Taxi',
    'Nov 18, 2026',
    pending('Green Grocer'),
    'Nov 17, 2026',
    pending('Night Market'),
  ]);
});

test('[LEDGER-116.4] says nothing of a period without expenses while it has a payment', async () => {
  await write(phone, { expenses: [expense('Lunch', { date: '2026-08-15' })] });
  record(phone, wallet('Bean Bar'));
  await open(phone);
  const shown = () => {
    const show = showEarlierButton(expensesRoot());
    return {
      title: emptyPeriodTitle(expensesRoot()),
      show: show && nameOf(show),
      listed: listed(),
    };
  };

  await waitFor(() =>
    expect(shown()).toEqual({
      title: undefined,
      show: undefined,
      listed: ['Nov 18, 2026', pending('Bean Bar')],
    }),
  );
  await chooseLastMonth('Expenses');
  await waitFor(() =>
    expect(shown()).toEqual({
      title: 'No Expenses in October 2026',
      show: 'Show August 2026',
      listed: [],
    }),
  );
});

test('[LEDGER-122.6] puts the sort button on the date above a payment that starts the list, and shows none for payments alone', async () => {
  await write(phone, { expenses: [expense('Lunch', { date: day(1) })] });
  record(
    phone,
    wallet('Bean Bar'),
    wallet('Green Grocer', { arrivedAt: at('12:00', '2026-10-05') }),
  );
  await open(phone);

  await expectListed([
    'Nov 18, 2026',
    pending('Bean Bar'),
    'Nov 17, 2026',
    'Lunch',
  ]);
  expect(sortOnDateLine(expensesRoot(), 'Nov 18, 2026')).toBe(true);
  expect(sortOnDateLine(expensesRoot(), 'Nov 17, 2026')).toBe(false);

  await chooseLastMonth('Expenses');
  await expectListed(['Oct 5, 2026', pending('Green Grocer')]);
  expect(sortName(expensesRoot())).toBeUndefined();
  expect(sortArrows(expensesRoot())).toEqual([]);
});

describe('a list that shows', () => {
  test('[LEDGER-727.1] takes in a payment as it is recorded', async () => {
    await write(phone, { expenses: [expense('Lunch', { amount: '12' })] });
    await open(phone);
    await expectListed(['Nov 18, 2026', 'Lunch']);

    await actionRecords(wallet('Bean Bar'), {
      at: at('15:01'),
      utcOffsetMinutes: UTC_OFFSET,
    });

    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Lunch']);
  });

  test('[LEDGER-727.1] follows an expense that is edited', async () => {
    await write(phone, { expenses: [expense('Coffee', { amount: '4.60' })] });
    record(phone, wallet('Bean Bar'), control());
    await open(phone);
    await expectRows(['Bean Bar', CONTROL]);
    const [{ id }] = await inTheApp(listExpenses);

    await editExpense(id, { amount: '4.50' });
    await expectRows([CONTROL]);

    await editExpense(id, { amount: '4.70' });
    await expectRows(['Bean Bar', CONTROL]);
  });

  test('[LEDGER-727.1] follows a category that is renamed', async () => {
    await write(phone, {
      expenses: [expense('Bean Bar', { category: 'Shopping', date: day(17) })],
    });
    record(phone, wallet('Bean Bar', { amount: '$6.20' }));
    await open(phone);
    await expectRows(['Bean Bar']);
    expect(linesIn(row('Bean Bar')).join(' ')).toContain('Shopping');
    expect(emojiIn(row('Bean Bar'))).toEqual(['🛍️']);

    await editCategory('Shopping', 'Errands');

    await waitFor(() =>
      expect(linesIn(row('Bean Bar')).join(' ')).toContain('Errands'),
    );
    expect(emojiIn(row('Bean Bar'))).toEqual(['🏷️']);
  });
});

describe('recorded payments that are not there', () => {
  beforeEach(async () => {
    await write(phone, { expenses: [expense('Lunch', { amount: '12' })] });
    record(phone, wallet('Bean Bar'));
  });

  test('[LEDGER-728.1] are not waited for by the cards and the total', async () => {
    const answer = holdPayments();
    await open(phone);

    await expectListed(['Nov 18, 2026', 'Lunch']);
    expect(listTotal()).toEqual(['$12.00']);

    await answer();
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Lunch']);
  });

  test('[LEDGER-728.1] leave the list as it is when they cannot be read', async () => {
    failPayments();
    const app = await open(phone);

    await expectListed(['Nov 18, 2026', 'Lunch']);
    expect(listTotal()).toEqual(['$12.00']);
    expect(screen.queryByRole('button', { name: 'Try Again' })).toBeNull();

    // The payment is there all the same, once it can be read.
    await app.unmount();
    resetPaymentReads();
    await open(phone);
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Lunch']);
  });

  test('[LEDGER-728.1] stay as they were last read when they cannot be read again', async () => {
    await open(phone);
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Lunch']);
    const [{ id }] = await inTheApp(listExpenses);

    failPayments();
    await actionRecords(wallet('Green Grocer'), {
      at: at('15:01'),
      utcOffsetMinutes: UTC_OFFSET,
    });
    await editExpense(id, { title: 'Brunch' });
    await expectListed(['Nov 18, 2026', pending('Bean Bar'), 'Brunch']);
    expect(screen.queryByRole('button', { name: 'Try Again' })).toBeNull();

    resetPaymentReads();
    await editExpense(id, { title: 'Lunch' });
    await expectListed([
      'Nov 18, 2026',
      pending('Green Grocer'),
      pending('Bean Bar'),
      'Lunch',
    ]);
  });
});
