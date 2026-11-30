import { Buffer } from 'node:buffer';
import { randomBytes, randomUUID } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS, Alert } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { decrypt } from '@shared-expense/domain/crypto';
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
  alertsShown,
  dataIn,
  dataRow,
  failWritesAfter,
  fileWith,
  fromANewerVersion,
  fromBeforeLastMigration,
  importFile,
  lastAlertButtons,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  temporaryFiles,
  writeData,
  type Phone,
} from './backup-app';
import {
  chooseForMember,
  goBackFrom,
  isOpen,
  membersShown,
  openGroup,
  openMembers,
  textsOn,
} from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import { isDisabled } from './ledger-group-expense-app';
import {
  API,
  T,
  apiAnswersNext,
  goOffline,
  goOnline,
  mistakes,
  received,
  registrationsReceived,
  removeWorld,
  resetWorld,
  secureStoreEntries,
  settled,
  addSecureStoreEntry,
  failSecureStoreDeletes,
  failSecureStoreWrites,
  failSecureStoreWritesExcept,
  secureStoreWorks,
} from './sharing-app';
import {
  WENT_WRONG as TRY_LATER,
  startDecisionApi,
  syncs,
} from './sharing-decision-app';
import {
  keepAnswersBack,
  requestsHold,
  secondsPass,
} from './sharing-invite-app';
import {
  forgetLinks,
  receiveLink,
  startAppFromLink,
} from './sharing-invite-link-app';
import {
  LEAVE,
  LEAVE_GROUP,
  UNABLE_TO_LEAVE,
  leaves,
  rotations,
  startRemovalApi,
} from './sharing-removal-app';
import {
  CODE,
  CONNECT,
  CONTINUE,
  CREATE,
  CREATE_INTRO,
  ENTER_INTRO,
  ENTER_NOTE,
  EXPIRED,
  HOUR,
  LEAVE_FIRST,
  NEWER,
  NOT_FOUND,
  NOT_MOVED,
  NOT_WRITTEN,
  NO_ANSWER_LINE,
  NO_MEMBER_BANNER,
  OTHER_CODE,
  REPLACE,
  STALE,
  TITLE,
  TOO_MANY,
  TRY_AGAIN,
  UNABLE_TO_MOVE,
  UNUSABLE,
  USED,
  WAITING_TEXT,
  alertNumber,
  apiHoldsTransfer,
  bundleOf,
  canPress,
  chunksOf,
  close,
  codeField,
  copyOn,
  danasPhone,
  danasTransfer,
  deviceOn,
  editedFile,
  finishes,
  groupRequests,
  isAsk,
  isAskSent,
  isChunkDownload,
  isFinish,
  isFinishSent,
  leaveFirst,
  mark,
  moveLines,
  noNetworkFor,
  onPhone,
  openMove,
  pressInMove,
  replaceMessage,
  secretsOf,
  shownCode,
  startNewPhone,
  startTransferApi,
  transferOnApi,
  transferRequests,
  typeCode,
  unsentOn,
  until,
  type Uploaded,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from './shell-tabs-app';
import { changed, created, relayed } from './sync-app';
import { OTHER_DEVICE, startEventApi } from './sync-screens-app';
import { pullDown } from './sync-status-app';

// Runs on iOS. The new phone's side of a transfer (SHARING-346.1 to 362.2, ADR-0048). The
// API holds the transfer of Dana's phone, put together here from the export file that
// phone's app makes (sharing-transfer-app). The whole app then starts on another phone,
// which was never used unless a test says otherwise, and the tests enter the code on Move
// to a New Phone, or hand the app the transfer link, and read what the app asks the API,
// what it shows, and what the phone holds afterwards.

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
  forgetLinks();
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

const hex = (bytes: Uint8Array) => Buffer.from(bytes).toString('hex');
const LINK = `${API}/t#${CODE}`;
const EXPORTED = 'Nov 18, 2026 at 2:32 PM';
const TEA = { title: 'Tea', amount: '3', date: '2026-11-18' };
const LUNCH = { title: 'Lunch', amount: '30', group: 'Brisbane' };
const MANY = Array.from({ length: 900 }, (_, index) => ({
  title: `Coffee ${index + 1}`,
  amount: '4.5',
  date: '2026-11-18',
}));

type Options = Parameters<typeof danasTransfer>[0];

/**
 * Brisbane's roster on Dana's phone also has the phone that let Dana's in, standing for
 * Taylor. The API names that phone among the member devices when the group needs a
 * rotation, and a phone rotates only for devices its roster knows (SHARING-275.1).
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
  dana: Uploaded;
  brisbane: string;
  phone: Phone;
  app: Awaited<ReturnType<typeof startOn>>;
  /** How many requests the API had received before the app started on this phone. */
  from: number;
}

