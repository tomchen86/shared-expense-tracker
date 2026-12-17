import { checkSyncSnapshot, type SyncStamp } from '../../src';
import {
  BLAKE_ID,
  BRISBANE,
  CASEY_ID,
  CREATED,
  DINNER,
  DINNER_MONEY,
  FUEL_CATEGORY,
  ITEMS,
  REPAID,
  REPAYMENT,
  STARBUCKS,
  at,
  change,
  dinnerCreated,
  judge,
  refused,
  split,
  storeChange,
  unitsAt,
  unitsEvent,
  USER_B,
} from './sync-fixtures';

// Two rules of the event format that every phone judges alike (issues #390 and #372,
// ADR-0066). A group's and a member's record ID is a lowercase version-4 UUID, and so are
// the member ID and the user ID a roster entry represents, so no phone stores a group, a
// member or a user ID in another form, and its own export imports again (BACKUP-50.1). A text a person typed holds no control character and no unpaired
// surrogate, except a line feed and a tab in a note: on iOS, text is stored up to its
// first NUL, so `Din` + NUL + `ner` was stored as `Din` there and whole on Android.

const VALID = (content: unknown) => ({ status: 'valid', event: content });

const NUL = '\u0000';
const LF = '\n';
const TAB = '\t';
const CR = '\r';
const DEL = '\u007f';
const NEL = '\u0085';
/** An unpaired high surrogate, and an unpaired low one. */
const HIGH = '\ud800';
const LOW = '\udc00';

const BLAKE = { name: 'Blake', removed: false };

/** A member's first event under the record ID given. */
const memberAs = (id: string) => unitsEvent('member', id, CREATED, BLAKE);

/** The group's first event under the record ID given. */
const groupAs = (id: string) =>
  unitsEvent('group', id, CREATED, { name: 'Brisbane' });

/** Dinner's first event with one unit holding something else. */
const dinnerWith = (unit: string, value: unknown) => {
  const created = dinnerCreated();
  return { ...created, units: { ...created.units, [unit]: { value } } };
};

/** A box public key, as SHARING-136.1's scenario has it. */
const BOX_KEY =
  'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75';

// SYNC-467.1: the record ID of a group and of a member

test.each<[string, string]>([
  ['a name', 'blake'],
  ['the first and the last visible character', '!~'],
  ['a UUID in capitals', '3F2C1D4E-5A6B-4C7D-8E9F-0A1B2C3D4E5F'],
  ['a version-1 UUID', '3f2c1d4e-5a6b-1c7d-8e9f-0a1b2c3d4e5f'],
  ['a UUID of another variant', '3f2c1d4e-5a6b-4c7d-ce9f-0a1b2c3d4e5f'],
  [
    'a UUID whose fourth part starts with 7',
    '3f2c1d4e-5a6b-4c7d-7e9f-0a1b2c3d4e5f',
  ],
  ['a UUID without hyphens', '3f2c1d4e5a6b4c7d8e9f0a1b2c3d4e5f'],
  ['a UUID and then a line feed', `${BLAKE_ID}\n`],
  ['an x and then a UUID', `x${BLAKE_ID}`],
  ['a UUID without its last character', BLAKE_ID.slice(0, -1)],
  ['a UUID in braces', `{${BLAKE_ID}}`],
])(
  "[SYNC-467.1] refuses for its structure a member's first event whose record ID is %s",
  (_case, id) => {
    expect(judge(memberAs(id))).toEqual(refused('structure'));
  },
);

test.each<[string, string]>([
  ['a name', 'brisbane'],
  ['the first and the last visible character', '!~'],
  ['a UUID in capitals', BRISBANE.toUpperCase()],
])(
  "[SYNC-467.1] refuses for its structure the group's first event, and its renaming, whose record ID is %s",
  (_case, id) => {
    expect(judge(groupAs(id))).toEqual(refused('structure'));
    expect(
      judge(change('group', id, at(2000), { name: 'Brissie' }, CREATED)),
    ).toEqual(refused('structure'));
  },
);

