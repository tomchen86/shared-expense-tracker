import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act, waitFor, within } from '@testing-library/react-native';
import { writeExportFile } from '../../src/backup/export';
import { makeReadOnlyCopy } from '../../src/sync';
import {
  accountIs,
  linkedTo,
  nextSignInIsRefused,
  openPage,
  leavePage,
  pageShows,
  questions,
  rests,
  secondsPass,
  secretsOf,
  signIn,
  signInRequest,
  signIns,
  signOut,
  signOutRequest,
  signOuts,
  startAccounts,
  tapApple,
} from './accounts-app';
import { TAYLORS_APPLE, onNextSheet, sheets } from './accounts-apple-app';
import { openBalances, showGroup } from './group-balances-app';
import {
  accessibleName,
  alertsShown,
  expectMembers,
  openMembers,
  screenOf,
} from './group-details-app';
import { linesIn } from './ledger-expense-list-app';
import { addGroupExpense, archiveGroup } from './ledger-group-expense-app';
import { localData } from './groups-app';
import {
  apiAnswersNext,
  apiLosesNextAnswer,
  mistakes,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { tab, tapTab } from './shell-tabs-app';
import {
  LATER,
  YOU,
  appDatabase,
  at,
  changed,
  created,
  eachTestGetsAPhone,
  everything,
  groupId,
  leaveMembers,
  members,
  receive,
  refused,
  showMembers,
  unsent,
} from './sync-app';
import {
  apiEventIds,
  apiReceivedAt,
  deviceId,
  download,
  eventRequests,
  holdAnswers,
  mark,
  releaseAnswers,
  startEventApi,
  startSynced,
  upload,
} from './sync-screens-app';
import { HOUR, expectNotApplied, unapplied } from './sync-unapplied-app';

// Runs on iOS. Each test starts the whole app with Taylor saved as your name, on a phone
// with a device identity and shared ledgers (sync-screens-app), and signs in and out on the
// account page, with accounts-app's Apple and its routes of the API. The tests watch what
// reaches the event API because of that, and what the screens say.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

jest.mock('../../src/storage/expo-files', () =>
  jest
    .requireActual<typeof import('./files-on-this-machine')>(
      './files-on-this-machine',
    )
    .filesOnThisMachine(),
);

// Not virtual, as in ledger-expense-form.test.tsx.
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

// Where the build says the API is (sync-screens-app).
jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

// Apple's button and sheet (accounts-apple-app).
jest.mock(
  '../../src/accounts/apple',
  () =>
    jest.requireActual<typeof import('./accounts-apple-app')>(
      './accounts-apple-app',
    ).appleStandIn,
);

eachTestGetsAPhone('sync-sign-in-');

beforeEach(() => {
  resetWorld();
  startAccounts();
  startEventApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

/**
 * Asserts that since `from` the event API got one upload for each of these groups, after a
 * download, and nothing for any other group. How many downloads follow is not the point: one
 * comes after the upload, and an event that a sync writes can start another sync (SYNC-88.1).
 */
function expectSyncsWithAnUpload(from: number, groups: string[]) {
  const requests = eventRequests(from);
  for (const group of groups) {
    const [first, ...rest] = requests.filter((line) => line.includes(group));
    expect(first).toContain(download(group).split('?')[0]);
    expect(rest.filter((line) => line === upload(group))).toHaveLength(1);
  }
  expect(
    requests.filter((line) => !groups.some((group) => line.includes(group))),
  ).toEqual([]);
}

/** Every row of the local data that names one of these groups. */
const rowsOf = (groups: string[]) =>
  Object.fromEntries(
    Object.entries(everything()).map(([table, rows]) => [
      table,
      rows.filter((row) => groups.some((id) => row.includes(id))),
    ]),
  );

test('[SYNC-592.1] [SYNC-89.5] syncs each shared ledger once the phone is signed in and once it is signed out, an archived one too, and touches no other group', async () => {
  await startSynced(
    { Brisbane: ['Casey'], Tokyo: ['Dana'], Osaka: [], Kyoto: [] },
    ['Brisbane', 'Tokyo', 'Kyoto'],
  );
  const [brisbane, tokyo, osaka, kyoto] = [
    await groupId('Brisbane'),
    await groupId('Tokyo'),
    await groupId('Osaka'),
    await groupId('Kyoto'),
  ];
  await archiveGroup('Tokyo');
  await act(async () => {
    await makeReadOnlyCopy(appDatabase(), kyoto, 'left');
  });
  const others = rowsOf([osaka, kyoto]);

  for (const change of [tapApple, signOut]) {
    const before = mark();
    await openPage();
    await rests();
    expect(eventRequests(before)).toEqual([]);

    const from = mark();
    await change();
    await rests();

    expectSyncsWithAnUpload(from, [brisbane, tokyo]);
    expect(rowsOf([osaka, kyoto])).toEqual(others);
    const after = mark();
    await leavePage();
    await rests();
    expect(eventRequests(after)).toEqual([]);
  }

  expect(signIns()).toHaveLength(1);
  expect(signOuts()).toHaveLength(1);
});

test('[SYNC-592.1] the account page waits for none of these syncs, and no alert shows when they get no answer', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  await openPage();
  holdAnswers();
  const from = mark();

  await tapApple();
  expect(eventRequests(from)).toHaveLength(1);
  expect(eventRequests(from)[0]).toContain(download(brisbane).split('?')[0]);
  expect(pageShows()).toBe('in');
  expect(await unsent()).toEqual([]);
  await signOut();
  expect(pageShows()).toBe('out');
  // Nor is anything written before a sync has downloaded (SYNC-588.1).
  expect(await unsent()).toEqual([]);

  const asked = alertsShown().length;
  await secondsPass(130);
  await rests();
  expect(alertsShown()).toHaveLength(asked);
  expect(pageShows()).toBe('out');
});

test('[SYNC-592.1] syncs when the API says that it took a sign-in whose answer was lost, and not before', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  await openPage();
  apiLosesNextAnswer(signInRequest);
  const from = mark();

  await tapApple();
  expect(linkedTo(await deviceId())).toBeDefined();
  expect(pageShows()).toBe('out');
  expect(eventRequests(from)).toEqual([]);
  await leavePage();
  await openPage();

  expect(pageShows()).toBe('in');
  expectSyncsWithAnUpload(from, [brisbane]);
});

test('[SYNC-592.1] syncs when the API says that it has the phone’s account no more', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  await signIn();
  await leavePage();
  accountIs(await deviceId(), null);
  const from = mark();

  await openPage();

  expect(pageShows()).toBe('out');
  expectSyncsWithAnUpload(from, [brisbane]);
});

