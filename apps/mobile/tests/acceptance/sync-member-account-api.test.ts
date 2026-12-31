import type { SyncAccount } from '@shared-expense/domain';
import { DAY, cleanUpAt, waits } from './sync-catch-up-app';
import {
  MINUTE,
  addExpense,
  answerNext,
  beforeSecureStoreReadOf,
  copyOfData,
  countedSize,
  deviceId,
  everythingIn,
  failSecureStoreReadsOf,
  importData,
  loseAnswerTo,
  mark,
  noAnswerTo,
  randomId,
  randomKey,
  restoreData,
  saveKey,
  sent,
  setApiTime,
  setClock,
  setEpoch,
  stampOf,
  storedEvents,
  sync,
  titles,
  trySync,
  unsent,
  uploadAs,
  uploads,
  type Phone,
} from './sync-loop-app';
import {
  BLAKE,
  BRISBANE,
  CASEY,
  CASEYS,
  CASEYS_APPLE,
  CASEYS_CODE,
  LATER,
  SIGNED_IN,
  TAYLOR,
  TAYLORS,
  TAYLORS_APPLE,
  TAYLORS_CODE,
  TAYLORS_CODE_IN_TOKYO,
  TOKYO,
  accountEvents,
  accountOn,
  caseyIn,
  codeOf,
  hasGroup,
  inAWorldOfMembers,
  joins,
  onlyTheAccount,
  shares,
  signsIn,
  signsOut,
  syncUntilRest,
  taylorsBrisbane,
  unitsOn,
} from './sync-member-account-app';

// Runs in Node against the real API (sync-member-account-app): what a sync writes into the
// account of the member the phone stands for, which phone writes it, and what else changes.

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

inAWorldOfMembers();

/** An hour after the sign-in: the time of a second one. */
const SECOND_TIME = 1794987120000;
/** The last time that the unit can have. */
const END_OF_TIME = 9007199254740991;
const MADE_UP = 'ab'.repeat(32);

/**
 * How long the ID of a device can be for the event that writes `account` over what it wrote
 * at LATER to have exactly 65,536 bytes, as SYNC-27.3 counts them: every ID here has 36.
 */
const longestFor = (account: SyncAccount) =>
  65_536 -
  countedSize({
    version: 1,
    stamp: { ms: LATER, counter: 0, device: TAYLOR },
    type: 'member',
    id: CASEY,
    units: {
      account: {
        value: account,
        base: { ms: LATER, counter: 0, device: '' },
      },
    },
  } as Parameters<typeof countedSize>[0]);

/** Asserts that this phone's next syncs upload nothing and leave nothing waiting. */
async function rests(phone: Phone, times = 1) {
  const from = mark();
  for (let count = 0; count < times; count += 1) await sync(phone);
  expect(await uploads(phone, from)).toEqual([]);
  expect(await unsent(phone)).toEqual([]);
}

/** `phone` uploads a change of a member's account that its own app would never write. */
const writes = async (
  phone: Phone,
  key: Uint8Array,
  memberId: string,
  account: SyncAccount,
  counter = 0,
) =>
  uploadAs(phone, key, [
    {
      version: 1,
      stamp: await stampOf(phone, LATER + 1, counter),
      type: 'member',
      id: memberId,
      units: { account: { value: account } },
    },
  ]);

/** The phone signs in, and the name of the secure store's entry that notes it comes back. */
async function signsInAs(phone: Phone, subject: string) {
  const names = new Set(phone.state.store.keys());
  await signsIn(phone, subject);
  return [...phone.state.store.keys()].find((name) => !names.has(name))!;
}

/**
 * The phone syncs, and `change` begins when it reads `note`. It ends before the sync goes
 * on, or waits for it when the sync already holds the local data. Resolves with whether it
 * ended first.
 */
async function syncsWhile(
  phone: Phone,
  note: string,
  change: () => Promise<void>,
) {
  let changing: Promise<void> | undefined;
  let endedFirst = false;
  beforeSecureStoreReadOf(phone, note, async () => {
    changing = change();
    endedFirst = await Promise.race([
      changing.then(() => true),
      new Promise<boolean>((resolve) => setTimeout(resolve, 2_000, false)),
    ]);
  });
  await sync(phone);
  expect(changing).toBeDefined();
  await changing;
  return endedFirst;
}

