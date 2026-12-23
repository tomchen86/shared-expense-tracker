import {
  checkSyncSnapshot,
  mergeSyncEvent,
  mergeSyncSnapshotRecord,
  overridesSyncRepaymentMoney,
  syncRecordValues,
  type SyncRecord,
  type SyncRepaymentMoneyChange,
  type SyncSnapshotRecord,
  type SyncStamp,
} from '../../src';
import {
  BRISBANE,
  DINNER,
  DINNER_MONEY,
  REPAID,
  REPAYMENT,
  REPAYMENT_MONEY,
  at,
  bothOrders,
  change,
  dinnerChange,
  judge,
  merge,
  merged,
  pick,
  receiveAll,
  refused,
  repaid,
  repaymentChange,
  repaymentCreated,
  repaymentDeletion,
  seeded,
  shuffledWithRepeats,
  unit,
  unitsAt,
  unitsEvent,
  valid,
  type Delivery,
} from './sync-fixtures';

// A repayment is a record of a shared ledger (ADR-0058): one member gave another money back.
// These tests judge its events and merge them, as events and through snapshots, with no
// phone and no server. Blake's repayment is 5000 USD from `blake` to `casey`, dated
// 2025-03-20, first written at 1000/0/phone-b.

const structure = refused('structure');

/** Blake's repayment after its first event. */
const repayment = () => merged([repaymentCreated()]);

/** A change of the repayment's money, based on its first event unless told otherwise. */
const moneyChange = (
  stamp: SyncStamp,
  changes: Partial<typeof REPAYMENT_MONEY>,
  base: SyncStamp = REPAID,
) => repaymentChange(stamp, { money: repaid(changes) }, base);

/** A merged record as a snapshot holds it. */
const inSnapshot = (
  record: SyncRecord,
  created: SyncStamp = REPAID,
): SyncSnapshotRecord => ({ ...record, created, seeded: false });

/** What merging a snapshot's record into the phone's leaves. */
const absorbed = (held: SyncRecord, incoming: SyncRecord) => {
  const { record } = mergeSyncSnapshotRecord({
    held: inSnapshot(held),
    incoming: inSnapshot(incoming),
  });
  return { units: record.units, deleted: record.deleted };
};

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null) {
    Object.values(value).forEach(deepFreeze);
    Object.freeze(value);
  }
  return value;
}

// SYNC-380.1: a repayment's units

test("[SYNC-380.1] [SYNC-4.5] a repayment's first event, a change of one of its units, and its permanent deletion are valid", () => {
  const contents = [
    repaymentCreated(),
    repaymentChange(at(2000), { date: '2025-03-21' }),
    repaymentChange(at(2000), { money: repaid({ amountMinor: 6000 }) }),
    repaymentChange(at(2000), { trashed: true }),
    repaymentDeletion(at(2000)),
    unitsEvent('repayment', 'payback', REPAID, {
      ...REPAYMENT,
      money: repaid({ amountMinor: 1 }),
    }),
    unitsEvent('repayment', 'payback', REPAID, {
      ...REPAYMENT,
      money: repaid({ amountMinor: 999_999_999_999 }),
    }),
    unitsEvent('repayment', 'payback', REPAID, {
      ...REPAYMENT,
      money: repaid({ payer: 'ghost-1', receiver: 'ghost-2' }),
    }),
  ];

  for (const content of contents) {
    expect(judge(content)).toEqual({ status: 'valid', event: content });
  }
});

test.each(['2025-02-30', '2025-3-20', '', null])(
  '[SYNC-380.1] refuses a repayment dated %p for its structure',
  (date) => {
    expect(judge(repaymentCreated())).toMatchObject({ status: 'valid' });
    expect(judge(repaymentChange(at(2000), { date }))).toEqual(structure);
  },
);

test.each([0, -1, 12.5, 1_000_000_000_000, '5000'])(
  '[SYNC-380.1] refuses a repayment of %p for its structure',
  (amountMinor) => {
    expect(judge(repaymentCreated())).toMatchObject({ status: 'valid' });
    expect(
      judge(
        repaymentChange(at(2000), {
          money: { ...REPAYMENT_MONEY, amountMinor },
        }),
      ),
    ).toEqual(structure);
  },
);

test('[SYNC-380.1] refuses a repayment whose payer and receiver are not two different people, or whose money does not hold exactly its four parts', () => {
  const { receiver, ...noReceiver } = REPAYMENT_MONEY;
  const moneys: unknown[] = [
    repaid({ payer: 'blake', receiver: 'blake' }),
    repaid({ payer: '' }),
    repaid({ receiver: '' }),
    { ...REPAYMENT_MONEY, payer: 7 },
    { ...REPAYMENT_MONEY, receiver: 7 },
    noReceiver,
    { ...REPAYMENT_MONEY, payments: [], shares: [] },
    DINNER_MONEY,
  ];

  expect(receiver).toBe('casey');
  expect(judge(repaymentCreated())).toMatchObject({ status: 'valid' });
  for (const money of moneys) {
    expect(judge(repaymentChange(at(2000), { money }))).toEqual(structure);
  }
});

