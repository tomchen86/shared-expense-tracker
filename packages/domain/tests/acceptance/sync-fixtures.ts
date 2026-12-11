import {
  checkSyncEvent,
  mergeSyncEvent,
  type SyncEvent,
  type SyncMerge,
  type SyncMoney,
  type SyncRecord,
  type SyncRecordType,
  type SyncRepaymentMoney,
  type SyncRepaymentUnits,
  type SyncSplit,
  type SyncStamp,
  type SyncStore,
  type SyncUnits,
  type SyncVerdict,
} from '../../src';

/** A stamp, written in the spec's scenarios as ms/counter/device. */
export const at = (ms: number, counter = 0, device = 'phone-a'): SyncStamp => ({
  ms,
  counter,
  device,
});

/**
 * The IDs of the group's record and of its members' records: lowercase version-4 UUIDs
 * (SYNC-467.1). A payment, a share and a roster entry name people by any ID (SYNC-451.1),
 * so the fixtures keep `blake`, `casey` and `taylor` there.
 */
export const BRISBANE = '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8';
export const TOKYO = '1a2b3c4d-5e6f-4a7b-8c9d-0e1f2a3b4c5d';
export const BLAKE_ID = '3f2c1d4e-5a6b-4c7d-8e9f-0a1b2c3d4e5f';
export const TAYLOR_ID = '1b9d6bcd-bbfd-4b2d-9b5d-ab8dfbbd4bed';
export const CASEY_ID = '6ec0bd7f-11c0-43da-975e-2a8ad9ebae0b';
/** User IDs a roster entry may represent (SYNC-467.1), in the order of their letters. */
export const USER_A = 'a5e70000-0000-4000-8000-00000000000a';
export const USER_B = 'a5e70000-0000-4000-8000-00000000000b';
export const USER_C = 'a5e70000-0000-4000-8000-00000000000c';
export const USER_Z = 'a5e70000-0000-4000-8000-0000000000ff';

/** The stamp of Dinner's first event. */
export const CREATED = at(1000, 0, 'phone-a');

export const DINNER_MONEY: SyncMoney = {
  amountMinor: 10001,
  currency: 'USD',
  payments: [{ participant: 'casey', amountMinor: 10001 }],
  shares: [
    { participant: 'blake', amountMinor: 3334 },
    { participant: 'taylor', amountMinor: 3334 },
    { participant: 'casey', amountMinor: 3333 },
  ],
};

/** The expense the spec's scenarios call Dinner. */
export const DINNER: SyncUnits['expense'] = {
  title: 'Dinner',
  date: '2025-03-14',
  note: null,
  category: { id: 'cat-food', name: 'Food & Dining', color: '#D81B60' },
  money: DINNER_MONEY,
  trashed: false,
};

export const FUEL_CATEGORY: SyncUnits['category'] = {
  name: 'Fuel',
  color: '#1E88E5',
  archived: false,
};

/** Dinner's money with some of it changed. */
export const money = (changes: Partial<SyncMoney>): SyncMoney => ({
  ...DINNER_MONEY,
  ...changes,
});

/**
 * What an event that changes units holds. Every unit carries `base`, the stamp it
 * replaces, when one is given; a record's first event has none.
 */
export function change<T extends SyncRecordType>(
  type: T,
  id: string,
  stamp: SyncStamp,
  values: Partial<SyncUnits[T]>,
  base?: SyncStamp,
) {
  return {
    version: 1,
    stamp,
    type: type as string,
    id,
    units: Object.fromEntries(
      Object.entries(values).map(([unit, value]) => [
        unit,
        base ? { value, base } : { value },
      ]),
    ) as Record<string, { value: unknown; base?: SyncStamp }>,
  };
}

/**
 * What an event that changes units holds, for any record kind and any unit, also ones the
 * rules refuse: `change` without its types.
 */
export function unitsEvent(
  type: string,
  id: string,
  stamp: SyncStamp,
  values: object,
  base?: SyncStamp,
) {
  return {
    version: 1,
    stamp,
    type,
    id,
    units: Object.fromEntries(
      Object.entries(values).map(([name, value]) => [
        name,
        base ? { value, base } : { value },
      ]),
    ) as Record<string, { value: unknown; base?: SyncStamp }>,
  };
}

