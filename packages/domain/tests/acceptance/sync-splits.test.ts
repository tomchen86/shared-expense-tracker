import {
  checkSyncSnapshot,
  mergeSyncSnapshotRecord,
  overridesSyncMoney,
  type SyncMoney,
  type SyncRecord,
  type SyncSnapshotRecord,
  type SyncSplit,
} from '../../src';
import {
  BRISBANE,
  CREATED,
  DINNER,
  DINNER_MONEY,
  EQUAL_SPLIT,
  ITEMS,
  at,
  bothOrders,
  dinner,
  dinnerChange,
  judge,
  merged,
  money,
  refused,
  split,
  splitChange,
  unit,
  unitsAt,
  unitsEvent,
  valid,
} from './sync-fixtures';

// An expense's money may hold a split (ADR-0058): how its shares were reached. The split is
// part of the money unit, so it is checked, replaced and compared with it. Nothing here works
// shares out from a split. These tests judge and merge events and snapshots, with no phone
// and no server.

const structure = refused('structure');
const EVERYONE = ['blake', 'taylor', 'casey'];
const equally = (participants: string[] = []) => ({
  kind: 'equally',
  participants,
});
const byPercentage = (...percentages: number[]) => ({
  kind: 'percentage',
  percentages: percentages.map((percentage, index) => ({
    participant: EVERYONE[index],
    percentage,
  })),
});
const PROPORTIONAL = { kind: 'proportional' };
const row = (
  amountMinor: unknown,
  participants: unknown = [],
  name: unknown = null,
) => ({ amountMinor, participants, name });

/** A split by item between everyone, with these rows, the rest split as given. */
const byItem = (rows: unknown[] = [], rest: unknown = equally()) => ({
  way: 'item',
  participants: EVERYONE,
  rows,
  rest,
});

/** A split by amount between everyone. */
const byAmount = (rows: unknown[] = [], rest: unknown = equally()) => ({
  way: 'amount',
  participants: EVERYONE,
  rows,
  rest,
});

const verdictOn = (value: unknown, changes: Partial<SyncMoney> = {}) =>
  judge(
    unitsEvent('expense', 'dinner', at(2000), { money: split(value, changes) }),
  );

function expectValid(value: unknown) {
  const content = splitChange(at(2000), value);
  expect(judge(content)).toEqual({ status: 'valid', event: content });
}

/** Refused for its structure, while the same event with Dinner's items is valid. */
function expectRefused(value: unknown) {
  expect(verdictOn(ITEMS)).toMatchObject({ status: 'valid' });
  expect(verdictOn(value)).toEqual(structure);
}

// SYNC-381.2: what a split may hold

test.each<[string, unknown]>([
  ['equally', EQUAL_SPLIT],
  ['by item with named rows', ITEMS],
  [
    'by percentage',
    { ...EQUAL_SPLIT, way: 'percentage', rest: byPercentage(40, 35, 25) },
  ],
  [
    'by percentage, all to one',
    { ...EQUAL_SPLIT, way: 'percentage', rest: byPercentage(100, 0, 0) },
  ],
  [
    'by amount, the rest equally to one person',
    byAmount([row(2000, ['blake']), row(3000, ['taylor'])], equally(['casey'])),
  ],
  [
    'by amount, the rest in proportion',
    byAmount([row(2000, ['blake']), row(3000, ['taylor'])], PROPORTIONAL),
  ],
  [
    'by amount, the rest by percentage',
    byAmount(
      [row(2000, ['blake']), row(3000, ['taylor'])],
      byPercentage(0, 0, 100),
    ),
  ],
  ['by amount with no rows', byAmount()],
  ['by item with no rows', byItem()],
  [
    'by item with a row of 0 for two people and no name',
    byItem([row(0, ['blake', 'casey'])]),
  ],
  ['a row named with one space', byItem([row(1, [], ' ')])],
  [
    'by item, the rest equally to two of the three, in their order',
    byItem([], equally(['blake', 'casey'])),
  ],
  [
    'by amount between one person, with a row for them',
    { ...byAmount([row(1, ['blake'])]), participants: ['blake'] },
  ],
])('[SYNC-381.2] [SYNC-5.3] a split %s is valid', (_name, value) => {
  expectValid(value);
});