test('[SYNC-380.1] [SYNC-7.2] refuses a repayment in a currency the app does not know for its currency, and one that breaks the structure too for its structure', () => {
  for (const currency of ['XYZ', 'usd', '']) {
    expect(judge(moneyChange(at(2000), { currency }))).toEqual(
      refused('currency'),
    );
  }
  expect(
    judge(moneyChange(at(2000), { currency: 'XYZ', receiver: 'blake' })),
  ).toEqual(structure);
  expect(
    judge(
      repaymentChange(at(2000), { money: { ...REPAYMENT_MONEY, currency: 7 } }),
    ),
  ).toEqual(structure);
});

test('[SYNC-7.2] a repayment in a currency of the table is valid', () => {
  const content = moneyChange(at(2000), { amountMinor: 1200, currency: 'JPY' });

  expect(judge(content)).toEqual({ status: 'valid', event: content });
});

test('[SYNC-380.1] refuses a repayment whose trash unit is not a boolean', () => {
  expect(judge(repaymentChange(at(2000), { trashed: false }))).toMatchObject({
    status: 'valid',
  });
  expect(judge(repaymentChange(at(2000), { trashed: 'yes' }))).toEqual(
    structure,
  );
});

test('[SYNC-380.1] [SYNC-4.5] refuses a repayment event that changes a unit a repayment does not have, or none', () => {
  const others = {
    title: 'Payback',
    note: 'Thanks',
    category: DINNER.category,
    store: null,
  };

  expect(judge(repaymentCreated())).toMatchObject({ status: 'valid' });
  for (const [name, value] of Object.entries(others)) {
    expect(
      judge(unitsEvent('repayment', 'payback', at(2000), { [name]: value })),
    ).toEqual(structure);
    expect(
      judge(
        unitsEvent('repayment', 'payback', at(2000), {
          ...REPAYMENT,
          [name]: value,
        }),
      ),
    ).toEqual(structure);
  }
  expect(judge(unitsEvent('repayment', 'payback', at(2000), {}))).toEqual(
    structure,
  );
});

test('[SYNC-4.5] refuses a category event that changes a store, which an expense event may', () => {
  expect(
    judge(unitsEvent('expense', 'dinner', at(2000), { store: null })),
  ).toMatchObject({ status: 'valid' });
  expect(
    judge(unitsEvent('category', 'cat-fuel', at(2000), { store: null })),
  ).toEqual(structure);
});

test("[SYNC-380.1] refuses a repayment's event stamped an hour after it was received for its clock, and one stamped as another device for its device", () => {
  const late = at(1_700_003_600_000, 0, 'phone-b');
  const first = repaymentCreated('payback', late);
  const gone = repaymentDeletion(late);

  expect(judge(first, 1_700_003_600_000)).toMatchObject({ status: 'valid' });
  expect(judge(gone, 1_700_003_600_000)).toMatchObject({ status: 'valid' });
  expect(judge(first, 1_700_000_000_000)).toEqual(refused('clock'));
  expect(judge(gone, 1_700_000_000_000)).toEqual(refused('clock'));
  expect(judge(first, 1_700_003_600_000, 'phone-a')).toEqual(refused('device'));
  expect(judge(gone, 1_700_003_600_000, 'phone-a')).toEqual(refused('device'));
});

// SYNC-16.3: what a repayment shows

test('[SYNC-16.3] a repayment has values once its three units are there, and none once it is deleted for good', () => {
  const dateAt = at(2000, 0, 'phone-a');
  const early = merged([repaymentChange(dateAt, { date: '2025-03-21' })]);
  const whole = merged([repaymentCreated()], early);

  expect(syncRecordValues(early)).toBeUndefined();
  expect(syncRecordValues(whole)).toEqual({ ...REPAYMENT, date: '2025-03-21' });
  expect(
    syncRecordValues(merged([repaymentDeletion(at(3000))], whole)),
  ).toBeUndefined();
});

// SYNC-382.1: a repayment merges unit by unit

test("[SYNC-382.1] a repayment's first event gives it its three units at that stamp", () => {
  const result = merge(undefined, repaymentCreated());

  expect(result.record).toEqual({
    type: 'repayment',
    id: 'payback',
    units: unitsAt(REPAYMENT, REPAID),
  });
  expect(result.seen).toEqual(REPAID);
});

