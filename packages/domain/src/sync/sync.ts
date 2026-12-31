import { isInviteCode } from '../api/invites';
import {
  isCategoryTemplate,
  type CategoryTemplate,
} from '../categories/categories';
import { isLocalDate } from '../ledger/dates';
import { currencyDecimals, type Share } from '../ledger/money';
import { isSyncText } from './text';

/** When a change was made (SYNC-1.1). */
export interface SyncStamp {
  /** Milliseconds since the Unix epoch. */
  ms: number;
  counter: number;
  /** The ID of the device that made the change. */
  device: string;
}

/** One row of a split: an amount set aside before the rest is split (SYNC-381.2). */
export interface SyncSplitRow {
  amountMinor: number;
  /** Who the row is for, in order; everyone the split is between when empty. */
  participants: string[];
  /** null when the row has no name. */
  name: string | null;
}

/** How what the rows leave of the amount is split (SYNC-381.2). */
export type SyncSplitRest =
  /** Equally among `participants`, in order; among everyone the split is between when empty. */
  | { kind: 'equally'; participants: string[] }
  /** By a whole-number percentage for each person the split is between, in their order. */
  | {
      kind: 'percentage';
      percentages: { participant: string; percentage: number }[];
    }
  /** In proportion to what the rows give each person. */
  | { kind: 'proportional' };

/** How an expense's shares were reached (SYNC-381.2, ADR-0058). Nothing computes shares from it here. */
export interface SyncSplit {
  /** Which of the form's four ways it is. */
  way: 'equally' | 'percentage' | 'amount' | 'item';
  /** The people the split is between, in order. */
  participants: string[];
  /** In order. */
  rows: SyncSplitRow[];
  rest: SyncSplitRest;
  /** The money off all the rows together (SYNC-565.1). Left out when there is none. */
  discountMinor?: number;
}

/** An amount with its currency and who paid and shares it: one unit (SYNC-12.2). */
export interface SyncMoney {
  amountMinor: number;
  currency: string;
  /** In order. */
  payments: Share<string>[];
  /** In order. */
  shares: Share<string>[];
  /** Left out when the money has no split. */
  split?: SyncSplit;
}

/** A repayment's amount with its currency, who paid it and who received it: one unit (SYNC-380.1). */
export interface SyncRepaymentMoney {
  amountMinor: number;
  currency: string;
  payer: string;
  receiver: string;
}

/** A repayment's units, and the value each holds (SYNC-380.1). */
export interface SyncRepaymentUnits {
  /** YYYY-MM-DD */
  date: string;
  money: SyncRepaymentMoney;
  /** Whether the repayment is in the trash. */
  trashed: boolean;
}

/**
 * The value of an expense's store unit (SYNC-5.3): a store, or null for no store. A store
 * has both a latitude and a longitude, in degrees, or neither.
 */
export type SyncStore = {
  name: string;
  /** null when the store has no address. */
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** Left out when the store has no short address (SYNC-540.1). */
  shortAddress?: string;
} | null;

/**
 * The value of a member's account unit (SYNC-585.1): the account that the member is signed in
 * to, as its code in this group (ACCOUNTS-50.1), or null for none.
 */
export type SyncAccount = {
  code: string;
  /** The time of the sign-in: milliseconds since the Unix epoch. */
  signedInAtMs: number;
} | null;

/** Each kind of record's units, and the value each unit holds (SYNC-5.3, SYNC-6.4, SYNC-250.2). */
export interface SyncUnits {
  expense: {
    title: string;
    /** YYYY-MM-DD */
    date: string;
    /** null when the expense has no note. */
    note: string | null;
    /** The category, with its name and color as they were when the expense was saved. */
    category: { id: string; name: string; color: string };
    money: SyncMoney;
    /** Whether the expense is in the trash. */
    trashed: boolean;
    /** Left out while the expense has never had the unit: it then has no store (SYNC-16.4). */
    store?: SyncStore;
  };
  repayment: SyncRepaymentUnits;
  category: {
    name: string | { template: CategoryTemplate };
    color: string;
    archived: boolean;
    /**
     * The chosen icon, or null for none (SYNC-469.1). Left out while the category has never
     * had the unit: it then has no chosen icon either (SYNC-16.4).
     */
    icon?: string | null;
  };
  group: { name: string };
  member: {
    name: string;
    removed: boolean;
    /** Left out while the member has never had the unit: it is then signed in to no account. */
    account?: SyncAccount;
  };
  invite: { link: { secret: string; expiresAtMs: number } };
  /**
   * A roster entry (ADR-0039): its ID is a device ID, and it says which member that device
   * represents, with the phone's user ID and its X25519 public key in lowercase hexadecimal.
   * null once the device left the ledger: it represents nobody (ADR-0041).
   */
  device: {
    member: { memberId: string; userId: string; boxKey: string } | null;
  };
  distinct: { expenses: [string, string] };
}

export type SyncRecordType = keyof SyncUnits;

