import { randomBytes, randomUUID } from 'node:crypto';
import { ActionSheetIOS, Alert } from 'react-native';
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { listGroups, renameGroup, setGroupArchived } from '../../src/groups';
import { readDeviceIdentity, sendApiRequest } from '../../src/sharing';
import { applySeed } from '../../src/shell/e2e-seed';
import type { Database } from '../../src/storage';
import { makeReadOnlyCopy, saveGroupKey, shareGroup } from '../../src/sync';
import {
  REPLACE,
  alertsShown,
  allowWrites,
  beforeTransaction,
  chooseFile,
  close,
  dataIn,
  dataRow,
  exportData,
  exportFrom,
  failWrites,
  importFile,
  inTheApp,
  lastAlertButtons,
  nextAlert,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  temporaryFiles,
  type Phone,
} from './backup-app';
import {
  chooseForMember,
  membersButton,
  openGroup,
  openMembers,
} from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import {
  API,
  T,
  apiAnswersNext,
  failSecureStoreReads,
  mistakes,
  received,
  removeSecureStoreEntry,
  removeWorld,
  resetWorld,
  roomsAre,
  secureStoreEntries,
  settled,
  type Received,
} from './sharing-app';
import { startDecisionApi } from './sharing-decision-app';
import {
  closeInvite,
  isCreateGroup,
  keepAnswersBack,
  startInviteApi,
} from './sharing-invite-app';
import { forgetLinks } from './sharing-invite-link-app';
import {
  BRISBANE_ID,
  BRISBANE_LINK,
  CODE_A,
  WAITING,
  brisbaneInvites,
  joinLines,
  openLink,
  send as sendRequest,
} from './sharing-join-app';
import { closeJoin, memberApproves } from './sharing-outcome-app';
import { apiTakesPushTokens, resetPush } from './sharing-push-app';
import { LEAVE, LEAVE_GROUP, startRemovalApi } from './sharing-removal-app';
import {
  COFFEE,
  copyOn,
  danasPhone,
  onPhone,
  roomMistakes,
  startNewPhone,
  startTransferApi,
  unsentOn,
  until,
} from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { selectedTab, tapTab } from './shell-tabs-app';
import { created, showMembers } from './sync-app';
import {
  REQUESTS,
  attemptsOn,
  attemptsSoFar,
  comesToRest,
  roomTells,
} from './sync-doorbell-app';
import {
  OTHER_DEVICE,
  groupKeyIs,
  otherPhoneUploads,
  startEventApi,
} from './sync-screens-app';

// Runs on iOS. What the whole app shows when a group has become a shared ledger of the
// phone since the export file was picked (BACKUP-115.1), and what a stopped import leaves
// alone. The phone is Dana's, in the shared ledger Osaka, and the group it joins by a link
// is Brisbane of the invite tests. Two phones and the real API are in
// backup-late-join-api.test.ts.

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

// Notifications are not allowed, so that no test is asked about them by the way.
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
  roomsAre('open');
  resetPush({ permission: 'denied' });
  apiTakesPushTokens();
  forgetLinks();
  process.env.EXPO_PUBLIC_API_URL = API;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  const wrong = [...mistakes(), ...roomMistakes()];
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const leaveFirst = (group: string) => [
  'Leave Shared Groups First',
  `This phone is still a member of ${group}, and this file would remove that group from it. Leave the group first, then import the file again.`,
];

const TEA = { title: 'Tea', amount: '3', date: '2026-11-18' };
const withCasey = (name: string) => ({ name, members: ['Casey'] });

/**
 * Dana's phone, with the groups `own` besides Osaka, which are not shared. It has
 * exported its data; the expense Tea and the groups `since`, not shared either, came
 * after that, so the file has none of them. The app is open on Settings.
 */
async function danaHasExported({
  own = [] as string[],
  since = [] as string[],
} = {}) {
  const dana = await danasPhone({
    shared: { Osaka: ['Taylor', 'Casey'] },
    seed: { expenses: [COFFEE], groups: own.map(withCasey) },
  });
  const { file } = await exportFrom(dana.phone);
  await onPhone(dana.phone, (database) =>
    applySeed(database, dana.identity, {
      expenses: [TEA],
      groups: since.map(withCasey),
    }),
  );
  const app = await startOn(dana.phone);
  await comesToRest();
  return { ...dana, osaka: dana.groups.Osaka, app, file };
}