test('[SYNC-382.1] two phones that change different units of a repayment both keep their change', () => {
  const dateAt = at(2000, 0, 'phone-a');
  const moneyAt = at(2000, 0, 'phone-b');
  const date = repaymentChange(dateAt, { date: '2025-03-21' });
  const money = moneyChange(moneyAt, { amountMinor: 6000 });

  for (const order of bothOrders(date, money)) {
    expect(merged(order, repayment()).units).toEqual({
      date: { value: '2025-03-21', stamp: dateAt },
      money: { value: repaid({ amountMinor: 6000 }), stamp: moneyAt },
      trashed: { value: false, stamp: REPAID },
    });
  }
});

test("[SYNC-382.1] the later money replaces a repayment's amount, payer and receiver together", () => {
  const amount = moneyChange(at(2000, 0, 'phone-a'), { amountMinor: 6000 });
  const receiver = moneyChange(at(3000, 0, 'phone-b'), { receiver: 'taylor' });

  for (const order of bothOrders(amount, receiver)) {
    expect(unit(merged(order, repayment()), 'money')).toEqual({
      value: {
        amountMinor: 5000,
        currency: 'USD',
        payer: 'blake',
        receiver: 'taylor',
      },
      stamp: at(3000, 0, 'phone-b'),
    });
  }
});

test('[SYNC-382.1] one phone changing the payer and another the receiver never leaves a repayment from a person to themselves', () => {
  const payer = moneyChange(at(2000, 0, 'phone-a'), { payer: 'taylor' });
  const receiver = moneyChange(at(3000, 0, 'phone-b'), { receiver: 'taylor' });

  for (const order of bothOrders(payer, receiver)) {
    expect(unit(merged(order, repayment()), 'money')?.value).toEqual(
      repaid({ payer: 'blake', receiver: 'taylor' }),
    );
  }
});

test.each([
  [at(2000, 0, 'phone-b'), at(2000, 1, 'phone-a')],
  [at(2000, 0, 'phone-a'), at(2000, 0, 'phone-b')],
])(
  "[SYNC-382.1] in one millisecond the later counter, then the later device, keeps a repayment's money",
  (earlier, later) => {
    const first = moneyChange(earlier, { amountMinor: 6000 });
    const second = moneyChange(later, { amountMinor: 7000 });

    for (const order of bothOrders(first, second)) {
      expect(unit(merged(order, repayment()), 'money')).toEqual({
        value: repaid({ amountMinor: 7000 }),
        stamp: later,
      });
    }
  },
);

test("[SYNC-382.1] a change that arrives before the repayment's first event keeps its unit", () => {
  const dateAt = at(2000, 0, 'phone-a');
  const early = merged([repaymentChange(dateAt, { date: '2025-03-21' })]);

  expect(early).toEqual({
    type: 'repayment',
    id: 'payback',
    units: { date: { value: '2025-03-21', stamp: dateAt } },
  });
  expect(syncRecordValues(early)).toBeUndefined();
  expect(merged([repaymentCreated()], early).units).toEqual({
    ...unitsAt(REPAYMENT, REPAID),
    date: { value: '2025-03-21', stamp: dateAt },
  });
});

/** Every way two phones change one repayment: money and date twice each, a delete and a restore. */
const HISTORY = [
  repaymentCreated(),
  moneyChange(at(2000, 0, 'phone-a'), { amountMinor: 6000 }),
  moneyChange(at(2500, 0, 'phone-b'), { receiver: 'taylor' }),
  moneyChange(at(3000, 0, 'phone-a'), { payer: 'casey', receiver: 'blake' }),
  moneyChange(at(3000, 0, 'phone-b'), { amountMinor: 7000, currency: 'JPY' }),
  repaymentChange(at(2200, 0, 'phone-a'), { date: '2025-03-21' }),
  repaymentChange(at(2700, 0, 'phone-b'), { date: '2025-03-19' }),
  repaymentChange(at(2600, 0, 'phone-a'), { trashed: true }),
  repaymentChange(at(2800, 0, 'phone-b'), { trashed: false }),
];

const delivered = (contents: readonly unknown[]): Delivery[] =>
  contents.map((content) => ({
    content,
    receivedAtMs: (content as { stamp: SyncStamp }).stamp.ms,
  }));

