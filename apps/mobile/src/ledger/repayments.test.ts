import {
  ensureDefaultCategories,
  listCategories,
} from '../categories/repository';
import { addGroupMember, createGroup, listGroups } from '../groups';
import { ensureLocalIdentity } from '../shell/identity';
import { appMigrations } from '../shell/migrations';
import { initializeDatabase } from '../storage';
import { openNodeDatabase } from '../storage/node';
import { listExpenses, saveExpense } from './expenses';
import type { ListOrder } from './list-order';
import type { PendingPayment } from './pending-payments';
import {
  keepRepaymentPlaces,
  readRepaymentRows,
  saveRepayment,
  withRows,
  type RepaymentRow,
} from './repayments';

const card = (
  id: string,
  date: string,
  addedOrder: number,
  amountMinor = 1000,
  changedAt: number | null = null,
) => ({ id, date, addedOrder, amountMinor, currency: 'USD', changedAt });

const repayment = (
  id: string,
  date: string,
  addedOrder: number,
  addedAfter: number,
  amountMinor = 1000,
  changedAt = 0,
): RepaymentRow => ({
  id,
  spaceId: 'group',
  date,
  amountMinor,
  currency: 'USD',
  payer: 'a',
  receiver: 'b',
  payerName: 'A',
  payerUserId: null,
  receiverName: 'B',
  receiverUserId: null,
  changedAt,
  addedOrder,
  addedAfter,
  trashOrder: null,
  unsent: false,
});

const ids = (items: { id: string }[]) => items.map(({ id }) => id).join(' ');

test('puts a repayment after the expense added last before it, within its day', () => {
  const cards = [card('c3', '2026-10-30', 3), card('c1', '2026-10-30', 1)];
  const rows = [
    repayment('r1', '2026-10-30', 1, 1),
    repayment('r2', '2026-10-30', 2, 1),
    repayment('old', '2026-10-28', 3, 3),
    repayment('first', '2026-10-30', 4, 0),
  ];
  expect(ids(withRows(cards, rows, 'newest', true))).toBe(
    'c3 r2 r1 c1 first old',
  );
  expect(ids(withRows(cards.toReversed(), rows, 'oldest', true))).toBe(
    'old first c1 r1 r2 c3',
  );
});

test('orders by amount in whole units and by the moment last written', () => {
  const big = card('big', '2026-10-01', 1, 6000, 10);
  const small = card('small', '2026-10-02', 2, 500, null);
  const yen = {
    ...repayment('yen', '2026-10-03', 1, 2, 30, 20),
    currency: 'JPY',
  };
  expect(ids(withRows([big, small], [yen], 'highest', true))).toBe(
    'big yen small',
  );
  expect(ids(withRows([small, big], [yen], 'lowest', true))).toBe(
    'small yen big',
  );
  // A card the phone never wrote has no time and comes last.
  expect(ids(withRows([big, small], [yen], 'edited', true))).toBe(
    'yen big small',
  );
});

test('holds back the repayments after the last card read until every card is read', () => {
  const cards = [card('c2', '2026-10-30', 2)];
  const rows = [
    repayment('newer', '2026-10-31', 1, 2),
    repayment('older', '2026-10-01', 2, 2),
  ];
  expect(ids(withRows(cards, rows, 'newest', false))).toBe('newer c2');
  expect(ids(withRows(cards, rows, 'newest', true))).toBe('newer c2 older');
});

const payment = (
  id: string,
  arrivedAt: number,
  amountMinor?: number,
  arrivedOrder = 0,
): PendingPayment => ({
  id,
  notificationIds: [id],
  arrivedAt,
  arrivedOrder,
  utcOffsetMinutes: 0,
  date: '2026-10-30',
  title: id,
  source: null,
  amounts: amountMinor === undefined ? [] : [{ amountMinor, currency: 'USD' }],
  category: {
    id: 'category',
    name: 'Uncategorized',
    color: '#000000',
    isDefault: true,
    isUncategorized: true,
    isArchived: false,
    spaceId: 'personal',
  },
});

test('puts a payment by the amount that the card shows, and one of no amount last', () => {
  const own = { ...card('own', '2026-10-30', 1, 3000), yourShare: 1000 };
  const others = { ...card('others', '2026-10-30', 2, 5000), yourShare: 0 };
  const rows = [payment('untold', 9), payment('p20', 1, 2000)];
  const sorted = (cards: (typeof own)[], order: ListOrder) =>
    ids(withRows(cards, rows, order, true, ({ yourShare }) => yourShare));

  expect(sorted([own, others], 'highest')).toBe('p20 own others untold');
  expect(sorted([others, own], 'lowest')).toBe('others own p20 untold');
});

test('puts payments of the same moment by their order, and before a card of it', () => {
  const cards = [card('c1', '2026-10-30', 1, 1000, 5)];
  const rows = [payment('first', 5, 100, 0), payment('second', 5, 100, 1)];
  const sorted = (order: ListOrder) => ids(withRows(cards, rows, order, true));

  expect(sorted('newest')).toBe('first second c1');
  expect(sorted('edited')).toBe('first second c1');
  expect(sorted('oldest')).toBe('c1 second first');
});

test('places a repayment after the last expense that stays when the one before it is deleted for good', async () => {
  const database = openNodeDatabase(':memory:');
  const identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return { ...local, name: 'Taylor' };
    },
  );
  await createGroup(database, 'Trip', identity);
  const [{ id: groupId }] = await listGroups(database);
  await addGroupMember(database, groupId, 'Casey');
  const [{ members }] = await listGroups(database);
  const [category] = await listCategories(database, groupId);
  const spend = (title: string) =>
    saveExpense(
      database,
      identity,
      {
        title,
        amountMinor: 1000,
        currency: 'USD',
        date: '2026-10-30',
        categoryId: category.id,
      },
      undefined,
      {
        groupId,
        payerId: members[0].id,
        participants: members.map((member) => member.id),
      },
    );
  await spend('First');
  await spend('Second');
  await spend('Third');
  await saveRepayment(database, {
    spaceId: groupId,
    date: '2026-10-30',
    amountMinor: 500,
    currency: 'USD',
    payer: members[1].id,
    receiver: members[0].id,
  });
  const order = new Map(
    (
      await database.all<{ title: string; place: number }>(
        'SELECT title, rowid AS place FROM expenses',
      )
    ).map(({ title, place }) => [title, place]),
  );
  const placedAfter = async () =>
    (await readRepaymentRows(database, groupId, undefined))[0].addedAfter;
  const titled = (...titles: string[]) =>
    `title IN (${titles.map((title) => `'${title}'`).join(', ')})`;
  expect(await placedAfter()).toBe(order.get('Third'));

  // Not a repayment the caller leaves out, and not for an expense it was not placed after.
  await keepRepaymentPlaces(database, titled('Third'), [], 'false');
  await keepRepaymentPlaces(database, titled('Second'), []);
  expect(await placedAfter()).toBe(order.get('Third'));

  // Past every expense that goes with it, to the last one that stays.
  await keepRepaymentPlaces(database, titled('Third', 'Second'), []);
  expect(await placedAfter()).toBe(order.get('First'));

  // After none, once none before it stays.
  await keepRepaymentPlaces(database, titled('First'), []);
  expect(await placedAfter()).toBe(0);
  expect(await listExpenses(database)).toHaveLength(3);
  await database.close();
});
