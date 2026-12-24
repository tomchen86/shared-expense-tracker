import { randomUUID } from 'node:crypto';
import type { SyncStamp } from '@shared-expense/domain';
import { ensureDefaultCategories } from '../../src/categories/repository';
import { createGroup, listGroups } from '../../src/groups';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  shareGroup,
} from '../../src/sync';
import { sharedGroup, writeLocalChange } from '../../src/sync/records';
import { readRoster } from '../../src/sync/roster';

// Whom this phone's roster entry names after a page that brings the phone's own event of it,
// when an event before that one has a later stamp: an approval, and then the finish of a
// move. The acceptance tests of docs/specs/sharing/spec.md run those two against the API.
// Here others follow on the same page, as they do for a phone that has imported a backup
// from before the move, and the last of them has the last word.

let database: Database;
let trip: string;

beforeEach(async () => {
  database = openNodeDatabase(':memory:');
  const identity = await initializeDatabase(
    database,
    appMigrations,
    false,
    async (tx) => {
      const local = await ensureLocalIdentity(tx);
      await ensureDefaultCategories(tx, local.personalSpaceId);
      return { ...local, name: 'Taylor' };
    },
  );
  await createGroup(database, 'Trip', identity);
  const [group] = await listGroups(database);
  trip = group.id;
  await shareGroup(database, { groupId: trip, device: 'phone' });
  // As the move writes it when it replaces the data.
  await database.transaction(async (tx) =>
    writeLocalChange(tx, (await sharedGroup(tx, trip))!, 'device', 'phone', {
      member: {
        memberId: group.members[0].id,
        userId: identity.userId,
        boxKey: 'ab'.repeat(32),
      },
    }),
  );
});
afterEach(async () => database.close());

const entry = async () => (await readRoster(database, trip)).get('phone')!;

/** The unsent events about this phone's roster entry, with the value and the base of each. */
const unsentEntries = async () =>
  (await listUnsentSyncEvents(database)).flatMap(({ id, content }) =>
    content.type === 'device' && content.id === 'phone'
      ? [{ id, ...content.units.member! }]
      : [],
  );

/**
 * Applies a page of an approval as another member, this phone's own event, and then an event
 * for each of `after`, which names the member it gives, or null. Each event but the phone's
 * own has a later stamp than the one before.
 */
async function pageWith(after: readonly (string | null)[]) {
  const { value: mine, stamp } = await entry();
  const [own] = await unsentEntries();
  const later = (seconds: number): SyncStamp => ({
    ms: stamp.ms + seconds * 1_000,
    counter: 0,
    device: 'other',
  });
  const relayed = (id: string, by: SyncStamp, value: unknown) => ({
    id,
    device: by.device,
    receivedAtMs: by.ms,
    content: {
      version: 1,
      stamp: by,
      type: 'device',
      id: 'phone',
      units: { member: { value } },
    },
  });
  await applySyncEvents(database, trip, [
    relayed(randomUUID(), later(1), { ...mine, memberId: randomUUID() }),
    relayed(own.id, stamp, mine),
    ...after.map((memberId, index) =>
      relayed(
        randomUUID(),
        later(index + 2),
        memberId && { ...mine, memberId },
      ),
    ),
  ]);
  return {
    mine,
    later,
    written: (await unsentEntries()).filter(({ id }) => id !== own.id),
  };
}

test('an approval with a later stamp gives way to the phone’s own event after it', async () => {
  const { mine, later, written } = await pageWith([]);

  expect((await entry()).value).toEqual(mine);
  expect(written).toEqual([
    { id: expect.any(String), value: mine, base: later(1) },
  ]);
});

test('the removal of the phone after its own event stands', async () => {
  const { later, written } = await pageWith([null]);

  expect(await entry()).toEqual({ value: null, stamp: later(2) });
  expect(written).toEqual([]);
});

test('an approval as another member after the phone’s own event and its removal stands', async () => {
  const again = randomUUID();
  const { mine, later, written } = await pageWith([null, again]);

  expect(await entry()).toEqual({
    value: { ...mine, memberId: again },
    stamp: later(3),
  });
  expect(written).toEqual([]);
});