test('[SYNC-382.1] the same events of a repayment merge to one result in 200 shuffled orders, with repeats', () => {
  const deliveries = delivered(HISTORY);
  const reference = receiveAll(deliveries);
  const random = seeded(316);

  expect(reference.records['repayment/payback']?.units).toEqual({
    date: { value: '2025-03-19', stamp: at(2700, 0, 'phone-b') },
    money: {
      value: repaid({ amountMinor: 7000, currency: 'JPY' }),
      stamp: at(3000, 0, 'phone-b'),
    },
    trashed: { value: false, stamp: at(2800, 0, 'phone-b') },
  });
  expect(reference.seen).toEqual(at(3000, 0, 'phone-b'));
  for (let run = 0; run < 200; run += 1) {
    expect(receiveAll(shuffledWithRepeats(deliveries, random))).toEqual(
      reference,
    );
  }
});

test('[SYNC-382.1] refused events of a repayment change nothing, however late their stamps', () => {
  const reference = receiveAll(delivered(HISTORY));
  const late = at(9_000_000, 0, 'phone-b');
  const noise: Delivery[] = [
    {
      content: moneyChange(at(9000), { receiver: 'blake' }),
      receivedAtMs: 9000,
    },
    { content: moneyChange(at(9001), { currency: 'XYZ' }), receivedAtMs: 9001 },
    {
      content: moneyChange(late, { amountMinor: 1 }),
      receivedAtMs: late.ms - 3_600_000,
    },
    { content: repaymentDeletion(late), receivedAtMs: late.ms - 3_600_000 },
  ];
  const random = seeded(317);

  expect(reference.records).toHaveProperty(['repayment/payback']);
  expect(reference.records['repayment/payback'].deleted).toBeUndefined();
  for (let run = 0; run < 50; run += 1) {
    expect(
      receiveAll(
        shuffledWithRepeats([...delivered(HISTORY), ...noise], random),
      ),
    ).toEqual(reference);
  }
});

const RANDOM_IDS = ['payback', 'loan', 'rent'];
const RANDOM_STAMPS = [1000, 2000, 3000, 4000].flatMap((ms) =>
  ['phone-a', 'phone-b', 'phone-c'].map((device) => at(ms, 0, device)),
);

/**
 * A valid event of one of three repayments, at one of twelve stamps. Only `rent` is ever
 * deleted for good, so the other two end with values that depend on how equal stamps merge.
 */
function randomEvent(random: () => number) {
  const id = pick(RANDOM_IDS, random);
  const stamp = pick(RANDOM_STAMPS, random);
  const roll = random();
  if (roll < 0.1 && id === 'rent') return repaymentDeletion(stamp, id);
  const money = {
    amountMinor: pick([5000, 6000, 7000], random),
    currency: pick(['USD', 'JPY'], random),
    ...pick(
      [
        { payer: 'blake', receiver: 'casey' },
        { payer: 'casey', receiver: 'blake' },
        { payer: 'blake', receiver: 'taylor' },
      ],
      random,
    ),
  };
  const date = pick(['2025-03-19', '2025-03-20', '2025-03-21'], random);
  const trashed = random() < 0.5;
  if (roll < 0.3) {
    return unitsEvent('repayment', id, stamp, { date, money, trashed });
  }
  if (roll < 0.6) return unitsEvent('repayment', id, stamp, { money });
  if (roll < 0.8) return unitsEvent('repayment', id, stamp, { date });
  return unitsEvent('repayment', id, stamp, { trashed });
}

const randomDeliveries = (seed: number): Delivery[] => {
  const random = seeded(seed);
  return Array.from({ length: 150 }, () => ({
    content: randomEvent(random),
    receivedAtMs: 5000,
  }));
};

type Merged = Record<string, { units: object; deleted?: unknown }>;

/** The repayments these events delete for good: `rent` alone. */
function expectOnlyRentDeleted(deliveries: Delivery[]) {
  const deleted = deliveries
    .map(({ content }) => content as { id: string; deleted?: unknown })
    .filter((content) => 'deleted' in content)
    .map(({ id }) => id);
  expect([...new Set(deleted)]).toEqual(['rent']);
}

/** `rent` ended deleted for good; the other two ended with their three units, not deleted. */
function expectTwoSurvivors(records: Merged) {
  expect(records['repayment/rent'].deleted).toBeDefined();
  for (const id of ['payback', 'loan']) {
    expect(records[`repayment/${id}`].deleted).toBeUndefined();
    expect(Object.keys(records[`repayment/${id}`].units).sort()).toEqual([
      'date',
      'money',
      'trashed',
    ]);
  }
}

test('[SYNC-382.1] 150 random events of three repayments, with crowded stamps, merge to one result in 50 shuffled orders', () => {
  const deliveries = randomDeliveries(2026);
  const random = seeded(2027);

  expectOnlyRentDeleted(deliveries);
  for (const { content, receivedAtMs } of deliveries) {
    expect(judge(content, receivedAtMs)).toEqual({
      status: 'valid',
      event: content,
    });
  }
  const reference = receiveAll(deliveries);
  expect(Object.keys(reference.records).sort()).toEqual(
    RANDOM_IDS.map((id) => `repayment/${id}`).sort(),
  );
  expectTwoSurvivors(reference.records);
  for (let run = 0; run < 50; run += 1) {
    expect(receiveAll(shuffledWithRepeats(deliveries, random))).toEqual(
      reference,
    );
  }
});

