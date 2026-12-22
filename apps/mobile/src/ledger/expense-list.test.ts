import { currencyDecimals } from '@shared-expense/domain';
import { readGroupAmounts } from '../groups/group-amounts';
import { ensureLocalIdentity, type LocalIdentity } from '../shell/identity';
import { appMigrations } from '../shell/migrations';
import { initializeDatabase, type Database } from '../storage';
import { openNodeDatabase } from '../storage/node';
import {
  filterHides,
  insightsSelection,
  listPage,
  readListCount,
  readListDates,
  readListOptions,
  readListSummary,
  readListTexts,
  readListYears,
  readTextsOutsideList,
  type ListSelection,
} from './expense-list';
import { listExpensesForCards } from './expenses';
import {
  NO_FILTER,
  boundInMinor,
  hasFilter,
  type ListFilter,
} from './list-filter';
import type { ListOrder } from './list-order';
import { matchingExpenses } from './list-search';
import {
  expenseViews,
  readExpenseContext,
  type ExpenseView,
} from './use-expenses';

// The database's answers for a list (ADR-0053) against the list's JavaScript before it: the same
// expenses, order, counts, totals, options, hidden placed expenses and group amounts, on random
// data with the cases the rules turn on. The filter, the order and the group amounts below are
// as the app applied them in JavaScript.

/** The conditions of a list's filter (LEDGER-129.2) as the list applied them to each card. */
function passesFilter(
  filter: ListFilter,
  expense: ExpenseView,
  inGroup: boolean,
) {
  if (
    filter.categories.length &&
    !filter.categories.includes(expense.category.name)
  )
    return false;
  if (
    filter.stores?.length &&
    !filter.stores.includes(expense.store?.name ?? null)
  )
    return false;
  if (filter.ledgers.length && !filter.ledgers.includes(expense.spaceId))
    return false;
  if (
    filter.payers.length &&
    !expense.payments.some(({ participant }) =>
      filter.payers.includes(participant),
    )
  )
    return false;
  if (filter.paidByMe && !expense.paidByMe) return false;
  if (filter.currency && filter.currency !== expense.currency) return false;
  if (filter.min || filter.max) {
    const decimals = currencyDecimals(expense.currency)!;
    const minor = inGroup ? expense.amountMinor : expense.yourShare;
    if (filter.min && minor < boundInMinor(filter.min, decimals, true))
      return false;
    if (filter.max && minor > boundInMinor(filter.max, decimals, false))
      return false;
  }
  return true;
}

/** A group's totals and balances per currency, as the app worked them out from every expense. */
const noBalance = { paid: 0n, share: 0n, repaid: 0n, received: 0n, net: 0n };

function groupAmounts(
  expenses: Pick<
    ExpenseView,
    | 'spaceId'
    | 'currency'
    | 'amountMinor'
    | 'payments'
    | 'shares'
    | 'trashOrder'
  >[],
  group: { id: string; members: readonly { id: string }[] },
) {
  const currencies = new Map<
    string,
    {
      total: bigint;
      members: Map<string, typeof noBalance>;
    }
  >();
  for (const expense of expenses) {
    if (expense.spaceId !== group.id || expense.trashOrder !== undefined)
      continue;
    let amounts = currencies.get(expense.currency);
    if (!amounts) {
      amounts = { total: 0n, members: new Map() };
      for (const member of group.members)
        amounts.members.set(member.id, { ...noBalance });
      currencies.set(expense.currency, amounts);
    }
    amounts.total += BigInt(expense.amountMinor);
    for (const [field, allocations] of [
      ['paid', expense.payments],
      ['share', expense.shares],
    ] as const) {
      for (const allocation of allocations) {
        let balance = amounts.members.get(allocation.participant);
        if (!balance) {
          balance = { ...noBalance };
          amounts.members.set(allocation.participant, balance);
        }
        balance[field] += BigInt(allocation.amountMinor);
        balance.net = balance.paid - balance.share;
      }
    }
  }
  return [...currencies.keys()]
    .sort()
    .map((currency) => ({ currency, ...currencies.get(currency)! }));
}

/** The order of LEDGER-121.1 as the list applied it to cards read newest first. */
function orderedCards(
  expenses: ExpenseView[],
  order: ListOrder,
  inGroup: boolean,
) {
  switch (order) {
    case 'newest':
      return expenses;
    case 'oldest':
      return [...expenses].reverse();
    case 'edited':
      return [...expenses].sort((a, b) =>
        a.changedAt === b.changedAt
          ? b.addedOrder - a.addedOrder
          : (b.changedAt ?? -Infinity) - (a.changedAt ?? -Infinity),
      );
    case 'highest':
    case 'lowest': {
      const amount = (expense: ExpenseView) =>
        (inGroup ? expense.amountMinor : expense.yourShare) /
        10 ** currencyDecimals(expense.currency)!;
      const direction = order === 'highest' ? -1 : 1;
      return [...expenses].sort((a, b) => direction * (amount(a) - amount(b)));
    }
  }
}

