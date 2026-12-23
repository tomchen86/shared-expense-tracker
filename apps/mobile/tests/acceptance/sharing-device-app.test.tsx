import * as fs from 'node:fs';
import { Alert } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import {
  readClockOffsetMs,
  readDeviceIdentity,
  sendApiRequest,
} from '../../src/sharing';
import { openNodeDatabase } from '../../src/storage/node';
import { rowsIn } from './backup-stored-json-app';
import {
  close,
  dataIn,
  edited,
  exportFrom,
  goOffline,
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import { membersButton } from './group-details-app';
import { addExpense, resetPhone } from './ledger-expense-app';
import { cardTitles } from './ledger-expense-list-app';
import {
  API,
  T,
  apiIsAhead,
  emptySecureStore,
  fetchCalls,
  fileHolds,
  fromHex,
  isRegistration,
  mistakes,
  publicKeyIn,
  received,
  registeredKeyOf,
  removeWorld,
  resetWorld,
  secureStoreEntries,
  seedBehind,
  settled,
  signingKeyOf,
  utf8,
} from './sharing-app';
import {
  closeInvite,
  expectInviteOpen,
  isRegistering,
  keepAnswersBack,
  startInviteApi,
} from './sharing-invite-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { selectedTab, tapTab } from './shell-tabs-app';
import { leaveMembers, showMembers } from './sync-app';
import { comesToRest } from './sync-doorbell-app';

// Runs on iOS. The whole app starts on a phone of its own (backup-app), in a region whose
// currency is USD, with the secure store and the random source of sharing-app in place of
// `expo-secure-store` and `expo-crypto`. Once the app has started the phone is offline,
// and the tests count what it tries to send.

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

beforeEach(() => {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: T });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  const wrong = mistakes();
  jest.restoreAllMocks();
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

/** The device identity of the phone whose app is closed, read without writing to its local data. */
async function identityOn(phone: Phone) {
  const database = openNodeDatabase(phone.database, { readOnly: true });
  try {
    return await settled(readDeviceIdentity(database));
  } finally {
    await database.close();
  }
}

const expenseTitlesIn = (phone: Phone) =>
  dataIn(phone.database).expenses.map(
    (row) => (JSON.parse(row) as { title: string }).title,
  );

test('[SHARING-19.2] a new phone on which the app records a personal expense has no device identity and has made no request', async () => {
  const phone = newPhone();
  const requests = goOffline();

  const app = await startOn(phone, { url: '/' });
  await addExpense();
  await close(app);
  const again = await startOn(phone, { url: '/' });

  expect(selectedTab()).toBe('Expenses');
  expect(cardTitles()).toEqual(['Coffee run']);
  await close(again);
  expect(requests()).toBe(0);
  expect(secureStoreEntries()).toEqual([]);
  expect(await identityOn(phone)).toEqual({ status: 'none' });
});

test('[SHARING-29.1] a phone that lost its authorization opens as usual and records a personal expense, with no request', async () => {
  // A phone with a registered device identity, whose local data is then restored to
  // another phone: the secure store there is empty.
  const original = newPhone();
  await writeData(original, {}, async (database) => {
    const result = await settled(
      sendApiRequest(database, {
        apiUrl: API,
        method: 'GET',
        path: '/example/items',
      }),
    );
    expect(result.outcome).toBe('answered');
  });
  const before = await identityOn(original);
  expect(before.status).toBe('ready');
  const phone = newPhone();
  fs.copyFileSync(original.database, phone.database);
  emptySecureStore();
  const lost = {
    status: 'lost',
    deviceId: 'deviceId' in before ? before.deviceId : undefined,
  };
  expect(await identityOn(phone)).toEqual(lost);
  const requests = goOffline();

  const app = await startOn(phone, { url: '/' });
  const opened = selectedTab();
  await addExpense();

  expect(opened).toBe('Expenses');
  expect(cardTitles()).toEqual(['Coffee run']);
  await close(app);
  expect(expenseTitlesIn(phone)).toEqual(['Coffee run']);
  expect(requests()).toBe(0);
  expect(secureStoreEntries()).toEqual([]);
  expect(await identityOn(phone)).toEqual(lost);
});

// Importing and exporting (SHARING-46.2). A phone here gets its device identity as a
// feature of the app would give it one, by sending a request while the app is closed, and
// exports and imports through the Settings screen. Every phone in a test shares the one
// secure store, so "another phone" starts by emptying it.

const HOUR = 3_600_000;

/** Sends one request from `phone`, whose app is closed, as a feature of the app would. */
async function sendFrom(phone: Phone) {
  const database = openNodeDatabase(phone.database);
  try {
    return await settled(
      sendApiRequest(database, {
        apiUrl: API,
        method: 'GET',
        path: '/example/items',
      }),
    );
  } finally {
    await database.close();
  }
}

/** A phone the app has set up, which has then registered its device identity. */
async function registeredPhone() {
  const phone = newPhone();
  await writeData(phone, {});
  expect((await sendFrom(phone)).outcome).toBe('answered');
  const identity = await identityOn(phone);
  if (identity.status !== 'ready')
    throw new Error('The phone did not register');
  return { phone, deviceId: identity.deviceId };
}

async function clockOffsetOn(phone: Phone) {
  const database = openNodeDatabase(phone.database, { readOnly: true });
  try {
    return await settled(readClockOffsetMs(database));
  } finally {
    await database.close();
  }
}

/** Imports `file` on `phone` through Settings, then closes the app. */
async function importOn(phone: Phone, file: string) {
  const app = await startOn(phone);
  await importFile(file);
  await close(app);
}

test('[SHARING-46.2] the export file of a registered phone carries its device ID, and neither its seed nor its signing key', async () => {
  const { phone, deviceId } = await registeredPhone();
  const seed = seedBehind(registeredKeyOf(deviceId)!)!;

  const { file } = await exportFrom(phone);

  expect(seed).toHaveLength(32);
  expect(
    fileHolds(file, utf8(deviceId)) ||
      fileHolds(file, fromHex(deviceId.replaceAll('-', ''))),
  ).toBe(true);
  expect(fileHolds(file, seed)).toBe(false);
  expect(fileHolds(file, signingKeyOf(seed))).toBe(false);
});

test("[SHARING-46.2] a phone that imports another phone's export file has lost its authorization, and its own seed stays where it was", async () => {
  const taylor = await registeredPhone();
  const { file } = await exportFrom(taylor.phone);
  // Casey's phone: a secure store of its own, and its own device identity.
  emptySecureStore();
  const casey = await registeredPhone();
  const own = secureStoreEntries();
  const calls = fetchCalls();

  await importOn(casey.phone, file);

  expect(casey.deviceId).not.toBe(taylor.deviceId);
  expect(own).toHaveLength(1);
  expect(await identityOn(casey.phone)).toEqual({
    status: 'lost',
    deviceId: taylor.deviceId,
  });
  expect(secureStoreEntries()).toEqual(own);
  expect(fetchCalls()).toBe(calls);
  expect(await sendFrom(casey.phone)).toEqual({
    outcome: 'authorization-lost',
  });
  expect(fetchCalls()).toBe(calls);
  expect(secureStoreEntries()).toEqual(own);
});

test('[SHARING-46.2] a phone that imports a file exported with no device identity has none, and makes a new one for its next request', async () => {
  const without = newPhone();
  await writeData(without, {});
  const { file } = await exportFrom(without);
  const { phone, deviceId } = await registeredPhone();
  const own = secureStoreEntries();
  const calls = fetchCalls();

  await importOn(phone, file);

  expect(await identityOn(phone)).toEqual({ status: 'none' });
  expect(secureStoreEntries()).toEqual(own);
  expect(fetchCalls()).toBe(calls);

  const before = received().length;
  const result = await sendFrom(phone);

  expect(result.outcome).toBe('answered');
  const identity = await identityOn(phone);
  expect(identity.status).toBe('ready');
  expect(identity).not.toEqual({ status: 'ready', deviceId });
  const [registration, request, ...others] = received().slice(before);
  expect(others).toEqual([]);
  expect(isRegistration(registration)).toBe(true);
  expect(isRegistration(request)).toBe(false);
  expect(publicKeyIn(registration)).toBeDefined();
  expect(publicKeyIn(registration)).not.toBe(registeredKeyOf(deviceId));
  expect(secureStoreEntries()).toHaveLength(2);
  expect(secureStoreEntries()).toContainEqual(own[0]);
});

test('[SHARING-46.2] a phone that imports its own earlier export file keeps its identity and its registration', async () => {
  const { phone, deviceId } = await registeredPhone();
  const { file } = await exportFrom(phone);

  await importOn(phone, file);

  expect(await identityOn(phone)).toEqual({ status: 'ready', deviceId });
  // The next request goes out once, with no registration before it.
  const before = received().length;
  expect((await sendFrom(phone)).outcome).toBe('answered');
  expect(
    received()
      .slice(before)
      .map((request) => request.path),
  ).toEqual(['/example/items']);
});

// An import keeps this phone's clock offset (BACKUP-86.1).

/** A registered phone, of its own secure store, whose clock offset the API set to `offset`. */
async function phoneWithOffset(offset: number) {
  emptySecureStore();
  apiIsAhead(offset);
  const made = await registeredPhone();
  expect(await clockOffsetOn(made.phone)).toBe(offset);
  return made;
}

/** The export file of Taylor's registered phone, whose clock offset is an hour. */
async function taylorsFileAnHourAhead() {
  const taylor = await phoneWithOffset(HOUR);
  const { file } = await exportFrom(taylor.phone);
  expect(
    rowsIn<{ clockOffsetMs: number }>(
      file,
      'SELECT clockOffsetMs FROM device_identity',
    ),
  ).toEqual([{ clockOffsetMs: HOUR }]);
  return { file, deviceId: taylor.deviceId };
}

test('[BACKUP-86.1] a phone that imports another phone’s export file keeps its own clock offset', async () => {
  const taylor = await taylorsFileAnHourAhead();
  const casey = await phoneWithOffset(-HOUR);

  await importOn(casey.phone, taylor.file);

  expect(await identityOn(casey.phone)).toEqual({
    status: 'lost',
    deviceId: taylor.deviceId,
  });
  expect(await clockOffsetOn(casey.phone)).toBe(-HOUR);
});

test('[BACKUP-86.1] a phone with no device identity that imports another phone’s export file has the clock offset 0', async () => {
  const taylor = await taylorsFileAnHourAhead();
  const phone = newPhone();
  await writeData(phone, {});
  expect(await identityOn(phone)).toEqual({ status: 'none' });

  await importOn(phone, taylor.file);

  expect(await identityOn(phone)).toMatchObject({
    deviceId: taylor.deviceId,
  });
  expect(await clockOffsetOn(phone)).toBe(0);
});

test('[BACKUP-86.1] a phone that imports its own earlier export file keeps the clock offset it has, not the one it exported', async () => {
  const { phone, deviceId } = await phoneWithOffset(HOUR);
  const { file } = await exportFrom(phone);
  // Afterwards the API's time and the phone's agree again, and the phone corrects itself.
  apiIsAhead(0);
  expect((await sendFrom(phone)).outcome).toBe('answered');
  expect(await clockOffsetOn(phone)).toBe(0);

  await importOn(phone, file);

  expect(await identityOn(phone)).toEqual({ status: 'ready', deviceId });
  expect(await clockOffsetOn(phone)).toBe(0);
  // With the API an hour ahead again, the next request is refused for the clock once,
  // then sent again with the corrected offset, and no registration goes before it.
  apiIsAhead(HOUR);
  const before = received().length;
  expect((await sendFrom(phone)).outcome).toBe('answered');
  expect(
    received()
      .slice(before)
      .map((request) => request.path),
  ).toEqual(['/example/items', '/example/items']);
  expect(await clockOffsetOn(phone)).toBe(HOUR);
});

test('[BACKUP-86.1] a phone with a clock offset that imports an export file with no device identity has none, and records no clock offset', async () => {
  const without = newPhone();
  await writeData(without, {});
  const { file } = await exportFrom(without);
  expect(rowsIn(file, 'SELECT deviceId FROM device_identity')).toEqual([]);
  const casey = await phoneWithOffset(-HOUR);

  await importOn(casey.phone, file);

  expect(await identityOn(casey.phone)).toEqual({ status: 'none' });
  expect(
    rowsIn(casey.phone.database, 'SELECT clockOffsetMs FROM device_identity'),
  ).toEqual([]);
});

/** An export file of a phone that never had a device identity. */
async function fileWithNoIdentity() {
  const without = newPhone();
  await writeData(without, {});
  const { file } = await exportFrom(without);
  expect(rowsIn(file, 'SELECT deviceId FROM device_identity')).toEqual([]);
  return file;
}

test('[BACKUP-86.1] a request made before the import of a file with no device identity, and to be sent only after it, sends nothing and leaves the phone with none', async () => {
  const file = await fileWithNoIdentity();
  const { phone, deviceId } = await registeredPhone();
  await importOn(phone, file);
  const own = secureStoreEntries();
  const calls = fetchCalls();

  // As the hand-over of a push token, a sync and an invite do, the request names the
  // identity it was made for, which the import took away meanwhile.
  const database = openNodeDatabase(phone.database);
  try {
    await settled(
      sendApiRequest(database, {
        apiUrl: API,
        method: 'PUT',
        path: '/push-token',
        body: '{}',
        deviceId,
      }),
    );
  } finally {
    await database.close();
  }

  expect(await identityOn(phone)).toEqual({ status: 'none' });
  expect(secureStoreEntries()).toEqual(own);
  expect(fetchCalls()).toBe(calls);
});

test('[BACKUP-86.1] an import of a file with no device identity while an invite waits for the registration another invite began leaves the phone with none, also once that answer arrives', async () => {
  const file = await fileWithNoIdentity();
  const phone = newPhone();
  await writeData(phone, {
    name: 'Taylor',
    groups: [{ name: 'Brisbane' }, { name: 'Tokyo' }],
  });
  startInviteApi();
  const answer = keepAnswersBack(isRegistering);
  const urlBefore = process.env.EXPO_PUBLIC_API_URL;
  process.env.EXPO_PUBLIC_API_URL = API;
  try {
    const app = await startOn(phone);
    for (const group of ['Brisbane', 'Tokyo']) {
      await showMembers(group);
      await fireEvent.press(membersButton('Invite with Link'));
      await expectInviteOpen();
      await settle();
      await closeInvite();
      await leaveMembers(group);
    }
    const waiting = received().map((request) => request.path);
    const made = await identityOn(phone);
    await tapTab('Settings');

    await importFile(file);
    const afterImport = await identityOn(phone);
    await answer();
    await comesToRest();

    // Both invites were still to be created: the first held up by the registration.
    expect(waiting).toEqual(['/devices']);
    expect(made.status).toBe('ready');
    expect(afterImport).toEqual({ status: 'none' });
    expect(await identityOn(phone)).toEqual({ status: 'none' });
    expect(received().map((request) => request.path)).toEqual(waiting);
    await close(app);
  } finally {
    if (urlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
    else process.env.EXPO_PUBLIC_API_URL = urlBefore;
  }
});

/** The clock offset `phone` records, read as text, so that no integer is too large to read. */
const offsetTextOn = (phone: Phone) =>
  rowsIn<{ text: string }>(
    phone.database,
    'SELECT CAST(clockOffsetMs AS TEXT) AS text FROM device_identity',
  );

test.each([
  ['9,223,372,036,854,775,807', '9223372036854775807', '9223372036854775807'],
  [
    '-9,223,372,036,854,775,808',
    '-9223372036854775807 - 1',
    '-9223372036854775808',
  ],
])(
  '[BACKUP-86.1] a phone that imports an export file whose clock offset was changed to %s imports it and keeps its own clock offset',
  async (_what, value, offset) => {
    const taylor = await taylorsFileAnHourAhead();
    const file = edited(
      taylor.file,
      `UPDATE device_identity SET clockOffsetMs = ${value}`,
    );
    expect(
      rowsIn<{ kind: string; text: string }>(
        file,
        'SELECT typeof(clockOffsetMs) AS kind, CAST(clockOffsetMs AS TEXT) AS text FROM device_identity',
      ),
    ).toEqual([{ kind: 'integer', text: offset }]);
    const casey = await phoneWithOffset(-HOUR);

    await importOn(casey.phone, file);

    expect(offsetTextOn(casey.phone)).toEqual([{ text: String(-HOUR) }]);
    expect(await identityOn(casey.phone)).toEqual({
      status: 'lost',
      deviceId: taylor.deviceId,
    });
  },
);