test('[SYNC-350.2] [SYNC-351.1] tells the user nothing when the event about a sign-in does not apply, takes it back, and sends a new one', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  const { Taylor } = await members('Brisbane');
  await openPage();
  holdAnswers('POST');
  await tapApple();
  await waitFor(() => expect(apiEventIds(brisbane)).toHaveLength(1));
  const [first] = apiEventIds(brisbane);
  const account = accountOf(Taylor);
  apiReceivedAt(brisbane, first, LATER - HOUR);

  await releaseAnswers();
  await rests();

  expect((await refused()).map(({ id, reason }) => [id, reason])).toEqual([
    [first, 'clock'],
  ]);
  expect(await unapplied()).toEqual([]);
  expect(apiEventIds(brisbane)).toEqual([first, expect.any(String)]);
  expect(await unsent()).toEqual([]);
  expect(accountOf(Taylor)).toEqual(account);
  await expectNotApplied('Brisbane', 0);
});

test.each([
  {
    name: 'the API has the account that the phone has noted',
    before: signIn,
    then: async () => {
      await leavePage();
      const asked = questions().length;
      await openPage();
      expect(questions()).toHaveLength(asked + 1);
      expect(pageShows()).toBe('in');
    },
  },
  {
    name: 'a sign-in is refused',
    before: openPage,
    then: async () => {
      nextSignInIsRefused('in-use');
      await tapApple();
      expect(signIns()).toHaveLength(1);
      expect(pageShows()).toBe('out');
    },
  },
  {
    name: 'the user closes Apple’s sheet',
    before: openPage,
    then: async () => {
      onNextSheet((sheet) => sheet.close());
      await tapApple();
      expect(sheets()).toHaveLength(1);
      expect(pageShows()).toBe('out');
    },
  },
  {
    name: 'the answer to a sign-out is lost',
    before: signIn,
    then: async () => {
      apiLosesNextAnswer(signOutRequest);
      await signOut();
      expect(signOuts()).toHaveLength(1);
      expect(pageShows()).toBe('in');
    },
  },
  {
    name: 'the API fails at a sign-out',
    before: signIn,
    then: async () => {
      apiAnswersNext(signOutRequest, 500, '');
      await signOut();
      expect(signOuts()).toHaveLength(1);
      expect(pageShows()).toBe('in');
    },
  },
])('[SYNC-592.1] starts no sync when $name', async ({ before, then }) => {
  await startSynced();
  await before();
  await rests();
  const from = mark();

  await then();
  await rests();

  expect(eventRequests(from)).toEqual([]);
});