test('[SYNC-382.1] [SYNC-99.1] repayments merged partly through a snapshot end as if every event had been merged', () => {
  const deliveries = randomDeliveries(2028);
  expectOnlyRentDeleted(deliveries);
  const reference = receiveAll(deliveries).records;
  const random = seeded(2029);

  expect(Object.keys(reference).sort()).toEqual(
    RANDOM_IDS.map((id) => `repayment/${id}`).sort(),
  );
  expectTwoSurvivors(reference);
  for (let run = 0; run < 50; run += 1) {
    const mine: Delivery[] = [];
    const theirs: Delivery[] = [];
    for (const delivery of deliveries) {
      const roll = random();
      if (roll < 0.6) mine.push(delivery);
      if (roll > 0.4) theirs.push(delivery);
    }
    const held = receiveAll(mine).records;
    const snapshot = receiveAll(theirs).records;

    for (const key of Object.keys(reference)) {
      const incoming = snapshot[key];
      const once = incoming
        ? mergeSyncSnapshotRecord({
            held: held[key] && inSnapshot(held[key]),
            incoming: inSnapshot(incoming),
          }).record
        : inSnapshot(held[key]);
      const twice = incoming
        ? mergeSyncSnapshotRecord({
            held: once,
            incoming: inSnapshot(incoming),
          }).record
        : once;

      for (const result of [once, twice]) {
        expect({
          type: result.type,
          id: result.id,
          units: result.units,
          deleted: result.deleted,
        }).toEqual({ deleted: undefined, ...reference[key] });
      }
    }
  }
});

test('[SYNC-382.1] leaves the repayment, the event and the snapshot record it was given as they were', () => {
  const record = deepFreeze(repayment());
  const event = deepFreeze(valid(moneyChange(at(2000), { amountMinor: 6000 })));
  const incoming = deepFreeze(
    inSnapshot(merged([moneyChange(at(3000), { amountMinor: 7000 })], record)),
  );
  const held = deepFreeze(inSnapshot(record));
  const before = structuredClone({ record, event, incoming, held });

  const fromEvent = mergeSyncEvent({ record, event });
  const fromSnapshot = mergeSyncSnapshotRecord({ held, incoming });

  expect({ record, event, incoming, held }).toEqual(before);
  expect(unit(fromEvent.record, 'money')?.value).toEqual(
    repaid({ amountMinor: 6000 }),
  );
  expect(unit(fromSnapshot.record, 'money')?.value).toEqual(
    repaid({ amountMinor: 7000 }),
  );
});

// SYNC-383.1: a delete against a concurrent change

const trashedAt = (stamp: SyncStamp, trashed = true, base = REPAID) =>
  repaymentChange(stamp, { trashed }, base);

test.each([
  ['a delete and a later change of the amount', 2000, 3000],
  ['a change of the amount and a later delete', 3000, 2000],
])('[SYNC-383.1] keeps both %s', (_name, deleteMs, changeMs) => {
  const gone = trashedAt(at(deleteMs, 0, 'phone-a'));
  const amount = moneyChange(at(changeMs, 0, 'phone-b'), { amountMinor: 6000 });

  for (const order of bothOrders(gone, amount)) {
    expect(merged(order, repayment()).units).toEqual({
      date: { value: '2025-03-20', stamp: REPAID },
      money: {
        value: repaid({ amountMinor: 6000 }),
        stamp: at(changeMs, 0, 'phone-b'),
      },
      trashed: { value: true, stamp: at(deleteMs, 0, 'phone-a') },
    });
  }
});

test('[SYNC-383.1] keeps both a delete and a change of the date, and a later restore brings the repayment back with both changes', () => {
  const gone = trashedAt(at(2000, 0, 'phone-a'));
  const date = repaymentChange(at(3000, 0, 'phone-b'), { date: '2025-03-21' });
  const amount = moneyChange(at(3000, 1, 'phone-b'), { amountMinor: 6000 });
  const back = trashedAt(at(4000, 0, 'phone-a'), false, at(2000, 0, 'phone-a'));

  for (const order of bothOrders(gone, date)) {
    const deleted = merged(order, repayment());
    expect(unit(deleted, 'trashed')?.value).toBe(true);
    expect(unit(deleted, 'date')?.value).toBe('2025-03-21');

    expect(syncRecordValues(merged([amount, back], deleted))).toEqual({
      date: '2025-03-21',
      money: repaid({ amountMinor: 6000 }),
      trashed: false,
    });
  }
});

