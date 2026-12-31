import { possibleSyncDuplicates } from './duplicates';
import {
  checkSyncEvent,
  hasSyncTexts,
  isSyncUnitValue,
  mergeSyncEvent,
  nextSyncStamp,
  sameSyncUnitValue,
  syncRecordValues,
  type SyncChange,
  type SyncStamp,
  type SyncUnits,
} from './sync';

const stamp = { ms: 1000, counter: 0, device: 'phone-a' };
const event = {
  version: 1,
  stamp,
  type: 'group',
  id: 'trip',
  units: { name: { value: 'Trip' } },
};

// Exercise the objects produced by JSON.parse, including an own __proto__ key.
const parsed = (value: unknown): unknown => JSON.parse(JSON.stringify(value));

test('orders matching expenses with identical creation stamps by ID, regardless of input order', () => {
  const expense = (id: string, created: SyncStamp) => ({
    id,
    created,
    seeded: false,
    unitStamps: {
      title: created,
      date: created,
      category: created,
      note: created,
      money: created,
      trashed: created,
    },
    date: '2026-10-30',
    amountMinor: 1000,
    currency: 'USD',
    trashed: false,
  });
  const mine = expense('mine', { ...stamp, ms: 2000 });
  const first = expense('a,b', { ...stamp, device: 'other' });
  const next = { ...first, id: 'b' };
  for (const expenses of [
    [mine, next, first],
    [first, next, mine],
  ])
    expect(
      possibleSyncDuplicates({ device: stamp.device, expenses, distinct: [] }),
    ).toEqual([
      { id: mine.id, of: first.id },
      { id: mine.id, of: next.id },
    ]);
});

test.each(['__proto__', 'constructor', 'toString'])(
  'does not accept the inherited object key %s as a record type or unit',
  (key) => {
    const contents = [
      { ...event, type: key },
      { ...event, units: { ...event.units, [key]: { value: 'unexpected' } } },
    ];
    for (const content of contents) {
      expect(checkSyncEvent(parsed(content), null)).toEqual({
        status: 'refused',
        reason: 'structure',
      });
    }
  },
);

test.each(['phone-a\n', 'phone-a\r\n', 'phone-a\x7f'])(
  'rejects the device %p when receiving and stamping an event',
  (device) => {
    expect(
      checkSyncEvent(parsed({ ...event, stamp: { ...stamp, device } }), null),
    ).toEqual({ status: 'refused', reason: 'structure' });
    expect(() => nextSyncStamp({ nowMs: 1000, device })).toThrow();
  },
);

test('does not accept a newline after a complete category color', () => {
  expect(
    checkSyncEvent(
      parsed({
        ...event,
        type: 'category',
        units: { color: { value: '#aabbcc\n' } },
      }),
      null,
    ),
  ).toEqual({ status: 'refused', reason: 'structure' });
});

test('accepts object property names as identifiers and distinct participants', () => {
  const allocations = [
    { participant: '__proto__', amountMinor: 1 },
    { participant: 'constructor', amountMinor: 2 },
    { participant: 'toString', amountMinor: 3 },
  ];
  const content = parsed({
    ...event,
    type: 'expense',
    id: '__proto__',
    units: {
      money: {
        value: {
          amountMinor: 6,
          currency: 'JPY',
          payments: allocations,
          shares: allocations,
        },
      },
    },
  });

  expect(checkSyncEvent(content, null)).toEqual({
    status: 'valid',
    event: content,
  });
});

test('invite links with the same stamp converge by expiry, then secret', () => {
  const firstSecret = 'A'.repeat(43);
  const lastSecret = 'B' + firstSecret.slice(1);
  const first = { expiresAtMs: 1, secret: lastSecret };
  const second = { expiresAtMs: 2, secret: firstSecret };
  const third = { expiresAtMs: 2, secret: lastSecret };
  const change = (value: SyncUnits['invite']['link']): SyncChange => ({
    version: 1,
    type: 'invite',
    id: 'A'.repeat(22),
    stamp,
    units: { link: { value } },
  });

  for (const [smaller, larger] of [
    [first, second],
    [second, third],
  ]) {
    for (const [a, b] of [
      [smaller, larger],
      [larger, smaller],
    ]) {
      const { record } = mergeSyncEvent({ event: change(a) });
      const result = mergeSyncEvent({ record, event: change(b) });
      expect(syncRecordValues(result.record)).toEqual({ link: larger });
    }
  }
  expect(sameSyncUnitValue('link', first, { ...first })).toBe(true);
  expect(sameSyncUnitValue('link', second, third)).toBe(false);
});

