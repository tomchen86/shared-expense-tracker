import {
  checkSyncSnapshot,
  mergeSyncSnapshotRecord,
  syncRecordValues,
  type SyncRecord,
  type SyncSnapshotRecord,
  type SyncStamp,
} from '../../src';
import {
  BLAKE_ID,
  BRISBANE,
  CREATED,
  FUEL_CATEGORY,
  at,
  bothOrders,
  judge,
  merged,
  refused,
  seeded,
  shuffledWithRepeats,
  unit,
  unitsAt,
  unitsEvent,
} from './sync-fixtures';

// A member's account is its third unit (ADR-0103): which account the person is signed in to,
// as a code, and since when, or null for none. A member may never have the unit. These tests
// judge events that hold it and merge them, as events and through snapshots, with no phone
// and no server.

/** Account A: the code of Casey's Apple account in Brisbane (ACCOUNTS-50.1). */
const A = {
  code: '4f3fd2184dcfff6ca7742d3079536d8a4ec301c024ce25b5d5ce380ab0df608c',
  signedInAtMs: 1794983520000,
};
/** Account B: that of Taylor's, whose code is smaller and whose time is a minute later. */
const B = {
  code: '1f962439817632b50fa524459f0d4434a35dbc00c6b3f0f4651b1919a0a52de6',
  signedInAtMs: 1794983580000,
};
const BLAKE = { name: 'Blake', removed: false };

const structure = refused('structure');

/** Blake's first event, which holds no account. */
const blakeCreated = () => unitsEvent('member', BLAKE_ID, CREATED, BLAKE);

/** Blake's first event, with an account too. */
const blakeCreatedWith = (account: unknown) =>
  unitsEvent('member', BLAKE_ID, CREATED, { ...BLAKE, account });

/** An event that changes Blake's account and nothing else. */
const accountChange = (stamp: SyncStamp, account: unknown, base?: SyncStamp) =>
  unitsEvent('member', BLAKE_ID, stamp, { account }, base);

/** Blake after the first event. */
const blake = () => merged([blakeCreated()]);

/** Blake after an event that sets the account at `stamp`. */
const blakeWithAccountAt = (stamp: SyncStamp, account: unknown) =>
  merged([accountChange(stamp, account)], blake());

/** A merged record as a snapshot holds it. */
const inSnapshot = (record: SyncRecord): SyncSnapshotRecord => ({
  ...record,
  created: CREATED,
  seeded: false,
});

/** The account unit left by merging a snapshot's Blake into the phone's. */
const absorbedAccount = (held: SyncRecord, incoming: SyncRecord) =>
  unit(
    mergeSyncSnapshotRecord({
      held: inSnapshot(held),
      incoming: inSnapshot(incoming),
    }).record,
    'account',
  );

// SYNC-6.4: a member's units

test('[SYNC-6.4] a member may hold its account beside its name and removed mark, in its first event or in an event of its own', () => {
  for (const content of [blakeCreatedWith(A), accountChange(at(2000), A)]) {
    expect(judge(content)).toEqual({ status: 'valid', event: content });
  }
});

test('[SYNC-6.4] a group and a category have no account unit', () => {
  expect(judge(accountChange(at(2000), A))).toMatchObject({ status: 'valid' });

  expect(
    judge(
      unitsEvent('group', BRISBANE, at(2000), { name: 'Brissie', account: A }),
    ),
  ).toEqual(structure);
  expect(
    judge(
      unitsEvent('category', 'cat-fuel', CREATED, {
        ...FUEL_CATEGORY,
        account: A,
      }),
    ),
  ).toEqual(structure);
});

// SYNC-585.1: the account unit's value

