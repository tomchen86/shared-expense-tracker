import { randomUUID } from 'node:crypto';
import type { SyncSnapshot } from '@shared-expense/domain';
import {
  NOW,
  created,
  everythingIn,
  ledgerOf,
  refusals,
  stampOf,
  sync,
  trySync,
  twoPhones,
  uploadAs,
  type Phone,
  type Setup,
} from './sync-loop-app';
import {
  contentFor,
  endSnapshotWorld,
  newcomer,
  plant,
  sentSnapshot,
  startSnapshotWorld,
  takeSnapshot,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app): a group's and a
// member's record ID is a lowercase version-4 UUID, and a text a person typed holds no
// control character (issues #390 and #372, ADR-0066). The API holds only encrypted
// content, so it cannot refuse either; another phone, or a wrong one, can upload anything
// its key seals. Every phone refuses such an event or snapshot alike, so that none stores
// a member its own export could not bring back (BACKUP-50.1), or a text that iOS cuts at
// its first NUL and Android stores whole.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

const IMPORTED = { outcome: 'imported' };
const UNUSABLE = { outcome: 'unusable' };

const NUL = '\u0000';

/** Dinner on the phone. */
async function dinnerOn(phone: Phone) {
  const dinner = (await ledgerOf(phone)).expenses.find(
    (expense) => expense.title === 'Dinner',
  );
  if (!dinner) throw new Error('The phone has no Dinner');
  return dinner;
}

/** What the refusals a phone recorded say, in the order it recorded them. */
const recorded = async (phone: Phone) =>
  (await refusals(phone)).map(({ id, reason }) => ({ id, reason }));

const forStructure = (eventIds: string[]) =>
  eventIds.map((id) => ({ id, reason: 'structure' }));

const memberNames = async (phone: Phone) =>
  (await ledgerOf(phone)).members.map(({ name }) => name).sort();

test('[SYNC-467.1] [SYNC-31.2] refuses for its structure each event of a group or a member record whose ID is no lowercase version-4 UUID, stores no such member, and applies the events after them', async () => {
  const { a, b, key } = await twoPhones({ expenses: ['Dinner'] });
  await sync(a);
  const before = await ledgerOf(a);
  const stamp = (counter: number) => stampOf(b, NOW, counter);
  const member = async (id: string, name: string, counter: number) => ({
    version: 1,
    stamp: await stamp(counter),
    type: 'member',
    id,
    units: { name: { value: name }, removed: { value: false } },
  });
  const refused = [
    await member('dana', 'Dana', 0),
    await member(randomUUID().toUpperCase(), 'Dana', 1),
    {
      version: 1,
      stamp: await stamp(2),
      type: 'group',
      id: '!~',
      units: { name: { value: 'Hacked' } },
    },
  ];
  const erin = await member(randomUUID(), 'Erin', 3);
  const lunch = await created(b, 'Lunch', await stamp(4));
  const eventIds = await uploadAs(b, key, [...refused, erin, lunch]);

  expect(await trySync(a)).toBeUndefined();

  expect(await recorded(a)).toEqual(
    forStructure(eventIds.slice(0, refused.length)),
  );
  const after = await ledgerOf(a);
  expect(after.name).toBe(before.name);
  expect(await memberNames(a)).toEqual(
    [...before.members.map(({ name }) => name), 'Erin'].sort(),
  );
  expect(after.formerMembers).toEqual(before.formerMembers);
  expect(after.expenses.map(({ title }) => title).sort()).toEqual([
    'Dinner',
    'Lunch',
  ]);

  // The ledger syncs on: nothing is refused twice, and a later event is applied.
  const taxi = await created(b, 'Taxi', await stamp(5));
  await uploadAs(b, key, [taxi]);
  expect(await trySync(a)).toBeUndefined();
  expect(await refusals(a)).toHaveLength(refused.length);
  expect((await ledgerOf(a)).expenses.map(({ title }) => title).sort()).toEqual(
    ['Dinner', 'Lunch', 'Taxi'],
  );
});

test('[SYNC-468.1] [SYNC-31.2] refuses for its structure each event whose text holds a control character or an unpaired surrogate, leaves Dinner, the group and its members as they were, and applies a note of two lines', async () => {
  const { a, b, key } = await twoPhones({ expenses: ['Dinner'] });
  await sync(a);
  const before = await ledgerOf(a);
  const dinner = await dinnerOn(a);
  const stamp = (counter: number) => stampOf(b, NOW, counter);
  const expense = async (
    counter: number,
    units: { title?: string; note?: string },
  ) => {
    const event = await created(
      b,
      units.title ?? 'Hacked',
      await stamp(counter),
    );
    return units.note === undefined
      ? event
      : { ...event, units: { ...event.units, note: { value: units.note } } };
  };
  const refused = [
    await expense(0, { title: `Hack${NUL}ed` }),
    await expense(1, { title: 'Hacked\n' }),
    await expense(2, { note: 'Window\r\nseat' }),
    await expense(3, { title: 'Hacked\ud800' }),
    {
      version: 1,
      stamp: await stamp(4),
      type: 'member',
      id: randomUUID(),
      units: { name: { value: `Dana${NUL}` }, removed: { value: false } },
    },
    {
      version: 1,
      stamp: await stamp(5),
      type: 'expense',
      id: dinner.id,
      units: { title: { value: `Din${NUL}ner` } },
    },
    {
      version: 1,
      stamp: await stamp(6),
      type: 'group',
      id: a.brisbane,
      units: { name: { value: 'Bris\tbane' } },
    },
  ];
  const lunch = await expense(7, {
    title: 'Lunch',
    note: 'Window seat\nRow 12',
  });
  const eventIds = await uploadAs(b, key, [...refused, lunch]);

  // The sync ends well: no text makes the page fail as a whole.
  expect(await trySync(a)).toBeUndefined();

  expect(await recorded(a)).toEqual(
    forStructure(eventIds.slice(0, refused.length)),
  );
  const after = await ledgerOf(a);
  expect(after.name).toBe(before.name);
  expect(after.members).toEqual(before.members);
  expect(after.formerMembers).toEqual(before.formerMembers);
  expect(await dinnerOn(a)).toEqual(dinner);
  expect(
    after.expenses
      .map(({ title, note }) => ({ title, note }))
      .sort((x, y) => (x.title < y.title ? -1 : 1)),
  ).toEqual([
    { title: 'Dinner', note: dinner.note },
    { title: 'Lunch', note: 'Window seat\nRow 12' },
  ]);

  // The ledger syncs on: nothing is refused twice, and a later event is applied.
  const taxi = await expense(8, { title: 'Taxi' });
  await uploadAs(b, key, [taxi]);
  expect(await trySync(a)).toBeUndefined();
  expect(await refusals(a)).toHaveLength(refused.length);
  expect((await ledgerOf(a)).expenses.map(({ title }) => title).sort()).toEqual(
    ['Dinner', 'Lunch', 'Taxi'],
  );
});

