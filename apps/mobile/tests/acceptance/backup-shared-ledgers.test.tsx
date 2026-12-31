import * as fs from 'node:fs';
import { randomBytes, randomUUID } from 'node:crypto';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import { encrypt } from '@shared-expense/domain/crypto';
import * as api from '../../src/sharing/api-request';
import * as keys from '../../src/sharing/group-key';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { openCategories } from './categories-icon-app';
import { deleteCategory } from '../../src/categories/repository';
import { listCategories, updateCategory } from '../../src/categories';
import {
  listFormerMembers,
  listGroups,
  renameGroup,
  renameGroupMember,
  type Group,
} from '../../src/groups';
import { listExpenses } from '../../src/ledger/expenses';
import type { LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listRefusedSyncEvents,
  listUnsentSyncEvents,
  makeReadOnlyCopy,
  readOnlyCopyOf,
  shareGroup,
  takeSnapshot,
} from '../../src/sync';
import {
  CANNOT_USE_FILE,
  answerPicker,
  openPicker,
  lastAlertButtons,
  REPLACE,
  alertsShown,
  chooseFile,
  close,
  dataIn,
  edited,
  exportFrom,
  fileWith,
  fromBeforeSeenDeletions,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  replaceMessage,
  resetPhones,
  startOn,
  taylorsExport,
  writeData,
  writeSamsData,
  type Data,
  type Phone,
} from './backup-app';
import { resetPhone, setAppLanguage } from './ledger-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import {
  ACCOUNTS,
  MINUTE,
  OTHER,
  PHONE,
  at,
  changed,
  created,
  lastEventIsOfAnAccount,
  relayed,
} from './sync-app';
import { openGroup } from './group-details-app';
import {
  DELETED_EXPENSES,
  deletedCounts,
  groupMenuBadged,
  groupMenuTitles,
  expectDeleted,
  openDeletedExpenses,
} from './ledger-trash-app';
import { tapTab } from './shell-tabs-app';

// Export and import on phones that have shared ledgers (ADR-0025). Each test starts the
// whole app on phones of its own, as backup-import.test.tsx does, and exports and imports
// with Export Data and Import Data. While the app is closed, the tests stand in for the
// phone's sync and its first Invite through the sync capability's own functions, as
// sync-app does: they make a group a shared ledger, hand the phone events another phone
// wrote, and read the events it has not uploaded and the ones it did not apply. They
// change a group's name through the groups capability, as Rename Group does.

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

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');
const HOUR = 60 * MINUTE;
const iso = (ms: number) => new Date(ms).toISOString();

/** Lunch, an expense another phone adds; Taxi, one it adds with an empty title; Dana, a member this phone never gets. */
const LUNCH = 'b0000000-0000-4000-8000-000000000001';
const TAXI = 'b0000000-0000-4000-8000-000000000002';
const DANA = 'd0000000-0000-4000-8000-00000000000d';

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

// The phone while the app is closed

/** Does `work` on the phone's data while the app is closed, with the phone's clock at `ms`. */
async function onPhone<R>(
  on: Phone,
  ms: number,
  work: (database: Database, identity: LocalIdentity) => Promise<R>,
): Promise<R> {
  jest.useFakeTimers();
  jest.setSystemTime(ms);
  let result: R | undefined;
  await writeData(on, {}, async (database, identity) => {
    result = await work(database, identity);
  });
  return result as R;
}

/** Reads the phone's data without the app. */
async function read<R>(on: Phone, query: (database: Database) => Promise<R>) {
  const database = openNodeDatabase(on.database, { readOnly: true });
  try {
    return await query(database);
  } finally {
    await database.close();
  }
}

async function groupNamed(database: Database, name: string): Promise<Group> {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === name,
  );
  if (group === undefined) throw new Error(`No group named ${name}`);
  return group;
}

const memberOf = (group: Group, name: string) =>
  group.members.find((member) => member.name === name)!.id;

const unsentOn = (on: Phone) => read(on, listUnsentSyncEvents);
const refusedOn = (on: Phone) => read(on, listRefusedSyncEvents);

/** Renames the group named `from`, and returns the events the phone has not uploaded, in order. */
const renameOn = (on: Phone, ms: number, from: string, to: string) =>
  onPhone(on, ms, async (database) => {
    await renameGroup(database, (await groupNamed(database, from)).id, to);
    return listUnsentSyncEvents(database);
  });

/** The group is a read-only copy on the phone from now on, as after the phone left it. */
const becomesACopy = (on: Phone, group: string, ms = T + MINUTE) =>
  onPhone(on, ms, async (database) =>
    makeReadOnlyCopy(database, (await groupNamed(database, group)).id, 'left'),
  );

/** What makes the group a read-only copy on the phone, if it is one. */
const copyOn = (on: Phone, group: string) =>
  read(on, async (database) =>
    readOnlyCopyOf(database, (await groupNamed(database, group)).id),
  );

/** A phone of Sam's with these groups, the `shared` ones shared ledgers since T under the device `phone-s`. */
async function writeSamsGroups(on: Phone, groups: string[], shared = groups) {
  jest.useFakeTimers();
  jest.setSystemTime(T);
  await writeData(
    on,
    { name: 'Sam', groups: groups.map((name) => ({ name })) },
    async (database) => {
      for (const name of shared) {
        const { id } = await groupNamed(database, name);
        await shareGroup(database, { groupId: id, device: 'phone-s' });
      }
    },
  );
}

/**
 * Starts the app on the phone and picks `file` with Import Data: the alert the app
 * answers with, and its message as written, apart from the space before AM or PM.
 */
async function chooseOn(on: Phone, file: string, ms = T + 4 * MINUTE) {
  const app = await startOn(on, { now: iso(ms) });
  const before = alertsShown().length;
  await chooseFile(file);
  const alert = await nextAlert(before + 1);
  const written = (
    jest.mocked(Alert.alert).mock.calls.at(-1)?.[1] ?? ''
  ).replace(/[\u202f\u00a0]/g, ' ');
  await close(app);
  return { alert, written };
}

const LEAVE_FIRST = 'Leave Shared Groups First';
const leaveFirst = (...groups: string[]) =>
  groups.length === 1
    ? `This phone is still a member of ${groups[0]}, and this file would remove that group from it. Leave the group first, then import the file again.`
    : `This phone is still a member of ${groups.slice(0, -1).join(', ')} and ${groups.at(-1)}, and this file would remove those groups from it. Leave them first, then import the file again.`;

/** What the confirmation adds about changes an import would lose. */
const lost = (count: number) =>
  count === 1
    ? "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again."
    : `${count} changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.`;

/**
 * Taylor's phone, device `phone-a`: Brisbane with Casey and Blake, which becomes a
 * shared ledger at T, and Tokyo, which does not.
 */
async function writeSharedBrisbane(on: Phone) {
  jest.useFakeTimers();
  jest.setSystemTime(T);
  await writeData(
    on,
    {
      name: 'Taylor',
      groups: [
        { name: 'Brisbane', members: ['Casey', 'Blake'] },
        { name: 'Tokyo' },
      ],
    },
    async (database) => {
      const { id } = await groupNamed(database, 'Brisbane');
      await shareGroup(database, { groupId: id, device: PHONE });
    },
  );
}

/**
 * Lunch for 30.00 in Brisbane as another phone adds it: Casey pays and Taylor and
 * Casey share it, unless `payer` and `sharer` name someone else in Casey's place.
 * `group` is what Brisbane is called by then.
 */
async function lunchUnits(
  database: Database,
  {
    payer,
    sharer,
    group = 'Brisbane',
  }: { payer?: string; sharer?: string; group?: string } = {},
) {
  const brisbane = await groupNamed(database, group);
  const casey = memberOf(brisbane, 'Casey');
  const food = (await listCategories(database, brisbane.id)).find(
    (category) => category.name === 'Food & Dining',
  )!;
  return {
    title: 'Lunch',
    date: '2026-11-18',
    note: null,
    category: { id: food.id, name: food.name, color: food.color },
    money: {
      amountMinor: 3000,
      currency: 'USD',
      payments: [{ participant: payer ?? casey, amountMinor: 3000 }],
      shares: [
        { participant: memberOf(brisbane, 'Taylor'), amountMinor: 1500 },
        { participant: sharer ?? casey, amountMinor: 1500 },
      ],
    },
    trashed: false,
  };
}

/** Hands the phone these events for Brisbane, in this order, in one go. */
const receiveOn = (
  on: Phone,
  ms: number,
  events: (database: Database) => Promise<ReturnType<typeof relayed>[]>,
) =>
  onPhone(on, ms, async (database) => {
    const { id } = await groupNamed(database, 'Brisbane');
    await applySyncEvents(database, id, await events(database));
  });

/** Lunch as stored on the phone, with who paid and who shares it. */
const lunchOn = (on: Phone) =>
  read(on, async (database) =>
    (await listExpenses(database)).find((expense) => expense.id === LUNCH),
  );

/** `data` without the one row an import does not copy: the latest stamp the phone has seen (BACKUP-27.2). */
function exceptLatestStamp(data: Data): Data {
  const rest = { ...data };
  delete rest.sync_clock;
  return rest;
}

/** Starts the app on the phone, imports `file` with Import Data, and closes the app. */
async function importOn(on: Phone, file: string, ms = T + 2 * MINUTE) {
  const app = await startOn(on, { now: iso(ms) });
  await importFile(file);
  await close(app);
}

// A shared ledger's expense paid and shared by someone who is no member (#190)

/**
 * Taylor's phone after it applied two events of another phone: Dana's first event,
 * stamped an hour after it was received and so refused (SYNC-9.1), and Lunch, which
 * Dana pays and shares with Taylor, applied all the same (SYNC-31.2). Exported at
 * 14:34.
 */
