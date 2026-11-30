import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import { Alert } from 'react-native';
import { fireEvent, waitFor } from '@testing-library/react-native';
import { encrypt } from '@shared-expense/domain/crypto';
import { renameGroup } from '../../src/groups';
import { applySeed } from '../../src/shell/e2e-seed';
import { makeReadOnlyCopy, saveGroupKey } from '../../src/sync';
import {
  alertsShown,
  closeShareSheet,
  dataIn,
  dataRow,
  exportFrom,
  importFile,
  pressRow,
  removePhones,
  resetPhones,
  shareSheet,
  startOn,
  temporaryFiles,
} from './backup-app';
import { goBackFrom } from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import { isDisabled } from './ledger-group-expense-app';
import {
  API,
  T,
  apiAnswersNext,
  apiLosesNextAnswer,
  goOffline,
  goOnline,
  mistakes,
  received,
  removeSecureStoreEntry,
  removeWorld,
  resetWorld,
  secureStoreEntries,
} from './sharing-app';
import { startDecisionApi, syncs } from './sharing-decision-app';
import {
  keepAnswersBack,
  requestsHold,
  secondsPass,
} from './sharing-invite-app';
import { startRemovalApi } from './sharing-removal-app';
import {
  CONNECT,
  CONTINUE,
  CREATE,
  CREATE_INTRO,
  ENTER_INTRO,
  ENTER_NOTE,
  HOUR,
  NEW_CODE,
  NOT_SENT_YET,
  PERSONAL_NOTE,
  PIECE,
  PLACEHOLDER,
  QR_NAME,
  SCAN_NOTE,
  TOO_MUCH,
  UNABLE_TO_CREATE,
  WENT_WRONG,
  alertNumber,
  canPress,
  chunkUploads,
  close,
  codeField,
  codeShown,
  copyOn,
  danasPhone,
  dataOf,
  deviceOn,
  groupRequests,
  isChunkUpload,
  mark,
  moveButton,
  moveLines,
  moveRow,
  openMove,
  openedBundle,
  openedChunks,
  pressInMove,
  qrCodes,
  secretsOf,
  shownCode,
  startNewPhone,
  startTransferApi,
  transferOnApi,
  transferRequests,
  unsentOn,
  until,
  type SharedPhone,
  type SharedPhoneOptions,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { created } from './sync-app';
import {
  OTHER_DEVICE,
  apiDropsThisPhone,
  apiStores,
  groupIsFull,
  holdAnswers,
  releaseAnswers,
  startEventApi,
} from './sync-screens-app';

// Runs on iOS. The old phone's side of a transfer (SHARING-340.1 to 344.1, ADR-0048): the
// whole app starts on Dana's phone, which is in the shared ledger Brisbane and has synced
// (sharing-transfer-app), and the tests make a transfer code on Move to a New Phone and
// read what the app uploads. At the end, what a sync in flight does once an import has
// replaced the local data (SYNC-323.1).

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

const apiUrlBefore = process.env.EXPO_PUBLIC_API_URL;

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: T });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
  startTransferApi();
  process.env.EXPO_PUBLIC_API_URL = API;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  const wrong = mistakes();
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const plain = (lines: string[]) =>
  lines.map((line) => line.replace(/\s+/g, ' '));
const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const LUNCH = { title: 'Lunch', amount: '30', group: 'Brisbane' };

/** What the phone holds, besides what a sync writes of itself: when each ledger last synced. */
const besidesTheSync = ({ database }: { database: string }) =>
  Object.fromEntries(
    Object.entries(dataIn(database)).filter(
      ([table]) => table !== 'sync_groups',
    ),
  );

interface Started extends SharedPhone {
  app: Awaited<ReturnType<typeof startOn>>;
  brisbane: string;
}

/** Dana's phone with the app open on the Settings root, its sync at app open done. */
async function startDana(options?: SharedPhoneOptions): Promise<Started> {
  const dana = await danasPhone(options);
  const app = await startOn(dana.phone);
  await settle();
  await settle();
  return { ...dana, app, brisbane: dana.groups.Brisbane };
}