/** An event that changes units of one record. A record's first event holds them all. */
export type SyncChange = {
  [T in SyncRecordType]: {
    version: 1;
    stamp: SyncStamp;
    type: T;
    id: string;
    units: {
      [U in keyof SyncUnits[T]]?: {
        value: Exclude<SyncUnits[T][U], undefined>;
        /** The stamp this unit had on the phone that made the change. Left out when it had none. */
        base?: SyncStamp;
      };
    };
  };
}[SyncRecordType];

/** An event that permanently deletes one record. */
export interface SyncDeletion {
  version: 1;
  stamp: SyncStamp;
  type: 'expense' | 'category' | 'invite' | 'repayment';
  id: string;
  deleted: true;
}

export type SyncEvent = SyncChange | SyncDeletion;

/** The encrypted event limit, less the version byte, nonce and authentication tag (ADR-0021). */
export const MAX_SYNC_PLAINTEXT_BYTES = 65_536 - 41;

/** One record as merged so far. */
export type SyncRecord = {
  [T in SyncRecordType]: {
    type: T;
    id: string;
    /** The tombstone's stamp, once the record was permanently deleted (SYNC-13.1). */
    deleted?: SyncStamp;
    units: {
      [U in keyof SyncUnits[T]]?: {
        value: Exclude<SyncUnits[T][U], undefined>;
        stamp: SyncStamp;
      };
    };
  };
}[SyncRecordType];

/**
 * Why an event is not applied (SYNC-10.2). `epoch` is the one reason these rules never
 * give: a phone gives it to an event in a lower key epoch than one it has stored
 * (SYNC-304.1).
 */
export type SyncRefusal =
  'structure' | 'device' | 'clock' | 'currency' | 'sum' | 'epoch';

export type SyncVerdict =
  | { status: 'valid'; event: SyncEvent }
  | { status: 'refused'; reason: SyncRefusal }
  // The event's format version is newer than these rules know (SYNC-3.1).
  | { status: 'unsupported' };

export interface SyncMerge {
  record: SyncRecord;
  /** The latest stamp the phone has seen, this event's included (SYNC-15.1). */
  seen: SyncStamp;
}

/** A money change this phone made itself: the expense, the stamp of its event, and the money it set. */
export interface SyncMoneyChange {
  /** The ID of the expense whose money was changed. */
  id: string;
  stamp: SyncStamp;
  money: SyncMoney;
}

/** A money change this phone made itself to a repayment: the repayment, the stamp of its event, and the money it set. */
export interface SyncRepaymentMoneyChange {
  /** The ID of the repayment whose money was changed. */
  id: string;
  stamp: SyncStamp;
  money: SyncRepaymentMoney;
}

/** Negative when `a` is earlier than `b`, positive when it is later, 0 when they are the same stamp. */
export function compareSyncStamps(a: SyncStamp, b: SyncStamp): number {
  return (
    compare(a.ms, b.ms) ||
    compare(a.counter, b.counter) ||
    compare(a.device, b.device)
  );
}

/** The stamp for a change this phone makes at `nowMs`, its corrected time. */
export function nextSyncStamp(input: {
  /** The latest stamp the phone has seen, if any. */
  seen?: SyncStamp;
  nowMs: number;
  device: string;
}): SyncStamp {
  const { seen, nowMs, device } = input;
  if (!isClockInteger(nowMs) || !isSyncId(device)) {
    throw new Error('Invalid corrected time or device ID');
  }
  if (!seen || nowMs > seen.ms) return { ms: nowMs, counter: 0, device };
  if (seen.counter < Number.MAX_SAFE_INTEGER) {
    return { ms: seen.ms, counter: seen.counter + 1, device };
  }
  if (seen.ms === Number.MAX_SAFE_INTEGER) {
    throw new Error('No later sync stamp is representable');
  }
  return { ms: seen.ms + 1, counter: 0, device };
}

/**
 * Judges one event by itself. `content` is what the event holds once decrypted and parsed;
 * `envelope` is what the API relays with it: when it was received, and the ID of the device
 * that uploaded it. It is null for a change this phone has not sent yet.
 */
export function checkSyncEvent(
  content: unknown,
  envelope: { receivedAtMs: number; device: string } | null,
): SyncVerdict {
  if (envelope !== null && !isClockInteger(envelope.receivedAtMs)) {
    throw new Error('Invalid event receive time');
  }
  if (
    isObject(content) &&
    typeof content.version === 'number' &&
    Number.isInteger(content.version) &&
    content.version > 1
  ) {
    return { status: 'unsupported' };
  }
  if (!isSyncEvent(content)) return { status: 'refused', reason: 'structure' };
  // Only the stamp of the event itself: a unit's base may name any device (SYNC-65.1).
  if (envelope !== null && content.stamp.device !== envelope.device) {
    return { status: 'refused', reason: 'device' };
  }
  if (envelope !== null && content.stamp.ms - envelope.receivedAtMs > 600_000) {
    return { status: 'refused', reason: 'clock' };
  }
  if (
    (content.type === 'expense' || content.type === 'repayment') &&
    'units' in content &&
    content.units.money
  ) {
    const reason = moneyRefusal(content.units.money.value);
    if (reason) return { status: 'refused', reason };
  }
  return { status: 'valid', event: content };
}