test.each<[string, unknown]>([
  ['a code and the time of the sign-in', A],
  ['none', null],
  ['a time of 0', { ...A, signedInAtMs: 0 }],
  ['the largest time', { ...A, signedInAtMs: 9007199254740991 }],
  ['a code that no account has', { ...A, code: '0'.repeat(64) }],
])('[SYNC-585.1] accepts an account that is %s', (_name, account) => {
  const alone = accountChange(at(2000), account);
  const based = accountChange(at(2000), account, CREATED);
  const first = blakeCreatedWith(account);

  expect(judge(alone)).toEqual({ status: 'valid', event: alone });
  expect(judge(based)).toEqual({ status: 'valid', event: based });
  expect(judge(first)).toEqual({ status: 'valid', event: first });
  // Also once another phone has uploaded it.
  expect(judge(alone, 2000)).toEqual({ status: 'valid', event: alone });
});

test.each<[string, unknown]>([
  ['a code alone', A.code],
  ['the number 7', 7],
  ['false', false],
  ['a list of an account', [A]],
  ['an empty object', {}],
  ['an account without its code', { signedInAtMs: A.signedInAtMs }],
  ['an account without its time', { code: A.code }],
  ['an account that names the provider too', { ...A, provider: 'apple' }],
  ['one with an empty code', { ...A, code: '' }],
  ['one with a code of 63 characters', { ...A, code: A.code.slice(1) }],
  ['one with a code of 65 characters', { ...A, code: `${A.code}0` }],
  ['one with a code in capitals', { ...A, code: A.code.toUpperCase() }],
  ['one with a g in its code', { ...A, code: `g${A.code.slice(1)}` }],
  ['one with a line feed behind its code', { ...A, code: `${A.code}\n` }],
  ['one whose code is a number', { ...A, code: 4 }],
  ['one with a time of -1', { ...A, signedInAtMs: -1 }],
  ['one with a time of 1.5', { ...A, signedInAtMs: 1.5 }],
  [
    'one with a time past the largest exact integer',
    { ...A, signedInAtMs: 9007199254740992 },
  ],
  ['one whose time is null', { ...A, signedInAtMs: null }],
  ['one whose time is a text', { ...A, signedInAtMs: '1794983520000' }],
])(
  '[SYNC-585.1] refuses an account that is %s for its structure',
  (_name, account) => {
    expect(judge(accountChange(at(2000), A))).toMatchObject({
      status: 'valid',
    });

    expect(judge(accountChange(at(2000), account))).toEqual(structure);
    expect(judge(accountChange(at(2000), account, CREATED))).toEqual(structure);
    expect(judge(blakeCreatedWith(account))).toEqual(structure);
  },
);

test('[SYNC-585.1] refuses an account for its structure before the uploading device and the clock are looked at', () => {
  // A valid account from another device, or stamped an hour ahead, is refused for those.
  expect(judge(accountChange(at(2000), A), 2000, 'phone-b')).toEqual(
    refused('device'),
  );
  expect(judge(accountChange(at(3_602_000), A), 2000)).toEqual(
    refused('clock'),
  );

  expect(judge(accountChange(at(2000), {}), 2000, 'phone-b')).toEqual(
    structure,
  );
  expect(judge(accountChange(at(3_602_000), {}), 2000)).toEqual(structure);
});

// SYNC-585.1: a snapshot that holds accounts

const always = (type: string, id: string, values: object) => ({
  type,
  id,
  units: unitsAt(values, CREATED),
  created: CREATED,
  seeded: true,
});

const GROUP = { name: 'Brisbane' };
const NONE = { name: 'Uncategorized', color: '#757575', archived: false };

/** A snapshot of Brisbane whose group and only category hold these, and with these records. */
const snapshotOf = (group: object, none: object, ...records: unknown[]) => ({
  version: 1,
  eventVersion: 1,
  groupId: BRISBANE,
  sequence: 0,
  uncategorized: 'cat-none',
  records: [
    always('group', BRISBANE, group),
    always('category', 'cat-none', none),
    ...records,
  ],
});

const member = (values: object) => always('member', BLAKE_ID, values);

test.each<[string, unknown]>([
  ['a member with an account', member({ ...BLAKE, account: A })],
  ['a member whose account is null', member({ ...BLAKE, account: null })],
  ['a member with the account unit alone', member({ account: A })],
])('[SYNC-585.1] a snapshot may hold %s', (_name, record) => {
  const content = snapshotOf(GROUP, NONE, record);

  expect(checkSyncSnapshot(content)).toEqual({
    status: 'valid',
    snapshot: content,
  });
});