/** Dana's transfer is on the API, and the app is open on another phone, on Move to a New Phone. */
async function ready(
  options?: Options,
  seed?: Parameters<typeof startNewPhone>[0],
): Promise<Ready> {
  const dana = await danasTransfer(options);
  const from = mark();
  const { phone, app } = await startNewPhone(seed);
  await openMove();
  return { dana, brisbane: dana.groups.Brisbane, phone, app, from };
}

/** Types the code as the old phone shows it and presses Continue. */
async function enter(code = CODE) {
  await typeCode(shownCode(code));
  await pressInMove(CONTINUE);
}

/** Enters the code and waits for the confirmation. */
async function toConfirmation(code = CODE) {
  const before = alertsShown().length;
  await enter(code);
  expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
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

/** Whether the secure store holds the token of a code, however it is written. */
function storeHoldsToken(code = CODE) {
  const token = Buffer.from(secretsOf(code).token);
  const writings = [
    token.toString('hex'),
    token.toString('base64'),
    token.toString('base64url'),
  ];
  return secureStoreEntries().some(({ value }) =>
    writings.some((writing) => value.includes(writing)),
  );
}

const keyEntry = (group: string, epoch = 1) =>
  secureStoreEntries().find(({ key }) => key === `group-key.${group}.${epoch}`)
    ?.value;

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

describe('SHARING-346.1', () => {
  test('[SHARING-346.1] opens Move to a New Phone on the Settings tab with the code filled in, and asks for the transfer, when the camera hands over the link', async () => {
    const dana = await danasTransfer();
    await startNewPhone(undefined, '/');
    const from = mark();

    await receiveLink(LINK);

    await waitFor(() => expect(selectedTab()).toBe('Settings'));
    expect(navigationBarTitles(tab('Settings'))).toEqual(['Settings', TITLE]);
    expect(codeField()!.props.value).toBe(shownCode(CODE));
    await waitFor(() =>
      expect(transferRequests(from)).toContain(
        `GET /transfers/${secretsOf(dana.code).transferId}`,
      ),
    );
  });

  test('[SHARING-346.1] does the same when the link starts the app', async () => {
    await danasTransfer();
    // The phone the app starts on.
    const { app } = await startNewPhone();
    await close(app);
    const from = mark();

    await startAppFromLink(`shared-expense-tracker://t#${CODE}`);

    await waitFor(() => expect(selectedTab()).toBe('Settings'));
    expect(navigationBarTitles(tab('Settings'))).toEqual(['Settings', TITLE]);
    expect(codeField()!.props.value).toBe(shownCode(CODE));
    await waitFor(() =>
      expect(transferRequests(from)).toContain(
        `GET /transfers/${secretsOf(CODE).transferId}`,
      ),
    );
  });

  test('[SHARING-346.1] [SHARING-350.1] opens the screen on a phone that is in a shared ledger, says to leave the group first, and sends nothing', async () => {
    const dana = await danasPhone();
    await startOn(dana.phone, { url: '/' });
    await settle();
    await settle();
    const before = alertsShown().length;
    const from = mark();

    await receiveLink(`${API}/t#${OTHER_CODE}`);

    expect(await alertNumber(before + 1)).toEqual([
      LEAVE_FIRST,
      leaveFirst('Brisbane'),
    ]);
    expect(selectedTab()).toBe('Settings');
    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);
    expect(received().slice(from)).toEqual([]);
  });

  test('[SHARING-346.1] opens neither Move to a New Phone nor Join Group for a link with no transfer code after its #', async () => {
    await startNewPhone(undefined, '/');

    await receiveLink('shared-expense-tracker://t#0123');

    expect(isOpen(TITLE)).toBe(false);
    expect(isOpen('Join Group')).toBe(false);
    expect(received()).toEqual([]);
    // The control: the same link with a code opens the screen.
    await receiveLink(`shared-expense-tracker://t#${CODE}`);
    await waitFor(() => expect(isOpen(TITLE)).toBe(true));
  });

  test('[SHARING-346.1] leaves only the root and Move to a New Phone on the Settings tab when another screen was open there', async () => {
    await danasTransfer();
    await startNewPhone();
    await fireEvent.press(
      screen.getByRole('button', { name: 'Manage Categories' }),
    );
    await waitFor(() =>
      expect(navigationBarTitles(tab('Settings'))).toEqual([
        'Settings',
        'Manage Categories',
      ]),
    );

    await receiveLink(LINK);

    await waitFor(() =>
      expect(navigationBarTitles(tab('Settings'))).toEqual(['Settings', TITLE]),
    );
    expect(codeField()!.props.value).toBe(shownCode(CODE));
  });

  test('[SHARING-346.1] only opens the screen, and asks the API nothing, while a ledger waits to finish a transfer', async () => {
    await ready();
    noNetworkFor(isFinishSent);
    await toConfirmation();
    await replace();
    const before = alertsShown().length;
    const from = mark();

    await receiveLink(`${API}/t#${OTHER_CODE}`);

    await waitFor(() => expect(selectedTab()).toBe('Settings'));
    await waitFor(() => expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]));
    await settle();
    expect(codeField()).toBeUndefined();
    expect(transferRequests(from)).toEqual([]);
    await settle();
    expect(alertsShown()).toHaveLength(before);
  });
});