/** Merges an event into the record it names; `record` is undefined when the phone has nothing of it yet. */
export function mergeSyncEvent(input: {
  record?: SyncRecord;
  /** The latest stamp the phone has seen, if any. */
  seen?: SyncStamp;
  event: SyncEvent;
}): SyncMerge {
  const { record, event } = input;
  if (record && (record.type !== event.type || record.id !== event.id)) {
    throw new Error('The event and record must identify the same record');
  }
  const seen =
    input.seen && compareSyncStamps(input.seen, event.stamp) > 0
      ? input.seen
      : event.stamp;

  if ('deleted' in event) {
    const deleted =
      record?.deleted && compareSyncStamps(record.deleted, event.stamp) > 0
        ? record.deleted
        : event.stamp;
    return {
      record: { type: event.type, id: event.id, deleted, units: {} },
      seen,
    };
  }
  if (record?.deleted) return { record, seen };

  const units: Record<string, { value: unknown; stamp: SyncStamp }> = {
    ...record?.units,
  };
  for (const [name, change] of Object.entries(event.units)) {
    units[name] = winningSyncUnit(name, units[name], {
      value: change.value,
      stamp: event.stamp,
    });
  }
  // The matching record type and validated event keep each unit's value type.
  return {
    record: { type: event.type, id: event.id, units } as SyncRecord,
    seen,
  };
}

type StampedUnit = { value: unknown; stamp: SyncStamp };

/** Selects the same value for a unit whether its change arrives in an event or a snapshot. */
export function winningSyncUnit(
  name: string,
  current: StampedUnit | undefined,
  incoming: StampedUnit,
): StampedUnit {
  if (!current) return incoming;
  const order = compareSyncStamps(incoming.stamp, current.stamp);
  return order > 0 ||
    (order === 0 && compareUnitValues(name, incoming.value, current.value) > 0)
    ? incoming
    : current;
}

/**
 * Whether `event` overrode `mine`, this phone's own money change, without its author
 * having seen it (SYNC-14.2). It looks at these two only, never at the record.
 */
export function overridesSyncMoney(
  event: SyncEvent,
  mine: SyncMoneyChange,
): boolean {
  if (event.type !== 'expense' || event.id !== mine.id) {
    throw new Error('The event must identify the expense of the money change');
  }
  if ('deleted' in event || !event.units.money) return false;
  const { base, value } = event.units.money;
  return (
    compareSyncStamps(event.stamp, mine.stamp) > 0 &&
    (!base || compareSyncStamps(base, mine.stamp) < 0) &&
    compareMoney(value, mine.money) !== 0
  );
}

/**
 * Whether `event` overrode `mine`, this phone's own change to a repayment's money, without
 * its author having seen it (SYNC-384.1).
 */
export function overridesSyncRepaymentMoney(
  event: SyncEvent,
  mine: SyncRepaymentMoneyChange,
): boolean {
  if (event.type !== 'repayment' || event.id !== mine.id) {
    throw new Error(
      'The event must identify the repayment of the money change',
    );
  }
  if ('deleted' in event || !event.units.money) return false;
  const { base, value } = event.units.money;
  return (
    compareSyncStamps(event.stamp, mine.stamp) > 0 &&
    (!base || compareSyncStamps(base, mine.stamp) < 0) &&
    compareRepaymentMoney(value, mine.money) !== 0
  );
}

/** Every unit's value, or undefined while the record lacks a unit or once it is deleted. */
export function syncRecordValues<R extends SyncRecord>(
  record: R,
): SyncUnits[R['type']] | undefined {
  if (record.deleted) return undefined;
  const units: Record<string, { value: unknown } | undefined> = record.units;
  const values: Record<string, unknown> = {};
  for (const name of Object.keys(unitValidators[record.type])) {
    const unit = units[name];
    // An expense needs its other six units, never its store, a category its other three,
    // never its icon, and a member its other two, never its account (SYNC-16.4).
    if (!unit && (name === 'store' || name === 'icon' || name === 'account'))
      continue;
    if (!unit) return undefined;
    values[name] = unit.value;
  }
  return values as SyncUnits[R['type']];
}

/** Whether two values of the unit named `unit` are the same, compared as a merge compares them (SYNC-19.3). */
export function sameSyncUnitValue(
  unit: string,
  a: unknown,
  b: unknown,
): boolean {
  return compareUnitValues(unit, a, b) === 0;
}

export function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function hasFields(
  value: unknown,
  fields: readonly string[],
): value is Record<string, unknown> {
  return (
    isObject(value) &&
    Object.keys(value).length === fields.length &&
    fields.every((field) => Object.hasOwn(value, field))
  );
}