test('[SYNC-381.2] money with no split stays valid, and a first event may hold a split', () => {
  const first = unitsEvent('expense', 'dinner', CREATED, {
    ...DINNER,
    money: split(ITEMS),
  });

  expect(judge(dinnerChange(at(2000), { money: DINNER_MONEY }))).toMatchObject({
    status: 'valid',
  });
  expect(judge(first)).toEqual({ status: 'valid', event: first });
});

test('[SYNC-381.2] a split is not checked against the shares or the members', () => {
  expectValid({
    ...EQUAL_SPLIT,
    way: 'percentage',
    rest: byPercentage(100, 0, 0),
  });
  expectValid({
    way: 'equally',
    participants: ['dana', 'evan'],
    rows: [],
    rest: equally(),
  });
});

test.each<[string, unknown]>([
  ['no way', { participants: EVERYONE, rows: [], rest: equally() }],
  ['no participants', { way: 'item', rows: [], rest: equally() }],
  ['no rows', { way: 'item', participants: EVERYONE, rest: equally() }],
  ['no rest', { way: 'item', participants: EVERYONE, rows: [] }],
  ['a field too many', { ...byItem(), note: 'x' }],
  ['null for a split', null],
  ['a row with no name field', byItem([{ amountMinor: 1, participants: [] }])],
  ['a row with a field too many', byItem([{ ...row(1), note: 'x' }])],
  [
    'percentages on an equal rest',
    byItem([], { ...equally(), percentages: [] }),
  ],
  [
    'participants on a proportional rest',
    byItem([], { ...PROPORTIONAL, participants: [] }),
  ],
])('[SYNC-381.2] refuses a split with %s for its structure', (_name, value) => {
  expectRefused(value);
});

test.each(['weight', '', 1])(
  '[SYNC-381.2] refuses a split whose way is %p for its structure',
  (way) => {
    expectRefused({ ...byItem(), way });
  },
);

test.each<[string, unknown]>([
  ['nobody', []],
  ['an empty ID', ['blake', '']],
  ['a number', ['blake', 7]],
  ['one person twice', ['blake', 'taylor', 'blake']],
  ['a text instead of a list', 'blake'],
])(
  '[SYNC-381.2] refuses a split between %s for its structure',
  (_name, participants) => {
    expectRefused({ way: 'item', participants, rows: [], rest: equally() });
  },
);

test.each<[string, unknown]>([
  ['an amount of -1', row(-1)],
  ['an amount of 0.5', row(0.5)],
  ['an amount over the limit', row(1_000_000_000_000)],
  ['a person the split is not between', row(1, ['dana'])],
  ['one person twice', row(1, ['blake', 'blake'])],
  ['an empty name', row(1, [], '')],
  ['a number for a name', row(1, [], 7)],
  ['a text for its people', row(1, 'blake')],
])('[SYNC-381.2] refuses a row with %s for its structure', (_name, value) => {
  expectRefused(byItem([value]));
});

test.each<[string, unknown]>([
  ['equally to a person the split is not between', equally(['dana'])],
  ['equally to one person twice', equally(['blake', 'blake'])],
  ['by percentage for two of three people', byPercentage(50, 50)],
  [
    'by percentage for four people',
    {
      kind: 'percentage',
      percentages: [
        ...byPercentage(25, 25, 25).percentages,
        { participant: 'dana', percentage: 25 },
      ],
    },
  ],
  [
    'by percentage in another order than its people',
    {
      kind: 'percentage',
      percentages: [...byPercentage(40, 35, 25).percentages].reverse(),
    },
  ],
  ['by percentages that add up to 99', byPercentage(40, 34, 25)],
  ['by percentages that add up to 101', byPercentage(40, 36, 25)],
  ['by a percentage of 33.5', byPercentage(33.5, 33.5, 33)],
  ['by a percentage of -1', byPercentage(-1, 51, 50)],
  ['by a percentage of 101', byPercentage(101, 0, 0)],
  [
    'by a percentage with a field too many',
    {
      kind: 'percentage',
      percentages: byPercentage(40, 35, 25).percentages.map((part) => ({
        ...part,
        note: 'x',
      })),
    },
  ],
  ['in a way that does not exist', { kind: 'weight' }],
])(
  '[SYNC-381.2] refuses a split whose rest is split %s for its structure',
  (_name, rest) => {
    expectRefused(byItem([], rest));
  },
);