test('[SYNC-467.1] refuses for its structure a later event of a member whose record ID is a name', () => {
  expect(
    judge(change('member', 'blake', at(2000), { removed: true }, CREATED)),
  ).toEqual(refused('structure'));
  expect(
    judge(change('member', 'blake', at(2000), { name: 'Blake K.' }, CREATED)),
  ).toEqual(refused('structure'));
});

test.each<[string, unknown]>([
  ["a member's first event", memberAs(BLAKE_ID)],
  [
    'a member removed',
    change('member', BLAKE_ID, at(2000), { removed: true }, CREATED),
  ],
  ["the group's first event", groupAs(BRISBANE)],
  [
    'the group renamed',
    change('group', BRISBANE, at(2000), { name: 'Brissie' }, CREATED),
  ],
  [
    'a member whose fourth part starts with 9',
    memberAs('3f2c1d4e-5a6b-4c7d-9e9f-0a1b2c3d4e5f'),
  ],
  [
    'a member whose fourth part starts with a',
    memberAs('3f2c1d4e-5a6b-4c7d-ae9f-0a1b2c3d4e5f'),
  ],
  [
    'a member whose fourth part starts with b',
    memberAs('3f2c1d4e-5a6b-4c7d-be9f-0a1b2c3d4e5f'),
  ],
])(
  '[SYNC-467.1] accepts %s under a lowercase version-4 UUID',
  (_case, content) => {
    expect(judge(content)).toEqual(VALID(content));
  },
);

test.each<[string, unknown]>([
  [
    "Dinner under the ID dinner, paid by casey, with Blake's share under ~blake!",
    dinnerWith('money', {
      ...DINNER_MONEY,
      shares: DINNER_MONEY.shares.map((share) =>
        share.participant === 'blake'
          ? { ...share, participant: '~blake!' }
          : share,
      ),
    }),
  ],
  [
    'a category under the ID cat-fuel',
    change('category', 'cat-fuel', CREATED, FUEL_CATEGORY),
  ],
  [
    'a repayment paid by blake to casey',
    unitsEvent('repayment', 'payback', REPAID, REPAYMENT),
  ],
])(
  '[SYNC-467.1] [SYNC-451.1] still accepts %s: only a group and a member record, and what a roster entry represents, need a UUID',
  (_case, content) => {
    expect(judge(content)).toEqual(VALID(content));
  },
);

// SYNC-467.1: the member ID and the user ID a roster entry represents

/** What a roster entry represents: Blake, used by the user USER_B, unless `changes` says otherwise. */
const represents = (changes: object = {}) => ({
  memberId: BLAKE_ID,
  userId: USER_B,
  boxKey: BOX_KEY,
  ...changes,
});

/** The roster entry phone-b's first event, and a later change to it, representing `member`. */
const rosterEvents = (member: unknown) => [
  unitsEvent('device', 'phone-b', CREATED, { member }),
  unitsEvent('device', 'phone-b', at(2000), { member }, CREATED),
];

test.each<[string, object]>([
  ['the member ID blake', { memberId: 'blake' }],
  ['the user ID user-b', { userId: 'user-b' }],
  ['a member ID in capitals', { memberId: BLAKE_ID.toUpperCase() }],
  ['a version-1 user ID', { userId: 'a5e70000-0000-1000-8000-00000000000b' }],
  [
    'a user ID whose fourth part starts with 7',
    { userId: 'a5e70000-0000-4000-7000-00000000000b' },
  ],
  ['the first and the last visible character as its user ID', { userId: '!~' }],
])(
  "[SYNC-467.1] refuses for its structure a roster entry's first event, and a change to it, that represents %s",
  (_case, changes) => {
    for (const content of rosterEvents(represents(changes))) {
      expect(judge(content)).toEqual(refused('structure'));
    }
  },
);

test.each<[string, unknown]>([
  [
    "Blake's member ID and a user ID, both lowercase version-4 UUIDs",
    represents(),
  ],
  [
    "Casey's member ID, which this test's phone need not have",
    represents({ memberId: CASEY_ID }),
  ],
  ['nobody', null],
])(
  "[SYNC-467.1] [SYNC-250.2] accepts a roster entry's first event, and a change to it, that represents %s",
  (_case, member) => {
    for (const content of rosterEvents(member)) {
      expect(judge(content)).toEqual(VALID(content));
    }
  },
);

