import {
  asks,
  on,
  phoneOf,
  registered,
} from '../acceptance/sharing-approval-app';
import {
  LATER,
  approves,
  danaIn,
  danaKAsked,
  inAWorldOfMoves,
  personalTitles,
  sharesGroup,
  shown,
  transfers,
} from '../acceptance/sharing-move-app';
import {
  HOUR,
  addPersonalExpense,
  apiSql,
  copyOfData,
  deviceId,
  keyEntry,
  loseSeed,
  memberIds,
  loseAnswerOn,
  noAnswerOn,
  restart,
  secureStoreEntries,
  secureStoreEntry,
  sentBy,
  setClock,
  sync,
  takeKey,
  whenAnswered,
  type Phone,
} from '../acceptance/sync-loop-app';

// What a move or an import can come between while this phone has a request to join, beyond
// the acceptance tests of docs/specs/sharing/spec.md: the steps of a sending and of a join,
// the clock, the device identity, and the group keys in the secure store. Both phones run in
// Node against the real API, as in sharing-move-meets-join-api.test.ts.

/** What happens before a phone gets an entry of its secure store. */
let mockBeforeRead: ((key: string) => Promise<void>) | undefined;

jest.mock(
  'expo-secure-store',
  () => {
    const store = jest
      .requireActual<typeof import('../acceptance/sync-loop-app')>(
        '../acceptance/sync-loop-app',
      )
      .secureStoreOfStartingPhone();
    return {
      ...store,
      getItemAsync: async (key: string) => {
        await mockBeforeRead?.(key);
        return store.getItemAsync(key);
      },
    };
  },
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

/** The titles of the alerts that a phone has shown by itself, and what each says. */
const mockTold: string[] = [];
const mockSaid: string[] = [];

jest.mock('react-native/Libraries/Alert/Alert', () => ({
  __esModule: true,
  default: {
    alert: (title: string, text: string) => {
      mockTold.push(title);
      mockSaid.push(text);
    },
  },
}));

jest.mock('../../src/storage/expo', () => ({}));

jest.mock('../../src/storage/expo-files', () =>
  jest
    .requireActual<typeof import('../acceptance/files-on-this-machine')>(
      '../acceptance/files-on-this-machine',
    )
    .filesOnThisMachine(),
);

inAWorldOfMoves();
beforeEach(() => {
  mockBeforeRead = undefined;
  mockTold.length = 0;
  mockSaid.length = 0;
});

const NOT_MOVED = { outcome: 'failed', reason: 'not-written' };

/** The phone started last imports the copy: these modules are its own. */
async function imports(phone: Phone, copy: string) {
  const { importData } = jest.requireActual<
    typeof import('../../src/backup/import')
  >('../../src/backup/import');
  await on(phone, () =>
    importData(phone.database, copy, (replace) =>
      phone.database.transaction(replace),
    ),
  );
}

type Invite = Awaited<ReturnType<typeof danaIn>>['invite'];

/** The phone opens the link and presses Send Request, whatever comes of it. */
const sends = (phone: Phone, { code, secret }: Invite) =>
  on(phone, () =>
    phone.sharing.sendJoinRequest(
      phone.database,
      {
        code,
        secret,
        groupName: 'Brisbane',
        name: 'Dana K.',
        memberId: null,
        sent: 0,
      },
      phone.identity.userId,
      true,
      () => undefined,
    ),
  );

const asksForResult = (phone: Phone, { code }: Invite) =>
  on(phone, () => phone.sharing.askJoinResult(phone.database, code));

/**
 * The phone joins until it waits for the content of the snapshot, which comes with
 * `arrives`, or never does when that is called with false.
 */
async function startsToJoin(phone: Phone, invite: Invite) {
  const asked = shown<void>();
  const arrived = shown<boolean>();
  whenAnswered(
    'GET',
    async () => {
      asked.show();
      if (!(await arrived.seen)) throw new TypeError('Network request failed');
    },
    `/groups/${invite.brisbane}/snapshots/`,
  );
  const joining = asksForResult(phone, invite);
  await asked.seen;
  return (comes = true) => {
    arrived.show(comes);
    return joining;
  };
}

/**
 * The phone learns that it was approved, but gets no snapshot, and the app is ended and
 * started again: only its data and its secure store know of the approval.
 */
async function knowsAndRestarts(phone: Phone, invite: Invite) {
  setClock(phone, LATER);
  noAnswerOn('GET', `/groups/${invite.brisbane}/snapshot`);
  expect(await asksForResult(phone, invite)).toEqual({
    outcome: 'approved',
    reason: 'no-answer',
  });
  return restart(phone);
}

/** The phone has lost the seed of its device identity, and gets another one as it asks to join a group. */
async function getsAnotherIdentity(phone: Phone, invite: Invite) {
  const before = await deviceId(phone);
  await loseSeed(phone);
  expect(await sends(phone, invite)).toMatchObject({ kind: 'request' });
  expect(await deviceId(phone)).not.toBe(before);
}

/** What the phone has told by itself, once its database has nothing left to do. */
async function toldBy(phone: Phone) {
  await phone.database.transaction(async () => undefined);
  await new Promise((resolve) => setImmediate(resolve));
  return mockTold;
}

/** The entries for `groupId` and for joining under `code` in the phone's secure store. */
const entriesOf = (phone: Phone, groupId: string, code: string) =>
  secureStoreEntries(phone).filter(
    (name) => name.includes(groupId) || name.includes(code),
  );

test('a request sent from data that an import replaces before it is stored is neither stored nor sent', async () => {
  const { invite } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  // The file has the same user ID and the same device identity: only the count tells.
  await registered(fresh);
  const copy = await copyOfData(fresh);
  mockBeforeRead = async (key) => {
    if (!key.startsWith('device-seed.')) return;
    mockBeforeRead = undefined;
    await imports(fresh, copy);
  };

  expect(await sends(fresh, invite)).toMatchObject({ kind: 'blocked' });

  expect(await fresh.sharing.listJoinRequests(fresh.database)).toEqual([]);
  expect(
    (await sentBy(fresh)).filter(({ method }) => method === 'PUT'),
  ).toEqual([]);
});

test('a request that is not stored any more leaves the one sent after it under the same link alone', async () => {
  const { invite } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  await registered(fresh);
  const copy = await copyOfData(fresh);
  let later: ReturnType<typeof sends> | undefined;
  mockBeforeRead = async (key) => {
    if (!key.startsWith('device-seed.')) return;
    mockBeforeRead = undefined;
    await imports(fresh, copy);
    // The app is back, and the link is opened again.
    later = sends(fresh, invite);
  };

  expect(await sends(fresh, invite)).toMatchObject({ kind: 'blocked' });
  expect(await later).toMatchObject({ kind: 'request', request: { sent: 1 } });

  expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
    { code: invite.code, sent: 1 },
  ]);
});