async function exportNamingSomeoneWhoIsNoMember() {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await receiveOn(taylors, T + MINUTE, async (database) => [
    relayed(
      created('member', DANA, at(T + HOUR + MINUTE), {
        name: 'Dana',
        removed: false,
      }),
      { receivedAtMs: T + MINUTE },
    ),
    relayed(
      created(
        'expense',
        LUNCH,
        at(T + MINUTE, 1),
        await lunchUnits(database, { payer: DANA, sharer: DANA }),
      ),
    ),
  ]);
  const exported = await exportFrom(taylors, iso(T + 2 * MINUTE));
  return { taylors, ...exported };
}

/** Lunch is paid by Dana and shared by Taylor and Dana, and Dana is no member or former member of Brisbane. */
async function expectLunchNamesSomeoneWhoIsNoMember(on: Phone) {
  const brisbane = await read(on, (database) =>
    groupNamed(database, 'Brisbane'),
  );
  const former = await read(on, (database) =>
    listFormerMembers(database, brisbane.id),
  );
  expect(
    [...brisbane.members, ...former].map((member) => member.id),
  ).not.toContain(DANA);
  expect(await lunchOn(on)).toMatchObject({
    spaceId: brisbane.id,
    payments: [{ participant: DANA, amountMinor: 3000 }],
    shares: [
      { participant: memberOf(brisbane, 'Taylor'), amountMinor: 1500 },
      { participant: DANA, amountMinor: 1500 },
    ],
  });
}

const EXPORTED_AT_1434 = replaceMessage(
  'Nov 18, 2026 at 2:34 PM',
  '2 groups',
  '1 expense',
);

/** Taylor's phone with Brisbane a shared ledger, whose Lunch another phone added and then moved to the trash. */
async function taylorsWithLunchDeletedElsewhere() {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await receiveOn(taylors, T + MINUTE, async (database) => [
    relayed(
      created('expense', LUNCH, at(T + MINUTE), await lunchUnits(database)),
    ),
    relayed(changed('expense', LUNCH, at(T + MINUTE, 1), { trashed: true })),
  ]);
  return taylors;
}

/** Opens Brisbane on the Groups tab: no dot on Group actions and no count on its Deleted Expenses, which lists Lunch. */
async function expectLunchSeen() {
  await tapTab('Groups');
  await openGroup('Brisbane');
  await waitFor(() =>
    expect(groupMenuTitles('Brisbane')).toContain(DELETED_EXPENSES),
  );
  expect(deletedCounts('Brisbane')).toEqual([]);
  expect(groupMenuBadged('Brisbane')).toBe(false);
  await openDeletedExpenses('Brisbane');
  await expectDeleted(['Lunch']);
}

test('[GROUPS-175.3] counts as seen every expense in the trash of a file exported before the app kept what it has seen, and lists it on Deleted Expenses', async () => {
  const taylors = await taylorsWithLunchDeletedElsewhere();
  const { file } = await exportFrom(taylors, iso(T + 2 * MINUTE));
  await startOn(phone);

  await importFile(
    await fromBeforeSeenDeletions(
      fileWith('older.sqlite', fs.readFileSync(file)),
    ),
  );

  await expectLunchSeen();
});

test('[GROUPS-175.3] counts as seen every expense in the trash when the phone itself upgrades to the version that keeps what it has seen', async () => {
  const taylors = await taylorsWithLunchDeletedElsewhere();
  const older = await fromBeforeSeenDeletions(
    fileWith('phone.sqlite', fs.readFileSync(taylors.database)),
  );
  fs.copyFileSync(older, phone.database);

  await startOn(phone, { url: '/' });

  await expectLunchSeen();
});

test('[BACKUP-16.8] imports, on the phone that exported it, the file of a phone that applied a shared ledger expense paid and shared by someone who is no member', async () => {
  const { taylors, file, data } = await exportNamingSomeoneWhoIsNoMember();
  expect(await refusedOn(taylors)).toMatchObject([
    { id: expect.any(String), device: OTHER, reason: 'clock' },
  ]);
  await expectLunchNamesSomeoneWhoIsNoMember(taylors);

  await importOn(taylors, file);

  expect(alertsShown()).toEqual([[REPLACE, EXPORTED_AT_1434]]);
  expect(dataIn(taylors.database)).toEqual(data);
  await expectLunchNamesSomeoneWhoIsNoMember(taylors);
});

test('[BACKUP-16.8] imports that file on a new phone, with the expense still paid and shared by someone who is no member', async () => {
  const { file, data } = await exportNamingSomeoneWhoIsNoMember();

  await importOn(phone, file);

  expect(alertsShown()).toEqual([[REPLACE, EXPORTED_AT_1434]]);
  expect(dataIn(phone.database)).toEqual(data);
  await expectLunchNamesSomeoneWhoIsNoMember(phone);
});

test("[BACKUP-16.8] asks to replace for a file edited so that a shared ledger's expense is paid by someone who is no member", async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await receiveOn(taylors, T + MINUTE, async (database) => [
    relayed(
      created('expense', LUNCH, at(T + MINUTE), await lunchUnits(database)),
    ),
  ]);
  const { file } = await exportFrom(taylors, iso(T + 2 * MINUTE));
  await startOn(phone);

  await chooseFile(
    edited(
      file,
      `UPDATE expense_payments SET participant = 'stranger' WHERE expenseId = '${LUNCH}'`,
    ),
  );

  expect((await nextAlert(1))[0]).toBe(REPLACE);
});

/** Edits to that file that break another rule in the shared ledger's expense. */
const STILL_AGAINST_THE_RULES: [string, string][] = [
  [
    'shares that add up to less than the amount',
    `UPDATE expense_shares SET amountMinor = 1400 WHERE expenseId = '${LUNCH}' AND participant = '${DANA}'`,
  ],
  [
    'a payment larger than the amount',
    `UPDATE expense_payments SET amountMinor = 3001 WHERE expenseId = '${LUNCH}'`,
  ],
  [
    'a currency that is not supported',
    `UPDATE expenses SET currency = 'XYZ' WHERE id = '${LUNCH}'`,
  ],
  [
    'a date that does not exist',
    `UPDATE expenses SET date = '2025-02-30' WHERE id = '${LUNCH}'`,
  ],
];