/** The stamp of the first event of the repayment the spec's scenarios call Blake's. */
export const REPAID = at(1000, 0, 'phone-b');

export const REPAYMENT_MONEY: SyncRepaymentMoney = {
  amountMinor: 5000,
  currency: 'USD',
  payer: 'blake',
  receiver: 'casey',
};

/** The repayment the spec's scenarios call Blake's: its ID is `payback`. */
export const REPAYMENT: SyncRepaymentUnits = {
  date: '2025-03-20',
  money: REPAYMENT_MONEY,
  trashed: false,
};

/** The repayment's money with some of it changed. */
export const repaid = (
  changes: Partial<SyncRepaymentMoney>,
): SyncRepaymentMoney => ({ ...REPAYMENT_MONEY, ...changes });

/** The first event of Blake's repayment. */
export const repaymentCreated = (id = 'payback', stamp: SyncStamp = REPAID) =>
  unitsEvent('repayment', id, stamp, REPAYMENT);

/** A change to Blake's repayment made on top of its first event. */
export const repaymentChange = (
  stamp: SyncStamp,
  values: Partial<Record<keyof SyncRepaymentUnits, unknown>>,
  base: SyncStamp = REPAID,
) => unitsEvent('repayment', 'payback', stamp, values, base);

/** What an event that permanently deletes a repayment holds. */
export const repaymentDeletion = (stamp: SyncStamp, id = 'payback') => ({
  version: 1,
  stamp,
  type: 'repayment',
  id,
  deleted: true,
});

/** The stores of the spec's scenarios. */
export const STARBUCKS: NonNullable<SyncStore> = {
  name: 'Starbucks Taipei 101',
  address:
    'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.033964,
  longitude: 121.564468,
};

export const STALL: NonNullable<SyncStore> = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};

/** A store with only a name, or with what is given. */
export const store = (
  name: string,
  rest: Partial<NonNullable<SyncStore>> = {},
): NonNullable<SyncStore> => ({ ...STALL, name, ...rest });

/** An event that changes only Dinner's store; `value` may be anything, to try what the rules refuse. */
export const storeChange = (
  stamp: SyncStamp,
  value: unknown,
  base?: SyncStamp,
) => unitsEvent('expense', 'dinner', stamp, { store: value }, base);

const EVERYONE = ['blake', 'taylor', 'casey'];

/** "Dinner 平均的分法". */
export const EQUAL_SPLIT: SyncSplit = {
  way: 'equally',
  participants: EVERYONE,
  rows: [],
  rest: { kind: 'equally', participants: [] },
};

/** "Dinner 的品項". */
export const ITEMS: SyncSplit = {
  way: 'item',
  participants: EVERYONE,
  rows: [
    { amountMinor: 4001, participants: [], name: 'Pizza' },
    { amountMinor: 6000, participants: [], name: 'Drinks' },
  ],
  rest: { kind: 'equally', participants: [] },
};

/** Dinner's money with a split, which may be anything, to try what the rules refuse. */
export const split = (value: unknown, changes: Partial<SyncMoney> = {}) => ({
  ...DINNER_MONEY,
  ...changes,
  split: value,
});

/** An event that changes only Dinner's money, to one with the split given. */
export const splitChange = (
  stamp: SyncStamp,
  value: unknown,
  base?: SyncStamp,
) => unitsEvent('expense', 'dinner', stamp, { money: split(value) }, base);

/** What an event that permanently deletes a record holds. */
export const deletion = (
  type: 'expense' | 'category',
  id: string,
  stamp: SyncStamp,
) => ({ version: 1, stamp, type: type as string, id, deleted: true });

/** Dinner's first event. */
export const dinnerCreated = () => change('expense', 'dinner', CREATED, DINNER);

/** A change to Dinner made on top of its first event. */
export const dinnerChange = (
  stamp: SyncStamp,
  values: Partial<SyncUnits['expense']>,
  base: SyncStamp = CREATED,
) => change('expense', 'dinner', stamp, values, base);