test.each<[string, unknown]>([
  ['Equally with a row', { ...EQUAL_SPLIT, rows: [row(1)] }],
  [
    'Equally with the rest for one person',
    { ...EQUAL_SPLIT, rest: equally(['blake']) },
  ],
  [
    'Equally with the rest by percentage',
    { ...EQUAL_SPLIT, rest: byPercentage(40, 35, 25) },
  ],
  [
    'Equally with the rest in proportion',
    { ...EQUAL_SPLIT, rest: PROPORTIONAL },
  ],
  [
    'By percentage with a row',
    {
      ...EQUAL_SPLIT,
      way: 'percentage',
      rows: [row(1)],
      rest: byPercentage(40, 35, 25),
    },
  ],
  [
    'By percentage with the rest equally',
    { ...EQUAL_SPLIT, way: 'percentage' },
  ],
  [
    'By amount with a row for two people',
    byAmount([row(1, ['blake', 'casey'])]),
  ],
  ['By amount with a row for everyone', byAmount([row(1)])],
  ['By amount with a named row', byAmount([row(1, ['blake'], 'Pizza')])],
  [
    'By amount with two rows for one person',
    byAmount([row(1, ['blake']), row(2, ['blake'])]),
  ],
])(
  '[SYNC-381.2] refuses %s for its structure: the rows and the rest follow the way',
  (_name, value) => {
    expectRefused(value);
  },
);

// A list of people that means everyone is written empty, and a list follows the order of
// the split's people, so a split has one spelling and two that mean the same compare equal.
test.each<[string, unknown]>([
  ['a row that names everyone', byItem([row(1, EVERYONE)])],
  [
    'a row that names the only person, by item',
    { ...byItem([row(1, ['blake'])]), participants: ['blake'] },
  ],
  [
    'the rest equally to everyone by name, by item',
    byItem([], equally(EVERYONE)),
  ],
  [
    'the rest equally to everyone by name, by amount',
    byAmount([row(2000, ['blake'])], equally(EVERYONE)),
  ],
  [
    "a row whose people are not in the order of the split's",
    byItem([row(1, ['casey', 'blake'])]),
  ],
  [
    "the rest equally to people not in the order of the split's",
    byItem([], equally(['casey', 'blake'])),
  ],
  [
    "By amount with rows not in the order of the split's people",
    byAmount([row(3000, ['taylor']), row(2000, ['blake'])], equally(['casey'])),
  ],
])(
  '[SYNC-381.2] refuses %s for its structure: a split is written one way',
  (_name, value) => {
    expectRefused(value);
  },
);

// SYNC-565.1: the money off all the rows of a split By item

/** Dinner's items with this discount. */
const discounted = (discountMinor: unknown, rest: unknown = equally()) => ({
  ...ITEMS,
  rest,
  discountMinor,
});

/** Refused for its structure, while the same event with a discount of 2000 on Dinner's items is valid. */
function expectDiscountRefused(value: unknown) {
  expect(verdictOn(discounted(2000))).toMatchObject({ status: 'valid' });
  expect(verdictOn(value)).toEqual(structure);
}

test.each<[string, unknown]>([
  ['of 1', discounted(1)],
  ['of all the rows', discounted(10001)],
  [
    'of the most an amount can be',
    {
      ...byItem([row(999_999_999_999), row(1000, ['blake'])]),
      discountMinor: 999_999_999_999,
    },
  ],
  ['with the rest for one person', discounted(2000, equally(['blake']))],
  ['with the rest by percentage', discounted(2000, byPercentage(40, 35, 25))],
  ['with the rest in proportion', discounted(2000, PROPORTIONAL)],
])(
  '[SYNC-565.1] [SYNC-381.2] a split By item with a discount %s is valid',
  (_name, value) => {
    expectValid(value);
  },
);

test.each<[string, unknown]>([
  ['null', null],
  ['0', 0],
  ['-1', -1],
  ['0.5', 0.5],
  ['more than the limit', 1_000_000_000_000],
  ['a text', '2000'],
  ['a boolean', true],
])(
  '[SYNC-565.1] refuses a discount that is %s for its structure: a split with none leaves it out',
  (_name, discountMinor) => {
    expectDiscountRefused(discounted(discountMinor));
  },
);