test.each(STILL_AGAINST_THE_RULES)(
  "[BACKUP-16.8] writes nothing and says the file cannot be used for a shared ledger's expense with %s",
  async (_what, sql) => {
    const { file } = await exportNamingSomeoneWhoIsNoMember();
    await writeSamsData(phone);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

/** Edits that name someone who is no member outside the file's shared ledger. */
const OUTSIDE_THE_SHARED_LEDGER: [string, string][] = [
  [
    'an expense of a group that is not a shared ledger paid by someone who is not a member of it',
    "UPDATE expense_payments SET participant = 'stranger' WHERE expenseId = (SELECT id FROM expenses WHERE title = 'Sushi')",
  ],
  [
    'an expense of a group that is not a shared ledger shared by a member of the shared ledger',
    "UPDATE expense_shares SET participant = (SELECT id FROM group_members WHERE name = 'Casey') WHERE expenseId = (SELECT id FROM expenses WHERE title = 'Sushi')",
  ],
  [
    'a personal expense shared by someone who is not the personal participant',
    "UPDATE expense_shares SET participant = 'stranger' WHERE expenseId = (SELECT id FROM expenses WHERE title = 'Coffee run')",
  ],
];

test.each(OUTSIDE_THE_SHARED_LEDGER)(
  '[BACKUP-16.8] writes nothing and says the file cannot be used when a file with a shared ledger has %s',
  async (_what, sql) => {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [
          { name: 'Brisbane', members: ['Casey', 'Blake'] },
          { name: 'Tokyo' },
        ],
        expenses: [
          { title: 'Coffee run', amount: '8.75', date: '2026-11-10' },
          { title: 'Sushi', amount: '40', date: '2026-11-11', group: 'Tokyo' },
          {
            title: 'Dinner',
            amount: '100.01',
            date: '2026-11-12',
            group: 'Brisbane',
            paidBy: 'Casey',
          },
        ],
      },
      async (database) => {
        const { id } = await groupNamed(database, 'Brisbane');
        await shareGroup(database, { groupId: id, device: PHONE });
      },
    );
    const { file } = await exportFrom(taylors);
    await writeSamsData(phone);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(edited(file, sql));

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

// The sync data goes back to the export

/**
 * Taylor's phone renames Brisbane to Brissie, applies Lunch and refuses Taxi for its
 * empty title, and exports. After the export it renames the group to Sydney and
 * refuses another event.
 */
async function exportThenChangeTheSharedLedgers() {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await renameOn(taylors, T + MINUTE, 'Brisbane', 'Brissie');
  const emptyTitle = async (
    database: Database,
    id: string,
    counter: number,
    group: string,
  ) =>
    relayed(
      created('expense', id, at(T + MINUTE, counter), {
        ...(await lunchUnits(database, { group })),
        title: '',
      }),
    );
  await onPhone(taylors, T + MINUTE, async (database) => {
    const { id } = await groupNamed(database, 'Brissie');
    await applySyncEvents(database, id, [
      relayed(
        created(
          'expense',
          LUNCH,
          at(T + MINUTE),
          await lunchUnits(database, { group: 'Brissie' }),
        ),
      ),
      await emptyTitle(database, TAXI, 1, 'Brissie'),
    ]);
  });
  const atExport = {
    unsent: await unsentOn(taylors),
    refused: await refusedOn(taylors),
    brisbane: (
      await read(taylors, (database) => groupNamed(database, 'Brissie'))
    ).id,
  };
  const exported = await exportFrom(taylors, iso(T + 2 * MINUTE));

  await renameOn(taylors, T + 3 * MINUTE, 'Brissie', 'Sydney');
  await onPhone(taylors, T + 3 * MINUTE, async (database) => {
    await applySyncEvents(database, atExport.brisbane, [
      await emptyTitle(
        database,
        'b0000000-0000-4000-8000-000000000003',
        2,
        'Sydney',
      ),
    ]);
  });
  return { taylors, atExport, ...exported };
}

test('[BACKUP-13.5] takes the shared ledgers, the unsent events and the refused events of a phone back to what its export file holds', async () => {
  const { taylors, atExport, file, data } =
    await exportThenChangeTheSharedLedgers();
  expect(atExport.unsent).toHaveLength(1);
  expect(atExport.refused).toHaveLength(1);
  expect(await unsentOn(taylors)).toHaveLength(2);
  expect(await refusedOn(taylors)).toHaveLength(2);

  await importOn(taylors, file, T + 4 * MINUTE);

  expect(await unsentOn(taylors)).toEqual(atExport.unsent);
  expect(await refusedOn(taylors)).toEqual(atExport.refused);
  expect(
    (await read(taylors, listGroups)).map(({ name, shared }) => [name, shared]),
  ).toEqual([
    ['Brissie', true],
    ['Tokyo', false],
  ]);
  expect(await lunchOn(taylors)).toMatchObject({ title: 'Lunch' });
  expect(exceptLatestStamp(dataIn(taylors.database))).toEqual(
    exceptLatestStamp(data),
  );

  // Tokyo is no shared ledger, and Brissie's name has the stamp the file gave it.
  await renameOn(taylors, T + 5 * MINUTE, 'Tokyo', 'Kyoto');
  const events = await renameOn(taylors, T + 5 * MINUTE, 'Brissie', 'Cairns');
  expect(events.slice(0, 1)).toEqual(atExport.unsent);
  expect(events).toHaveLength(2);
  expect(events[1]).toMatchObject({
    groupId: atExport.brisbane,
    content: {
      type: 'group',
      id: atExport.brisbane,
      units: {
        name: { value: 'Cairns', base: atExport.unsent[0].content.stamp },
      },
    },
  });
});

// A phone whose local data is new, as after the app was installed again. These phones
// have no device identity, so an import leaves none of them with a lapsed authorization
// (BACKUP-29.2 has its own file).
test("[BACKUP-13.5] gives a phone whose local data is new the exporting phone's shared ledgers, unsent events and refused events, and the device ID it stamps with", async () => {
  const { atExport, file, data } = await exportThenChangeTheSharedLedgers();

  await importOn(phone, file, T + 4 * MINUTE);

  expect(dataIn(phone.database)).toEqual(data);
  expect(await unsentOn(phone)).toEqual(atExport.unsent);
  expect(await refusedOn(phone)).toEqual(atExport.refused);

  const events = await renameOn(phone, T + 5 * MINUTE, 'Brissie', 'Cairns');
  expect(events).toHaveLength(2);
  expect(events[1]).toMatchObject({
    groupId: atExport.brisbane,
    content: {
      stamp: { ms: T + 5 * MINUTE, counter: 0, device: PHONE },
      units: {
        name: { value: 'Cairns', base: atExport.unsent[0].content.stamp },
      },
    },
  });
});

// The latest stamp the phone has seen does not go back

/** Hands the phone Lunch, stamped five minutes ahead of the phone's clock at T+1 minute. */
const receiveLunchStampedAhead = (on: Phone) =>
  receiveOn(on, T + MINUTE, async (database) => [
    relayed(
      created('expense', LUNCH, at(T + 6 * MINUTE), await lunchUnits(database)),
      { receivedAtMs: T + MINUTE },
    ),
  ]);

test('[BACKUP-27.2] stamps a change made after an import later than the changes the phone wrote before it', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await receiveLunchStampedAhead(taylors);
  const before = await renameOn(taylors, T + MINUTE, 'Brisbane', 'Brissie');
  expect(before.map((event) => event.content.stamp)).toEqual([
    { ms: T + 6 * MINUTE, counter: 1, device: PHONE },
  ]);

  await importOn(taylors, file);

  const events = await renameOn(taylors, T + 2 * MINUTE, 'Brisbane', 'Sydney');
  expect(events).toHaveLength(1);
  expect(events[0].content).toMatchObject({
    stamp: { ms: T + 6 * MINUTE, counter: 2, device: PHONE },
    units: {
      name: {
        value: 'Sydney',
        base: { ms: T, counter: expect.any(Number), device: PHONE },
      },
    },
  });
});

test("[BACKUP-27.2] follows the file's latest stamp on a phone whose local data is new", async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await receiveLunchStampedAhead(taylors);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));

  await importOn(phone, file);

  const events = await renameOn(phone, T + 2 * MINUTE, 'Brisbane', 'Sydney');
  expect(events.map((event) => event.content.stamp)).toEqual([
    { ms: T + 6 * MINUTE, counter: 1, device: PHONE },
  ]);
});

/** Makes the imported Brisbane a shared ledger at T+2 minutes and renames it; the event it writes. */
async function shareAndRenameBrisbane(on: Phone) {
  await onPhone(on, T + 2 * MINUTE, async (database) => {
    const { id } = await groupNamed(database, 'Brisbane');
    await shareGroup(database, { groupId: id, device: PHONE });
  });
  const events = await renameOn(on, T + 2 * MINUTE, 'Brisbane', 'Sydney');
  expect(events).toHaveLength(1);
  return events[0].content;
}

test('[BACKUP-27.2] keeps the latest stamp the phone has seen when the file has no shared ledger', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await receiveLunchStampedAhead(taylors);
  await renameOn(taylors, T + MINUTE, 'Brisbane', 'Brissie');
  // The phone is no longer in Brissie, or the import would be refused (BACKUP-28.1).
  await becomesACopy(taylors, 'Brissie');

  await importOn(taylors, file);

  expect(await unsentOn(taylors)).toEqual([]);
  expect(await shareAndRenameBrisbane(taylors)).toMatchObject({
    stamp: { ms: T + 6 * MINUTE, device: PHONE },
    units: { name: { base: { ms: T + 6 * MINUTE, device: PHONE } } },
  });
});

test('[BACKUP-27.2] has no latest stamp after an import when neither the phone nor the file had one', async () => {
  const { file } = await taylorsExport();

  await importOn(phone, file);

  expect(await shareAndRenameBrisbane(phone)).toMatchObject({
    stamp: { ms: T + 2 * MINUTE, device: PHONE },
    units: { name: { base: { ms: T + 2 * MINUTE, device: PHONE } } },
  });
});

// A copy in the file stays a copy

test('[BACKUP-13.5] keeps a read-only copy of the export file a read-only copy, for the same reason', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await onPhone(taylors, T + MINUTE, async (database) =>
    makeReadOnlyCopy(
      database,
      (await groupNamed(database, 'Brisbane')).id,
      'not-a-member',
    ),
  );
  const { file } = await exportFrom(taylors, iso(T + 2 * MINUTE));

  await importOn(taylors, file);

  expect(await copyOn(taylors, 'Brisbane')).toEqual({
    reason: 'not-a-member',
    unsent: 0,
  });
});

// An import that would take a shared ledger the phone is in

test('[BACKUP-28.1] refuses a file from before the phone shared a group it is in, and names the group', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await onPhone(taylors, T + 2 * MINUTE, async (database) => {
    const tokyo = await groupNamed(database, 'Tokyo');
    await shareGroup(database, { groupId: tokyo.id, device: PHONE });
  });
  const before = dataIn(taylors.database);

  const { alert } = await chooseOn(taylors, file);

  expect(alert).toEqual([LEAVE_FIRST, leaveFirst('Tokyo')]);
  expect(alertsShown()).toHaveLength(1);
  expect(dataIn(taylors.database)).toEqual(before);
});

test("[BACKUP-28.1] refuses another phone's file on a phone that is in a shared ledger of its own", async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await writeSamsGroups(phone, ['Osaka']);
  const before = dataIn(phone.database);

  const { alert } = await chooseOn(phone, file);

  expect(alert).toEqual([LEAVE_FIRST, leaveFirst('Osaka')]);
  expect(dataIn(phone.database)).toEqual(before);
});

test('[BACKUP-28.1] refuses a file in which the shared ledger the phone is in belongs to another device', async () => {
  const taylors = newPhone();
  jest.useFakeTimers();
  jest.setSystemTime(T);
  await writeData(taylors, {
    name: 'Taylor',
    groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
  });
  const unshared = await exportFrom(taylors, iso(T + MINUTE));
  await onPhone(taylors, T + MINUTE, async (database) => {
    const { id } = await groupNamed(database, 'Brisbane');
    await shareGroup(database, { groupId: id, device: PHONE });
  });
  const { file } = await exportFrom(taylors, iso(T + 2 * MINUTE));
  // Casey's phone has the same group, and is in it as another device.
  await importOn(phone, unshared.file);
  await onPhone(phone, T + 3 * MINUTE, async (database) => {
    const { id } = await groupNamed(database, 'Brisbane');
    await shareGroup(database, { groupId: id, device: OTHER });
  });
  jest.mocked(Alert.alert).mockClear();

  const { alert } = await chooseOn(phone, file);

  expect(alert).toEqual([LEAVE_FIRST, leaveFirst('Brisbane')]);
});

test.each([
  [['Osaka', 'Kyoto', 'Nara'], leaveFirst('Osaka', 'Kyoto', 'Nara')],
  [['Osaka', 'Nara'], leaveFirst('Osaka', 'Nara')],
])(
  '[BACKUP-28.1] names every shared ledger the import would take, in the order the phone created them: %s',
  async (shared, message) => {
    const { file } = await taylorsExport();
    await writeSamsGroups(phone, ['Osaka', 'Kyoto', 'Nara'], shared);

    const { alert } = await chooseOn(phone, file);

    expect(alert).toEqual([LEAVE_FIRST, message]);
  },
);

