import {
  asks,
  endApprovalWorld,
  on,
  phoneOf,
  startApprovalWorld,
  taylorInvites,
} from '../acceptance/sharing-approval-app';
import {
  failSecureStoreReadsOf,
  failSecureStoreWrites,
  secureStoreEntries,
  secureStoreEntry,
  sync,
} from '../acceptance/sync-loop-app';

// What a phone that was approved and has not joined does when the secure store fails at the
// entry that lists the keys it saved: whatever happens, that entry names every one of them.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('../acceptance/sync-loop-app')>(
        '../acceptance/sync-loop-app',
      )
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sync-loop-app')>(
      '../acceptance/sync-loop-app',
    ).randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startApprovalWorld);
afterEach(endApprovalWorld);

/** Evan's phone, which Taylor's phone has approved, and which has not tried to join yet. */
async function evanApproved() {
  const invite = await taylorInvites();
  const { taylor, brisbane, code } = invite;
  const evan = await phoneOf('Evan', invite);
  await asks(evan, invite);
  // Nothing unsent, and the cursor at the group's last number: an approval needs both.
  await sync(taylor);
  await sync(taylor);
  const [request] = await on(taylor, () =>
    taylor.sharing.listReceivedJoinRequests(taylor.database, brisbane),
  );
  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });
  return {
    evan,
    brisbane,
    list: `join-keys.${code}`,
    tries: () =>
      on(evan, () => evan.sharing.askJoinResult(evan.database, code)),
    keys: () =>
      secureStoreEntries(evan).filter((name) => name.startsWith('group-key.')),
  };
}

const FAILED = { outcome: 'approved', reason: 'failed' };

test('a try to join saves no key while the entry that lists it cannot be written, and the next one joins', async () => {
  const { evan, brisbane, list, tries, keys } = await evanApproved();
  failSecureStoreWrites(evan, list);

  expect(await tries()).toEqual(FAILED);
  expect(keys()).toEqual([]);

  failSecureStoreWrites(evan, null);
  expect(await tries()).toEqual({ outcome: 'joined', groupId: brisbane });
});

test('a try to join leaves the entry of an earlier one as it is while it cannot be read, and the next one joins', async () => {
  const { evan, brisbane, list, tries, keys } = await evanApproved();
  // As a try leaves it that got as far as the keys of two rotations.
  const upTo3 = { value: `${brisbane}.3`, options: { keychainAccessible: 1 } };
  evan.state.store.set(list, upTo3);
  failSecureStoreReadsOf(evan, list);

  expect(await tries()).toEqual(FAILED);
  expect(secureStoreEntry(evan, list)).toEqual(upTo3);
  expect(keys()).toEqual([]);

  failSecureStoreReadsOf(evan, null);
  expect(await tries()).toEqual({ outcome: 'joined', groupId: brisbane });
});
