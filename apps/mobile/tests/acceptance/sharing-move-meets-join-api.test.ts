import { asks, hasGroup, membersOn, phoneOf } from './sharing-approval-app';
import {
  LATER,
  approves,
  danaIn,
  devicesIn,
  inAWorldOfMoves,
  sharesGroup,
  transfers,
} from './sharing-move-app';
import { deviceId, ledgerOf, setClock, sync } from './sync-loop-app';

// Runs in Node against the real API (sharing-move-app): the new phone of a move has asked to
// join a group with an invite link, and a member's phone approves it while the move goes on.
// The move itself, and an approval as a new member into a group of the move, are in
// sharing-transfer-api.test.ts.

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

jest.mock('../../src/storage/expo-files', () =>
  jest
    .requireActual<typeof import('./files-on-this-machine')>(
      './files-on-this-machine',
    )
    .filesOnThisMachine(),
);

inAWorldOfMoves();

const MOVED = { outcome: 'moved' };

describe('SHARING-515.1', () => {
  test('[SHARING-515.1] [SHARING-271.1] leaves neither the API nor any phone with the new phone in a group its old phone is not in, when its request there is approved before Replace', async () => {
    const { taylor, dana } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const fresh = await phoneOf('Dana K.', tokyo);
    setClock(fresh, LATER);
    const N = await asks(fresh, tokyo);

    const { received, sent, newer } = await transfers(dana, fresh, {
      beforeReplace: async () => {
        await approves(taylor, tokyo.brisbane, N);
        // Until the move is done, the approval stands: Taylor's phone shows the member.
        expect(
          (await membersOn(taylor, tokyo.brisbane)).map(({ name }) => name),
        ).toEqual(['Taylor', 'Dana K.']);
        setClock(fresh, LATER);
      },
    });

    expect([received, sent]).toEqual([MOVED, MOVED]);
    await sync(taylor, tokyo.brisbane);
    await sync(taylor, tokyo.brisbane);
    expect(await devicesIn(tokyo.brisbane)).toEqual([await deviceId(taylor)]);
    expect(await hasGroup(newer, tokyo.brisbane)).toBe(false);
    expect(await newer.sharing.listJoinRequests(newer.database)).toEqual([]);
    const { members, formerMembers } = await ledgerOf(taylor, tokyo.brisbane);
    expect(members.map(({ name }) => name)).toEqual(['Taylor']);
    expect(formerMembers.map(({ name }) => name)).toEqual(['Dana K.']);
  });
});
