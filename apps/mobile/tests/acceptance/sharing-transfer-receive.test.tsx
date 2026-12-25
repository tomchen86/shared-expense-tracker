import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS, Alert, Share } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  boxPublicKey,
  decrypt,
  deriveKey,
} from '@shared-expense/domain/crypto';
import { listGroups } from '../../src/groups';
import { sendApiRequest } from '../../src/sharing';
import { applySeed } from '../../src/shell/e2e-seed';
import {
  applySyncEvents,
  makeReadOnlyCopy,
  saveGroupKey,
  shareGroup,
} from '../../src/sync';
import {
  CANNOT_USE_FILE,
  alertsShown,
  chooseFile,
  closeShareSheet,
  dataIn,
  dataRow,
  edited,
  exportData,
  failWritesAfter,
  leaveNoRoomForTemporaryFiles,
  fileWith,
  fromANewerVersion,
  fromBeforeLastMigration,
  importFile,
  lastAlertButtons,
  newPhone,
  pressAlertButton,
  pressRow,
  removePhones,
  resetPhones,
  shareSheet,
  startOn,
  temporaryFiles,
  writeData,
  type Phone,
} from './backup-app';
import { rewriteStored, rowsIn, type Stored } from './backup-stored-json-app';
import {
  chooseForMember,
  goBackFrom,
  isOpen,
  membersShown,
  openGroup,
  openMembers,
  textsOn,
} from './group-details-app';
import { resetPhone, setAppLanguage } from './ledger-expense-app';
import { listCategories, updateCategory } from '../../src/categories';
import { openCategories } from './categories-icon-app';
import { chooseLanguage, languageRow, tabTitles } from './language-row-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { isDisabled } from './ledger-group-expense-app';
import {
  API,
  T,
  addSecureStoreEntry,
  apiAnswersNext,
  apiLosesNextAnswer,
  apiRefusesNext,
  emptySecureStore,
  failSecureStoreDeletes,
  failSecureStoreWrites,
  failSecureStoreWritesExcept,
  goOffline,
  goOnline,
  holdSecureStoreWrites,
  mistakes,
  nextFourBytesAre,
  received,
  registeredKeyOf,
  registrationsReceived,
  removeSecureStoreEntry,
  removeWorld,
  resetWorld,
  roomsAre,
  secureStoreEntries,
  secureStoreWorks,
  seedBehind,
  settled,
  verifies,
} from './sharing-app';
import {
  WENT_WRONG as TRY_LATER,
  startDecisionApi,
  syncs,
} from './sharing-decision-app';
import {
  keepAnswersBack,
  rejectedOnApi,
  requestsHold,
  secondsPass,
  startInviteApi,
} from './sharing-invite-app';
import { forgetLinks } from './sharing-invite-link-app';
import {
  BRISBANE_CARD,
  BRISBANE_ID as INVITED_ID,
  BRISBANE_LINK,
  CODE_A,
  NOT_SENT,
  S,
  WAITING as WAITING_FOR_APPROVAL,
  brisbaneInvites,
  brisbaneInvitesWithTwoPhones,
  cancellations,
  invites,
  isCancelling,
  isSending,
  joinLines,
  joined as joinedAs,
  openLink,
  pressInJoin,
  requestCard,
  send as sendRequest,
  sendings,
  typeName,
} from './sharing-join-app';
import { closeJoin, memberApproves } from './sharing-outcome-app';
import {
  LEAVE,
  LEAVE_GROUP,
  UNABLE_TO_LEAVE,
  leaves,
  rotations,
  startRemovalApi,
} from './sharing-removal-app';
import {
  CANCEL,
  CONNECT,
  ENTER_ON_OLD,
  FINISHING,
  HOUR,
  LOST_ON_NEW,
  NEWER,
  NOT_MOVED,
  NOT_WRITTEN,
  NO_ANSWER_LINE,
  NO_MEMBER_BANNER,
  PIECE,
  PREPARING,
  QR_EXPIRED,
  QR_HOW,
  QR_NAME,
  RECEIVE_HOW,
  RECEIVE_INTRO,
  RECEIVE_NOTE,
  REPLACE,
  SCAN,
  SHARE,
  SHARE_NOTE,
  SHOW,
  STOPPED_ON_OLD,
  TEN_MINUTES,
  TITLE,
  TOO_MANY_CODES,
  TRY_AGAIN,
  UNABLE_TO_MOVE,
  UNABLE_TO_SHOW,
  UNUSABLE,
  WAITING_FOR_OLD,
  WAITING_TEXT,
  WENT_WRONG,
  acknowledged,
  alertNumber,
  apiHasApproval,
  bundleOf,
  chunksOf,
  close,
  codeShown,
  connections,
  copyOn,
  danaSendsData,
  danasBundle,
  deviceOn,
  editedFile,
  finishes,
  groupRequests,
  isFinish,
  isOpening,
  keyBox,
  keyMessage,
  mark,
  messagesHold,
  moveButton,
  moveLines,
  moveRow,
  noNetworkFor,
  oldPhone,
  oldPhoneSendsBundle,
  onPhone,
  openMove,
  openings,
  pairingShown,
  peerLeaves,
  peerSends,
  pressInMove,
  qrCodes,
  receiving,
  replaceMessage,
  roomMistakes,
  roomsCannotBeReached,
  roomsNeverAnswer,
  screenIsKeptOn,
  startNewPhone,
  startTransferApi,
  textsSent,
  theConnection,
  transferOnApi,
  transferRequests,
  typesSent,
  unsentOn,
  until,
  type Bundled,
  type OldPhone,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import {
  apiTakesPushTokens,
  handOverOf,
  handOvers,
  handingTheToken,
  promptIsShowing,
  promptsShown,
  expectReports,
  handOversAtRest,
  resetPush,
  systemSays,
  tokensHanded,
  userAnswers,
  userWillAnswer,
} from './sharing-push-app';
import { selectedTab, tapTab } from './shell-tabs-app';
import { changed, created, relayed } from './sync-app';
import {
  LEDGER,
  REQUESTS,
  attemptsOn,
  attemptsSoFar,
  comesToRest,
  roomTells,
} from './sync-doorbell-app';
import { OTHER_DEVICE, startEventApi } from './sync-screens-app';
import { pullDown } from './sync-status-app';

// Runs on iOS. The new phone's side of a move (SHARING-340.2 to 385.1, ADR-0050,
// ADR-0051). The whole app starts on a phone that was never used unless a test says
// otherwise, and the test plays Dana's phone through the room: it connects once the app
// shows its QR code, sends `hello`, the bundle key in a box made with the digits on the
// screen, and the bundle of the export file Dana's phone's app makes
// (sharing-transfer-app). The tests read what the app asks the API, what it sends the
// old phone, what it shows, and what the phone holds afterwards.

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

// The language selected for the app is the phone's, as in interface-language-choice.test.tsx.
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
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

// The system's notifications (sharing-push-app): they are not allowed unless a test says
// otherwise, so that no test here is asked or hands a push token by the way.
jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('./sharing-push-app')>(
      './sharing-push-app',
    ).pushStandIn,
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
  // Members' menus are action sheets on iOS; the tests read and answer what they were given.
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
  startTransferApi();
  resetPush({ permission: 'denied' });
  apiTakesPushTokens();
  forgetLinks();
  process.env.EXPO_PUBLIC_API_URL = API;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  const wrong = mistakes();
  const wrongInRooms = roomMistakes();
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
  expect(wrongInRooms).toEqual([]);
});

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
/** 4 random bytes written in hexadecimal. */
const four = (text: string) => new Uint8Array(Buffer.from(text, 'hex'));
const EXPORTED = 'Nov 18, 2026 at 2:32 PM';
const TEA = { title: 'Tea', amount: '3', date: '2026-11-18' };
const LUNCH = { title: 'Lunch', amount: '30', group: 'Brisbane' };
/** Enough expenses for a bundle of three chunks. */
const THREE = Array.from({ length: 600 }, (_, index) => ({
  title: `Coffee ${index + 1}`,
  amount: '4.5',
  date: '2026-11-18',
}));
/** What Move to a New Phone shows on a phone that is in no shared ledger. */
const NEW_SIDE = [RECEIVE_INTRO, RECEIVE_HOW, SHOW, RECEIVE_NOTE];

type Options = Parameters<typeof danasBundle>[0];
type Pairing = ReturnType<typeof pairingShown>;

/**
 * Brisbane's roster on Dana's phone also has the phone that let Dana's in, standing for
 * Taylor. The API names that phone among the member devices when the group needs a
 * rotation, and a phone rotates only for devices its roster knows (SHARING-275.2).
 */
const withTaylorsPhone: Options = {
  then: async (database, { groups }) => {
    const taylor = (await listGroups(database))
      .find(({ id }) => id === groups.Brisbane)!
      .members.find(({ name }) => name === 'Taylor')!;
    await applySyncEvents(database, groups.Brisbane, [
      relayed(
        created(
          'device' as never,
          OTHER_DEVICE,
          { ms: T - 70_000, counter: 0, device: OTHER_DEVICE },
          {
            member: {
              memberId: taylor.id,
              userId: randomUUID(),
              boxKey: hex(new Uint8Array(randomBytes(32))),
            },
          },
        ),
      ),
    ]);
  },
};

interface Ready {
  dana: Bundled;
  brisbane: string;
  phone: Phone;
  app: Awaited<ReturnType<typeof startOn>>;
  /** How many requests the API had received before the app started on this phone. */
  from: number;
}

/** Dana's bundle is ready to be sent, and the app is open on another phone, on Move to a New Phone. */
async function ready(
  options?: Options,
  seed?: Parameters<typeof startNewPhone>[0],
): Promise<Ready> {
  const dana = await danasBundle(options);
  const from = mark();
  const { phone, app } = await startNewPhone(seed);
  await openMove();
  return { dana, brisbane: dana.groups.Brisbane, phone, app, from };
}

/** Presses Show QR Code and waits for the QR code: "顯示了 QR code". */
async function showQr() {
  await pressInMove(SHOW);
  await waitFor(() => expect(qrCodes()).toHaveLength(1));
  await settle();
  return pairingShown();
}

/** Shows the QR code, has Dana's phone send its data, and waits for the confirmation. */
async function toConfirmation(
  dana: Bundled,
  sending?: Parameters<typeof danaSendsData>[1],
) {
  const before = alertsShown().length;
  const pairing = await showQr();
  const old = await danaSendsData(dana, sending);
  expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  return { pairing, old };
}

/** Presses Replace and waits until the app is back on the Expenses tab, where a move leaves it. */
async function replace() {
  await pressAlertButton('Replace');
  await waitFor(() => expect(selectedTab()).toBe('Expenses'));
  await settle();
  await settle();
}

/** Opens Move to a New Phone from wherever the app is. */
async function showMove() {
  await tapTab('Settings');
  if (!isOpen(TITLE)) await openMove();
}

/** The old phone connects and sends `hello`; resolves once the app shows its digits, drawn from `bytes` (123 456 unless given). */
async function hello(old: OldPhone, ...bytes: Uint8Array[]) {
  nextFourBytesAre(...(bytes.length > 0 ? bytes : [four('0001e240')]));
  await peerSends({ type: 'hello', boxKey: old.publicKey });
  await until(() => codeShown() !== undefined, 'the verification code');
}

/** The old phone says hello and sends the box made with the digits on the screen; resolves once the app is ready. */
async function toReady(old: OldPhone, pairing: Pairing) {
  await hello(old);
  await peerSends(keyMessage(old, pairing, codeShown()!));
  await until(() => typesSent().includes('ready'), 'ready');
}

/** Three chunks of 262,103 bytes each that open with the old phone's bundle key, though they hold no bundle. */
const threeChunks = (old: OldPhone, transferId: string) =>
  chunksOf(new Uint8Array(randomBytes(3 * PIECE)), old.bundleKey, transferId);

/** Shows the QR code, and the old phone gets the app to "Receiving… 33%". */
async function toReceiving() {
  const pairing = await showQr();
  const old = oldPhone();
  await toReady(old, pairing);
  const chunks = threeChunks(old, pairing.transferId);
  await peerSends({ type: 'start', count: 3 });
  await peerSends(chunks[0]);
  await until(() => acknowledged().includes(0), 'the acknowledgement');
  expect(moveLines()).toEqual([receiving(33), CANCEL]);
  return { pairing, old, chunks };
}

/** Lets `ms` milliseconds pass on the phone, running the timers that come due. */
const msPass = (ms: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(ms);
  });

/** Moves the phone's clock forward to `at`. */
const clockTo = (at: number) => msPass(at - Date.now());

/** A device's seed, and the box secret and public keys SHARING-136.1 derives from it. */
function boxKeysOf(device: string) {
  const seed = seedBehind(registeredKeyOf(device)!);
  if (!seed) throw new Error('No seed behind the device');
  const secret = deriveKey({
    secret: seed,
    purpose: 'shared-expense/device/box/v1',
  });
  return { seed, secret, publicKey: hex(boxPublicKey(secret)) };
}

/** Whether some value of the phone's local data holds `text`: as text, or in a BLOB as the bytes `text` writes in hexadecimal. */
const localDataHolds = (phone: Phone, text: string) =>
  Object.values(dataIn(phone.database)).some((rows) =>
    rows.some(
      (row) =>
        row.includes(text) ||
        Object.values(JSON.parse(row) as Record<string, unknown>).some(
          (stored) =>
            typeof stored === 'object' &&
            stored !== null &&
            Buffer.from(Object.values(stored) as number[])
              .toString('hex')
              .includes(text),
        ),
    ),
  );

const keyEntry = (group: string, epoch = 1) =>
  secureStoreEntries().find(({ key }) => key === `group-key.${group}.${epoch}`)
    ?.value;

const groupKeys = () =>
  secureStoreEntries().filter(({ key }) => key.startsWith('group-key.'));

interface Roster {
  type: string;
  id: string;
  stamp: { ms: number; counter: number; device: string };
  units: {
    member: {
      value: { memberId: string; userId: string; boxKey: string } | null;
      base?: unknown;
    };
  };
}

/** What an event of a finish request holds, opened with the group's key of key epoch 1. */
function openedEvent(
  group: string,
  key: Uint8Array,
  device: string,
  event: { id: string; content: string },
): Roster | undefined {
  const result = decrypt({
    key,
    ciphertext: new Uint8Array(Buffer.from(event.content, 'hex')),
    associatedData: new Uint8Array(
      Buffer.from(
        ['shared-expense/event/v1', group, event.id, device, '1'].join('\n'),
      ),
    ),
  });
  return result.ok
    ? (JSON.parse(Buffer.from(result.plaintext).toString('utf8')) as Roster)
    : undefined;
}

/** The requests the API received since `from`, each as its method and path. */
const linesSince = (from: number) =>
  received()
    .slice(from)
    .map(({ method, path: sent }) => `${method} ${sent}`);

const tablesBut = (phone: Phone, ...without: string[]) =>
  Object.fromEntries(
    Object.entries(dataIn(phone.database)).filter(
      ([table]) => !without.includes(table),
    ),
  );

describe('SHARING-340.2', () => {
  test('[SHARING-340.2] shows the new phone’s side on a phone that was never used, and sends nothing', async () => {
    const { phone } = await startNewPhone();
    const from = mark();

    await openMove();

    expect(moveLines()).toEqual(NEW_SIDE);
    expect(moveButton(SHOW)).toBeDefined();
    expect(moveButton(SCAN)).toBeUndefined();
    expect(moveButton('Continue')).toBeUndefined();
    expect(screen.queryByLabelText('Code from New Phone')).toBeNull();
    expect(received().slice(from)).toEqual([]);
    expect(await deviceOn(phone)).toBeUndefined();
  });

  test('[SHARING-340.2] shows the new phone’s side on a phone whose groups are a read-only copy and a ledger that is not shared', async () => {
    const phone = newPhone();
    await writeData(
      phone,
      {
        name: 'Sam',
        groups: [
          { name: 'Brisbane', members: ['Casey'] },
          { name: 'Tokyo', members: [] },
        ],
      },
      async (database) => {
        const { id } = (await listGroups(database)).find(
          ({ name }) => name === 'Brisbane',
        )!;
        await shareGroup(database, { groupId: id, device: OTHER_DEVICE });
        await makeReadOnlyCopy(database, id, 'left');
      },
    );
    await startOn(phone);

    await openMove();

    expect(moveLines()).toEqual(NEW_SIDE);
  });
});

