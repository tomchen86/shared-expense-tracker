import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { Alert } from 'react-native';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import {
  boxPublicKey,
  deriveKey,
  encrypt,
  sealBox,
} from '@shared-expense/domain/crypto';
import { renameGroup } from '../../src/groups';
import { applySeed } from '../../src/shell/e2e-seed';
import {
  applySyncEvents,
  makeReadOnlyCopy,
  saveGroupKey,
} from '../../src/sync';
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
import {
  goBackFrom,
  isOpen,
  openGroup,
  screenOf,
  textsOn,
} from './group-details-app';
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
  registeredKeyOf,
  removeSecureStoreEntry,
  removeWorld,
  resetWorld,
  secureStoreEntries,
  verifies,
  type Received,
} from './sharing-app';
import {
  CODE_A,
  S,
  WEEK,
  startDecisionApi,
  syncs,
} from './sharing-decision-app';
import {
  inviteLinksOpen,
  forgetLinks,
  receiveLink,
} from './sharing-invite-link-app';
import { keepAnswersBack, requestsHold } from './sharing-invite-app';
import {
  apiAnswersRemoval,
  revocations,
  startRemovalApi,
} from './sharing-removal-app';
import {
  BAD_QR,
  CAMERA_NEEDED,
  CAMERA_PURPOSE,
  CAMERA_PURPOSE_IN_CHINESE,
  CANCEL,
  CHECK_NEW_PHONE,
  CODE_FIELD,
  CONNECT,
  CONTINUE,
  ENTER_CODE,
  HOUR,
  INCORRECT,
  LOST_ON_OLD,
  MOVE,
  MOVED_BANNER,
  MOVE_COMPLETE,
  NOT_A_MOVE_CODE,
  NOT_REACHED,
  NOT_SENT_YET,
  PASTE_FIELD,
  PASTE_NOTE,
  PASTE_PLACEHOLDER,
  PIECE,
  PREPARING,
  RECEIVE_HOW,
  RECEIVE_INTRO,
  RECEIVE_NOTE,
  SCAN,
  SCANNER_HINT,
  SCANNER_NAME,
  SCANNER_TITLE,
  SEND_HOW,
  SEND_INTRO,
  SHOW,
  STARTING,
  STOPPED_ON_NEW,
  TITLE,
  TOO_MUCH,
  UNABLE_TO_MOVE,
  WAITING_FOR_NEW,
  WENT_WRONG,
  alertNumber,
  approvals,
  cameraIs,
  canPress,
  close,
  connected,
  connections,
  copyOn,
  danasPhone,
  dataOf,
  groupRequests,
  isApproval,
  mark,
  messagesHold,
  moveButton,
  moveField,
  moveLines,
  moveRow,
  newPhoneShowsQr,
  openMove,
  pairingOf,
  peerLeaves,
  peerSends,
  pressInMove,
  roomMistakes,
  roomsCannotBeReached,
  scan,
  scannerIsOpen,
  scannerSettings,
  screenIsKeptOn,
  sending,
  startTransferApi,
  theConnection,
  timesAskedForTheCamera,
  transferOnApi,
  typeIn,
  unsentOn,
  until,
  userAnswersTheCameraPrompt,
  type NewPhone,
  type SharedPhone,
  type SharedPhoneOptions,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { changed, created, relayed } from './sync-app';
import {
  OTHER_DEVICE,
  apiDropsThisPhone,
  apiStores,
  groupIsFull,
  holdAnswers,
  releaseAnswers,
  startEventApi,
} from './sync-screens-app';

// Runs on iOS. The old phone's side of a move (SHARING-340.2 to 385.1, ADR-0051): the whole
// app starts on Dana's phone, which is in the shared ledger Brisbane and has synced
// (sharing-transfer-app). The test plays the new phone, which shows a QR code
// (`newPhoneShowsQr`): the tests read its pairing code on Move to a New Phone, with the
// app's scanner or by pasting it, and read what the app sends to the API and through the
// room. At the end, what a sync in flight does once an import has replaced the local data
// (SYNC-323.2).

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

jest.mock(
  'expo-camera',
  () =>
    jest.requireActual<typeof import('./sharing-transfer-app')>(
      './sharing-transfer-app',
    ).camera,
  { virtual: true },
);

jest.mock(
  'expo-keep-awake',
  () =>
    jest.requireActual<typeof import('./sharing-transfer-app')>(
      './sharing-transfer-app',
    ).keepAwake,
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
  const wrongInTheRoom = roomMistakes();
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
  expect(wrongInTheRoom).toEqual([]);
});

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const unhex = (text: string) => new Uint8Array(Buffer.from(text, 'hex'));
const utf8 = (text: string) => new Uint8Array(Buffer.from(text, 'utf8'));
const LUNCH = { title: 'Lunch', amount: '30', group: 'Brisbane' };

/** The old phone's side of the screen (SHARING-340.2); the text field shows no text. */
const SEND_LINES = [SEND_INTRO, SEND_HOW, SCAN, PASTE_NOTE, CONTINUE];
/** The new phone's side. */
const RECEIVE_LINES = [RECEIVE_INTRO, RECEIVE_HOW, SHOW, RECEIVE_NOTE];
/** An invite link, which is no pairing code (SHARING-363.1). */
const INVITE_LINK =
  'https://api.example.com/i/3q2-7wEjRWeJq83vEjRWeA#3q2-7wEjRWeJq83vEjRWeA';

/** What the local data holds, besides what a sync writes of itself: when each ledger last synced. */
const besidesTheSync = ({ database }: { database: string }) =>
  Object.fromEntries(
    Object.entries(dataIn(database)).filter(
      ([table]) => table !== 'sync_groups',
    ),
  );

const isDownloadOf =
  (group: string) => (request: { method: string; path: string }) =>
    request.method === 'GET' &&
    request.path.startsWith(`/groups/${group}/events`);
const isKeysRequest = (request: { method: string; path: string }) =>
  request.method === 'GET' && /^\/groups\/[^/]+\/keys(\?|$)/.test(request.path);
const isUploadTo = (group: string) => (request: Received) =>
  request.method === 'POST' && request.path === `/groups/${group}/events`;

/** Lets `ms` pass on the phone, running the timers that come due. */
const msPass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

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

/**
 * Dana's phone with Coffee's note 694,000 characters long: its bundle is about three and
 * a half chunks, so it is cut into four (the export file of Dana's phone is 225,280 bytes
 * without the note).
 */
const FOUR_CHUNKS: SharedPhoneOptions = {
  then: (database) =>
    database.run(
      "UPDATE expenses SET note = hex(randomblob(347000)) WHERE title = 'Coffee'",
    ),
};

/** 900 expenses: a bundle larger than one chunk. */
const NINE_HUNDRED: SharedPhoneOptions = {
  seed: {
    expenses: Array.from({ length: 900 }, (_, index) => ({
      title: `Coffee ${index + 1}`,
      amount: '4.5',
      date: '2026-11-18',
    })),
  },
};

/** Opens the scanner and has it read the QR code of the test's new phone: "Dana 的手機讀到 P". */
async function read(pairing: string) {
  await pressInMove(SCAN);
  await waitFor(() => expect(scannerIsOpen()).toBe(true));
  await scan(pairing);
}

/** Pastes `text` into Code from New Phone. */
const paste = (text: string) => typeIn(PASTE_FIELD, text);

/** Reads P and waits until the phone asks for the digits: "準備好了". */
async function prepared(peer = newPhoneShowsQr(), pairing = peer.pairing) {
  await read(pairing);
  await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
  await settle();
  return peer;
}