/** Presses the button that makes a code and waits for the code the screen then shows. */
async function createCode(button = CREATE, other?: string) {
  await pressInMove(button);
  await waitFor(() => {
    expect(codeShown()).toBeDefined();
    expect(codeShown()).not.toBe(other);
  });
  await settle();
  return codeShown()!;
}

/** An event of another phone that adds the member Evan to the group, as the API stores it. */
function evanEvent(group: string, key: Uint8Array) {
  const id = randomUUID();
  const content = created(
    'member',
    randomUUID(),
    { ms: T - 30_000, counter: 0, device: OTHER_DEVICE },
    { name: 'Evan', removed: false },
  );
  return {
    id,
    content: hex(
      encrypt({
        key,
        nonce: new Uint8Array(randomBytes(24)),
        plaintext: new Uint8Array(Buffer.from(JSON.stringify(content))),
        associatedData: new Uint8Array(
          Buffer.from(
            ['shared-expense/event/v1', group, id, OTHER_DEVICE, '1'].join(
              '\n',
            ),
          ),
        ),
      }),
    ),
  };
}

/** Another phone added a member to the group: one event the phone has yet to download. */
const otherPhoneAddsAMember = (group: string, key: Uint8Array) =>
  apiStores(group, OTHER_DEVICE, 1, [evanEvent(group, key)]);

/** The bundle the app uploaded since `from`, opened with the code the screen shows. */
function uploadedBundle(from: number, code: string) {
  const uploads = chunkUploads(from).filter(
    ({ transferId }) => transferId === secretsOf(code).transferId,
  );
  const bytes = openedChunks(
    uploads.map(({ content }) => content),
    code,
  );
  return { uploads, bytes, bundle: bytes && openedBundle(bytes) };
}

describe('SHARING-340.1', () => {
  test('[SHARING-340.1] offers to create a transfer code on a phone that is in a shared ledger, and sends nothing', async () => {
    await startDana();
    const from = mark();

    await openMove();

    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);
    expect(codeField()).toBeUndefined();
    expect(moveButton(CONTINUE)).toBeUndefined();
    expect(received().slice(from)).toEqual([]);
  });

  test('[SHARING-340.1] asks for a transfer code on a phone that was never used, and gives it no device identity', async () => {
    const { phone } = await startNewPhone();

    await openMove();

    expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]);
    expect(codeField()!.props.placeholder).toBe(PLACEHOLDER);
    expect(codeField()!.props.autoCorrect).toBe(false);
    expect(moveButton(CREATE)).toBeUndefined();
    expect(await deviceOn(phone)).toBeUndefined();
    expect(received()).toEqual([]);
  });

  test('[SHARING-340.1] asks for a transfer code on a phone whose only shared ledger is a read-only copy', async () => {
    const dana = await danasPhone({
      seed: { groups: [{ name: 'Tokyo' }] },
      then: (database, { groups }) =>
        makeReadOnlyCopy(database, groups.Brisbane, 'not-a-member'),
    });
    await startOn(dana.phone);

    await openMove();

    expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]);
  });

  test('[SHARING-340.1] changes to asking for a code, while open, once the last shared ledger becomes a read-only copy', async () => {
    const { brisbane } = await startDana();
    await openMove();
    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);

    apiDropsThisPhone(brisbane);
    await syncs();

    await waitFor(() =>
      expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]),
    );
  });
});