describe('SHARING-373.1', () => {
  test('[SHARING-373.1] registers, opens a transfer, connects to its room and shows the QR code of the pairing code', async () => {
    const { phone, from } = await ready();

    const pairing = await showQr();

    const device = (await deviceOn(phone))!;
    expect(linesSince(from)).toEqual([
      'POST /devices',
      `PUT /transfers/${pairing.transferId}`,
    ]);
    expect(openings(from)).toEqual([
      { transferId: pairing.transferId, deviceId: device, bytes: 0 },
    ]);
    expect(connections()).toHaveLength(1);
    const { request, after } = theConnection();
    expect(request.path).toBe(`/transfers/${pairing.transferId}/socket`);
    expect(request.deviceId).toBe(device);
    expect(await verifies(request, registeredKeyOf(device)!)).toBe(true);
    expect(after).toBeGreaterThan(received().findIndex(isOpening));
    expect(pairing.text).toBe(
      `semove1-${pairing.transferId}-${boxKeysOf(device).publicKey}`,
    );
    expect(qrCodes()[0].accessibilityLabel).toBe(QR_NAME);
    expect(moveLines()).toEqual([QR_HOW, SHARE, SHARE_NOTE, CANCEL]);
    expect(moveButton(SHARE)).toBeDefined();
    expect(moveButton(CANCEL)).toBeDefined();
  });

  test('[SHARING-373.1] opens the transfer as the device the phone already is, without registering again', async () => {
    const { phone } = await startNewPhone();
    await onPhone(phone, (database) =>
      sendApiRequest(database, {
        apiUrl: API,
        method: 'GET',
        path: '/example/items',
      }),
    );
    const device = await deviceOn(phone);
    const registered = registrationsReceived().length;
    await openMove();

    await showQr();

    expect(registrationsReceived()).toHaveLength(registered);
    expect(openings().map(({ deviceId }) => deviceId)).toEqual([device]);
  });

  test('[SHARING-373.1] shows Preparing… and Cancel until the room is connected', async () => {
    await ready();
    roomsNeverAnswer();

    await pressInMove(SHOW);
    await until(() => connections().length === 1, 'the upgrade');

    expect(moveLines()).toEqual([PREPARING, CANCEL]);
    expect(qrCodes()).toEqual([]);
  });

  test('[SHARING-373.1] says to connect, and shows no QR code, when the phone has no network', async () => {
    await ready();
    const before = alertsShown().length;
    goOffline();

    await pressInMove(SHOW);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_SHOW, CONNECT]);
    goOnline();
    expect(moveLines()).toEqual(NEW_SIDE);
    expect(qrCodes()).toEqual([]);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-373.1] says to connect, and gets no device identity, when the build names no API', async () => {
    delete process.env.EXPO_PUBLIC_API_URL;
    const { phone } = await startNewPhone();
    await openMove();
    const before = alertsShown().length;
    const from = mark();

    await pressInMove(SHOW);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_SHOW, CONNECT]);
    expect(received().slice(from)).toEqual([]);
    expect(await deviceOn(phone)).toBeUndefined();
    expect(moveLines()).toEqual(NEW_SIDE);
  });

  test('[SHARING-373.1] says to connect, and shows no QR code, when the room cannot be reached', async () => {
    await ready();
    const before = alertsShown().length;
    roomsCannotBeReached();

    await pressInMove(SHOW);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_SHOW, CONNECT]);
    expect(openings()).toHaveLength(1);
    expect(connections()).toHaveLength(1);
    expect(qrCodes()).toEqual([]);
    expect(moveLines()).toEqual(NEW_SIDE);
  });

  test.each([
    ['answers 500', 500, ''],
    ['answers something it cannot read', 200, '{"ok":true}'],
    ['says the transfer is taken', 409, '{"error":"transfer-taken"}'],
  ])(
    '[SHARING-373.1] says something went wrong, and does not connect, when the API %s',
    async (_, status, body) => {
      await ready();
      const before = alertsShown().length;
      apiAnswersNext(isOpening, status, body);

      await pressInMove(SHOW);

      expect(await alertNumber(before + 1)).toEqual([
        UNABLE_TO_SHOW,
        WENT_WRONG,
      ]);
      expect(openings()).toHaveLength(1);
      expect(connections()).toEqual([]);
      expect(moveLines()).toEqual(NEW_SIDE);
    },
  );

  test('[SHARING-373.1] puts the seed and the box secret key in neither the pairing code nor any request or message', async () => {
    const { phone } = await ready();

    const pairing = await showQr();

    const { seed, secret } = boxKeysOf((await deviceOn(phone))!);
    for (const bytes of [seed, secret]) {
      for (const writing of [
        hex(bytes),
        Buffer.from(bytes).toString('base64'),
        Buffer.from(bytes).toString('base64url'),
      ])
        expect(pairing.text).not.toContain(writing);
      expect(requestsHold(bytes)).toBe(false);
      expect(messagesHold(bytes)).toBe(false);
    }
  });
});

describe('SHARING-374.1', () => {
  test('[SHARING-374.1] shows the same QR code, and asks nothing, when the screen is left and opened again', async () => {
    await ready();
    const pairing = await showQr();
    const from = mark();

    await goBackFrom(TITLE);
    await openMove();

    expect(pairingShown().text).toBe(pairing.text);
    expect(transferRequests(from)).toEqual([]);
    expect(connections()).toHaveLength(1);
  });

  test('[SHARING-374.1] keeps the QR code in memory only, so it is gone once the app starts again', async () => {
    const { phone, app } = await ready();
    const pairing = await showQr();
    expect(localDataHolds(phone, pairing.transferId)).toBe(false);
    expect(
      secureStoreEntries().some(({ value }) =>
        value.includes(pairing.transferId),
      ),
    ).toBe(false);
    await close(app);

    await startOn(phone);
    await openMove();

    expect(moveLines()).toEqual(NEW_SIDE);
    expect(qrCodes()).toEqual([]);
  });

  test('[SHARING-374.1] shows the QR code until 10 minutes after the transfer was opened, then closes the connection and says it expired', async () => {
    await ready();
    const pairing = await showQr();
    const expires = transferOnApi(pairing.transferId)!.openedAtMs + TEN_MINUTES;
    const before = alertsShown().length;

    await clockTo(expires - 1);
    expect(qrCodes()).toHaveLength(1);
    expect(alertsShown()).toHaveLength(before);
    expect(theConnection().state).toBe('open');
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual(QR_EXPIRED);
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(NEW_SIDE);
    expect(qrCodes()).toEqual([]);
  });

  test('[SHARING-374.1] tells the old phone to stop, and says the QR code expired, when it expires while the digits are shown', async () => {
    await ready();
    const pairing = await showQr();
    const expires = transferOnApi(pairing.transferId)!.openedAtMs + TEN_MINUTES;
    await hello(oldPhone());
    const before = alertsShown().length;

    await clockTo(expires);

    expect(await alertNumber(before + 1)).toEqual(QR_EXPIRED);
    expect(textsSent()).toEqual([{ type: 'stop' }]);
    expect(theConnection().state).toBe('closed by the app');
  });

  test('[SHARING-374.1] no longer looks at the expiry once it has sent ready', async () => {
    await ready();
    const pairing = await showQr();
    const expires = transferOnApi(pairing.transferId)!.openedAtMs + TEN_MINUTES;
    // The old phone comes late, so the app has waited less than 60 seconds for start
    // when the QR code would expire (SHARING-359.2).
    await clockTo(expires - 10_000);
    await toReady(oldPhone(), pairing);
    const before = alertsShown().length;

    await clockTo(expires);
    await settle();

    expect(alertsShown()).toHaveLength(before);
    expect(theConnection().state).toBe('open');
    expect(moveLines()).toEqual([WAITING_FOR_OLD, CANCEL]);
  });

  test('[SHARING-374.1] opens another transfer when Show QR Code is pressed after the QR code expired', async () => {
    await ready();
    const first = await showQr();
    const before = alertsShown().length;
    await clockTo(transferOnApi(first.transferId)!.openedAtMs + TEN_MINUTES);
    await alertNumber(before + 1);
    const from = mark();

    const second = await showQr();

    expect(openings(from).map(({ transferId }) => transferId)).toEqual([
      second.transferId,
    ]);
    expect(second.transferId).not.toBe(first.transferId);
    expect(second.text).not.toBe(first.text);
  });
});

describe('SHARING-375.1', () => {
  test('[SHARING-375.1] hands the system’s share sheet the pairing code and nothing else, and goes on showing the QR code', async () => {
    const share = jest
      .spyOn(Share, 'share')
      .mockResolvedValue({ action: 'sharedAction', activityType: undefined });
    await ready();
    const pairing = await showQr();
    const from = mark();

    await pressInMove(SHARE);

    expect(share).toHaveBeenCalledTimes(1);
    const texts = Object.values(share.mock.calls[0][0] as object);
    expect(texts.length).toBeGreaterThan(0);
    for (const text of texts) expect(text).toBe(pairing.text);
    expect(qrCodes()).toHaveLength(1);
    expect(theConnection().state).toBe('open');
    expect(transferRequests(from)).toEqual([]);
  });
});

describe('SHARING-378.1', () => {
  test('[SHARING-378.1] shows six digits from the random source, and neither the QR code nor Share Code, once the old phone says hello', async () => {
    await ready();
    await showQr();

    await hello(oldPhone(), four('0001e240'));

    expect(moveLines()).toEqual([ENTER_ON_OLD, '123 456', CANCEL]);
    expect(qrCodes()).toEqual([]);
    expect(moveButton(SHARE)).toBeUndefined();
  });

  test.each([
    ['ffffffff then 075bcd15', [four('ffffffff'), four('075bcd15')], '456 789'],
    ['000f4240', [four('000f4240')], '000 000'],
  ])(
    '[SHARING-378.1] draws again when 4 bytes give no digits, and keeps leading zeros: %s shows %s',
    async (_, bytes, shown) => {
      await ready();
      await showQr();

      await hello(oldPhone(), ...bytes);

      expect(moveLines()).toEqual([ENTER_ON_OLD, shown, CANCEL]);
    },
  );

  test('[SHARING-378.1] puts the digits in no request and no message', async () => {
    await ready();
    const pairing = await showQr();
    const old = oldPhone();

    await toReady(old, pairing);

    expect(codeShown()).toBeUndefined();
    expect(requestsHold('123456')).toBe(false);
    expect(messagesHold('123456')).toBe(false);
  });
});

describe('SHARING-380.1', () => {
  /** Shows the QR code and the digits 123 456. */
  async function showingDigits() {
    await ready();
    const pairing = await showQr();
    const old = oldPhone();
    await hello(old, four('0001e240'));
    return { pairing, old };
  }

  const boxWith = (
    old: OldPhone,
    pairing: Pairing,
    code: string,
    transferId = pairing.transferId,
  ) => ({
    type: 'key',
    box: keyBox({
      from: old.secretKey,
      to: pairing.publicKey,
      transferId,
      code,
      bundleKey: old.bundleKey,
    }),
  });

  test('[SHARING-380.1] answers ready, and waits for the old phone, when the box opens with the digits on the screen', async () => {
    const { pairing, old } = await showingDigits();

    await peerSends(boxWith(old, pairing, '123456'));

    expect(textsSent()).toEqual([{ type: 'ready' }]);
    expect(moveLines()).toEqual([WAITING_FOR_OLD, CANCEL]);
  });

  test('[SHARING-380.1] answers wrong-code and keeps the digits for a box made with others, and ready for the right one after it', async () => {
    const { pairing, old } = await showingDigits();

    await peerSends(boxWith(old, pairing, '654321'));
    expect(textsSent()).toEqual([{ type: 'wrong-code' }]);
    expect(moveLines()).toEqual([ENTER_ON_OLD, '123 456', CANCEL]);
    await peerSends(boxWith(old, pairing, '123456'));

    expect(textsSent()).toEqual([{ type: 'wrong-code' }, { type: 'ready' }]);
  });

  test('[SHARING-380.1] answers wrong-code for a box made for another transfer ID', async () => {
    const { pairing, old } = await showingDigits();

    await peerSends(boxWith(old, pairing, '123456', 'ab'.repeat(32)));

    expect(textsSent()).toEqual([{ type: 'wrong-code' }]);
  });

  test('[SHARING-380.1] [SHARING-349.3] ends the move at the fifth box that does not open, without a fifth wrong-code', async () => {
    const { pairing, old } = await showingDigits();
    const before = alertsShown().length;

    for (const code of ['111111', '222222', '333333', '444444'])
      await peerSends(boxWith(old, pairing, code));
    expect(alertsShown()).toHaveLength(before);
    await peerSends(boxWith(old, pairing, '555555'));

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      TOO_MANY_CODES,
    ]);
    expect(typesSent()).toEqual([
      'wrong-code',
      'wrong-code',
      'wrong-code',
      'wrong-code',
      'stop',
    ]);
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(NEW_SIDE);
  });
});

describe('SHARING-348.2', () => {
  test('[SHARING-348.2] acknowledges each chunk and then asks to replace, with nothing written but the device identity', async () => {
    const { dana, phone } = await ready();
    const before = tablesBut(phone, 'device_identity');
    // One chunk while the schema's pages fit in a segment; more once they do not.
    const count = Math.ceil(dana.bundle.length / PIECE);

    await toConfirmation(dana);

    expect(typesSent()).toEqual(['ready', ...Array(count).fill('ack')]);
    expect(acknowledged()).toEqual([...Array(count).keys()]);
    expect(tablesBut(phone, 'device_identity')).toEqual(before);
    expect(await deviceOn(phone)).toBeDefined();
  });

  test('[SHARING-348.2] acknowledges each of three chunks in order, and asks to replace only after the third', async () => {
    const { dana } = await ready({ seed: { expenses: THREE } });
    expect(Math.ceil(dana.bundle.length / PIECE)).toBe(3);
    const pairing = await showQr();
    const old = oldPhone();
    await toReady(old, pairing);
    apiHasApproval(pairing.transferId, {
      device: dana.device,
      groups: dana.approved,
    });
    const chunks = chunksOf(dana.bundle, old.bundleKey, pairing.transferId);
    const before = alertsShown().length;

    await peerSends({ type: 'start', count: 3 });
    for (const [index, chunk] of chunks.entries()) {
      await peerSends(chunk);
      await until(
        () => acknowledged().includes(index),
        `the acknowledgement of chunk ${index}`,
      );
      if (index < 2) expect(alertsShown()).toHaveLength(before);
    }

    expect(acknowledged()).toEqual([0, 1, 2]);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  });

  test('[SHARING-348.2] needs the old phone no more once every chunk is in: replaces and finishes after the connection closed', async () => {
    const { dana } = await ready();
    await toConfirmation(dana);
    await peerLeaves();
    const before = alertsShown().length;

    await replace();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(alertsShown()).toHaveLength(before);
  });

  test('[SHARING-348.2] takes no notice of what the old phone sends once every chunk is in: the confirmation stays', async () => {
    const { dana, phone } = await ready();
    const data = tablesBut(phone, 'device_identity');
    const before = alertsShown().length;
    const pairing = await showQr();
    const old = oldPhone();
    await toReady(old, pairing);
    const chunks = chunksOf(dana.bundle, old.bundleKey, pairing.transferId);
    await oldPhoneSendsBundle(old, pairing.transferId, dana.bundle, { chunks });
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);

    await peerSends(chunks[0]);
    await peerSends({ type: 'start', count: 2 });
    await settle();

    expect(alertsShown()).toHaveLength(before + 1);
    expect(typesSent()).not.toContain('stop');
    expect(theConnection().state).toBe('open');
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
  });
});