type HostView = ReturnType<typeof screenOf>;

const DANA = 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d';

/** The account that the merged record of this member holds, on the phone or in `data`; undefined without the unit. */
function accountOf(id: string, data = everything()) {
  const records = data.sync_records
    .map((row) => JSON.parse(row) as Record<string, string>)
    .filter((row) => row.type === 'member' && row.id === id);
  expect(records).toHaveLength(1);
  const { units } = JSON.parse(records[0].record) as {
    units: { account?: { value: unknown } };
  };
  return units.account?.value;
}

/** Everything that a screen says, to a person who reads it and to one who hears it. */
const saidOn = (root: HostView) => ({
  lines: linesIn(root),
  buttons: within(root).queryAllByRole('button').map(accessibleName),
});

/** Adds Brisbane's Dinner: Casey pays, split between Blake, Taylor and Casey. */
const addDinner = () =>
  addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });

test.each([
  {
    name: 'the group’s screen',
    open: () => showGroup('Brisbane'),
    root: () => screenOf('Brisbane'),
  },
  {
    name: 'Members',
    open: () => showMembers('Brisbane'),
    root: () => screenOf('Members'),
  },
  {
    name: 'Balances',
    open: async () => {
      await showGroup('Brisbane');
      await openBalances('Brisbane');
    },
    root: () => screenOf('Balances'),
  },
  {
    name: 'the expense list',
    open: () => tapTab('Expenses'),
    root: () => tab('Expenses'),
  },
])(
  '[SYNC-591.1] $name says word for word the same when another phone tells of its member’s sign-in, and of the sign-out',
  async ({ open, root }) => {
    await startSynced();
    await addDinner();
    const brisbane = await groupId('Brisbane');
    const { Casey } = await members('Brisbane');
    await open();
    await rests();
    const said = saidOn(root());
    expect(said.lines.length).toBeGreaterThan(0);

    for (const [index, account] of [
      { code: 'ab'.repeat(32), signedInAtMs: LATER },
      null,
    ].entries()) {
      await receive(
        brisbane,
        changed('member', Casey, at(LATER + 1000 * (index + 1)), { account }),
      );
      await rests();
      expect(saidOn(root())).toEqual(said);
    }

    expect(alertsShown()).toEqual([]);
  },
);

test('[SYNC-16.4] [SYNC-36.4] lists nobody for an account that arrives before the member’s name, and lists the member with their name', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  const account = { code: 'ab'.repeat(32), signedInAtMs: LATER };
  await showMembers('Brisbane');

  await receive(
    brisbane,
    changed('member', DANA, at(LATER + 1000), { account }),
  );
  await rests();
  await expectMembers([YOU, 'Casey', 'Blake', 'Add Member']);
  expect(Object.keys(await members('Brisbane'))).not.toContain('');

  await receive(
    brisbane,
    created('member', DANA, at(LATER), { name: 'Dana', removed: false }),
  );
  await expectMembers([YOU, 'Casey', 'Blake', 'Dana', 'Add Member']);
  expect(accountOf(DANA)).toEqual(account);
});