test('[BACKUP-28.1] refuses a file in which the shared ledger the phone is in is a read-only copy', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const inIt = await exportFrom(taylors, iso(T + MINUTE));
  await becomesACopy(taylors, 'Brisbane');
  const asACopy = await exportFrom(taylors, iso(T + 2 * MINUTE));
  // The phone is in Brisbane again.
  await importOn(taylors, inIt.file);
  jest.mocked(Alert.alert).mockClear();

  const { alert } = await chooseOn(taylors, asACopy.file);

  expect(alert).toEqual([LEAVE_FIRST, leaveFirst('Brisbane')]);
});

test('[BACKUP-28.1] asks to replace the data when the phone picks its own file, whose shared ledgers it is still in', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await onPhone(taylors, T + 2 * MINUTE, async (database) => {
    await renameGroup(
      database,
      (await groupNamed(database, 'Tokyo')).id,
      'Kyoto',
    );
  });

  const { alert } = await chooseOn(taylors, file);

  expect(alert[0]).toBe(REPLACE);
});

test('[BACKUP-28.1] lets a phone import over a read-only copy', async () => {
  const { file } = await taylorsExport();
  await writeSamsGroups(phone, ['Osaka']);
  await becomesACopy(phone, 'Osaka');

  const { alert } = await chooseOn(phone, file);

  expect(alert[0]).toBe(REPLACE);
});

/** Adds to Brisbane a member Dana under the ID `value`, an SQL value. */
const memberDana = (value: string) =>
  `INSERT INTO group_members (id, groupId, userId, name, position, removed)
    SELECT ${value}, groupId, NULL, 'Dana', (SELECT max(position) + 1 FROM group_members), 0
    FROM group_members WHERE name = 'Casey'`;

test.each([
  [
    'BACKUP-49.2',
    'a personal category Fuel whose ID is cat-fuel with NUL and then x',
    `INSERT INTO categories (id, name, color, isDefault, position, createdByUserId, spaceId, isUncategorized, isArchived)
      SELECT 'cat-fuel' || char(0) || 'x', 'Fuel', color, 0, (SELECT max(position) + 1 FROM categories), createdByUserId, spaceId, 0, 0
      FROM categories WHERE name = 'Gym'`,
  ],
  [
    'BACKUP-50.1',
    'a member Dana whose ID is a UUID stored as bytes',
    memberDana("CAST('9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8' AS BLOB)"),
  ],
  ['BACKUP-50.1', 'a member Dana whose ID is !~', memberDana("'!~'")],
])(
  '[BACKUP-28.1] [%s] says the file cannot be used, not Leave Shared Groups First, when a file that would take the shared ledger the phone is in also has %s',
  async (_id, _what, sql) => {
    const { file } = await taylorsExport();
    await writeSamsGroups(phone, ['Osaka']);
    // Unedited, the file would take Osaka from the phone.
    expect((await chooseOn(phone, file)).alert).toEqual([
      LEAVE_FIRST,
      leaveFirst('Osaka'),
    ]);
    const before = dataIn(phone.database);
    const shown = alertsShown().length;

    // The ID checks come before the file is weighed against the phone's shared ledgers.
    const { alert } = await chooseOn(phone, edited(file, sql));

    expect(alert).toEqual(CANNOT_USE_FILE);
    expect(alertsShown().slice(shown)).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

// What the confirmation says about changes that were never sent

const EXPORTED_AT_1433 = replaceMessage(
  'Nov 18, 2026 at 2:33 PM',
  '2 groups',
  '0 expenses',
);

test.each([
  [1, ['Brissie']],
  [3, ['Bris', 'Brissie', 'Sydney']],
])(
  '[BACKUP-11.5] says in the confirmation how many unsent changes the import would lose, and how to send them first: %s',
  async (count, names) => {
    const taylors = newPhone();
    await writeSharedBrisbane(taylors);
    const { file } = await exportFrom(taylors, iso(T + MINUTE));
    let name = 'Brisbane';
    for (const next of names) {
      await renameOn(taylors, T + 2 * MINUTE, name, next);
      name = next;
    }
    expect(await unsentOn(taylors)).toHaveLength(count);

    const { alert, written } = await chooseOn(taylors, file);

    expect(alert[0]).toBe(REPLACE);
    expect(written).toBe(`${EXPORTED_AT_1433}\n\n${lost(count)}`);
  },
);

test('[BACKUP-11.5] does not count an unsent change that the export file holds too', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await renameOn(taylors, T + MINUTE, 'Brisbane', 'Brissie');
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  expect(await unsentOn(taylors)).toHaveLength(1);
  await renameOn(taylors, T + 2 * MINUTE, 'Brissie', 'Sydney');

  const { written } = await chooseOn(taylors, file);

  expect(written).toBe(`${EXPORTED_AT_1433}\n\n${lost(1)}`);
});

test.each(
  Object.entries(ACCOUNTS).flatMap(([of, account]) => [
    { of, account, name: 'when nothing else waits', renamed: false },
    { of, account, name: 'beside a new name for the group', renamed: true },
  ]),
)(
  '[BACKUP-11.5] does not count the unsent event of $of, $name',
  async ({ account, renamed }) => {
    const taylors = newPhone();
    await writeSharedBrisbane(taylors);
    const { file } = await exportFrom(taylors, iso(T + MINUTE));
    if (renamed) await renameOn(taylors, T + 2 * MINUTE, 'Brisbane', 'Brissie');
    await onPhone(taylors, T + 2 * MINUTE, async (database) => {
      const group = await groupNamed(
        database,
        renamed ? 'Brissie' : 'Brisbane',
      );
      const casey = memberOf(group, 'Casey');
      await renameGroupMember(database, group.id, casey, 'Casey C.');
      await lastEventIsOfAnAccount(account, database);
    });
    expect(await unsentOn(taylors)).toHaveLength(renamed ? 2 : 1);

    const { alert, written } = await chooseOn(taylors, file);

    expect(alert[0]).toBe(REPLACE);
    expect(written).toBe(
      renamed ? `${EXPORTED_AT_1433}\n\n${lost(1)}` : EXPORTED_AT_1433,
    );
  },
);

test('[BACKUP-11.5] does not count the unsent changes of a read-only copy', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await renameOn(taylors, T + MINUTE, 'Brisbane', 'Brissie');
  await becomesACopy(taylors, 'Brissie');

  const { alert } = await chooseOn(taylors, file);

  expect(alert).toEqual([
    REPLACE,
    replaceMessage('Nov 18, 2026 at 2:32 PM', '2 groups', '3 expenses'),
  ]);
});

// A shared ledger's record with an ID that no phone stores (#343)

/** A record ID the app could have written, for the record a test adds to the file. */
const LUNCH_AGAIN = 'b0000000-0000-4000-8000-0000000000aa';

/**
 * SQL that adds to the file a copy of Lunch's record of the shared ledger under the ID
 * `id`, an SQL expression, which its JSON writes as `json`. `casey`, when given, follows
 * Casey's member ID in the copy's payment and share, as JSON writes it. `type`, an SQL
 * expression, is the record type the row gives beside the ID; `edit` changes the copy's
 * JSON, an SQL expression, further.
 */
const copyOfLunchsRecord = (
  id: string,
  json: string,
  casey?: string,
  {
    type = 'type',
    edit = (record: string) => record,
  }: { type?: string; edit?: (record: string) => string } = {},
) => {
  const caseyId = `(SELECT id FROM group_members WHERE name = 'Casey')`;
  const record = casey
    ? `replace(replace(record, '${LUNCH}', '${json}'), ${caseyId}, ${caseyId} || '${casey}')`
    : `replace(record, '${LUNCH}', '${json}')`;
  return `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
    SELECT groupId, ${type}, ${id}, created, ${edit(record)}, seeded
    FROM sync_records WHERE type = 'expense' AND id = '${LUNCH}'`;
};

/** What `sql` reads from the SQLite database `file`. */
function rowsIn(file: string, sql: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all();
  } finally {
    database.close();
  }
}

/**
 * Taylor's file, exported at 14:34, with Brisbane a shared ledger whose Lunch another phone
 * added; with `copy`, Brisbane became a read-only copy at 14:34 and the file is exported at 14:35.
 */
async function exportWithLunch({ copy = false } = {}) {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await receiveOn(taylors, T + MINUTE, async (database) => [
    relayed(
      created('expense', LUNCH, at(T + MINUTE), await lunchUnits(database)),
    ),
  ]);
  if (!copy) return exportFrom(taylors, iso(T + 2 * MINUTE));
  await becomesACopy(taylors, 'Brisbane', T + 2 * MINUTE);
  return exportFrom(taylors, iso(T + 3 * MINUTE));
}

/** The file's expense records: each one's ID and the ID its JSON holds, and whose shares it names. */
function expenseRecordsIn(file: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const rows = database
      .prepare("SELECT id, record FROM sync_records WHERE type = 'expense'")
      .all() as { id: string; record: string }[];
    return rows
      .map(({ id, record }) => {
        const parsed = JSON.parse(record) as {
          id: string;
          units: { money: { value: { shares: { participant: string }[] } } };
        };
        return {
          id,
          json: parsed.id,
          sharers: parsed.units.money.value.shares.map(
            ({ participant }) => participant,
          ),
          nullUnit: Object.values(parsed.units).includes(null as never),
        };
      })
      .sort((one, other) => (one.id < other.id ? -1 : 1));
  } finally {
    database.close();
  }
}

/** Gives the record's JSON, an SQL expression, one more unit, under the key `0`, that is null. */
const withANullUnit = (record: string) =>
  `json_set(${record}, '$.units."0"', json('null'))`;