describe('SHARING-349.3', () => {
  /** Does `drive`, then expects the alert that says why the data cannot be moved, with nothing written. */
  async function expectCannotMove(
    message: string,
    { phone }: Ready,
    drive: () => Promise<unknown>,
  ) {
    const before = alertsShown().length;
    const data = tablesBut(phone, 'device_identity');
    const keys = groupKeys();

    await drive();

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, message]);
    await settle();
    expect(alertsShown()).toHaveLength(before + 1);
    expect(typesSent().at(-1)).toBe('stop');
    expect(theConnection().state).toBe('closed by the app');
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
    expect(groupKeys()).toEqual(keys);
    expect(finishes()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);
    expect(moveLines()).toEqual(NEW_SIDE);
  }

  test.each([['{"type":"ready"}'], ['not json']])(
    '[SHARING-349.3] says the data cannot be used, and stops, when the first message is %s and not hello',
    async (message) => {
      await expectCannotMove(UNUSABLE, await ready(), async () => {
        await showQr();
        await peerSends(message);
      });
    },
  );

  test('[SHARING-349.3] says the data cannot be used when a second hello comes while the digits are shown', async () => {
    await expectCannotMove(UNUSABLE, await ready(), async () => {
      await showQr();
      const old = oldPhone();
      await hello(old);
      await peerSends({ type: 'hello', boxKey: old.publicKey });
    });
  });

  test('[SHARING-349.3] says the data cannot be used when start comes while the digits are shown', async () => {
    await expectCannotMove(UNUSABLE, await ready(), async () => {
      await showQr();
      await hello(oldPhone());
      await peerSends({ type: 'start', count: 1 });
    });
  });

  test('[SHARING-349.3] says the data cannot be used when a chunk comes before start', async () => {
    await expectCannotMove(UNUSABLE, await ready(), async () => {
      const pairing = await showQr();
      const old = oldPhone();
      await toReady(old, pairing);
      await peerSends(threeChunks(old, pairing.transferId)[0]);
    });
  });

  test('[SHARING-349.3] says the data cannot be used when a chunk was replaced', async () => {
    const made = await ready();
    await expectCannotMove(UNUSABLE, made, async () => {
      await showQr();
      await danaSendsData(made.dana, {
        chunks: () => [new Uint8Array(randomBytes(300))],
      });
    });
  });

  test('[SHARING-349.3] says the data cannot be used when two chunks changed places', async () => {
    const made = await ready({ seed: { expenses: THREE } });
    await expectCannotMove(UNUSABLE, made, async () => {
      await showQr();
      await danaSendsData(made.dana, {
        chunks: (old, transferId) => {
          const chunks = chunksOf(made.dana.bundle, old.bundleKey, transferId);
          return [chunks[1], chunks[0], ...chunks.slice(2)];
        },
      });
    });
  });

  test('[SHARING-349.3] says the data cannot be used when what the chunks hold is a bundle of another version', async () => {
    const made = await ready({
      change: ({ file, keys }) => {
        const bundle = bundleOf(file, keys);
        bundle[0] = 2;
        return { bundle };
      },
    });
    await expectCannotMove(UNUSABLE, made, async () => {
      await showQr();
      await danaSendsData(made.dana);
    });
  });

  test('[SHARING-349.3] says the data cannot be used when the export file in the bundle is no database', async () => {
    const made = await ready({
      change: () => ({ file: new Uint8Array(Buffer.from('not a database')) }),
    });
    await expectCannotMove(UNUSABLE, made, async () => {
      await showQr();
      await danaSendsData(made.dana);
    });
  });

  test('[SHARING-349.3] [BACKUP-81.1] rejects a damaged template before replacing data or group keys', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'transfer-'));
    try {
      const made = await ready({
        change: ({ file }) => ({
          file: editedFile(
            file,
            directory,
            "UPDATE categories SET name='Books' WHERE name='Shopping'",
          ),
        }),
      });
      await expectCannotMove(UNUSABLE, made, async () => {
        await showQr();
        await danaSendsData(made.dana);
      });
    } finally {
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });

  test('[SHARING-349.3] says the data cannot be used when the export file has a table the app does not have', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'transfer-'));
    const made = await ready({
      change: ({ file }) => ({
        file: editedFile(file, directory, 'CREATE TABLE extra (x)'),
      }),
    });
    await expectCannotMove(UNUSABLE, made, async () => {
      await showQr();
      await danaSendsData(made.dana);
    });
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test('[SHARING-349.3] says the data cannot be used when the bundle lacks the key of the key epoch the file records for a ledger', async () => {
    const made = await ready({
      then: (database, { groups }) =>
        saveGroupKey(database, {
          groupId: groups.Brisbane,
          epoch: 2,
          key: new Uint8Array(32).fill(2),
        }),
    });
    await expectCannotMove(UNUSABLE, made, async () => {
      await showQr();
      await danaSendsData(made.dana);
    });
  });

  test('[SHARING-349.3] says to update the app when the old phone’s export file is from a newer version', async () => {
    const made = await ready({
      change: async ({ file }) => ({
        file: new Uint8Array(
          fs.readFileSync(
            await fromANewerVersion(fileWith('newer.sqlite', file)),
          ),
        ),
      }),
    });
    await expectCannotMove(NEWER, made, async () => {
      await showQr();
      await danaSendsData(made.dana);
    });
  });

  test('[SHARING-349.3] [SHARING-352.4] asks to replace for an export file of an older version, and moves it upgraded', async () => {
    const { dana, brisbane, phone } = await ready({
      change: async ({ file }) => ({
        file: new Uint8Array(
          fs.readFileSync(
            await fromBeforeLastMigration(fileWith('older.sqlite', file)),
          ),
        ),
      }),
    });
    const migrations = dataIn(phone.database)._migrations;
    noNetworkFor(isFinish);

    await toConfirmation(dana);
    await replace();

    expect(dataIn(phone.database)._migrations).toEqual(migrations);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });
});

describe('SHARING-382.2', () => {
  test('[SHARING-382.2] says it waits for the old phone, then how much it has received, with Cancel and no Show QR Code', async () => {
    const { dana } = await ready({ seed: { expenses: THREE } });
    const pairing = await showQr();
    const old = oldPhone();
    await toReady(old, pairing);
    apiHasApproval(pairing.transferId, {
      device: dana.device,
      groups: dana.approved,
    });
    const chunks = chunksOf(dana.bundle, old.bundleKey, pairing.transferId);
    expect(chunks).toHaveLength(3);
    const before = alertsShown().length;
    expect(moveLines()).toEqual([WAITING_FOR_OLD, CANCEL]);

    await peerSends({ type: 'start', count: 3 });
    expect(moveLines()).toEqual([receiving(0), CANCEL]);
    expect(moveButton(SHOW)).toBeUndefined();
    await peerSends(chunks[0]);
    await until(() => acknowledged().includes(0), 'the first acknowledgement');
    expect(moveLines()).toEqual([receiving(33), CANCEL]);
    await peerSends(chunks[1]);
    await until(() => acknowledged().includes(1), 'the second acknowledgement');
    expect(moveLines()).toEqual([receiving(66), CANCEL]);
    expect(moveButton(SHOW)).toBeUndefined();
    expect(alertsShown()).toHaveLength(before);
    await peerSends(chunks[2]);

    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  });

  test('[SHARING-382.2] shows Receiving… 100% with neither Cancel nor Show QR Code while the confirmation is open', async () => {
    const { dana } = await ready();

    await toConfirmation(dana);

    expect(moveLines()).toEqual([receiving(100)]);
    expect(moveButton(CANCEL)).toBeUndefined();
    expect(moveButton(SHOW)).toBeUndefined();
  });

  test('[SHARING-382.2] shows Finishing… with neither Cancel nor Show QR Code after Replace, while the request that finishes has no answer', async () => {
    const { dana } = await ready();
    await toConfirmation(dana);
    const release = keepAnswersBack(isFinish);

    await pressAlertButton('Replace');
    await until(() => finishes().length > 0, 'the request that finishes');

    expect(moveLines()).toEqual([FINISHING]);
    expect(moveButton(CANCEL)).toBeUndefined();
    expect(moveButton(SHOW)).toBeUndefined();
    await release();
    await settle();
  });
});

describe('SHARING-351.2', () => {
  test('[SHARING-351.2] asks before it writes anything, with when the data is from and how much it holds', async () => {
    const { dana, phone } = await ready();
    const before = alertsShown().length;
    const data = tablesBut(phone, 'device_identity');

    await showQr();
    await danaSendsData(dana);

    expect(await alertNumber(before + 1)).toEqual([
      REPLACE,
      replaceMessage(EXPORTED, '1 group', '1 expense'),
    ]);
    expect(lastAlertButtons()).toEqual([
      ['Cancel', 'cancel'],
      ['Replace', 'destructive'],
    ]);
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
  });

  test('[SHARING-351.2] writes nothing and finishes nothing on Cancel, tells the old phone to stop, and shows Show QR Code again', async () => {
    const { dana, phone } = await ready();
    await toConfirmation(dana);
    const data = dataIn(phone.database);
    const entries = secureStoreEntries();
    const before = alertsShown().length;

    await pressAlertButton('Cancel');
    await settle();

    expect(dataIn(phone.database)).toEqual(data);
    expect(secureStoreEntries()).toEqual(entries);
    expect(finishes()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);
    expect(typesSent().at(-1)).toBe('stop');
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(NEW_SIDE);
    expect(alertsShown()).toHaveLength(before);
  });
});

describe('SHARING-352.4', () => {
  test('[BACKUP-79.2] a manual Shopping remains literal next to a translated Travel after moving', async () => {
    const { dana, brisbane } = await ready({
      then: async (database, { groups }) => {
        const { id, color } = (
          await listCategories(database, groups.Brisbane)
        ).find((c) => c.name === 'Shopping')!;
        for (const name of ['Books', 'Shopping'])
          await updateCategory(database, { id, name, color });
      },
    });
    noNetworkFor(isFinish);
    await toConfirmation(dana);
    await replace();
    await openCategories(brisbane);
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect(
      ['Shopping', '購物', '旅遊'].map(
        (name) => screen.queryAllByText(name).length,
      ),
    ).toEqual([1, 0, 1]);
  });
  test('[BACKUP-79.2] the new phone displays the source ledger’s default names in its own language', async () => {
    const { dana, brisbane } = await ready();
    noNetworkFor(isFinish);
    await toConfirmation(dana);
    await replace();
    await openCategories(brisbane);
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect(screen.queryAllByText('購物')).toHaveLength(1);
    expect(screen.queryAllByText('Shopping')).toHaveLength(0);
  });

  test('[SHELL-94.1] leaves the new phone in English, with nothing selected, after a move from a phone on which 繁體中文 was chosen', async () => {
    const { dana, phone, app } = await ready({
      exporting: async (danas) => {
        const danasApp = await startOn(danas);
        await chooseLanguage('繁體中文');
        const { copy } = await exportData('匯出資料');
        await close(danasApp);
        // The next phone is another one.
        setAppLanguage(null);
        return copy;
      },
    });
    await toConfirmation(dana);
    await replace();

    expect(screen.getByText('Coffee')).toBeOnTheScreen();
    const inEnglish = async () => {
      expect(tabTitles()).toEqual(['Groups', 'Expenses', 'Settings']);
      await tapTab('Settings');
      expect(languageRow()).toBe('Language, System');
    };
    await inEnglish();
    await close(app);
    await startOn(phone);
    await inEnglish();
  });

  test('[SHARING-352.4] replaces all the data with the old phone’s, keeps its own device identity, and holds the ledger as its own, with the transfer ID, while the transfer waits to finish', async () => {
    const { dana, brisbane, phone } = await ready(undefined, {
      expenses: [TEA],
    });
    const { pairing } = await toConfirmation(dana);
    const device = await deviceOn(phone);
    const release = keepAnswersBack(isFinish);

    await pressAlertButton('Replace');
    await until(() => finishes().length > 0, 'the request that finishes');

    expect(keyEntry(brisbane)).toBe(hex(dana.keys[brisbane]));
    const data = dataIn(phone.database);
    expect(data.expenses.some((row) => row.includes('Coffee'))).toBe(true);
    expect(data.expenses.some((row) => row.includes('Tea'))).toBe(false);
    expect(data.local_identity.join()).toContain(dana.identity.userId);
    expect(await deviceOn(phone)).toBe(device);
    expect(device).not.toBe(dana.device);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    expect(localDataHolds(phone, pairing.transferId)).toBe(true);
    expect(finishes()[0].deviceId).toBe(device);
    expect(finishes()[0].transferId).toBe(pairing.transferId);
    // Every record but the roster's entries keeps the stamps Dana's phone gave it.
    const notRoster = (rows: string[]) =>
      rows.filter((row) => !row.includes('"type":"device"'));
    expect(notRoster(data.sync_records)).toEqual(
      notRoster(dataIn(dana.phone.database).sync_records),
    );
    await release();
  });

  test('[SHARING-352.4] has the group key in the secure store before it writes the local data', async () => {
    const { dana, brisbane, phone } = await ready();
    await toConfirmation(dana);
    const alerts = alertsShown().length;
    const before = dataIn(phone.database);
    // The first write of the replacement fails, and nothing can be deleted from the secure
    // store: what it holds afterwards is what the app stored before it wrote any data.
    failSecureStoreDeletes();
    failWritesAfter(0);

    await pressAlertButton('Replace');

    expect(await alertNumber(alerts + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    expect(keyEntry(brisbane)).toBe(hex(dana.keys[brisbane]));
    expect(dataIn(phone.database)).toEqual(before);
  });

  test('[SHARING-352.4] says the data could not be moved, changes nothing and tells the old phone to stop, when the secure store takes nothing', async () => {
    const { dana, phone } = await ready(undefined, { expenses: [TEA] });
    await toConfirmation(dana);
    const before = alertsShown().length;
    const data = dataIn(phone.database);
    failSecureStoreWrites();

    await pressAlertButton('Replace');

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    secureStoreWorks();
    expect(dataIn(phone.database)).toEqual(data);
    expect(data.expenses.some((row) => row.includes('Tea'))).toBe(true);
    expect(finishes()).toEqual([]);
    expect(typesSent().at(-1)).toBe('stop');
  });

  test('[SHARING-352.4] removes the key it stored when the second key cannot be stored, and changes nothing', async () => {
    const { dana, brisbane, phone } = await ready({
      change: ({ keys }) => ({
        keys: [
          ...keys,
          {
            groupId: keys[0].groupId,
            epoch: 2,
            key: new Uint8Array(32).fill(2),
          },
        ],
      }),
    });
    await toConfirmation(dana);
    const before = alertsShown().length;
    const data = dataIn(phone.database);
    // The key of key epoch 1 is stored, and the one of key epoch 2 after it is not.
    failSecureStoreWritesExcept(`group-key.${brisbane}.1`);

    await pressAlertButton('Replace');

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    secureStoreWorks();
    expect(dataIn(phone.database)).toEqual(data);
    expect(keyEntry(brisbane, 1)).toBeUndefined();
    expect(keyEntry(brisbane, 2)).toBeUndefined();
    expect(finishes()).toEqual([]);
  });

  test('[SHARING-352.4] leaves the local data as it was, and no key in the secure store, when the replacement fails at its third statement', async () => {
    const { dana, brisbane, phone } = await ready(undefined, {
      expenses: [TEA],
    });
    await toConfirmation(dana);
    const before = alertsShown().length;
    const data = dataIn(phone.database);
    failWritesAfter(2);

    await pressAlertButton('Replace');

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    expect(dataIn(phone.database)).toEqual(data);
    expect(keyEntry(brisbane)).toBeUndefined();
    expect(finishes()).toEqual([]);
  });

  test('[SHARING-352.4] keeps a read-only copy of the old phone a copy for its reason, and brings none of its join requests', async () => {
    const { dana, phone } = await ready({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
      then: async (database, { groups }) => {
        await makeReadOnlyCopy(database, groups.Tokyo, 'left');
        await database.run(
          `INSERT INTO join_requests (code, secret, groupName, name, sent)
           VALUES ('3q2-7wEjRWeJq83vEjRWeA', 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8', 'Osaka', 'Dana', 1)`,
        );
      },
    });
    expect(dataIn(dana.phone.database).join_requests).toHaveLength(1);
    noNetworkFor(isFinish);

    await toConfirmation(dana);
    await replace();

    expect(await copyOn(phone, dana.groups.Tokyo)).toMatchObject({
      reason: 'left',
    });
    expect(await copyOn(phone, dana.groups.Brisbane)).toBeUndefined();
    expect(dataIn(phone.database).join_requests).toEqual([]);
    await tapTab('Groups');
    expect(screen.queryByText('Waiting for approval')).toBeNull();
    expect(screen.queryByText('Osaka')).toBeNull();
    // Only Brisbane waits to finish: the request names no other group.
    expect((await unsentOn(phone)).map(({ groupId }) => groupId)).toEqual([
      dana.groups.Brisbane,
    ]);
  });
});

describe('SHARING-353.1', () => {
  /** Moves Dana's data here with no network for the request that finishes, so its events stay unsent. */
  async function replaced(options?: Options) {
    const made = await ready(options);
    noNetworkFor(isFinish);
    await toConfirmation(made.dana);
    jest.setSystemTime(T + 60_000);
    await replace();
    return { ...made, device: (await deviceOn(made.phone))! };
  }

  test('[SHARING-353.1] writes the roster entry of this phone for the member the old phone stood for, and leaves the old phone’s entry to the rotation', async () => {
    const { dana, brisbane, phone, device } = await replaced();

    const events = (await unsentOn(phone)).map(
      ({ content }) => content as unknown as Roster,
    );

    expect(events).toEqual([
      {
        version: 1,
        type: 'device',
        id: device,
        stamp: { ms: T + 60_000, counter: expect.any(Number), device },
        units: {
          member: {
            value: {
              memberId: dana.you[brisbane],
              userId: dana.identity.userId,
              boxKey: boxKeysOf(device).publicKey,
            },
          },
        },
      },
    ]);
    // The old phone's entry still stands for Dana: the phone that rotates the key changes it.
    const oldEntry = (rows: string[]) =>
      rows.filter(
        (row) => row.includes('"type":"device"') && row.includes(dana.device),
      );
    const before = oldEntry(dataIn(dana.phone.database).sync_records);
    expect(before).not.toEqual([]);
    expect(oldEntry(dataIn(phone.database).sync_records)).toEqual(before);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openMembers('Brisbane');
    expect(membersShown()).toContain('Dana (You)');
  });

  test('[SHARING-353.1] writes only this phone’s entry when the roster has none for the old phone, which made the group', async () => {
    const { dana, brisbane, phone, device } = await replaced({
      ownEntry: false,
    });

    const events = (await unsentOn(phone)).map(
      ({ content }) => content as unknown as Roster,
    );

    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'device',
      id: device,
      units: { member: { value: { memberId: dana.you[brisbane] } } },
    });
  });

  test('[SHARING-353.1] writes one event for each shared ledger, each with an ID of its own and one stamp after the other', async () => {
    const { dana, phone } = await replaced({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
    });

    const events = await unsentOn(phone);

    expect(events.map(({ groupId }) => groupId).sort()).toEqual(
      [dana.groups.Brisbane, dana.groups.Tokyo].sort(),
    );
    expect(new Set(events.map(({ id }) => id)).size).toBe(2);
    const counters = events
      .map(({ content }) => (content as unknown as Roster).stamp.counter)
      .sort((a, b) => a - b);
    expect(counters[1]).toBe(counters[0] + 1);
  });

  test('[SHARING-353.1] bases this phone’s entry on the stamp that made it nobody’s, when the phone was in the group before', async () => {
    // The new phone has its device identity first, so the old phone's roster can name it.
    const phone = newPhone();
    await writeData(phone, {}, (database) =>
      settled(
        sendApiRequest(database, {
          apiUrl: API,
          method: 'GET',
          path: '/example/items',
        }),
      ).then(() => undefined),
    );
    const device = (await deviceOn(phone))!;
    const own = secureStoreEntries();
    const first = { ms: T - 50_000, counter: 0, device: OTHER_DEVICE };
    const left = { ms: T - 40_000, counter: 0, device: OTHER_DEVICE };
    const dana = await danasBundle({
      then: async (database, { groups, you, identity }) => {
        await applySyncEvents(database, groups.Brisbane, [
          relayed(
            created('device' as never, device, first, {
              member: {
                memberId: you[groups.Brisbane],
                userId: identity.userId,
                boxKey: 'ab'.repeat(32),
              },
            }),
          ),
          relayed(
            changed(
              'device' as never,
              device,
              left,
              { member: null },
              { member: first },
            ),
          ),
        ]);
      },
    });
    for (const { key, value } of own) addSecureStoreEntry(key, value);
    noNetworkFor(isFinish);
    await startOn(phone);
    await openMove();
    await toConfirmation(dana);
    await replace();

    const [entry] = (await unsentOn(phone)).map(
      ({ content }) => content as unknown as Roster,
    );

    expect(entry).toMatchObject({
      type: 'device',
      id: device,
      units: { member: { base: left } },
    });
  });
});