export function isClockInteger(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/**
 * Whether a value can be an ID in an event or a snapshot: one or more visible ASCII
 * characters (SYNC-451.1, ADR-0061), which is also all a device ID may be (SYNC-4.5).
 */
export function isSyncId(value: unknown): value is string {
  return isNonemptyString(value) && !/[^\x21-\x7e]/.test(value);
}

/**
 * Whether a value is a lowercase version-4 UUID, the only form of a group's and a member's
 * record ID, and of the member ID and the user ID a roster entry represents (SYNC-467.1,
 * ADR-0066): the form the API asks of a group ID (SYNC-48.1).
 */
export function isSyncUuid(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(
      value,
    )
  );
}

export function isNonemptyString(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0;
}

export function isStamp(value: unknown): value is SyncStamp {
  return (
    hasFields(value, ['ms', 'counter', 'device']) &&
    isClockInteger(value.ms) &&
    isClockInteger(value.counter) &&
    isSyncId(value.device)
  );
}

/** The color of a category and the one saved with an expense (SYNC-6.4, SYNC-5.3). */
export function isColor(value: unknown): boolean {
  return (
    typeof value === 'string' &&
    value.length === 7 &&
    /^#[0-9a-f]{6}$/i.test(value)
  );
}

/** Exactly 32 bytes in unpadded base64url, including zero unused bits (SYNC-80.2). */
export function isInviteSecret(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    /^[A-Za-z0-9_-]{42}[AEIMQUYcgkosw048]$/.test(value)
  );
}

function isAmount(value: unknown): value is number {
  return isClockInteger(value) && value <= 999_999_999_999;
}

function isAllocations(value: unknown): boolean {
  if (!Array.isArray(value)) return false;
  const participants = new Set<string>();
  for (const share of value) {
    if (
      !hasFields(share, ['participant', 'amountMinor']) ||
      !isNonemptyString(share.participant) ||
      !isAmount(share.amountMinor) ||
      participants.has(share.participant)
    ) {
      return false;
    }
    participants.add(share.participant);
  }
  return true;
}

/** Whether `list` names some of `people`, each once and in their order. */
function isInOrderOf(list: unknown, people: string[]): list is string[] {
  if (!Array.isArray(list)) return false;
  let next = 0;
  for (const person of list) {
    const found = people.indexOf(person, next);
    if (found < 0) return false;
    next = found + 1;
  }
  return true;
}

function isSplitRest(value: unknown, people: string[]): value is SyncSplitRest {
  if (hasFields(value, ['kind'])) return value.kind === 'proportional';
  if (hasFields(value, ['kind', 'participants'])) {
    // Everyone is written as an empty list, so one meaning has one spelling.
    return (
      value.kind === 'equally' &&
      isInOrderOf(value.participants, people) &&
      value.participants.length < people.length
    );
  }
  if (
    !hasFields(value, ['kind', 'percentages']) ||
    value.kind !== 'percentage' ||
    !Array.isArray(value.percentages) ||
    value.percentages.length !== people.length
  ) {
    return false;
  }
  let total = 0;
  for (const [index, entry] of value.percentages.entries()) {
    if (
      !hasFields(entry, ['participant', 'percentage']) ||
      entry.participant !== people[index] ||
      !isClockInteger(entry.percentage) ||
      entry.percentage > 100
    ) {
      return false;
    }
    total += entry.percentage;
  }
  return total === 100;
}

/** The structure of a split, the table of its four ways included (SYNC-381.2). */
function isSplit(value: unknown): boolean {
  if (!isObject(value)) return false;
  // Only a split By item may carry a discount, and leaves it out when it has none (SYNC-565.1).
  const isDiscounted =
    value.way === 'item' && Object.hasOwn(value, 'discountMinor');
  const fields = ['way', 'participants', 'rows', 'rest'];
  if (!hasFields(value, isDiscounted ? [...fields, 'discountMinor'] : fields))
    return false;
  const { way, participants: people, rows, rest, discountMinor } = value;
  if (
    !Array.isArray(people) ||
    people.length === 0 ||
    new Set(people).size !== people.length ||
    !Array.isArray(rows) ||
    !isSplitRest(rest, people) ||
    (isDiscounted && !(isAmount(discountMinor) && discountMinor > 0))
  ) {
    return false;
  }
  // A loop, which reads an empty slot too: as JSON it is a null.
  for (const person of people) if (!isNonemptyString(person)) return false;
  for (const row of rows) {
    if (
      !hasFields(row, ['amountMinor', 'participants', 'name']) ||
      !isAmount(row.amountMinor) ||
      !isInOrderOf(row.participants, people) ||
      !(row.name === null || isNonemptyString(row.name))
    ) {
      return false;
    }
  }
  const typed = rows as SyncSplitRow[];
  if (way === 'equally') {
    return (
      rows.length === 0 &&
      rest.kind === 'equally' &&
      rest.participants.length === 0
    );
  }
  if (way === 'percentage') {
    return rows.length === 0 && rest.kind === 'percentage';
  }
  if (way === 'amount') {
    // One unnamed row a person, in the people's order: a row always names its one person.
    return (
      typed.every(
        (row) => row.participants.length === 1 && row.name === null,
      ) &&
      isInOrderOf(
        typed.map((row) => row.participants[0]),
        people,
      )
    );
  }
  // A row for everyone names no one.
  return (
    way === 'item' &&
    typed.every((row) => row.participants.length < people.length)
  );
}

