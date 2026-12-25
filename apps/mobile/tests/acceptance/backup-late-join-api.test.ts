import { asks, hasGroup, on, type Inviting } from './sharing-approval-app';
import {
  LATER,
  approves,
  copyOn,
  danaIn,
  devicesIn,
  inAWorldOfMoves,
  personalTitles,
  sharesGroup,
  shown,
} from './sharing-move-app';
import {
  addExpense,
  addPersonalExpense,
  deviceId,
  everythingIn,
  failSecureStoreReads,
  loseSeed,
  secureStoreWorks,
  setClock,
  sync,
  titles,
  whenAnswered,
  type Phone,
} from './sync-loop-app';

// Runs in Node against the real API (sharing-move-app): Dana's phone picks an export file
// while it is not in a group, and is in it by the time its data would be replaced. What the
// screen shows then is in backup-late-join.test.tsx.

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

/**
 * The import of `phone`, which is the phone started last, so these modules are its own:
 * what they keep in memory of its data hears of the import too.
 */
function importOf(phone: Phone) {
  if (jest.requireActual('../../src/sharing') !== phone.sharing)
    throw new Error('Another phone was started later');
  return jest.requireActual<typeof import('../../src/backup/import')>(
    '../../src/backup/import',
  );
}

/** The phone's own export file, as Export Data makes it. */
const exportsData = (phone: Phone) =>
  on(phone, () =>
    jest
      .requireActual<typeof import('../../src/backup/export')>(
        '../../src/backup/export',
      )
      .writeExportFile(phone.database, phone.state.directory),
  );

/**
 * The phone picks the file for Import Data, and is in no group that the import would take
 * from it, so it would ask "Replace All Data?" now.
 */
async function picks(phone: Phone, file: string) {
  const { memberOf } = await on(phone, () =>
    importOf(phone).readExportFile(phone.database, file),
  );
  expect(memberOf).toEqual([]);
}

/**
 * The user taps "Replace": the import replaces the data, or stops, however it says that it
 * did. `beforeWrite` happens once "Replace" is tapped, before the data is replaced.
 */
const tapsReplace = (
  phone: Phone,
  file: string,
  beforeWrite?: () => Promise<void>,
) =>
  on(phone, () =>
    importOf(phone)
      .importData(phone.database, file, async (replace) => {
        await beforeWrite?.();
        await phone.database.transaction(replace);
      })
      .catch(() => undefined),
  );

/**
 * Taylor's phone approves the phone's request, and the phone asks what became of it and
 * joins, up to the group's data, which stays on its way until the function this resolves
 * with is called. That one resolves with how joining ended.
 */
async function startsToJoin(phone: Phone, invite: Inviting) {
  await approves(invite.taylor, invite.brisbane, await deviceId(phone));
  setClock(phone, LATER);
  const asked = shown<void>();
  const arrived = shown<void>();
  whenAnswered(
    'GET',
    async () => {
      asked.show();
      await arrived.seen;
    },
    `/groups/${invite.brisbane}/snapshots/`,
  );
  const joining = on(phone, () =>
    phone.sharing.askJoinResult(phone.database, invite.code),
  );
  await Promise.race([
    asked.seen,
    joining.then((ended) => {
      throw new Error(`Joining has ended: ${JSON.stringify(ended)}`);
    }),
  ]);
  return () => {
    arrived.show();
    return joining;
  };
}

/** An expense that `from` adds to the group reaches `to`. */
async function expectReaches(
  from: Phone,
  to: Phone,
  groupId: string,
  title: string,
) {
  await addExpense(from, {
    title,
    payer: 'Taylor',
    sharers: ['Taylor'],
    group: groupId,
  });
  await sync(from, groupId);
  await sync(to, groupId);
  expect(await titles(to, groupId)).toContain(title);
}

/** Whether the phone has the group as a shared ledger it is in, and whether the API counts its device there. */
const inGroup = async (phone: Phone, groupId: string) => ({
  onPhone:
    (await hasGroup(phone, groupId)) &&
    (await copyOn(phone, groupId)) === undefined,
  onApi: (await devicesIn(groupId)).includes(await deviceId(phone)),
});

