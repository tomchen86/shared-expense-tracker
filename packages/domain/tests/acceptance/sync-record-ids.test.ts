import { checkSyncSnapshot, type SyncStamp } from '../../src';
import {
  at,
  BLAKE_ID,
  BRISBANE,
  change,
  CREATED,
  deletion,
  DINNER,
  DINNER_MONEY,
  dinnerCreated,
  FUEL_CATEGORY,
  ITEMS,
  judge,
  refused,
  repaid,
  REPAID,
  REPAYMENT,
  split,
  unitsAt,
  unitsEvent,
  USER_B,
} from './sync-fixtures';

// Which characters an ID may hold in an event or a snapshot (issue #343): one or more
// visible ASCII characters, as a device ID already is (SYNC-4.5). Every phone judges an
// event and a snapshot alike, so none stores an ID that another phone would store
// differently: on iOS, text is bound up to its first NUL, so `dinner` + NUL + `x` was
// stored as `dinner`.

const VALID = (content: unknown) => ({ status: 'valid', event: content });

const NUL = '\u0000';

/** Dinner's first event under another record ID. */
const dinnerAs = (id: string) => ({ ...dinnerCreated(), id });

/** Dinner's first event with one unit holding something else. */
const dinnerWith = (unit: string, value: unknown) => {
  const created = dinnerCreated();
  return { ...created, units: { ...created.units, [unit]: { value } } };
};

/** Dinner's first event with Blake's share written under `participant`. */
const blakeSharesAs = (participant: string) =>
  dinnerWith('money', {
    ...DINNER_MONEY,
    shares: DINNER_MONEY.shares.map((share) =>
      share.participant === 'blake' ? { ...share, participant } : share,
    ),
  });

/** A box public key, as SHARING-136.1's scenario has it. */
const BOX_KEY =
  'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75';
const REPRESENTS = { memberId: BLAKE_ID, userId: USER_B, boxKey: BOX_KEY };

/** A roster entry's first event. */
const rosterEntry = (id = 'phone-b', member: object = REPRESENTS) =>
  unitsEvent('device', id, CREATED, { member });

/** The first event of a "not a duplicate" record. */
const notADuplicate = (id = 'pair-1', expenses = ['dinner', 'taxi']) =>
  unitsEvent('distinct', id, CREATED, { expenses });

describe('SYNC-451.1', () => {
  test.each<[string, string]>([
    ['NUL and then x', `dinner${NUL}x`],
    ['a line feed and then x', 'dinner\nx'],
    ['DEL', 'dinner\u007f'],
    ['U+0085', 'dinner\u0085'],
    ['a space', 'din ner'],
    ['a letter outside ASCII', 'dînner'],
    ['full-width letters', 'ｄｉｎｎｅｒ'],
    ['an unpaired surrogate', 'dinner\ud800'],
  ])(
    '[SYNC-451.1] refuses for its structure an event whose record ID holds %s',
    (_case, id) => {
      expect(judge(dinnerAs(id))).toEqual(refused('structure'));
    },
  );

  test.each<[string, unknown]>([
    [
      'the deletion of an expense',
      deletion('expense', `dinner${NUL}x`, at(2000)),
    ],
    [
      "a category's first event",
      change('category', `cat-fuel${NUL}x`, CREATED, FUEL_CATEGORY),
    ],
    [
      "a group's first event",
      change('group', `brisbane${NUL}x`, CREATED, { name: 'Brisbane' }),
    ],
    [
      "a member's first event",
      change('member', `blake${NUL}x`, CREATED, {
        name: 'Blake',
        removed: false,
      }),
    ],
    [
      "a repayment's first event",
      unitsEvent('repayment', `payback${NUL}x`, REPAID, REPAYMENT),
    ],
    [
      'the first event of a "not a duplicate" record',
      notADuplicate(`pair-1${NUL}x`),
    ],
    ["a roster entry's first event", rosterEntry(`phone-b${NUL}x`)],
  ])(
    '[SYNC-451.1] refuses for its structure %s whose record ID holds NUL',
    (_case, content) => {
      expect(judge(content)).toEqual(refused('structure'));
    },
  );

  test.each<[string, unknown]>([
    [
      'a category ID',
      dinnerWith('category', { ...DINNER.category, id: `cat-food${NUL}x` }),
    ],
    [
      "a payment's participant",
      dinnerWith('money', {
        ...DINNER_MONEY,
        payments: [{ participant: `casey${NUL}x`, amountMinor: 10001 }],
      }),
    ],
    ["a share's participant with a space", blakeSharesAs('blake ')],
    [
      'one of the people of a split',
      dinnerWith(
        'money',
        split({
          ...ITEMS,
          participants: [`blake${NUL}`, 'taylor', 'casey'],
        }),
      ),
    ],
    [
      "a repayment's payer",
      unitsEvent('repayment', 'payback', REPAID, {
        ...REPAYMENT,
        money: repaid({ payer: `blake${NUL}` }),
      }),
    ],
    [
      "a repayment's receiver",
      unitsEvent('repayment', 'payback', REPAID, {
        ...REPAYMENT,
        money: repaid({ receiver: `casey${NUL}` }),
      }),
    ],
    [
      'the member ID a roster entry represents',
      rosterEntry('phone-b', { ...REPRESENTS, memberId: `${BLAKE_ID}${NUL}` }),
    ],
    [
      'the user ID a roster entry represents',
      rosterEntry('phone-b', { ...REPRESENTS, userId: `${USER_B}${NUL}` }),
    ],
    [
      'the first expense of a "not a duplicate" record',
      notADuplicate('pair-1', [`dinner${NUL}`, 'taxi']),
    ],
    [
      'the second expense of a "not a duplicate" record',
      notADuplicate('pair-1', ['dinner', `taxi${NUL}`]),
    ],
  ])(
    '[SYNC-451.1] refuses for its structure an event whose units hold %s with a character other than visible ASCII',
    (_case, content) => {
      expect(judge(content)).toEqual(refused('structure'));
    },
  );

  test.each<[string, unknown]>([
    ['a record ID of the first and the last visible character', dinnerAs('!~')],
    [
      'a record ID that is a UUID',
      dinnerAs('9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8'),
    ],
    ['a record ID of 1,000 characters', dinnerAs('a'.repeat(1000))],
    [
      "a share's participant of punctuation and letters",
      blakeSharesAs('~blake!'),
    ],
  ])('[SYNC-451.1] accepts an event with %s', (_case, content) => {
    expect(judge(content)).toEqual(VALID(content));
  });

  test('[SYNC-451.1] [SYNC-10.2] gives structure as the reason before the device and the clock', () => {
    const received = 1_700_000_000_000;
    const late = {
      ...dinnerAs(`dinner${NUL}x`),
      stamp: at(received + 3_600_000, 0, 'phone-b'),
    };

    expect(judge(late, received, 'phone-b')).toEqual(refused('structure'));
    expect(judge(late, received, 'phone-c')).toEqual(refused('structure'));
    // The same event under an ID of visible characters is refused for the other two.
    const named = { ...late, id: 'dinner' };
    expect(judge(named, received, 'phone-c')).toEqual(refused('device'));
    expect(judge(named, received, 'phone-b')).toEqual(refused('clock'));
  });
});