/** Types the digits and presses the button that moves the phone. */
async function move(code = '482915') {
  await typeIn(CODE_FIELD, code);
  await pressInMove(MOVE);
}

/** …and waits until the new phone has every chunk. */
async function sent(peer: NewPhone) {
  await move(peer.code);
  await until(
    () => peer.count !== undefined && peer.chunks.length === peer.count,
    'every chunk',
  );
  await settle();
}

/** Dana's phone sends four chunks, and the new phone has acknowledged the first: "Sending… 25%". */
async function sendingAt25() {
  const dana = await startDana(FOUR_CHUNKS);
  await openMove();
  const peer = await prepared();
  peer.acknowledges = false;
  await move();
  await until(() => peer.chunks.length === 1, 'chunk 0');
  await peerSends({ type: 'ack', index: 0 });
  await until(() => peer.chunks.length === 2, 'chunk 1');
  await waitFor(() => expect(moveLines()[0]).toBe(sending(25)));
  return { dana, peer };
}

/** The phone's seed, which its secure store keeps (SHARING-20.1). */
function seedInTheSecureStore() {
  const entry = secureStoreEntries().find(({ key }) =>
    key.startsWith('device-seed.'),
  );
  if (!entry) throw new Error('The secure store holds no seed');
  return unhex(entry.value);
}

/** The phone's box secret key (SHARING-136.1) and its public key in hexadecimal. */
const boxSecretOfThePhone = () =>
  deriveKey({
    secret: seedInTheSecureStore(),
    purpose: 'shared-expense/device/box/v1',
  });
const boxKeyOfThePhone = () => hex(boxPublicKey(boxSecretOfThePhone()));

/** An event of another phone, as the API stores it: `content` encrypted under `key` of `epoch`. */
function eventOf(group: string, key: Uint8Array, content: unknown, epoch = 1) {
  const id = randomUUID();
  return {
    id,
    content: hex(
      encrypt({
        key,
        nonce: new Uint8Array(randomBytes(24)),
        plaintext: utf8(JSON.stringify(content)),
        associatedData: utf8(
          [
            'shared-expense/event/v1',
            group,
            id,
            OTHER_DEVICE,
            String(epoch),
          ].join('\n'),
        ),
      }),
    ),
  };
}

/** An event of another phone that adds the member Evan to the group, as the API stores it. */
const evanEvent = (group: string, key: Uint8Array, epoch = 1) =>
  eventOf(
    group,
    key,
    created(
      'member',
      randomUUID(),
      { ms: T - 30_000, counter: 0, device: OTHER_DEVICE },
      { name: 'Evan', removed: false },
    ),
    epoch,
  );

/** Another phone added a member to the group: one event the phone has yet to download. */
const otherPhoneAddsAMember = (group: string, key: Uint8Array) =>
  apiStores(group, OTHER_DEVICE, 1, [evanEvent(group, key)]);

const ROTATION = 'shared-expense/group-key/rotation/v1';

/**
 * Another member's phone gave Brisbane a new key, of key epoch 2: the API holds an event
 * under it, which this phone has yet to download, and the box of that key for this phone,
 * which its next question for keys gets (SHARING-272.1, SHARING-278.2).
 */
function anotherPhoneRotated(dana: SharedPhone) {
  const brisbane = dana.groups.Brisbane;
  const key = new Uint8Array(randomBytes(32));
  const [sequence] = apiStores(brisbane, OTHER_DEVICE, 2, [
    evanEvent(brisbane, key, 2),
  ]);
  const sender = new Uint8Array(randomBytes(32));
  apiAnswersRemoval('keys', 200, {
    keys: [
      {
        epoch: 2,
        senderKey: hex(boxPublicKey(sender)),
        box: hex(
          sealBox({
            senderSecretKey: sender,
            recipientPublicKey: unhex(boxKeyOfThePhone()),
            context: utf8([ROTATION, brisbane, dana.device, '2'].join('\n')),
            salt: deriveKey({ secret: dana.keys[brisbane], purpose: ROTATION }),
            nonce: new Uint8Array(randomBytes(24)),
            plaintext: utf8(
              JSON.stringify({ keys: [{ epoch: 2, key: hex(key) }] }),
            ),
          }),
        ),
      },
    ],
    more: false,
  });
  return { key, sequence };
}

/** The index in `received()` of the first request since `from` that `which` picks; -1 when none. */
const indexOf = (which: (request: Received) => boolean, from = 0) =>
  received().findIndex((request, index) => index >= from && which(request));

const stopped = (peer: NewPhone) =>
  peer.texts().some((text) => JSON.stringify(text) === '{"type":"stop"}');

describe('SHARING-340.2', () => {
  test('[SHARING-340.2] shows the old phone’s side on a phone that is in a shared ledger, sends nothing and asks nothing about the camera', async () => {
    await startDana();
    cameraIs('undetermined');
    const from = mark();

    await openMove();

    expect(moveLines()).toEqual(SEND_LINES);
    expect(moveButton(SCAN)).toBeDefined();
    expect(moveButton(CONTINUE)).toBeDefined();
    expect(moveButton(SHOW)).toBeUndefined();
    const field = moveField(PASTE_FIELD)!;
    expect(field.props.placeholder).toBe(PASTE_PLACEHOLDER);
    expect(field.props.autoCorrect).toBe(false);
    expect(field.props.autoCapitalize).toBe('none');
    expect(received().slice(from)).toEqual([]);
    expect(timesAskedForTheCamera()).toBe(0);
  });

  test('[SHARING-340.2] changes to the new phone’s side, while open, once the last shared ledger becomes a read-only copy', async () => {
    const { brisbane } = await startDana();
    await openMove();
    expect(moveLines()).toEqual(SEND_LINES);

    apiDropsThisPhone(brisbane);
    await syncs();

    await waitFor(() => expect(moveLines()).toEqual(RECEIVE_LINES));
  });
});