function isMoney(value: unknown): boolean {
  if (!isObject(value)) return false;
  const fields = ['amountMinor', 'currency', 'payments', 'shares'];
  if (Object.hasOwn(value, 'split')) fields.push('split');
  return (
    hasFields(value, fields) &&
    isAmount(value.amountMinor) &&
    value.amountMinor > 0 &&
    typeof value.currency === 'string' &&
    isAllocations(value.payments) &&
    isAllocations(value.shares) &&
    (fields.length === 4 || isSplit(value.split))
  );
}

function isRepaymentMoney(value: unknown): boolean {
  return (
    hasFields(value, ['amountMinor', 'currency', 'payer', 'receiver']) &&
    isAmount(value.amountMinor) &&
    value.amountMinor > 0 &&
    typeof value.currency === 'string' &&
    isNonemptyString(value.payer) &&
    isNonemptyString(value.receiver) &&
    value.payer !== value.receiver
  );
}

/** A latitude or a longitude: any finite number within its bound, ends included. */
const isDegrees = (value: unknown, bound: number) =>
  typeof value === 'number' && Math.abs(value) <= bound;

function isStore(value: unknown): boolean {
  if (value === null) return true;
  if (!isObject(value)) return false;
  const fields = ['name', 'address', 'latitude', 'longitude'];
  if (Object.hasOwn(value, 'shortAddress')) fields.push('shortAddress');
  if (!hasFields(value, fields)) return false;
  const { address, latitude, longitude } = value;
  return (
    isNonemptyString(value.name) &&
    (address === null || isNonemptyString(address)) &&
    ((latitude === null && longitude === null) ||
      (isDegrees(latitude, 90) && isDegrees(longitude, 180))) &&
    // Only beside an address, and never null: a store with none leaves it out (SYNC-540.1).
    (fields.length === 4 ||
      (address !== null && isNonemptyString(value.shortAddress)))
  );
}

function isAccount(value: unknown): boolean {
  return (
    value === null ||
    (hasFields(value, ['code', 'signedInAtMs']) &&
      typeof value.code === 'string' &&
      /^[0-9a-f]{64}$/.test(value.code) &&
      isClockInteger(value.signedInAtMs))
  );
}

const isDate = (value: unknown) =>
  typeof value === 'string' && isLocalDate(value);
const isBoolean = (value: unknown) => typeof value === 'boolean';

const unitValidators: {
  [T in SyncRecordType]: {
    [U in keyof SyncUnits[T]]-?: (value: unknown) => boolean;
  };
} = {
  expense: {
    title: isNonemptyString,
    date: isDate,
    note: (value) => value === null || isNonemptyString(value),
    category: (value) =>
      hasFields(value, ['id', 'name', 'color']) &&
      isNonemptyString(value.id) &&
      isNonemptyString(value.name) &&
      isColor(value.color),
    money: isMoney,
    trashed: isBoolean,
    store: isStore,
  },
  repayment: { date: isDate, money: isRepaymentMoney, trashed: isBoolean },
  category: {
    name: (value) =>
      isNonemptyString(value) ||
      (hasFields(value, ['template']) && isCategoryTemplate(value.template)),
    color: isColor,
    archived: (value) => typeof value === 'boolean',
    // No chosen icon, or a text, which `hasSyncTexts` judges (SYNC-469.1).
    icon: (value) => value === null || typeof value === 'string',
  },
  group: { name: isNonemptyString },
  member: {
    name: isNonemptyString,
    removed: (value) => typeof value === 'boolean',
    account: isAccount,
  },
  invite: {
    link: (value) =>
      hasFields(value, ['secret', 'expiresAtMs']) &&
      isInviteSecret(value.secret) &&
      isClockInteger(value.expiresAtMs),
  },
  device: {
    member: (value) =>
      value === null ||
      (hasFields(value, ['memberId', 'userId', 'boxKey']) &&
        isSyncUuid(value.memberId) &&
        isSyncUuid(value.userId) &&
        typeof value.boxKey === 'string' &&
        /^[0-9a-f]{64}$/.test(value.boxKey)),
  },
  distinct: {
    expenses: (value) =>
      Array.isArray(value) &&
      value.length === 2 &&
      isNonemptyString(value[0]) &&
      isNonemptyString(value[1]) &&
      value[0] !== value[1],
  },
};

const fieldOf = (value: unknown, field: string): unknown =>
  isObject(value) ? value[field] : undefined;
