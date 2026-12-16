import { randomUUID } from 'node:crypto';
import type { SyncSnapshot } from '@shared-expense/domain';
import {
  NOW,
  created,
  everythingIn,
  ledgerOf,
  memberIds,
  refusals,
  stampOf,
  sync,
  titles,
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

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app): which characters
// an ID in an event or a snapshot may hold (issue #343). Another phone, or a wrong one,
// can upload anything its key seals; every phone refuses such an event or snapshot alike,
// so that no phone stores an ID that another phone stores differently. On iOS, text is
// bound up to its first NUL, so `<Dinner's ID>` + NUL + `x` was stored as Dinner's ID,
// and the merge then failed on every sync of the ledger.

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

/** Dinner's ID on Taylor's phone. */
async function dinnerOf(phone: Phone): Promise<string> {
  const dinner = (await ledgerOf(phone)).expenses.find(
    (expense) => expense.title === 'Dinner',
  );
  if (!dinner) throw new Error('The phone has no Dinner');
  return dinner.id;
}

describe('SYNC-451.1', () => {
  test('[SYNC-451.1] [SYNC-31.2] refuses for its structure each event whose record ID or member ID holds a character other than visible ASCII, leaves Dinner as it was, and applies the event after them', async () => {
    const { a, b, key } = await twoPhones({ expenses: ['Dinner'] });
    await sync(a);
    const dinnerId = await dinnerOf(a);
    const dinnerBefore = (await ledgerOf(a)).expenses.find(
      (expense) => expense.id === dinnerId,
    );
    const casey = (await memberIds(b)).Casey as string;
    const stamp = (counter: number) => stampOf(b, NOW, counter);
    const withId = async (id: string, counter: number) => ({
      ...(await created(b, 'Hacked', await stamp(counter))),
      id,
    });
    const sharedByCasey = async (participant: string, counter: number) => {
      const event = await created(b, 'Hacked', await stamp(counter));
      const money = event.units.money.value;
      return {
        ...event,
        units: {
          ...event.units,
          money: {
            value: {
              ...money,
              shares: [money.shares[0], { ...money.shares[1], participant }],
            },
          },
        },
      };
    };
    const refused = [
      await withId(`${dinnerId}\u0000x`, 0),
      await withId(`${dinnerId}\nx`, 1),
      await withId(`${dinnerId} x`, 2),
      await withId(`${dinnerId}é`, 3),
      await withId(`${dinnerId}\ud800`, 4),
      await sharedByCasey(`${casey}\u0000x`, 5),
      {
        version: 1,
        stamp: await stamp(6),
        type: 'expense',
        id: `${dinnerId}\u0000x`,
        deleted: true,
      },
    ];
    const lunch = await created(b, 'Lunch', await stamp(7));
    const eventIds = await uploadAs(b, key, [...refused, lunch]);

    // The sync ends well: no ID makes the page fail as a whole.
    expect(await trySync(a)).toBeUndefined();

    expect(
      (await refusals(a)).map(({ id, reason }) => ({ id, reason })),
    ).toEqual(
      eventIds.slice(0, refused.length).map((id) => ({
        id,
        reason: 'structure',
      })),
    );
    expect((await titles(a)).sort()).toEqual(['Dinner', 'Lunch']);
    expect(
      (await ledgerOf(a)).expenses.find((expense) => expense.id === dinnerId),
    ).toEqual(dinnerBefore);

    // The ledger syncs on: nothing is refused twice, and a later event is applied.
    const taxi = await created(b, 'Taxi', await stamp(8));
    await uploadAs(b, key, [taxi]);
    expect(await trySync(a)).toBeUndefined();
    expect(await refusals(a)).toHaveLength(refused.length);
    expect((await titles(a)).sort()).toEqual(['Dinner', 'Lunch', 'Taxi']);
  });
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

describe('SYNC-451.1', () => {
  test('[SYNC-451.1] [SYNC-123.1] takes none of the records of a snapshot that holds an ID with a character other than visible ASCII', async () => {
    const setup = await twoPhones({ expenses: ['Dinner'] });
    const { a, key } = setup;
    const c = await newcomer(setup);
    const content = await realContent(setup, c);
    const before = everythingIn(c);
    const records = (change: (record: Editable) => void) =>
      content.records.map((record) => {
        const copy = structuredClone(record) as unknown as Editable;
        change(copy);
        return copy as unknown as SyncSnapshot['records'][number];
      });
    const uncategorized = `${content.uncategorized}\n`;
    const invalid: SyncSnapshot[] = [
      {
        ...content,
        records: records((record) => {
          if (record.type === 'expense') record.id = `${record.id}\u0000x`;
        }),
      },
      {
        ...content,
        records: records((record) => {
          if (record.type !== 'expense') return;
          const money = record.units.money.value as {
            shares: { participant: string }[];
          };
          money.shares[0].participant = `${money.shares[0].participant}\u0000x`;
        }),
      },
      {
        ...content,
        uncategorized,
        records: records((record) => {
          if (record.id === content.uncategorized) record.id = uncategorized;
        }),
      },
      {
        ...content,
        records: [
          ...content.records,
          ...records((record) => {
            if (record.type === 'expense') record.id = `${randomUUID()} x`;
          }).filter((record) => record.type === 'expense'),
        ],
      },
    ];

    for (const each of invalid) {
      await plant(a, c, key, each);
      expect(await takeSnapshot(c)).toEqual(UNUSABLE);
    }

    expect(everythingIn(c)).toEqual(before);

    // The same snapshot unchanged is taken in.
    await plant(a, c, key, content);
    expect(await takeSnapshot(c)).toEqual(IMPORTED);
  });
});