describe('SHARING-376.2', () => {
  test('[SHARING-376.2] asks the system once, the first time, then covers the screen with the scanner, which reads only QR codes, and sends nothing', async () => {
    await startDana();
    cameraIs('undetermined');
    userAnswersTheCameraPrompt('granted');
    await openMove();
    const from = mark();

    await pressInMove(SCAN);

    await waitFor(() => expect(isOpen(SCANNER_TITLE)).toBe(true));
    expect(timesAskedForTheCamera()).toBe(1);
    expect(scannerIsOpen()).toBe(true);
    expect(
      within(screenOf(SCANNER_TITLE)).getByLabelText(SCANNER_NAME),
    ).toBeDefined();
    expect(textsOn(SCANNER_TITLE)).toEqual([SCANNER_HINT, CANCEL]);
    expect(
      within(screenOf(SCANNER_TITLE)).getByRole('button', { name: CANCEL }),
    ).toBeDefined();
    expect(scannerSettings()).toEqual({ barcodeTypes: ['qr'] });
    expect(received().slice(from)).toEqual([]);
  });

  test('[SHARING-376.2] opens the scanner without asking when the system already allows the camera', async () => {
    await startDana();
    await openMove();

    await pressInMove(SCAN);

    await waitFor(() => expect(scannerIsOpen()).toBe(true));
    expect(isOpen(SCANNER_TITLE)).toBe(true);
    expect(timesAskedForTheCamera()).toBe(0);
  });

  test('[SHARING-376.2] closes the scanner once it reads P, and starts with the sync', async () => {
    const { brisbane } = await startDana();
    await openMove();
    const peer = newPhoneShowsQr();
    const from = mark();

    await read(peer.pairing);

    await waitFor(() => expect(scannerIsOpen()).toBe(false));
    expect(isOpen(SCANNER_TITLE)).toBe(false);
    await waitFor(() =>
      expect(indexOf(isDownloadOf(brisbane), from)).toBeGreaterThanOrEqual(
        from,
      ),
    );
  });

  test('[SHARING-376.2] starts once when the scanner reports P three times in a row', async () => {
    const { brisbane } = await startDana();
    await openMove();
    const peer = newPhoneShowsQr();
    const from = mark();
    const before = connections().length;

    await pressInMove(SCAN);
    await waitFor(() => expect(scannerIsOpen()).toBe(true));
    await scan(peer.pairing, 3);
    await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
    await settle();
    await settle();

    expect(received().slice(from).filter(isDownloadOf(brisbane))).toHaveLength(
      1,
    );
    expect(connections().slice(before)).toHaveLength(1);
  });

  test.each([
    ['an invite link', INVITE_LINK],
    ['hello', 'hello'],
  ])(
    '[SHARING-376.2] stays open and says so when it reads a QR code of %s, sends nothing, then starts with P',
    async (_, text) => {
      const { brisbane } = await startDana();
      await openMove();
      const peer = newPhoneShowsQr();
      const from = mark();
      await pressInMove(SCAN);
      await waitFor(() => expect(scannerIsOpen()).toBe(true));

      await scan(text);

      expect(scannerIsOpen()).toBe(true);
      await waitFor(() =>
        expect(textsOn(SCANNER_TITLE)).toEqual([
          SCANNER_HINT,
          NOT_A_MOVE_CODE,
          CANCEL,
        ]),
      );
      expect(received().slice(from)).toEqual([]);

      await scan(peer.pairing);

      await waitFor(() => expect(scannerIsOpen()).toBe(false));
      await waitFor(() =>
        expect(indexOf(isDownloadOf(brisbane), from)).toBeGreaterThanOrEqual(
          from,
        ),
      );
    },
  );

  test('[SHARING-376.2] tells iOS why the app asks for the camera', () => {
    // The text of the system's prompt comes from the app's configuration: the camera
    // package's own option, or the key it writes.
    const { expo } = JSON.parse(
      fs.readFileSync(path.join(__dirname, '../../app.json'), 'utf8'),
    ) as {
      expo: {
        plugins?: unknown[];
        ios?: { infoPlist?: { NSCameraUsageDescription?: string } };
      };
    };
    const plugin = (expo.plugins ?? []).find(
      (each): each is [string, { cameraPermission?: string }] =>
        Array.isArray(each) && each[0] === 'expo-camera',
    );
    const given = [
      plugin?.[1]?.cameraPermission,
      expo.ios?.infoPlist?.NSCameraUsageDescription,
    ].filter((text) => text !== undefined);

    expect(given.length).toBeGreaterThan(0);
    for (const text of given) expect(text).toBe(CAMERA_PURPOSE);
  });

  test.each([
    ['en', CAMERA_PURPOSE],
    ['zh-Hant', CAMERA_PURPOSE_IN_CHINESE],
  ])(
    '[SHARING-376.2] tells iOS why in the interface language %s',
    (language, purpose) => {
      const { ios } = JSON.parse(
        fs.readFileSync(
          path.join(__dirname, `../../locales/${language}.json`),
          'utf8',
        ),
      ) as { ios: { NSCameraUsageDescription?: string } };

      expect(ios.NSCameraUsageDescription).toBe(purpose);
    },
  );

  test('[SHARING-376.2] closes the scanner with Cancel and sends nothing', async () => {
    await startDana();
    await openMove();
    await pressInMove(SCAN);
    await waitFor(() => expect(isOpen(SCANNER_TITLE)).toBe(true));
    const from = mark();

    await fireEvent.press(
      within(screenOf(SCANNER_TITLE)).getByRole('button', { name: CANCEL }),
    );
    await settle();

    await waitFor(() => expect(isOpen(SCANNER_TITLE)).toBe(false));
    expect(scannerIsOpen()).toBe(false);
    expect(moveLines()).toEqual(SEND_LINES);
    expect(received().slice(from)).toEqual([]);
  });

  test.each([
    ['the user does not allow it when asked', 'undetermined', 1],
    ['the system already does not allow it', 'denied', 0],
  ] as const)(
    '[SHARING-376.2] opens no scanner and says camera access is needed when %s',
    async (_, status, asked) => {
      await startDana();
      cameraIs(status);
      userAnswersTheCameraPrompt('denied');
      await openMove();
      const before = alertsShown().length;

      await pressInMove(SCAN);

      expect(await alertNumber(before + 1)).toEqual(CAMERA_NEEDED);
      expect(timesAskedForTheCamera()).toBe(asked);
      expect(scannerIsOpen()).toBe(false);
      expect(isOpen(SCANNER_TITLE)).toBe(false);
    },
  );

  test.each([
    ['P', (pairing: string) => pairing],
    // What a transfer code's link was: the app took it before a move started in the app.
    ['a transfer code', () => '0123456789ABCDEFGHJKMNPQRSTV'],
  ])(
    '[SHARING-376.2] opens neither Move to a New Phone nor Join Group for a link with %s, and sends nothing',
    async (_, after) => {
      forgetLinks();
      await startDana();
      const peer = newPhoneShowsQr();
      const from = mark();

      await receiveLink(`shared-expense-tracker://t#${after(peer.pairing)}`);
      await settle();

      expect(isOpen(TITLE)).toBe(false);
      expect(inviteLinksOpen()).toBe(0);
      expect(received().slice(from)).toEqual([]);
      expect(connections()).toEqual([]);
    },
  );
});

describe('SHARING-347.2', () => {
  test.each([
    ['nothing', ''],
    ['an invite link', INVITE_LINK],
    ['P without its last character', 'P-'],
  ])(
    '[SHARING-347.2] keeps Continue disabled when the field holds %s',
    async (_, text) => {
      await startDana();
      await openMove();
      const peer = newPhoneShowsQr();

      await paste(text === 'P-' ? peer.pairing.slice(0, -1) : text);

      expect(moveButton(CONTINUE)).toBeDefined();
      expect(canPress(CONTINUE)).toBe(false);
    },
  );

  test.each([
    ['P', (pairing: string) => pairing],
    ['P with a line break before and after it', (p: string) => `\n${p}\n`],
  ])(
    '[SHARING-347.2] lets Continue be pressed when the field holds %s, and keeps what was pasted',
    async (_, pasted) => {
      await startDana();
      await openMove();
      const text = pasted(newPhoneShowsQr().pairing);

      await paste(text);

      expect(canPress(CONTINUE)).toBe(true);
      expect(moveField(PASTE_FIELD)!.props.value).toBe(text);
    },
  );

  test('[SHARING-347.2] goes on with the pasted P when Continue is pressed: the sync, then the connection to X, and no camera', async () => {
    const { brisbane } = await startDana();
    cameraIs('undetermined');
    await openMove();
    const peer = newPhoneShowsQr();
    const from = mark();

    await paste(peer.pairing);
    await pressInMove(CONTINUE);

    await waitFor(() => expect(connections()).toHaveLength(1));
    const download = indexOf(isDownloadOf(brisbane), from);
    expect(download).toBeGreaterThanOrEqual(from);
    expect(download).toBeLessThan(theConnection().after);
    expect(theConnection().transferId).toBe(peer.transferId);
    expect(timesAskedForTheCamera()).toBe(0);
  });
});