describe('SHARING-341.1', () => {
  test('[SHARING-341.1] syncs every shared ledger the phone is in before it uploads the first chunk', async () => {
    const dana = await startDana({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
    });
    await openMove();
    const from = mark();

    await createCode();

    const sent = received()
      .slice(from)
      .map(({ method, path }) => `${method} ${path}`);
    const firstChunk = sent.findIndex((line) =>
      line.startsWith('PUT /transfers/'),
    );
    for (const group of Object.values(dana.groups)) {
      const download = sent.findIndex((line) =>
        line.startsWith(`GET /groups/${group}/events`),
      );
      expect(download).toBeGreaterThanOrEqual(0);
      expect(download).toBeLessThan(firstChunk);
    }
  });

  test('[SHARING-341.1] says to connect, and uploads nothing, when the phone has no network', async () => {
    await startDana();
    await openMove();
    const before = alertsShown().length;
    const from = mark();
    goOffline();

    await pressInMove(CREATE);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_CREATE, CONNECT]);
    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);
    goOnline();
    expect(chunkUploads(from)).toEqual([]);
  });

  test('[SHARING-341.1] says to connect when the build names no API', async () => {
    const dana = await danasPhone();
    delete process.env.EXPO_PUBLIC_API_URL;
    await startOn(dana.phone);
    await openMove();
    const before = alertsShown().length;
    const from = mark();

    await pressInMove(CREATE);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_CREATE, CONNECT]);
    expect(received().slice(from)).toEqual([]);
  });

  test('[SHARING-341.1] makes no code while a change in a shared ledger cannot be sent', async () => {
    const dana = await danasPhone({
      then: async (database, { identity }) => {
        await applySeed(database, identity, { expenses: [LUNCH] });
      },
    });
    expect(await unsentOn(dana.phone)).toHaveLength(1);
    groupIsFull(dana.groups.Brisbane, true);
    await startOn(dana.phone);
    await settle();
    await openMove();
    const before = alertsShown().length;
    const from = mark();

    await pressInMove(CREATE);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_CREATE,
      NOT_SENT_YET,
    ]);
    expect(chunkUploads(from)).toEqual([]);
  });

  test('[SHARING-341.1] sends a change the phone made offline in the sync before it makes the code', async () => {
    const dana = await danasPhone({
      then: async (database, { identity }) => {
        await applySeed(database, identity, { expenses: [LUNCH] });
      },
    });
    goOffline();
    await startOn(dana.phone);
    await settle();
    goOnline();
    await openMove();
    const from = mark();

    await createCode();

    const sent = received()
      .slice(from)
      .map(({ method, path }) => `${method} ${path}`);
    const upload = sent.indexOf(`POST /groups/${dana.groups.Brisbane}/events`);
    expect(upload).toBeGreaterThanOrEqual(0);
    expect(upload).toBeLessThan(
      sent.findIndex((line) => line.startsWith('PUT /transfers/')),
    );
    expect(await unsentOn(dana.phone)).toEqual([]);
  });

  test('[SHARING-341.1] makes no code and shows no alert when the sync finds the phone removed: the screen asks for a code', async () => {
    const dana = await startDana();
    await openMove();
    const before = alertsShown().length;
    const from = mark();
    apiDropsThisPhone(dana.brisbane);

    await pressInMove(CREATE);

    await waitFor(() =>
      expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]),
    );
    expect(alertsShown()).toHaveLength(before);
    expect(chunkUploads(from)).toEqual([]);
    expect(await copyOn(dana.phone, dana.brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
  });

  test('[SHARING-341.1] makes a code while only a read-only copy has changes that were never sent', async () => {
    const dana = await startDana({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
      then: async (database, { groups }) => {
        await renameGroup(database, groups.Tokyo, 'Tokio');
        await renameGroup(database, groups.Tokyo, 'Tokyo');
        await makeReadOnlyCopy(database, groups.Tokyo, 'left');
      },
    });
    expect(await copyOn(dana.phone, dana.groups.Tokyo)).toMatchObject({
      unsent: 2,
    });
    await openMove();

    expect(await createCode()).toMatch(/^[0-9A-HJKMNP-TV-Z]{28}$/);
  });
});