test.each<[string, object]>([
  ['Equally', EQUAL_SPLIT],
  [
    'By percentage',
    { ...EQUAL_SPLIT, way: 'percentage', rest: byPercentage(40, 35, 25) },
  ],
  ['By amount', byAmount([row(3000, ['blake'])])],
])(
  '[SYNC-565.1] refuses a discount on a split %s for its structure',
  (_name, value) => {
    expectDiscountRefused({ ...value, discountMinor: 1 });
  },
);

test('[SYNC-381.2] refuses a split that carries anything else beside a discount', () => {
  expectDiscountRefused({ ...discounted(2000), note: 'x' });
});

test.each<[string, object]>([
  ['no discount', ITEMS],
  ['another discount', discounted(500)],
])(
  '[SYNC-565.1] [SYNC-12.2] a later money with %s replaces the one with a discount, whichever arrives first',
  (_name, later) => {
    expectValid(discounted(2000));
    const first = splitChange(
      at(2000, 0, 'phone-a'),
      discounted(2000),
      CREATED,
    );
    const second = splitChange(at(3000, 0, 'phone-b'), later, CREATED);

    for (const order of bothOrders(first, second)) {
      const kept = unit(merged(order, dinner()), 'money');
      expect(kept).toEqual({
        value: { ...DINNER_MONEY, split: later },
        stamp: at(3000, 0, 'phone-b'),
      });
      expect(Object.keys((kept?.value as SyncMoney).split!)).toEqual(
        Object.keys(later),
      );
    }
  },
);

// SYNC-8.3: the rows, less the discount, add up to no more than the amount

test('[SYNC-8.3] [SYNC-381.2] refuses rows that add up to more than the amount for its sum, and for its structure when that is broken too', () => {
  const tooMuch = byItem([row(4002, [], 'Pizza'), row(6000, [], 'Drinks')]);
  const largest = 999_999_999_999;

  expect(verdictOn(ITEMS)).toMatchObject({ status: 'valid' });
  expect(verdictOn(tooMuch)).toEqual(refused('sum'));
  expect(
    verdictOn(byItem([row(largest), row(largest)]), {
      amountMinor: largest,
      payments: [{ participant: 'casey', amountMinor: largest }],
      shares: [{ participant: 'casey', amountMinor: largest }],
    }),
  ).toEqual(refused('sum'));
  expect(verdictOn({ ...tooMuch, way: 'weight' })).toEqual(structure);
});

test.each([
  ['the whole amount', [4001, 6000]],
  ['less than the amount', [4000, 6000]],
  ['nothing', [0, 0]],
])('[SYNC-8.3] rows that add up to %s are valid', (_name, amounts) => {
  expectValid(byItem(amounts.map((amount) => row(amount))));
});

test('[SYNC-8.3] rows above the amount are valid with a discount that brings them down to it, and refused for their sum when it takes off less, or more than all of them', () => {
  const twelve = (discountMinor: number) => ({
    ...byItem([row(6000, [], 'Pizza'), row(6001, [], 'Drinks')]),
    discountMinor,
  });

  for (const discountMinor of [2000, 2001, 12001])
    expectValid(twelve(discountMinor));
  for (const discountMinor of [1999, 12002])
    expect(verdictOn(twelve(discountMinor))).toEqual(refused('sum'));
});

// SYNC-12.2: the split is replaced with the money

const TAYLOR_PAID = money({
  payments: [{ participant: 'taylor', amountMinor: 10001 }],
});

test('[SYNC-12.2] a later money with no split leaves no split, whichever arrives first', () => {
  const withItems = splitChange(at(2000, 0, 'phone-a'), ITEMS, CREATED);
  const payer = dinnerChange(at(3000, 0, 'phone-b'), { money: TAYLOR_PAID });

  for (const order of bothOrders(withItems, payer)) {
    const kept = unit(merged(order, dinner()), 'money');
    expect(kept).toEqual({ value: TAYLOR_PAID, stamp: at(3000, 0, 'phone-b') });
    expect(kept?.value).not.toHaveProperty('split');
  }
});