const listOf = (value: unknown): unknown[] =>
  Array.isArray(value) ? [...value] : [];
const participantsOf = (list: unknown): unknown[] =>
  listOf(list).map((entry) => fieldOf(entry, 'participant'));

/**
 * Where a unit's value holds IDs (SYNC-451.1). Each reads a value of any shape, and finds
 * no ID where the shape is another: what an export file stores may be anything.
 */
const unitIds: {
  [T in SyncRecordType]: Record<string, (value: unknown) => unknown[]>;
} = {
  expense: {
    category: (value) => [fieldOf(value, 'id')],
    money: (value) => {
      const split = fieldOf(value, 'split');
      const rest = fieldOf(split, 'rest');
      return [
        ...participantsOf(fieldOf(value, 'payments')),
        ...participantsOf(fieldOf(value, 'shares')),
        ...listOf(fieldOf(split, 'participants')),
        ...listOf(fieldOf(split, 'rows')).flatMap((row) =>
          listOf(fieldOf(row, 'participants')),
        ),
        ...listOf(fieldOf(rest, 'participants')),
        ...participantsOf(fieldOf(rest, 'percentages')),
      ];
    },
  },
  repayment: {
    money: (value) => [fieldOf(value, 'payer'), fieldOf(value, 'receiver')],
  },
  category: {},
  group: {},
  member: {},
  invite: {},
  device: {
    // An entry that represents no one names no one.
    member: (value) =>
      value === null
        ? []
        : [fieldOf(value, 'memberId'), fieldOf(value, 'userId')],
  },
  distinct: { expenses: listOf },
};

const itself = (value: unknown): unknown[] => [value];

/**
 * Where a unit's value holds a text a person typed (SYNC-468.1), a store's short address
 * (SYNC-540.1), or the icon a person chose for a category (SYNC-469.1). Each reads a value
 * of any shape, as `unitIds` does, and may find what is no text: a note that is null, a row
 * with no name, a store with no address, an icon that is none.
 */
const unitTexts: {
  [T in SyncRecordType]: Record<string, (value: unknown) => unknown[]>;
} = {
  expense: {
    title: itself,
    note: itself,
    category: (value) => [fieldOf(value, 'name')],
    money: (value) =>
      listOf(fieldOf(fieldOf(value, 'split'), 'rows')).map((row) =>
        fieldOf(row, 'name'),
      ),
    store: (value) => [
      fieldOf(value, 'name'),
      fieldOf(value, 'address'),
      fieldOf(value, 'shortAddress'),
    ],
  },
  repayment: {},
  category: { name: itself, icon: itself },
  group: { name: itself },
  member: { name: itself },
  invite: {},
  device: {},
  distinct: {},
};

export function isRecordType(type: unknown): type is SyncRecordType {
  return typeof type === 'string' && Object.hasOwn(unitValidators, type);
}

/** The kinds an event may permanently delete (SYNC-4.5). */
export function isDeletableRecordType(
  type: SyncRecordType,
): type is SyncDeletion['type'] {
  return (
    type === 'expense' ||
    type === 'category' ||
    type === 'invite' ||
    type === 'repayment'
  );
}

export function isSyncRecordId(
  type: SyncRecordType,
  id: unknown,
): id is string {
  // An invite's code is narrower still, and so is a group's and a member's ID, which every
  // phone stores a group and a member under (SYNC-467.1); every other ID, a device ID among
  // them, has one rule.
  if (type === 'invite') return isInviteCode(id);
  return hasUuidForId(type) ? isSyncUuid(id) : isSyncId(id);
}

/** Whether `type` is a kind of record whose ID is a UUID (SYNC-467.1): a group's or a member's. */
export function hasUuidForId(type: unknown): boolean {
  return type === 'group' || type === 'member';
}

export function isSyncUnitValue(
  type: SyncRecordType,
  name: string,
  value: unknown,
): boolean {
  const validators: Record<string, (value: unknown) => boolean> =
    unitValidators[type];
  return (
    Object.hasOwn(validators, name) &&
    validators[name](value) &&
    syncUnitIds(type, name, value).every(isSyncId) &&
    hasSyncTexts(type, name, value)
  );
}

/**
 * The IDs that the value of a record's unit holds, each of which is to be one that
 * `isSyncId` allows (SYNC-451.1): none for a kind or a unit that holds no ID, nor for a
 * `type` that is no kind.
 */
export function syncUnitIds(
  type: unknown,
  name: string,
  value: unknown,
): unknown[] {
  if (!isRecordType(type) || !Object.hasOwn(unitIds[type], name)) return [];
  return unitIds[type][name](value);
}

/**
 * The IDs among them that are to be UUIDs (SYNC-467.1): the member ID and the user ID a
 * roster entry represents, which are all the IDs a roster entry's unit holds.
 */
export function syncUnitUuids(
  type: unknown,
  name: string,
  value: unknown,
): unknown[] {
  return type === 'device' ? syncUnitIds(type, name, value) : [];
}