describe('SHARING-342.1', () => {
  test('[SHARING-342.1] uploads one chunk that opens, with the code on the screen, to the export file of that moment and the key of the shared ledger', async () => {
    const dana = await danasPhone();
    otherPhoneAddsAMember(
      dana.groups.Brisbane,
      dana.keys[dana.groups.Brisbane],
    );
    await startOn(dana.phone);
    await settle();
    await openMove();
    const from = mark();

    const code = await createCode();

    const brisbane = dana.groups.Brisbane;
    const { uploads, bundle } = uploadedBundle(from, code);
    expect(chunkUploads(from)).toHaveLength(1);
    expect(uploads).toEqual([
      {
        transferId: secretsOf(code).transferId,
        index: 0,
        count: 1,
        // The phone has downloaded the one event the group has.
        groups: [{ groupId: brisbane, epoch: 1, cursor: 1 }],
        content: expect.any(String),
      },
    ]);
    expect(bundle).toBeDefined();
    expect(bundle!.keys).toEqual([
      { groupId: brisbane, epoch: 1, key: hex(dana.keys[brisbane]) },
    ]);
    expect(
      secureStoreEntries().find(({ key }) => key === `group-key.${brisbane}.1`)
        ?.value,
    ).toBe(hex(dana.keys[brisbane]));
    const { _export: exportedAt, ...tables } = dataOf(
      bundle!.file,
      dana.phone.temporary,
    );
    expect(exportedAt).toHaveLength(1);
    expect(tables).toEqual(dataIn(dana.phone.database));
    expect(tables.expenses.some((row) => row.includes('Coffee'))).toBe(true);
    expect(tables.groups.some((row) => row.includes('Brisbane'))).toBe(true);
  });

  test('[SHARING-342.1] cuts a larger bundle into chunks of 262,144 bytes and a last one, each under a nonce of its own, uploaded in order', async () => {
    await startDana({
      seed: {
        expenses: Array.from({ length: 900 }, (_, index) => ({
          title: `Coffee ${index + 1}`,
          amount: '4.5',
          date: '2026-11-18',
        })),
      },
    });
    await openMove();
    const from = mark();

    const code = await createCode();

    const { uploads, bytes, bundle } = uploadedBundle(from, code);
    expect(bundle).toBeDefined();
    const count = Math.ceil(bytes!.length / PIECE);
    expect(count).toBeGreaterThanOrEqual(3);
    expect(uploads.map(({ index }) => index)).toEqual(
      Array.from({ length: count }, (_, index) => index),
    );
    expect(uploads.every((upload) => upload.count === count)).toBe(true);
    expect(uploads.map(({ content }) => content.length / 2)).toEqual([
      ...Array.from({ length: count - 1 }, () => 262_144),
      bytes!.length - (count - 1) * PIECE + 41,
    ]);
    // Each chunk is the format version and then its nonce.
    expect(
      new Set(uploads.map(({ content }) => content.slice(2, 50))).size,
    ).toBe(count);
  });

  test('[SHARING-342.1] packs every key of a ledger the phone is in and none of a read-only copy, and names the ledger at its key epoch', async () => {
    const dana = await startDana({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
      then: async (database, { groups }) => {
        await saveGroupKey(database, {
          groupId: groups.Brisbane,
          epoch: 2,
          key: new Uint8Array(32).fill(2),
        });
        await makeReadOnlyCopy(database, groups.Tokyo, 'left');
      },
    });
    await openMove();
    const from = mark();

    const code = await createCode();

    const { uploads, bundle } = uploadedBundle(from, code);
    expect(bundle!.keys).toEqual([
      { groupId: dana.brisbane, epoch: 1, key: hex(dana.keys[dana.brisbane]) },
      { groupId: dana.brisbane, epoch: 2, key: '02'.repeat(32) },
    ]);
    expect(uploads[0].groups).toEqual([
      { groupId: dana.brisbane, epoch: 2, cursor: 0 },
    ]);
  });

  test('[SHARING-342.1] sends the code, the token, the bundle key, the seed, the group key and the data in no request', async () => {
    const dana = await startDana();
    await openMove();

    const code = await createCode();

    const { token, bundleKey } = secretsOf(code);
    expect(requestsHold(code)).toBe(false);
    expect(requestsHold(shownCode(code))).toBe(false);
    expect(requestsHold(token)).toBe(false);
    expect(requestsHold(bundleKey)).toBe(false);
    expect(requestsHold(dana.keys[dana.brisbane])).toBe(false);
    expect(requestsHold('Coffee')).toBe(false);
    // Whatever else the secure store keeps is the device's seed.
    for (const { key, value } of secureStoreEntries())
      if (!key.startsWith('group-key.'))
        expect(requestsHold(value)).toBe(false);
  });

  test('[SHARING-342.1] leaves the local data as it was, and no temporary file', async () => {
    const dana = await startDana();
    await openMove();
    const before = besidesTheSync(dana.phone);

    await createCode();

    expect(besidesTheSync(dana.phone)).toEqual(before);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });
});