test('[SYNC-467.1] [SYNC-10.2] gives structure as the reason before the device and the clock', () => {
  const received = 1_700_000_000_000;
  const late = {
    ...memberAs('blake'),
    stamp: at(received + 3_600_000, 0, 'phone-b'),
  };

  expect(judge(late, received, 'phone-b')).toEqual(refused('structure'));
  expect(judge(late, received, 'phone-c')).toEqual(refused('structure'));
  // The same event under a UUID is refused for the other two.
  const named = { ...late, id: BLAKE_ID };
  expect(judge(named, received, 'phone-c')).toEqual(refused('device'));
  expect(judge(named, received, 'phone-b')).toEqual(refused('clock'));
});

// SYNC-468.1: the texts of an event

test.each<[string, string]>([
  ['NUL in its middle', `Din${NUL}ner`],
  ['a line feed', `Dinner${LF}`],
  ['a tab', `Dinner${TAB}`],
  ['a carriage return', `Dinner${CR}`],
  ['U+001F', 'Dinner\u001f'],
  ['DEL', `Dinner${DEL}`],
  ['U+0080', 'Dinner\u0080'],
  ['U+0085', `Dinner${NEL}`],
  ['U+009F', 'Dinner\u009f'],
  ['an unpaired high surrogate at its end', `Dinner${HIGH}`],
  ['an unpaired low surrogate at its start', `${LOW}Dinner`],
  ['two surrogates the wrong way round', 'Dinner\ude00\ud83d'],
])(
  '[SYNC-468.1] refuses for its structure an expense whose title holds %s',
  (_case, title) => {
    expect(judge(dinnerWith('title', title))).toEqual(refused('structure'));
  },
);

test.each<[string, string]>([
  ['two lines and a tab', `Window seat${LF}Row 12${TAB}A`],
  ['only a line feed', LF],
  ['only a tab', TAB],
])('[SYNC-468.1] accepts a note of %s', (_case, note) => {
  const content = dinnerWith('note', note);

  expect(judge(content)).toEqual(VALID(content));
});

test.each<[string, string]>([
  ['a carriage return before its line feed', `Window${CR}${LF}seat`],
  ['NUL', `Window${NUL}seat`],
  ['a vertical tab', 'Window\u000bseat'],
  ['a form feed', 'Window\u000cseat'],
  ['ESC', 'Window\u001bseat'],
  ['DEL', `Window${DEL}seat`],
  ['U+0085', `Window${NEL}seat`],
  ['an unpaired surrogate', `Window seat${HIGH}`],
])(
  '[SYNC-468.1] refuses for its structure an expense whose note holds %s',
  (_case, note) => {
    expect(judge(dinnerWith('note', note))).toEqual(refused('structure'));
  },
);

test.each<[string, unknown]>([
  [
    'the category name saved with it holds NUL',
    dinnerWith('category', { ...DINNER.category, name: `Food${NUL}` }),
  ],
  [
    "the first row of its split has a name with a line feed, which only a note's text may hold",
    dinnerWith(
      'money',
      split({
        ...ITEMS,
        rows: [{ ...ITEMS.rows[0], name: `Wine${LF}` }, ITEMS.rows[1]],
      }),
    ),
  ],
  [
    "its store's name holds NUL",
    dinnerWith('store', { ...STARBUCKS, name: `Star${NUL}bucks` }),
  ],
  [
    "its store's address is two lines",
    dinnerWith('store', {
      ...STARBUCKS,
      address: `No. 7, Section 5${LF}Xinyi Road`,
    }),
  ],
  [
    "its store's address holds a tab",
    dinnerWith('store', { ...STARBUCKS, address: `No. 7${TAB}Xinyi Road` }),
  ],
])(
  '[SYNC-468.1] refuses for its structure an expense when %s',
  (_case, content) => {
    expect(judge(content)).toEqual(refused('structure'));
  },
);