describe('SHARING-341.3', () => {
  test('[SHARING-341.3] syncs every shared ledger the phone is in before it connects to the room', async () => {
    const dana = await startDana({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
    });
    await openMove();
    const from = mark();

    await prepared();

    for (const group of Object.values(dana.groups)) {
      const download = indexOf(isDownloadOf(group), from);
      expect(download).toBeGreaterThanOrEqual(from);
      expect(download).toBeLessThan(theConnection().after);
    }
  });

  test('[SHARING-341.3] says to connect, stays on the old phone’s side and does not connect when the phone has no network', async () => {
    await startDana();
    await openMove();
    const before = alertsShown().length;
    const peer = newPhoneShowsQr();
    goOffline();

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    goOnline();
    expect(moveLines()).toEqual(SEND_LINES);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-341.3] says to connect when the build names no API', async () => {
    const dana = await danasPhone();
    delete process.env.EXPO_PUBLIC_API_URL;
    await startOn(dana.phone);
    await openMove();
    const before = alertsShown().length;
    const peer = newPhoneShowsQr();
    const from = mark();

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(received().slice(from)).toEqual([]);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-341.3] says to connect when the sync after the phone got the new key gets no answer', async () => {
    const dana = await startDana();
    const { brisbane } = dana;
    anotherPhoneRotated(dana);
    await openMove();
    const before = alertsShown().length;
    const peer = newPhoneShowsQr();
    // The download after the question for keys: the sync that follows the new key.
    apiLosesNextAnswer(
      (request) =>
        isDownloadOf(brisbane)(request) && received().some(isKeysRequest),
    );

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(received().some(isKeysRequest)).toBe(true);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-341.3] syncs twice, then says a change cannot be sent yet, does not connect and leaves no temporary file', async () => {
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
    const peer = newPhoneShowsQr();
    const from = mark();

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_SENT_YET,
    ]);
    expect(
      received().slice(from).filter(isDownloadOf(dana.groups.Brisbane)),
    ).toHaveLength(2);
    expect(connections()).toEqual([]);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-341.3][SHARING-284.1] goes on without an alert when the first sync writes the deletion of an invite and the second uploads it', async () => {
    const dana = await startDana({
      then: async (database, { groups }) => {
        const [taylor] = await database.all<{ id: string }>(
          "SELECT id FROM group_members WHERE groupId = ? AND name = 'Taylor'",
          [groups.Brisbane],
        );
        await applySyncEvents(database, groups.Brisbane, [
          relayed(
            created(
              'device' as never,
              OTHER_DEVICE,
              { ms: T - 55_000, counter: 0, device: OTHER_DEVICE },
              {
                member: {
                  memberId: taylor.id,
                  userId: randomUUID(),
                  boxKey: hex(new Uint8Array(randomBytes(32))),
                },
              },
            ),
          ),
          // An invite that phone, Taylor's, made before another phone left.
          relayed(
            created(
              'invite',
              CODE_A,
              { ms: T - 50_000, counter: 0, device: OTHER_DEVICE },
              { link: { secret: S, expiresAtMs: T + WEEK } },
            ),
          ),
        ]);
      },
    });
    const { brisbane } = dana;
    // After the sync at app open, a phone of Dana's that had joined leaves: its roster entry
    // comes to represent nobody, later than the invite was made.
    const left = randomUUID();
    const joined = { ms: T - 45_000, counter: 0, device: OTHER_DEVICE };
    apiStores(brisbane, OTHER_DEVICE, 1, [
      eventOf(
        brisbane,
        dana.keys[brisbane],
        created('device' as never, left, joined, {
          member: {
            memberId: dana.you[brisbane],
            userId: dana.identity.userId,
            boxKey: hex(new Uint8Array(randomBytes(32))),
          },
        }),
      ),
      eventOf(
        brisbane,
        dana.keys[brisbane],
        changed(
          'device' as never,
          left,
          { ms: T - 40_000, counter: 0, device: OTHER_DEVICE },
          { member: null },
          { member: joined },
        ),
      ),
    ]);
    await openMove();
    const before = alertsShown().length;
    const from = mark();

    await prepared();

    expect(revocations(from)).toEqual([
      `/groups/${brisbane}/invites/${CODE_A}`,
    ]);
    const revoked = indexOf(
      (request) =>
        request.method === 'DELETE' && request.path.includes('/invites/'),
      from,
    );
    const upload = indexOf(isUploadTo(brisbane), revoked);
    expect(upload).toBeGreaterThan(revoked);
    expect(upload).toBeLessThan(theConnection().after);
    expect(await unsentOn(dana.phone)).toEqual([]);
    expect(alertsShown()).toHaveLength(before);
  });

  test('[SHARING-341.3] uploads a change the phone made offline in the first sync, and connects without another sync', async () => {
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

    await prepared();

    const brisbane = dana.groups.Brisbane;
    const upload = indexOf(isUploadTo(brisbane), from);
    expect(upload).toBeGreaterThanOrEqual(from);
    expect(upload).toBeLessThan(theConnection().after);
    // One sync: its download, and the one after its upload was taken (SYNC-160.2).
    expect(
      received()
        .slice(from, theConnection().after)
        .filter(isDownloadOf(brisbane)),
    ).toHaveLength(2);
    expect(await unsentOn(dana.phone)).toEqual([]);
  });

  test('[SHARING-341.3] after another member’s move rotated the key, stops its download before key epoch 2, gets that key and syncs again before it connects', async () => {
    const dana = await startDana();
    const { brisbane } = dana;
    const { key } = anotherPhoneRotated(dana);
    await openMove();
    const from = mark();

    await prepared();

    const lines = received()
      .slice(from, theConnection().after)
      .filter(
        (request) => isDownloadOf(brisbane)(request) || isKeysRequest(request),
      )
      .map(({ path }) => path.split('?')[0]);
    expect(lines).toEqual([
      `/groups/${brisbane}/events`,
      `/groups/${brisbane}/keys`,
      `/groups/${brisbane}/events`,
    ]);
    expect(
      secureStoreEntries().find(({ key: entry }) =>
        entry.startsWith(`group-key.${brisbane}.2`),
      )?.value,
    ).toBe(hex(key));
  });

  test('[SHARING-341.3] shows no alert, changes to the new phone’s side and does not connect when the sync finds the phone removed', async () => {
    const dana = await startDana();
    await openMove();
    const before = alertsShown().length;
    const peer = newPhoneShowsQr();
    apiDropsThisPhone(dana.brisbane);

    await read(peer.pairing);

    await waitFor(() => expect(moveLines()).toEqual(RECEIVE_LINES));
    expect(await copyOn(dana.phone, dana.brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(alertsShown()).toHaveLength(before);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-341.3] connects while only a read-only copy has changes that were never sent', async () => {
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

    const peer = await prepared();

    expect(theConnection().transferId).toBe(peer.transferId);
  });
});

describe('SHARING-342.2', () => {
  test('[SHARING-342.2] says the phone has too much data, and does not connect, when the bundle is over 256 chunks', async () => {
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
    const peer = newPhoneShowsQr();

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, TOO_MUCH]);
    expect(connections()).toEqual([]);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  }, 120_000);

  test('[SHARING-342.2] says something went wrong, and does not connect, when the secure store has no key of the ledger’s key epoch', async () => {
    const dana = await startDana();
    await openMove();
    const before = alertsShown().length;
    const peer = newPhoneShowsQr();
    removeSecureStoreEntry(`group-key.${dana.brisbane}.1`);

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, WENT_WRONG]);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-342.2] leaves the local data as it was, besides what the sync writes', async () => {
    const dana = await startDana();
    await openMove();
    const before = besidesTheSync(dana.phone);

    await prepared();

    expect(besidesTheSync(dana.phone)).toEqual(before);
  });
});