/** A field of every row of a table on the phone, sorted. */
const field = (phone: Phone, table: string, name: string) =>
  dataIn(phone.database)
    [table].map((row) => (JSON.parse(row) as Record<string, unknown>)[name])
    .sort();
const expensesOn = (phone: Phone) => field(phone, 'expenses', 'title');
const groupsOn = (phone: Phone) => field(phone, 'groups', 'name');

/** Changes the phone's data while the app is open, as the app would. */
const inApp = (work: (database: Database) => Promise<unknown>) =>
  settled(inTheApp(work));

const aKey = () => new Uint8Array(randomBytes(32));
const idOf = async (database: Database, name: string) =>
  (await listGroups(database)).find((group) => group.name === name)!.id;

/**
 * The phone's own group `name` becomes a shared ledger, as getting its first invite ready
 * makes it (SHARING-92.1): it is on the API, and the phone has its key.
 */
async function shares(database: Database, name: string) {
  const groupId = await idOf(database, name);
  await sendApiRequest(database, {
    apiUrl: API,
    method: 'PUT',
    path: `/groups/${groupId}`,
  });
  const identity = await readDeviceIdentity(database);
  if (identity.status === 'none') throw new Error('No device identity');
  await shareGroup(database, { groupId, device: identity.deviceId });
  await saveGroupKey(database, { groupId, epoch: 1, key: aKey() });
}

/** The groups that the phone is in: its shared ledgers that are no read-only copies, sorted. */
const isIn = (phone: Phone) =>
  onPhone(
    phone,
    async (database) =>
      (
        await database.all<{ name: string }>(
          `SELECT g.name FROM groups g JOIN sync_groups s ON s.groupId = g.id
           WHERE s.readOnly IS NULL ORDER BY g.name`,
        )
      ).map(({ name }) => name),
    true,
  );

/** The group's key is rotated to key epoch 2: the phone has that key, and the one before it. */
const rotates = (database: Database, groupId: string) =>
  saveGroupKey(database, { groupId, epoch: 2, key: aKey() });

/**
 * The phone is in the group again after it left: at key epoch 2, and without the key of
 * key epoch 1, which went when the group became a read-only copy.
 */
async function isBackIn(database: Database, groupId: string) {
  await rotates(database, groupId);
  removeSecureStoreEntry(`group-key.${groupId}.1`);
}

/** Picks the file for Import Data, and leaves the question open that the app then asks. */
async function picks(file: string) {
  const before = alertsShown().length;
  await chooseFile(file);
  expect((await nextAlert(before + 1))[0]).toBe(REPLACE);
}

/** Taps "Replace"; resolves with the one alert that shows then, when the import stops. */
async function stops() {
  const before = alertsShown().length;
  await pressAlertButton('Replace');
  const alert = await nextAlert(before + 1);
  await comesToRest();
  expect(alertsShown()).toHaveLength(before + 1);
  expect(lastAlertButtons().map(([text]) => text)).toEqual(['OK']);
  return alert;
}

/**
 * Asks to join Brisbane with its link, and goes back to Settings. From then on the API has
 * the invites, and no events for the groups that it had before.
 */
async function asksToJoin() {
  startInviteApi();
  brisbaneInvites();
  await openLink(BRISBANE_LINK);
  await sendRequest();
  await waitFor(() => expect(joinLines()[0]).toBe(WAITING));
  await closeJoin();
  await tapTab('Settings');
}

type Sent = Pick<Received, 'method' | 'path'>;
const gets = (paths: RegExp) => (request: Sent) =>
  request.method === 'GET' && paths.test(request.path);