test('a split whose rest is no object, or whose kind does not go with its fields, is refused for its structure', () => {
  const people = ['blake', 'casey'];
  const money = (rest: unknown) => ({
    amountMinor: 100,
    currency: 'USD',
    payments: [{ participant: 'blake', amountMinor: 100 }],
    shares: [{ participant: 'casey', amountMinor: 100 }],
    split: { way: 'item', participants: people, rows: [], rest },
  });
  const verdict = (rest: unknown) =>
    checkSyncEvent(
      {
        version: 1,
        stamp,
        type: 'expense',
        id: 'dinner',
        units: { money: { value: money(rest) } },
      },
      null,
    ).status;
  const percentages = people.map((participant) => ({
    participant,
    percentage: 50,
  }));

  expect(verdict({ kind: 'equally', participants: [] })).toBe('valid');
  expect(verdict({ kind: 'percentage', percentages })).toBe('valid');
  for (const rest of [
    null,
    7,
    'equally',
    [],
    { kind: 'percentage', participants: [] },
    { kind: 'proportional', participants: [] },
    { kind: 'equally', percentages },
    { kind: 'equally' },
    { kind: 'percentage', percentages: 'half each' },
  ]) {
    expect(verdict(rest)).toBe('refused');
  }
  // Two proportional rests are the same rest.
  const proportional = money({ kind: 'proportional' });
  expect(sameSyncUnitValue('money', proportional, parsed(proportional))).toBe(
    true,
  );
});

test('a category\u2019s icon is judged as a text only where it is one, and only on a category', () => {
  const GAME = '\u{1F3AE}';

  // What an export file's stored record may hold is read whatever its shape.
  expect(hasSyncTexts('category', 'icon', GAME)).toBe(true);
  expect(hasSyncTexts('category', 'icon', null)).toBe(true);
  expect(hasSyncTexts('category', 'icon', 7)).toBe(true);
  expect(hasSyncTexts('category', 'icon', [''])).toBe(true);
  expect(hasSyncTexts('category', 'icon', '')).toBe(false);
  expect(hasSyncTexts('category', 'icon', `${GAME}\u0000`)).toBe(false);
  expect(hasSyncTexts('category', 'icon', `${GAME}\n`)).toBe(false);
  // A name may be empty here, where only its characters are judged.
  expect(hasSyncTexts('category', 'name', '')).toBe(true);
  // No other kind has the unit, so nothing of it is a text of theirs.
  expect(hasSyncTexts('member', 'icon', '')).toBe(true);
  expect(hasSyncTexts('expense', 'icon', `${GAME}\u0000`)).toBe(true);

  // An event's unit is the type and the text together.
  expect(isSyncUnitValue('category', 'icon', GAME)).toBe(true);
  expect(isSyncUnitValue('category', 'icon', null)).toBe(true);
  expect(isSyncUnitValue('category', 'icon', '')).toBe(false);
  expect(isSyncUnitValue('category', 'icon', 7)).toBe(false);
  expect(isSyncUnitValue('category', 'icon', undefined)).toBe(false);
  expect(isSyncUnitValue('member', 'icon', GAME)).toBe(false);
});

test('two icons of one stamp are the same value only when they are the same text or both none', () => {
  expect(sameSyncUnitValue('icon', null, null)).toBe(true);
  expect(sameSyncUnitValue('icon', '\u26FD\uFE0F', '\u26FD\uFE0F')).toBe(true);
  expect(sameSyncUnitValue('icon', '\u26FD', '\u26FD\uFE0F')).toBe(false);
  expect(sameSyncUnitValue('icon', null, '\u26FD\uFE0F')).toBe(false);
});

test('takes a list with one code for no account code', () => {
  const account = { code: 'a1'.repeat(32), signedInAtMs: 1000 };

  expect(isSyncUnitValue('member', 'account', account)).toBe(true);
  expect(
    isSyncUnitValue('member', 'account', { ...account, code: [account.code] }),
  ).toBe(false);
});