describe('SHARING-354.2', () => {
  test('[SHARING-354.2] finishes the transfer as this phone with only its roster event under the group’s key, then tells the old phone done and holds the transfer ID no more', async () => {
    const { dana, brisbane, phone } = await ready();
    const { pairing } = await toConfirmation(dana);
    const alerts = alertsShown().length;

    await replace();

    const device = (await deviceOn(phone))!;
    const [finish] = finishes();
    expect(finishes()).toHaveLength(1);
    expect(finish.transferId).toBe(pairing.transferId);
    expect(finish.deviceId).toBe(device);
    expect(finish.fields).toEqual(['groups']);
    expect(finish.groups.map(({ groupId }) => groupId)).toEqual([brisbane]);
    const opened = finish.groups[0].events.map((event) =>
      openedEvent(brisbane, dana.keys[brisbane], device, event),
    );
    expect(opened.map((event) => [event?.type, event?.id])).toEqual([
      ['device', device],
    ]);
    expect(opened[0]!.units.member.value).toMatchObject({
      memberId: dana.you[brisbane],
    });
    await waitFor(async () => expect(await unsentOn(phone)).toEqual([]));
    expect(typesSent().at(-1)).toBe('done');
    expect(theConnection().state).toBe('closed by the app');
    expect(localDataHolds(phone, pairing.transferId)).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(screen.getByText('Coffee')).toBeOnTheScreen();
    expect(alertsShown()).toHaveLength(alerts);
    // The phone is in Brisbane now: Move to a New Phone shows the old phone's side.
    await showMove();
    expect(moveButton(SCAN)).toBeDefined();
    expect(moveButton(SHOW)).toBeUndefined();
  });

  test('[SHARING-354.2] syncs the ledger once the transfer is finished, and rotates its key when the API says it needs one', async () => {
    const { dana, brisbane, from } = await ready(withTaylorsPhone);
    await toConfirmation(dana);

    await replace();

    await waitFor(() => expect(rotations()).toHaveLength(1));
    expect(rotations()[0]).toMatchObject({ epoch: 2, remove: [] });
    // The one event makes the old phone's roster entry nobody's (SHARING-271.1).
    expect(rotations()[0].events).toHaveLength(1);
    await waitFor(() => expect(keyEntry(brisbane, 2)).toBeDefined());
    const sent = linesSince(from);
    expect(
      sent.findIndex((line) =>
        line.startsWith(`GET /groups/${brisbane}/events`),
      ),
    ).toBeGreaterThan(sent.findIndex((line) => line.endsWith('/finish')));
  });

  test('[SHARING-354.2] sends the same event when it finishes again, and uploads a change made meanwhile only afterwards', async () => {
    const { dana, brisbane, phone, from } = await ready(withTaylorsPhone);
    const restore = noNetworkFor(isFinish);
    await toConfirmation(dana);
    await replace();
    const [first] = await unsentOn(phone);
    await onPhone(phone, (database) =>
      applySeed(database, dana.identity, { expenses: [LUNCH] }),
    );
    expect(await unsentOn(phone)).toHaveLength(2);
    restore();

    await syncs();
    await waitFor(() => expect(finishes()).toHaveLength(1));

    expect(finishes()[0].groups[0].events.map(({ id }) => id)).toEqual([
      first.id,
    ]);
    await waitFor(async () => expect(await unsentOn(phone)).toEqual([]));
    const sent = linesSince(from);
    expect(sent.indexOf(`POST /groups/${brisbane}/events`)).toBeGreaterThan(
      sent.findIndex((line) => line.endsWith('/finish')),
    );
  });

  test.each([
    ['gets no answer', () => void noNetworkFor(isFinish)],
    [
      'is refused as stale',
      () =>
        apiAnswersNext(
          isFinish,
          409,
          JSON.stringify({ error: 'transfer-stale' }),
        ),
    ],
  ])(
    '[SHARING-354.2] tells the old phone nothing, and has closed the connection once the app is back, when the request that finishes %s',
    async (_, failing) => {
      const { dana } = await ready();
      failing();
      await toConfirmation(dana);

      await replace();

      expect(textsSent().length).toBeGreaterThan(0);
      expect(typesSent()).not.toContain('done');
      expect(theConnection().state).not.toBe('open');
    },
  );
});

describe('SHARING-355.2', () => {
  /** Dana's data is on this phone, and the request that finishes the transfer never reached the API. */
  async function waiting(options?: Options) {
    const made = await ready(options);
    const restore = noNetworkFor(isFinish);
    const { pairing } = await toConfirmation(made.dana);
    await replace();
    return { ...made, restore, transferId: pairing.transferId };
  }

  test('[SHARING-355.2] [SYNC-68.4] shows the moved data and neither downloads nor uploads for the ledger while the request that finishes has no answer', async () => {
    const { brisbane, phone, from } = await waiting();

    expect(selectedTab()).toBe('Expenses');
    expect(screen.getByText('Coffee')).toBeOnTheScreen();
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await waitFor(() => expect(textsOn('Brisbane')).toContain(NO_ANSWER_LINE));
    await syncs();
    expect(groupRequests(brisbane, from)).toEqual([]);
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });

  test('[SHARING-355.2] [SYNC-68.4] finishes by itself when the app starts again with a network, and downloads only after that', async () => {
    const { brisbane, phone, app, restore, from, transferId } = await waiting();
    const [first] = await unsentOn(phone);
    await close(app);
    restore();

    await startOn(phone);

    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(finishes()[0]).toMatchObject({
      transferId,
      fields: ['groups'],
      groups: [{ groupId: brisbane, events: [{ id: first.id }] }],
    });
    await waitFor(() => expect(groupRequests(brisbane, from)).not.toEqual([]));
    const sent = linesSince(from);
    expect(
      sent.findIndex((line) =>
        line.startsWith(`GET /groups/${brisbane}/events`),
      ),
    ).toBeGreaterThan(sent.findIndex((line) => line.endsWith('/finish')));
  });

  test('[SHARING-355.2] saves a change made while the ledger waits, stamped by this phone, and uploads nothing', async () => {
    const { dana, brisbane, phone, from } = await waiting();
    const device = await deviceOn(phone);

    await onPhone(phone, (database) =>
      applySeed(database, dana.identity, { expenses: [LUNCH] }),
    );
    await syncs();

    const unsent = await unsentOn(phone);
    expect(unsent).toHaveLength(2);
    expect(
      (unsent[1].content as unknown as { stamp: { device: string } }).stamp
        .device,
    ).toBe(device);
    expect(groupRequests(brisbane, from)).toEqual([]);
  });

  test('[SHARING-355.2] sends one request for the two ledgers of a transfer', async () => {
    const { dana, phone, app, restore } = await waiting({
      shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
    });
    await close(app);
    restore();

    await startOn(phone);
    await waitFor(() => expect(finishes()).not.toEqual([]));
    await settle();
    await settle();

    expect(finishes()).toHaveLength(1);
    expect(finishes()[0].groups.map(({ groupId }) => groupId)).toEqual(
      Object.values(dana.groups).sort(),
    );
  });

  test.each([
    ['answers 500', 500, ''],
    ['answers something it cannot read', 200, '{"ok":true}'],
  ])(
    '[SHARING-355.2] keeps the ledger waiting, with the transfer ID, and shows no alert when the API %s',
    async (_, status, body) => {
      const { dana, brisbane, phone } = await ready();
      const { pairing } = await toConfirmation(dana);
      const alerts = alertsShown().length;
      apiAnswersNext(isFinish, status, body);

      await replace();

      expect(finishes()).toHaveLength(1);
      expect(await copyOn(phone, brisbane)).toBeUndefined();
      expect(localDataHolds(phone, pairing.transferId)).toBe(true);
      expect(alertsShown()).toHaveLength(alerts);
      await showMove();
      expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    },
  );

  test('[SHARING-355.2] sends the request that finishes when the ledger’s screen is pulled down', async () => {
    const { restore } = await waiting();
    await tapTab('Groups');
    await openGroup('Brisbane');
    restore();

    await pullDown('Brisbane');

    await waitFor(() => expect(finishes()).toHaveLength(1));
  });

  test('[SHARING-355.2] sends the request that finishes again, with the same transfer ID and event IDs, for a file exported while the ledger waited and imported once the transfer was finished', async () => {
    const { brisbane, phone, restore } = await waiting();
    await tapTab('Settings');
    const exported = await exportData();
    restore();
    await syncs();
    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(async () => expect(await unsentOn(phone)).toEqual([]));

    await tapTab('Settings');
    await importFile(exported.copy);

    // Brisbane waits again, and nothing is sent until the next sync (BACKUP-11.4).
    expect(localDataHolds(phone, finishes()[0].transferId)).toBe(true);
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    expect(finishes()).toHaveLength(1);
    await syncs();

    await waitFor(() => expect(finishes()).toHaveLength(2));
    const [first, second] = finishes();
    expect(second.transferId).toBe(first.transferId);
    expect(second.groups[0].events.map(({ id }) => id)).toEqual(
      first.groups[0].events.map(({ id }) => id),
    );
    await waitFor(async () => expect(await unsentOn(phone)).toEqual([]));
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveButton(SCAN)).toBeDefined();
  });

  /** Opens Brisbane's Members and chooses Leave Group in your own menu: the confirmation is up. */
  async function askToLeave() {
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openMembers('Brisbane');
    await chooseForMember('Dana (You)', LEAVE_GROUP);
  }

  test('[SHARING-355.2] makes the waiting ledger a read-only copy of a lapsed phone, and sends nothing, when the data is restored on a phone with an empty secure store', async () => {
    const { brisbane, phone, app, restore, transferId } = await waiting();
    await close(app);
    restore();
    // A backup restored on another phone brings the local data and no secure store.
    emptySecureStore();
    const from = mark();
    const alerts = alertsShown().length;

    await startOn(phone);
    await settle();
    await settle();

    await waitFor(async () =>
      expect(await copyOn(phone, brisbane)).toMatchObject({ reason: 'lapsed' }),
    );
    expect(localDataHolds(phone, transferId)).toBe(false);
    expect(received().slice(from)).toEqual([]);
    expect(alertsShown()).toHaveLength(alerts);
    await showMove();
    expect(moveLines()).toEqual(NEW_SIDE);
    expect(moveButton(TRY_AGAIN)).toBeUndefined();
  });

  test('[SHARING-355.2] makes the waiting ledger of a file a read-only copy of a lapsed phone as soon as a phone without that seed imports it', async () => {
    const { brisbane, app, transferId } = await waiting();
    await tapTab('Settings');
    const exported = await exportData();
    await close(app);
    // The phone that imports it has none of the first phone's secure store.
    emptySecureStore();
    const { phone } = await startNewPhone();

    await importFile(exported.copy);

    expect(await copyOn(phone, brisbane)).toMatchObject({ reason: 'lapsed' });
    expect(localDataHolds(phone, transferId)).toBe(false);
    await showMove();
    expect(moveLines()).toEqual(NEW_SIDE);
  });

  test('[SHARING-276.3] [SHARING-355.2] sends no leave request and says to connect when Leave is pressed while the request that finishes has no answer', async () => {
    const { brisbane, phone } = await waiting();
    await askToLeave();
    const from = mark();

    await pressAlertButton(LEAVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_LEAVE, CONNECT]),
    );
    expect(leaves(from)).toEqual([]);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });

  test('[SHARING-276.3] [SHARING-355.2] sends no leave request and says something went wrong when the request that finishes is answered 500', async () => {
    const { brisbane, phone, restore } = await waiting();
    await askToLeave();
    restore();
    apiAnswersNext(isFinish, 500, '');
    const from = mark();

    await pressAlertButton(LEAVE);

    await waitFor(() =>
      expect(alertsShown().at(-1)).toEqual([UNABLE_TO_LEAVE, TRY_LATER]),
    );
    expect(leaves(from)).toEqual([]);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });

  test('[SHARING-276.3] [SHARING-355.2] finishes the transfer, downloads, and only then leaves, when Leave is pressed once there is a network', async () => {
    const { brisbane, phone, restore } = await waiting();
    await askToLeave();
    restore();
    const from = mark();

    await pressAlertButton(LEAVE);

    await waitFor(() => expect(leaves(from)).toHaveLength(1));
    const sent = linesSince(from);
    const finished = sent.findIndex((line) => line.endsWith('/finish'));
    const downloaded = sent.findIndex((line) =>
      line.startsWith(`GET /groups/${brisbane}/events`),
    );
    const left = sent.findIndex((line) =>
      line.startsWith(`POST /groups/${brisbane}/leave`),
    );
    expect(finished).toBeGreaterThan(-1);
    expect(downloaded).toBeGreaterThan(finished);
    expect(left).toBeGreaterThan(downloaded);
    await waitFor(async () =>
      expect(await copyOn(phone, brisbane)).toMatchObject({ reason: 'left' }),
    );
  });
});