describe('SYNC-588.1', () => {
  test('[SYNC-588.1] tells the group of a sign-in and of a sign-out in one event each, and writes none when nothing has changed', async () => {
    const { taylor, A } = await taylorsBrisbane();
    await sync(taylor);
    expect(await accountEvents(taylor)).toEqual([]);
    await rests(taylor);

    await signsIn(taylor, TAYLORS_APPLE);
    await sync(taylor);
    const signedIn = await accountEvents(taylor);
    expect(signedIn).toEqual([onlyTheAccount(A, TAYLOR, TAYLORS)]);
    await rests(taylor);

    await signsOut(taylor);
    await sync(taylor);
    expect(await accountEvents(taylor)).toEqual([
      ...signedIn,
      onlyTheAccount(A, TAYLOR, null, signedIn[0].content.stamp),
    ]);
    await rests(taylor);
  });

  test.each([
    {
      name: 'to the same account an hour later',
      subject: TAYLORS_APPLE,
      signedInAtMs: SECOND_TIME,
      account: { code: TAYLORS_CODE, signedInAtMs: SECOND_TIME },
    },
    {
      name: 'to another account at the same time',
      subject: CASEYS_APPLE,
      signedInAtMs: SIGNED_IN,
      account: { code: CASEYS_CODE, signedInAtMs: SIGNED_IN },
    },
    {
      name: 'to another account that was signed in to before',
      subject: CASEYS_APPLE,
      signedInAtMs: SIGNED_IN - MINUTE,
      account: { code: CASEYS_CODE, signedInAtMs: SIGNED_IN - MINUTE },
    },
  ])(
    '[SYNC-588.1] writes one event after a sign-out and a new sign-in $name',
    async ({ subject, signedInAtMs, account }) => {
      const { taylor, A } = await taylorsBrisbane();
      await signsIn(taylor, TAYLORS_APPLE);
      await sync(taylor);
      const before = await accountEvents(taylor);
      expect(before).toHaveLength(1);

      await signsOut(taylor);
      await signsIn(taylor, subject, { signedInAtMs });
      await sync(taylor);

      expect(await accountEvents(taylor)).toEqual([
        ...before,
        onlyTheAccount(A, TAYLOR, account, before[0].content.stamp),
      ]);
      await rests(taylor);
    },
  );

  test('[SYNC-588.1] gives each group a code of its own', async () => {
    const { taylor, A } = await taylorsBrisbane();
    const member = randomId();
    await hasGroup(taylor, TOKYO, 'Tokyo', { [member]: 'Taylor' });
    await shares(taylor, TOKYO);
    await signsIn(taylor, TAYLORS_APPLE);

    await sync(taylor, BRISBANE);
    await sync(taylor, TOKYO);

    expect(await accountEvents(taylor, BRISBANE)).toEqual([
      onlyTheAccount(A, TAYLOR, TAYLORS),
    ]);
    expect(await accountEvents(taylor, TOKYO)).toEqual([
      onlyTheAccount(A, member, {
        code: TAYLORS_CODE_IN_TOKYO,
        signedInAtMs: SIGNED_IN,
      }),
    ]);
  });

  test.each([
    {
      name: 'of which the phone does not know that the API took it',
      options: { taken: false },
    },
    {
      name: 'that is noted for another device ID',
      options: { device: '3e0f1a2b-4c5d-4e6f-8a7b-9c0d1e2f3a4b' },
    },
  ])('[SYNC-588.1] writes nothing for a sign-in $name', async ({ options }) => {
    const { taylor, A } = await taylorsBrisbane();
    await signsIn(taylor, TAYLORS_APPLE, options);
    await sync(taylor);
    await rests(taylor);
    expect(await accountEvents(taylor)).toEqual([]);

    // The same sign-in, taken and noted for this phone's own device ID, counts.
    await signsIn(taylor, TAYLORS_APPLE);
    await sync(taylor);
    const counted = await accountEvents(taylor);
    expect(counted).toEqual([onlyTheAccount(A, TAYLOR, TAYLORS)]);

    // And it leaves the member signed out once it is all that the phone has noted.
    await signsOut(taylor);
    await signsIn(taylor, TAYLORS_APPLE, options);
    await sync(taylor);
    expect(await accountEvents(taylor)).toEqual([
      ...counted,
      onlyTheAccount(A, TAYLOR, null, counted[0].content.stamp),
    ]);
    await rests(taylor);
  });

  test.each<{ name: string; account: SyncAccount }>([
    {
      name: 'a made-up account of a later time',
      account: { code: MADE_UP, signedInAtMs: END_OF_TIME },
    },
    {
      name: 'its own code with a later time',
      account: { code: TAYLORS_CODE, signedInAtMs: END_OF_TIME },
    },
    { name: 'the very account that it says already', account: TAYLORS },
    { name: 'null', account: null },
  ])(
    '[SYNC-588.1] puts its own member’s account right in one event once another phone has written $name',
    async ({ account }) => {
      const { invite, taylor, casey } = await caseyIn();
      await signsIn(taylor, TAYLORS_APPLE);
      await syncUntilRest(BRISBANE, taylor, casey);
      const before = await accountEvents(taylor);
      expect(before).toEqual([onlyTheAccount(invite.A, TAYLOR, TAYLORS)]);
      await writes(casey, invite.key, TAYLOR, account);
      const [, forged] = await accountEvents(taylor);

      await sync(taylor);
      expect(await accountEvents(taylor)).toEqual([
        ...before,
        forged,
        onlyTheAccount(invite.A, TAYLOR, TAYLORS, forged.content.stamp),
      ]);
      await rests(taylor, 2);
      await sync(casey);
      expect(accountOn(casey, TAYLOR)).toEqual(TAYLORS);
      expect(accountOn(taylor, TAYLOR)).toEqual(TAYLORS);
    },
  );

  test('[SYNC-588.1] takes away an account that another phone has made up for a member who never signed in', async () => {
    const { invite, taylor, casey } = await caseyIn();
    await writes(casey, invite.key, TAYLOR, {
      code: MADE_UP,
      signedInAtMs: SIGNED_IN,
    });
    const [forged] = await accountEvents(taylor);

    await sync(taylor);

    expect(await accountEvents(taylor)).toEqual([
      forged,
      onlyTheAccount(invite.A, TAYLOR, null, forged.content.stamp),
    ]);
    await rests(taylor);
  });

  test('[SYNC-588.1] writes the account that says so already once more, and only once, when the phone before it had written it', async () => {
    const { invite, taylor, casey } = await caseyIn();
    await signsIn(casey, CASEYS_APPLE);
    await sync(casey);
    const had = await accountEvents(taylor);
    expect(had).toEqual([onlyTheAccount(await deviceId(casey), CASEY, CASEYS)]);

    const newer = await joins(invite, 'Newer', CASEY, {
      takeover: true,
      asked: (phone) => signsIn(phone, CASEYS_APPLE),
    });
    await sync(newer);

    const by = await deviceId(newer);
    const written = await accountEvents(taylor);
    expect(written).toEqual([
      ...had,
      onlyTheAccount(by, CASEY, CASEYS, had[0].content.stamp),
    ]);
    await rests(newer, 2);
    await syncUntilRest(BRISBANE, taylor, newer);
    expect(await accountEvents(taylor)).toEqual(written);
    expect(unitsOn(taylor, 'member', CASEY)!.account).toMatchObject({
      value: CASEYS,
      stamp: { device: by },
    });
  });

  test('[SYNC-588.1] writes the right account once more, and only once, when a phone that never had the place wrote it', async () => {
    const invite = await taylorsBrisbane();
    const { taylor } = invite;
    const casey = await joins(invite, 'Casey', CASEY, {
      asked: (phone) => signsIn(phone, CASEYS_APPLE),
      approved: () => writes(taylor, invite.key, CASEY, CASEYS),
    });
    const [early] = await accountEvents(taylor);
    expect(early).toEqual(onlyTheAccount(invite.A, CASEY, CASEYS));

    await sync(casey);

    const by = await deviceId(casey);
    const written = await accountEvents(taylor);
    expect(written).toEqual([
      early,
      onlyTheAccount(by, CASEY, CASEYS, early.content.stamp),
    ]);
    await rests(casey, 2);
    await syncUntilRest(BRISBANE, taylor, casey);
    expect(await accountEvents(taylor)).toEqual(written);
    expect(unitsOn(taylor, 'member', CASEY)!.account).toMatchObject({
      value: CASEYS,
      stamp: { device: by },
    });
  });

  test('[SYNC-588.1] leaves the null that the phone before it wrote when nobody is signed in', async () => {
    const { invite, taylor, casey } = await caseyIn();
    await signsIn(casey, CASEYS_APPLE);
    await sync(casey);
    await signsOut(casey);
    await sync(casey);
    const had = await accountEvents(taylor);
    expect(had.map(({ content }) => content.units.account?.value)).toEqual([
      CASEYS,
      null,
    ]);

    const newer = await joins(invite, 'Newer', CASEY, { takeover: true });
    await syncUntilRest(BRISBANE, newer, taylor);

    expect(accountOn(newer, CASEY)).toBeNull();
    expect(await accountEvents(taylor)).toEqual(had);
  });

  test('[SYNC-588.1] answers every such write of another phone with one event, however often it comes', async () => {
    const { invite, taylor, casey } = await caseyIn();
    await signsIn(taylor, TAYLORS_APPLE);
    await sync(taylor);

    for (let round = 0; round < 3; round += 1) {
      await writes(
        casey,
        invite.key,
        TAYLOR,
        { code: MADE_UP, signedInAtMs: END_OF_TIME - round },
        1000 * (round + 1),
      );
      await sync(taylor);
      await sync(taylor);
    }

    const by = (await accountEvents(taylor)).map((event) => event.by);
    expect(by.filter((device) => device === invite.A)).toHaveLength(4);
    expect(accountOn(taylor, TAYLOR)).toEqual(TAYLORS);
  });

  test.each(['epoch', 'version'] as const)(
    '[SYNC-588.1] writes nothing in a sync whose download stops at an event of a later %s',
    async (stop) => {
      const { invite, taylor, casey } = await caseyIn();
      await signsIn(taylor, TAYLORS_APPLE);
      const event = {
        version: 1,
        stamp: await stampOf(casey, LATER),
        type: 'member',
        id: BLAKE,
        units: { name: { value: 'Blake K.' } },
      };
      const second = randomKey();
      if (stop === 'version') {
        await uploadAs(casey, invite.key, [
          { ...event, version: 2, extra: true },
        ]);
      } else {
        await setEpoch(BRISBANE, 2);
        await saveKey(casey, BRISBANE, 2, second);
        await uploadAs(casey, second, [event], { epoch: 2 });
      }
      const from = mark();

      await sync(taylor);
      await sync(taylor);

      expect(await uploads(taylor, from)).toEqual([]);
      expect(await unsent(taylor)).toEqual([]);
      expect(accountOn(taylor, TAYLOR)).toBe('none');
      if (stop === 'version') return;
      await saveKey(taylor, BRISBANE, 2, second);
      await sync(taylor);
      expect(await accountEvents(taylor)).toEqual([
        onlyTheAccount(invite.A, TAYLOR, TAYLORS),
      ]);
    },
  );

  test('[SYNC-588.1] writes nothing in a sync whose download gets no answer', async () => {
    const { taylor, A } = await taylorsBrisbane();
    await sync(taylor);
    await signsIn(taylor, TAYLORS_APPLE);
    noAnswerTo('GET');

    await sync(taylor);

    expect(await unsent(taylor)).toEqual([]);
    expect(accountOn(taylor, TAYLOR)).toBe('none');
    await sync(taylor);
    expect(await accountEvents(taylor)).toEqual([
      onlyTheAccount(A, TAYLOR, TAYLORS),
    ]);
  });

  test.each(['does not reach the API', 'loses its answer', 'is refused'])(
    '[SYNC-588.1] sends the one event it has written again when its upload %s',
    async (upload) => {
      const { taylor, A } = await taylorsBrisbane();
      await sync(taylor);
      await signsIn(taylor, TAYLORS_APPLE);
      if (upload === 'loses its answer') loseAnswerTo('POST');
      else if (upload === 'is refused') answerNext('POST', 500, {});
      else noAnswerTo('POST');

      await sync(taylor);
      expect(await unsent(taylor)).toHaveLength(1);
      await sync(taylor);

      expect(await accountEvents(taylor)).toEqual([
        onlyTheAccount(A, TAYLOR, TAYLORS),
      ]);
      await rests(taylor);
    },
  );

  test('[SYNC-588.1] writes nothing again after the local data went back to before the sign-in', async () => {
    const { taylor: before, A } = await taylorsBrisbane();
    await sync(before);
    const copy = await copyOfData(before);
    await signsIn(before, TAYLORS_APPLE);
    await sync(before);
    const written = await accountEvents(before);
    expect(written).toEqual([onlyTheAccount(A, TAYLOR, TAYLORS)]);

    const taylor = await restoreData(before, copy);
    expect(accountOn(taylor, TAYLOR)).toBe('none');
    await rests(taylor, 2);

    expect(await accountEvents(taylor)).toEqual(written);
    expect(accountOn(taylor, TAYLOR)).toEqual(TAYLORS);
  });

  test('[SYNC-588.1] writes nothing into data that an import has replaced meanwhile, and writes the event at the next sync', async () => {
    const { taylor, A } = await taylorsBrisbane();
    await sync(taylor);
    const note = await signsInAs(taylor, TAYLORS_APPLE);
    const file = await copyOfData(taylor);

    await syncsWhile(taylor, note, () =>
      importData(taylor, file, { heard: true }),
    );

    expect(await unsent(taylor)).toEqual([]);
    expect(accountOn(taylor, TAYLOR)).toBe('none');
    await sync(taylor);
    expect(await accountEvents(taylor)).toEqual([
      onlyTheAccount(A, TAYLOR, TAYLORS),
    ]);
  });

  test('[SYNC-588.1] writes nothing into a group that the user has left meanwhile', async () => {
    const { taylor } = await taylorsBrisbane();
    await sync(taylor);
    const note = await signsInAs(taylor, TAYLORS_APPLE);

    const leftFirst = await syncsWhile(taylor, note, () =>
      taylor.sync.makeReadOnlyCopy(taylor.database, BRISBANE, 'left'),
    );

    expect(await unsent(taylor)).toEqual([]);
    // A sync that held the local data wrote before the user could leave.
    expect(accountOn(taylor, TAYLOR)).toEqual(leftFirst ? 'none' : TAYLORS);
  });

  test('[SYNC-588.1] tells a group that has just become a shared ledger of the phone’s own member only', async () => {
    const { taylor, A } = await taylorsBrisbane();
    await signsIn(taylor, TAYLORS_APPLE);
    const member = randomId();
    await hasGroup(taylor, TOKYO, 'Tokyo', {
      [member]: 'Taylor',
      [randomId()]: 'Casey',
    });

    await shares(taylor, TOKYO);
    await sync(taylor, TOKYO);

    expect(await accountEvents(taylor, TOKYO)).toEqual([
      onlyTheAccount(A, member, {
        code: codeOf(TAYLORS_APPLE, TOKYO),
        signedInAtMs: SIGNED_IN,
      }),
    ]);
  });
});