test('[SYNC-12.2] a later money with a split is kept whole, with every row', () => {
  const withItems = splitChange(at(3000, 0, 'phone-a'), ITEMS, CREATED);
  const payer = dinnerChange(at(2000, 0, 'phone-b'), { money: TAYLOR_PAID });

  for (const order of bothOrders(withItems, payer)) {
    expect(unit(merged(order, dinner()), 'money')).toEqual({
      value: { ...DINNER_MONEY, split: ITEMS },
      stamp: at(3000, 0, 'phone-a'),
    });
  }
});

// SYNC-14.2: money that differs only in its split

const YOURS = at(5000, 0, 'phone-you');
const BOBS = at(6000, 0, 'phone-bob');
const withSplit = (value?: SyncSplit): SyncMoney =>
  value ? { ...DINNER_MONEY, split: value } : DINNER_MONEY;

/** Whether Bob's change to money with `theirs`, made without having seen yours, overrode yours. */
const overridden = (yours?: SyncSplit, theirs?: SyncSplit) =>
  overridesSyncMoney(valid(dinnerChange(BOBS, { money: withSplit(theirs) })), {
    id: 'dinner',
    stamp: YOURS,
    money: withSplit(yours),
  });

test('[SYNC-14.2] money that differs from yours only in having a split, or in lacking yours, overrode it', () => {
  expect(overridden(undefined, EQUAL_SPLIT)).toBe(true);
  expect(overridden(EQUAL_SPLIT, undefined)).toBe(true);
});

test("[SYNC-14.2] money whose split differs from yours in one row's name overrode it", () => {
  const noodles = byItem([row(4001, [], 'Noodles')]) as SyncSplit;
  const ramen = byItem([row(4001, [], 'Ramen')]) as SyncSplit;

  expect(overridden(noodles, ramen)).toBe(true);
});

test('[SYNC-14.2] [SYNC-388.2] money whose split differs from yours only in its discount, or in having one, overrode it', () => {
  expectValid(discounted(2000));
  const [yours, theirs] = [2000, 500].map(
    (discountMinor) => discounted(discountMinor) as SyncSplit,
  );

  expect(overridden(yours, theirs)).toBe(true);
  expect(overridden(yours, ITEMS)).toBe(true);
  expect(overridden(ITEMS, theirs)).toBe(true);
  expect(overridden(yours, structuredClone(yours))).toBe(false);
});

test('[SYNC-14.2] [SYNC-388.2] money with the same split as yours, in every part, did not override it', () => {
  expect(overridden(undefined, EQUAL_SPLIT)).toBe(true);
  expect(overridden(ITEMS, structuredClone(ITEMS))).toBe(false);
  expect(overridden(EQUAL_SPLIT, structuredClone(EQUAL_SPLIT))).toBe(false);
});

// SYNC-19.3 and SYNC-388.2: equal stamps

const TIED = at(2000, 0, 'phone-a');
const inSnapshot = (record: SyncRecord): SyncSnapshotRecord => ({
  ...record,
  created: CREATED,
  seeded: false,
});
const moneyAt = (value: unknown) =>
  unitsEvent('expense', 'dinner', TIED, { money: value });
const dinnerMoneyAt = (value: unknown) =>
  inSnapshot(merged([moneyAt(value)], dinner()));

/** The money two moneys at one stamp leave: by events in both orders and by a snapshot on either side. */
function tiedMoney(first: unknown, second: unknown) {
  const results = [
    ...bothOrders(moneyAt(first), moneyAt(second)).map((order) =>
      merged(order, dinner()),
    ),
    mergeSyncSnapshotRecord({
      held: dinnerMoneyAt(first),
      incoming: dinnerMoneyAt(second),
    }).record,
    mergeSyncSnapshotRecord({
      held: dinnerMoneyAt(second),
      incoming: dinnerMoneyAt(first),
    }).record,
  ].map((record) => unit(record, 'money'));
  for (const result of results) {
    expect(result).toEqual(results[0]);
    expect(result?.stamp).toEqual(TIED);
  }
  return results[0]?.value as SyncMoney | undefined;
}

/**
 * The split two moneys at one stamp leave, the same but for their splits. undefined when
 * the money left has none.
 */
function tiedWinner(first: unknown, second: unknown) {
  const [a, b] = [first, second].map((value) =>
    value === undefined ? DINNER_MONEY : split(value),
  );
  const kept = tiedMoney(a, b);
  expect(kept).toBeDefined();
  return kept?.split;
}

