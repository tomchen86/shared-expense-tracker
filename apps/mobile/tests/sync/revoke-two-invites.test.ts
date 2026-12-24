import { randomUUID } from 'node:crypto';
import { ensureDefaultCategories } from '../../src/categories/repository';
import { createGroup, listGroups } from '../../src/groups';
import { sendApiRequest } from '../../src/sharing/api-request';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  shareGroup,
} from '../../src/sync';
import { recordRevokedInvite } from '../../src/sync/invites';
import { revokeInvitesOfThoseWhoLeft } from '../../src/sync/key-rotation';
import { sharedGroup } from '../../src/sync/records';

// A phone that holds two invites from before another phone left. The acceptance tests of
// docs/specs/sharing/spec.md have one at a time.

jest.mock('../../src/sharing/api-request', () => ({
  ...jest.requireActual<typeof import('../../src/sharing/api-request')>(
    '../../src/sharing/api-request',
  ),
  sendApiRequest: jest.fn(),
}));

const FIRST = 'A'.repeat(22);
const SECOND = `${'B'.repeat(21)}A`;
const send = jest.mocked(sendApiRequest);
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
  [{ id: trip }] = await listGroups(database);
  await shareGroup(database, { groupId: trip, device: 'phone' });
  const now = Date.now();
  const relayed = (order: number, content: object) => {
    const stamp = { ms: now + order, counter: 0, device: 'other' };
    return {
      id: randomUUID(),
      device: 'other',
      receivedAtMs: stamp.ms,
      content: { version: 1, stamp, ...content },
    };
  };
  const link = {
    value: { secret: 'A'.repeat(43), expiresAtMs: now + 86_400_000 },
  };
  await applySyncEvents(database, trip, [
    relayed(1, { type: 'invite', id: FIRST, units: { link } }),
    relayed(2, { type: 'invite', id: SECOND, units: { link } }),
    relayed(3, {
      type: 'device',
      id: 'gone',
      units: { member: { value: null } },
    }),
  ]);
});
afterEach(async () => {
  send.mockReset();
  await database.close();
});

const revoke = () =>
  revokeInvitesOfThoseWhoLeft(database, {
    apiUrl: 'https://api.example.test',
    groupId: trip,
  });
const revoked = (code: string) => ({
  outcome: 'answered' as const,
  status: 200,
  headers: new Headers(),
  body: new TextEncoder().encode(JSON.stringify({ code })),
});
/** The invites the phone asked the API to revoke. */
const asked = () =>
  send.mock.calls.map(([, { method, path }]) => `${method} ${path}`);
const request = (code: string) => `DELETE /groups/${trip}/invites/${code}`;
const held = async () =>
  (
    await database.all<{ id: string }>(
      'SELECT id FROM group_invites ORDER BY id',
    )
  ).map(({ id }) => id);
const deletions = async () =>
  (await listUnsentSyncEvents(database)).map(({ content }) => [
    content.type,
    content.id,
    'deleted' in content && content.deleted,
  ]);

test('an invite whose card found it gone while the one before was revoked is not revoked too', async () => {
  send.mockImplementationOnce(async () => {
    await database.transaction(async (tx) =>
      recordRevokedInvite(tx, (await sharedGroup(tx, trip))!, SECOND),
    );
    return revoked(FIRST);
  });

  await revoke();

  expect(asked()).toEqual([request(FIRST)]);
  expect(await held()).toEqual([]);
  expect(await deletions()).toEqual([
    ['invite', SECOND, true],
    ['invite', FIRST, true],
  ]);
});

test('a revocation without an answer is not sent again at once, and the next one is sent', async () => {
  send.mockResolvedValueOnce({ outcome: 'no-answer' });
  send.mockResolvedValueOnce(revoked(SECOND));

  await revoke();

  expect(asked()).toEqual([request(FIRST), request(SECOND)]);
  expect(await held()).toEqual([FIRST]);
  expect(await deletions()).toEqual([['invite', SECOND, true]]);
});