describe('SHARING-377.1', () => {
  test('[SHARING-377.1] connects to X after the sync with an upgrade signed by the phone, sends hello with its box key, and asks for the code', async () => {
    const dana = await startDana();
    await openMove();
    const from = mark();

    const peer = await prepared();

    const { request, after, transferId } = theConnection();
    expect(transferId).toBe(peer.transferId);
    expect(request.path).toBe(`/transfers/${peer.transferId}/socket`);
    expect(request.deviceId).toBe(dana.device);
    expect(await verifies(request, registeredKeyOf(dana.device)!)).toBe(true);
    expect(after).toBeGreaterThan(indexOf(isDownloadOf(dana.brisbane), from));
    expect(peer.texts()[0]).toEqual({
      type: 'hello',
      boxKey: boxKeyOfThePhone(),
    });
    expect(moveLines()).toEqual([ENTER_CODE, MOVE, CANCEL]);
    expect(['number-pad', 'numeric']).toContain(
      moveField(CODE_FIELD)!.props.keyboardType,
    );
  });

  test.each([
    ['nothing', '', false],
    ['48291', '48291', false],
    ['482915', '482915', true],
  ])(
    '[SHARING-377.1] lets Move to New Phone be pressed only for six digits: %s',
    async (_, code, can) => {
      await startDana();
      await openMove();
      await prepared();

      await typeIn(CODE_FIELD, code);

      expect(moveButton(MOVE)).toBeDefined();
      expect(canPress(MOVE)).toBe(can);
    },
  );

  test('[SHARING-377.1] says it could not reach the new phone, goes back and leaves no temporary file when the room cannot be reached', async () => {
    const dana = await startDana();
    await openMove();
    const before = alertsShown().length;
    const peer = newPhoneShowsQr();
    roomsCannotBeReached();

    await read(peer.pairing);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_REACHED,
    ]);
    expect(moveLines()).toEqual(SEND_LINES);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-377.1] sends only hello, and no approval, until Move to New Phone is pressed', async () => {
    await startDana();
    await openMove();
    const from = mark();

    const peer = await prepared();
    await settle();

    expect(peer.got).toHaveLength(1);
    expect(peer.texts()).toEqual([
      { type: 'hello', boxKey: expect.any(String) },
    ]);
    expect(approvals(from)).toEqual([]);
  });
});

describe('SHARING-379.1', () => {
  test('[SHARING-379.1] sends the bundle key in a box that opens with the new phone’s key, the hello key, X and the code, and disables the field and the button', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    peer.answersKeys = false;

    await move('482915');
    await until(() => peer.boxes.length === 1, 'the key');

    expect(peer.texts().at(-1)).toEqual({ type: 'key', box: peer.boxes[0] });
    expect(peer.opened(peer.boxes[0], '482915')).toHaveLength(32);
    expect(canPress(MOVE)).toBe(false);
    expect(moveField(CODE_FIELD)!.props.editable).toBe(false);
  });

  test('[SHARING-379.1] says the code is incorrect, empties the field and sends no approval when the new phone answers wrong-code', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    const before = alertsShown().length;
    const from = mark();

    await move('111111');

    expect(await alertNumber(before + 1)).toEqual(INCORRECT);
    expect(peer.boxes).toHaveLength(1);
    expect(moveField(CODE_FIELD)!.props.value).toBe('');
    expect(moveField(CODE_FIELD)!.props.editable).not.toBe(false);
    expect(approvals(from)).toEqual([]);
  });

  test('[SHARING-379.1] sends the same bundle key in a new box when the code is typed again', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    const before = alertsShown().length;
    await move('111111');
    await alertNumber(before + 1);
    peer.answersKeys = false;

    await move('482915');
    await until(() => peer.boxes.length === 2, 'the second key');

    const [first, second] = peer.boxes;
    const key = peer.opened(second, '482915');
    expect(key).toHaveLength(32);
    expect(peer.opened(first, '111111')).toEqual(key);
    // Each box is the format version and then its nonce (SHARING-8.1).
    expect(second.slice(2, 50)).not.toBe(first.slice(2, 50));
  });

  test('[SHARING-379.1] puts the code and the bundle key in no request, and the code in no message', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    const from = mark();
    const before = alertsShown().length;

    await sent(peer);
    await peerSends({ type: 'done' });
    await alertNumber(before + 1);

    // The requests of a whole move: the approval, and the sync after `done`.
    expect(approvals(from)).toHaveLength(1);
    expect(indexOf(isDownloadOf(dana.brisbane), from)).toBeGreaterThanOrEqual(
      from,
    );
    expect(requestsHold('482915')).toBe(false);
    expect(requestsHold(peer.bundleKey!)).toBe(false);
    expect(messagesHold('482915')).toBe(false);
  });

  test('[SHARING-379.1][SHARING-344.2] stops and says the QR code cannot be used when no box can be made for its public key', async () => {
    await startDana();
    await openMove();
    const peer = newPhoneShowsQr();
    // A public key that is no point to agree a key with (SHARING-11.1).
    await prepared(peer, pairingOf(peer.transferId, '00'.repeat(32)));
    const before = alertsShown().length;

    await move();

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, BAD_QR]);
    expect(peer.boxes).toEqual([]);
    expect(stopped(peer)).toBe(true);
    expect(theConnection().state).toBe('closed by the app');
  });
});