describe('SYNC-593.1', () => {
  /** Too long for any event that is based on a stamp with it. */
  const TOO_LONG = 65_300;

  /**
   * Changes the phone's own data: a device with an ID of `length` letters wrote this
   * member's account, a made-up one. Each snapshot that the phone makes then says so too.
   */
  async function saysWrittenBy(phone: Phone, memberId: string, length: number) {
    const account = {
      value: { code: MADE_UP, signedInAtMs: SIGNED_IN },
      stamp: { ms: LATER, counter: 0, device: 'x'.repeat(length) },
    };
    await phone.database.run(
      `UPDATE sync_records SET record = json_set(record, '$.units.account', json(?))
       WHERE groupId = ? AND type = 'member' AND id = ?`,
      [JSON.stringify(account), BRISBANE, memberId],
    );
    return account;
  }

  /**
   * Taylor's phone, and Casey's, which joined with a snapshot that has such an account of
   * Casey's. With `subject`, Casey's was signed in before the sync that ends the joining.
   */
  async function joinedWith(length: number, subject?: string) {
    const invite = await taylorsBrisbane();
    const { taylor } = invite;
    let account: Awaited<ReturnType<typeof saysWrittenBy>> | undefined;
    const casey = await joins(invite, 'Casey', CASEY, {
      asked: async () => {
        account = await saysWrittenBy(taylor, CASEY, length);
      },
      approved: async (phone) => {
        if (subject) await signsIn(phone, subject);
      },
    });
    return { invite, taylor, casey, account: account! };
  }

  /** The phone adds Dinner and syncs three times, and only Dinner is uploaded, by the first sync. */
  async function sendsDinnerAlone(phone: Phone) {
    const before = (await storedEvents(BRISBANE)).length;
    await addExpense(phone, { title: 'Dinner' });
    const from = mark();
    for (let count = 0; count < 3; count += 1) {
      expect(await trySync(phone)).toBeUndefined();
      expect(await uploads(phone, from)).toHaveLength(1);
      expect(await storedEvents(BRISBANE)).toHaveLength(before + 1);
      expect(await unsent(phone)).toEqual([]);
    }
  }

  test.each([
    ['nobody has signed in', undefined],
    ['its user has signed in', CASEYS_APPLE],
  ])(
    '[SYNC-593.1] [SYNC-588.1] on a phone that joined with an account by a device whose ID is too long for an event, each sync goes on and uploads the rest when %s',
    async (_, subject) => {
      const { taylor, casey, account } = await joinedWith(TOO_LONG, subject);

      await sendsDinnerAlone(casey);

      expect(unitsOn(casey, 'member', CASEY)!.account).toEqual(account);
      expect(await accountEvents(taylor)).toEqual([]);
      await sync(taylor);
      expect(await titles(taylor)).toEqual(['Dinner']);
    },
  );

  test.each([
    ['nobody has signed in', false],
    ['its user has signed in', true],
  ])(
    '[SYNC-593.1] [SYNC-588.1] on a phone that caught up with such a snapshot after a month, each sync goes on and uploads the rest when %s',
    async (_, signedIn) => {
      const { taylor, casey } = await caseyIn();
      await addExpense(casey, { title: 'Lunch' });
      await sync(casey);
      const away = LATER + 31 * DAY;
      setApiTime(away);
      setClock(taylor, away);
      setClock(casey, away);
      await cleanUpAt(away);
      await sync(taylor);
      expect(await waits(taylor, BRISBANE)).toBe(true);
      const account = await saysWrittenBy(casey, TAYLOR, TOO_LONG);
      await sync(casey);
      if (signedIn) await signsIn(taylor, TAYLORS_APPLE);
      expect(await trySync(taylor)).toBeUndefined();
      expect(await waits(taylor, BRISBANE)).toBe(false);
      expect(unitsOn(taylor, 'member', TAYLOR)!.account).toEqual(account);

      await sendsDinnerAlone(taylor);

      expect(unitsOn(taylor, 'member', TAYLOR)!.account).toEqual(account);
      expect(await accountEvents(casey)).toEqual([]);
      await sync(casey);
      expect((await titles(casey)).sort()).toEqual(['Dinner', 'Lunch']);
    },
  );

  test.each<{ name: string; subject?: string; account: SyncAccount }>([
    { name: 'null', account: null },
    { name: 'the phone’s own', subject: CASEYS_APPLE, account: CASEYS },
  ])(
    '[SYNC-593.1] [SYNC-588.1] [SYNC-27.3] writes $name over an account by a device with a long ID in an event of 65,536 bytes, counted with room for its stamps',
    async ({ subject, account }) => {
      const {
        taylor,
        casey,
        account: before,
      } = await joinedWith(longestFor(account), subject);

      await sync(casey);
      await rests(casey, 2);

      const events = await accountEvents(taylor);
      expect(events).toEqual([
        onlyTheAccount(await deviceId(casey), CASEY, account, before.stamp),
      ]);
      expect(countedSize(events[0].content)).toBe(65_536);
      await sync(taylor);
      expect(accountOn(taylor, CASEY)).toEqual(account);
    },
  );

  test.each<{ name: string; subject?: string; account: SyncAccount }>([
    { name: 'null', account: null },
    { name: 'the phone’s own', subject: CASEYS_APPLE, account: CASEYS },
  ])(
    '[SYNC-593.1] [SYNC-27.3] does not write $name over an account by a device whose ID is one letter longer than that',
    async ({ subject, account }) => {
      const held = await joinedWith(longestFor(account) + 1, subject);

      await sendsDinnerAlone(held.casey);

      expect(await accountEvents(held.taylor)).toEqual([]);
      expect(unitsOn(held.casey, 'member', CASEY)!.account).toEqual(
        held.account,
      );
    },
  );

  test('[SYNC-593.1] [SYNC-588.1] writes the phone’s own account once another phone has written that unit again', async () => {
    const { invite, taylor, casey } = await joinedWith(TOO_LONG, CASEYS_APPLE);
    await sendsDinnerAlone(casey);
    await writes(taylor, invite.key, CASEY, {
      code: MADE_UP,
      signedInAtMs: SIGNED_IN,
    });

    expect(await trySync(casey)).toBeUndefined();

    const base = await stampOf(taylor, LATER + 1, 0);
    expect((await accountEvents(taylor)).at(-1)).toEqual(
      onlyTheAccount(await deviceId(casey), CASEY, CASEYS, base),
    );
    await rests(casey);
  });
});