/** The same random numbers on every run (mulberry32). */
function randomFrom(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let mixed = Math.imul(seed ^ (seed >>> 15), seed | 1);
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

let database: Database;
let identity: LocalIdentity;
let groups: { id: string; members: { id: string }[]; former: string[] }[];
let random: () => number;
const pick = <T>(items: readonly T[]) =>
  items[Math.floor(random() * items.length)];
const some = <T>(items: readonly T[]) =>
  items.filter(() => random() < 0.4).slice(0, 3);

const TITLES = [
  'Lunch',
  'lunch box',
  'Café',
  'CAFÉ crème',
  'Σοφία',
  'Kelvin K',
];
const NOTES = [null, null, 'Paid in cash', 'ÉTÉ', 'σ notes'];
const CURRENCIES = ['USD', 'USD', 'USD', 'JPY', 'BHD'];
/** None, what No Store is called, and names that differ in case or hold a character SQL ends at. */
const STORES = [
  null,
  null,
  'No Store',
  'null',
  'Elm',
  'elm',
  'Oak "2"',
  'a\u0000b',
];

beforeEach(async () => {
  random = randomFrom(206);
  database = openNodeDatabase(':memory:');
  identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    ensureLocalIdentity,
  );
  // Expenses can keep a category that is gone, as a shared ledger's can (LEDGER-27.2).
  await database.exec('PRAGMA foreign_keys = OFF');
  let position = 0;
  let row = 0;
  const id = (kind: string) => `${kind}-${(row += 1)}`;
  const categoriesOf = async (spaceId: string, names: string[]) => {
    const ids: { id: string; name: string }[] = [];
    for (const name of names) {
      const category = { id: id('category'), name };
      await database.run(
        `INSERT INTO categories (id, name, color, isDefault, position, spaceId)
         VALUES (?, ?, '#888888', 0, ?, ?)`,
        [category.id, name, (position += 1), spaceId],
      );
      ids.push(category);
    }
    return ids;
  };
  const spaces = [
    {
      id: identity.personalSpaceId,
      categories: await categoriesOf(identity.personalSpaceId, [
        'Food',
        'Travel',
        'Ünits',
      ]),
      participants: [identity.personalParticipantId],
    },
  ];
  groups = [];
  for (const [index, name] of ['Home', 'home', 'Trip'].entries()) {
    const groupId = id('group');
    await database.run(
      'INSERT INTO groups (id, name, position) VALUES (?, ?, ?)',
      [groupId, name, index + 1],
    );
    const members: { id: string; userId: string | null; removed: number }[] = [
      {
        id: id('member'),
        userId: index === 2 ? null : identity.userId,
        removed: 0,
      },
      { id: id('member'), userId: null, removed: 0 },
      { id: id('member'), userId: null, removed: 0 },
      // A former member, and on Trip you are one too.
      {
        id: id('member'),
        userId: index === 2 ? identity.userId : null,
        removed: 1,
      },
    ];
    for (const [at, member] of members.entries())
      await database.run(
        `INSERT INTO group_members (id, groupId, userId, name, position, removed)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [member.id, groupId, member.userId, `M${at}`, at + 1, member.removed],
      );
    groups.push({
      id: groupId,
      members: members.filter(({ removed }) => !removed),
      former: members.filter(({ removed }) => removed).map(({ id }) => id),
    });
    spaces.push({
      id: groupId,
      categories: await categoriesOf(groupId, ['food', 'Food', 'Rent']),
      participants: members.map(({ id }) => id),
    });
  }
  // A category that is gone and one renamed since its expenses were saved.
  const gone = { id: 'category-gone', name: 'Gone' };
  for (let index = 0; index < 400; index += 1) {
    const space = pick(spaces);
    const category = random() < 0.05 ? gone : pick(space.categories);
    const expenseId = id('expense');
    const amountMinor = 1 + Math.floor(random() * 5000);
    const currency = pick(CURRENCIES);
    // A few dates repeat, so that ties are ordered by when they were added.
    const date = `202${Math.floor(random() * 3)}-0${1 + Math.floor(random() * 3)}-1${Math.floor(random() * 2)}`;
    await database.run(
      `INSERT INTO expenses (id, title, amountMinor, currency, date, categoryId, categoryName,
       categoryColor, note, storeName, spaceId, trashOrder)
       VALUES (?, ?, ?, ?, ?, ?, ?, '#888888', ?, ?, ?, ?)`,
      [
        expenseId,
        pick(TITLES),
        amountMinor,
        currency,
        date,
        category.id,
        random() < 0.2 ? `${category.name} before` : category.name,
        pick(NOTES),
        pick(STORES),
        space.id,
        random() < 0.05 ? index + 1 : null,
      ],
    );
    const people =
      space.participants.length === 1
        ? space.participants
        : space.participants.filter(() => random() < 0.6);
    const payers = people.length
      ? people.slice(0, random() < 0.2 ? 2 : 1)
      : [space.participants[1] ?? space.participants[0]];
    for (const [table, list] of [
      ['expense_payments', payers],
      ['expense_shares', people],
    ] as const)
      for (const [at, participant] of list.entries())
        await database.run(
          `INSERT INTO ${table} (expenseId, participant, amountMinor, position) VALUES (?, ?, ?, ?)`,
          [
            expenseId,
            participant,
            // Some allocations are zero.
            random() < 0.1 ? 0 : Math.floor(amountMinor / list.length),
            at,
          ],
        );
    if (random() < 0.8)
      await database.run(
        'INSERT INTO expense_changes (expenseId, changedAt) VALUES (?, ?)',
        [expenseId, Math.floor(random() * 20)],
      );
  }
  await database.run(
    "UPDATE categories SET name = 'Groceries' WHERE name = 'Food' AND spaceId = ?",
    [identity.personalSpaceId],
  );
});
afterEach(async () => database.close());

/** What the list showed: every card read, then the list's own steps. */
async function asTheListDid(selection: ListSelection, order: ListOrder) {
  const context = await readExpenseContext(database);
  const every = expenseViews(
    await listExpensesForCards(database, EVERY_EXPENSE),
    context,
    identity,
  );
  const all = every.filter((expense) => expense.trashOrder === undefined);
  const { groupId, dates, filter } = selection;
  const inGroup = groupId !== undefined;
  const expenses = inGroup
    ? all.filter((expense) => expense.spaceId === groupId)
    : all.filter((expense) => expense.involved);
  const filtered = hasFilter(filter)
    ? expenses.filter((expense) => passesFilter(filter, expense, inGroup))
    : expenses;
  const shown = dates
    ? filtered.filter(({ date }) => date >= dates.from && date <= dates.to)
    : filtered;
  return {
    every,
    expenses,
    filtered,
    shown,
    ordered: orderedCards(shown, order, inGroup),
  };
}

function randomFilter(
  options: Awaited<ReturnType<typeof readListOptions>>,
): ListFilter {
  if (random() < 0.3) return NO_FILTER;
  const bound = () =>
    random() < 0.6 ? '' : pick(['0.5', '1', '12.345', '20', '.07', '3000']);
  return {
    categories: some([...options.categories, 'Food']),
    ...(random() < 0.4 && { stores: some(options.stores) }),
    ledgers: some(options.ledgers),
    payers: some(options.payers),
    paidByMe: random() < 0.3,
    min: bound(),
    max: bound(),
    currency: random() < 0.2 ? pick(options.currencies) : '',
  };
}

const EVERY_EXPENSE = { where: '', parameters: [] };

const ORDERS: ListOrder[] = ['newest', 'oldest', 'edited', 'highest', 'lowest'];

test('picks, orders, counts and totals the cards as the list did', async () => {
  for (let round = 0; round < 120; round += 1) {
    const groupId = random() < 0.5 ? undefined : pick(groups).id;
    const options = await readListOptions(database, identity, groupId);
    const year = `202${Math.floor(random() * 3)}`;
    const selection: ListSelection = {
      groupId,
      dates:
        random() < 0.3
          ? undefined
          : { from: `${year}-01-01`, to: `${year}-02-28` },
      filter: randomFilter(options),
    };
    const order = pick(ORDERS);
    const list = await asTheListDid(selection, order);

    // Insights takes the same expenses, newest first.
    const counted = await listExpensesForCards(
      database,
      insightsSelection(identity, selection),
    );
    expect(counted.map(({ id }) => id)).toEqual(list.shown.map(({ id }) => id));
    const page = await listExpensesForCards(
      database,
      listPage(identity, selection, order, 1000),
    );
    expect(page.map(({ id }) => id)).toEqual(list.ordered.map(({ id }) => id));
    const first = await listExpensesForCards(
      database,
      listPage(identity, selection, order, 5),
    );
    expect(first.map(({ id }) => id)).toEqual(
      list.ordered.slice(0, 5).map(({ id }) => id),
    );

    const totals = new Map<string, bigint>();
    for (const expense of list.shown)
      totals.set(
        expense.currency,
        (totals.get(expense.currency) ?? 0n) +
          BigInt(
            groupId === undefined ? expense.yourShare : expense.amountMinor,
          ),
      );
    const summary = await readListSummary(database, identity, selection);
    expect(summary.count).toBe(list.shown.length);
    expect(summary.totals).toEqual(
      [...totals.keys()].sort().map((currency) => ({
        currency,
        total: totals.get(currency),
      })),
    );
    expect(summary.any).toBe(list.expenses.length > 0);
    if (list.shown.length === 0 && list.expenses.length > 0 && selection.dates)
      expect(summary.latestBefore).toBe(
        list.filtered.find(({ date }) => date < selection.dates!.from)?.date,
      );

    // An expense just added or put back (LEDGER-142.1), in the trash or not, yours or not.
    const placed = pick(list.every);
    expect(
      await filterHides(
        database,
        identity,
        { groupId, filter: selection.filter },
        placed.id,
      ),
    ).toBe(
      list.expenses.includes(placed) &&
        !passesFilter(selection.filter, placed, groupId !== undefined),
    );

    const query = pick(['caf', 'É', 'σ', 'k', 'home', 'food', 'zzz']);
    const texts = await readListTexts(database, identity, selection, order);
    expect(matchingExpenses(texts, query).map(({ id }) => id)).toEqual(
      orderedCards(
        list.filtered.filter(({ title, note, category, group }) =>
          [title, note, category.name, group?.name].some((field) =>
            field?.toLowerCase().includes(query.toLowerCase()),
          ),
        ),
        order,
        groupId !== undefined,
      ).map(({ id }) => id),
    );
  }
});

test('offers the options the list offered, in the order it met them', async () => {
  for (const groupId of [undefined, ...groups.map(({ id }) => id)]) {
    const { expenses } = await asTheListDid(
      { groupId, filter: NO_FILTER },
      'newest',
    );
    const categories = new Set<string>();
    const currencies = new Set<string>();
    const ledgers = new Set<string>();
    const payers = new Set<string>();
    const stores = new Set<string | null>();
    for (const expense of expenses) {
      stores.add(expense.store?.name ?? null);
      categories.add(expense.category.name);
      currencies.add(expense.currency);
      if (groupId === undefined) ledgers.add(expense.spaceId);
      else
        for (const { participant } of expense.payments) payers.add(participant);
    }
    expect(await readListOptions(database, identity, groupId)).toEqual({
      categories: [...categories],
      currencies: [...currencies],
      ledgers: [...ledgers],
      payers: [...payers],
      stores: [...stores],
    });
    expect(await readListYears(database, identity, groupId)).toEqual(
      [...new Set(expenses.map(({ date }) => date.slice(0, 4)))]
        .sort()
        .reverse(),
    );
    const ids = expenses.slice(0, 3).map(({ id }) => id);
    expect(
      (await readListDates(database, identity, groupId, [...ids, 'none']))
        .map(({ id, date }) => [id, date])
        .sort(),
    ).toEqual(
      expenses
        .slice(0, 3)
        .map(({ id, date }) => [id, date])
        .sort(),
    );
  }
});

test('counts the expense list, and finds the words of the expenses it leaves out', async () => {
  const { every, expenses } = await asTheListDid(
    { groupId: undefined, filter: NO_FILTER },
    'newest',
  );
  expect(await readListCount(database, identity)).toEqual({
    count: expenses.length,
    any: true,
    totals: [],
  });
  const outside = await readTextsOutsideList(database, identity);
  expect(outside.length).toBeGreaterThan(0);
  expect(outside.map(({ id }) => id).sort()).toEqual(
    every
      .filter(
        (expense) => expense.trashOrder === undefined && !expense.involved,
      )
      .map(({ id }) => id)
      .sort(),
  );
  const names = new Map(every.map((expense) => [expense.id, expense.group]));
  for (const { id, spaceId, groupName } of outside)
    expect({ id: spaceId, name: groupName }).toMatchObject({
      id: names.get(id)!.id,
      name: names.get(id)!.name,
    });
  await database.run('DELETE FROM expenses');
  expect(await readListCount(database, identity)).toMatchObject({
    count: 0,
    any: false,
  });
});

test("works out each group's amounts as the app did from every expense", async () => {
  const all = await listExpensesForCards(database, EVERY_EXPENSE);
  const amounts = await readGroupAmounts(database, groups);
  for (const group of groups) {
    const expected = groupAmounts(all, group);
    const actual = amounts.get(group.id)!;
    expect(actual.map(({ currency, total }) => [currency, total])).toEqual(
      expected.map(({ currency, total }) => [currency, total]),
    );
    for (const [index, { members }] of actual.entries())
      expect(new Map([...members].sort())).toEqual(
        new Map([...expected[index].members].sort()),
      );
  }
});
