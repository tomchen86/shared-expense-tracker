import {
  asks,
  endApprovalWorld,
  on,
  phoneOf,
  startApprovalWorld,
  taylorInvites,
  type Inviting,
} from '../acceptance/sharing-approval-app';
import {
  HOUR,
  addExpense,
  deviceId,
  keyEntry,
  keyOf,
  refusals,
  secureStoreEntry,
  sentBy,
  setClock,
  sync,
  titles,
  whenAnswered,
  type Phone,
} from '../acceptance/sync-loop-app';

// What else runs on the new phone while it receives another phone's data, beyond the
// acceptance tests of docs/specs/sharing/spec.md: a join of a group of that data, and
// another request that corrects the clock. The two phones of the move run at once against
// the real API, as in sharing-transfer-api.test.ts.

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

jest.mock('../../src/storage/expo', () => ({}));

// The phone's files, on this machine.
jest.mock('../../src/storage/expo-files', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const os = jest.requireActual<typeof import('node:os')>('node:os');
  const path = jest.requireActual<typeof import('node:path')>('node:path');
  return {
    createTemporaryDirectory: async () =>
      fs.mkdtempSync(path.join(os.tmpdir(), 'move-races-')),
    removePath: async (target: string) =>
      fs.rmSync(target, { recursive: true, force: true }),
    removeTemporaryFiles: async () => undefined,
    openDatabaseFile: async (file: string) =>
      jest
        .requireActual<typeof import('../../src/storage/node')>(
          '../../src/storage/node',
        )
        .openNodeDatabase(file),
    readFileBytes: async (file: string) =>
      new Uint8Array(fs.readFileSync(file)),
    writeFileBytes: async (file: string, bytes: Uint8Array) =>
      fs.writeFileSync(file, bytes),
  };
});

const NodeWebSocket = globalThis.WebSocket;

/** `WebSocket` as React Native gives it to the app: its third argument has the headers. */
class PhoneWebSocket extends NodeWebSocket {
  constructor(
    url: string | URL,
    protocols?: string | string[] | null,
    options?: { headers?: Record<string, string> },
  ) {
    super(url, {
      protocols: protocols ?? [],
      headers: options?.headers ?? {},
    } as unknown as string[]);
  }
}

beforeEach(async () => {
  mockBeforeRead = undefined;
  await startApprovalWorld();
  globalThis.WebSocket = PhoneWebSocket as typeof WebSocket;
});
afterEach(async () => {
  globalThis.WebSocket = NodeWebSocket;
  await endApprovalWorld();
});

/** A promise, and the function that settles it. */
function shown<V>() {
  let show!: (value: V) => void;
  const seen = new Promise<V>((resolve) => {
    show = resolve;
  });
  return { show, seen };
}

/** Another phone that has asked to join Brisbane, and that Taylor's phone has approved. */
async function approvedPhone(name: string, invite: Inviting): Promise<Phone> {
  const { taylor, brisbane } = invite;
  const phone = await phoneOf(name, invite);
  await asks(phone, invite);
  const applicant = await deviceId(phone);
  // Nothing unsent, and the cursor at the group's last number: an approval needs both.
  await sync(taylor);
  await sync(taylor);
  const request = (
    await on(taylor, () =>
      taylor.sharing.listReceivedJoinRequests(taylor.database, brisbane),
    )
  ).find((each) => each.deviceId === applicant)!;
  expect(
    await on(taylor, () =>
      taylor.sharing.approveJoinRequest(taylor.database, brisbane, request),
    ),
  ).toEqual({ outcome: 'approved' });
  return phone;
}

const joins = (phone: Phone, { code }: Inviting) =>
  on(phone, () => phone.sharing.askJoinResult(phone.database, code));

/** Dana's phone, which has joined Brisbane, and the invite it joined through. */
async function danaIn() {
  const invite = await taylorInvites();
  const old = await approvedPhone('Dana', invite);
  expect(await joins(old, invite)).toMatchObject({ outcome: 'joined' });
  await sync(old);
  return { invite, old };
}