test.each([
  [2000, 3000, true],
  [3000, 2000, false],
])(
  '[SYNC-383.1] between a restore at %i and a delete at %i, the later one decides',
  (restoreMs, deleteMs, inTrash) => {
    const first = at(1500, 0, 'phone-a');
    const before = merged([trashedAt(first)], repayment());
    const back = trashedAt(at(restoreMs, 0, 'phone-a'), false, first);
    const gone = trashedAt(at(deleteMs, 0, 'phone-b'), true, first);

    for (const order of bothOrders(back, gone)) {
      expect(unit(merged(order, before), 'trashed')?.value).toBe(inTrash);
    }
  },
);

test('[SYNC-383.1] a repayment deleted for good stays deleted whatever arrives, earlier or later, and in any order', () => {
  const tombstone = at(2000, 0, 'phone-a');
  const events = [
    repaymentDeletion(tombstone),
    moneyChange(at(3000, 0, 'phone-b'), { amountMinor: 6000 }),
    trashedAt(at(3500, 0, 'phone-b'), false),
    repaymentCreated(),
  ];
  const random = seeded(383);

  for (let run = 0; run < 24; run += 1) {
    const result = merged(shuffledWithRepeats(events, random));
    expect(result).toEqual({
      type: 'repayment',
      id: 'payback',
      deleted: tombstone,
      units: {},
    });
    expect(syncRecordValues(result)).toBeUndefined();
  }
});

test('[SYNC-383.1] two permanent deletions of a repayment keep the later stamp', () => {
  const first = repaymentDeletion(at(2000, 0, 'phone-a'));
  const second = repaymentDeletion(at(2500, 0, 'phone-b'));

  for (const order of bothOrders(first, second)) {
    expect(merged(order, repayment()).deleted).toEqual(at(2500, 0, 'phone-b'));
  }
});

test('[SYNC-383.1] a snapshot merges a delete and a change of the amount the same way, whichever side holds which', () => {
  const gone = merged([trashedAt(at(2000, 0, 'phone-a'))], repayment());
  const changed = merged(
    [moneyChange(at(3000, 0, 'phone-b'), { amountMinor: 6000 })],
    repayment(),
  );
  const both = {
    deleted: undefined,
    units: {
      date: { value: '2025-03-20', stamp: REPAID },
      money: {
        value: repaid({ amountMinor: 6000 }),
        stamp: at(3000, 0, 'phone-b'),
      },
      trashed: { value: true, stamp: at(2000, 0, 'phone-a') },
    },
  };

  expect(absorbed(gone, changed)).toEqual(both);
  expect(absorbed(changed, gone)).toEqual(both);
});

test("[SYNC-383.1] a snapshot's tombstone of a repayment beats a later change the phone holds", () => {
  const tombstone = at(2000, 0, 'phone-a');
  const deleted = merged([repaymentDeletion(tombstone)], repayment());
  const changed = merged(
    [moneyChange(at(3000, 0, 'phone-b'), { amountMinor: 6000 })],
    repayment(),
  );

  expect(absorbed(changed, deleted)).toEqual({ units: {}, deleted: tombstone });
  expect(absorbed(deleted, changed)).toEqual({ units: {}, deleted: tombstone });
});

// SYNC-384.1: an overridden change of a repayment's money

const YOURS = at(5000, 0, 'phone-you');
const mine: SyncRepaymentMoneyChange = {
  id: 'payback',
  stamp: YOURS,
  money: repaid({ amountMinor: 5500 }),
};
const BOBS = at(6000, 0, 'phone-bob');

/** Whether the event overrode your change of the repayment's money. */
const overrides = (content: unknown, yours = mine) =>
  overridesSyncRepaymentMoney(valid(content), yours);

test('[SYNC-384.1] a later change of the money whose author had not seen yours overrode it, however often it is asked', () => {
  const bobs = moneyChange(BOBS, { amountMinor: 6000 });

  expect(overrides(bobs)).toBe(true);
  expect(overrides(bobs)).toBe(true);
});

test('[SYNC-384.1] a change with no base overrode yours', () => {
  const noBase = unitsEvent('repayment', 'payback', BOBS, {
    money: repaid({ amountMinor: 6000 }),
  });

  expect(noBase.units.money.base).toBeUndefined();
  expect(overrides(noBase)).toBe(true);
});

