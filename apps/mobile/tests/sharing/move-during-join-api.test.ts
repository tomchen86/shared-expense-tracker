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
  addExpense,
  deviceId,
  keyEntry,
  keyOf,
  secureStoreEntry,
  sync,
  titles,
  whenAnswered,
  type Phone,
} from '../acceptance/sync-loop-app';

// A phone receives another phone's data while it is joining a group of that data itself, and
// the data cannot be replaced: beyond the acceptance tests of docs/specs/sharing/spec.md,
// where the join has ended by then. The two phones of the move run at once against the real
// API, as in sharing-transfer-api.test.ts.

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

// The phone's files, on this machine.
jest.mock('../../src/storage/expo-files', () => {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const os = jest.requireActual<typeof import('node:os')>('node:os');
  const path = jest.requireActual<typeof import('node:path')>('node:path');
  return {
    createTemporaryDirectory: async () =>
      fs.mkdtempSync(path.join(os.tmpdir(), 'move-during-join-')),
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

test('a move that cannot replace the data leaves the keys that a join under way has saved, and the ledger it joins syncs', async () => {
  const invite = await taylorInvites();
  const { taylor, brisbane } = invite;
  const old = await approvedPhone('Dana', invite);
  expect(await joins(old, invite)).toMatchObject({ outcome: 'joined' });
  await sync(old);
  const fresh = await approvedPhone('Dana K.', invite);

  const pairing = shown<string>();
  const code = shown<string>();
  const failed = shown<void>();
  let joining: ReturnType<typeof joins> | undefined;
  const receiving = on(fresh, () =>
    fresh.sharing.receiveMove(fresh.database, {
      showPairing: pairing.show,
      showCode: code.show,
      confirm: async () => true,
      replaceLocalData: async () => {
        // The join has its keys, and waits for the content of the group's snapshot.
        const waiting = shown<void>();
        whenAnswered('GET', async () => undefined);
        whenAnswered('GET', () => {
          waiting.show();
          return failed.seen;
        });
        joining = joins(fresh, invite);
        await waiting.seen;
        throw new Error('No room left on the phone');
      },
    }),
  );
  const sending = pairing.seen.then((read) =>
    on(old, () =>
      old.sharing.sendMove(old.database, read, { askCode: () => code.seen }),
    ),
  );

  expect(await receiving).toEqual({ outcome: 'failed', reason: 'not-written' });
  await sending;
  expect(secureStoreEntry(fresh, keyEntry(brisbane, 1))).toBeDefined();
  failed.show();
  expect(await joining).toEqual({ outcome: 'joined', groupId: brisbane });

  expect(keyOf(fresh, brisbane)).toEqual(keyOf(taylor, brisbane));
  await addExpense(fresh, { title: 'Lunch' });
  await sync(fresh);
  await sync(taylor);
  expect(await titles(taylor)).toContain('Lunch');
});