test('[SYNC-381.2] [SYNC-14.2] [SYNC-388.2] two phones that write the same amounts by amount write the same split, and the rows in another order are refused', () => {
  const rows = [row(2000, ['blake']), row(3000, ['taylor'])];
  const amounts = () => byAmount(rows, equally(['casey'])) as SyncSplit;

  expectValid(amounts());
  expect(overridden(undefined, amounts())).toBe(true);
  expect(overridden(amounts(), amounts())).toBe(false);
  expect(tiedWinner(amounts(), amounts())).toEqual(amounts());
  expectRefused(byAmount([...rows].reverse(), equally(['casey'])));
});

test('[SYNC-19.3] at one stamp the larger amount is kept over a smaller amount that has a split: the amount is compared first', () => {
  const smaller = split(EQUAL_SPLIT, {
    amountMinor: 10000,
    payments: [{ participant: 'casey', amountMinor: 10000 }],
    shares: [
      { participant: 'blake', amountMinor: 3334 },
      { participant: 'taylor', amountMinor: 3333 },
      { participant: 'casey', amountMinor: 3333 },
    ],
  });

  expect(tiedMoney(smaller, DINNER_MONEY)).toEqual(DINNER_MONEY);
});

test('[SYNC-19.3] [SYNC-388.2] at one stamp money with a split is kept over the same money with none', () => {
  expect(tiedWinner(undefined, EQUAL_SPLIT)).toEqual(EQUAL_SPLIT);
  expect(tiedWinner(ITEMS, undefined)).toEqual(ITEMS);
});

test.each<[string, unknown, unknown]>([
  ['Equally over By amount', byAmount(), EQUAL_SPLIT],
  ['By item over Equally', EQUAL_SPLIT, byItem()],
  [
    'By percentage over By item',
    byItem([], byPercentage(40, 35, 25)),
    { ...EQUAL_SPLIT, way: 'percentage', rest: byPercentage(40, 35, 25) },
  ],
])('[SYNC-388.2] at one stamp the way keeps %s', (_name, smaller, larger) => {
  expect(tiedWinner(smaller, larger)).toEqual(larger);
});

test.each([
  ['more people', ['blake', 'taylor'], ['blake', 'taylor', 'casey']],
  ['the later ID', ['blake', 'casey'], ['blake', 'taylor']],
  ['the later first ID', ['blake', 'taylor'], ['taylor', 'blake']],
])(
  '[SYNC-388.2] at one stamp the people of a split keep %s',
  (_name, smaller, larger) => {
    const between = (participants: string[]) => ({ ...byItem(), participants });

    expect(tiedWinner(between(smaller), between(larger))).toEqual(
      between(larger),
    );
  },
);

const DRINKS = row(6000, [], 'Drinks');

test.each<[string, unknown[], unknown[]]>([
  [
    'the larger amount',
    [row(4000, [], 'Pizza'), DRINKS],
    [row(4001, [], 'Pizza'), DRINKS],
  ],
  [
    'the row for one person over the row for everyone',
    [row(4001, [], 'Pizza'), DRINKS],
    [row(4001, ['blake'], 'Pizza'), DRINKS],
  ],
  ['a name over none', [row(4001), DRINKS], [row(4001, [], 'Pizza'), DRINKS]],
  [
    'the later name',
    [row(4001, [], 'Pasta'), DRINKS],
    [row(4001, [], 'Pizza'), DRINKS],
  ],
  ['more rows', [row(4001, [], 'Pizza')], [row(4001, [], 'Pizza'), DRINKS]],
])(
  '[SYNC-388.2] at one stamp the rows of a split keep %s',
  (_name, smaller, larger) => {
    expect(tiedWinner(byItem(smaller), byItem(larger))).toEqual(byItem(larger));
  },
);

test.each<[string, unknown, unknown]>([
  ['in proportion over equally', equally(), PROPORTIONAL],
  ['by percentage over equally', equally(), byPercentage(40, 35, 25)],
  ['in proportion over by percentage', byPercentage(40, 35, 25), PROPORTIONAL],
  ['one person over everyone', equally(), equally(['blake'])],
  [
    'the larger percentage at the first difference',
    byPercentage(50, 49, 1),
    byPercentage(50, 50, 0),
  ],
])(
  '[SYNC-388.2] at one stamp the rest of a split keeps %s',
  (_name, smaller, larger) => {
    const rows = [row(4001, [], 'Pizza')];

    expect(tiedWinner(byItem(rows, smaller), byItem(rows, larger))).toEqual(
      byItem(rows, larger),
    );
  },
);