test('[SYNC-591.1] the group’s screens and the expense list say word for word the same once this phone has signed in, and once it has signed out', async () => {
  await startSynced();
  await addDinner();
  const sayAll = async () => {
    await showGroup('Brisbane');
    const group = saidOn(screenOf('Brisbane'));
    await openMembers('Brisbane');
    const list = saidOn(screenOf('Members'));
    await leaveMembers('Brisbane');
    await tapTab('Expenses');
    return { group, list, expenses: saidOn(tab('Expenses')) };
  };
  const brisbane = await groupId('Brisbane');
  await openPage();
  const before = await sayAll();

  for (const change of [tapApple, signOut]) {
    await tapTab('Settings');
    const from = mark();
    await change();
    await rests();
    expectSyncsWithAnUpload(from, [brisbane]);
    const alerts = alertsShown().length;
    expect(await sayAll()).toEqual(before);
    expect(alertsShown()).toHaveLength(alerts);
  }
});

test('[ACCOUNTS-41.2] signing in, and signing out, changes of a shared ledger’s records the account of the user’s member alone, and of all else on the phone nothing', async () => {
  await startSynced();
  await addDinner();
  await rests();
  const { Taylor } = await members('Brisbane');
  const kept = () => {
    const data = everything();
    // What a sync keeps for itself, and the clock offset that every request can change.
    const own = Object.entries(data).filter(
      ([table]) => !table.startsWith('sync_') && table !== 'device_identity',
    );
    const records = data.sync_records.map((row) => {
      const { type, id, record } = JSON.parse(row) as Record<string, string>;
      const { units } = JSON.parse(record) as {
        units: Record<string, unknown>;
      };
      if (id === Taylor) delete units.account;
      return { type, id, units };
    });
    return { own: Object.fromEntries(own), records };
  };
  await openPage();
  await rests();
  const before = kept();
  expect(before.own.expenses).toHaveLength(1);
  expect(before.records.map(({ type }) => type)).toContain('expense');

  await tapApple();
  await rests();

  expect(accountOf(Taylor)).toEqual({
    code: expect.any(String),
    signedInAtMs: expect.any(Number),
  });
  expect(kept()).toEqual(before);

  await signOut();
  await rests();

  expect(accountOf(Taylor)).toBeNull();
  expect(kept()).toEqual(before);
});

/** The phone's own export file, as Export Data makes it: its rows and its bytes. */
async function exported() {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sync-sign-in-'));
  try {
    const file = await writeExportFile(appDatabase(), directory);
    return { data: localData(file), bytes: fs.readFileSync(file) };
  } finally {
    fs.rmSync(directory, { recursive: true, force: true });
  }
}

test('[BACKUP-132.2] the export file of a phone that is signed in has of it the account of its own member, and nothing else', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  const { Taylor, Casey, Blake } = await members('Brisbane');
  await signIn();
  await rests();

  const file = await exported();

  const { token, nonce } = sheets()[0];
  const { iat } = JSON.parse(
    Buffer.from(token!.split('.')[1], 'base64url').toString(),
  ) as { iat: number };
  expect(accountOf(Taylor, file.data)).toEqual({
    code: createHash('sha256')
      .update(
        JSON.stringify([
          'shared-expense/account-code/v1',
          'apple',
          TAYLORS_APPLE,
          brisbane,
        ]),
      )
      .digest('hex'),
    signedInAtMs: iat * 1000,
  });
  for (const other of [Casey, Blake])
    expect(accountOf(other, file.data)).toBeUndefined();
  const found = (bytes: Buffer) =>
    Object.entries({
      ...secretsOf(token!, nonce),
      sub: TAYLORS_APPLE,
      provider: 'apple',
    })
      .filter(([, secret]) =>
        [
          secret,
          Buffer.from(secret).toString('base64').replace(/=+$/, ''),
          Buffer.from(secret).toString('hex'),
        ].some((writing) => bytes.includes(writing)),
      )
      .map(([name]) => name);
  expect(found(Buffer.from(token!))).toContain('sub');
  expect(found(file.bytes)).toEqual([]);
});