test('a request that could not be stored leaves the join under way that an import did not end', async () => {
  const { invite, taylor, brisbane } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  await registered(fresh);
  const copy = await copyOfData(fresh);
  await approves(taylor, brisbane, await asks(fresh, invite));
  setClock(fresh, LATER);
  const arrives = await startsToJoin(fresh, invite);
  await imports(fresh, copy);
  const { transaction } = fresh.database;
  fresh.database.transaction = () => {
    fresh.database.transaction = transaction;
    return Promise.reject(new Error('disk I/O error'));
  };

  expect(await sends(fresh, invite)).toMatchObject({ kind: 'blocked' });

  expect(await arrives()).toMatchObject({ outcome: 'joined' });
});

test('the join of an earlier request gives way while the same link is being asked with again', async () => {
  const { invite, taylor, brisbane } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  await registered(fresh);
  const copy = await copyOfData(fresh);
  await approves(taylor, brisbane, await asks(fresh, invite));
  setClock(fresh, LATER);
  const arrives = await startsToJoin(fresh, invite);
  await imports(fresh, copy);
  const { transaction } = fresh.database;
  let earlier: unknown;
  // The snapshot comes just before the later request is stored.
  fresh.database.transaction = async (work) => {
    fresh.database.transaction = transaction;
    earlier = await arrives();
    return fresh.database.transaction(work);
  };

  // The API counts the phone as a member already.
  expect(await sends(fresh, invite)).toMatchObject({ kind: 'member' });
  expect(earlier).toEqual({ outcome: 'approved', reason: 'failed' });

  expect(await asksForResult(fresh, invite)).toMatchObject({
    outcome: 'joined',
  });
  expect(await fresh.sharing.listJoinRequests(fresh.database)).toEqual([]);
  expect(await toldBy(fresh)).toEqual([]);
});