describe('SHARING-343.1', () => {
  test('[SHARING-343.1] shows the QR code of the transfer link, the code in groups of four, when it expires, and Create New Code', async () => {
    await startDana();
    await openMove();

    const code = await createCode();

    expect(plain(moveLines())).toEqual([
      shownCode(code),
      'Expires at 3:32 PM',
      SCAN_NOTE,
      PERSONAL_NOTE,
      NEW_CODE,
    ]);
    expect(qrCodes()).toEqual([
      expect.objectContaining({
        value: `${API}/t#${code}`,
        accessibilityLabel: QR_NAME,
      }),
    ]);
    expect(moveButton(CREATE)).toBeUndefined();
  });

  test('[SHARING-343.1] still shows the same code after the screen was left and opened again, with no request', async () => {
    await startDana();
    await openMove();
    const code = await createCode();
    const from = mark();

    await goBackFrom('Move to a New Phone');
    await openMove();

    expect(codeShown()).toBe(code);
    expect(transferRequests(from)).toEqual([]);
  });

  test('[SHARING-343.1] shows no code after the app starts again', async () => {
    const dana = await startDana();
    await openMove();
    await createCode();

    await close(dana.app);
    await startOn(dana.phone);
    await openMove();

    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);
  });

  test('[SHARING-343.1] shows no code once it has expired', async () => {
    await startDana();
    await openMove();
    await createCode();

    await goBackFrom('Move to a New Phone');
    jest.setSystemTime(T + HOUR);
    await openMove();

    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);
  });

  test('[SHARING-343.1] makes another code with Create New Code, and the API holds the earlier transfer no longer', async () => {
    await startDana();
    await openMove();
    const first = await createCode();
    const from = mark();

    const second = await createCode(NEW_CODE, first);

    expect(second).not.toBe(first);
    expect(
      new Set(chunkUploads(from).map(({ transferId }) => transferId)),
    ).toEqual(new Set([secretsOf(second).transferId]));
    expect(transferOnApi(first)).toBeUndefined();
    expect(transferOnApi(second)).toBeDefined();
  });

  test('[SHARING-343.1] keeps showing the code it has when a new one cannot be made', async () => {
    await startDana();
    await openMove();
    const code = await createCode();
    const before = alertsShown().length;
    goOffline();

    await pressInMove(NEW_CODE);

    expect((await alertNumber(before + 1))[0]).toBe(UNABLE_TO_CREATE);
    goOnline();
    expect(codeShown()).toBe(code);
  });

  test('[SHARING-343.1] asks for a code once a new phone has taken this phone’s place', async () => {
    const dana = await startDana();
    await openMove();
    await createCode();

    apiDropsThisPhone(dana.brisbane, 'transfer');
    await close(dana.app);
    await startOn(dana.phone);
    await until(
      () => groupRequests(dana.brisbane).length > 0,
      'the sync at app open',
    );
    await settle();
    await openMove();

    await waitFor(() =>
      expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]),
    );
  });
});