test('[SYNC-384.1] a change whose author had seen yours, an earlier one, and one at the same stamp did not override it', () => {
  const sixThousand = { amountMinor: 6000 };

  // The first expectation shows the comparison is built: it fails until it is.
  expect(overrides(moneyChange(BOBS, sixThousand))).toBe(true);
  expect(overrides(moneyChange(BOBS, sixThousand, YOURS))).toBe(false);
  expect(
    overrides(moneyChange(BOBS, sixThousand, at(5500, 0, 'phone-carol'))),
  ).toBe(false);
  expect(overrides(moneyChange(at(4000, 0, 'phone-bob'), sixThousand))).toBe(
    false,
  );
  expect(overrides(moneyChange(YOURS, sixThousand))).toBe(false);
});

test('[SYNC-384.1] the same money did not override yours; another currency, payer or receiver did', () => {
  expect(overrides(moneyChange(BOBS, { amountMinor: 5500 }))).toBe(false);
  for (const changes of [
    { currency: 'TWD' },
    { payer: 'taylor' },
    { receiver: 'taylor' },
    { payer: 'casey', receiver: 'blake' },
  ]) {
    expect(
      overrides(moneyChange(BOBS, { amountMinor: 5500, ...changes })),
    ).toBe(true);
  }
});

test('[SYNC-384.1] a change of the money that also deletes the repayment overrode yours', () => {
  expect(
    overrides(
      repaymentChange(BOBS, {
        money: repaid({ amountMinor: 6000 }),
        trashed: true,
      }),
    ),
  ).toBe(true);
});

test('[SYNC-384.1] a change of the date, a delete and a permanent deletion did not override your money', () => {
  expect(overrides(moneyChange(BOBS, { amountMinor: 6000 }))).toBe(true);
  expect(overrides(repaymentChange(BOBS, { date: '2025-03-21' }))).toBe(false);
  expect(overrides(repaymentChange(BOBS, { trashed: true }))).toBe(false);
  expect(overrides(repaymentDeletion(BOBS))).toBe(false);
});

test('[SYNC-384.1] throws for an event of another repayment, or of an expense with the same ID', () => {
  const other = unitsEvent('repayment', 'loan', BOBS, REPAYMENT);
  const expense = change('expense', 'payback', BOBS, DINNER);

  expect(overrides(moneyChange(BOBS, { amountMinor: 6000 }))).toBe(true);
  expect(() => overrides(other)).toThrow();
  expect(() => overrides(expense)).toThrow();
  expect(() => overrides(dinnerChange(BOBS, { title: 'Supper' }))).toThrow();
});

// SYNC-385.1: equal stamps

const TIED = at(2000, 0, 'phone-a');

/** What two changes at one stamp leave of the unit, in both orders. */
function tiedWinner(name: string, first: unknown, second: unknown) {
  const results = bothOrders(
    repaymentChange(TIED, { [name]: first }),
    repaymentChange(TIED, { [name]: second }),
  ).map((order) => unit(merged(order, repayment()), name));
  expect(results[0]).toEqual(results[1]);
  expect(results[0]?.stamp).toEqual(TIED);
  return results[0]?.value;
}

test.each([
  [
    'the larger amount',
    repaid({ amountMinor: 5000, currency: 'USD' }),
    repaid({ amountMinor: 5001, currency: 'JPY' }),
  ],
  [
    // As numbers: as text, 9000 would come after 10000.
    'the larger amount, of more digits',
    repaid({ amountMinor: 9000 }),
    repaid({ amountMinor: 10000 }),
  ],
  [
    'the later currency',
    repaid({ currency: 'JPY' }),
    repaid({ currency: 'USD' }),
  ],
  [
    'the later payer',
    repaid({ payer: 'blake', receiver: 'casey' }),
    repaid({ payer: 'casey', receiver: 'blake' }),
  ],
  [
    'the later receiver',
    repaid({ receiver: 'casey' }),
    repaid({ receiver: 'taylor' }),
  ],
  [
    'the later payer before the receiver',
    repaid({ payer: 'blake', receiver: 'taylor' }),
    repaid({ payer: 'casey', receiver: 'blake' }),
  ],
])(
  "[SYNC-385.1] at one stamp a repayment's money keeps %s",
  (_name, smaller, larger) => {
    expect(tiedWinner('money', smaller, larger)).toEqual(larger);
  },
);

test("[SYNC-385.1] three values of a repayment's money at one stamp leave the largest in all six orders", () => {
  const events = [5000, 7000, 6000].map((amountMinor) =>
    repaymentChange(TIED, { money: repaid({ amountMinor }) }),
  );
  const orders = [
    [0, 1, 2],
    [0, 2, 1],
    [1, 0, 2],
    [1, 2, 0],
    [2, 0, 1],
    [2, 1, 0],
  ];

  for (const order of orders) {
    expect(
      unit(
        merged(
          order.map((index) => events[index]),
          repayment(),
        ),
        'money',
      ),
    ).toEqual({ value: repaid({ amountMinor: 7000 }), stamp: TIED });
  }
});