test.each<[string, unknown]>([
  [
    'an account that is an empty object',
    snapshotOf(GROUP, NONE, member({ ...BLAKE, account: {} })),
  ],
  [
    'a code in capitals',
    snapshotOf(
      GROUP,
      NONE,
      member({ ...BLAKE, account: { ...A, code: A.code.toUpperCase() } }),
    ),
  ],
  [
    'a time of 1.5',
    snapshotOf(
      GROUP,
      NONE,
      member({ ...BLAKE, account: { ...A, signedInAtMs: 1.5 } }),
    ),
  ],
  ['an account on the group', snapshotOf({ ...GROUP, account: A }, NONE)],
  ['an account on a category', snapshotOf(GROUP, { ...NONE, account: A })],
])('[SYNC-585.1] refuses a snapshot with %s', (_name, content) => {
  expect({
    valid: checkSyncSnapshot(
      snapshotOf(GROUP, NONE, member({ ...BLAKE, account: A })),
    ),
    invalid: checkSyncSnapshot(content),
  }).toEqual({
    valid: expect.objectContaining({ status: 'valid' }),
    invalid: { status: 'refused' },
  });
});

// SYNC-16.4: a member shows with or without the unit

test('[SYNC-16.4] a member shows with its two other units, and its values hold the account only once it has the unit', () => {
  const without = blake();
  const signedIn = merged([accountChange(at(2000), A)], without);
  const signedOut = merged([accountChange(at(3000), null)], signedIn);

  expect(syncRecordValues(without)).toEqual(BLAKE);
  expect(syncRecordValues(without)).not.toHaveProperty('account');
  expect(syncRecordValues(signedIn)).toEqual({ ...BLAKE, account: A });
  expect(syncRecordValues(signedOut)).toEqual({ ...BLAKE, account: null });
});

test('[SYNC-16.4] a member with only its account unit has nothing to show until its first event arrives', () => {
  const early = merged([accountChange(at(2000, 0, 'phone-b'), A)]);

  expect(early.units).toEqual({
    account: { value: A, stamp: at(2000, 0, 'phone-b') },
  });
  expect(syncRecordValues(early)).toBeUndefined();
  expect(syncRecordValues(merged([blakeCreated()], early))).toEqual({
    ...BLAKE,
    account: A,
  });
});

// SYNC-586.1: the account merges by itself

test('[SYNC-586.1] a rename, a removal and adding back leave the account and its stamp, whenever it arrives', () => {
  const signedIn = accountChange(at(2000), A);
  const others = [
    unitsEvent('member', BLAKE_ID, at(3000, 0, 'phone-b'), {
      name: 'Blake Lee',
    }),
    unitsEvent('member', BLAKE_ID, at(4000, 0, 'phone-b'), { removed: true }),
    unitsEvent('member', BLAKE_ID, at(5000, 0, 'phone-b'), { removed: false }),
  ];

  for (const order of [
    [signedIn, ...others],
    [...others, signedIn],
  ]) {
    const result = merged(order, blake());

    expect(unit(result, 'account')).toEqual({ value: A, stamp: at(2000) });
    expect(unit(result, 'name')).toEqual({
      value: 'Blake Lee',
      stamp: at(3000, 0, 'phone-b'),
    });
    expect(unit(result, 'removed')).toEqual({
      value: false,
      stamp: at(5000, 0, 'phone-b'),
    });
  }
});

test('[SYNC-586.1] the account with the later stamp stays, in either order, though its sign-in was earlier', () => {
  const earlier = accountChange(at(2000), B);
  const later = accountChange(at(3000, 0, 'phone-b'), A);
  expect(A.signedInAtMs).toBeLessThan(B.signedInAtMs);

  for (const order of bothOrders(earlier, later)) {
    expect(unit(merged(order, blake()), 'account')).toEqual({
      value: A,
      stamp: at(3000, 0, 'phone-b'),
    });
  }
});