describe('BACKUP-83.2', () => {
  /**
   * Dana's data is moved to this phone while the request that finishes the move never
   * reaches the API, and the phone exports, with Lunch added to Brisbane meanwhile when
   * `lunch` says so; then the move is done, the event that finished it is uploaded, and the
   * app is on the Settings root. Resolves with the file and the rows each waiting ledger had in it.
   */
  async function exportedWhileWaiting(options?: Options, lunch = false) {
    const made = await ready(options);
    const restore = noNetworkFor(isFinish);
    const { pairing } = await toConfirmation(made.dana);
    await replace();
    if (lunch)
      await onPhone(made.phone, (database) =>
        applySeed(database, made.dana.identity, { expenses: [LUNCH] }),
      );
    await tapTab('Settings');
    const exported = await exportData();
    restore();
    await syncs();
    await waitFor(() => expect(finishes()).toHaveLength(1));
    // Lunch's event is not uploaded here: the API of these tests answers only the finish.
    if (!lunch)
      await waitFor(async () => expect(await unsentOn(made.phone)).toEqual([]));
    await tapTab('Settings');
    const waiting = rowsIn<{
      groupId: string;
      device: string;
      transferId: string;
      transferEvent: string;
    }>(
      exported.copy,
      `SELECT groupId, device, transferId, transferEvent FROM sync_groups
        WHERE transferEvent IS NOT NULL ORDER BY groupId`,
    );
    for (const ledger of waiting)
      expect(ledger.transferId).toBe(pairing.transferId);
    return { ...made, file: exported.copy, waiting };
  }

  /** The row of sync_outbox that holds the event `id`. */
  const eventRow = (id: string): Stored => ({
    table: 'sync_outbox',
    column: 'content',
    where: `id = '${id}'`,
  });

  /** Picks `file` with Import Data, and expects the alert and the phone's data as it was. */
  async function expectCannotUse(phone: Phone, file: string) {
    const alerts = alertsShown().length;
    const before = dataIn(phone.database);

    await chooseFile(file);

    expect(await alertNumber(alerts + 1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toHaveLength(alerts + 1);
    expect(dataIn(phone.database)).toEqual(before);
  }

  /** Picks `file` with Import Data, and expects the app to ask before it replaces the data. */
  async function expectReplace(file: string) {
    const alerts = alertsShown().length;

    await chooseFile(file);

    expect((await alertNumber(alerts + 1))[0]).toBe(REPLACE);
  }

  test('[BACKUP-83.2] asks to replace with a file exported while Brisbane waited for the move to finish, whose move ID and event are as the phone wrote them, and Brisbane waits again', async () => {
    const { phone, file, waiting } = await exportedWhileWaiting();
    expect(waiting).toHaveLength(1);
    const [{ transferEvent, device }] = waiting;
    const [{ content }] = rowsIn<{ content: string }>(
      file,
      `SELECT content FROM sync_outbox WHERE id = '${transferEvent}'`,
    );
    expect(JSON.parse(content)).toMatchObject({
      type: 'device',
      id: device,
    });

    await importFile(file);

    expect(localDataHolds(phone, waiting[0].transferId)).toBe(true);
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });

  test.each<[string, string]>([
    ['in uppercase', 'upper(transferId)'],
    ['with its last character left out', 'substr(transferId, 1, 63)'],
    ['followed by a space', "transferId || ' '"],
    ['changed to ../groups', "'../groups'"],
    [
      'changed to ../ followed by its first 61 characters, 64 lowercase characters that are not all hexadecimal',
      "'../' || substr(transferId, 1, 61)",
    ],
  ])(
    '[BACKUP-83.2] writes nothing and says the file cannot be used when Brisbane waits for the move to finish with its move ID %s',
    async (_what, sql) => {
      const { phone, file, waiting } = await exportedWhileWaiting();
      const changed = edited(
        file,
        `UPDATE sync_groups SET transferId = ${sql} WHERE transferId IS NOT NULL`,
      );
      expect(
        rowsIn<{ transferId: string }>(
          changed,
          'SELECT transferId FROM sync_groups WHERE transferId IS NOT NULL',
        ).map(({ transferId }) => transferId),
      ).not.toEqual([waiting[0].transferId]);

      await expectCannotUse(phone, changed);
    },
  );

  const TWO_LEDGERS: Options = {
    shared: { Brisbane: ['Taylor', 'Casey', 'Blake'], Tokyo: [] },
  };

  test('[BACKUP-83.2] asks to replace with a file in which Brisbane and Tokyo wait for the same move to finish', async () => {
    const { file, waiting } = await exportedWhileWaiting(TWO_LEDGERS);
    expect(waiting).toHaveLength(2);

    await expectReplace(file);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when Tokyo waits for the move to finish with another move ID than Brisbane', async () => {
    const { phone, file, dana } = await exportedWhileWaiting(TWO_LEDGERS);
    const other = 'ab'.repeat(32);
    const changed = edited(
      file,
      `UPDATE sync_groups SET transferId = '${other}' WHERE groupId = '${dana.groups.Tokyo}'`,
    );
    expect(
      rowsIn(
        changed,
        'SELECT count(DISTINCT transferId) AS ids FROM sync_groups WHERE transferId IS NOT NULL',
      ),
    ).toEqual([{ ids: 2 }]);

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the events recorded for Brisbane and Tokyo are each the other’s', async () => {
    const { phone, file, waiting } = await exportedWhileWaiting(TWO_LEDGERS);
    const [first, second] = waiting;
    const changed = edited(
      file,
      `UPDATE sync_groups SET transferEvent = CASE groupId
         WHEN '${first.groupId}' THEN '${second.transferEvent}'
         ELSE '${first.transferEvent}' END
       WHERE transferEvent IS NOT NULL`,
    );

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the event recorded for Brisbane is one no event in the file has', async () => {
    const { phone, file } = await exportedWhileWaiting();
    const changed = edited(
      file,
      `UPDATE sync_groups SET transferEvent = '${randomUUID()}' WHERE transferEvent IS NOT NULL`,
    );

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the event recorded for Brisbane is that of Lunch, added while it waited', async () => {
    const { phone, file, waiting } = await exportedWhileWaiting(
      undefined,
      true,
    );
    const lunch = rowsIn<{ id: string }>(
      file,
      `SELECT id FROM sync_outbox WHERE id <> '${waiting[0].transferEvent}'
        AND content LIKE '%"type":"expense"%'`,
    );
    expect(lunch).toHaveLength(1);
    const changed = edited(
      file,
      `UPDATE sync_groups SET transferEvent = '${lunch[0].id}' WHERE transferEvent IS NOT NULL`,
    );

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the API has confirmed the event recorded for Brisbane and the phone still keeps it', async () => {
    const { phone, file, waiting } = await exportedWhileWaiting();
    const changed = edited(
      file,
      `INSERT INTO sync_uploaded_events (eventId) VALUES ('${waiting[0].transferEvent}')`,
    );

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the event recorded for Brisbane names phone-z as its record', async () => {
    const { phone, file, waiting } = await exportedWhileWaiting();
    const changed = edited(file, 'SELECT 1');
    rewriteStored(changed, eventRow(waiting[0].transferEvent), [], (text) =>
      JSON.stringify({ ...(JSON.parse(text) as object), id: 'phone-z' }),
    );

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the event recorded for Brisbane writes a member as its record’s kind, with this phone’s device ID as its record ID', async () => {
    const { phone, file, waiting } = await exportedWhileWaiting();
    const changed = edited(file, 'SELECT 1');
    rewriteStored(changed, eventRow(waiting[0].transferEvent), [], (text) => {
      const event = JSON.parse(text) as { type: string; id: string };
      expect(event).toMatchObject({ type: 'device', id: waiting[0].device });
      return JSON.stringify({ ...event, type: 'member' });
    });

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used on a phone with none of the first phone’s secure store, when Brisbane’s move ID is in uppercase', async () => {
    const { app, file } = await exportedWhileWaiting();
    const changed = edited(
      file,
      'UPDATE sync_groups SET transferId = upper(transferId) WHERE transferId IS NOT NULL',
    );
    await close(app);
    emptySecureStore();
    const { phone } = await startNewPhone();

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the file in which Brisbane waits for the move to finish has no device identity’s record, on the phone that exported it', async () => {
    const { phone, file } = await exportedWhileWaiting();
    const changed = edited(file, 'DELETE FROM device_identity');
    expect(rowsIn(file, 'SELECT deviceId FROM device_identity')).toHaveLength(
      1,
    );
    expect(rowsIn(changed, 'SELECT deviceId FROM device_identity')).toEqual([]);

    await expectCannotUse(phone, changed);
  });

  test('[BACKUP-83.2] writes nothing and says the file cannot be used when the file in which Brisbane waits for the move to finish has no device identity’s record, on a phone with no device identity', async () => {
    const { app, file } = await exportedWhileWaiting();
    const changed = edited(file, 'DELETE FROM device_identity');
    await close(app);
    emptySecureStore();
    const { phone } = await startNewPhone();
    expect(await deviceOn(phone)).toBeUndefined();

    await expectCannotUse(phone, changed);
  });
});

describe('SHARING-356.2', () => {
  /** Moves Dana's data here, with the API refusing to finish the transfer. */
  async function refused(status: number, error: string) {
    const made = await ready();
    const { pairing } = await toConfirmation(made.dana);
    const alerts = alertsShown().length;
    apiAnswersNext(isFinish, status, JSON.stringify({ error }));
    await replace();
    return { ...made, alerts, transferId: pairing.transferId };
  }

  test('[SHARING-356.2] makes the ledger a read-only copy with its event unsent, forgets the transfer ID, and says the old phone still has access, when the transfer is stale', async () => {
    const { brisbane, phone, alerts, transferId } = await refused(
      409,
      'transfer-stale',
    );

    expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
    const copy = await copyOn(phone, brisbane);
    expect(copy).toEqual({ reason: 'not-a-member', unsent: 1 });
    expect(localDataHolds(phone, transferId)).toBe(false);
    expect(screen.getByText('Coffee')).toBeOnTheScreen();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
  });

  test.each([
    ['there is no such transfer', 404, 'no-transfer'],
    ['the transfer has expired', 410, 'transfer-expired'],
    ['the phone is a member already', 409, 'already-a-member'],
    ['the group is full', 413, 'group-full'],
    ['the request is not right', 400, 'request'],
  ])(
    '[SHARING-356.2] makes the ledger a read-only copy and says so when the API answers that %s',
    async (_, status, error) => {
      const { brisbane, phone, alerts } = await refused(status, error);

      expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
      expect(await copyOn(phone, brisbane)).toMatchObject({
        reason: 'not-a-member',
      });
    },
  );

  test('[SHARING-356.2] makes the ledger a copy, and says so once that sync ends, when the phone first connects after the transfer has expired', async () => {
    const { dana, brisbane, phone, app } = await ready();
    const restore = noNetworkFor(isFinish);
    const { pairing } = await toConfirmation(dana);
    await replace();
    await close(app);
    const alerts = alertsShown().length;
    const expires = transferOnApi(pairing.transferId)!.approvedAtMs! + HOUR;
    jest.setSystemTime(expires);
    restore();

    await startOn(phone, { now: new Date(expires).toISOString() });

    expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
    expect(await copyOn(phone, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
  });

  test('[SHARING-356.2] offers Show QR Code again afterwards, and shows a new QR code', async () => {
    const { alerts } = await refused(409, 'transfer-stale');
    await alertNumber(alerts + 1);
    const from = mark();

    await showMove();
    expect(moveLines()).toEqual(NEW_SIDE);
    await showQr();

    expect(openings(from)).toHaveLength(1);
  });
});

describe('SHARING-357.2', () => {
  async function waiting() {
    const made = await ready();
    const restore = noNetworkFor(isFinish);
    await toConfirmation(made.dana);
    await replace();
    await showMove();
    return { ...made, restore };
  }

  test('[SHARING-357.2] says the data is here and offers Try Again while a ledger waits to finish the transfer', async () => {
    await waiting();

    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    expect(moveButton(SHOW)).toBeUndefined();
    expect(moveButton(SCAN)).toBeUndefined();
  });

  test('[SHARING-357.2] finishes on Try Again once there is a network, and then shows the old phone’s side', async () => {
    const { restore } = await waiting();
    restore();

    await pressInMove(TRY_AGAIN);

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(() => expect(moveButton(SCAN)).toBeDefined());
    expect(moveLines()).not.toContain(WAITING_TEXT);
  });

  test('[SHARING-357.2] says to connect, and stays as it is, when Try Again gets no answer', async () => {
    await waiting();
    const before = alertsShown().length;

    await pressInMove(TRY_AGAIN);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });

  test('[SHARING-357.2] [SHARING-355.2] sends nothing and shows the new phone’s side, with no alert, when Try Again finds the phone’s authorization lapsed', async () => {
    const { brisbane, phone, restore } = await waiting();
    restore();
    for (const { key } of secureStoreEntries()) removeSecureStoreEntry(key);
    const from = mark();
    const before = alertsShown().length;

    await pressInMove(TRY_AGAIN);

    await waitFor(() => expect(moveLines()).toEqual(NEW_SIDE));
    expect(await copyOn(phone, brisbane)).toMatchObject({ reason: 'lapsed' });
    expect(transferRequests(from)).toEqual([]);
    expect(alertsShown()).toHaveLength(before);
  });
});

describe('SHARING-358.2', () => {
  test('[SHARING-358.2] opens one transfer when Show QR Code is pressed twice', async () => {
    await ready();
    const release = keepAnswersBack(isOpening);
    const button = moveButton(SHOW);
    if (!button) throw new Error('Move to a New Phone has no Show QR Code');

    await fireEvent.press(button);
    await fireEvent.press(button);
    await until(() => openings().length > 0, 'the opening');
    await release();
    await waitFor(() => expect(qrCodes()).toHaveLength(1));
    await settle();

    expect(openings()).toHaveLength(1);
  });

  test('[SHARING-358.2] disables Export Data and Import Data while the QR code is shown, until Cancel', async () => {
    await ready();
    await showQr();

    await goBackFrom(TITLE);

    expect(isDisabled(dataRow('Export Data'))).toBe(true);
    expect(isDisabled(dataRow('Import Data'))).toBe(true);
    await openMove();
    await pressInMove(CANCEL);
    await goBackFrom(TITLE);
    expect(isDisabled(dataRow('Export Data'))).toBe(false);
    expect(isDisabled(dataRow('Import Data'))).toBe(false);
  });

  test('[SHARING-358.2] disables Move to a New Phone while an export’s share sheet is open, until it closes', async () => {
    await startNewPhone();
    shareSheet('stays open');

    await pressRow('Export Data');

    expect(isDisabled(moveRow())).toBe(true);
    await closeShareSheet();
    expect(isDisabled(moveRow())).toBe(false);
  });
});

describe('SHARING-359.2', () => {
  test('[SHARING-359.2] gives up opening the transfer after 60 seconds, not before, and says to connect', async () => {
    await ready();
    const before = alertsShown().length;
    keepAnswersBack(isOpening);

    await pressInMove(SHOW);
    await until(() => openings().length === 1, 'the opening');
    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_SHOW, CONNECT]);
    expect(connections()).toEqual([]);
  });

  test('[SHARING-359.2] gives up connecting to the room after 60 seconds, not before, and says to connect', async () => {
    await ready();
    const before = alertsShown().length;
    roomsNeverAnswer();

    await pressInMove(SHOW);
    await until(() => connections().length === 1, 'the upgrade');
    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_SHOW, CONNECT]);
    expect(qrCodes()).toEqual([]);
  });

  test('[SHARING-359.2] goes back to the loaded app 60 seconds after a request to finish that gets no answer, not before, and finishes at the next sync even if that answer arrives', async () => {
    const { dana, brisbane, phone } = await ready();
    await toConfirmation(dana);
    const release = keepAnswersBack(isFinish);

    await pressAlertButton('Replace');
    await until(() => finishes().length > 0, 'the request that finishes');
    await msPass(59_999);
    expect(selectedTab()).toBe('Settings');
    await msPass(1);

    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await release();
    await settle();
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    await syncs();
    await waitFor(() => expect(finishes()).toHaveLength(2));
    await waitFor(() => expect(moveButton(SCAN)).toBeDefined());
  });

  test('[SHARING-359.2] [SHARING-384.1] waits for start until 60 seconds after the transfer could last be approved, not after, and then treats the connection as lost', async () => {
    await ready();
    const pairing = await showQr();
    await toReady(oldPhone(), pairing);
    const before = alertsShown().length;
    const expires = transferOnApi(pairing.transferId)!.openedAtMs + TEN_MINUTES;

    await clockTo(expires + 59_999);
    expect(alertsShown()).toHaveLength(before);
    expect(theConnection().state).toBe('open');
    expect(moveLines()).toEqual([WAITING_FOR_OLD, CANCEL]);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_NEW,
    ]);
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(NEW_SIDE);
  });

  test('[SHARING-359.2] [SHARING-384.1] treats the connection as lost 60 seconds after start, not before, when chunk 0 does not come', async () => {
    await ready();
    const pairing = await showQr();
    await toReady(oldPhone(), pairing);
    await peerSends({ type: 'start', count: 3 });
    await waitFor(() => expect(moveLines()).toEqual([receiving(0), CANCEL]));
    const before = alertsShown().length;

    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    expect(theConnection().state).toBe('open');
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_NEW,
    ]);
    expect(theConnection().state).toBe('closed by the app');
  });

  test('[SHARING-359.2] [SHARING-384.1] treats the connection as lost 60 seconds after an acknowledgement when the next chunk does not come', async () => {
    await ready();
    await toReceiving();
    const before = alertsShown().length;

    await msPass(59_999);
    expect(alertsShown()).toHaveLength(before);
    await msPass(1);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      LOST_ON_NEW,
    ]);
    expect(theConnection().state).toBe('closed by the app');
  });
});