test("[SYNC-385.1] at one stamp a repayment's later date and its being in the trash are kept", () => {
  expect(tiedWinner('date', '2025-03-20', '2025-03-21')).toBe('2025-03-21');
  expect(tiedWinner('trashed', false, true)).toBe(true);
});

test.each([
  ['the larger amount', repaid({}), repaid({ amountMinor: 6000 })],
  [
    'the later payer',
    repaid({ payer: 'blake', receiver: 'casey' }),
    repaid({ payer: 'casey', receiver: 'blake' }),
  ],
])(
  "[SYNC-385.1] a snapshot and the phone holding a repayment's money at one stamp keep %s, whichever side holds it",
  (_name, smaller, larger) => {
    const withMoney = (money: unknown) =>
      merged([repaymentChange(TIED, { money })], repayment());
    const kept = { value: larger, stamp: TIED };

    expect(absorbed(withMoney(smaller), withMoney(larger)).units).toMatchObject(
      {
        money: kept,
      },
    );
    expect(absorbed(withMoney(larger), withMoney(smaller)).units).toMatchObject(
      {
        money: kept,
      },
    );
  },
);

// SYNC-98.10: a snapshot that holds repayments

const SNAPSHOT_AT = at(1000, 0, 'phone-a');
const always = (type: string, id: string, values: object) => ({
  type,
  id,
  units: unitsAt(values, SNAPSHOT_AT),
  created: SNAPSHOT_AT,
  seeded: true,
});
const BASE_RECORDS = [
  always('group', BRISBANE, { name: 'Brisbane' }),
  always('category', 'cat-none', {
    name: 'Uncategorized',
    color: '#757575',
    archived: false,
  }),
];

/** A snapshot of Brisbane that also holds these records. */
const snapshotWith = (...records: unknown[]) => ({
  version: 1,
  eventVersion: 1,
  groupId: BRISBANE,
  sequence: 0,
  uncategorized: 'cat-none',
  records: [...BASE_RECORDS, ...records],
});

const repaymentRecord = (units: object, more: object = {}) => ({
  type: 'repayment',
  id: 'payback',
  units,
  created: REPAID,
  seeded: false,
  ...more,
});

test('[SYNC-98.10] a snapshot may hold a repayment: whole, with one unit, as a tombstone, or naming someone the snapshot has no member for', () => {
  const contents = [
    snapshotWith(repaymentRecord(unitsAt(REPAYMENT, REPAID))),
    snapshotWith(repaymentRecord(unitsAt({ date: '2025-03-20' }, REPAID))),
    snapshotWith(repaymentRecord({}, { deleted: at(2000) })),
    snapshotWith(
      repaymentRecord(
        unitsAt({ ...REPAYMENT, money: repaid({ payer: 'ghost' }) }, REPAID),
      ),
    ),
  ];

  for (const content of contents) {
    expect(checkSyncSnapshot(content)).toEqual({
      status: 'valid',
      snapshot: content,
    });
  }
});

test.each<[string, unknown]>([
  [
    'an amount of 0',
    repaymentRecord(unitsAt({ money: repaid({ amountMinor: 0 }) }, REPAID)),
  ],
  [
    'an unknown currency',
    repaymentRecord(unitsAt({ money: repaid({ currency: 'XYZ' }) }, REPAID)),
  ],
  [
    'one person as payer and receiver',
    repaymentRecord(unitsAt({ money: repaid({ receiver: 'blake' }) }, REPAID)),
  ],
  [
    'payments in its money',
    repaymentRecord(
      unitsAt({ money: { ...REPAYMENT_MONEY, payments: [] } }, REPAID),
    ),
  ],
  [
    'a date that does not exist',
    repaymentRecord(unitsAt({ date: '2025-02-30' }, REPAID)),
  ],
  [
    'a title',
    repaymentRecord(unitsAt({ ...REPAYMENT, title: 'Payback' }, REPAID)),
  ],
  [
    'a tombstone and units',
    repaymentRecord(unitsAt(REPAYMENT, REPAID), { deleted: at(2000) }),
  ],
])(
  '[SYNC-98.10] refuses a snapshot whose repayment has %s',
  (_name, record) => {
    expect({
      valid: checkSyncSnapshot(
        snapshotWith(repaymentRecord(unitsAt(REPAYMENT, REPAID))),
      ),
      invalid: checkSyncSnapshot(snapshotWith(record)),
    }).toEqual({
      valid: expect.objectContaining({ status: 'valid' }),
      invalid: { status: 'refused' },
    });
  },
);