describe('SHARING-344.1', () => {
  test('[SHARING-344.1] says the phone has too much data, and uploads nothing, when the bundle is over 256 chunks', async () => {
    const dana = await danasPhone({
      // One note of 68 MB: more than 256 chunks hold.
      then: (database) =>
        database.run(
          "UPDATE expenses SET note = hex(randomblob(34000000)) WHERE title = 'Coffee'",
        ),
    });
    await startOn(dana.phone);
    await settle();
    await openMove();
    const before = alertsShown().length;
    const from = mark();

    await pressInMove(CREATE);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_CREATE, TOO_MUCH]);
    expect(chunkUploads(from)).toEqual([]);
    expect(codeShown()).toBeUndefined();
  }, 120_000);

  test('[SHARING-344.1] says to connect, sends no later chunk, shows no code and leaves no temporary file when a chunk gets no answer', async () => {
    const dana = await startDana({
      seed: {
        expenses: Array.from({ length: 900 }, (_, index) => ({
          title: `Coffee ${index + 1}`,
          amount: '4.5',
          date: '2026-11-18',
        })),
      },
    });
    await openMove();
    const before = alertsShown().length;
    const from = mark();
    apiLosesNextAnswer(
      (request) => isChunkUpload(request) && request.path.endsWith('/chunks/1'),
    );

    await pressInMove(CREATE);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_CREATE, CONNECT]);
    expect(chunkUploads(from).map(({ index }) => index)).toEqual([0, 1]);
    expect(codeShown()).toBeUndefined();
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test.each([
    ['refuses the first chunk as stale', 409, '{"error":"transfer-stale"}'],
    ['answers 500', 500, ''],
    ['answers something else', 200, '{"ok":true}'],
  ])(
    '[SHARING-344.1] says something went wrong when the API %s',
    async (_, status, body) => {
      await startDana();
      await openMove();
      const before = alertsShown().length;
      apiAnswersNext(isChunkUpload, status, body);

      await pressInMove(CREATE);

      expect(await alertNumber(before + 1)).toEqual([
        UNABLE_TO_CREATE,
        WENT_WRONG,
      ]);
      expect(codeShown()).toBeUndefined();
    },
  );

  test('[SHARING-344.1] says something went wrong, and uploads nothing, when the secure store has no key of the ledger’s key epoch', async () => {
    const dana = await startDana();
    await openMove();
    const before = alertsShown().length;
    const from = mark();
    removeSecureStoreEntry(`group-key.${dana.brisbane}.1`);

    await pressInMove(CREATE);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_CREATE,
      WENT_WRONG,
    ]);
    expect(chunkUploads(from)).toEqual([]);
  });
});

describe('SHARING-358.1', () => {
  test('[SHARING-358.1] makes one code when Create Transfer Code is pressed twice', async () => {
    await startDana();
    await openMove();
    const from = mark();
    const button = moveButton(CREATE)!;

    await fireEvent.press(button);
    await fireEvent.press(button);
    await waitFor(() => expect(codeShown()).toBeDefined());
    await settle();

    expect(
      new Set(chunkUploads(from).map(({ transferId }) => transferId)).size,
    ).toBe(1);
  });

  test('[SHARING-358.1] disables Create Transfer Code and the rows of DATA while a code is being made', async () => {
    await startDana();
    await openMove();
    const release = keepAnswersBack(
      ({ method, path }) => method === 'PUT' && path.startsWith('/transfers/'),
    );

    await pressInMove(CREATE);
    await until(() => !canPress(CREATE), 'the screen to be busy');

    expect(canPress(CREATE)).toBe(false);
    await goBackFrom('Move to a New Phone');
    expect(isDisabled(dataRow('Export Data'))).toBe(true);
    expect(isDisabled(dataRow('Import Data'))).toBe(true);
    await release();
    await waitFor(() => expect(isDisabled(dataRow('Export Data'))).toBe(false));
  });

  test('[SHARING-358.1] disables Move to a New Phone while an export is in progress', async () => {
    await startDana();
    shareSheet('stays open');

    await pressRow('Export Data');

    expect(isDisabled(moveRow())).toBe(true);
    await closeShareSheet();
    await waitFor(() => expect(isDisabled(moveRow())).toBe(false));
  });
});