describe('SHARING-384.1', () => {
  /** The three moments the new phone's user can cancel at, or its connection can close. */
  const moments: [string, () => Promise<unknown>][] = [
    ['shows the QR code', () => showQr()],
    [
      'shows the digits',
      async () => {
        await showQr();
        await hello(oldPhone());
      },
    ],
    ['shows Receiving… 33%', () => toReceiving()],
  ];

  test.each(moments)(
    '[SHARING-384.1] ends the move without an alert, and changes nothing, when Cancel is pressed while the app %s',
    async (moment, reach) => {
      const { phone } = await ready();
      await reach();
      const data = tablesBut(phone, 'device_identity');
      const before = alertsShown().length;

      await pressInMove(CANCEL);

      expect(theConnection().state).toBe('closed by the app');
      // Before a hello there is nobody to tell.
      if (moment === 'shows the QR code')
        expect(theConnection().fromApp).toEqual([]);
      else expect(typesSent().at(-1)).toBe('stop');
      expect(moveLines()).toEqual(NEW_SIDE);
      await settle();
      expect(alertsShown()).toHaveLength(before);
      expect(tablesBut(phone, 'device_identity')).toEqual(data);
      expect(temporaryFiles(phone)).toEqual([]);
    },
  );

  test('[SHARING-384.1] says the move was stopped on the old phone when it sends stop', async () => {
    const { phone } = await ready();
    await toReceiving();
    const data = tablesBut(phone, 'device_identity');
    const before = alertsShown().length;

    await peerSends({ type: 'stop' });

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      STOPPED_ON_OLD,
    ]);
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(NEW_SIDE);
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
    expect(temporaryFiles(phone)).toEqual([]);
  });

  test.each(moments)(
    '[SHARING-384.1] says the connection was lost, and changes nothing, when it closes while the app %s',
    async (_, reach) => {
      const { phone } = await ready();
      await reach();
      const data = tablesBut(phone, 'device_identity');
      const before = alertsShown().length;

      await peerLeaves();

      expect(await alertNumber(before + 1)).toEqual([
        UNABLE_TO_MOVE,
        LOST_ON_NEW,
      ]);
      expect(moveLines()).toEqual(NEW_SIDE);
      expect(tablesBut(phone, 'device_identity')).toEqual(data);
      expect(temporaryFiles(phone)).toEqual([]);
    },
  );
});

describe('SHARING-385.1', () => {
  test('[SHARING-385.1] keeps the screen on from the QR code until Cancel', async () => {
    await ready();
    expect(screenIsKeptOn()).toBe(false);

    await showQr();
    expect(screenIsKeptOn()).toBe(true);
    await pressInMove(CANCEL);

    expect(moveLines()).toEqual(NEW_SIDE);
    expect(screenIsKeptOn()).toBe(false);
  });

  test('[SHARING-385.1] keeps the screen on while data moves, and no more once the move has finished', async () => {
    const { dana } = await ready();
    await toConfirmation(dana);
    expect(screenIsKeptOn()).toBe(true);

    await replace();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await settle();
    expect(screenIsKeptOn()).toBe(false);
  });

  test('[SHARING-385.1] does not keep the screen on while nothing has been pressed', async () => {
    await ready();

    expect(moveLines()).toEqual(NEW_SIDE);
    expect(screenIsKeptOn()).toBe(false);
  });
});

describe('SHARING-362.3', () => {
  /** A phone that imported the export file of Dana's phone: its authorization has lapsed, and Brisbane is a copy. */
  async function lapsed() {
    const dana = await danasBundle();
    const { phone } = await startNewPhone();
    await importFile(dana.exportFile);
    expect(await copyOn(phone, dana.groups.Brisbane)).toMatchObject({
      reason: 'lapsed',
    });
    await showMove();
    return { dana, phone };
  }

  test('[SHARING-362.3] registers a new device identity on a phone whose authorization lapsed, and opens the transfer and shows the QR code with it', async () => {
    const { dana } = await lapsed();
    const registered = registrationsReceived().length;

    const pairing = await showQr();

    const added = registrationsReceived().slice(registered);
    expect(added).toHaveLength(1);
    const device = added[0].deviceId!;
    expect(device).not.toBe(dana.device);
    expect(openings().map(({ deviceId }) => deviceId)).toEqual([device]);
    expect(pairing.publicKey).toBe(boxKeysOf(device).publicKey);
  });

  test('[SHARING-362.3] holds the ledger as a shared ledger of the new device once the transfer is finished', async () => {
    const { dana, phone } = await lapsed();
    await toConfirmation(dana);

    await replace();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(await copyOn(phone, dana.groups.Brisbane)).toBeUndefined();
    expect(finishes()[0].deviceId).toBe(await deviceOn(phone));
    expect(finishes()[0].deviceId).not.toBe(dana.device);
  });

  test('[SHARING-362.3] says something went wrong, sends nothing and stays as it was, when the phone cannot get a new device identity', async () => {
    const { dana, phone } = await lapsed();
    const registered = registrationsReceived().length;
    const from = mark();
    const before = alertsShown().length;
    const device = await deviceOn(phone);
    failSecureStoreWrites();

    await pressInMove(SHOW);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_SHOW, WENT_WRONG]);
    secureStoreWorks();
    expect(registrationsReceived()).toHaveLength(registered);
    expect(transferRequests(from)).toEqual([]);
    expect(await deviceOn(phone)).toBe(device);
    expect(await copyOn(phone, dana.groups.Brisbane)).toMatchObject({
      reason: 'lapsed',
    });
    expect(moveLines()).toEqual(NEW_SIDE);
  });
});

describe('SHARING-386.1', () => {
  /** Show QR Code is pressed and the opening has reached the API, which keeps its answer back. */
  async function openingHeld() {
    await ready();
    const before = alertsShown().length;
    const release = keepAnswersBack(isOpening);
    await pressInMove(SHOW);
    await until(() => openings().length === 1, 'the opening');
    expect(moveLines()).toEqual([PREPARING, CANCEL]);
    return { before, release };
  }

  test('[SHARING-386.1] goes back at once, shows no alert and connects to no room when Cancel is pressed while the opening has no answer, even 60 seconds later', async () => {
    const { before } = await openingHeld();

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(NEW_SIDE));
    await msPass(60_000);
    await settle();
    expect(alertsShown()).toHaveLength(before);
    expect(connections()).toEqual([]);
    expect(moveLines()).toEqual(NEW_SIDE);
  });

  test('[SHARING-386.1] shows no QR code and no alert, and connects to no room, when the API answers the opening after Cancel', async () => {
    const { before, release } = await openingHeld();

    await pressInMove(CANCEL);

    await waitFor(() => expect(moveLines()).toEqual(NEW_SIDE));
    await release();
    await settle();
    await settle();

    expect(qrCodes()).toEqual([]);
    expect(alertsShown()).toHaveLength(before);
    expect(connections()).toEqual([]);
    expect(moveLines()).toEqual(NEW_SIDE);
  });

  test('[SHARING-386.1] shows a QR code of another transfer when Show QR Code is pressed after such a Cancel', async () => {
    const { release } = await openingHeld();
    await pressInMove(CANCEL);
    await release();
    await settle();

    const pairing = await showQr();

    expect(openings()).toHaveLength(2);
    expect(pairing.transferId).toBe(openings()[1].transferId);
    expect(pairing.transferId).not.toBe(openings()[0].transferId);
  });
});

describe('SHARING-387.1', () => {
  test('[SHARING-387.1] asks nothing, tells the old phone, says the data could not be moved and changes nothing when the phone has no room for the temporary file', async () => {
    const { dana, phone } = await ready();
    const before = alertsShown().length;
    await showQr();
    const data = tablesBut(phone, 'device_identity');
    leaveNoRoomForTemporaryFiles();

    await danaSendsData(dana);

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    expect(typesSent().at(-1)).toBe('stop');
    expect(theConnection().state).toBe('closed by the app');
    expect(moveLines()).toEqual(NEW_SIDE);
    await settle();
    expect(alertsShown()).toHaveLength(before + 1);
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
    expect(temporaryFiles(phone)).toEqual([]);
  });
});

// The doorbell and data that comes in whole (docs/specs/sync/spec.md, SYNC-370.2). In the
// tests above the API has no room, as everywhere a test does not say otherwise; here it
// has rooms, and takes every signed upgrade.
describe('SYNC-370.2', () => {
  /**
   * `ready()`, and a mark to read this phone's connections from. `ready()` starts Dana's
   * own app to export her data: Brisbane is a shared ledger there, so that app connects
   * to Brisbane's room and closes the connection as it is closed (SYNC-370.2). The world
   * keeps the connections of every phone, so the tests read the ones begun after it.
   */
  async function readyWithRooms(options?: Options) {
    roomsAre('open');
    const made = await ready(options);
    return { ...made, mine: attemptsSoFar() };
  }

  /** Waits until the last connection to the room of `group` begun since `from` is open, and resolves with it. */
  async function expectDoorbell(group: string, from: number) {
    await waitFor(() =>
      expect(attemptsOn(group, from).at(-1)?.state).toBe('open'),
    );
    return attemptsOn(group, from).at(-1)!;
  }

  /** The connections to the room of `group` begun since `from` that are open now. */
  const openOn = (group: string, from: number) =>
    attemptsOn(group, from).filter(({ state }) => state === 'open');

  const downloadsOf = (group: string, from: number) =>
    linesSince(from).filter((line) =>
      line.startsWith(`GET /groups/${group}/events`),
    );

  test('[SYNC-370.2] [SYNC-371.1] connects to the room of a ledger a move brought once the transfer is finished, as the device it now is there, and syncs it', async () => {
    const { dana, brisbane, phone, from, mine } = await readyWithRooms();
    await toConfirmation(dana);
    expect(attemptsOn(brisbane, mine)).toEqual([]);

    await replace();

    const connection = await expectDoorbell(brisbane, mine);
    await comesToRest();
    expect(finishes()).toHaveLength(1);
    expect(openOn(brisbane, mine)).toHaveLength(1);
    expect(connection.request.deviceId).toBe(await deviceOn(phone));
    expect(downloadsOf(brisbane, from).length).toBeGreaterThan(0);
  });

  test('[SYNC-370.2] opens no connection for a ledger that waits to finish a move, when its data comes in and when the app starts again, and connects it once the transfer is finished', async () => {
    const { dana, brisbane, phone, app, mine } = await readyWithRooms();
    const restore = noNetworkFor(isFinish);
    await toConfirmation(dana);

    await replace();
    await comesToRest();
    await msPass(30_000);

    expect(attemptsOn(brisbane, mine)).toEqual([]);

    await close(app);
    await startOn(phone);
    await comesToRest();
    await msPass(30_000);

    expect(attemptsOn(brisbane, mine)).toEqual([]);
    expect(finishes()).toEqual([]);

    restore();
    await syncs();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await expectDoorbell(brisbane, mine);
    await comesToRest();
    expect(openOn(brisbane, mine)).toHaveLength(1);
  });

  test('[SYNC-370.2] closes every connection when an import replaces the data, opens none for the ledgers the file holds and sends the API nothing, and connects them when the app next comes to the front', async () => {
    const { dana, brisbane, mine } = await readyWithRooms();
    await toConfirmation(dana);
    await replace();
    await expectDoorbell(brisbane, mine);
    await tapTab('Settings');
    const exported = await exportData();
    // Left and opened again, as the other tests that import a file of this phone's do.
    await syncs();
    const connection = await expectDoorbell(brisbane, mine);
    await comesToRest();
    const attempts = attemptsOn(brisbane, mine).length;
    await tapTab('Settings');
    const before = mark();

    await importFile(exported.copy);

    // Brisbane is a shared ledger of the file, and of this phone as before (BACKUP-29.2).
    expect(connection.state).toBe('closed by the app');
    await msPass(HOUR);
    expect(attemptsOn(brisbane, mine)).toHaveLength(attempts);
    expect(linesSince(before)).toEqual([]);

    await syncs();

    await expectDoorbell(brisbane, mine);
    expect(attemptsOn(brisbane, mine)).toHaveLength(attempts + 1);
    expect(downloadsOf(brisbane, before).length).toBeGreaterThan(0);
  });

  /**
   * A new phone has taken in Dana's data, whose one shared ledger is Osaka, and the
   * transfer is finished: all of its data was replaced since the app opened. Then Brisbane
   * of the invite tests invites it, and it sends its request to join.
   */
  async function asksAfterAMove() {
    const made = await readyWithRooms({
      shared: { Osaka: ['Taylor', 'Casey', 'Blake'] },
    });
    await toConfirmation(made.dana);
    await replace();
    await expectDoorbell(made.dana.groups.Osaka, made.mine);
    await comesToRest();
    startInviteApi();
    brisbaneInvites();
    await openLink(BRISBANE_LINK);
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    return made;
  }

  test('[SHARING-393.2] [SYNC-370.2] connects for a request sent after a move replaced the data, with the app neither started again nor brought back to the front', async () => {
    const { mine } = await asksAfterAMove();

    await expectDoorbell(CODE_A, mine);

    expect(attemptsOn(CODE_A, mine)).toHaveLength(1);
  });

  test('[SYNC-370.2] connects a group the phone joins after a move replaced the data, with the app neither started again nor brought back to the front', async () => {
    const { phone, mine } = await asksAfterAMove();
    await closeJoin();
    memberApproves();

    // Opening the request asks about it (SHARING-210.2), and the phone joins.
    await openLink(BRISBANE_LINK);
    await waitFor(async () =>
      expect(
        (await onPhone(phone, (database) => listGroups(database), true)).map(
          ({ id }) => id,
        ),
      ).toContain(INVITED_ID),
    );

    await expectDoorbell(INVITED_ID, mine);
  });

  test('[SYNC-372.1] drops the sync a notice is waiting to start when an import replaces the data: the API hears nothing afterwards', async () => {
    const { dana, brisbane, mine } = await readyWithRooms();
    await toConfirmation(dana);
    await replace();
    await expectDoorbell(brisbane, mine);
    await tapTab('Settings');
    const exported = await exportData();
    await syncs();
    await expectDoorbell(brisbane, mine);
    await comesToRest();
    await tapTab('Settings');
    const from = mark();
    await roomTells(brisbane, LEDGER);
    const told = Date.now();
    await waitFor(() => expect(downloadsOf(brisbane, from)).toHaveLength(1));
    await msPass(1_000);
    await roomTells(brisbane, LEDGER);
    const before = mark();

    await importFile(exported.copy);

    // The import was done while the second notice still waited out its 5 seconds.
    expect(Date.now() - told).toBeLessThan(5_000);
    await msPass(HOUR);
    expect(linesSince(before)).toEqual([]);
  });

  test('[SHARING-393.2] [SYNC-370.2] closes the connection of a request when an import replaces the data, drops the question a notice is waiting to ask, and connects for the request the file holds when the app next comes to the front', async () => {
    roomsAre('open');
    await startNewPhone();
    const mine = attemptsSoFar();
    startInviteApi();
    brisbaneInvites();
    await openLink(BRISBANE_LINK);
    // A phone that is new has no name yet, and a request needs one.
    await typeName('Dana');
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    await expectDoorbell(CODE_A, mine);
    await tapTab('Settings');
    const exported = await exportData();
    await syncs();
    const connection = await expectDoorbell(CODE_A, mine);
    await comesToRest();
    await tapTab('Settings');
    const attempts = attemptsOn(CODE_A, mine).length;
    const asking = () =>
      linesSince(0).filter((line) => line === `GET /invites/${CODE_A}/request`)
        .length;
    const asked = asking();
    await roomTells(CODE_A, REQUESTS);
    const told = Date.now();
    await waitFor(() => expect(asking()).toBe(asked + 1));
    await msPass(1_000);
    await roomTells(CODE_A, REQUESTS);

    await importFile(exported.copy);
    await comesToRest();

    // The import was done while the second notice still waited out its 5 seconds.
    expect(Date.now() - told).toBeLessThan(5_000);
    expect(connection.state).toBe('closed by the app');
    // Whatever the app asks as it shows the imported data, the question that waited is
    // not asked when its 5 seconds are up, nor anything else in the hour after.
    const shown = mark();
    await msPass(HOUR);
    expect(linesSince(shown)).toEqual([]);
    expect(attemptsOn(CODE_A, mine)).toHaveLength(attempts);

    await syncs();

    await expectDoorbell(CODE_A, mine);
    expect(attemptsOn(CODE_A, mine)).toHaveLength(attempts + 1);
  });
});