test.each<[string, unknown]>([
  [
    "a category's first event whose name holds a tab",
    change('category', 'cat-fuel', CREATED, {
      ...FUEL_CATEGORY,
      name: `Fu${TAB}el`,
    }),
  ],
  [
    'the renaming of the group to a name with NUL',
    change('group', BRISBANE, at(2000), { name: `Bris${NUL}bane` }, CREATED),
  ],
  [
    "a member's first event whose name ends with a line feed",
    unitsEvent('member', BLAKE_ID, CREATED, { ...BLAKE, name: `Blake${LF}` }),
  ],
  [
    'the renaming of a member to a name with U+0085',
    change('member', BLAKE_ID, at(2000), { name: `Blake${NEL}` }, CREATED),
  ],
])('[SYNC-468.1] refuses for its structure %s', (_case, content) => {
  expect(judge(content)).toEqual(refused('structure'));
});

test.each<[string, unknown]>([
  [
    'only the title, to one with NUL',
    change('expense', 'dinner', at(2000), { title: `Supper${NUL}` }, CREATED),
  ],
  [
    'only the note, to one with a carriage return',
    change('expense', 'dinner', at(2000), { note: `late${CR}` }, CREATED),
  ],
  [
    'only the store, to one whose name holds DEL',
    storeChange(at(2000), { ...STARBUCKS, name: `Starbucks${DEL}` }, CREATED),
  ],
])(
  '[SYNC-468.1] refuses for its structure an event that changes %s',
  (_case, content) => {
    expect(judge(content)).toEqual(refused('structure'));
  },
);

test.each<[string, unknown]>([
  ['a title of Chinese and an emoji', dinnerWith('title', '晚餐 🍜')],
  [
    'a title of emoji joined by U+200D',
    dinnerWith('title', '👨\u200d👩\u200d👧'),
  ],
  ['a title with a line separator', dinnerWith('title', 'Din\u2028ner')],
  ['a title with a paragraph separator', dinnerWith('title', 'Din\u2029ner')],
  [
    'a title with a no-break space, a direction mark, U+FEFF and U+FFFD',
    dinnerWith('title', 'Din\u00a0ner\u200e\ufeff\ufffd'),
  ],
  [
    'a title of the last visible ASCII character and the first one after the controls',
    dinnerWith('title', '~\u00a0'),
  ],
  [
    'a member named Zoë',
    unitsEvent('member', BLAKE_ID, CREATED, { ...BLAKE, name: 'Zoë' }),
  ],
  [
    'a category whose name is one space',
    change('category', 'cat-fuel', CREATED, { ...FUEL_CATEGORY, name: ' ' }),
  ],
])('[SYNC-468.1] accepts %s', (_case, content) => {
  expect(judge(content)).toEqual(VALID(content));
});