describe('SHARING-381.1', () => {
  test('[SHARING-381.1] sends the approval, then start and the chunks, which open to the export file of that moment and the key of the shared ledger', async () => {
    const dana = await danasPhone();
    otherPhoneAddsAMember(
      dana.groups.Brisbane,
      dana.keys[dana.groups.Brisbane],
    );
    await startOn(dana.phone);
    await settle();
    await openMove();
    const peer = await prepared();
    const from = mark();

    await sent(peer);

    const brisbane = dana.groups.Brisbane;
    expect(approvals(from)).toEqual([
      {
        transferId: peer.transferId,
        deviceId: dana.device,
        // The phone has downloaded the one event the group has.
        groups: [{ groupId: brisbane, epoch: 1, cursor: 1 }],
      },
    ]);
    // A chunk is its piece of the bundle and 41 bytes more: the format version, the
    // nonce and the tag. However many pages the schema gives the export file, count is the
    // number of segments of the bundle sent.
    const count = Math.ceil(
      (peer.chunks.reduce((sum, chunk) => sum + chunk.length, 0) -
        41 * peer.chunks.length) /
        PIECE,
    );
    expect(peer.texts().slice(-1)).toEqual([{ type: 'start', count }]);
    expect(peer.chunks).toHaveLength(count);
    const bundle = peer.bundle();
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

  test('[SHARING-381.1] sends a larger bundle as chunks of 262,144 bytes and a last one, each under a nonce of its own, that open to the bundle', async () => {
    await startDana(NINE_HUNDRED);
    await openMove();
    const peer = await prepared();

    await sent(peer);

    const count = peer.count!;
    expect(count).toBeGreaterThanOrEqual(3);
    expect(peer.chunks).toHaveLength(count);
    expect(peer.bundle()).toBeDefined();
    const sizes = peer.chunks.map((chunk) => chunk.length);
    expect(sizes.slice(0, -1)).toEqual(
      Array.from({ length: count - 1 }, () => 262_144),
    );
    expect(sizes.at(-1)!).toBeLessThanOrEqual(262_144);
    // Each chunk is the format version and then its nonce.
    expect(
      new Set(peer.chunks.map((chunk) => hex(chunk.subarray(1, 25)))).size,
    ).toBe(count);
    expect(count).toBe(
      Math.ceil(
        (peer.chunks.reduce((sum, chunk) => sum + chunk.length, 0) -
          41 * count) /
          PIECE,
      ),
    );
  });

  test('[SHARING-381.1] sends no chunk before the new phone acknowledges the one before', async () => {
    await startDana(NINE_HUNDRED);
    await openMove();
    const peer = await prepared();
    peer.acknowledges = false;

    await move();
    await until(() => peer.chunks.length === 1, 'chunk 0');
    await settle();
    await settle();

    expect(peer.count).toBeGreaterThanOrEqual(3);
    expect(peer.chunks).toHaveLength(1);

    await peerSends({ type: 'ack', index: 0 });

    await until(() => peer.chunks.length === 2, 'chunk 1');
  });

  test('[SHARING-381.1] packs every key of a ledger the phone is in and none of a read-only copy, and names the ledger at its key epoch', async () => {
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
    const peer = await prepared();
    const from = mark();

    await sent(peer);

    expect(peer.bundle()!.keys).toEqual([
      { groupId: dana.brisbane, epoch: 1, key: hex(dana.keys[dana.brisbane]) },
      { groupId: dana.brisbane, epoch: 2, key: '02'.repeat(32) },
    ]);
    expect(approvals(from).map(({ groups }) => groups)).toEqual([
      [{ groupId: dana.brisbane, epoch: 2, cursor: 0 }],
    ]);
  });

  test('[SHARING-381.1] sends neither start nor a chunk before the API has answered the approval', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    const from = mark();
    const release = keepAnswersBack(isApproval);

    await move();
    await until(() => approvals(from).length === 1, 'the approval');
    await settle();
    await settle();

    expect(peer.texts().map((text) => (text as { type: string }).type)).toEqual(
      ['hello', 'key'],
    );
    expect(peer.chunks).toEqual([]);

    await release();

    await until(() => peer.chunks.length > 0, 'chunk 0');
  });

  test('[SHARING-381.1] syncs, packs and approves again when the first approval is stale, and sends the bundle with the key of epoch 2', async () => {
    const dana = await startDana();
    const { brisbane } = dana;
    await openMove();
    const peer = await prepared();
    // Another member's phone rotated the key after the first sync.
    const { key, sequence } = anotherPhoneRotated(dana);
    apiAnswersNext(isApproval, 409, '{"error":"transfer-stale"}');
    const from = mark();

    await sent(peer);

    const sentApprovals = approvals(from);
    expect(sentApprovals).toHaveLength(2);
    expect(sentApprovals[0].groups).toEqual([
      { groupId: brisbane, epoch: 1, cursor: expect.any(Number) },
    ]);
    // The second names what the new export file records: the new key epoch, and a cursor
    // that covers the event the phone has downloaded since.
    expect(sentApprovals[1].groups).toEqual([
      { groupId: brisbane, epoch: 2, cursor: expect.any(Number) },
    ]);
    expect(sentApprovals[1].groups[0].cursor).toBeGreaterThanOrEqual(sequence);
    // The phone synced again between the two.
    const first = indexOf(isApproval, from);
    const resync = indexOf(isDownloadOf(brisbane), first);
    expect(resync).toBeGreaterThan(first);
    expect(resync).toBeLessThan(indexOf(isApproval, first + 1));
    expect(peer.bundle()!.keys).toContainEqual({
      groupId: brisbane,
      epoch: 2,
      key: hex(key),
    });
  });

  test('[SHARING-381.1] puts the bundle key, the seed, the group key and the data in no request', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    const from = mark();
    const before = alertsShown().length;

    await sent(peer);
    await peerSends({ type: 'done' });
    await alertNumber(before + 1);

    expect(indexOf(isDownloadOf(dana.brisbane), from)).toBeGreaterThanOrEqual(
      from,
    );
    expect(peer.bundleKey).toBeDefined();
    expect(requestsHold(peer.bundleKey!)).toBe(false);
    expect(requestsHold(seedInTheSecureStore())).toBe(false);
    expect(requestsHold(dana.keys[dana.brisbane])).toBe(false);
    expect(requestsHold('Coffee')).toBe(false);
  });
});

describe('SHARING-344.2', () => {
  test('[SHARING-344.2] tells the new phone, says to connect, goes back and leaves no temporary file when the approval gets no answer', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    const before = alertsShown().length;
    apiLosesNextAnswer(isApproval);

    await move();

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(peer.texts().at(-1)).toEqual({ type: 'stop' });
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(SEND_LINES);
    expect(temporaryFiles(dana.phone)).toEqual([]);
    expect(peer.chunks).toEqual([]);
  });

  test.each([
    ['there is no such transfer', 404, 'no-transfer'],
    ['the transfer expired', 410, 'transfer-expired'],
    ['the transfer was used', 409, 'transfer-used'],
    ['the transfer is taken', 409, 'transfer-taken'],
  ])(
    '[SHARING-344.2] says the QR code cannot be used when the API refuses the approval because %s',
    async (_, status, error) => {
      await startDana();
      await openMove();
      const peer = await prepared();
      const before = alertsShown().length;
      apiAnswersNext(isApproval, status, JSON.stringify({ error }));

      await move();

      expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, BAD_QR]);
      expect(stopped(peer)).toBe(true);
    },
  );

  test('[SHARING-344.2] says something went wrong, and sends no third approval, when both approvals are stale', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    const before = alertsShown().length;
    const from = mark();
    apiAnswersNext(isApproval, 409, '{"error":"transfer-stale"}');
    apiAnswersNext(isApproval, 409, '{"error":"transfer-stale"}');

    await move();

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, WENT_WRONG]);
    await settle();
    expect(approvals(from)).toHaveLength(2);
    expect(stopped(peer)).toBe(true);
    expect(peer.chunks).toEqual([]);
  });

  test.each([
    ['500', 500, ''],
    ['200 with something else', 200, '{"ok":true}'],
  ])(
    '[SHARING-344.2] says something went wrong when the API answers the approval with %s',
    async (_, status, body) => {
      await startDana();
      await openMove();
      const peer = await prepared();
      const before = alertsShown().length;
      apiAnswersNext(isApproval, status, body);

      await move();

      expect(await alertNumber(before + 1)).toEqual([
        UNABLE_TO_MOVE,
        WENT_WRONG,
      ]);
      expect(stopped(peer)).toBe(true);
    },
  );

  test.each([
    ['ack 0 while the phone waits for ready', { type: 'ack', index: 0 }],
    ['text that is no JSON', 'not json'],
    ['a binary message', new Uint8Array(64)],
  ] as const)(
    '[SHARING-344.2] says something went wrong and tells the new phone when it sends %s',
    async (_, message) => {
      await startDana();
      await openMove();
      const peer = await prepared();
      peer.answersKeys = false;
      await move();
      await until(() => peer.boxes.length === 1, 'the key');
      const before = alertsShown().length;

      await peerSends(message);

      expect(await alertNumber(before + 1)).toEqual([
        UNABLE_TO_MOVE,
        WENT_WRONG,
      ]);
      expect(stopped(peer)).toBe(true);
    },
  );

  test('[SHARING-344.2] says something went wrong and tells the new phone when it acknowledges chunk 1 after chunk 0', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    peer.acknowledges = false;
    await move();
    await until(() => peer.chunks.length === 1, 'chunk 0');
    const before = alertsShown().length;

    await peerSends({ type: 'ack', index: 1 });

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, WENT_WRONG]);
    expect(stopped(peer)).toBe(true);
  });

  test('[SHARING-344.2] moves as usual with another pairing code after it stopped, still in Brisbane', async () => {
    const dana = await startDana();
    await openMove();
    await prepared();
    const before = alertsShown().length;
    apiAnswersNext(isApproval, 404, '{"error":"no-transfer"}');
    await move();
    await alertNumber(before + 1);
    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));

    const second = await prepared();
    await sent(second);

    expect(second.bundle()).toBeDefined();
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();
  });
});