const asksForSnapshot = gets(/^\/groups\/[^/]+\/snapshot$/);
const downloadsSnapshot = gets(/^\/groups\/[^/]+\/snapshots\//);
const isLeave = ({ method, path }: Sent) =>
  method === 'POST' && path === `/groups/${BRISBANE_ID}/leave`;

/** Resolves once the app has sent a request that `which` picks; the API keeps the answer back until the function this resolves with is called. */
async function waitsFor(
  which: (request: Sent) => boolean,
  starts: () => Promise<unknown>,
) {
  const from = received().length;
  const answers = keepAnswersBack(which);
  await starts();
  await until(() => received().slice(from).some(which), 'the request');
  return async () => {
    await answers();
    await comesToRest();
  };
}

/** A member approves Dana's request, and the phone joins, up to a request that waitsFor holds. */
const startsToJoin = (held: (request: Sent) => boolean) =>
  waitsFor(held, async () => {
    memberApproves();
    await roomTells(CODE_A, REQUESTS);
  });

test('[BACKUP-115.1] [BACKUP-13.5] says to leave the group that the phone joined while the confirmation was open, and changes nothing; once the phone has left it, the same file is imported', async () => {
  const { app, phone, device, osaka, file } = await danaHasExported();
  await asksToJoin();
  const files = temporaryFiles(phone);
  const joins = await startsToJoin(downloadsSnapshot);
  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Dana Lin');
  await picks(file);
  await joins();
  expect(await isIn(phone)).toEqual(['Brisbane', 'Osaka']);
  const onThePhone = () => ({
    data: dataIn(phone.database),
    keys: secureStoreEntries(),
  });
  const before = onThePhone();
  const attempts = attemptsSoFar();

  const alert = await stops();

  expect(alert).toEqual(leaveFirst('Brisbane'));
  expect(onThePhone()).toEqual(before);
  expect(temporaryFiles(phone)).toEqual(files);
  // The Settings root is the one that was there: it still has what was typed into it.
  expect(app.getPathname()).toBe('/settings');
  expect(screen.getByLabelText('Your name').props.value).toBe('Dana Lin');
  for (const row of ['Export Data', 'Import Data'] as const)
    expect(dataRow(row)).toBeEnabled();
  expect(attemptsSoFar()).toBe(attempts);
  for (const group of [osaka, BRISBANE_ID])
    expect(attemptsOn(group).at(-1)?.state).toBe('open');

  // The file picked again meets the same alert, before any question.
  const shown = alertsShown().length;
  await chooseFile(file);
  expect(await nextAlert(shown + 1)).toEqual(alert);

  await fireEvent.changeText(screen.getByLabelText('Your name'), 'Dana');
  await tapTab('Groups');
  await openGroup('Brisbane');
  await openMembers('Brisbane');
  await chooseForMember('Dana (You)', LEAVE_GROUP);
  apiAnswersNext(isLeave, 200, JSON.stringify({ deviceId: device }));
  await pressAlertButton(LEAVE);
  await waitFor(async () =>
    expect(await copyOn(phone, BRISBANE_ID)).toMatchObject({ reason: 'left' }),
  );
  await tapTab('Settings');
  await importFile(file);

  expect(expensesOn(phone)).toEqual(['Coffee']);
  expect(groupsOn(phone)).toEqual(['Osaka']);
  expect(await isIn(phone)).toEqual(['Osaka']);
});

test.each<
  [string, string, (database: Database, groupId: string) => Promise<unknown>]
>([
  [
    'becomes a shared ledger',
    'Tokyo',
    (database: Database) => shares(database, 'Tokyo'),
  ],
  ['the phone is back in with a later key', 'Osaka', isBackIn],
])(
  '[BACKUP-115.1] stops for a group that %s once "Replace" is tapped, up to the moment the data is replaced',
  async (_, group, happens) => {
    let stopped = 0;
    // Just before each transaction that the app runs until its data is replaced: it may
    // look at its shared ledgers in one, and replace the data in a later one.
    for (let position = 1, replaced = false; !replaced; position += 1) {
      const { app, phone, file } = await danaHasExported({ own: ['Tokyo'] });
      await picks(file);
      const reached = beforeTransaction(position, async (database) => {
        const [tea] = await database.all(
          "SELECT 1 FROM expenses WHERE title = 'Tea'",
        );
        replaced = !tea;
        if (!replaced) await happens(database, await idOf(database, group));
      });
      const before = alertsShown().length;
      await pressAlertButton('Replace');
      await comesToRest();
      replaced ||= !reached();
      if (!replaced) {
        expect(alertsShown().slice(before)).toEqual([leaveFirst(group)]);
        expect(expensesOn(phone)).toEqual(['Coffee', 'Tea']);
        expect(await isIn(phone)).toContain(group);
        stopped += 1;
      }
      await close(app);
    }
    expect(stopped).toBeGreaterThan(0);
  },
);

test.each([
  ['has as a group of its own', { own: ['Tokyo'] }],
  ['does not have', { since: ['Tokyo'] }],
])(
  '[BACKUP-115.1] stops for a group that the export file %s, when its first invite gets ready while the confirmation is open',
  async (_, groups) => {
    const { phone, file } = await danaHasExported(groups);
    startInviteApi();
    await tapTab('Groups');
    await showMembers('Tokyo');
    const inviteIsReady = await waitsFor(isCreateGroup, async () => {
      await fireEvent.press(membersButton('Invite with Link'));
    });
    await closeInvite();
    await tapTab('Settings');
    await picks(file);
    await inviteIsReady();
    expect(await isIn(phone)).toEqual(['Osaka', 'Tokyo']);
    const before = dataIn(phone.database);

    expect(await stops()).toEqual(leaveFirst('Tokyo'));

    expect(dataIn(phone.database)).toEqual(before);
  },
);

test('[BACKUP-115.1] stops for a group that the phone is back in with a later key, and without the one it had when it exported', async () => {
  const { osaka, file } = await danaHasExported();
  await picks(file);
  await inApp((database) => isBackIn(database, osaka));

  expect(await stops()).toEqual(leaveFirst('Osaka'));
});

test('[BACKUP-115.1] stops for a group that is a read-only copy in the export file, and is shared again with the device ID and at the key epoch of that copy', async () => {
  // In this file Tokyo is a group of the phone's own.
  const { phone, file: earlier } = await danaHasExported({ own: ['Tokyo'] });
  await inApp(async (database) => {
    await shares(database, 'Tokyo');
    const tokyo = await idOf(database, 'Tokyo');
    await makeReadOnlyCopy(database, tokyo, 'left');
    removeSecureStoreEntry(`group-key.${tokyo}.1`);
  });
  const { copy: file } = await exportData();
  await importFile(earlier);
  await tapTab('Settings');
  await picks(file);
  await inApp((database) => shares(database, 'Tokyo'));
  expect(await isIn(phone)).toEqual(['Osaka', 'Tokyo']);
  const before = dataIn(phone.database);

  expect(await stops()).toEqual(leaveFirst('Tokyo'));

  expect(dataIn(phone.database)).toEqual(before);
});

test('[BACKUP-115.1] stops for a group that the export file does not have, and names no other, when the secure store cannot be read', async () => {
  const { phone, osaka, file } = await danaHasExported({ since: ['Tokyo'] });
  await picks(file);
  await inApp(async (database) => {
    await isBackIn(database, osaka);
    await shares(database, 'Tokyo');
    failSecureStoreReads();
  });
  expect(await isIn(phone)).toEqual(['Osaka', 'Tokyo']);
  const before = dataIn(phone.database);

  expect(await stops()).toEqual(leaveFirst('Tokyo'));

  expect(dataIn(phone.database)).toEqual(before);
});

test('[BACKUP-115.1] names every group, as it is called when "Replace" is tapped, in the order the phone created them, an archived one too', async () => {
  const { file } = await danaHasExported({ own: ['Kobe', 'Kyoto', 'Nara'] });
  await picks(file);
  await inApp(async (database) => {
    await shares(database, 'Nara');
    await shares(database, 'Kobe');
    await renameGroup(database, await idOf(database, 'Kobe'), 'Sakai');
    await setGroupArchived(database, await idOf(database, 'Nara'), true);
  });

  expect(await stops()).toEqual([
    'Leave Shared Groups First',
    'This phone is still a member of Sakai and Nara, and this file would remove those groups from it. Leave them first, then import the file again.',
  ]);
});

test('[BACKUP-115.1] says to leave the group, not that the import failed, when the phone cannot write anything either', async () => {
  const { file } = await danaHasExported({ own: ['Tokyo'] });
  await picks(file);
  await inApp((database) => shares(database, 'Tokyo'));
  failWrites();

  const alert = await stops();

  allowWrites();
  expect(alert).toEqual(leaveFirst('Tokyo'));
});

test('[BACKUP-115.1] ends no sync that waits for an answer: it goes on once the answer comes, on the same connections', async () => {
  const { phone, osaka, keys, file } = await danaHasExported({
    own: ['Tokyo'],
  });
  groupKeyIs(osaka, keys[osaka]);
  otherPhoneUploads(
    osaka,
    created(
      'member',
      randomUUID(),
      { ms: T - 30_000, counter: 0, device: OTHER_DEVICE },
      { name: 'Evan', removed: false },
    ),
  );
  // The one sync that the new name starts: no other follows it, which would hide its end.
  const syncGoesOn = await waitsFor(
    gets(new RegExp(`^/groups/${osaka}/events`)),
    () => inApp((database) => renameGroup(database, osaka, 'Sakai')),
  );
  await picks(file);
  await inApp((database) => shares(database, 'Tokyo'));
  const connections = attemptsOn(osaka).length;
  expect(await stops()).toEqual(leaveFirst('Tokyo'));
  const shown = alertsShown().length;

  await syncGoesOn();

  // The change that another phone made is here, and the one that this phone made is there.
  expect(field(phone, 'group_members', 'name')).toContain('Evan');
  expect(
    (await unsentOn(phone)).filter(({ groupId }) => groupId === osaka),
  ).toEqual([]);
  expect(attemptsOn(osaka)).toHaveLength(connections);
  expect(attemptsOn(osaka).at(-1)!.state).toBe('open');
  expect(alertsShown()).toHaveLength(shown);
});

test('[BACKUP-115.1] ends no joining of another group that waits for an answer: the phone joins it once the answer comes', async () => {
  const { phone, file } = await danaHasExported({ own: ['Tokyo'] });
  await asksToJoin();
  const joins = await startsToJoin(asksForSnapshot);
  await picks(file);
  await inApp((database) => shares(database, 'Tokyo'));
  expect(await stops()).toEqual(leaveFirst('Tokyo'));
  const shown = alertsShown().length;

  await joins();

  expect(await isIn(phone)).toEqual(['Brisbane', 'Osaka', 'Tokyo']);
  expect(alertsShown()).toHaveLength(shown);
});

test('[BACKUP-115.1] [SHARING-520.1] holds back no alert that comes after it, such as that of a group which an earlier import kept the phone from joining', async () => {
  const { phone } = await startNewPhone({
    name: 'Dana',
    groups: [withCasey('Tokyo')],
  });
  // From before the phone had a device identity, which asking to join makes: once this is
  // imported the phone cannot join by that request.
  const { copy: file } = await exportData();
  await asksToJoin();
  const joiningEnds = await startsToJoin(downloadsSnapshot);
  await importFile(file);
  await tapTab('Settings');
  await picks(file);
  await inApp((database) => shares(database, 'Tokyo'));
  expect(await isIn(phone)).toEqual(['Tokyo']);
  expect(await stops()).toEqual(leaveFirst('Tokyo'));
  const shown = alertsShown().length;

  await joiningEnds();

  expect(alertsShown().slice(shown)).toEqual([
    [
      'Unable to Join Group',
      'The data on this phone was replaced before this phone finished joining Brisbane. To join, open the invite link again.',
    ],
  ]);
});

test.each<[string, (database: Database, osaka: string) => Promise<unknown>]>([
  ['nothing changes', async () => undefined],
  ["Osaka's group key is rotated, and the phone has both keys", rotates],
  [
    'the phone is back in Osaka with a later key, and has no group key of it any more',
    async (database, osaka) => {
      await isBackIn(database, osaka);
      removeSecureStoreEntry(`group-key.${osaka}.2`);
    },
  ],
  [
    'the phone leaves Osaka',
    (database, osaka) => makeReadOnlyCopy(database, osaka, 'left'),
  ],
  [
    'the phone gets a read-only copy that the export file does not have',
    async (database) => {
      await shares(database, 'Tokyo');
      await makeReadOnlyCopy(database, await idOf(database, 'Tokyo'), 'left');
    },
  ],
  [
    'the phone is back in Osaka with a later key, and the secure store cannot be read any more',
    async (database, osaka) => {
      await isBackIn(database, osaka);
      failSecureStoreReads();
    },
  ],
])(
  '[BACKUP-115.1] [BACKUP-13.5] replaces the data when "Replace" is tapped, if %s while the confirmation is open',
  async (_, happens) => {
    const { phone, osaka, file } = await danaHasExported({ since: ['Tokyo'] });
    await picks(file);
    await inApp((database) => happens(database, osaka));
    const before = alertsShown().length;

    await pressAlertButton('Replace');

    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await comesToRest();
    expect(alertsShown()).toHaveLength(before);
    expect(expensesOn(phone)).toEqual(['Coffee']);
    expect(groupsOn(phone)).toEqual(['Osaka']);
    expect(await isIn(phone)).toEqual(['Osaka']);
  },
);