describe('SYNC-589.1', () => {
  test.each(['before the request is approved', 'once it has joined'])(
    '[SYNC-589.1] each of two phones writes its own member’s account in one event, and then they rest: the second signed in %s',
    async (when) => {
      const invite = await taylorsBrisbane();
      const { taylor, A } = invite;
      await signsIn(taylor, TAYLORS_APPLE);
      const early = when === 'before the request is approved';
      const casey = await joins(invite, 'Casey', CASEY, {
        asked: async (phone) => {
          if (early) await signsIn(phone, CASEYS_APPLE);
        },
      });
      if (!early) await signsIn(casey, CASEYS_APPLE);

      await syncUntilRest(BRISBANE, taylor, casey);

      expect(await accountEvents(taylor)).toEqual([
        onlyTheAccount(A, TAYLOR, TAYLORS),
        onlyTheAccount(await deviceId(casey), CASEY, CASEYS),
      ]);
      for (const phone of [taylor, casey]) {
        expect(accountOn(phone, TAYLOR)).toEqual(TAYLORS);
        expect(accountOn(phone, CASEY)).toEqual(CASEYS);
        expect(accountOn(phone, BLAKE)).toBe('none');
      }
      for (let round = 0; round < 5; round += 1) {
        await rests(taylor);
        await rests(casey);
      }
    },
  );

  test('[SYNC-589.1] a phone in two groups writes in each the account of the member it stands for there', async () => {
    const { invite, taylor, casey } = await caseyIn();
    const member = randomId();
    await hasGroup(casey, TOKYO, 'Tokyo', { [member]: 'Casey' });
    await shares(casey, TOKYO);
    await signsIn(casey, CASEYS_APPLE);

    await sync(casey, TOKYO);
    await sync(casey, invite.brisbane);

    const by = await deviceId(casey);
    expect(await accountEvents(taylor)).toEqual([
      onlyTheAccount(by, CASEY, CASEYS),
    ]);
    expect(await accountEvents(casey, TOKYO)).toEqual([
      onlyTheAccount(by, member, {
        code: codeOf(CASEYS_APPLE, TOKYO),
        signedInAtMs: SIGNED_IN,
      }),
    ]);
  });

  /** Casey's phone, and a second one whose record in the roster names Casey too, both signed in. */
  async function twoOfCasey({ sameStamp = false } = {}) {
    const { invite, taylor, casey } = await caseyIn();
    const second = await joins(invite, 'Dana', null);
    await syncUntilRest(BRISBANE, taylor, casey, second);
    const represent = async (phone: Phone, ms: number) => {
      const id = await deviceId(phone);
      const entry = unitsOn(taylor, 'device', id)!.member;
      return {
        version: 1,
        stamp: await stampOf(taylor, ms),
        type: 'device',
        id,
        units: {
          member: {
            value: { ...(entry.value as object), memberId: CASEY },
            base: entry.stamp,
          },
        },
      };
    };
    await uploadAs(taylor, invite.key, [
      ...(sameStamp ? [await represent(casey, LATER + 1)] : []),
      await represent(second, LATER + 1),
    ]);
    await signsIn(casey, CASEYS_APPLE);
    await signsIn(second, TAYLORS_APPLE);
    return { taylor, casey, second };
  }

  test('[SYNC-589.1] of two phones of one member only the one whose record is the later one writes, once', async () => {
    const { taylor, casey, second } = await twoOfCasey();

    for (let round = 0; round < 5; round += 1)
      for (const phone of [casey, second]) await sync(phone);

    expect(await accountEvents(taylor)).toEqual([
      onlyTheAccount(await deviceId(second), CASEY, {
        code: codeOf(TAYLORS_APPLE),
        signedInAtMs: SIGNED_IN,
      }),
    ]);
  });

  test('[SYNC-589.1] of two phones of one member whose records have the same stamp neither writes', async () => {
    const { taylor, casey, second } = await twoOfCasey({ sameStamp: true });

    for (let round = 0; round < 3; round += 1)
      for (const phone of [casey, second]) await sync(phone);

    expect(await accountEvents(taylor)).toEqual([]);
  });

  test('[SYNC-589.1] a phone that took a member’s place over puts null for the account of the phone before it', async () => {
    const { invite, taylor, casey } = await caseyIn();
    await signsIn(casey, CASEYS_APPLE);
    await syncUntilRest(BRISBANE, taylor, casey);
    expect(accountOn(taylor, CASEY)).toEqual(CASEYS);
    const [had] = await accountEvents(taylor);

    const newer = await joins(invite, 'Newer', CASEY, { takeover: true });
    expect(accountOn(taylor, CASEY)).toEqual(CASEYS);

    await syncUntilRest(BRISBANE, newer, taylor);
    expect(await accountEvents(taylor)).toEqual([
      had,
      onlyTheAccount(await deviceId(newer), CASEY, null, had.content.stamp),
    ]);
    expect(accountOn(taylor, CASEY)).toBeNull();
  });

  test('[SYNC-589.1] a phone that took a member’s place over and is signed in writes its own sign-in', async () => {
    const { invite, taylor, casey } = await caseyIn();
    await signsIn(casey, CASEYS_APPLE);
    await syncUntilRest(BRISBANE, taylor, casey);

    const newer = await joins(invite, 'Newer', CASEY, {
      takeover: true,
      asked: (phone) =>
        signsIn(phone, CASEYS_APPLE, { signedInAtMs: SECOND_TIME }),
    });
    await syncUntilRest(BRISBANE, newer, taylor);

    const written = await accountEvents(taylor);
    expect(written.map(({ by }) => by)).toEqual([
      await deviceId(casey),
      await deviceId(newer),
    ]);
    expect(accountOn(taylor, CASEY)).toEqual({
      code: CASEYS_CODE,
      signedInAtMs: SECOND_TIME,
    });
  });

  test.each([
    { name: 'no one', memberId: null },
    {
      name: 'a member that the group does not have',
      memberId: '5d2c0e4f-8b1a-4c3d-9e7f-6a5b4c3d2e1f',
    },
  ])(
    '[SYNC-589.1] a phone whose record represents $name writes nothing',
    async ({ memberId }) => {
      const { invite, taylor, casey } = await caseyIn();
      const id = await deviceId(casey);
      const entry = unitsOn(taylor, 'device', id)!.member;
      await uploadAs(taylor, invite.key, [
        {
          version: 1,
          stamp: await stampOf(taylor, LATER + 1),
          type: 'device',
          id,
          units: {
            member: {
              value: memberId && { ...(entry.value as object), memberId },
              base: entry.stamp,
            },
          },
        },
      ]);
      await signsIn(casey, CASEYS_APPLE);

      for (let count = 0; count < 3; count += 1) await sync(casey);

      expect(await unsent(casey)).toEqual([]);
      expect(await accountEvents(taylor)).toEqual([]);
      expect(unitsOn(casey, 'device', id)!.member.value).toEqual(
        memberId && expect.objectContaining({ memberId }),
      );
    },
  );

  test('[SYNC-589.1] the phone that created the group writes nothing once another phone’s record represents its member', async () => {
    const { taylor, key, A } = await taylorsBrisbane();
    await sync(taylor);
    await uploadAs(taylor, key, [
      {
        version: 1,
        stamp: await stampOf(taylor, LATER + 1),
        type: 'device',
        id: randomId(),
        units: {
          member: {
            value: {
              memberId: TAYLOR,
              userId: randomId(),
              boxKey: 'cd'.repeat(32),
            },
          },
        },
      },
    ]);
    await signsIn(taylor, TAYLORS_APPLE);

    await sync(taylor);
    await rests(taylor);

    expect(unitsOn(taylor, 'device', A)).toBeUndefined();
    expect(await accountEvents(taylor)).toEqual([]);
  });
});