test.each<[string, unknown, unknown]>([
  ['a later none replaces an earlier account', A, null],
  ['a later account replaces an earlier none', null, A],
])('[SYNC-586.1] %s, in either order', (_name, earlier, later) => {
  const first = accountChange(at(2000), earlier);
  const second = accountChange(at(3000, 0, 'phone-b'), later);

  for (const order of bothOrders(first, second)) {
    expect(unit(merged(order, blake()), 'account')).toEqual({
      value: later,
      stamp: at(3000, 0, 'phone-b'),
    });
  }
});

test('[SYNC-586.1] a change of the account gives a member the unit and leaves the other units and their stamps', () => {
  const before = blake();
  const after = merged([accountChange(at(2000, 0, 'phone-b'), A)], before);

  expect(unit(before, 'account')).toBeUndefined();
  expect(after.units).toEqual({
    ...unitsAt(BLAKE, CREATED),
    account: { value: A, stamp: at(2000, 0, 'phone-b') },
  });
});

test('[SYNC-586.1] a snapshot merges the account by its stamp, and a side without the unit takes the other side’s', () => {
  const earlier = blakeWithAccountAt(at(2000), B);
  const later = blakeWithAccountAt(at(3000, 0, 'phone-b'), A);

  for (const [held, incoming] of bothOrders(earlier, later)) {
    expect(absorbedAccount(held as SyncRecord, incoming as SyncRecord)).toEqual(
      { value: A, stamp: at(3000, 0, 'phone-b') },
    );
  }
  for (const [held, incoming] of bothOrders(earlier, blake())) {
    expect(absorbedAccount(held as SyncRecord, incoming as SyncRecord)).toEqual(
      { value: B, stamp: at(2000) },
    );
  }
});

// SYNC-587.1: two accounts at one stamp

const LATER_SIGN_IN = { ...A, signedInAtMs: A.signedInAtMs + 1 };

/** Two values at one stamp, and the one that stays. */
const TIES: [string, unknown, unknown, unknown][] = [
  ['an account over none', A, null, A],
  ['the greater code, though its sign-in was earlier', B, A, A],
  ['the later sign-in to the same account', A, LATER_SIGN_IN, LATER_SIGN_IN],
];

test.each(TIES)(
  '[SYNC-587.1] keeps %s when two events have the same stamp, in either order',
  (_name, one, other, kept) => {
    for (const order of bothOrders(
      accountChange(at(2000), one),
      accountChange(at(2000), other),
    )) {
      expect(unit(merged(order, blake()), 'account')).toEqual({
        value: kept,
        stamp: at(2000),
      });
    }
  },
);

test.each(TIES)(
  '[SYNC-587.1] keeps %s when a snapshot has the same stamp, whichever side it is on',
  (_name, one, other, kept) => {
    for (const [held, incoming] of bothOrders(
      blakeWithAccountAt(at(2000), one),
      blakeWithAccountAt(at(2000), other),
    )) {
      expect(
        absorbedAccount(held as SyncRecord, incoming as SyncRecord),
      ).toEqual({ value: kept, stamp: at(2000) });
    }
  },
);

test('[SYNC-586.1] [SYNC-587.1] the same changes in any order, repeated or not, leave the same member', () => {
  const changes = [
    blakeCreated(),
    accountChange(at(2000), B),
    accountChange(at(3000), null),
    accountChange(at(3000), A),
    accountChange(at(3000), LATER_SIGN_IN),
    accountChange(at(3000), B),
    unitsEvent('member', BLAKE_ID, at(3000), { name: 'Blake Lee' }),
  ];
  const random = seeded(585);
  for (let round = 0; round < 200; round += 1) {
    const result = merged(shuffledWithRepeats(changes, random));

    expect(syncRecordValues(result)).toEqual({
      name: 'Blake Lee',
      removed: false,
      account: LATER_SIGN_IN,
    });
    expect(unit(result, 'account')?.stamp).toEqual(at(3000));
  }
});