/** A record of a snapshot, for a test to change. */
interface Editable {
  type: string;
  id: string;
  units: Record<string, { value: unknown }>;
}

/** A snapshot of Brisbane as Taylor's phone makes one, for a test to change and plant. */
async function realContent(setup: Setup, c: Phone): Promise<SyncSnapshot> {
  await sentSnapshot(setup.a, c);
  return contentFor(c, setup.key);
}

/** The snapshot's records, each a copy that `change` may alter. */
const changed = (content: SyncSnapshot, change: (record: Editable) => void) =>
  content.records.map((record) => {
    const copy = structuredClone(record) as unknown as Editable;
    change(copy);
    return copy as unknown as SyncSnapshot['records'][number];
  });

/** The first record of the kind given, which a real snapshot of Brisbane always has. */
function firstOf(content: SyncSnapshot, type: string) {
  const record = content.records.find((each) => each.type === type);
  if (!record) throw new Error(`The snapshot has no ${type} record`);
  return record;
}

/** Plants each snapshot in turn for the newcomer, which must take none, then the real one. */
async function expectOnlyTheRealOne(
  setup: Setup,
  c: Phone,
  content: SyncSnapshot,
  invalid: SyncSnapshot[],
) {
  const before = everythingIn(c);
  for (const each of invalid) {
    await plant(setup.a, c, setup.key, each);
    expect(await takeSnapshot(c)).toEqual(UNUSABLE);
  }
  expect(everythingIn(c)).toEqual(before);

  // The same snapshot unchanged is taken in.
  await plant(setup.a, c, setup.key, content);
  expect(await takeSnapshot(c)).toEqual(IMPORTED);
}

test('[SYNC-467.1] [SYNC-123.1] takes none of the records of a snapshot that holds a member record whose ID is no lowercase version-4 UUID', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const c = await newcomer(setup);
  const content = await realContent(setup, c);
  const member = firstOf(content, 'member');
  const invalid: SyncSnapshot[] = [
    {
      ...content,
      records: [
        ...content.records,
        ...changed(content, (record) => {
          if (record.id === member.id) record.id = 'dana';
        }).filter((record) => record.id === 'dana'),
      ],
    },
    {
      ...content,
      records: changed(content, (record) => {
        if (record.id === member.id) record.id = record.id.toUpperCase();
      }),
    },
  ];
  // The extra record is a member's, and the changed one is in capitals.
  expect(
    invalid[0].records.filter((record) => record.type === 'member'),
  ).toHaveLength(
    content.records.filter((record) => record.type === 'member').length + 1,
  );
  expect(invalid[1].records.map((record) => record.id)).toContain(
    member.id.toUpperCase(),
  );

  await expectOnlyTheRealOne(setup, c, content, invalid);
});

test('[SYNC-468.1] [SYNC-123.1] takes none of the records of a snapshot in which a title or a name holds a control character', async () => {
  const setup = await twoPhones({ expenses: ['Dinner'] });
  const c = await newcomer(setup);
  const content = await realContent(setup, c);
  const member = firstOf(content, 'member');
  const withText = (
    type: string,
    unit: string,
    text: (value: string) => string,
    id?: string,
  ): SyncSnapshot => ({
    ...content,
    records: changed(content, (record) => {
      if (record.type !== type || (id !== undefined && record.id !== id)) {
        return;
      }
      record.units[unit].value = text(record.units[unit].value as string);
    }),
  });
  const invalid = [
    withText('expense', 'title', (title) => `${title.slice(0, 3)}${NUL}ner`),
    withText('member', 'name', (name) => `${name}\n`, member.id),
    withText('group', 'name', (name) => `${name}\u007f`),
  ];
  // Each change is in its snapshot.
  expect(JSON.stringify(invalid[0])).toContain('Din\\u0000ner');
  expect(JSON.stringify(invalid[1])).toContain('\\n"');
  expect(JSON.stringify(invalid[2])).toContain('Brisbane\u007f');

  await expectOnlyTheRealOne(setup, c, content, invalid);
});