describe('SHARING-347.1', () => {
  test.each([[''], ['0123-4567'], [`${CODE}0`]])(
    '[SHARING-347.1] keeps Continue disabled while the field holds %j, which is no transfer code',
    async (text) => {
      await startNewPhone();
      await openMove();

      if (text !== '') await typeCode(text);

      expect(canPress(CONTINUE)).toBe(false);
      // The control: a whole code can be continued with.
      await typeCode(CODE);
      expect(canPress(CONTINUE)).toBe(true);
    },
  );

  test.each([['0123-4567-89ab-cdef-ghjk-mnpq-rstv'], [CODE]])(
    '[SHARING-347.1] lets Continue be pressed once the field holds %j, and leaves the text as typed',
    async (text) => {
      await startNewPhone();
      await openMove();

      await typeCode(text);

      expect(canPress(CONTINUE)).toBe(true);
      expect(codeField()!.props.value).toBe(text);
    },
  );
});

describe('SHARING-348.1', () => {
  test('[SHARING-348.1] registers, asks for the transfer, downloads its chunk and then asks to replace, with nothing written but the device identity', async () => {
    const { phone, from } = await ready();
    const before = tablesBut(phone, 'device_identity');
    const { transferId } = secretsOf(CODE);

    await toConfirmation();

    expect(
      received()
        .slice(from)
        .map(({ method, path: sent }) => `${method} ${sent}`),
    ).toEqual([
      'POST /devices',
      `GET /transfers/${transferId}`,
      `GET /transfers/${transferId}/chunks/0`,
    ]);
    expect(tablesBut(phone, 'device_identity')).toEqual(before);
    expect(await deviceOn(phone)).toBeDefined();
  });

  test('[SHARING-348.1] downloads every chunk of a larger transfer once, in order', async () => {
    await ready({ seed: { expenses: MANY } });
    const { transferId } = secretsOf(CODE);
    const count = transferOnApi(CODE)!.count;
    expect(count).toBeGreaterThanOrEqual(3);

    await toConfirmation();

    expect(
      transferRequests().filter((line) => line.includes('/chunks/')),
    ).toEqual(
      Array.from(
        { length: count },
        (_, index) => `GET /transfers/${transferId}/chunks/${index}`,
      ),
    );
  });

  test('[SHARING-348.1] asks as the device the phone already is, without registering again', async () => {
    await danasTransfer();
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

    await toConfirmation();

    expect(registrationsReceived()).toHaveLength(registered);
    expect(
      received()
        .filter(isAsk)
        .map(({ deviceId }) => deviceId),
    ).toEqual([device]);
  });

  test('[SHARING-348.1] sends the code, the token and the bundle key in no request', async () => {
    await ready();

    await toConfirmation();

    const { token, bundleKey } = secretsOf(CODE);
    expect(requestsHold(CODE)).toBe(false);
    expect(requestsHold(shownCode(CODE))).toBe(false);
    expect(requestsHold(token)).toBe(false);
    expect(requestsHold(bundleKey)).toBe(false);
  });
});