/**
 * The device that uploads `content` unless a test says otherwise: the one its stamp names,
 * as with every event a phone writes itself.
 */
export function uploaderOf(content: unknown): string {
  const stamp = (content as { stamp?: { device?: unknown } } | null)?.stamp;
  return typeof stamp?.device === 'string' ? stamp.device : 'phone-b';
}

/**
 * The verdict on an event; without a receive time, as for a change not sent yet, it has no
 * envelope. `device` is the ID of the device that uploaded it.
 */
export const judge = (
  content: unknown,
  receivedAtMs: number | null = null,
  device: string = uploaderOf(content),
): SyncVerdict =>
  checkSyncEvent(
    content,
    receivedAtMs === null ? null : { receivedAtMs, device },
  );

export const refused = (reason: string) => ({ status: 'refused', reason });

/** The event behind content that must be valid. */
export function valid(
  content: unknown,
  receivedAtMs: number | null = null,
): SyncEvent {
  const verdict = judge(content, receivedAtMs);
  if (verdict.status !== 'valid') {
    throw new Error(`Expected a valid event: ${JSON.stringify(verdict)}`);
  }
  return verdict.event;
}

/** Checks an event and merges it into the record it names. */
export const merge = (
  record: SyncRecord | undefined,
  content: unknown,
  seen?: SyncStamp,
): SyncMerge => mergeSyncEvent({ record, seen, event: valid(content) });

/** The record left by merging events, in the order given, into `record` or into nothing. */
export function merged(
  contents: readonly unknown[],
  record?: SyncRecord,
): SyncRecord {
  const result = contents.reduce<SyncRecord | undefined>(
    (current, content) => merge(current, content).record,
    record,
  );
  if (!result) throw new Error('Nothing was merged');
  return result;
}

/** Dinner after its first event. */
export const dinner = () => merged([dinnerCreated()]);

/** A record's units when every value still has the same stamp. */
export const unitsAt = (values: object, stamp: SyncStamp) =>
  Object.fromEntries(
    Object.entries(values).map(([unit, value]) => [unit, { value, stamp }]),
  );

/** One unit of a record: its value and its stamp. */
export const unit = (record: SyncRecord, name: string) =>
  (
    record.units as Record<
      string,
      { value: unknown; stamp: SyncStamp } | undefined
    >
  )[name];

/** The same two events in both orders. */
export const bothOrders = (first: unknown, second: unknown): unknown[][] => [
  [first, second],
  [second, first],
];

/** What one phone holds: its records by type and ID, and the latest stamp it has seen. */
export interface Phone {
  records: Record<string, SyncRecord>;
  seen?: SyncStamp;
}

/** An event as a phone downloads it. */
export interface Delivery {
  content: unknown;
  receivedAtMs: number;
  /** The device that uploaded it: the one its stamp names unless given. */
  device?: string;
}

/** Judges a downloaded event and merges it when it is valid, as a phone does. */
export function receive(phone: Phone, delivery: Delivery): Phone {
  const verdict = judge(
    delivery.content,
    delivery.receivedAtMs,
    delivery.device,
  );
  if (verdict.status !== 'valid') return phone;
  const key = `${verdict.event.type}/${verdict.event.id}`;
  const result = mergeSyncEvent({
    record: phone.records[key],
    seen: phone.seen,
    event: verdict.event,
  });
  return {
    records: { ...phone.records, [key]: result.record },
    seen: result.seen,
  };
}

export const receiveAll = (deliveries: readonly Delivery[]): Phone =>
  deliveries.reduce(receive, { records: {} });

/** A small seeded generator (mulberry32): the same seed gives the same numbers on every run. */
export function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

export const pick = <T>(items: readonly T[], random: () => number): T =>
  items[Math.floor(random() * items.length)];

/** The items in a random order, with some of them delivered again. */
export function shuffledWithRepeats<T>(
  items: readonly T[],
  random: () => number,
): T[] {
  const result = [...items];
  for (const item of items) {
    while (random() < 0.3) result.push(item);
  }
  for (let last = result.length - 1; last > 0; last -= 1) {
    const other = Math.floor(random() * (last + 1));
    [result[last], result[other]] = [result[other], result[last]];
  }
  return result;
}