/**
 * Edits that give the shared ledger a record with an ID that SYNC-451.1 refuses: what the
 * edit does, its SQL, the copy's ID column and the ID its JSON writes, whether Casey's
 * member ID in it ends with NUL and x, and whether it has a unit that is null.
 */
const IDS_NO_PHONE_STORES: [
  string,
  string,
  string,
  string,
  boolean,
  boolean,
][] = [
  [
    "a record whose ID is Lunch's with NUL and then x",
    copyOfLunchsRecord(`'${LUNCH}' || char(0) || 'x'`, `${LUNCH}\\u0000x`),
    `${LUNCH}\u0000x`,
    `${LUNCH}\u0000x`,
    false,
    false,
  ],
  [
    "a record whose ID is Lunch's with a space and then x",
    copyOfLunchsRecord(`'${LUNCH} x'`, `${LUNCH} x`),
    `${LUNCH} x`,
    `${LUNCH} x`,
    false,
    false,
  ],
  [
    "a record whose payment and share name Casey's member ID with NUL and then x",
    copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN, '\\u0000x'),
    LUNCH_AGAIN,
    LUNCH_AGAIN,
    true,
    false,
  ],
  [
    'a record whose ID column alone holds NUL and then x',
    copyOfLunchsRecord(`'${LUNCH_AGAIN}' || char(0) || 'x'`, LUNCH_AGAIN),
    `${LUNCH_AGAIN}\u0000x`,
    LUNCH_AGAIN,
    false,
    false,
  ],
  [
    'a record whose ID column alone ends with a space',
    copyOfLunchsRecord(`'${LUNCH_AGAIN} '`, LUNCH_AGAIN),
    `${LUNCH_AGAIN} `,
    LUNCH_AGAIN,
    false,
    false,
  ],
  [
    'a record whose ID column alone ends with DEL',
    copyOfLunchsRecord(`'${LUNCH_AGAIN}' || char(127)`, LUNCH_AGAIN),
    `${LUNCH_AGAIN}\u007f`,
    LUNCH_AGAIN,
    false,
    false,
  ],
  [
    "a record with a unit that is null, whose payment and share name Casey's member ID with NUL and then x",
    copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN, '\\u0000x', {
      edit: withANullUnit,
    }),
    LUNCH_AGAIN,
    LUNCH_AGAIN,
    true,
    true,
  ],
];

/**
 * SQL that keeps a received result beside Lunch's record (SYNC-351.1): Lunch's record as
 * it is, except that `casey`, as JSON writes it, follows Casey's member ID in its payment
 * and share, and that `edit` changes the record's JSON, an SQL expression, further. Its ID
 * column is Lunch's record's, which its foreign key asks for.
 */
const receivedBesideLunch = (
  casey: string,
  edit = (record: string) => record,
) => {
  const caseyId = `(SELECT id FROM group_members WHERE name = 'Casey')`;
  return `INSERT OR REPLACE INTO sync_received (groupId, type, id, state)
    SELECT groupId, type, id, json_object(
      'record', json(${edit(`replace(record, ${caseyId}, ${caseyId} || '${casey}')`)}),
      'created', json(created),
      'seeded', json(CASE seeded WHEN 1 THEN 'true' ELSE 'false' END))
    FROM sync_records WHERE type = 'expense' AND id = '${LUNCH}'`;
};

/** Whose shares the received result beside Lunch's record names, as the file holds it. */
function sharersReceivedIn(file: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const rows = database
      .prepare(
        `SELECT state FROM sync_received WHERE type = 'expense' AND id = '${LUNCH}'`,
      )
      .all() as { state: string }[];
    return rows.map(({ state }) => {
      const parsed = JSON.parse(state) as {
        record: {
          id: string;
          units: { money: { value: { shares: { participant: string }[] } } };
        };
      };
      return {
        id: parsed.record.id,
        sharers: parsed.record.units.money.value.shares.map(
          ({ participant }) => participant,
        ),
      };
    });
  } finally {
    database.close();
  }
}

