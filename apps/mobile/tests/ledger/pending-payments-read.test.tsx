import { Text } from 'react-native';
import { act, render, screen, waitFor } from '@testing-library/react-native';
import {
  ensureDefaultCategories,
  listCategories,
} from '../../src/categories/repository';
import { notifyExpensesChanged, saveExpense } from '../../src/ledger/expenses';
import { NO_FILTER } from '../../src/ledger/list-filter';
import { notifyPaymentsRecorded } from '../../src/ledger/recorded-payments';
import {
  useListCards,
  usePendingPayments,
} from '../../src/ledger/use-expense-list';
import { useExpenseRead } from '../../src/ledger/use-expenses';
import {
  ensureLocalIdentity,
  type LocalIdentity,
} from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// When the expense list reads its pending payments again, and what stays when it cannot. Every
// notification, card and shop here is made up.

let mockDatabase: Database;
let mockIdentity: LocalIdentity;
jest.mock('../../src/shell', () => ({
  useLocalDatabase: () => mockDatabase,
  useLocalIdentity: () => mockIdentity,
}));
jest.mock('expo-router/react-navigation', () => ({
  ...jest.requireActual<object>('expo-router/react-navigation'),
  useIsFocused: () => true,
}));

let mockRegion: 'US' | 'AU';
jest.mock('expo-localization', () => ({
  ...jest.requireActual<object>('expo-localization'),
  getLocales: () => [
    {
      languageTag: `en-${mockRegion}`,
      languageCode: 'en',
      regionCode: mockRegion,
      languageCurrencyCode: mockRegion === 'US' ? 'USD' : 'AUD',
      currencyCode: mockRegion === 'US' ? 'USD' : 'AUD',
    },
  ],
}));

/** What cannot be read. */
let broken: RegExp | undefined;
let reads: string[];
/** While it is there, the reads that wait for their answer: `answerAll` gives them one at a time. */
let waiting: (() => void)[] | undefined;

beforeEach(async () => {
  mockRegion = 'US';
  broken = undefined;
  reads = [];
  waiting = undefined;
  const database = openNodeDatabase(':memory:');
  mockIdentity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return { ...local, name: 'Taylor' };
    },
  );
  mockDatabase = {
    ...database,
    all: async (sql, parameters) => {
      reads.push(sql);
      if (broken?.test(sql))
        throw new Error('database disk image is malformed');
      if (waiting) await new Promise<void>((answer) => waiting!.push(answer));
      return database.all(sql, parameters);
    },
  };
});
afterEach(async () => mockDatabase.close());

let recorded = 0;
/** Records Wallet's `amount` at `shop`, and says so to those who listen. */
async function record(shop: string, amount: string) {
  recorded += 1;
  await mockDatabase.run(
    `INSERT INTO recorded_payments
       (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, title, subtitle, body)
     VALUES (?, ?, -480, NULL, 'ios', 'Wallet', 'Everyday Card', ?, ?)`,
    [
      `5b2f3c8e-1d47-4a60-9c3b-${String(recorded).padStart(12, '0')}`,
      Date.UTC(2026, 10, 18, 20, recorded),
      shop,
      amount,
    ],
  );
  await act(async () => notifyPaymentsRecorded(mockDatabase));
}

async function enter(title: string, amountMinor: number) {
  const [{ id: categoryId }] = await listCategories(mockDatabase);
  await act(async () => {
    await saveExpense(mockDatabase, mockIdentity, {
      title,
      amountMinor,
      currency: 'USD',
      date: '2026-11-18',
      categoryId,
    });
  });
}

function Shown({ enabled = true }: { enabled?: boolean }) {
  const { pending } = usePendingPayments(enabled);
  return <Text>{pending.map(({ title }) => title).join(', ') || 'None'}</Text>;
}

const expectShown = (text: string) =>
  waitFor(() => expect(screen.getByText(text)).toBeTruthy());

const paymentReads = () =>
  reads.filter((sql) => sql.includes('recorded_payments')).length;