test('[SYNC-468.1] [SYNC-10.2] gives structure as the reason before the device and the clock', () => {
  const received = 1_700_000_000_000;
  const late = {
    ...dinnerWith('title', `Din${NUL}ner`),
    stamp: at(received + 3_600_000, 0, 'phone-b'),
  };

  expect(judge(late, received, 'phone-b')).toEqual(refused('structure'));
  expect(judge(late, received, 'phone-c')).toEqual(refused('structure'));
  // The same event with a title of letters is refused for the other two.
  const titled = { ...late, units: { ...late.units, title: { value: 'Din' } } };
  expect(judge(titled, received, 'phone-c')).toEqual(refused('device'));
  expect(judge(titled, received, 'phone-b')).toEqual(refused('clock'));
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

/**
 * A snapshot that can be imported: the group, its Uncategorized, a category Fuel, the
 * member Blake, Dinner, and Taxi with only its title, under the IDs and texts given.
 */
function snapshot(
  given: {
    groupId?: string;
    blake?: string;
    groupName?: string;
    blakeName?: string;
    fuelName?: string;
    dinner?: object;
    taxiTitle?: string;
    /** What a roster entry phone-b represents, when the snapshot has one. */
    roster?: object;
  } = {},
): Record<string, unknown> {
  const {
    groupId = BRISBANE,
    blake = BLAKE_ID,
    groupName = 'Brisbane',
    blakeName = 'Blake',
    fuelName = 'Fuel',
    dinner = DINNER,
    taxiTitle = 'Taxi',
    roster,
  } = given;
  return {
    version: 1,
    eventVersion: 1,
    defaultCategoryIds: [],
    groupId,
    sequence: 0,
    uncategorized: 'cat-none',
    records: [
      whole('group', groupId, { name: groupName }),
      whole('category', 'cat-none', UNCATEGORIZED),
      whole('category', 'cat-fuel', { ...FUEL_CATEGORY, name: fuelName }),
      whole('member', blake, { name: blakeName, removed: false }),
      whole('expense', 'dinner', dinner),
      {
        type: 'expense',
        id: 'taxi',
        units: { title: { value: taxiTitle, stamp: at(2000) } },
        created: at(2000),
        seeded: false,
      },
      ...(roster ? [whole('device', 'phone-b', { member: roster })] : []),
    ],
  };
}

test.each<[string, Record<string, unknown>]>([
  ['a member record under a name', snapshot({ blake: 'blake' })],
  [
    'a member record under the first and the last visible character',
    snapshot({ blake: '!~' }),
  ],
  [
    'a group ID and a group record that are a name',
    snapshot({ groupId: 'brisbane' }),
  ],
  [
    'a group ID and a group record that are a UUID in capitals',
    snapshot({ groupId: BRISBANE.toUpperCase() }),
  ],
  [
    'a roster entry that represents the member ID blake',
    snapshot({ roster: represents({ memberId: 'blake' }) }),
  ],
  [
    'a roster entry that represents the user ID user-b',
    snapshot({ roster: represents({ userId: 'user-b' }) }),
  ],
])(
  '[SYNC-467.1] [SYNC-98.8] cannot import a snapshot with %s',
  (_case, content) => {
    expect(checkSyncSnapshot(content)).toEqual({ status: 'refused' });
  },
);

test('[SYNC-467.1] [SYNC-98.8] can import a snapshot whose group and member records are under UUIDs, and whose roster entry represents UUIDs, also when a share names ~blake!', () => {
  const content = snapshot({
    roster: represents(),
    dinner: {
      ...DINNER,
      money: {
        ...DINNER_MONEY,
        shares: DINNER_MONEY.shares.map((share) =>
          share.participant === 'blake'
            ? { ...share, participant: '~blake!' }
            : share,
        ),
      },
    },
  });

  expect(checkSyncSnapshot(content)).toEqual({
    status: 'valid',
    snapshot: content,
  });
});

test.each<[string, Record<string, unknown>]>([
  [
    "Dinner's title with NUL",
    snapshot({ dinner: { ...DINNER, title: `Din${NUL}ner` } }),
  ],
  [
    "Dinner's note with a carriage return",
    snapshot({ dinner: { ...DINNER, note: `Window${CR}${LF}seat` } }),
  ],
  [
    "a member's name that ends with a line feed",
    snapshot({ blakeName: `Blake${LF}` }),
  ],
  ["the group's name with U+0085", snapshot({ groupName: `Bris${NEL}bane` })],
  ["a category's name with a tab", snapshot({ fuelName: `Fu${TAB}el` })],
  [
    'an unpaired surrogate in the title of an expense that has only its title',
    snapshot({ taxiTitle: `Taxi${HIGH}` }),
  ],
])(
  '[SYNC-468.1] [SYNC-98.8] cannot import a snapshot with %s',
  (_case, content) => {
    expect(checkSyncSnapshot(content)).toEqual({ status: 'refused' });
  },
);

test('[SYNC-468.1] [SYNC-98.8] can import a snapshot in which a note is two lines', () => {
  const content = snapshot({
    dinner: { ...DINNER, note: `Window seat${LF}Row 12` },
  });

  expect(checkSyncSnapshot(content)).toEqual({
    status: 'valid',
    snapshot: content,
  });
});