describe('BACKUP-48.5', () => {
  test.each(IDS_NO_PHONE_STORES)(
    '[BACKUP-48.5] writes nothing and says the file cannot be used when a shared ledger has %s',
    async (_what, sql, id, json, caseyChanged, nullUnit) => {
      const { file } = await exportWithLunch();
      const copy = edited(file, sql);
      // The edit did what it says: Lunch's record, and the copy beside it.
      const [lunch, added] = expenseRecordsIn(copy);
      expect([lunch?.id, lunch?.json, added?.id, added?.json]).toEqual([
        LUNCH,
        LUNCH,
        id,
        json,
      ]);
      expect(added?.sharers.some((sharer) => sharer.endsWith('\u0000x'))).toBe(
        caseyChanged,
      );
      expect(added?.nullUnit).toBe(nullUnit);
      await writeSamsData(phone);
      await startOn(phone);
      const before = dataIn(phone.database);

      await chooseFile(copy);

      expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
      await settle();
      expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
      expect(dataIn(phone.database)).toEqual(before);
    },
  );

  test("[BACKUP-48.5] writes nothing and says the file cannot be used when the received result beside a shared ledger's record names Casey's member ID with NUL and then x", async () => {
    const { file } = await exportWithLunch();
    const copy = edited(file, receivedBesideLunch('\\u0000x'));
    // The edit did what it says: Lunch's record is as it was, and its received result
    // names Casey's member ID with NUL and then x.
    expect(expenseRecordsIn(copy).map(({ id, json }) => [id, json])).toEqual([
      [LUNCH, LUNCH],
    ]);
    const received = sharersReceivedIn(copy);
    expect(received.map(({ id }) => id)).toEqual([LUNCH]);
    expect(
      received[0]?.sharers.some((sharer) => sharer.endsWith('\u0000x')),
    ).toBe(true);
    await writeSamsData(phone);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(copy);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  });

  test('[BACKUP-48.5] asks to replace for a file whose shared ledger has a second record like Lunch under an ID the app could have written', async () => {
    const { file } = await exportWithLunch();
    await startOn(phone);

    await chooseFile(
      edited(file, copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN)),
    );

    expect((await nextAlert(1))[0]).toBe(REPLACE);
  });

  test("[BACKUP-48.5] asks to replace for a file whose shared ledger keeps a received result like Lunch's record beside it", async () => {
    const { file } = await exportWithLunch();
    const copy = edited(file, receivedBesideLunch(''));
    expect(sharersReceivedIn(copy).map(({ id }) => id)).toEqual([LUNCH]);
    await startOn(phone);

    await chooseFile(copy);

    expect((await nextAlert(1))[0]).toBe(REPLACE);
  });

  /** Picks `file` on a phone that holds Sam's data, and expects the app to refuse it and change nothing. */
  async function expectCannotUse(file: string) {
    await writeSamsData(phone);
    await startOn(phone);
    const before = dataIn(phone.database);

    await chooseFile(file);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  }

  /** Picks `file` on a new phone, and expects the app to ask before it replaces the data. */
  async function expectReplace(file: string) {
    await startOn(phone);

    await chooseFile(file);

    expect((await nextAlert(1))[0]).toBe(REPLACE);
  }

  test('[BACKUP-48.5] writes nothing and says the file cannot be used when a shared ledger has a record whose ID column holds the bytes of an ID the app could have written', async () => {
    const { file } = await exportWithLunch();
    const copy = edited(
      file,
      copyOfLunchsRecord(`CAST('${LUNCH_AGAIN}' AS BLOB)`, LUNCH_AGAIN),
    );
    // The edit did what it says: the copy's ID column holds bytes, its JSON the same ID as text.
    expect(
      rowsIn(
        copy,
        `SELECT typeof(id) AS kind, CAST(id AS TEXT) AS id, json_extract(record, '$.id') AS json
          FROM sync_records WHERE type = 'expense' ORDER BY CAST(id AS TEXT)`,
      ),
    ).toEqual([
      { kind: 'text', id: LUNCH, json: LUNCH },
      { kind: 'blob', id: LUNCH_AGAIN, json: LUNCH_AGAIN },
    ]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-48.5] writes nothing and says the file cannot be used when the received result beside a shared ledger's record writes Lunch's ID with NUL and then x as its record's ID", async () => {
    const { file } = await exportWithLunch();
    const copy = edited(
      file,
      receivedBesideLunch(
        '',
        (record) => `replace(${record}, '${LUNCH}', '${LUNCH}\\u0000x')`,
      ),
    );
    const received = sharersReceivedIn(copy);
    expect(received.map(({ id }) => id)).toEqual([`${LUNCH}\u0000x`]);
    expect(
      received[0]?.sharers.some((sharer) => sharer.includes('\u0000')),
    ).toBe(false);

    await expectCannotUse(copy);
  });

  test("[BACKUP-48.5] writes nothing and says the file cannot be used when a shared ledger has a record whose row says category and whose JSON is an expense naming Casey's member ID with NUL and then x", async () => {
    const { file } = await exportWithLunch();
    const copy = edited(
      file,
      copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN, '\\u0000x', {
        type: "'category'",
      }),
    );
    expect(
      rowsIn(
        copy,
        `SELECT type, json_extract(record, '$.type') AS json,
            instr(record, '\\u0000x') > 0 AS casey
          FROM sync_records WHERE id = '${LUNCH_AGAIN}'`,
      ),
    ).toEqual([{ type: 'category', json: 'expense', casey: 1 }]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-48.5] writes nothing and says the file cannot be used when a shared ledger has a record whose row says expense and whose JSON says category, naming Casey's member ID with NUL and then x", async () => {
    const { file } = await exportWithLunch();
    const copy = edited(
      file,
      copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN, '\\u0000x', {
        edit: (record) => `json_set(${record}, '$.type', 'category')`,
      }),
    );
    expect(
      rowsIn(
        copy,
        `SELECT type, json_extract(record, '$.type') AS json,
            instr(record, '\\u0000x') > 0 AS casey
          FROM sync_records WHERE id = '${LUNCH_AGAIN}'`,
      ),
    ).toEqual([{ type: 'expense', json: 'category', casey: 1 }]);

    await expectCannotUse(copy);
  });

  test("[BACKUP-48.5] writes nothing and says the file cannot be used when a read-only copy has a record whose payment and share name Casey's member ID with NUL and then x", async () => {
    const { file } = await exportWithLunch({ copy: true });
    const copy = edited(
      file,
      copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN, '\\u0000x'),
    );
    expect(rowsIn(copy, 'SELECT readOnly FROM sync_groups')).toEqual([
      { readOnly: 'left' },
    ]);
    const [, added] = expenseRecordsIn(copy);
    expect(added?.id).toBe(LUNCH_AGAIN);
    expect(added?.sharers.some((sharer) => sharer.endsWith('\u0000x'))).toBe(
      true,
    );

    await expectCannotUse(copy);
  });

  test('[BACKUP-48.5] asks to replace for a file whose read-only copy has a second record like Lunch under an ID the app could have written', async () => {
    const { file } = await exportWithLunch({ copy: true });
    const copy = edited(
      file,
      copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN),
    );
    expect(rowsIn(copy, 'SELECT readOnly FROM sync_groups')).toEqual([
      { readOnly: 'left' },
    ]);

    await expectReplace(copy);
  });

  test.each([
    [
      'whose category unit holds the text bad',
      (record: string) =>
        `json_set(${record}, '$.units.category.value', 'bad')`,
      `json_extract(record, '$.units.category.value') = 'bad'`,
    ],
    [
      'whose JSON has no ID',
      (record: string) => `json_remove(${record}, '$.id')`,
      `json_type(record, '$.id') IS NULL`,
    ],
    [
      'whose record is the JSON null',
      () => `'null'`,
      `record = 'null' AND json_type(record) = 'null'`,
    ],
    [
      'with a unit that is null',
      withANullUnit,
      `json_type(record, '$.units."0"') = 'null'`,
    ],
  ])(
    '[BACKUP-48.5] asks to replace for a file whose shared ledger has a second record like Lunch, under an ID the app could have written, %s',
    async (_what, edit, check) => {
      const { file } = await exportWithLunch();
      const copy = edited(
        file,
        copyOfLunchsRecord(`'${LUNCH_AGAIN}'`, LUNCH_AGAIN, undefined, {
          edit,
        }),
      );
      expect(
        rowsIn(
          copy,
          `SELECT ${check} AS edited FROM sync_records WHERE id = '${LUNCH_AGAIN}'`,
        ),
      ).toEqual([{ edited: 1 }]);

      await expectReplace(copy);
    },
  );

  /** Lunch's record in the file, for `json_set` and the checks. */
  const OF_LUNCH = `WHERE type = 'expense' AND id = '${LUNCH}'`;

  /** SQL that sets `path` in Lunch's record to `value`, an SQL value. */
  const inLunch = (path: string, value: string) =>
    `UPDATE sync_records SET record = json_set(record, '${path}', ${value}) ${OF_LUNCH}`;

  /** SQL that adds an expense record under LUNCH_AGAIN, deleted at Lunch's creation stamp under the device `device`. */
  const deletedRecord = (device: string) =>
    `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
      SELECT groupId, 'expense', '${LUNCH_AGAIN}', created, json_object('type', 'expense',
        'id', '${LUNCH_AGAIN}', 'deleted', json_set(created, '$.device', '${device}'),
        'units', json_object()), 0
      FROM sync_records ${OF_LUNCH}`;

  /** SQL that adds an invite record under the ID `id`, whose link is one SYNC-80.2 takes, stamped as Lunch was created. */
  const inviteRecord = (id: string) =>
    `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
      SELECT groupId, 'invite', '${id}', created, json_object('type', 'invite', 'id', '${id}',
        'units', json_object('link', json_object(
          'value', json_object('secret', 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8',
            'expiresAtMs', 1795588320000),
          'stamp', json(created)))), 0
      FROM sync_records ${OF_LUNCH}`;

  /** Each edit with SQL that reads 1 as `edited` once it is done. */
  const STAMPS_NO_PHONE_TAKES: [string, string, string][] = [
    [
      "Lunch's title's stamp names the device phone a",
      inLunch('$.units.title.stamp.device', "'phone a'"),
      `SELECT json_extract(record, '$.units.title.stamp.device') = 'phone a' AS edited FROM sync_records ${OF_LUNCH}`,
    ],
    [
      "Lunch's title's stamp has the text soon for its milliseconds",
      inLunch('$.units.title.stamp.ms', "'soon'"),
      `SELECT json_extract(record, '$.units.title.stamp.ms') = 'soon' AS edited FROM sync_records ${OF_LUNCH}`,
    ],
    [
      "Lunch's title's stamp has the counter 1.5",
      inLunch('$.units.title.stamp.counter', '1.5'),
      `SELECT json_extract(record, '$.units.title.stamp.counter') = 1.5 AS edited FROM sync_records ${OF_LUNCH}`,
    ],
    [
      "Lunch's creation stamp, beside its record, names the device phone a",
      `UPDATE sync_records SET created = json_set(created, '$.device', 'phone a') ${OF_LUNCH}`,
      `SELECT json_extract(created, '$.device') = 'phone a' AS edited FROM sync_records ${OF_LUNCH}`,
    ],
    [
      "Lunch's creation stamp, beside its record, is the text soon",
      `UPDATE sync_records SET created = 'soon' ${OF_LUNCH}`,
      `SELECT created = 'soon' AND NOT json_valid(created) AS edited FROM sync_records ${OF_LUNCH}`,
    ],
    [
      "Lunch's creation stamp, beside its record, has no quotation marks around its key ms, as JSON5 allows",
      `UPDATE sync_records SET created = replace(created, '"ms"', 'ms') ${OF_LUNCH}`,
      `SELECT created LIKE '{ms:%' AND NOT json_valid(created) AND json_valid(created, 2) AS edited
        FROM sync_records ${OF_LUNCH}`,
    ],
    [
      "Lunch's creation stamp, beside its record, is cut off after 10 characters",
      `UPDATE sync_records SET created = substr(created, 1, 10) ${OF_LUNCH}`,
      `SELECT length(created) = 10 AND typeof(created) = 'text' AND NOT json_valid(created) AS edited
        FROM sync_records ${OF_LUNCH}`,
    ],
    [
      'a deleted expense record has a deletion stamp that names the device phone a',
      deletedRecord('phone a'),
      `SELECT json_extract(record, '$.deleted.device') = 'phone a' AS edited FROM sync_records WHERE id = '${LUNCH_AGAIN}'`,
    ],
    [
      "the received result beside Lunch's record has a title stamp that names the device phone a",
      receivedBesideLunch(
        '',
        (record) =>
          `json_set(${record}, '$.units.title.stamp.device', 'phone a')`,
      ),
      `SELECT json_extract(state, '$.record.units.title.stamp.device') = 'phone a'
          AND json_extract(state, '$.record.id') = '${LUNCH}' AS edited
        FROM sync_received ${OF_LUNCH}`,
    ],
    [
      "the received result beside Lunch's record has a creation stamp that names the device phone a",
      `${receivedBesideLunch('')};
      UPDATE sync_received SET state = json_set(state, '$.created.device', 'phone a') ${OF_LUNCH}`,
      `SELECT json_extract(state, '$.created.device') = 'phone a' AS edited FROM sync_received ${OF_LUNCH}`,
    ],
    [
      'an invite record has the ID !~',
      inviteRecord('!~'),
      `SELECT json_extract(record, '$.id') = '!~' AS edited FROM sync_records WHERE type = 'invite' AND id = '!~'`,
    ],
  ];

  test.each(STAMPS_NO_PHONE_TAKES)(
    '[BACKUP-48.5] writes nothing and says the file cannot be used when, in a shared ledger, %s',
    async (_what, sql, check) => {
      const { file } = await exportWithLunch();
      const copy = edited(file, sql);
      expect(rowsIn(copy, check)).toEqual([{ edited: 1 }]);

      await expectCannotUse(copy);
    },
  );

  test.each([
    [
      "Lunch's title's stamp names the device !~",
      inLunch('$.units.title.stamp.device', "'!~'"),
      `SELECT json_extract(record, '$.units.title.stamp.device') = '!~' AS edited FROM sync_records ${OF_LUNCH}`,
    ],
    [
      'a deleted expense record has a deletion stamp that names the device phone-b',
      deletedRecord('phone-b'),
      `SELECT json_extract(record, '$.deleted.device') = 'phone-b' AS edited FROM sync_records WHERE id = '${LUNCH_AGAIN}'`,
    ],
    [
      'an invite record has the ID 3q2-7wEjRWeJq83vEjRWeA',
      inviteRecord('3q2-7wEjRWeJq83vEjRWeA'),
      `SELECT count(*) = 1 AS edited FROM sync_records WHERE type = 'invite' AND id = '3q2-7wEjRWeJq83vEjRWeA'`,
    ],
  ])(
    '[BACKUP-48.5] asks to replace when, in a shared ledger, %s',
    async (_what, sql, check) => {
      const { file } = await exportWithLunch();
      const copy = edited(file, sql);
      expect(rowsIn(copy, check)).toEqual([{ edited: 1 }]);

      await expectReplace(copy);
    },
  );
});

/**
 * SQL that adds to the file a category Fuel under the ID `id`, an SQL expression, in the
 * space of the shared ledger or read-only copy, beside its Uncategorized.
 */