describe('SHARING-359.1', () => {
  test('[SHARING-359.1] gives up a chunk that gets no answer after 60 seconds, not before, and says to connect', async () => {
    await startDana();
    await openMove();
    const before = alertsShown().length;
    keepAnswersBack(
      ({ method, path }) => method === 'PUT' && path.startsWith('/transfers/'),
    );

    await pressInMove(CREATE);
    await secondsPass(59);
    expect(alertsShown()).toHaveLength(before);
    await secondsPass(1);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_CREATE, CONNECT]);
    expect(codeShown()).toBeUndefined();
  });
});

describe('SYNC-323.1', () => {
  const isDownload =
    (group: string) => (request: { method: string; path: string }) =>
      request.method === 'GET' &&
      request.path.startsWith(`/groups/${group}/events`);

  /** A page of a download with the one event of another phone that adds the member Evan. */
  const evanPage = (group: string, key: Uint8Array) =>
    JSON.stringify({
      events: [
        {
          ...evanEvent(group, key),
          sequence: 1,
          deviceId: OTHER_DEVICE,
          epoch: 1,
          receivedAtMs: T - 30_000,
        },
      ],
      more: false,
    });

  /**
   * Dana's phone, an export file of it, and its app open again with the download of its
   * sync at app open kept back. Only that download gets `answer`: a later round gets what
   * the API holds, which is no event.
   */
  async function syncHeldAfterExport(
    answer: (dana: SharedPhone) => { status: number; body: string },
  ) {
    const dana = await danasPhone();
    const brisbane = dana.groups.Brisbane;
    const { file } = await exportFrom(dana.phone);
    const { status, body } = answer(dana);
    apiAnswersNext(isDownload(brisbane), status, body);
    holdAnswers('GET');
    const from = mark();
    const app = await startOn(dana.phone);
    await until(
      () => groupRequests(brisbane, from).length > 0,
      'the download of the sync at app open',
    );
    return { dana, brisbane, file, app, from };
  }

  const NOT_A_MEMBER = () => ({
    status: 403,
    body: '{"error":"not-a-member"}',
  });

  test('[SYNC-323.1] writes nothing of a page that arrives after an import replaced the local data, and sends nothing more for that round', async () => {
    const { dana, brisbane, file, from } = await syncHeldAfterExport(
      ({ groups, keys }) => ({
        status: 200,
        body: evanPage(groups.Brisbane, keys[groups.Brisbane]),
      }),
    );

    await importFile(file);
    await releaseAnswers();
    await settle();
    await settle();

    const data = dataIn(dana.phone.database);
    expect(data.group_members.some((row) => row.includes('Evan'))).toBe(false);
    // The round that was in flight uploaded nothing and asked for no next page: every
    // request is a download from the file's cursor.
    expect(new Set(groupRequests(brisbane, from))).toEqual(
      new Set([`GET /groups/${brisbane}/events?after=0`]),
    );
  });

  test('[SYNC-323.1] does not make the ledger a read-only copy for a refusal that arrives after an import replaced the local data', async () => {
    const { dana, brisbane, file } = await syncHeldAfterExport(NOT_A_MEMBER);

    await importFile(file);
    await releaseAnswers();
    await settle();
    await settle();

    expect(await copyOn(dana.phone, brisbane)).toBeUndefined();
  });

  test('[SYNC-323.1] syncs the imported data from its own cursor the next time the app opens', async () => {
    const { dana, brisbane, file, app } =
      await syncHeldAfterExport(NOT_A_MEMBER);
    await importFile(file);
    await releaseAnswers();
    await settle();
    await close(app);
    const from = mark();

    await startOn(dana.phone);

    await waitFor(() =>
      expect(groupRequests(brisbane, from)[0]).toBe(
        `GET /groups/${brisbane}/events?after=0`,
      ),
    );
    expect(await copyOn(dana.phone, brisbane)).toBeUndefined();
  });
});