test('nothing of the earlier join stays when the request that it gives way to cannot be stored', async () => {
  const { invite, taylor, brisbane } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  await registered(fresh);
  const copy = await copyOfData(fresh);
  await approves(taylor, brisbane, await asks(fresh, invite));
  setClock(fresh, LATER);
  const arrives = await startsToJoin(fresh, invite);
  expect(entriesOf(fresh, brisbane, invite.code)).not.toEqual([]);
  await imports(fresh, copy);
  const { transaction } = fresh.database;
  fresh.database.transaction = async () => {
    fresh.database.transaction = transaction;
    await arrives();
    throw new Error('disk I/O error');
  };

  expect(await sends(fresh, invite)).toMatchObject({ kind: 'blocked' });

  expect(entriesOf(fresh, brisbane, invite.code)).toEqual([]);
});

test.each([
  ['its question gets no answer', false],
  ['the answer cannot be written', true],
])(
  'a phone started again since it was approved says that it has not joined, and keeps nothing of it, when an import has replaced the data and %s',
  async (_, answered) => {
    const { invite, taylor, brisbane } = await danaIn();
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    // The file is from before the phone had a device identity.
    const copy = await copyOfData(fresh);
    await approves(taylor, brisbane, await asks(fresh, invite));
    const again = await knowsAndRestarts(fresh, invite);
    whenAnswered(
      'GET',
      async () => {
        await imports(again, copy);
        if (!answered) throw new TypeError('Network request failed');
        const { transaction } = again.database;
        again.database.transaction = () => {
          again.database.transaction = transaction;
          return Promise.reject(new Error('disk I/O error'));
        };
      },
      `/invites/${invite.code}/request`,
    );

    await asksForResult(again, invite).catch(() => undefined);

    expect(await toldBy(again)).toEqual(['Unable to Join Group']);
    expect(entriesOf(again, brisbane, invite.code)).toEqual([]);
  },
);

test.each<
  [string, (phone: Phone, invite: Invite, brings: () => Promise<void>) => void]
>([
  [
    'just before the phone hears that it was approved',
    (_, { code }, brings) =>
      whenAnswered('GET', brings, `/invites/${code}/request`),
  ],
  [
    'once the phone has saved the key of the group',
    (phone, { brisbane }, brings) => {
      const { transaction } = phone.database;
      phone.database.transaction = async (work) => {
        const result = await transaction(work);
        if (secureStoreEntry(phone, keyEntry(brisbane, 1))) {
          phone.database.transaction = transaction;
          await brings();
        }
        return result;
      };
    },
  ],
  [
    'just before the phone hears which snapshot there is',
    (_, { brisbane }, brings) =>
      whenAnswered('GET', brings, `/groups/${brisbane}/snapshot`),
  ],
  [
    'just before the phone hears of a snapshot whose key it does not have',
    (phone, { brisbane }, brings) =>
      whenAnswered(
        'GET',
        async () => {
          await brings();
          takeKey(phone, brisbane, 1);
        },
        `/groups/${brisbane}/snapshot`,
      ),
  ],
])(
  'a join gives no device identity to data that an import brings without one %s',
  async (_, meets) => {
    const { invite, taylor, brisbane } = await danaIn();
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    const copy = await copyOfData(fresh);
    await approves(taylor, brisbane, await asks(fresh, invite));
    setClock(fresh, LATER);
    const imported = shown<void>();
    meets(fresh, invite, async () => {
      await imports(fresh, copy);
      imported.show();
    });

    expect(await asksForResult(fresh, invite)).toMatchObject({
      outcome: 'approved',
    });

    await imported.seen;
    expect(await fresh.sharing.readDeviceIdentity(fresh.database)).toEqual({
      status: 'none',
    });
  },
);