const fuelInTheLedgersSpace = (id: string) =>
  `INSERT INTO categories (id, name, color, isDefault, position, createdByUserId, spaceId, isUncategorized, isArchived)
    SELECT ${id}, 'Fuel', color, 0, (SELECT max(position) + 1 FROM categories), createdByUserId, spaceId, 0, 0
    FROM categories WHERE isUncategorized = 1 AND spaceId IN (SELECT groupId FROM sync_groups)`;

describe('BACKUP-49.2', () => {
  const asShared = { copy: false, readOnly: null };
  const asCopy = { copy: true, readOnly: 'left' };

  test.each([
    ['shared ledger', asShared],
    ['read-only copy', asCopy],
  ])(
    '[BACKUP-49.2] writes nothing and says the file cannot be used when a %s has a category Fuel whose ID is cat-fuel with NUL and then x',
    async (_what, { copy, readOnly }) => {
      const { file } = await exportWithLunch({ copy });
      const edit = edited(
        file,
        fuelInTheLedgersSpace(`'cat-fuel' || char(0) || 'x'`),
      );
      // The edit did what it says: one Fuel, in the ledger's space, under that ID.
      expect(
        rowsIn(
          edit,
          `SELECT c.id = 'cat-fuel' || char(0) || 'x' AS nul, s.readOnly AS readOnly
            FROM categories c JOIN sync_groups s ON s.groupId = c.spaceId WHERE c.name = 'Fuel'`,
        ),
      ).toEqual([{ nul: 1, readOnly }]);
      await writeSamsData(phone);
      await startOn(phone);
      const before = dataIn(phone.database);

      await chooseFile(edit);

      expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
      await settle();
      expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
      expect(dataIn(phone.database)).toEqual(before);
    },
  );

  test.each([
    ['shared ledger', asShared],
    ['read-only copy', asCopy],
  ])(
    '[BACKUP-49.2] asks to replace for a file whose %s has a category Fuel under the ID !~',
    async (_what, { copy, readOnly }) => {
      const { file } = await exportWithLunch({ copy });
      const edit = edited(file, fuelInTheLedgersSpace(`'!~'`));
      expect(
        rowsIn(
          edit,
          `SELECT c.id, s.readOnly AS readOnly
            FROM categories c JOIN sync_groups s ON s.groupId = c.spaceId WHERE c.name = 'Fuel'`,
        ),
      ).toEqual([{ id: '!~', readOnly }]);
      await startOn(phone);

      await chooseFile(edit);

      expect((await nextAlert(1))[0]).toBe(REPLACE);
    },
  );
});

test.each([1, 3])(
  '[BACKUP-11.5] [SHELL-87.1] the Traditional Chinese confirmation warns about all %i unsent changes and how to send them before replacing anything',
  async (count) => {
    const device = newPhone();
    await writeSharedBrisbane(device);
    const { file } = await exportFrom(device, iso(T + MINUTE));
    let previous = 'Brisbane';
    for (const next of ['Sydney', 'Perth', 'Darwin'].slice(0, count)) {
      await renameOn(device, T + 2 * MINUTE, previous, next);
      previous = next;
    }
    await startOn(device);
    const before = dataIn(device.database);
    await openPicker();
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    await answerPicker(file);
    await nextAlert(1);
    // The alert helper normalizes whitespace. Read the actual native message
    // to distinguish a missing paragraph break from a missing warning.
    const message = jest.mocked(Alert.alert).mock.calls[0][1];
    const [summary, warning, ...extra] = (message ?? '').split('\n\n');
    const cancel = lastAlertButtons().find(
      ([, style]) => style === 'cancel',
    )?.[0];
    expect({
      beforeReplacement: dataIn(device.database),
      summary,
      irreversible: summary,
      exportInfo: summary,
      warning,
      lost: warning,
      recovery: warning,
      number: warning,
      namesCancel: !!cancel && warning?.includes(cancel),
      extra,
    }).toEqual({
      beforeReplacement: before,
      summary: expect.stringMatching(
        /^(?=.*匯入)(?=.*(?:取代|替換|覆寫|覆蓋))(?=.*(?:本機|這部|手機|裝置))(?=.*(?:所有|全部|整部|全數).{0,8}資料)[^a-z]+$/iu,
      ),
      irreversible: expect.stringMatching(
        /(?:無法|不能|不可|沒辦法).{0,8}(?:復原|還原|撤銷|回復|取消)/u,
      ),
      exportInfo: expect.stringMatching(
        /^(?=.*2026年11月18日 下午2:33)(?=.*2\s*個?群組)(?=.*0\s*筆支出)/u,
      ),
      warning: expect.stringMatching(
        /^(?=.*(?:群組|共用帳本))(?=.*(?:未|尚未|還沒).{0,6}(?:傳送|送出|上傳|同步))[^a-z]+$/iu,
      ),
      lost: expect.stringMatching(
        /(?:遺失|消失|失去|丟失|不見|刪除|捨棄|流失)/u,
      ),
      recovery: expect.stringMatching(
        /^(?=.*(?:網路|上網|連線))(?=.*(?:再|重新).{0,4}(?:打開|開啟|啟動))(?=.*(?:傳送|送出|上傳|同步).*(?:傳送|送出|上傳|同步))/u,
      ),
      number: expect.stringMatching(
        new RegExp('(?:^|[^0-9])' + count + '(?:[^0-9]|$)'),
      ),
      namesCancel: true,
      extra: [],
    });
  },
);

async function pendingCategory(deleting: boolean) {
  const owner = newPhone();
  await writeSharedBrisbane(owner);
  const group = await onPhone(owner, T + MINUTE, async (database) => {
    const group = await groupNamed(database, 'Brisbane');
    const { id, color } = (await listCategories(database, group.id)).find(
      (category) => category.name === 'Shopping',
    )!;
    if (deleting) await deleteCategory(database, id);
    else await updateCategory(database, { id, name: 'Books', color });
    return group.id;
  });
  const pending = await unsentOn(owner);
  const { file } = await exportFrom(owner, iso(T + 2 * MINUTE));
  return { owner, group, pending, file };
}

test.each([true, false])(
  '[BACKUP-79.2] [SYNC-509.1] rejection on the authorized restored phone recovers the received template (delete: %s)',
  async (deleting) => {
    const { owner, group, pending, file } = await pendingCategory(deleting);
    await receiveOn(owner, T + 3 * MINUTE, async () =>
      pending.map(({ id, content }) =>
        relayed(content, {
          id,
          device: PHONE,
          receivedAtMs: content.stamp.ms - HOUR,
        }),
      ),
    );
    expect(await unsentOn(owner)).toEqual([]);
    await importOn(owner, file, T + 4 * MINUTE);
    const restored = await unsentOn(owner);
    expect(restored).toEqual(pending);
    expect(restored).toHaveLength(1);
    const [event] = restored;
    const current = await read(owner, (db) => listCategories(db, group));
    expect(
      current.filter((c) => c.id === event.content.id).map((c) => c.name),
    ).toEqual(deleting ? [] : ['Books']);
    await receiveOn(owner, T + 5 * MINUTE, async () => [
      relayed(event.content, {
        id: event.id,
        device: PHONE,
        receivedAtMs: event.content.stamp.ms - HOUR,
      }),
    ]);
    expect(await unsentOn(owner)).toEqual([]);
    const recovered = await read(owner, (db) => listCategories(db, group));
    expect(recovered.find((c) => c.id === event.content.id)?.name).toBe(
      'Shopping',
    );
    await startOn(owner);
    await openCategories(group);
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect(
      ['購物', 'Shopping', 'Books'].map(
        (name) => screen.queryAllByText(name).length,
      ),
    ).toEqual([1, 0, 0]);
  },
);

const extra = { template: 'Shopping', extra: true };
test.each([
  [
    'received under a deletion',
    true,
    'sync_received',
    'state',
    '$.record.units.name.value',
    extra,
  ],
  [
    'received under a rename',
    false,
    'sync_received',
    'state',
    '$.record.units.name.value',
    extra,
  ],
  ['merged name', false, 'sync_records', 'record', '$.units.name.value', extra],
  [
    'pending change',
    false,
    'sync_outbox',
    'content',
    '$.units.name.value',
    extra,
  ],
  [
    'unknown template under a deletion',
    true,
    'sync_received',
    'state',
    '$.record.units.name.value',
    { template: 'Books' },
  ],
  [
    'wrong case in received name',
    false,
    'sync_received',
    'state',
    '$.record.units.name.value',
    { template: 'shopping' },
  ],
  [
    'wrong case in merged name',
    false,
    'sync_records',
    'record',
    '$.units.name.value',
    { template: 'shopping' },
  ],
  [
    'wrong spelling in queued name',
    false,
    'sync_outbox',
    'content',
    '$.units.name.value',
    { template: 'Shopping ' },
  ],
  [
    'reserved name',
    false,
    'sync_records',
    'record',
    '$.units.name.value',
    { template: 'Shopping' },
  ],
] as const)(
  '[BACKUP-81.1] [BACKUP-16.8] one malformed %s leaves all data intact',
  async (which, deleting, table, column, path, bad) => {
    const { file, pending, group } = await pendingCategory(deleting);
    const reserved = rowsIn(
      file,
      `SELECT id FROM categories WHERE spaceId='${group}' AND isUncategorized=1`,
    )[0].id;
    const id =
      which === 'reserved name'
        ? reserved
        : table === 'sync_outbox'
          ? pending[0].id
          : pending[0].content.id;
    const json = JSON.stringify(bad);
    const altered = edited(
      file,
      `UPDATE ${table} SET ${column}=json_set(${column},'${path}',json('${json}')) WHERE id='${id}' AND groupId='${group}'`,
    );
    expect(
      rowsIn(
        altered,
        `SELECT json_extract(${column},'${path}') AS edited FROM ${table} WHERE id='${id}' AND groupId='${group}'`,
      ),
    ).toEqual([{ edited: json }]);
    expect(rowsIn(altered, 'SELECT * FROM categories ORDER BY id')).toEqual(
      rowsIn(file, 'SELECT * FROM categories ORDER BY id'),
    );
    if (deleting)
      expect(
        rowsIn(altered, `SELECT id FROM categories WHERE id='${id}'`),
      ).toEqual([]);
    await writeSamsData(phone);
    await startOn(phone);
    const before = dataIn(phone.database);
    await chooseFile(altered);
    const response = await nextAlert(1);
    expect({ response, data: dataIn(phone.database) }).toEqual({
      response: CANNOT_USE_FILE,
      data: before,
    });
  },
);