test.each<[string, unknown, unknown]>([
  ['a discount over none', ITEMS, discounted(1)],
  [
    'the larger discount, compared as a number',
    discounted(900),
    discounted(1000),
  ],
  [
    'the rest in proportion with no discount over the rest equally with one',
    discounted(1000),
    { ...ITEMS, rest: PROPORTIONAL },
  ],
])(
  '[SYNC-388.2] at one stamp the discount is compared last, and keeps %s',
  (_name, smaller, larger) => {
    expectValid(discounted(1000));

    expect(tiedWinner(smaller, larger)).toEqual(larger);
  },
);

// SYNC-98.10: a snapshot that holds splits

const always = (type: string, id: string, values: object) => ({
  type,
  id,
  units: unitsAt(values, CREATED),
  created: CREATED,
  seeded: true,
});

/** A snapshot of Brisbane that also holds Dinner with this money. */
const snapshotWith = (dinnerMoney: unknown) => ({
  version: 1,
  eventVersion: 1,
  groupId: BRISBANE,
  sequence: 0,
  uncategorized: 'cat-none',
  records: [
    always('group', BRISBANE, { name: 'Brisbane' }),
    always('category', 'cat-none', {
      name: 'Uncategorized',
      color: '#757575',
      archived: false,
    }),
    always('expense', 'dinner', { ...DINNER, money: dinnerMoney }),
  ],
});

test('[SYNC-98.10] a snapshot may hold money with a split', () => {
  const content = snapshotWith(split(ITEMS));

  expect(checkSyncSnapshot(content)).toEqual({
    status: 'valid',
    snapshot: content,
  });
});

test.each<[string, unknown]>([
  ['a split between nobody', { ...byItem(), participants: [] }],
  [
    'rows that add up to more than the amount',
    byItem([row(4002, [], 'Pizza'), row(6000, [], 'Drinks')]),
  ],
])('[SYNC-98.10] refuses a snapshot whose money holds %s', (_name, value) => {
  expect({
    valid: checkSyncSnapshot(snapshotWith(split(ITEMS))),
    invalid: checkSyncSnapshot(snapshotWith(split(value))),
  }).toEqual({
    valid: expect.objectContaining({ status: 'valid' }),
    invalid: { status: 'refused' },
  });
});

test('[SYNC-98.10] [SYNC-565.1] a snapshot may hold a split with a discount, but not one of 0 or of more than the rows', () => {
  const content = snapshotWith(split(discounted(2000)));

  expect(checkSyncSnapshot(content)).toEqual({
    status: 'valid',
    snapshot: content,
  });
  for (const discountMinor of [0, 10002])
    expect(
      checkSyncSnapshot(snapshotWith(split(discounted(discountMinor)))),
    ).toEqual({ status: 'refused' });
});

// Found by the review of PR 335: a list with an empty slot, and numbers compared as text

test.each<[string, unknown]>([
  [
    'its people',
    { way: 'item', participants: new Array(1), rows: [], rest: equally() },
  ],
  ['the people of a row', byItem([row(1, new Array(1))])],
  ['the people who share the rest', byItem([], equally(new Array(1)))],
])(
  '[SYNC-381.2] refuses a split with an empty slot in %s for its structure: sent as JSON the slot is a null, which every receiver refuses',
  (_name, value) => {
    expectRefused(value);
  },
);

test.each<[string, unknown, unknown]>([
  ['a row of 1000 over a row of 900', byItem([row(900)]), byItem([row(1000)])],
  [
    '10 percent over 9 percent',
    byItem([], byPercentage(9, 91, 0)),
    byItem([], byPercentage(10, 90, 0)),
  ],
])(
  '[SYNC-388.2] at one stamp amounts and percentages are compared as numbers, not as text: %s',
  (_name, smaller, larger) => {
    expect(tiedWinner(smaller, larger)).toEqual(larger);
  },
);
