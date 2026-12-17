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
  unit,
  unitsAt,
  unitsEvent,
} from './sync-fixtures';

// A category's icon is its fourth unit (ADR-0067): a text, which is the emoji a member chose,
// or null for no chosen icon. A category may never have the unit. These tests judge events
// that hold it and merge them, as events and through snapshots, with no phone and no server.

// Each emoji as the characters CATEGORIES-64.1 writes, with the U+FE0F written there.
const FUEL = '⛽️';
const FUEL_BARE = '⛽';
const CAR = '\u{1F697}';
const GAME = '\u{1F3AE}';
const HOTEL = '\u{1F3E8}';
/** An emoji the app does not offer. */
const TREX = '\u{1F996}';
/** A fullwidth tilde: one UTF-16 code unit, above every surrogate, with a code point below every emoji's here. */
const TILDE = '\uFF5E';
/** Three emoji joined by zero-width joiners. */
const FAMILY = '\u{1F468}‍\u{1F469}‍\u{1F467}';

const structure = refused('structure');

/** The first event of the category the spec's scenarios call Fuel, which holds no icon. */
const fuelCreated = () =>
  unitsEvent('category', 'cat-fuel', CREATED, FUEL_CATEGORY);

/** Fuel's first event, with an icon too. */
const fuelCreatedWith = (icon: unknown) =>
  unitsEvent('category', 'cat-fuel', CREATED, { ...FUEL_CATEGORY, icon });

/** An event that changes Fuel's icon and nothing else. */
const iconChange = (stamp: SyncStamp, icon: unknown, base?: SyncStamp) =>
  unitsEvent('category', 'cat-fuel', stamp, { icon }, base);

/** Fuel after its first event. */
const fuel = () => merged([fuelCreated()]);

/** Fuel after an event that sets its icon at `stamp`. */
const fuelWithIconAt = (stamp: SyncStamp, icon: unknown) =>
  merged([iconChange(stamp, icon)], fuel());

/** A merged record as a snapshot holds it. */
const inSnapshot = (record: SyncRecord): SyncSnapshotRecord => ({
  ...record,
  created: CREATED,
  seeded: false,
});

/** The icon unit left by merging a snapshot's Fuel into the phone's. */
const absorbedIcon = (held: SyncRecord, incoming: SyncRecord) =>
  unit(
    mergeSyncSnapshotRecord({
      held: inSnapshot(held),
      incoming: inSnapshot(incoming),
    }).record,
    'icon',
  );

// SYNC-6.2: a category's units

test('[SYNC-6.2] a category may hold its icon beside its name, color and archived mark, in its first event or in an event of its own', () => {
  for (const content of [fuelCreatedWith(FUEL), iconChange(at(2000), FUEL)]) {
    expect(judge(content)).toEqual({ status: 'valid', event: content });
  }
});

test('[SYNC-6.2] a group and a member have no icon unit', () => {
  expect(judge(iconChange(at(2000), FUEL))).toMatchObject({ status: 'valid' });

  expect(
    judge(
      unitsEvent('group', BRISBANE, at(2000), { name: 'Brissie', icon: FUEL }),
    ),
  ).toEqual(structure);
  expect(
    judge(
      unitsEvent('member', BLAKE_ID, CREATED, {
        name: 'Blake',
        removed: false,
        icon: FUEL,
      }),
    ),
  ).toEqual(structure);
});

// SYNC-469.1: the icon unit's value

test.each<[string, unknown]>([
  ['an emoji the app offers', FUEL],
  ['no chosen icon', null],
  ['an emoji the app does not offer', TREX],
  ['a text that is no emoji', 'abc'],
  ['one space', ' '],
  ['an emoji without its U+FE0F', FUEL_BARE],
  ['emoji joined by zero-width joiners', FAMILY],
  ['a hundred emoji', GAME.repeat(100)],
])('[SYNC-469.1] accepts an icon that is %s', (_name, icon) => {
  const alone = iconChange(at(2000), icon);
  const based = iconChange(at(2000), icon, CREATED);
  const first = fuelCreatedWith(icon);

  expect(judge(alone)).toEqual({ status: 'valid', event: alone });
  expect(judge(based)).toEqual({ status: 'valid', event: based });
  expect(judge(first)).toEqual({ status: 'valid', event: first });
  // Also once another phone has uploaded it.
  expect(judge(alone, 2000)).toEqual({ status: 'valid', event: alone });
});