test.each([
  ['while the confirmation is open', false],
  ['after Replace is tapped, before the data is replaced', true],
])(
  '[BACKUP-115.1] keeps the group the phone has joined %s, and all its data, and imports the file once the phone has left that group',
  async (_, tapped) => {
    const { taylor, dana, brisbane } = await danaIn();
    const tokyo = await sharesGroup(taylor, 'Tokyo');
    const file = await exportsData(dana);
    await addPersonalExpense(dana, 'Coffee');
    await asks(dana, tokyo);
    const dataArrives = await startsToJoin(dana, tokyo);
    await picks(dana, file);
    let joined: unknown;
    let before: unknown;
    const joins = async () => {
      joined = await dataArrives();
      before = everythingIn(dana);
    };

    if (!tapped) await joins();
    await tapsReplace(dana, file, tapped ? joins : undefined);

    expect(joined).toMatchObject({ outcome: 'joined' });
    expect(everythingIn(dana)).toEqual(before);
    const both = { onPhone: true, onApi: true };
    expect(await inGroup(dana, tokyo.brisbane)).toEqual(both);
    await expectReaches(taylor, dana, tokyo.brisbane, 'Ramen');
    await expectReaches(dana, taylor, tokyo.brisbane, 'Sushi');

    // What the alert says to do: leave the group, then import the file again.
    expect(
      await on(dana, () =>
        dana.sharing.leaveSharedGroup(dana.database, tokyo.brisbane),
      ),
    ).toEqual({ outcome: 'left' });
    await picks(dana, file);
    await tapsReplace(dana, file);

    expect(await personalTitles(dana)).toEqual([]);
    expect(await hasGroup(dana, tokyo.brisbane)).toBe(false);
    expect(await inGroup(dana, tokyo.brisbane)).toEqual({
      onPhone: false,
      onApi: false,
    });
    expect(await inGroup(dana, brisbane)).toEqual(both);
    await expectReaches(dana, taylor, brisbane, 'Lunch');
  },
);

describe('back in a group that the export file has', () => {
  /**
   * Dana's phone exports while it is in Brisbane, and is out of it when it picks the file:
   * Brisbane is a read-only copy. By the time this resolves it is in Brisbane again, and
   * has the personal expense Coffee, which the file has not.
   */
  async function backInBrisbane(out: 'left' | 'lapsed') {
    const { invite, taylor, dana, brisbane, D } = await danaIn();
    const file = await exportsData(dana);
    await addPersonalExpense(dana, 'Coffee');
    let link = invite;
    if (out === 'left') {
      await on(dana, () =>
        dana.sharing.leaveSharedGroup(dana.database, brisbane),
      );
      // Taylor's phone rotates the key, and invites with a new link.
      await sync(taylor);
      await sync(taylor);
      const made = await on(taylor, () =>
        taylor.sharing.prepareInvite(taylor.database, brisbane),
      );
      if (typeof made === 'string') throw new Error(`No invite: ${made}`);
      link = { ...invite, code: made.code, secret: made.secret };
    } else {
      await loseSeed(dana);
      await sync(dana);
    }
    expect(await copyOn(dana, brisbane)).toMatchObject({ reason: out });
    await asks(dana, link, { name: 'Dana K.', copyGroupId: brisbane });
    const dataArrives = await startsToJoin(dana, link);
    await picks(dana, file);
    expect(await dataArrives()).toMatchObject({ outcome: 'joined' });
    expect(await inGroup(dana, brisbane)).toEqual({
      onPhone: true,
      onApi: true,
    });
    // After leaving it is the device it was, and the key it had is gone; after the lapse
    // it is another device.
    expect((await deviceId(dana)) === D).toBe(out === 'left');
    return { dana, file };
  }

  test.each([
    ['with a later key, after leaving', 'left' as const],
    ['as another device, after its authorization lapsed', 'lapsed' as const],
  ])(
    '[BACKUP-115.1] replaces nothing when the phone is back in the group %s, while the confirmation is open',
    async (_, out) => {
      const { dana, file } = await backInBrisbane(out);
      const before = everythingIn(dana);

      await tapsReplace(dana, file);

      expect(everythingIn(dana)).toEqual(before);
    },
  );

  test('[BACKUP-115.1] does not look at the keys, and replaces the data, when the secure store cannot be read then', async () => {
    const { dana, file } = await backInBrisbane('left');
    failSecureStoreReads(dana);

    await tapsReplace(dana, file);
    secureStoreWorks(dana);

    expect(await personalTitles(dana)).toEqual([]);
  });
});