const LEAVE_FIRST = 'Leave Shared Groups First';
const leaveFirst = (name: string) =>
  `This phone is still a member of ${name}, and moving the data here would remove that group from it. Leave the group first, then try again.`;

/** The titles of the expenses and the names of the groups the phone's local data holds. */
function heldOn(phone: Phone) {
  const data = dataIn(phone.database);
  const field = (table: string, name: string) =>
    data[table].map(
      (row) => (JSON.parse(row) as Record<string, unknown>)[name],
    );
  return {
    expenses: field('expenses', 'title'),
    groups: field('groups', 'name'),
  };
}

/**
 * Dana's data holds the shared ledger Osaka. The new phone sends a request to join
 * Brisbane of the invite tests, which waits for approval, and shows the QR code; the API
 * has rooms, so the phone keeps a doorbell for its request. It asks to be a new member, or
 * to take over the member `takesOver`, who has a phone.
 */
async function asksThenShowsQr(
  seed?: Parameters<typeof startNewPhone>[0],
  takesOver?: string,
) {
  roomsAre('open');
  const made = await ready(
    { shared: { Osaka: ['Taylor', 'Casey', 'Blake'] } },
    seed,
  );
  startInviteApi();
  if (takesOver === undefined) brisbaneInvites();
  else brisbaneInvitesWithTwoPhones();
  await openLink(BRISBANE_LINK);
  // A phone that is new has no name yet, and a request needs one.
  if (seed?.name === undefined) await typeName('Sam');
  if (takesOver !== undefined) await pressInJoin(joinedAs(takesOver));
  await sendRequest();
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
  await closeJoin();
  await showMove();
  const pairing = await showQr();
  return { ...made, pairing };
}

/** A member approves the request, its room says so, and the phone joins Brisbane. */
async function joinsBrisbane(phone: Phone) {
  memberApproves();
  await roomTells(CODE_A, REQUESTS);
  await waitFor(async () =>
    expect(
      (await onPhone(phone, (database) => listGroups(database), true)).map(
        ({ id }) => id,
      ),
    ).toContain(INVITED_ID),
  );
  await settle();
  expect(await copyOn(phone, INVITED_ID)).toBeUndefined();
}

describe('SHARING-394.1', () => {
  test('[SHARING-394.1] ends the move without asking, and says to leave first, when the phone joined a shared ledger before the data came in', async () => {
    const { dana, phone } = await asksThenShowsQr();
    await joinsBrisbane(phone);
    const before = alertsShown().length;

    await danaSendsData(dana);

    expect(await alertNumber(before + 1)).toEqual([
      LEAVE_FIRST,
      leaveFirst('Brisbane'),
    ]);
    expect(typesSent().at(-1)).toBe('stop');
    expect(theConnection().state).toBe('closed by the app');
    expect(finishes()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);
    expect(heldOn(phone)).toEqual({ expenses: [], groups: ['Brisbane'] });
    expect(await copyOn(phone, INVITED_ID)).toBeUndefined();
    expect(keyEntry(dana.groups.Osaka)).toBeUndefined();
    expect(moveButton(SCAN)).toBeDefined();
    expect(moveButton(SHOW)).toBeUndefined();
  });

  test('[SHARING-394.1] replaces nothing, and says to leave first, when the phone joined a shared ledger after the confirmation showed and Replace is pressed', async () => {
    const { dana, phone } = await asksThenShowsQr();
    const before = alertsShown().length;
    await danaSendsData(dana);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    await joinsBrisbane(phone);
    expect(alertsShown()).toHaveLength(before + 1);

    await pressAlertButton('Replace');
    await settle();
    await settle();

    expect(alertsShown().at(-1)).toEqual([LEAVE_FIRST, leaveFirst('Brisbane')]);
    expect(heldOn(phone)).toEqual({ expenses: [], groups: ['Brisbane'] });
    expect(await copyOn(phone, INVITED_ID)).toBeUndefined();
    expect(keyEntry(dana.groups.Osaka)).toBeUndefined();
    expect(finishes()).toEqual([]);
    expect(typesSent().at(-1)).toBe('stop');
  });

  test('[SHARING-503.1] replaces nothing, and says to leave first, when the phone joins a shared ledger after Replace is pressed, while the group keys are being saved', async () => {
    const { dana, phone } = await asksThenShowsQr();
    const before = alertsShown().length;
    await danaSendsData(dana);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    // The join has saved its keys and waits for Brisbane's snapshot.
    const isSnapshot = ({
      method,
      path: asked,
    }: {
      method: string;
      path: string;
    }) =>
      method === 'GET' && asked.startsWith(`/groups/${INVITED_ID}/snapshot`);
    const snapshotComes = keepAnswersBack(isSnapshot);
    memberApproves();
    await roomTells(CODE_A, REQUESTS);
    await until(() => received().some(isSnapshot), 'the snapshot’s request');
    const keysAreSaved = holdSecureStoreWrites();
    await pressAlertButton('Replace');
    expect(alertsShown()).toHaveLength(before + 1);

    await snapshotComes();
    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Brisbane']));
    keysAreSaved();

    expect(await alertNumber(before + 2)).toEqual([
      LEAVE_FIRST,
      leaveFirst('Brisbane'),
    ]);
    await settle();
    expect(heldOn(phone)).toEqual({ expenses: [], groups: ['Brisbane'] });
    expect(await copyOn(phone, INVITED_ID)).toBeUndefined();
    expect(keyEntry(INVITED_ID)).toBeDefined();
    expect(keyEntry(dana.groups.Osaka)).toBeUndefined();
    expect(finishes()).toEqual([]);
    expect(typesSent().at(-1)).toBe('stop');
    expect(theConnection().state).toBe('closed by the app');
    expect(temporaryFiles(phone)).toEqual([]);
  });

  test('[SHARING-394.1] names every shared ledger the phone is in, in the order they were made on it, when it is in more than one', async () => {
    const { dana, phone } = await asksThenShowsQr({
      name: 'Sam',
      groups: [{ name: 'Tokyo' }],
    });
    await joinsBrisbane(phone);
    // Tokyo, made on this phone before it joined Brisbane, becomes a shared ledger too.
    const device = (await deviceOn(phone))!;
    await onPhone(phone, async (database) => {
      const { id } = (await listGroups(database)).find(
        ({ name }) => name === 'Tokyo',
      )!;
      await shareGroup(database, { groupId: id, device });
    });
    const before = alertsShown().length;

    await danaSendsData(dana);

    expect(await alertNumber(before + 1)).toEqual([
      LEAVE_FIRST,
      'This phone is still a member of Tokyo and Brisbane, and moving the data here would remove those groups from it. Leave them first, then try again.',
    ]);
    expect(finishes()).toEqual([]);
  });

  test('[SHARING-394.1] asks as usual on a phone whose only shared group is a read-only copy', async () => {
    const dana = await danasBundle();
    const phone = newPhone();
    await writeData(
      phone,
      { name: 'Sam', groups: [{ name: 'Brisbane', members: ['Casey'] }] },
      async (database) => {
        const { id } = (await listGroups(database)).find(
          ({ name }) => name === 'Brisbane',
        )!;
        await shareGroup(database, { groupId: id, device: OTHER_DEVICE });
        await makeReadOnlyCopy(database, id, 'left');
      },
    );
    await startOn(phone, { url: '/settings' });
    await openMove();
    await showQr();
    const before = alertsShown().length;

    await danaSendsData(dana);

    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
  });
});

describe('SHARING-517.1, 518.1 and 525.1', () => {
  /**
   * The new phone, which has the personal expense Tea, has asked to take over Casey in
   * Brisbane, and asks whether to replace its data with Dana's.
   */
  async function asksToTakeOver() {
    const { dana, phone } = await asksThenShowsQr(
      { name: 'Sam', expenses: [TEA] },
      'Casey',
    );
    const before = alertsShown().length;
    await danaSendsData(dana);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    return { dana, phone, before: before + 1 };
  }

  test('[SHARING-517.1] leaves no key, replaces nothing and says to leave first when a member has approved the takeover and nobody has told the phone, which then joins the group', async () => {
    const { dana, phone, before } = await asksToTakeOver();
    memberApproves();
    const snapshotComes = keepAnswersBack(
      ({ method, path: asked }) =>
        method === 'GET' &&
        asked.startsWith(`/groups/${INVITED_ID}/snapshots/`),
    );

    await pressAlertButton('Replace');

    expect(await alertNumber(before + 1)).toEqual([
      LEAVE_FIRST,
      leaveFirst('Brisbane'),
    ]);
    expect(keyEntry(dana.groups.Osaka)).toBeUndefined();
    expect(finishes()).toEqual([]);
    expect(typesSent().at(-1)).toBe('stop');
    expect(theConnection().state).toBe('closed by the app');
    expect(temporaryFiles(phone)).toEqual([]);
    // It has not joined yet, so this is still the new phone's side (SHARING-340.2).
    expect(heldOn(phone)).toEqual({ expenses: ['Tea'], groups: [] });
    expect(moveButton(SHOW)).toBeDefined();
    await snapshotComes();
    await waitFor(() =>
      expect(heldOn(phone)).toEqual({
        expenses: ['Tea'],
        groups: ['Brisbane'],
      }),
    );
    expect(await copyOn(phone, INVITED_ID)).toBeUndefined();
    expect(alertsShown()).toHaveLength(before + 1);
  });

  test.each([
    ['gets no response', () => noNetworkFor(isCancelling), CONNECT],
    [
      'gets 500',
      () => apiAnswersNext(isCancelling, 500, 'Internal Server Error'),
      NOT_WRITTEN,
    ],
  ])(
    '[SHARING-518.1] leaves no key, replaces nothing and keeps the request when its cancellation %s',
    async (_, fails, message) => {
      const { dana, phone, before } = await asksToTakeOver();
      const data = dataIn(phone.database);
      expect(data.join_requests).toHaveLength(1);
      fails();

      await pressAlertButton('Replace');

      expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, message]);
      expect(dataIn(phone.database)).toEqual(data);
      expect(keyEntry(dana.groups.Osaka)).toBeUndefined();
      expect(finishes()).toEqual([]);
      expect(typesSent().at(-1)).toBe('stop');
      expect(theConnection().state).toBe('closed by the app');
    },
  );

  test('[SHARING-518.1] leaves no key, replaces nothing and keeps the request when the phone asks to take over a member while the group keys are being saved', async () => {
    roomsAre('open');
    const { dana, phone } = await ready(
      { shared: { Osaka: ['Taylor', 'Casey', 'Blake'] } },
      { name: 'Sam', expenses: [TEA] },
    );
    startInviteApi();
    brisbaneInvitesWithTwoPhones();
    await showMove();
    await showQr();
    const before = alertsShown().length;
    await danaSendsData(dana);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    const keysAreSaved = holdSecureStoreWrites();
    await pressAlertButton('Replace');

    await openLink(BRISBANE_LINK);
    await pressInJoin(joinedAs('Casey'));
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    keysAreSaved();

    expect(await alertNumber(before + 2)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    expect(heldOn(phone)).toEqual({ expenses: ['Tea'], groups: [] });
    expect(dataIn(phone.database).join_requests).toHaveLength(1);
    expect(keyEntry(dana.groups.Osaka)).toBeUndefined();
    expect(finishes()).toEqual([]);
    expect(typesSent().at(-1)).toBe('stop');
  });

  /**
   * The new phone shows its QR code, and its user has filled in Join Group to take over
   * Casey in Brisbane; Dana's data comes once `sends` has run, and "Replace" is tapped.
   * `whileAsked` runs before that tap, while the app asks whether to replace the data.
   */
  async function replacesAfter(
    sends: () => Promise<unknown>,
    whileAsked?: () => Promise<unknown>,
  ) {
    roomsAre('open');
    const { dana, phone } = await ready(
      { shared: { Osaka: ['Taylor', 'Casey', 'Blake'] } },
      { name: 'Sam', expenses: [TEA] },
    );
    startInviteApi();
    brisbaneInvitesWithTwoPhones();
    await showMove();
    await showQr();
    await openLink(BRISBANE_LINK);
    await pressInJoin(joinedAs('Casey'));
    await sends();
    await closeJoin();
    const before = alertsShown().length;
    await danaSendsData(dana);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    await whileAsked?.();
    await pressAlertButton('Replace');
    return { phone, before: before + 1 };
  }

  test('[SHARING-525.1] waits for a takeover that is being sent until its 60 seconds are over, then cancels it and moves', async () => {
    const { phone, before } = await replacesAfter(async () => {
      keepAnswersBack(isSending);
      await pressInJoin('Send Request');
    });

    await secondsPass(50);
    expect(sendings()).toHaveLength(1);
    expect(moveLines()).toContain(FINISHING);
    expect(cancellations()).toEqual([]);
    expect(finishes()).toEqual([]);
    await secondsPass(15);
    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(cancellations()).toHaveLength(1);
    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Osaka']));
    expect(alertsShown()).toHaveLength(before);
  });

  test('[SHARING-525.1] waits on, past 60 seconds, for a takeover that the API has asked to send again 30 seconds later, and cancels it once that one is given up', async () => {
    let asked = 0;
    const { phone, before } = await replacesAfter(async () => {
      apiRefusesNext(isSending, {
        error: 'too-many-requests',
        retryAfterMs: 30_000,
      });
      // The refusal arrives, and the answer to the second sending never does.
      keepAnswersBack((request) => isSending(request) && (asked += 1) > 1);
      await pressInJoin('Send Request');
    });

    await secondsPass(75);
    expect(sendings()).toHaveLength(2);
    expect(cancellations()).toEqual([]);
    expect(finishes()).toEqual([]);
    expect(moveLines()).toContain(FINISHING);
    await secondsPass(20);
    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(sendings()).toHaveLength(2);
    expect(cancellations()).toHaveLength(1);
    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Osaka']));
    expect(alertsShown()).toHaveLength(before);
  });

  test('[SHARING-525.1] sends nothing for Try Again on Join Group while the move cancels that request', async () => {
    let online!: () => void;
    let cancelled!: () => Promise<void>;
    const { phone } = await replacesAfter(async () => {
      online = noNetworkFor(isSending);
      cancelled = keepAnswersBack(isCancelling);
      await sendRequest();
    });
    online();
    await until(() => cancellations().length > 0, 'the cancellation');
    await openLink(BRISBANE_LINK);

    await pressInJoin('Try Again');

    expect(sendings()).toEqual([]);
    await cancelled();
    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Osaka']));
    expect(sendings()).toEqual([]);
  });

  test('[SHARING-525.1] sends nothing for Try Again on a Join Group that is still open once the move has cancelled that request, and says that it could not be sent', async () => {
    let online!: () => void;
    let finished!: () => Promise<void>;
    const { phone, before } = await replacesAfter(
      async () => {
        online = noNetworkFor(isSending);
        await sendRequest();
      },
      async () => {
        online();
        finished = keepAnswersBack(isFinish);
        await openLink(BRISBANE_LINK);
        await waitFor(() => expect(joinLines()).toContain('Try Again'));
      },
    );
    // The move asks to finish only once the takeover is cancelled and gone.
    await until(() => finishes().length > 0, 'the finish request');
    expect(cancellations()).toHaveLength(1);
    const shown = joinLines();
    expect(shown).toEqual(
      expect.arrayContaining([NOT_SENT, 'Try Again', 'Cancel Request']),
    );

    await pressInJoin('Try Again');

    expect(sendings()).toEqual([]);
    expect(await alertNumber(before + 1)).toEqual([
      'Unable to Send Request',
      TRY_LATER,
    ]);
    expect(joinLines()).toEqual(shown);
    await finished();
    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Osaka']));
    expect(sendings()).toEqual([]);
  });
});