test.each<[string, unknown]>([
  ['an empty text', ''],
  ['the number 7', 7],
  ['true', true],
  ['a list of one emoji', [FUEL]],
  ['an object with an emoji in it', { emoji: FUEL }],
  ['an emoji followed by NUL', `${FUEL}\u0000`],
  ['an emoji followed by a line feed', `${FUEL}\n`],
  ['an emoji followed by a tab', `${FUEL}\t`],
  ['an emoji followed by DEL', `${FUEL}\u007F`],
  ['an emoji followed by U+0085', `${FUEL}\u0085`],
  ['an unpaired high surrogate', '\uD83C'],
  ['an emoji followed by an unpaired low surrogate', `${GAME}\uDC00`],
])(
  '[SYNC-469.1] refuses an icon that is %s for its structure',
  (_name, icon) => {
    expect(judge(iconChange(at(2000), FUEL))).toMatchObject({
      status: 'valid',
    });

    expect(judge(iconChange(at(2000), icon))).toEqual(structure);
    expect(judge(iconChange(at(2000), icon, CREATED))).toEqual(structure);
    expect(judge(fuelCreatedWith(icon))).toEqual(structure);
  },
);

test('[SYNC-469.1] refuses an icon for its structure before the uploading device and the clock are looked at', () => {
  // A valid icon from another device, or stamped an hour ahead, is refused for those.
  expect(judge(iconChange(at(2000), FUEL), 2000, 'phone-b')).toEqual(
    refused('device'),
  );
  expect(judge(iconChange(at(3_602_000), FUEL), 2000)).toEqual(
    refused('clock'),
  );

  expect(judge(iconChange(at(2000), ''), 2000, 'phone-b')).toEqual(structure);
  expect(judge(iconChange(at(3_602_000), ''), 2000)).toEqual(structure);
});

// SYNC-469.1: a snapshot that holds icons

const always = (type: string, id: string, values: object) => ({
  type,
  id,
  units: unitsAt(values, CREATED),
  created: CREATED,
  seeded: true,
});

/** A snapshot of Brisbane that also holds these records. */
const snapshotWith = (...records: unknown[]) => ({
  version: 1,
  eventVersion: 1,
  defaultCategoryIds: [],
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
    ...records,
  ],
});

const HOTELS = { name: 'Hotels', color: '#00ACC1', archived: false };

test.each<[string, unknown]>([
  [
    'a category with its icon',
    always('category', 'cat-hotels', { ...HOTELS, icon: HOTEL }),
  ],
  [
    'a category whose icon is none',
    always('category', 'cat-hotels', { ...HOTELS, icon: null }),
  ],
  [
    'a category with an icon the app does not offer',
    always('category', 'cat-hotels', { ...HOTELS, icon: TREX }),
  ],
  [
    'a category with its icon unit alone',
    always('category', 'cat-hotels', { icon: HOTEL }),
  ],
])('[SYNC-469.1] [SYNC-98.8] a snapshot may hold %s', (_name, record) => {
  const content = snapshotWith(record);

  expect(checkSyncSnapshot(content)).toEqual({
    status: 'valid',
    snapshot: content,
  });
});

test.each<[string, unknown]>([
  [
    'an icon that is an empty text',
    always('category', 'cat-hotels', { ...HOTELS, icon: '' }),
  ],
  [
    'an icon that is the number 7',
    always('category', 'cat-hotels', { ...HOTELS, icon: 7 }),
  ],
  [
    'an icon followed by NUL',
    always('category', 'cat-hotels', { ...HOTELS, icon: `${HOTEL}\u0000` }),
  ],
  [
    'an icon that is an unpaired surrogate',
    always('category', 'cat-hotels', { ...HOTELS, icon: '\uD83C' }),
  ],
  [
    'an icon on the group',
    always('group', BRISBANE, { name: 'B', icon: FUEL }),
  ],
  [
    'an icon on a member',
    always('member', BLAKE_ID, { name: 'Blake', removed: false, icon: FUEL }),
  ],
])('[SYNC-469.1] [SYNC-98.8] refuses a snapshot with %s', (name, record) => {
  // The group's own record is replaced, not added a second time.
  const content = snapshotWith(record);
  if (name === 'an icon on the group') content.records.shift();
  expect({
    valid: checkSyncSnapshot(
      snapshotWith(
        always('category', 'cat-hotels', { ...HOTELS, icon: HOTEL }),
      ),
    ),
    invalid: checkSyncSnapshot(content),
  }).toEqual({
    valid: expect.objectContaining({ status: 'valid' }),
    invalid: { status: 'refused' },
  });
});