test('an answer about a request changes none that a file has under the same code with another secret', async () => {
  const { invite } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  await asks(fresh, invite);
  const secretBecomes = (secret: string) =>
    fresh.database.run('UPDATE join_requests SET secret = ?', [secret]);
  const another = [...invite.secret].reverse().join('');
  await secretBecomes(another);
  const copy = await copyOfData(fresh);
  await secretBecomes(invite.secret);
  // As once a member has declined it.
  await apiSql()`DELETE FROM invite_join_requests WHERE code = ${invite.code}`;
  setClock(fresh, LATER);
  whenAnswered(
    'GET',
    () => imports(fresh, copy),
    `/invites/${invite.code}/request`,
  );

  expect(await asksForResult(fresh, invite)).toEqual({ outcome: 'declined' });

  expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
    { code: invite.code, secret: another, sent: 1, outcome: null },
  ]);
});

test.each([
  ['the phone was started again since it was approved', true],
  ['the phone hears only now that it was approved', false],
])(
  'a phone says nothing when the move has brought the very group that it was joining, and %s',
  async (_, knew) => {
    const { invite, taylor, dana, brisbane, fresh, N } = await danaKAsked();
    await approves(taylor, brisbane, N);
    const phone = knew ? await knowsAndRestarts(fresh, invite) : fresh;
    const path = `/invites/${invite.code}/request`;
    const asked = shown<void>();
    const replaced = shown<void>();
    const waits = async () => {
      asked.show();
      await replaced.seen;
      if (knew) throw new TypeError('Network request failed');
    };
    let asking: Promise<unknown> | undefined;

    const { received } = await transfers(dana, phone, {
      beforeWrite: async () => {
        whenAnswered('GET', waits, path);
        asking = asksForResult(phone, invite);
        await asked.seen;
      },
      afterWrite: async () => replaced.show(),
    });

    expect(received).toEqual({ outcome: 'moved' });
    expect(await asking).toEqual(
      knew
        ? { outcome: 'no-answer' }
        : { outcome: 'approved', reason: 'failed' },
    );
    expect(await toldBy(phone)).toEqual([]);
    expect(entriesOf(phone, brisbane, invite.code)).toEqual([
      keyEntry(brisbane, 1),
    ]);
  },
);

test.each([
  ['was done before the request', false],
  ['is said to be done again after an import has brought it back', true],
])(
  'the phone says to open the same link again when an import has replaced the data and an earlier move %s',
  async (_, again) => {
    const { invite, taylor, dana, brisbane } = await danaIn();
    const osaka = await sharesGroup(taylor, 'Osaka');
    const fresh = await phoneOf('Dana K.', invite);
    setClock(fresh, LATER);
    const { received, newer } = await transfers(dana, fresh, {
      afterWrite: async () => {
        if (again) loseAnswerOn('POST', '/transfers/');
      },
    });
    expect(received).toEqual({ outcome: again ? 'waiting' : 'moved' });
    const waiting = () =>
      newer.database.all<{ groupId: string }>(
        'SELECT groupId FROM sync_groups WHERE transferId IS NOT NULL',
      );
    expect(await waiting()).toEqual(again ? [{ groupId: brisbane }] : []);
    const copy = await copyOfData(newer);
    // The next sync sends the finish once more, if it has had no answer.
    await sync(newer, brisbane);
    expect(await waiting()).toEqual([]);
    await approves(
      taylor,
      osaka.brisbane,
      await asks(newer, osaka, { groupName: 'Osaka' }),
    );
    setClock(newer, LATER);
    const arrives = await startsToJoin(newer, osaka);
    await imports(newer, copy);
    await sync(newer, brisbane);
    expect(await waiting()).toEqual([]);

    await arrives(false);

    await toldBy(newer);
    // The API still counts the phone in Osaka: a new link would say so, and lead nowhere.
    expect(mockSaid).toEqual([
      'The data on this phone was replaced before this phone finished joining Osaka. To join, open the invite link again.',
    ]);
  },
);

test('a join that ends because the phone has got another device identity keeps nothing, and is not told of: no data was replaced', async () => {
  const { invite, taylor, brisbane } = await danaIn();
  const osaka = await sharesGroup(taylor, 'Osaka');
  const fresh = await phoneOf('Dana K.', invite);
  await approves(taylor, brisbane, await asks(fresh, invite));
  setClock(fresh, LATER);
  const arrives = await startsToJoin(fresh, invite);
  await getsAnotherIdentity(fresh, osaka);

  await arrives();

  expect(await toldBy(fresh)).toEqual([]);
  expect(entriesOf(fresh, brisbane, invite.code)).toEqual([]);
  expect(await fresh.sharing.listJoinRequests(fresh.database)).toMatchObject([
    { code: osaka.code, sent: 1 },
  ]);
});