test('the recorded payments are read again when they change, and not when the expenses do', async () => {
  await record('Bean Bar', '$4.50');
  await record('Green Grocer', '$6.20');
  await render(<Shown />);
  await expectShown('Bean Bar, Green Grocer');
  await enter('Coffee', 450);
  await expectShown('Green Grocer');
  await enter('Lunch', 1200);
  expect(paymentReads()).toBe(1);

  await record('Night Market', '$77.00');
  await expectShown('Green Grocer, Night Market');
  expect(paymentReads()).toBe(2);
});

test('nothing is read before the cards are there', async () => {
  await record('Bean Bar', '$4.50');
  const { rerender } = await render(<Shown enabled={false} />);
  await act(async () => notifyExpensesChanged(mockDatabase));
  expect(paymentReads()).toBe(0);

  await rerender(<Shown />);
  await expectShown('Bean Bar');
});

test('a read that fails leaves the payments as they were, and the next one tries again', async () => {
  await record('Bean Bar', '$4.50');
  await record('Green Grocer', '$6.20');
  await render(<Shown />);
  await expectShown('Bean Bar, Green Grocer');

  broken = /recorded_payments/;
  await record('Night Market', '$77.00');
  await expectShown('Bean Bar, Green Grocer');

  broken = /yourPaid/;
  await enter('Coffee', 450);
  await expectShown('Bean Bar, Green Grocer');

  broken = undefined;
  await act(async () => notifyExpensesChanged(mockDatabase));
  await expectShown('Green Grocer, Night Market');
});

test('the payments are read with the currency of the region that the phone changes to', async () => {
  await record('Bean Bar', '$4.50');
  await enter('Coffee', 450);
  const { rerender } = await render(<Shown />);
  await expectShown('None');
  await waitFor(() => expect(paymentReads()).toBe(1));

  mockRegion = 'AU';
  await rerender(<Shown />);
  await expectShown('Bean Bar');
});

// Inside one `act`, what several answers draw is one drawing.
async function answerAll() {
  while (waiting!.length > 0) await act(async () => waiting!.shift()!());
}

let drawings: number;
/** Counted here and not in the list: React can call that one again and then draw nothing. */
function Drawn({ text }: { text: string }) {
  drawings += 1;
  return <Text>{text}</Text>;
}

/** As the expense list does it: the cards first, then the payments. */
function List() {
  const { data } = useListCards({ filter: NO_FILTER }, 'newest', '', 100);
  const { pending } = usePendingPayments(data !== undefined);
  const titles = [...pending, ...(data?.cards ?? [])].map(({ title }) => title);
  return <Drawn text={titles.join(', ') || 'None'} />;
}

test.each([
  ['no payment', undefined, 'Coffee'],
  ['a payment that stays', 'Bean Bar', 'Bean Bar, Coffee'],
])(
  'with %s, a change of the ledger draws the list once',
  async (_, shop, text) => {
    if (shop) await record(shop, '$4.50');
    await enter('Coffee', 1000);
    waiting = [];
    drawings = 0;
    await render(<List />);
    await answerAll();
    await expectShown(text);
    // Without anything, with the cards, and with the payments when there are any.
    expect(drawings).toBe(shop ? 3 : 2);

    drawings = 0;
    await act(async () => notifyExpensesChanged(mockDatabase));
    await answerAll();
    expect(drawings).toBe(1);
  },
);

test('data that stays the same is still told to be of another key', async () => {
  function Same({ of }: { of: string }) {
    const { key } = useExpenseRead(of, async () => 'same');
    return <Text>{key ?? 'None'}</Text>;
  }
  const { rerender } = await render(<Same of="one" />);
  await expectShown('one');
  await rerender(<Same of="other" />);
  await expectShown('other');
});

test('a list that never shows payments does not hear of new ones', async () => {
  waiting = [];
  function Group() {
    usePendingPayments(false);
    return <Drawn text="None" />;
  }
  await render(<Group />);
  drawings = 0;
  await act(async () => notifyPaymentsRecorded(mockDatabase));
  expect(drawings).toBe(0);
});