describe('SHARING-349.1', () => {
  /** Enters the code and expects the alert that says why the data cannot be moved, with nothing written. */
  async function expectCannotMove(
    message: string,
    { phone }: Ready,
    code = CODE,
  ) {
    const before = alertsShown().length;
    const data = tablesBut(phone, 'device_identity');
    const entries = secureStoreEntries().filter(({ key }) =>
      key.startsWith('group-key.'),
    );

    await enter(code);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, message]);
    await settle();
    expect(alertsShown()).toHaveLength(before + 1);
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
    expect(
      secureStoreEntries().filter(({ key }) => key.startsWith('group-key.')),
    ).toEqual(entries);
    expect(finishes()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);
    expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]);
    expect(codeField()!.props.value).toBe(shownCode(code));
  }

  test('[SHARING-349.1] says the code was not found for a code the API does not have, and keeps what was typed', async () => {
    await expectCannotMove(NOT_FOUND, await ready(), OTHER_CODE);
  });

  test.each([
    ['expired', 410, { error: 'transfer-expired' }, EXPIRED],
    ['used', 409, { error: 'transfer-used' }, USED],
    ['stale', 409, { error: 'transfer-stale' }, STALE],
    [
      'guessed too often',
      429,
      { error: 'too-many-guesses', retryAfterMs: 1_000 },
      TOO_MANY,
    ],
  ])(
    '[SHARING-349.1] says why when the API answers that the transfer is %s',
    async (_, status, body, message) => {
      const made = await ready();
      apiAnswersNext(isAsk, status, JSON.stringify(body));

      await expectCannotMove(message, made);
    },
  );

  test('[SHARING-349.1] says the code has expired an hour after the transfer began', async () => {
    const made = await ready();
    jest.setSystemTime(T + HOUR);

    await expectCannotMove(EXPIRED, made);
  });

  test('[SHARING-349.1] says to connect when the phone has no network', async () => {
    const made = await ready();
    goOffline();

    await expectCannotMove(CONNECT, made);
    goOnline();
  });

  test('[SHARING-349.1] says to connect, and asks the API nothing, when the build names no API', async () => {
    await danasTransfer();
    delete process.env.EXPO_PUBLIC_API_URL;
    const { phone } = await startNewPhone();
    await openMove();
    const before = alertsShown().length;
    const data = tablesBut(phone, 'device_identity');
    const from = mark();

    await enter();

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(received().slice(from)).toEqual([]);
    expect(tablesBut(phone, 'device_identity')).toEqual(data);
    expect(codeField()!.props.value).toBe(shownCode(CODE));
  });

  test('[SHARING-349.1] says to connect when a chunk gets no answer', async () => {
    const made = await ready();
    noNetworkFor(
      ({ method, path }) => method === 'GET' && path.includes('/chunks/'),
    );

    await expectCannotMove(CONNECT, made);
  });

  test('[SHARING-349.1] says the data cannot be used when a chunk was replaced', async () => {
    const made = await ready();
    transferOnApi(CODE)!.chunks.set(0, hex(new Uint8Array(randomBytes(300))));

    await expectCannotMove(UNUSABLE, made);
  });

  test('[SHARING-349.1] says the data cannot be used when two chunks changed places', async () => {
    const made = await ready({ seed: { expenses: MANY } });
    const { chunks } = transferOnApi(CODE)!;
    const first = chunks.get(0)!;
    chunks.set(0, chunks.get(1)!);
    chunks.set(1, first);

    await expectCannotMove(UNUSABLE, made);
  });

  test('[SHARING-349.1] says the data cannot be used when what the chunks hold is a bundle of another version', async () => {
    const made = await ready({
      change: ({ file, keys }) => {
        const bundle = bundleOf(file, keys);
        bundle[0] = 2;
        return { bundle };
      },
    });

    await expectCannotMove(UNUSABLE, made);
  });

  test('[SHARING-349.1] says the data cannot be used when the export file in the bundle is no database', async () => {
    const made = await ready({
      change: () => ({ file: new Uint8Array(Buffer.from('not a database')) }),
    });

    await expectCannotMove(UNUSABLE, made);
  });

  test('[SHARING-349.1] says the data cannot be used when the export file has a table the app does not have', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'transfer-'));
    const made = await ready({
      change: ({ file }) => ({
        file: editedFile(file, directory, 'CREATE TABLE extra (x)'),
      }),
    });

    await expectCannotMove(UNUSABLE, made);
    fs.rmSync(directory, { recursive: true, force: true });
  });

  test('[SHARING-349.1] says the data cannot be used when the bundle lacks the key of the key epoch the file records for a ledger', async () => {
    const made = await ready({
      then: (database, { groups }) =>
        saveGroupKey(database, {
          groupId: groups.Brisbane,
          epoch: 2,
          key: new Uint8Array(32).fill(2),
        }),
    });

    await expectCannotMove(UNUSABLE, made);
  });

  test('[SHARING-349.1] says to update the app when the old phone’s export file is from a newer version', async () => {
    const made = await ready({
      change: async ({ file }) => ({
        file: new Uint8Array(
          fs.readFileSync(
            await fromANewerVersion(fileWith('newer.sqlite', file)),
          ),
        ),
      }),
    });

    await expectCannotMove(NEWER, made);
  });

  test('[SHARING-349.1] [SHARING-352.1] asks to replace for an export file of an older version, and moves it upgraded', async () => {
    const { brisbane, phone } = await ready({
      change: async ({ file }) => ({
        file: new Uint8Array(
          fs.readFileSync(
            await fromBeforeLastMigration(fileWith('older.sqlite', file)),
          ),
        ),
      }),
    });
    const migrations = dataIn(phone.database)._migrations;
    noNetworkFor(isFinishSent);

    await toConfirmation();
    await replace();

    expect(dataIn(phone.database)._migrations).toEqual(migrations);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });
});