// SYNC-16.3: a category shows with or without the unit

test('[SYNC-16.3] a category shows with its three other units, and its values hold the icon only once it has the unit', () => {
  const without = fuel();
  const withIcon = merged([iconChange(at(2000), FUEL)], without);
  const undone = merged([iconChange(at(3000), null)], withIcon);

  expect(syncRecordValues(without)).toEqual(FUEL_CATEGORY);
  expect(syncRecordValues(without)).not.toHaveProperty('icon');
  expect(syncRecordValues(withIcon)).toEqual({ ...FUEL_CATEGORY, icon: FUEL });
  expect(syncRecordValues(undone)).toEqual({ ...FUEL_CATEGORY, icon: null });
});

test('[SYNC-16.3] a category with only its icon unit has nothing to show until its first event arrives', () => {
  const early = merged([iconChange(at(2000, 0, 'phone-b'), FUEL)]);

  expect(early.units).toEqual({
    icon: { value: FUEL, stamp: at(2000, 0, 'phone-b') },
  });
  expect(syncRecordValues(early)).toBeUndefined();
  expect(syncRecordValues(merged([fuelCreated()], early))).toEqual({
    ...FUEL_CATEGORY,
    icon: FUEL,
  });
});

// SYNC-470.1: the icon merges by itself

test('[SYNC-470.1] a later rename by a phone that knows no icon leaves the icon and its stamp, in either order', () => {
  const chosen = iconChange(at(2000), FUEL);
  const renamed = unitsEvent('category', 'cat-fuel', at(3000, 0, 'phone-b'), {
    name: 'Petrol',
  });

  for (const order of bothOrders(chosen, renamed)) {
    const result = merged(order, fuel());

    expect(unit(result, 'name')).toEqual({
      value: 'Petrol',
      stamp: at(3000, 0, 'phone-b'),
    });
    expect(unit(result, 'icon')).toEqual({ value: FUEL, stamp: at(2000) });
    expect(syncRecordValues(result)).toEqual({
      ...FUEL_CATEGORY,
      name: 'Petrol',
      icon: FUEL,
    });
  }
});

test('[SYNC-470.1] a later recolor and a later archive leave the icon and its stamp', () => {
  const result = merged(
    [
      unitsEvent('category', 'cat-fuel', at(3000, 0, 'phone-b'), {
        color: '#43A047',
      }),
      unitsEvent('category', 'cat-fuel', at(4000, 0, 'phone-b'), {
        archived: true,
      }),
    ],
    fuelWithIconAt(at(2000), FUEL),
  );

  expect(unit(result, 'icon')).toEqual({ value: FUEL, stamp: at(2000) });
  expect(syncRecordValues(result)).toEqual({
    name: 'Fuel',
    color: '#43A047',
    archived: true,
    icon: FUEL,
  });
});

test('[SYNC-470.1] the icon with the later stamp stays, in either order', () => {
  const earlier = iconChange(at(2000), FUEL);
  const later = iconChange(at(3000, 0, 'phone-b'), CAR);

  for (const order of bothOrders(earlier, later)) {
    expect(unit(merged(order, fuel()), 'icon')).toEqual({
      value: CAR,
      stamp: at(3000, 0, 'phone-b'),
    });
  }
});