// A one-chunk delivery to the public sync entry point. Only the two
// transport replies and the secure store reading are supplied by the test.
async function deliverNames(
  db: Database,
  groupId: string,
  records: unknown[],
  sequence = 1,
) {
  const reserved = (await listCategories(db, groupId)).find(
    (row) => row.isUncategorized,
  )!;
  const created = at(T, 0, OTHER);
  const fixed = (value: unknown) => ({ value, stamp: created });
  const packet = {
    version: 1,
    eventVersion: 1,
    groupId,
    sequence,
    uncategorized: reserved.id,
    records: [
      {
        type: 'group',
        id: groupId,
        created,
        seeded: true,
        units: { name: fixed('Brisbane') },
      },
      {
        type: 'category',
        id: reserved.id,
        created,
        seeded: true,
        units: {
          name: fixed('Uncategorized'),
          color: fixed('#757575'),
          archived: fixed(false),
        },
      },
      ...records,
    ],
  };
  const snapshotId = randomUUID();
  const deviceId = randomUUID();
  const envelope = { snapshotId, deviceId, epoch: 1, sequence, count: 1 };
  const key = new Uint8Array(randomBytes(32));
  const content = bytesToHex(
    encrypt({
      key,
      nonce: new Uint8Array(randomBytes(24)),
      associatedData: utf8ToBytes(
        [
          'shared-expense/snapshot/v1',
          groupId,
          snapshotId,
          deviceId,
          1,
          0,
          1,
        ].join('\n'),
      ),
      plaintext: utf8ToBytes(JSON.stringify(packet)),
    }),
  );
  const readKey = jest
    .spyOn(keys, 'readGroupKeyEntry')
    .mockResolvedValue(bytesToHex(key));
  const reply = (body: object) => ({
    outcome: 'answered' as const,
    status: 200,
    body: utf8ToBytes(JSON.stringify(body)),
  });
  const send = jest
    .spyOn(api, 'sendApiRequest')
    .mockResolvedValueOnce(reply(envelope))
    .mockResolvedValueOnce(reply({ content }));
  try {
    return await takeSnapshot(db, {
      groupId,
      apiUrl: 'https://api.example.test',
    });
  } finally {
    send.mockRestore();
    readKey.mockRestore();
  }
}

const incomingStamp = at(T + 2);
const originalCreation = at(T);
function namedCategory(id: string, value: unknown) {
  return {
    type: 'category',
    id,
    seeded: true,
    created: originalCreation,
    units: {
      name: { stamp: incomingStamp, value },
      color: { stamp: originalCreation, value: '#00ACC1' },
      archived: { stamp: originalCreation, value: false },
    },
  };
}

async function nameRecord(on: Phone, group: string, id: string) {
  return read(on, async (db) => {
    const [row] = await db.all<{ created: string; record: string }>(
      "SELECT created,record FROM sync_records WHERE type='category' AND groupId=? AND id=?",
      [group, id],
    );
    return { created: JSON.parse(row.created), ...JSON.parse(row.record) };
  });
}

test.each([
  'literal control',
  'partial',
  'another ID',
  'partial and another ID',
])(
  '[BACKUP-79.2] [BACKUP-81.1] [SYNC-507.1] exports and replaces a valid merged category state with %s',
  async (mode) => {
    const owner = newPhone();
    await writeSharedBrisbane(owner);
    const value =
      mode === 'literal control' ? 'Shopping' : { template: 'Shopping' };
    const partial = mode !== 'another ID';
    const duplicate = mode !== 'partial';
    const earlier = at(T - 1);
    const second = randomUUID();
    const { group, id, outcomes } = await onPhone(
      owner,
      T + MINUTE,
      async (db) => {
        const group = (await groupNamed(db, 'Brisbane')).id;
        const id = (await listCategories(db, group)).find(
          (c) => c.name === 'Shopping',
        )!.id;
        const outcomes = [
          await deliverNames(db, group, [namedCategory(id, value)]),
        ];
        const more: unknown[] = [];
        if (partial)
          more.push({
            type: 'category',
            id,
            seeded: true,
            created: earlier,
            units: { color: { value: '#123456', stamp: at(T + 3) } },
          });
        if (duplicate) more.push(namedCategory(second, value));
        outcomes.push(await deliverNames(db, group, more, 2));
        return { group, id, outcomes };
      },
    );
    expect(outcomes).toEqual([
      { outcome: 'imported' },
      { outcome: 'imported' },
    ]);
    const first = await nameRecord(owner, group, id);
    const wanted = { value, stamp: incomingStamp };
    expect(first.units.name).toEqual(wanted);
    if (partial) {
      expect(first.created).toEqual(earlier);
      expect(first.units.color).toEqual({ value: '#123456', stamp: at(T + 3) });
    }
    const ids = duplicate ? [id, second] : [id];
    const records = await Promise.all(
      ids.map((key) => nameRecord(owner, group, key)),
    );
    expect(records.map((row) => row.units.name)).toEqual(ids.map(() => wanted));
    const { file } = await exportFrom(owner, iso(T + 2 * MINUTE));
    await writeSamsData(phone);
    await importOn(phone, file, T + 3 * MINUTE);
    expect(
      await Promise.all(ids.map((key) => nameRecord(phone, group, key))),
    ).toEqual(records);
    const categories = await read(phone, (db) => listCategories(db, group));
    expect(
      categories.filter((row) => ids.includes(row.id)).map((row) => row.name),
    ).toEqual(ids.map(() => 'Shopping'));
    await startOn(phone);
    await openCategories(group);
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect(
      screen.queryAllByText(mode === 'literal control' ? 'Shopping' : '購物'),
    ).toHaveLength(ids.length);
  },
);

test.each([
  'literal control',
  'rename',
  'delete',
  'surviving rename',
  'same spelling',
  'permanent deletion',
])(
  '[SYNC-509.1] [CATEGORIES-73.2] restores the projected name in Traditional Chinese after a snapshot beneath a pending %s',
  async (action) => {
    const owner = newPhone();
    await writeSharedBrisbane(owner);
    const { group, id } = await onPhone(owner, T + MINUTE, async (db) => {
      const group = (await groupNamed(db, 'Brisbane')).id;
      const { id, color } = (await listCategories(db, group)).find(
        (c) => c.name === 'Shopping',
      )!;
      await applySyncEvents(db, group, [
        relayed(changed('category', id, at(T + 1), { name: 'Shopping' })),
      ]);
      if (action === 'delete') await deleteCategory(db, id);
      else await updateCategory(db, { id, color, name: 'Books' });
      if (action === 'same spelling' || action === 'surviving rename')
        await updateCategory(db, {
          id,
          color,
          name: action === 'same spelling' ? 'Shopping' : 'Library',
        });
      return { group, id };
    });
    const pending = await unsentOn(owner);
    const literal = action === 'literal control';
    const value = literal ? 'Shopping' : { template: 'Shopping' };
    const imported = await onPhone(owner, T + 2 * MINUTE, (db) =>
      deliverNames(db, group, [namedCategory(id, value)]),
    );
    const gone = action === 'permanent deletion';
    if (gone) {
      const deleted = {
        type: 'category',
        id,
        seeded: true,
        created: originalCreation,
        units: {},
        deleted: at(T + 4),
      };
      expect(
        await onPhone(owner, T + 2 * MINUTE, (db) =>
          deliverNames(db, group, [deleted], 2),
        ),
      ).toEqual({ outcome: 'imported' });
    }
    const queued = await unsentOn(owner);
    const [event] = pending;
    await receiveOn(owner, T + 3 * MINUTE, async () => [
      relayed(event.content, {
        id: event.id,
        device: PHONE,
        receivedAtMs: event.content.stamp.ms - HOUR,
      }),
    ]);
    const record = await nameRecord(owner, group, id);
    const projected = await read(owner, (db) => listCategories(db, group));
    const remaining = await unsentOn(owner);
    const later =
      action === 'same spelling'
        ? 'Shopping'
        : action === 'surviving rename'
          ? 'Library'
          : undefined;
    await startOn(owner);
    await openCategories(group);
    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect({
      imported,
      queued,
      remaining,
      unit: record.units.name,
      deleted: !!record.deleted,
      row: projected.filter((row) => row.id === id).map((row) => row.name),
      shown: ['購物', 'Shopping', 'Books', 'Library'].flatMap((name) =>
        screen.queryAllByText(name).map(() => name),
      ),
    }).toEqual({
      imported: { outcome: 'imported' },
      queued: pending,
      remaining: pending.slice(1),
      unit: gone
        ? undefined
        : later
          ? { value: later, stamp: pending[1]?.content.stamp }
          : { value, stamp: incomingStamp },
      deleted: gone,
      row: gone ? [] : [later ?? 'Shopping'],
      shown: gone ? [] : [later ?? (literal ? 'Shopping' : '購物')],
    });
  },
);