describe('SHARING-382.2', () => {
  test('[SHARING-382.2] shows Preparing…, Starting…, Sending… by the chunks acknowledged, then Waiting for your new phone… without Cancel', async () => {
    const dana = await startDana(FOUR_CHUNKS);
    await openMove();
    const peer = newPhoneShowsQr();
    peer.answersKeys = false;
    peer.acknowledges = false;
    holdAnswers('GET');
    const from = mark();

    await read(peer.pairing);
    await until(
      () => groupRequests(dana.brisbane, from).length > 0,
      'the sync',
    );

    expect(moveLines()).toEqual([PREPARING, CANCEL]);
    await releaseAnswers();
    await waitFor(() => expect(moveField(CODE_FIELD)).toBeDefined());
    await settle();

    const release = keepAnswersBack(isApproval);
    await move();
    await until(() => peer.boxes.length === 1, 'the key');
    await peerSends({ type: 'ready' });
    await until(() => approvals(from).length === 1, 'the approval');
    expect(moveLines()).toEqual([STARTING, CANCEL]);

    await release();
    await until(() => peer.chunks.length === 1, 'chunk 0');
    await waitFor(() => expect(moveLines()).toEqual([sending(0), CANCEL]));
    expect(peer.count).toBe(4);
    for (const index of [0, 1, 2]) {
      await peerSends({ type: 'ack', index });
      await until(() => peer.chunks.length === index + 2, 'the next chunk');
      await waitFor(() =>
        expect(moveLines()).toEqual([sending((index + 1) * 25), CANCEL]),
      );
    }
    await peerSends({ type: 'ack', index: 3 });

    await waitFor(() => expect(moveLines()).toEqual([WAITING_FOR_NEW]));
    expect(moveButton(CANCEL)).toBeUndefined();
  });
});

describe('SHARING-383.1', () => {
  test('[SHARING-383.1] [SYNC-89.4] syncs once the new phone is done: Brisbane becomes a read-only copy of a move, and Move Complete', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    await sent(peer);
    const before = alertsShown().length;
    const from = mark();
    apiDropsThisPhone(dana.brisbane, 'transfer');

    await peerSends({ type: 'done' });

    expect(await alertNumber(before + 1)).toEqual(MOVE_COMPLETE);
    expect(indexOf(isDownloadOf(dana.brisbane), from)).toBeGreaterThanOrEqual(
      from,
    );
    expect(await copyOn(dana.phone, dana.brisbane)).toMatchObject({
      reason: 'not-a-member',
      transferred: true,
    });
    expect(theConnection().state).toBe('closed by the app');
    expect(temporaryFiles(dana.phone)).toEqual([]);
    await waitFor(() => expect(moveLines()).toEqual(RECEIVE_LINES));
    expect(
      dataIn(dana.phone.database).expenses.some((row) =>
        row.includes('Coffee'),
      ),
    ).toBe(true);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await waitFor(() => expect(textsOn('Brisbane')).toContain(MOVED_BANNER));
  });

  test('[SHARING-383.1] still says Move Complete when the sync gets no answer, and Brisbane becomes a copy at the next sync', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    await sent(peer);
    const before = alertsShown().length;
    apiDropsThisPhone(dana.brisbane, 'transfer');
    apiLosesNextAnswer(isDownloadOf(dana.brisbane));

    await peerSends({ type: 'done' });

    expect(await alertNumber(before + 1)).toEqual(MOVE_COMPLETE);
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();

    await syncs();

    await waitFor(async () =>
      expect(await copyOn(dana.phone, dana.brisbane)).toMatchObject({
        transferred: true,
      }),
    );
  });

  test('[SHARING-383.1] leaves Brisbane a shared ledger when the API still answers its download', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    await sent(peer);
    const before = alertsShown().length;
    const from = mark();

    await peerSends({ type: 'done' });

    expect(await alertNumber(before + 1)).toEqual(MOVE_COMPLETE);
    expect(indexOf(isDownloadOf(dana.brisbane), from)).toBeGreaterThanOrEqual(
      from,
    );
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();
  });
});

describe('SHARING-384.1', () => {
  test('[SHARING-384.1] tells the new phone, closes and goes back without an alert when Cancel is pressed at the code field', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    const before = alertsShown().length;

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));
    expect(peer.texts().at(-1)).toEqual({ type: 'stop' });
    expect(theConnection().state).toBe('closed by the app');
    expect(alertsShown()).toHaveLength(before);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-384.1] tells the new phone, closes and goes back without an alert when Cancel is pressed at Sending… 25%', async () => {
    const { dana, peer } = await sendingAt25();
    const before = alertsShown().length;

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));
    expect(peer.texts().at(-1)).toEqual({ type: 'stop' });
    expect(theConnection().state).toBe('closed by the app');
    expect(alertsShown()).toHaveLength(before);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-384.1] says the move was stopped on the new phone when it sends stop at Sending… 25%', async () => {
    const { dana, peer } = await sendingAt25();
    const before = alertsShown().length;

    await peerSends({ type: 'stop' });

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      STOPPED_ON_NEW,
    ]);
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(SEND_LINES);
    expect(temporaryFiles(dana.phone)).toEqual([]);
    expect(peer.chunks).toHaveLength(2);
  });

  test('[SHARING-384.1] says the connection was lost when it closes at the code field', async () => {
    const dana = await startDana();
    await openMove();
    await prepared();
    const before = alertsShown().length;

    await peerLeaves();

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_OLD,
    ]);
    expect(moveLines()).toEqual(SEND_LINES);
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();
  });

  test('[SHARING-384.1] says the connection was lost when it closes at Sending… 25%', async () => {
    const { dana } = await sendingAt25();
    const before = alertsShown().length;

    await peerLeaves();

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_OLD,
    ]);
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-384.1] says to look at the new phone when the connection closes after every chunk was acknowledged, and keeps Brisbane until a sync says otherwise', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    await sent(peer);
    await waitFor(() => expect(moveLines()).toEqual([WAITING_FOR_NEW]));
    const before = alertsShown().length;

    await peerLeaves();

    expect(await alertNumber(before + 1)).toEqual(CHECK_NEW_PHONE);
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();

    apiDropsThisPhone(dana.brisbane, 'transfer');
    await syncs();

    await waitFor(async () =>
      expect(await copyOn(dana.phone, dana.brisbane)).toMatchObject({
        transferred: true,
      }),
    );
  });
});

describe('SHARING-385.1', () => {
  test('[SHARING-385.1] keeps the screen on from the connection until Move Complete, and not while nothing was pressed', async () => {
    const dana = await startDana();
    await openMove();
    expect(screenIsKeptOn()).toBe(false);

    const peer = await prepared();

    expect(connected()).toBe(true);
    expect(screenIsKeptOn()).toBe(true);
    await sent(peer);
    expect(screenIsKeptOn()).toBe(true);
    const before = alertsShown().length;
    apiDropsThisPhone(dana.brisbane, 'transfer');
    await peerSends({ type: 'done' });
    expect(await alertNumber(before + 1)).toEqual(MOVE_COMPLETE);
    expect(screenIsKeptOn()).toBe(false);
  });
});