test('the clock that the cancellation of a takeover corrects stays corrected when the move replaces the data', async () => {
  const { invite, taylor, dana, brisbane } = await danaIn();
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  const { Dana } = await memberIds(taylor, brisbane);
  await asks(fresh, invite, { memberId: Dana, takeover: true });
  const offset = async () => {
    const [{ ms }] = await fresh.database.all<{ ms: number }>(
      'SELECT clockOffsetMs AS ms FROM device_identity',
    );
    return Math.round(ms / HOUR);
  };
  const offsets: number[] = [];

  const { received } = await transfers(dana, fresh, {
    // The phone's clock goes wrong once it has opened the transfer.
    beforeReplace: async () => setClock(fresh, LATER + HOUR),
    beforeWrite: async () => void offsets.push(await offset()),
    afterWrite: async () => void offsets.push(await offset()),
  });

  expect(offsets).toEqual([-1, -1]);
  expect(received).toEqual({ outcome: 'moved' });
});

test('a move replaces nothing when the phone has got another device identity since it showed its QR code', async () => {
  const { invite, taylor, dana } = await danaIn();
  const osaka = await sharesGroup(taylor, 'Osaka');
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  await addPersonalExpense(fresh, 'Tea');

  const { received } = await transfers(dana, fresh, {
    beforeWrite: () => getsAnotherIdentity(fresh, osaka),
  });

  expect(received).toEqual(NOT_MOVED);
  expect(await personalTitles(fresh)).toEqual(['Tea']);
});

test('a move replaces nothing when a join that ends meanwhile deletes one of its keys', async () => {
  const { invite, taylor, dana, brisbane, fresh, N } = await danaKAsked();
  await addPersonalExpense(fresh, 'Tea');
  await approves(taylor, brisbane, N);
  setClock(fresh, LATER);
  noAnswerOn('GET', `/groups/${brisbane}/snapshot`);
  expect(await asksForResult(fresh, invite)).toEqual({
    outcome: 'approved',
    reason: 'no-answer',
  });
  const { 'Dana K.': member } = await memberIds(taylor, brisbane);
  const met: unknown[] = [];

  const { received } = await transfers(dana, fresh, {
    beforeWrite: async () => {
      met.push(secureStoreEntry(fresh, keyEntry(brisbane, 1)) !== undefined);
      await on(taylor, () =>
        taylor.sharing.removeMemberDevices(taylor.database, brisbane, member),
      );
      met.push(await asksForResult(fresh, invite));
    },
  });

  // The removal has ended the invite too.
  expect(met).toEqual([true, { outcome: 'invalid' }]);
  expect(received).toEqual(NOT_MOVED);
  expect(await personalTitles(fresh)).toEqual(['Tea']);
  expect(entriesOf(fresh, brisbane, invite.code)).toEqual([]);
});

test('a move that cancels a takeover whose join had stopped takes the keys of that join with it', async () => {
  const { invite, taylor, dana, brisbane } = await danaIn();
  await sharesGroup(dana, 'Osaka');
  const fresh = await phoneOf('Dana K.', invite);
  setClock(fresh, LATER);
  const { Dana } = await memberIds(taylor, brisbane);
  const N = await asks(fresh, invite, { memberId: Dana, takeover: true });
  await approves(taylor, brisbane, N);
  setClock(fresh, LATER);
  noAnswerOn('GET', `/groups/${brisbane}/snapshot`);
  expect(await asksForResult(fresh, invite)).toEqual({
    outcome: 'approved',
    reason: 'no-answer',
  });
  expect(entriesOf(fresh, brisbane, invite.code)).not.toEqual([]);
  // The phone is out of the group again, and has not heard of it.
  await on(taylor, () =>
    taylor.sharing.removeMemberDevices(taylor.database, brisbane, Dana),
  );

  const { received } = await transfers(dana, fresh);

  expect(received).toEqual({ outcome: 'moved' });
  expect(entriesOf(fresh, brisbane, invite.code)).toEqual([]);
});