test.each<[string, unknown, unknown]>([
  ['a later none replaces an earlier icon', FUEL, null],
  ['a later icon replaces an earlier none', null, FUEL],
])('[SYNC-470.1] %s, in either order', (_name, earlier, later) => {
  const first = iconChange(at(2000), earlier);
  const second = iconChange(at(3000, 0, 'phone-b'), later);

  for (const order of bothOrders(first, second)) {
    expect(unit(merged(order, fuel()), 'icon')).toEqual({
      value: later,
      stamp: at(3000, 0, 'phone-b'),
    });
  }
});

test('[SYNC-470.1] a change of the icon gives a category the unit and leaves its other units and their stamps', () => {
  const before = fuel();
  const after = merged([iconChange(at(2000, 0, 'phone-b'), FUEL)], before);

  expect(unit(before, 'icon')).toBeUndefined();
  expect(after.units).toEqual({
    ...unitsAt(FUEL_CATEGORY, CREATED),
    icon: { value: FUEL, stamp: at(2000, 0, 'phone-b') },
  });
});

test('[SYNC-470.1] a category deleted for good stays deleted, with no icon', () => {
  const deletion = {
    version: 1,
    stamp: at(2000),
    type: 'category',
    id: 'cat-fuel',
    deleted: true,
  };
  const chosen = iconChange(at(3000, 0, 'phone-b'), FUEL);
  // The same event gives a category that is not deleted its icon.
  expect(unit(merged([chosen], fuel()), 'icon')).toEqual({
    value: FUEL,
    stamp: at(3000, 0, 'phone-b'),
  });

  for (const order of bothOrders(deletion, chosen)) {
    const result = merged(order, fuel());

    expect(result.deleted).toEqual(at(2000));
    expect(result.units).toEqual({});
    expect(syncRecordValues(result)).toBeUndefined();
  }
});

test('[SYNC-470.1] a snapshot merges the icon by its stamp, and a side without the unit takes the other side’s', () => {
  const earlier = fuelWithIconAt(at(2000), FUEL);
  const later = fuelWithIconAt(at(3000, 0, 'phone-b'), CAR);

  for (const [held, incoming] of bothOrders(earlier, later)) {
    expect(absorbedIcon(held as SyncRecord, incoming as SyncRecord)).toEqual({
      value: CAR,
      stamp: at(3000, 0, 'phone-b'),
    });
  }
  for (const [held, incoming] of bothOrders(earlier, fuel())) {
    expect(absorbedIcon(held as SyncRecord, incoming as SyncRecord)).toEqual({
      value: FUEL,
      stamp: at(2000),
    });
  }
});

// SYNC-471.1: two icons at one stamp

/** The icon left by two changes at one stamp, which must be the same in both orders. */
function tiedWinner(first: unknown, second: unknown) {
  const [one, other] = bothOrders(
    iconChange(at(2000), first),
    iconChange(at(2000), second),
  ).map((order) => unit(merged(order, fuel()), 'icon'));
  expect(one).toEqual(other);
  expect(one?.stamp).toEqual(at(2000));
  return one?.value;
}

test.each<[string, unknown, unknown]>([
  ['an icon over none', null, FUEL],
  ['the icon whose first code unit is larger', FUEL, CAR],
  [
    'the icon whose first code unit is larger, of two surrogate pairs',
    GAME,
    CAR,
  ],
  ['the longer of two that start alike', FUEL_BARE, FUEL],
  [
    'the text whose first UTF-16 code unit is larger, though its code point is smaller',
    CAR,
    TILDE,
  ],
])(
  '[SYNC-471.1] at one stamp the icon unit keeps %s',
  (_name, smaller, larger) => {
    expect(tiedWinner(smaller, larger)).toEqual(larger);
  },
);

test.each<[string, unknown, unknown]>([
  ['an icon over none', null, FUEL],
  ['the larger icon', FUEL, CAR],
])(
  '[SYNC-471.1] at one stamp a snapshot and the phone keep %s, whichever side holds it',
  (_name, smaller, larger) => {
    const one = fuelWithIconAt(at(2000), smaller);
    const other = fuelWithIconAt(at(2000), larger);

    for (const [held, incoming] of bothOrders(one, other)) {
      expect(absorbedIcon(held as SyncRecord, incoming as SyncRecord)).toEqual({
        value: larger,
        stamp: at(2000),
      });
    }
  },
);
