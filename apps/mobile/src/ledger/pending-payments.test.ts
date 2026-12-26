import {
  ensureDefaultCategories,
  listCategories,
} from '../categories/repository';
import { ensureLocalIdentity, type LocalIdentity } from '../shell/identity';
import { appMigrations } from '../shell/migrations';
import { initializeDatabase, type Database } from '../storage';
import { openNodeDatabase } from '../storage/node';
import { saveExpense } from './expenses';
import { NO_FILTER } from './list-filter';
import { paymentDraft } from './payment-draft';
import {
  dismissPayment,
  paymentsInList,
  readPayments,
  readPaymentToEnter,
  readPendingPayments,
  withoutEntered,
} from './pending-payments';

// Every notification, card and shop here is made up.

let database: Database;
let identity: LocalIdentity;

beforeEach(async () => {
  database = openNodeDatabase(':memory:');
  identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return { ...local, name: 'Taylor' };
    },
  );
});
afterEach(async () => database.close());

/** Records Wallet's $4.50 at `shop`, `minute` minutes into a day. */
const record = (shop: string, minute: number) =>
  database.run(
    `INSERT INTO recorded_payments
       (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, title, subtitle, body)
     VALUES (?, ?, 660, NULL, 'ios', 'Wallet', 'Everyday Card', ?, '$4.50')`,
    [
      `5b2f3c8e-1d47-4a60-9c3b-${String(minute).padStart(12, '0')}`,
      Date.UTC(2026, 10, 18, 9, minute),
      shop,
    ],
  );

/** The pending payments, and how many times the database was asked for them. */
async function pendingPayments() {
  const all = jest.spyOn(database, 'all');
  const pending = await readPendingPayments(
    database,
    identity,
    await readPayments(database, 'USD'),
  );
  const { length } = all.mock.calls;
  all.mockRestore();
  return { pending, reads: length };
}

test('the categories of all payments are looked up at once', async () => {
  const [shopping, travel] = (
    await listCategories(database, identity.personalSpaceId)
  ).filter(({ name }) => ['Shopping', 'Travel'].includes(name));
  for (const [title, { id }] of [
    ['Bean Bar', shopping],
    ['Green Grocer', travel],
  ] as const)
    await saveExpense(database, identity, {
      title,
      amountMinor: 1000,
      currency: 'USD',
      date: '2026-10-01',
      categoryId: id,
    });
  await record('Bean Bar', 0);
  const { reads } = await pendingPayments();
  await record('GREEN GROCER', 1);
  await record('Starbucks 123', 2);
  await record('BEAN BAR', 3);
  await record('Night Market', 4);
  const more = await pendingPayments();

  expect(
    more.pending.map(({ title, category }) => [title, category.name]),
  ).toEqual([
    ['Bean Bar', shopping.name],
    ['GREEN GROCER', travel.name],
    ['Starbucks 123', 'Food & Dining'],
    ['BEAN BAR', shopping.name],
    ['Night Market', 'Uncategorized'],
  ]);
  expect(more.reads).toBe(reads);
});

test('a phone without recorded payments is asked for nothing else', async () => {
  expect(await pendingPayments()).toEqual({ pending: [], reads: 1 });
});

test('an expense that others paid takes a payment off by its whole amount alone', async () => {
  await record('Bean Bar', 0);
  const payments = await readPayments(database, 'USD');
  const expense = {
    title: 'Coffee',
    store: null,
    date: payments[0].date,
    currency: 'USD',
    yourPaid: 0,
  };

  expect(withoutEntered(payments, [{ ...expense, amountMinor: 450 }])).toEqual(
    [],
  );
  expect(withoutEntered(payments, [{ ...expense, amountMinor: 900 }])).toEqual(
    payments,
  );
});

test('a payment that an import has taken from under its form gets no mark', async () => {
  await record('Bean Bar', 0);
  const [payment] = (await pendingPayments()).pending;
  await database.run('DELETE FROM recorded_payments');

  expect(await dismissPayment(database, payment)).toBe(false);
  await saveExpense(database, identity, {
    title: 'Bean Bar',
    amountMinor: 450,
    currency: 'USD',
    date: payment.date,
    categoryId: payment.category.id,
    entersPayment: payment.notificationIds,
  });

  expect(
    await database.all(
      `SELECT (SELECT count(*) FROM expenses) AS expenses,
        (SELECT count(*) FROM dismissed_payments) AS dismissed,
        (SELECT count(*) FROM entered_payments) AS entered`,
    ),
  ).toEqual([{ expenses: 1, dismissed: 0, entered: 0 }]);
});

test('the stores are searched for the shop as the title has it', async () => {
  await record('STARBUCKS 45678', 0);
  const [payment] = (await pendingPayments()).pending;
  const draft = paymentDraft(
    { ...payment, texts: [] },
    [],
    payment.date,
    'USD',
  );

  expect(payment.shop).toBe('STARBUCKS 45678');
  expect(draft).toMatchObject({ title: 'Starbucks', storeSearch: 'Starbucks' });
});

test('a search has no pending payment, whatever it looks for', async () => {
  await record('Bean Bar', 0);
  const { pending } = await pendingPayments();
  const selection = {
    groupId: undefined,
    dates: undefined,
    filter: NO_FILTER,
  };

  expect(paymentsInList(pending, selection, '')).toEqual(pending);
  expect(paymentsInList(pending, selection, 'Bean')).toEqual([]);
});

test('a moment that no phone gives takes no other payment away', async () => {
  await record('Bean Bar', 0);
  // The furthest that the table takes: only an export file that somebody edited has them.
  for (const [id, arrivedAt, offset] of [
    ['a', 8.64e15, 1439],
    ['b', -8.64e15, -1439],
  ])
    await database.run(
      `INSERT INTO recorded_payments
         (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, body)
       VALUES (?, ?, ?, NULL, 'ios', 'Wallet', '$4.50')`,
      [`5b2f3c8e-1d47-4a60-9c3b-00000000000${id}`, arrivedAt, offset],
    );

  expect((await readPayments(database, 'USD')).map(({ date }) => date)).toEqual(
    ['1970-01-01', '2026-11-18', '9999-12-31'],
  );
});

test('a text in which nothing can be seen is left out, and as the longer text it leaves the body', async () => {
  const id = '5b2f3c8e-1d47-4a60-9c3b-000000000000';
  const longer = 'You spent $4.50 at Bean Bar.\nThank you';
  await record('Bean Bar', 0);
  const texts = async (title: string, longText: string) => {
    await database.run(
      "UPDATE recorded_payments SET system = 'android', title = ?, longText = ?",
      [title, longText],
    );
    return (await readPaymentToEnter(database, identity, 'USD', id))?.texts;
  };

  expect(await texts('Card purchase', longer)).toEqual([
    'Card purchase',
    'Bean Bar',
    longer,
  ]);
  // Spaces, a line break, a control character and one without a width.
  for (const nothing of ['', ' \u3000', '\n', '\u0007', '\u200b'])
    expect(await texts(nothing, nothing)).toEqual(['Bean Bar', '$4.50']);
  // Apple's logo has no place in Unicode, and yet a phone shows it.
  expect(await texts('\uf8ff', '\uf8ff')).toEqual([
    '\uf8ff',
    'Bean Bar',
    '\uf8ff',
  ]);
});