describe('SHARING-350.1', () => {
  test('[SHARING-350.1] names every shared ledger the phone is in, in the order they were made', async () => {
    const dana = await danasPhone({
      shared: { Brisbane: [], Tokyo: [], Osaka: [] },
    });
    await startOn(dana.phone, { url: '/' });
    await settle();
    await settle();
    const before = alertsShown().length;
    const from = mark();

    await receiveLink(`${API}/t#${OTHER_CODE}`);

    expect(await alertNumber(before + 1)).toEqual([
      LEAVE_FIRST,
      leaveFirst('Brisbane, Tokyo and Osaka', true),
    ]);
    expect(received().slice(from)).toEqual([]);
  });

  test('[SHARING-350.1] asks for the transfer on a phone whose only shared ledger is a read-only copy', async () => {
    await danasTransfer();
    const phone = newPhone();
    await writeData(
      phone,
      { name: 'Sam', groups: [{ name: 'Brisbane', members: ['Casey'] }] },
      async (database) => {
        const [{ id }] = await listGroups(database);
        await shareGroup(database, { groupId: id, device: OTHER_DEVICE });
        await makeReadOnlyCopy(database, id, 'left');
      },
    );
    await startOn(phone);
    await openMove();

    await toConfirmation();

    expect(received().filter(isAsk)).toHaveLength(1);
    expect(alertsShown().map(([title]) => title)).not.toContain(LEAVE_FIRST);
  });
});