/**
 * Whether every text a person typed that the value of a record's unit holds is one
 * SYNC-468.1 allows; only an expense's note may hold a line feed and a tab. A store's short
 * address (SYNC-540.1) and a category's icon are held to the same characters, and the icon
 * is the one text here that may not be empty either (SYNC-469.1). Like `syncUnitIds`, it
 * reads a value of any shape: what is no text there is not judged, and nothing is for a
 * kind or a unit that holds no such text, nor for a `type` that is no kind.
 */
export function hasSyncTexts(
  type: unknown,
  name: string,
  value: unknown,
): boolean {
  if (!isRecordType(type) || !Object.hasOwn(unitTexts[type], name)) return true;
  return unitTexts[type][name](value).every(
    (text) =>
      typeof text !== 'string' ||
      (isSyncText(text, name === 'note') && (name !== 'icon' || text !== '')),
  );
}

/**
 * Why a money unit of valid structure is still refused (SYNC-7.2, SYNC-8.3): an expense's
 * or a repayment's, which has nothing to add up.
 */
export function moneyRefusal(
  money: SyncMoney | SyncRepaymentMoney,
): 'currency' | 'sum' | undefined {
  if (currencyDecimals(money.currency) === undefined) return 'currency';
  if ('payer' in money) return undefined;
  const { amountMinor, payments, shares, split } = money;
  if (!addsUp(payments, amountMinor) || !addsUp(shares, amountMinor))
    return 'sum';
  // The rows less the discount may leave a rest, so they come to the amount at most, and to 0 at
  // least: a discount of more than the rows leaves more than the amount.
  let rest = amountMinor + (split?.discountMinor ?? 0);
  for (const row of split?.rows ?? []) {
    rest -= row.amountMinor;
    if (rest < 0) return 'sum';
  }
  return rest > amountMinor ? 'sum' : undefined;
}

function isSyncEvent(content: unknown): content is SyncEvent {
  if (
    !isObject(content) ||
    content.version !== 1 ||
    !isStamp(content.stamp) ||
    !isRecordType(content.type) ||
    !isSyncRecordId(content.type, content.id)
  ) {
    return false;
  }
  if (Object.hasOwn(content, 'deleted')) {
    return (
      hasFields(content, ['version', 'stamp', 'type', 'id', 'deleted']) &&
      content.deleted === true &&
      isDeletableRecordType(content.type)
    );
  }
  if (
    !hasFields(content, ['version', 'stamp', 'type', 'id', 'units']) ||
    !isObject(content.units) ||
    Object.keys(content.units).length === 0
  ) {
    return false;
  }
  const type = content.type;
  return Object.entries(content.units).every(([name, change]) => {
    if (!isObject(change)) return false;
    const hasBase = Object.hasOwn(change, 'base');
    return (
      hasFields(change, hasBase ? ['value', 'base'] : ['value']) &&
      (!hasBase || isStamp(change.base)) &&
      isSyncUnitValue(type, name, change.value)
    );
  });
}

function addsUp(allocations: Share<string>[], amountMinor: number): boolean {
  // All amounts are nonnegative; stop before a long list could overflow a sum.
  let remaining = amountMinor;
  for (const allocation of allocations) {
    remaining -= allocation.amountMinor;
    if (remaining < 0) return false;
  }
  return remaining === 0;
}

/** JavaScript compares strings by UTF-16 code units, independently of locale. */
function compare(
  a: string | number | boolean,
  b: string | number | boolean,
): number {
  return a === b ? 0 : a < b ? -1 : 1;
}

function compareAllocations(a: Share<string>[], b: Share<string>[]): number {
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const order =
      compare(a[index].amountMinor, b[index].amountMinor) ||
      compare(a[index].participant, b[index].participant);
    if (order !== 0) return order;
  }
  return compare(a.length, b.length);
}

/** A value that may be missing is smaller than one that is there. */
function compareNullable<T>(
  a: T | null | undefined,
  b: T | null | undefined,
  order: (a: T, b: T) => number,
): number {
  if (a == null || b == null) return compare(a != null, b != null);
  return order(a, b);
}

function compareLists<T>(
  a: T[],
  b: T[],
  order: (a: T, b: T) => number,
): number {
  for (let index = 0; index < Math.min(a.length, b.length); index += 1) {
    const result = order(a[index], b[index]);
    if (result !== 0) return result;
  }
  return compare(a.length, b.length);
}

/**
 * The order of two splits (SYNC-388.2). Ways and the kinds of the rest go in the order of
 * their stored names.
 */