/** The old phone moves to `fresh`, whose data `replaceLocalData` replaces, or fails to. */
async function receives(
  old: Phone,
  fresh: Phone,
  replaceLocalData: Parameters<
    Phone['sharing']['receiveMove']
  >[1]['replaceLocalData'],
) {
  const pairing = shown<string>();
  const code = shown<string>();
  const receiving = on(fresh, () =>
    fresh.sharing.receiveMove(fresh.database, {
      showPairing: pairing.show,
      showCode: code.show,
      confirm: async () => true,
      replaceLocalData,
    }),
  );
  const sending = pairing.seen.then((read) =>
    on(old, () =>
      old.sharing.sendMove(old.database, read, { askCode: () => code.seen }),
    ),
  );
  const received = await receiving;
  await sending;
  return received;
}

/** The phone joins until it has its keys, and waits for the content of the group's snapshot. */
async function joinsUpToTheContent(phone: Phone, invite: Inviting) {
  const waiting = shown<void>();
  const content = shown<void>();
  whenAnswered('GET', async () => undefined);
  whenAnswered('GET', () => {
    waiting.show();
    return content.seen;
  });
  const joining = joins(phone, invite);
  await waiting.seen;
  return { joining, content };
}

/** What the phone records in Brisbane reaches Taylor's phone. */
async function expectSyncs(phone: Phone, { taylor, brisbane }: Inviting) {
  expect(keyOf(phone, brisbane)).toEqual(keyOf(taylor, brisbane));
  await addExpense(phone, { title: 'Lunch' });
  await sync(phone);
  await sync(taylor);
  expect(await titles(taylor)).toContain('Lunch');
}

test('a move that cannot replace the data leaves the keys that a join under way has saved, and the ledger it joins syncs', async () => {
  const { invite, old } = await danaIn();
  const fresh = await approvedPhone('Dana K.', invite);
  let join!: Awaited<ReturnType<typeof joinsUpToTheContent>>;

  const received = await receives(old, fresh, async () => {
    join = await joinsUpToTheContent(fresh, invite);
    throw new Error('No room left on the phone');
  });

  expect(received).toEqual({ outcome: 'failed', reason: 'not-written' });
  expect(secureStoreEntry(fresh, keyEntry(invite.brisbane, 1))).toBeDefined();
  join.content.show();
  expect(await join.joining).toEqual({
    outcome: 'joined',
    groupId: invite.brisbane,
  });
  await expectSyncs(fresh, invite);
});

test('a join that ends while the failed move asks which joins are under way keeps its key', async () => {
  const { invite, old } = await danaIn();
  const fresh = await approvedPhone('Dana K.', invite);
  let joined: unknown;

  const received = await receives(old, fresh, async () => {
    const { joining, content } = await joinsUpToTheContent(fresh, invite);
    // The next read of what the join has saved is the failed move's.
    mockBeforeRead = async (key) => {
      if (key !== `join-keys.${invite.code}`) return;
      mockBeforeRead = undefined;
      content.show();
      joined = await joining;
    };
    throw new Error('No room left on the phone');
  });

  expect(joined).toEqual({ outcome: 'joined', groupId: invite.brisbane });
  expect(received).toEqual({ outcome: 'member', groups: ['Brisbane'] });
  await expectSyncs(fresh, invite);
});

test('a finish whose clock another request corrects after its stamps were checked is refused, and sent again with a new stamp', async () => {
  const { invite, old } = await danaIn();
  const { taylor } = invite;
  const fresh = await phoneOf('Newer', invite);
  const now = Date.now();

  const received = await receives(old, fresh, async (replace) => {
    setClock(fresh, now + HOUR);
    await fresh.database.transaction(replace);
    // The next transaction checks the stamps of the finish. As it ends, the refusal of
    // another request has the phone take the API's time.
    const { transaction } = fresh.database;
    fresh.database.transaction = async (work) => {
      fresh.database.transaction = transaction;
      const result = await transaction(work);
      await fresh.database.run('UPDATE device_identity SET clockOffsetMs = ?', [
        -HOUR,
      ]);
      return result;
    };
  });

  expect(received).toEqual({ outcome: 'moved' });
  expect(
    (await sentBy(fresh))
      .filter(({ path }) => path.endsWith('/finish'))
      .map(({ status }) => status),
  ).toEqual([401, 200]);
  await sync(taylor);
  expect(await refusals(taylor)).toEqual([]);
  await expectSyncs({ ...fresh, identity: { ...old.identity } }, invite);
});