describe('SHARING-351.1', () => {
  test('[SHARING-351.1] asks before it writes anything, with when the data is from and how much it holds', async () => {
    const { phone } = await ready();
    const before = alertsShown().length;
    const data = tablesBut(phone, 'device_identity');

    await enter();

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

  test('[SHARING-351.1] writes nothing and finishes nothing on Cancel, and the transfer can still be used', async () => {
    const { phone } = await ready();
    await toConfirmation();
    const data = dataIn(phone.database);
    const entries = secureStoreEntries();

    await pressAlertButton('Cancel');
    await settle();

    expect(dataIn(phone.database)).toEqual(data);
    expect(secureStoreEntries()).toEqual(entries);
    expect(finishes()).toEqual([]);
    expect(temporaryFiles(phone)).toEqual([]);
    await pressInMove(CONTINUE);
    await waitFor(() => expect(received().filter(isAsk)).toHaveLength(2));
  });
});

describe('SHARING-352.1', () => {
  test('[SHARING-352.1] replaces all the data with the old phone’s, keeps its own device identity, and holds the ledger as its own while the transfer waits to finish', async () => {
    const { dana, brisbane, phone } = await ready(undefined, {
      expenses: [TEA],
    });
    await toConfirmation();
    const device = await deviceOn(phone);
    const release = keepAnswersBack(isFinishSent);

    await pressAlertButton('Replace');
    await until(() => finishes().length > 0, 'the request that finishes');

    expect(keyEntry(brisbane)).toBe(hex(dana.keys[brisbane]));
    expect(storeHoldsToken()).toBe(true);
    const data = dataIn(phone.database);
    expect(data.expenses.some((row) => row.includes('Coffee'))).toBe(true);
    expect(data.expenses.some((row) => row.includes('Tea'))).toBe(false);
    expect(data.local_identity.join()).toContain(dana.identity.userId);
    expect(await deviceOn(phone)).toBe(device);
    expect(device).not.toBe(dana.device);
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    expect(finishes()[0].deviceId).toBe(device);
    // Every record but the roster's entries keeps the stamps Dana's phone gave it.
    const notRoster = (rows: string[]) =>
      rows.filter((row) => !row.includes('"type":"device"'));
    expect(notRoster(data.sync_records)).toEqual(
      notRoster(dataIn(dana.phone.database).sync_records),
    );
    await release();
  });

  test('[SHARING-352.1] has the group key and the token in the secure store before it writes the local data', async () => {
    const { dana, brisbane, phone } = await ready();
    await toConfirmation();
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
    expect(storeHoldsToken()).toBe(true);
    expect(dataIn(phone.database)).toEqual(before);
  });

  test('[SHARING-352.1] says the data could not be moved, and changes nothing, when the secure store takes nothing', async () => {
    const { phone } = await ready(undefined, { expenses: [TEA] });
    await toConfirmation();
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
  });

  test('[SHARING-352.1] removes the group key it stored when the token cannot be stored, and changes nothing', async () => {
    const { brisbane, phone } = await ready();
    await toConfirmation();
    const before = alertsShown().length;
    const data = dataIn(phone.database);
    // The group key is stored, and the token after it is not.
    failSecureStoreWritesExcept('group-key.');

    await pressAlertButton('Replace');

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    expect(dataIn(phone.database)).toEqual(data);
    expect(keyEntry(brisbane)).toBeUndefined();
    expect(finishes()).toEqual([]);
  });

  test('[SHARING-352.1] leaves the local data as it was, and neither key nor token in the secure store, when the replacement fails at its third statement', async () => {
    const { brisbane, phone } = await ready(undefined, { expenses: [TEA] });
    await toConfirmation();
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
    expect(storeHoldsToken()).toBe(false);
    expect(finishes()).toEqual([]);
  });

  test('[SHARING-352.1] keeps a read-only copy of the old phone a copy for its reason, and brings none of its join requests', async () => {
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
    noNetworkFor(isFinishSent);

    await toConfirmation();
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
    noNetworkFor(isFinishSent);
    await toConfirmation();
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
              boxKey: expect.stringMatching(/^[0-9a-f]{64}$/),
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
    await danasTransfer({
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
    noNetworkFor(isFinishSent);
    await startOn(phone);
    await openMove();
    await toConfirmation();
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

describe('SHARING-354.1', () => {
  test('[SHARING-354.1] finishes the transfer as this phone, with the token and its roster event under the group’s key, and then holds no token and nothing unsent', async () => {
    const { dana, brisbane, phone } = await ready();
    await toConfirmation();
    const alerts = alertsShown().length;

    await replace();

    const device = (await deviceOn(phone))!;
    const [finish] = finishes();
    expect(finishes()).toHaveLength(1);
    expect(finish.transferId).toBe(secretsOf(CODE).transferId);
    expect(finish.deviceId).toBe(device);
    expect(finish.token).toBe(hex(secretsOf(CODE).token));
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
    expect(storeHoldsToken()).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(screen.getByText('Coffee')).toBeOnTheScreen();
    expect(alertsShown()).toHaveLength(alerts);
    await showMove();
    expect(moveLines()).toEqual([CREATE_INTRO, CREATE]);
  });

  test('[SHARING-354.1] syncs the ledger once the transfer is finished, and rotates its key when the API says it needs one', async () => {
    const { brisbane, from } = await ready(withTaylorsPhone);
    await toConfirmation();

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

  test('[SHARING-354.1] sends the same event when it finishes again, and uploads a change made meanwhile only afterwards', async () => {
    const { dana, brisbane, phone, from } = await ready(withTaylorsPhone);
    const restore = noNetworkFor(isFinishSent);
    await toConfirmation();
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
});

describe('SHARING-355.1', () => {
  /** Dana's data is on this phone, and the request that finishes the transfer never reached the API. */
  async function waiting(options?: Options) {
    const made = await ready(options);
    const restore = noNetworkFor(isFinishSent);
    await toConfirmation();
    await replace();
    return { ...made, restore };
  }

  test('[SHARING-355.1] [SYNC-68.3] shows the moved data and neither downloads nor uploads for the ledger while the request that finishes has no answer', async () => {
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

  test('[SHARING-355.1] [SYNC-68.3] finishes by itself when the app starts again with a network, and downloads only after that', async () => {
    const { brisbane, phone, app, restore, from } = await waiting();
    const [first] = await unsentOn(phone);
    await close(app);
    restore();

    await startOn(phone);

    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(finishes()[0]).toMatchObject({
      transferId: secretsOf(CODE).transferId,
      token: hex(secretsOf(CODE).token),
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

  test('[SHARING-355.1] saves a change made while the ledger waits, stamped by this phone, and uploads nothing', async () => {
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

  test('[SHARING-355.1] sends one request for the two ledgers of a transfer', async () => {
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
    [
      'says too many codes were guessed',
      429,
      '{"error":"too-many-guesses","retryAfterMs":1000}',
    ],
  ])(
    '[SHARING-355.1] keeps the ledger waiting, with the token, and shows no alert when the API %s',
    async (_, status, body) => {
      const { brisbane, phone } = await ready();
      await toConfirmation();
      const alerts = alertsShown().length;
      apiAnswersNext(isFinish, status, body);

      await replace();

      expect(await copyOn(phone, brisbane)).toBeUndefined();
      expect(storeHoldsToken()).toBe(true);
      expect(alertsShown()).toHaveLength(alerts);
      await showMove();
      expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    },
  );

  test('[SHARING-355.1] sends the request that finishes when the ledger’s screen is pulled down', async () => {
    const { restore } = await waiting();
    await tapTab('Groups');
    await openGroup('Brisbane');
    restore();

    await pullDown('Brisbane');

    await waitFor(() => expect(finishes()).toHaveLength(1));
  });

  /** Opens Brisbane's Members and chooses Leave Group in your own menu: the confirmation is up. */
  async function askToLeave() {
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openMembers('Brisbane');
    await chooseForMember('Dana (You)', LEAVE_GROUP);
  }

  test('[SHARING-276.2] [SHARING-355.1] sends no leave request and says to connect when Leave is pressed while the request that finishes has no answer', async () => {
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

  test('[SHARING-276.2] [SHARING-355.1] sends no leave request and says something went wrong when the request that finishes is answered 500', async () => {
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

  test('[SHARING-276.2] [SHARING-355.1] finishes the transfer, downloads, and only then leaves, when Leave is pressed once there is a network', async () => {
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

describe('SHARING-356.1', () => {
  /** Moves Dana's data here, with the API refusing to finish the transfer. */
  async function refused(status: number, error: string) {
    const made = await ready();
    await toConfirmation();
    const alerts = alertsShown().length;
    apiAnswersNext(isFinish, status, JSON.stringify({ error }));
    await replace();
    return { ...made, alerts };
  }

  test('[SHARING-356.1] makes the ledger a read-only copy with its event unsent, holds no token, and says the old phone still has access, when the transfer is stale', async () => {
    const { brisbane, phone, alerts } = await refused(409, 'transfer-stale');

    expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
    const copy = await copyOn(phone, brisbane);
    expect(copy).toEqual({ reason: 'not-a-member', unsent: 1 });
    expect(storeHoldsToken()).toBe(false);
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
    ['the transfer was used', 409, 'transfer-used'],
    ['the phone is a member already', 409, 'already-a-member'],
    ['the group is full', 413, 'group-full'],
    ['the request is not right', 400, 'request'],
  ])(
    '[SHARING-356.1] makes the ledger a read-only copy and says so when the API answers that %s',
    async (_, status, error) => {
      const { brisbane, phone, alerts } = await refused(status, error);

      expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
      expect(await copyOn(phone, brisbane)).toMatchObject({
        reason: 'not-a-member',
      });
    },
  );

  test('[SHARING-356.1] makes the ledger a copy, and says so once that sync ends, when the phone first connects after the transfer has expired', async () => {
    const { brisbane, phone, app } = await ready();
    const restore = noNetworkFor(isFinishSent);
    await toConfirmation();
    await replace();
    await close(app);
    const alerts = alertsShown().length;
    jest.setSystemTime(T + HOUR);
    restore();

    await startOn(phone, { now: new Date(T + HOUR).toISOString() });

    expect(await alertNumber(alerts + 1)).toEqual(NOT_MOVED);
    expect(await copyOn(phone, brisbane)).toMatchObject({
      reason: 'not-a-member',
    });
  });

  test('[SHARING-356.1] lets the data be moved again with a new code, without asking to leave a group first', async () => {
    const { dana, alerts } = await refused(409, 'transfer-stale');
    await alertNumber(alerts + 1);
    apiHoldsTransfer(OTHER_CODE, {
      device: dana.device,
      groups: [{ groupId: dana.groups.Brisbane, epoch: 1, cursor: 0 }],
      chunks: chunksOf(dana.bundle, OTHER_CODE),
    });
    await showMove();
    expect(moveLines()).toEqual([ENTER_INTRO, CONTINUE, ENTER_NOTE]);

    await toConfirmation(OTHER_CODE);

    expect(alertsShown().map(([title]) => title)).not.toContain(LEAVE_FIRST);
  });
});

describe('SHARING-357.1', () => {
  async function waiting() {
    const made = await ready();
    const restore = noNetworkFor(isFinishSent);
    await toConfirmation();
    await replace();
    await showMove();
    return { ...made, restore };
  }

  test('[SHARING-357.1] says the data is here and offers Try Again while a ledger waits to finish the transfer', async () => {
    await waiting();

    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    expect(codeField()).toBeUndefined();
  });

  test('[SHARING-357.1] finishes on Try Again once there is a network, and then offers to create a code', async () => {
    const { restore } = await waiting();
    restore();

    await pressInMove(TRY_AGAIN);

    await waitFor(() => expect(finishes()).toHaveLength(1));
    await waitFor(() => expect(moveLines()).toEqual([CREATE_INTRO, CREATE]));
  });

  test('[SHARING-357.1] says to connect, and stays as it is, when Try Again gets no answer', async () => {
    await waiting();
    const before = alertsShown().length;

    await pressInMove(TRY_AGAIN);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
  });
});

describe('SHARING-358.1', () => {
  test('[SHARING-358.1] disables Continue, the field and the rows of DATA while the transfer is asked for, until the confirmation is cancelled', async () => {
    await ready();
    const before = alertsShown().length;
    const release = keepAnswersBack(isAskSent);

    await enter();

    expect(canPress(CONTINUE)).toBe(false);
    expect(codeField()!.props.editable).toBe(false);
    await goBackFrom(TITLE);
    expect(isDisabled(dataRow('Export Data'))).toBe(true);
    expect(isDisabled(dataRow('Import Data'))).toBe(true);
    await release();
    expect((await alertNumber(before + 1))[0]).toBe(REPLACE);
    await pressAlertButton('Cancel');
    await settle();
    expect(isDisabled(dataRow('Export Data'))).toBe(false);
    expect(isDisabled(dataRow('Import Data'))).toBe(false);
  });
});

describe('SHARING-359.1', () => {
  test('[SHARING-359.1] gives up asking for the transfer after 60 seconds, not before, and says to connect', async () => {
    await ready();
    const before = alertsShown().length;
    keepAnswersBack(isAskSent);

    await enter();
    await secondsPass(59);
    expect(alertsShown()).toHaveLength(before);
    await secondsPass(1);

    expect(await alertNumber(before + 1)).toEqual([UNABLE_TO_MOVE, CONNECT]);
  });

  test('[SHARING-359.1] goes back to the loaded app 60 seconds after a request to finish that gets no answer, not before, and finishes at the next sync even if that answer arrives', async () => {
    const { brisbane, phone } = await ready();
    await toConfirmation();
    const release = keepAnswersBack(isFinishSent);

    await pressAlertButton('Replace');
    await until(() => finishes().length > 0, 'the request that finishes');
    await secondsPass(59);
    expect(selectedTab()).toBe('Settings');
    await secondsPass(1);

    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await release();
    await settle();
    expect(await copyOn(phone, brisbane)).toBeUndefined();
    await showMove();
    expect(moveLines()).toEqual([WAITING_TEXT, TRY_AGAIN]);
    await syncs();
    await waitFor(() => expect(finishes()).toHaveLength(2));
    await waitFor(() => expect(moveLines()).toEqual([CREATE_INTRO, CREATE]));
  });
});

describe('SHARING-362.2', () => {
  /** A phone that imported the export file of Dana's phone: its authorization has lapsed, and Brisbane is a copy. */
  async function lapsed() {
    const dana = await danasTransfer();
    const { phone } = await startNewPhone();
    await importFile(dana.exportFile);
    expect(await copyOn(phone, dana.groups.Brisbane)).toMatchObject({
      reason: 'lapsed',
    });
    await showMove();
    return { dana, phone };
  }

  test('[SHARING-362.2] registers a new device identity on a phone whose authorization lapsed, and asks for the transfer with it', async () => {
    const { dana } = await lapsed();
    const registered = registrationsReceived().length;

    await toConfirmation();

    const added = registrationsReceived().slice(registered);
    expect(added).toHaveLength(1);
    expect(added[0].deviceId).not.toBe(dana.device);
    expect(
      received()
        .filter(isAsk)
        .map(({ deviceId }) => deviceId),
    ).toEqual([added[0].deviceId]);
    expect(received().filter(isChunkDownload)).not.toEqual([]);
  });

  test('[SHARING-362.2] holds the ledger as a shared ledger of the new device once the transfer is finished', async () => {
    const { dana, phone } = await lapsed();
    await toConfirmation();

    await replace();

    await waitFor(() => expect(finishes()).toHaveLength(1));
    expect(await copyOn(phone, dana.groups.Brisbane)).toBeUndefined();
    expect(finishes()[0].deviceId).toBe(await deviceOn(phone));
    expect(finishes()[0].deviceId).not.toBe(dana.device);
  });

  test('[SHARING-362.2] says the data could not be moved, sends nothing and stays as it was, when the phone cannot get a new device identity', async () => {
    const { dana, phone } = await lapsed();
    const registered = registrationsReceived().length;
    const from = mark();
    const before = alertsShown().length;
    const device = await deviceOn(phone);
    failSecureStoreWrites();

    await enter();

    expect(await alertNumber(before + 1)).toEqual([
      UNABLE_TO_MOVE,
      NOT_WRITTEN,
    ]);
    secureStoreWorks();
    expect(registrationsReceived()).toHaveLength(registered);
    expect(transferRequests(from)).toEqual([]);
    expect(await deviceOn(phone)).toBe(device);
    expect(await copyOn(phone, dana.groups.Brisbane)).toMatchObject({
      reason: 'lapsed',
    });
    expect(codeField()!.props.value).toBe(shownCode(CODE));
  });
});