// Snapshots

/** A record with every value given, all at one stamp, as a snapshot holds it. */
const whole = (
  type: string,
  id: string,
  values: object,
  stamp: SyncStamp = CREATED,
) => ({
  type,
  id,
  units: unitsAt(values, stamp),
  created: stamp,
  seeded: true,
});

const UNCATEGORIZED = {
  name: 'Uncategorized',
  color: '#757575',
  archived: false,
};

/** A snapshot that can be imported: the group, its Uncategorized and Dinner, under the IDs given. */
function snapshot({
  groupId = BRISBANE,
  uncategorized = 'cat-none',
  dinner = 'dinner',
  money = DINNER_MONEY as object,
} = {}): Record<string, unknown> {
  return {
    version: 1,
    eventVersion: 1,
    defaultCategoryIds: [],
    groupId,
    sequence: 0,
    uncategorized,
    records: [
      whole('group', groupId, { name: 'Brisbane' }),
      whole('category', uncategorized, UNCATEGORIZED),
      whole('expense', dinner, { ...DINNER, money }),
    ],
  };
}

describe('SYNC-451.1', () => {
  test.each<[string, Record<string, unknown>]>([
    ["Dinner's ID with NUL and then x", snapshot({ dinner: `dinner${NUL}x` })],
    [
      "a share's participant with NUL and then x",
      snapshot({
        money: {
          ...DINNER_MONEY,
          shares: DINNER_MONEY.shares.map((share, index) =>
            index === 0
              ? { ...share, participant: `${share.participant}${NUL}x` }
              : share,
          ),
        },
      }),
    ],
    ['a group ID with a space', snapshot({ groupId: 'bris bane' })],
    [
      'an Uncategorized ID with a line feed',
      snapshot({ uncategorized: 'cat-none\n' }),
    ],
  ])(
    '[SYNC-451.1] [SYNC-98.8] cannot import a snapshot with %s',
    (_case, content) => {
      expect(checkSyncSnapshot(content)).toEqual({ status: 'refused' });
    },
  );

  test('[SYNC-451.1] [SYNC-98.8] can import a snapshot whose group ID is a UUID', () => {
    const content = snapshot({
      groupId: '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8',
    });

    expect(checkSyncSnapshot(content)).toEqual({
      status: 'valid',
      snapshot: content,
    });
  });
});