describe('SHARING-358.2', () => {
  test('[SHARING-358.2] sends one key when Move to New Phone is pressed twice', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    peer.answersKeys = false;
    await typeIn(CODE_FIELD, '482915');
    const button = moveButton(MOVE)!;

    await fireEvent.press(button);
    await fireEvent.press(button);
    await until(() => peer.boxes.length > 0, 'the key');
    await settle();
    await settle();

    expect(peer.boxes).toHaveLength(1);
  });

  test('[SHARING-358.2] shows Preparing… without Scan QR Code and Continue, and disables Export Data and Import Data, while the sync gets no answer', async () => {
    const dana = await startDana();
    await openMove();
    const peer = newPhoneShowsQr();
    holdAnswers('GET');
    const from = mark();

    await read(peer.pairing);
    await until(
      () => groupRequests(dana.brisbane, from).length > 0,
      'the sync',
    );

    expect(moveLines()).toContain(PREPARING);
    expect(canPress(SCAN)).toBe(false);
    expect(canPress(CONTINUE)).toBe(false);
    await goBackFrom(TITLE);
    expect(isDisabled(dataRow('Export Data'))).toBe(true);
    expect(isDisabled(dataRow('Import Data'))).toBe(true);
    await releaseAnswers();
  });

  test('[SHARING-358.2] disables Move to a New Phone while an export is in progress', async () => {
    await startDana();
    shareSheet('stays open');

    await pressRow('Export Data');

    expect(isDisabled(moveRow())).toBe(true);
    await closeShareSheet();
    await waitFor(() => expect(isDisabled(moveRow())).toBe(false));
  });
});

describe('SHARING-359.2', () => {
  test('[SHARING-359.2] gives up an approval that gets no answer after 60 seconds, not before, and says to connect', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    const before = alertsShown().length;
    const from = mark();
    keepAnswersBack(isApproval);

    await move();
    await until(() => approvals(from).length === 1, 'the approval');
    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(stopped(peer)).toBe(true);
  });

  test('[SHARING-359.2] takes the connection as lost after 60 seconds, not before, when the new phone does not answer the key', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    peer.answersKeys = false;
    const before = alertsShown().length;

    await move();
    await until(() => peer.boxes.length === 1, 'the key');
    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    expect(connected()).toBe(true);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_OLD,
    ]);
  });

  test('[SHARING-359.2] takes the connection as lost after 60 seconds, not before, when the new phone does not acknowledge chunk 0', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    peer.acknowledges = false;
    const before = alertsShown().length;

    await move();
    await until(() => peer.chunks.length === 1, 'chunk 0');
    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    expect(connected()).toBe(true);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_OLD,
    ]);
  });

  test('[SHARING-359.2] waits for the user at the code field with no time limit', async () => {
    await startDana();
    await openMove();
    await prepared();
    const before = alertsShown().length;

    await msPass(5 * 60_000);

    expect(alertsShown()).toHaveLength(before);
    expect(connected()).toBe(true);
    expect(moveField(CODE_FIELD)).toBeDefined();
  });

  test('[SHARING-359.2] waits for done for minutes once every chunk is acknowledged', async () => {
    await startDana();
    await openMove();
    const peer = await prepared();
    await sent(peer);
    await waitFor(() => expect(moveLines()).toEqual([WAITING_FOR_NEW]));
    const before = alertsShown().length;

    await msPass(5 * 60_000);

    expect(alertsShown()).toHaveLength(before);
    expect(connected()).toBe(true);
    expect(moveLines()).toEqual([WAITING_FOR_NEW]);
  });

  test('[SHARING-359.2] [SHARING-384.1] waits for done until the approval expires, not after, and then says to check the new phone', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    await sent(peer);
    await waitFor(() => expect(moveLines()).toEqual([WAITING_FOR_NEW]));
    const before = alertsShown().length;
    const expires = transferOnApi(peer.transferId)!.approvedAtMs! + HOUR;

    await msPass(expires - 1 - Date.now());
    expect(alertsShown()).toHaveLength(before);
    expect(connected()).toBe(true);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual(CHECK_NEW_PHONE);
    expect(theConnection().state).toBe('closed by the app');
    expect(await copyOn(dana.phone, dana.brisbane)).toBeUndefined();
  });
});

describe('SYNC-323.2', () => {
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

  test('[SYNC-323.2] writes nothing of a page that arrives after an import replaced the local data, and sends nothing more for that round', async () => {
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

  test('[SYNC-323.2] does not make the ledger a read-only copy for a refusal that arrives after an import replaced the local data', async () => {
    const { dana, brisbane, file } = await syncHeldAfterExport(NOT_A_MEMBER);

    await importFile(file);
    await releaseAnswers();
    await settle();
    await settle();

    expect(await copyOn(dana.phone, brisbane)).toBeUndefined();
  });

  test('[SYNC-323.2] syncs the imported data from its own cursor the next time the app opens', async () => {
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

describe('SHARING-386.1', () => {
  /** Dana's phone has read P, and the API keeps back its answer to the download of Brisbane. */
  async function syncHeld() {
    const dana = await startDana();
    await openMove();
    const peer = newPhoneShowsQr();
    const before = alertsShown().length;
    const from = mark();
    const release = keepAnswersBack(isDownloadOf(dana.brisbane));
    await read(peer.pairing);
    await until(
      () => groupRequests(dana.brisbane, from).length > 0,
      'the sync',
    );
    expect(moveLines()).toEqual([PREPARING, CANCEL]);
    return { dana, peer, before, release };
  }

  test('[SHARING-386.1] goes back at once, shows no alert, connects to no room and leaves no temporary file when Cancel is pressed while the sync has no answer and the answer comes later', async () => {
    const { dana, peer, before, release } = await syncHeld();

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));
    await release();
    await settle();
    await settle();
    expect(alertsShown()).toHaveLength(before);
    expect(connections()).toEqual([]);
    expect(peer.got).toEqual([]);
    expect(moveLines()).toEqual(SEND_LINES);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-386.1] shows no alert and connects to no room when Cancel is pressed while the sync has no answer, even 60 seconds later', async () => {
    const { before } = await syncHeld();

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));
    await msPass(60_000);
    await settle();
    expect(alertsShown()).toHaveLength(before);
    expect(connections()).toEqual([]);
    expect(moveLines()).toEqual(SEND_LINES);
  });

  test('[SHARING-386.1] tells the new phone, closes and goes back at once when Cancel is pressed while the approval has no answer, and sends neither start nor a chunk when the API then approves', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    const from = mark();
    const before = alertsShown().length;
    const release = keepAnswersBack(isApproval);
    await move();
    await until(() => approvals(from).length === 1, 'the approval');

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));
    expect(peer.texts().at(-1)).toEqual({ type: 'stop' });
    expect(theConnection().state).toBe('closed by the app');
    await release();
    await settle();
    await settle();
    expect(alertsShown()).toHaveLength(before);
    expect(peer.count).toBeUndefined();
    expect(peer.chunks).toEqual([]);
    expect(temporaryFiles(dana.phone)).toEqual([]);
  });

  test('[SHARING-386.1] sends no second approval when Cancel is pressed while the sync after a stale approval has no answer', async () => {
    const dana = await startDana();
    await openMove();
    const peer = await prepared();
    apiAnswersNext(isApproval, 409, '{"error":"transfer-stale"}');
    const from = mark();
    const before = alertsShown().length;
    const release = keepAnswersBack(isDownloadOf(dana.brisbane));
    await move();
    await until(
      () =>
        approvals(from).length === 1 &&
        groupRequests(dana.brisbane, from).length > 0,
      'the sync after the stale approval',
    );

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(SEND_LINES));
    expect(peer.texts().at(-1)).toEqual({ type: 'stop' });
    expect(theConnection().state).toBe('closed by the app');
    await release();
    await settle();
    await settle();
    expect(approvals(from)).toHaveLength(1);
    expect(alertsShown()).toHaveLength(before);
  });
});