describe('SHARING-520.1', () => {
  const notJoined = (how: string) => [
    'Unable to Join Group',
    `The data on this phone was replaced before this phone finished joining Brisbane. To join, ${how}.`,
  ];
  /** The API has answered that the move is done: this phone is out of the group. */
  const ASK_FOR_A_LINK = notJoined('ask a member for a new link');
  const OPEN_THE_LINK = notJoined('open the invite link again');
  const gets = (paths: RegExp) => (request: { method: string; path: string }) =>
    request.method === 'GET' && paths.test(request.path);
  const asksForResult = gets(/^\/invites\/[^/?]+\/request$/);
  const asksForSnapshot = gets(/^\/groups\/[^/]+\/snapshot$/);
  const downloadsSnapshot = gets(/^\/groups\/[^/]+\/snapshots\//);

  /**
   * A member approves the phone's request and its room says so. The phone asks what became
   * of it, and joins, but gets no answer to the requests `held` picks until the function
   * this resolves with is called, which gives joining the time to end. Called with false,
   * the answers never come, and the phone gives the request up (SHARING-145.1).
   */
  async function startsToJoin(held = downloadsSnapshot, groupId = INVITED_ID) {
    memberApproves({ groupId });
    return hearsOfIt(held);
  }

  /** The room tells the phone of its request, and it asks: what startsToJoin says, without an approval. */
  async function hearsOfIt(held = asksForResult) {
    const from = received().length;
    const answered = keepAnswersBack(held);
    await roomTells(CODE_A, REQUESTS);
    await until(() => received().slice(from).some(held), 'the request');
    return async (arrives = true) => {
      await (arrives ? answered() : secondsPass(61));
      for (let turns = 0; turns < 4; turns += 1) await settle();
    };
  }

  /** The alerts shown after the first `before`, but for the question that Replace answers. */
  const toldSince = (before: number) =>
    alertsShown()
      .slice(before)
      .filter(([title]) => title !== REPLACE);

  /** Those alerts are `alerts`, each shown once, whichever came first. */
  async function expectTold(before: number, alerts: string[][]) {
    await waitFor(() =>
      expect(toldSince(before).length).toBeGreaterThanOrEqual(alerts.length),
    );
    await settle();
    const told = toldSince(before);
    expect(told).toHaveLength(alerts.length);
    expect(told).toEqual(expect.arrayContaining(alerts));
  }

  /** Neither the group nor a request for it is on the Groups root screen. */
  async function expectNothingOfBrisbane(phone: Phone) {
    expect(heldOn(phone).groups).not.toContain('Brisbane');
    await tapTab('Groups');
    expect(screen.queryByText('Brisbane')).toBeNull();
  }

  /** A phone with no device identity yet exports its data, and asks to join Brisbane then. */
  async function exportsThenAsks() {
    roomsAre('open');
    const { phone } = await startNewPhone({ name: 'Sam' });
    const exported = await exportData();
    startInviteApi();
    brisbaneInvites();
    await openLink(BRISBANE_LINK);
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    return { phone, exported };
  }

  test('[SHARING-520.1] says that the phone has not joined once the app is back after a move, when joining ended before the finish request was answered', async () => {
    const { dana, phone } = await asksThenShowsQr();
    const before = alertsShown().length;
    await danaSendsData(dana);
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    const snapshotComes = await startsToJoin();
    const finishAnswered = keepAnswersBack(isFinish);
    await pressAlertButton('Replace');
    await until(() => finishes().length > 0, 'the request that finishes');

    await snapshotComes();

    expect(alertsShown()).toHaveLength(before + 1);
    await finishAnswered();
    expect(await alertNumber(before + 2)).toEqual(ASK_FOR_A_LINK);
    expect(lastAlertButtons().map(([text]) => text)).toEqual(['OK']);
    expect(selectedTab()).toBe('Expenses');
    expect(heldOn(phone).groups).toEqual(['Osaka']);
    await expectNothingOfBrisbane(phone);
  });

  test.each([
    ['that it is approved arrives', asksForResult, true],
    ['whether there is a snapshot arrives', asksForSnapshot, true],
    ['with the snapshot arrives', downloadsSnapshot, true],
    ['with the snapshot, which never comes', downloadsSnapshot, false],
  ])(
    '[SHARING-520.1] says so once joining has ended, when the app is back after a move before the answer %s',
    async (_, held, arrives) => {
      const { dana, phone } = await asksThenShowsQr();
      const before = alertsShown().length;
      await danaSendsData(dana);
      expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
      const answerComes = await startsToJoin(held);
      await replace();
      // Until that answer comes, the phone does not know that it was approved.
      if (held === asksForResult) expect(toldSince(before)).toEqual([]);

      await answerComes(arrives);

      await expectTold(before, [ASK_FOR_A_LINK]);
      await expectNothingOfBrisbane(phone);
    },
  );

  test.each([
    [
      'the API has refused to finish',
      () =>
        apiAnswersNext(
          isFinish,
          409,
          JSON.stringify({ error: 'transfer-stale' }),
        ),
      [NOT_MOVED],
    ],
    ['that has no answer yet', () => noNetworkFor(isFinish), []],
  ])(
    '[SHARING-520.1] says to open the same link again after a move %s',
    async (_, fails, others) => {
      const { dana, phone } = await asksThenShowsQr();
      const before = alertsShown().length;
      await danaSendsData(dana);
      expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
      const snapshotComes = await startsToJoin();
      fails();
      await replace();

      await snapshotComes();

      await expectTold(before, [...others, OPEN_THE_LINK]);
      await expectNothingOfBrisbane(phone);
    },
  );

  test.each([
    ['still waits', () => undefined],
    [
      'is not there any more',
      () => rejectedOnApi(CODE_A, sendings().at(-1)!.deviceId!),
    ],
  ])(
    '[SHARING-520.1] says nothing when the answer that comes after the move is that the request %s',
    async (_, happens) => {
      const { dana } = await asksThenShowsQr();
      const before = alertsShown().length;
      await danaSendsData(dana);
      expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
      happens();
      const answerComes = await hearsOfIt();
      await replace();

      await answerComes();

      expect(finishes()).toHaveLength(1);
      expect(alertsShown()).toHaveLength(before + 1);
    },
  );

  test.each([
    ['arrives', true],
    ['never comes', false],
  ])(
    '[SHARING-520.1] says to open the same link again after an import, when the snapshot %s',
    async (_, arrives) => {
      const { phone, exported } = await exportsThenAsks();
      const snapshotComes = await startsToJoin();
      await tapTab('Settings');
      const before = alertsShown().length;
      await importFile(exported.copy);

      await snapshotComes(arrives);

      await expectTold(before, [OPEN_THE_LINK]);
      await expectNothingOfBrisbane(phone);
    },
  );

  test('[SHARING-520.1] says so when the phone knew that it was approved, and the question it asked before the import gets no response', async () => {
    const { phone, exported } = await exportsThenAsks();
    const online = noNetworkFor(asksForSnapshot);
    memberApproves();
    await roomTells(CODE_A, REQUESTS);
    await waitFor(() =>
      expect(dataIn(phone.database).join_requests).toEqual([
        expect.stringContaining('"approved"'),
      ]),
    );
    await comesToRest();
    online();
    const from = received().length;
    keepAnswersBack(asksForResult);
    await syncs();
    await until(
      () => received().slice(from).some(asksForResult),
      'the question',
    );
    await tapTab('Settings');
    const before = alertsShown().length;
    await importFile(exported.copy);

    await secondsPass(61);
    await settle();

    await expectTold(before, [OPEN_THE_LINK]);
    await expectNothingOfBrisbane(phone);
  });

  test('[SHARING-520.1] [SHARING-521.1] says nothing when the user has asked again with the same link meanwhile', async () => {
    const { exported } = await exportsThenAsks();
    const snapshotComes = await startsToJoin();
    await tapTab('Settings');
    await importFile(exported.copy);
    await openLink(BRISBANE_LINK);
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    const before = alertsShown().length;

    await snapshotComes();

    expect(alertsShown()).toHaveLength(before);
    await tapTab('Groups');
    expect(requestCard('Brisbane')).toBeDefined();
  });

  test('[SHARING-521.1] joins by the request the user has sent again with the same link, though the snapshot of the earlier one is still on its way', async () => {
    const { phone, exported } = await exportsThenAsks();
    let earlier: string | undefined;
    const snapshotComes = await startsToJoin(
      (request) =>
        downloadsSnapshot(request) &&
        (earlier ??= request.path) === request.path,
    );
    await tapTab('Settings');
    await importFile(exported.copy);
    await openLink(BRISBANE_LINK);
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    const before = alertsShown().length;
    memberApproves();

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);

    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Brisbane']));
    await snapshotComes();
    expect(heldOn(phone).groups).toEqual(['Brisbane']);
    expect(keyEntry(INVITED_ID)).toBeDefined();
    expect(alertsShown()).toHaveLength(before);
  });

  test('[SHARING-520.1] says nothing when the move has brought the group as a shared ledger', async () => {
    roomsAre('open');
    const { dana, brisbane, phone } = await ready();
    startInviteApi();
    invites(CODE_A, S, BRISBANE_CARD, brisbane);
    await openLink(BRISBANE_LINK);
    await typeName('Sam');
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    await showMove();
    await toConfirmation(dana);
    const before = alertsShown().length;
    const snapshotComes = await startsToJoin(downloadsSnapshot, brisbane);
    await replace();

    await snapshotComes();

    expect(alertsShown()).toHaveLength(before);
    expect(heldOn(phone).groups).toEqual(['Brisbane']);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    expect(keyEntry(brisbane)).toBe(hex(dana.keys[brisbane]));
  });

  test('[SHARING-520.1] says nothing when the export file has the request, and the phone joins by it', async () => {
    roomsAre('open');
    const { phone } = await startNewPhone({ name: 'Sam' });
    startInviteApi();
    brisbaneInvites();
    await openLink(BRISBANE_LINK);
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    await tapTab('Settings');
    const exported = await exportData();
    const snapshotComes = await startsToJoin();
    const before = alertsShown().length;
    await importFile(exported.copy);

    await snapshotComes();

    await waitFor(() => expect(heldOn(phone).groups).toEqual(['Brisbane']));
    expect(toldSince(before)).toEqual([]);
    expect(await copyOn(phone, INVITED_ID)).toBeUndefined();
  });

  test('[SHARING-520.1] [SHARING-524.1] says nothing, and leaves the group there, when the export file has the request and a group that the request does not record', async () => {
    roomsAre('open');
    const { phone } = await startNewPhone({ name: 'Sam' });
    startInviteApi();
    brisbaneInvites();
    await openLink(BRISBANE_LINK);
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    await tapTab('Settings');
    const withoutParis = await exportData();
    await writeData(phone, { groups: [{ name: 'Paris' }] });
    const withParis = await exportData();
    const [paris] = await onPhone(phone, listGroups, true);
    await importFile(withoutParis.copy);
    expect(heldOn(phone).groups).toEqual([]);
    // The phone connects for the request once the app opens again (SYNC-370.2).
    await syncs();
    const snapshotComes = await startsToJoin(downloadsSnapshot, paris.id);
    await tapTab('Settings');
    const before = alertsShown().length;
    await importFile(withParis.copy);

    await snapshotComes();

    expect(toldSince(before)).toEqual([]);
    expect(await onPhone(phone, listGroups, true)).toEqual([paris]);
    expect(keyEntry(paris.id)).toBeUndefined();
    await tapTab('Groups');
    expect(requestCard('Brisbane')).toBeDefined();
  });
});

describe('SHARING-210.2', () => {
  test('[SHARING-210.2] asks nothing about the request an imported file holds until the app next comes to the front, and asks once then', async () => {
    await startNewPhone();
    startInviteApi();
    brisbaneInvites();
    await openLink(BRISBANE_LINK);
    // A phone that is new has no name yet, and a request needs one.
    await typeName('Dana');
    await sendRequest();
    await waitFor(() => expect(joinLines()[0]).toBe(WAITING_FOR_APPROVAL));
    await closeJoin();
    await tapTab('Settings');
    const exported = await exportData();
    await comesToRest();
    const asking = () =>
      linesSince(0).filter((line) => line === `GET /invites/${CODE_A}/request`)
        .length;
    const asked = asking();

    await importFile(exported.copy);
    await comesToRest();
    await msPass(HOUR);

    // The import connects to no server (BACKUP-11.4), and showing its data is no opening.
    expect(asking()).toBe(asked);

    await syncs();
    await comesToRest();

    expect(asking()).toBe(asked + 1);
  });
});

describe('SHARING-410.2 after a move', () => {
  const NEW_TOKEN = 'ExponentPushToken[NewNewNewNewNewNewNewN]';

  test('[SHARING-411.3] [SHARING-423.1] after a move the new phone hands its own token in its current app language', async () => {
    resetPush({ token: NEW_TOKEN });
    userWillAnswer('later');
    const { dana, phone } = await ready();
    await toConfirmation(dana);
    await replace();
    await waitFor(() => expect(promptIsShowing()).toBe(true));
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect(selectedTab()).toBe('支出');
    expect(await handOversAtRest()).toBe(0);

    await userAnswers('Allow');
    await expectReports({ token: NEW_TOKEN, language: 'zh-Hant' });
    expect(handOvers()[0].deviceId).toBe(await deviceOn(phone));
  });

  test('[SHARING-410.2] [SHARING-411.3] asks once when the API answers that the move is done, over the app as it is after loading, and hands the new phone’s token once the user allows', async () => {
    resetPush({ token: NEW_TOKEN });
    userWillAnswer('later');
    const { dana, phone } = await ready();
    await toConfirmation(dana);
    const beforeReplacing = promptsShown();

    await replace();

    await waitFor(() => expect(promptsShown()).toBe(1));
    expect(beforeReplacing).toBe(0);
    expect(promptIsShowing()).toBe(true);
    // The app is as it is after loading, with the data moved in, under the prompt.
    expect(selectedTab()).toBe('Expenses');
    expect(screen.getByText('Coffee')).toBeOnTheScreen();
    expect(handOvers()).toEqual([]);

    await userAnswers('Allow');

    await waitFor(() => expect(handOvers()).toHaveLength(1));
    expect(tokensHanded()).toEqual([handOverOf(NEW_TOKEN)]);
    expect(handOvers()[0].deviceId).toBe(await deviceOn(phone));
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] does not ask when finishing the move is refused', async () => {
    resetPush({ token: NEW_TOKEN });
    const { dana } = await ready();
    await toConfirmation(dana);
    const alerts = alertsShown().length;
    apiAnswersNext(isFinish, 409, JSON.stringify({ error: 'transfer-stale' }));

    await replace();

    expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
    await comesToRest();
    expect(promptsShown()).toBe(0);
    expect(handOvers()).toEqual([]);
  });

  test('[SHARING-410.2] does not ask while the move is not done, and asks when a later sync finishes it', async () => {
    resetPush({ token: NEW_TOKEN });
    const { dana } = await ready();
    const restore = noNetworkFor(isFinish);
    await toConfirmation(dana);
    await replace();
    await comesToRest();
    const notDone = promptsShown();
    restore();

    await syncs();
    await waitFor(() => expect(finishes()).toHaveLength(1));

    await waitFor(() => expect(promptsShown()).toBe(1));
    expect(notDone).toBe(0);
    await waitFor(() => expect(handOvers()).toHaveLength(1));
    expect(tokensHanded()).toEqual([handOverOf(NEW_TOKEN)]);
  });
});

describe('SHARING-413.3 after a move', () => {
  test.each([
    [
      'is answered with 500',
      () => apiAnswersNext(handingTheToken, 500, 'Internal Server Error'),
    ],
    ['has no answer', () => apiLosesNextAnswer(handingTheToken)],
  ])(
    '[SHARING-412.2] [SHARING-413.3] a hand-over at the end of a move that %s is not sent again by the app going back to how it is after loading, only at the next opening',
    async (_, fails) => {
      const NEW_TOKEN = 'ExponentPushToken[NewNewNewNewNewNewNewN]';
      resetPush({ permission: 'denied', token: NEW_TOKEN });
      const { dana, phone } = await ready();
      // Allowed only now: Dana's phone, which this test also ran, hands none.
      systemSays('allowed');
      await toConfirmation(dana);
      fails();

      await replace();
      await comesToRest();
      const afterTheMove = await handOversAtRest();
      await leaveAndComeBack();
      await handOversAtRest();

      expect(finishes()).toHaveLength(1);
      expect(afterTheMove).toBe(1);
      expect(tokensHanded()).toEqual([
        handOverOf(NEW_TOKEN),
        handOverOf(NEW_TOKEN),
      ]);
      expect(handOvers()[1].deviceId).toBe(await deviceOn(phone));
    },
  );
});