test('[SYNC-590.1] a sync goes on without a word on the account while the noted sign-in cannot be read', async () => {
  const { taylor, A } = await taylorsBrisbane();
  await sync(taylor);
  const names = new Set(taylor.state.store.keys());
  await signsIn(taylor, TAYLORS_APPLE);
  const note = [...taylor.state.store.keys()].find((name) => !names.has(name))!;
  await sync(taylor);
  const written = await accountEvents(taylor);
  expect(written).toEqual([onlyTheAccount(A, TAYLOR, TAYLORS)]);
  failSecureStoreReadsOf(taylor, note);
  await addExpense(taylor, { title: 'Dinner' });
  const from = mark();

  await sync(taylor);

  const [upload, ...more] = await uploads(taylor, from);
  expect(upload).toMatchObject({ status: 200, added: ['expense'] });
  expect(upload.events).toHaveLength(1);
  expect(more).toEqual([]);
  expect(await accountEvents(taylor)).toEqual(written);
  failSecureStoreReadsOf(taylor, null);
  await rests(taylor);
});

describe('SYNC-591.1', () => {
  /** What a sync keeps for itself: the events, what it has received, the cursor and the latest stamp. */
  const KEPT = [
    'sync_clock',
    'sync_groups',
    'sync_outbox',
    'sync_received',
    'sync_records',
    'sync_uploaded_events',
  ];
  type Rows = ReturnType<typeof everythingIn>;
  const rowsOf = (rows: Rows, table: string) =>
    rows[table].map((row) => JSON.parse(row) as Record<string, unknown>);

  /** Asserts that between the two states only this member's record and what a sync keeps differ. */
  function onlyTheRecordChanged(before: Rows, after: Rows, memberId: string) {
    const others = (rows: Rows) =>
      Object.fromEntries(
        Object.entries(rows).filter(([table]) => !KEPT.includes(table)),
      );
    expect(others(after)).toEqual(others(before));
    for (const table of ['sync_records', 'sync_received']) {
      const rest = (rows: Rows) =>
        rowsOf(rows, table).filter(({ id }) => id !== memberId);
      expect(rest(after)).toEqual(rest(before));
    }
    const ledgers = (rows: Rows) =>
      rowsOf(rows, 'sync_groups').map((row) => ({ ...row, cursor: 0 }));
    expect(ledgers(after)).toEqual(ledgers(before));
  }

  test('[SYNC-591.1] nothing but the member’s record changes on the phone that signs in or out, nor on the one that gets it, and no upload says that it adds something', async () => {
    const { taylor, casey } = await caseyIn();
    await addExpense(taylor, { title: 'Dinner' });
    await syncUntilRest(BRISBANE, taylor, casey);
    expect(await titles(casey)).toEqual(['Dinner']);
    // Later than every change so far: an app that took this for a change would show it.
    for (const phone of [taylor, casey]) setClock(phone, LATER + MINUTE);
    setApiTime(LATER + MINUTE);
    await syncUntilRest(BRISBANE, taylor, casey);

    for (const change of [
      () => signsIn(taylor, TAYLORS_APPLE),
      () => signsOut(taylor),
    ]) {
      const before = {
        taylor: everythingIn(taylor),
        casey: everythingIn(casey),
      };
      const count = (await storedEvents(BRISBANE)).length;
      const from = mark();
      await change();
      await sync(taylor);
      await sync(casey);
      expect(await storedEvents(BRISBANE)).toHaveLength(count + 1);

      onlyTheRecordChanged(before.taylor, everythingIn(taylor), TAYLOR);
      onlyTheRecordChanged(before.casey, everythingIn(casey), TAYLOR);
      const [upload, ...more] = await uploads(taylor, from);
      expect(more).toEqual([]);
      expect(upload.added).toBeUndefined();
      expect(await uploads(casey, from)).toEqual([]);
      // Neither phone asks the API for anything but the group's events.
      expect(
        sent()
          .slice(from)
          .filter(({ path }) => !path.startsWith(`/groups/${BRISBANE}/events`)),
      ).toEqual([]);
    }
  });
});