function compareSplits(a: SyncSplit, b: SyncSplit): number {
  return (
    compare(a.way, b.way) ||
    compareLists(a.participants, b.participants, compare) ||
    compareLists(
      a.rows,
      b.rows,
      (first, second) =>
        compare(first.amountMinor, second.amountMinor) ||
        compareLists(first.participants, second.participants, compare) ||
        compareNullable(first.name, second.name, compare),
    ) ||
    compare(a.rest.kind, b.rest.kind) ||
    // The kinds are the same from here on: each has its own list, or none to compare.
    compareLists(restPeople(a.rest), restPeople(b.rest), compare) ||
    compareLists(
      restPercentages(a.rest),
      restPercentages(b.rest),
      (first, second) =>
        compare(first.percentage, second.percentage) ||
        compare(first.participant, second.participant),
    ) ||
    compareNullable(a.discountMinor, b.discountMinor, compare)
  );
}

const restPeople = (rest: SyncSplitRest) =>
  rest.kind === 'equally' ? rest.participants : [];
const restPercentages = (rest: SyncSplitRest) =>
  rest.kind === 'percentage' ? rest.percentages : [];

function compareMoney(a: SyncMoney, b: SyncMoney): number {
  return (
    compare(a.amountMinor, b.amountMinor) ||
    compare(a.currency, b.currency) ||
    compareAllocations(a.payments, b.payments) ||
    compareAllocations(a.shares, b.shares) ||
    compareNullable(a.split, b.split, compareSplits)
  );
}

function compareRepaymentMoney(
  a: SyncRepaymentMoney,
  b: SyncRepaymentMoney,
): number {
  return (
    compare(a.amountMinor, b.amountMinor) ||
    compare(a.currency, b.currency) ||
    compare(a.payer, b.payer) ||
    compare(a.receiver, b.receiver)
  );
}

/** The order of two stores (SYNC-387.1): the short address decides last (SYNC-542.1). */
function compareStores(
  a: NonNullable<SyncStore>,
  b: NonNullable<SyncStore>,
): number {
  return (
    compare(a.name, b.name) ||
    compareNullable(a.address, b.address, compare) ||
    compareNullable(a.latitude, b.latitude, compare) ||
    compareNullable(a.longitude, b.longitude, compare) ||
    compareNullable(a.shortAddress, b.shortAddress, compare)
  );
}

/** The order of two accounts (SYNC-587.1). */
function compareAccounts(
  a: NonNullable<SyncAccount>,
  b: NonNullable<SyncAccount>,
): number {
  return compare(a.code, b.code) || compare(a.signedInAtMs, b.signedInAtMs);
}

export function categorySpelling(name: SyncUnits['category']['name']): string {
  return typeof name === 'string' ? name : name.template;
}

function compareUnitValues(name: string, a: unknown, b: unknown): number {
  if (name === 'name') {
    // A category's template and its spelling have one stamp. Only a full
    // tie on stamp and UTF-16 spelling favors literal text (ADR-0074).
    const first = a as SyncUnits['category']['name'];
    const second = b as SyncUnits['category']['name'];
    return (
      compare(categorySpelling(first), categorySpelling(second)) ||
      compare(typeof first === 'string', typeof second === 'string')
    );
  }
  if (name === 'expenses') {
    const first = a as SyncUnits['distinct']['expenses'];
    const second = b as SyncUnits['distinct']['expenses'];
    return compare(first[0], second[0]) || compare(first[1], second[1]);
  }
  if (name === 'link') {
    const first = a as SyncUnits['invite']['link'];
    const second = b as SyncUnits['invite']['link'];
    return (
      compare(first.expiresAtMs, second.expiresAtMs) ||
      compare(first.secret, second.secret)
    );
  }
  if (name === 'member') {
    const first = a as SyncUnits['device']['member'];
    const second = b as SyncUnits['device']['member'];
    // Representing nobody is greater than representing any member (SYNC-250.2).
    if (first === null || second === null) {
      return compare(first === null, second === null);
    }
    return (
      compare(first.memberId, second.memberId) ||
      compare(first.userId, second.userId) ||
      compare(first.boxKey, second.boxKey)
    );
  }
  if (name === 'money') {
    // Two kinds have a unit of this name; only a repayment's names a payer (SYNC-380.1).
    const first = a as SyncMoney | SyncRepaymentMoney;
    return 'payer' in first
      ? compareRepaymentMoney(first, b as SyncRepaymentMoney)
      : compareMoney(first, b as SyncMoney);
  }
  if (name === 'store') {
    return compareNullable(a as SyncStore, b as SyncStore, compareStores);
  }
  if (name === 'account') {
    return compareNullable(a as SyncAccount, b as SyncAccount, compareAccounts);
  }
  if (name === 'category') {
    const first = a as SyncUnits['expense']['category'];
    const second = b as SyncUnits['expense']['category'];
    return (
      compare(first.color, second.color) ||
      compare(first.id, second.id) ||
      compare(first.name, second.name)
    );
  }
  // A text, a boolean, or null: a note that is none, and an icon that is none, are smaller
  // than any text (SYNC-19.3, SYNC-471.1).
  if (a === b) return 0;
  if (a === null) return -1;
  if (b === null) return 1;
  return compare(a as string | boolean, b as string | boolean);
}
