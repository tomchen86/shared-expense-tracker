import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listGroups, renameGroup, type Group } from '../../src/groups';
import {
  listRepayments,
  readRepayment,
  saveRepayment,
  setRepaymentTrashed,
  updateRepayment,
} from '../../src/ledger/repayments';
import type { LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  listUnsentSyncEvents,
  makeReadOnlyCopy,
  readOnlyCopyOf,
  shareGroup,
} from '../../src/sync';
import {
  REPLACE,
  alertsShown,
  chooseFile,
  close,
  exportFrom,
  newPhone,
  nextAlert,
  pressAlertButton,
  removePhones,
  replaceMessage,
  resetPhones,
  startOn,
  taylorsExport,
  writeData,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { selectedTab } from './shell-tabs-app';
import { MINUTE, PHONE } from './sync-app';

// What Import Data says before it replaces a read-only copy that holds repayments the phone
// never sent (BACKUP-11.3): a rejoin would keep those and send them (LEDGER-354.4), and an
// import drops them with the copy. Each test starts the whole app on phones of its own, as
// backup-shared-ledgers.test.tsx does. While the app is closed, the tests record, change
// and delete repayments through the ledger capability, as the repayment form and its
// details do, and make a group a shared ledger or a read-only copy through the sync
// capability, as a first Invite and a removal do.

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
const iso = (ms: number) => new Date(ms).toISOString();

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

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

/**
 * Taylor's phone, device `phone-a`: Brisbane with Casey and Blake, which becomes a shared
 * ledger at T, and Tokyo, which becomes one too when `tokyoShared`.
 */
async function writeSharedBrisbane(on: Phone, tokyoShared = false) {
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
      for (const name of tokyoShared ? ['Brisbane', 'Tokyo'] : ['Brisbane'])
        await shareGroup(database, {
          groupId: (await groupNamed(database, name)).id,
          device: PHONE,
        });
    },
  );
}

/** Records in Brisbane that `from` paid `to` back `amountMinor` USD, and gives the repayment's ID. */
const repaysOn = (
  on: Phone,
  from: string,
  to: string,
  amountMinor: number,
  ms = T + MINUTE,
) =>
  onPhone(on, ms, async (database) => {
    const brisbane = await groupNamed(database, 'Brisbane');
    const before = (await listRepayments(database, brisbane.id)).map(
      ({ id }) => id,
    );
    await saveRepayment(database, {
      spaceId: brisbane.id,
      date: '2026-11-14',
      amountMinor,
      currency: 'USD',
      payer: memberOf(brisbane, from),
      receiver: memberOf(brisbane, to),
    });
    const [added] = (await listRepayments(database, brisbane.id)).filter(
      ({ id }) => !before.includes(id),
    );
    return added.id;
  });

/** Changes the amount of the repayment, as its form does. */
const changesAmountOn = (
  on: Phone,
  id: string,
  amountMinor: number,
  ms = T + 2 * MINUTE,
) =>
  onPhone(on, ms, async (database) => {
    const opened = (await readRepayment(database, id))!;
    const { date, currency, payer, receiver } = opened;
    await updateRepayment(
      database,
      id,
      { date, amountMinor, currency, payer, receiver },
      { values: opened, units: opened.units },
    );
  });

/** Brisbane is a read-only copy on the phone from now on, as after the phone left it. */
const brisbaneBecomesACopy = (on: Phone, ms = T + 3 * MINUTE) =>
  onPhone(on, ms, async (database) =>
    makeReadOnlyCopy(database, (await listGroups(database))[0].id, 'left'),
  );

/** The repayments the phone stores, as [amount, whether it is in the trash], and its unsent events' IDs. */
const storedOn = (on: Phone) =>
  read(on, async (database) => ({
    repayments: (
      await database.all<{ id: string; amountMinor: number; trashed: number }>(
        'SELECT id, amountMinor, trashOrder IS NOT NULL AS trashed FROM repayments ORDER BY rowid',
      )
    ).map((row) => ({ ...row, trashed: row.trashed === 1 })),
    unsent: (await listUnsentSyncEvents(database)).map(({ id }) => id),
    // Brisbane is the phone's first group, whatever it is called by now.
    copy: await readOnlyCopyOf(database, (await listGroups(database))[0].id),
  }));

/** The confirmation's message as written, apart from the space before AM or PM. */
const written = () =>
  (jest.mocked(Alert.alert).mock.calls.at(-1)?.[1] ?? '').replace(
    /[\u202f\u00a0]/g,
    ' ',
  );

/** Starts the app on the phone and picks `file` with Import Data: the alert's title and its message. */
async function chooseOn(on: Phone, file: string, ms = T + 4 * MINUTE) {
  const app = await startOn(on, { now: iso(ms) });
  const before = alertsShown().length;
  await chooseFile(file);
  const [title] = await nextAlert(before + 1);
  const message = written();
  await close(app);
  return { title, message };
}

const TAYLORS_FILE = replaceMessage(
  'Nov 18, 2026 at 2:32 PM',
  '2 groups',
  '3 expenses',
);
const OWN_FILE = (time: string) =>
  replaceMessage(time, '2 groups', '0 expenses');

/** What the confirmation adds when all an import would lose are repayments of read-only copies. */
const lostWithACopy = (count: number) =>
  count === 1
    ? "1 change in your shared groups hasn't been sent yet and will be lost."
    : `${count} changes in your shared groups haven't been sent yet and will be lost.`;

/** What it adds when some of them could still be sent. */
const lost = (count: number) =>
  `${count} changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.`;

test('[BACKUP-11.3] counts a repayment a read-only copy never sent among what the import would lose, without saying how to send it first, and no other unsent change of the copy', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await onPhone(taylors, T + 2 * MINUTE, async (database) =>
    renameGroup(
      database,
      (await groupNamed(database, 'Brisbane')).id,
      'Brissie',
    ),
  );
  await brisbaneBecomesACopy(taylors);
  // The repayment's first event, and the new name.
  expect((await storedOn(taylors)).unsent).toHaveLength(2);

  const { title, message } = await chooseOn(taylors, file);

  expect(title).toBe(REPLACE);
  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
});

test('[BACKUP-11.3] counts each such repayment once, however many of its events wait, one in the trash too', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const first = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await changesAmountOn(taylors, first, 2500);
  const second = await repaysOn(taylors, 'Blake', 'Taylor', 500);
  await onPhone(taylors, T + 2 * MINUTE, (database) =>
    setRepaymentTrashed(database, second, true),
  );
  await brisbaneBecomesACopy(taylors);
  const stored = await storedOn(taylors);
  expect(stored.unsent).toHaveLength(4);
  expect(stored.repayments.map(({ trashed }) => trashed)).toEqual([
    false,
    true,
  ]);

  const { message } = await chooseOn(taylors, file);

  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(2)}`);
});

test('[BACKUP-11.3] counts a repayment of a read-only copy that has no record and no event, as an app from before repayments synced left it', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await onPhone(taylors, T + 2 * MINUTE, async (database) => {
    await database.run(
      "DELETE FROM sync_outbox WHERE json_extract(content, '$.id') = ?",
      [id],
    );
    await database.run(
      "DELETE FROM sync_records WHERE type = 'repayment' AND id = ?",
      [id],
    );
  });
  await brisbaneBecomesACopy(taylors);
  expect((await storedOn(taylors)).unsent).toEqual([]);

  const { message } = await chooseOn(taylors, file);

  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
});

test('[BACKUP-11.3] does not count the unsent change of a repayment the group already has', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  // The group has it: its first event is no longer waiting to be sent.
  await onPhone(taylors, T + MINUTE, (database) =>
    database.run(
      "DELETE FROM sync_outbox WHERE json_extract(content, '$.id') = ?",
      [id],
    ),
  );
  await changesAmountOn(taylors, id, 2500);
  await brisbaneBecomesACopy(taylors);
  expect((await storedOn(taylors)).unsent).toHaveLength(1);

  const { title, message } = await chooseOn(taylors, file);

  expect([title, message]).toEqual([REPLACE, TAYLORS_FILE]);
});

test('[BACKUP-11.3] does not count a repayment the copy never sent when the export file holds the same repayment', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await brisbaneBecomesACopy(taylors);
  const { file } = await exportFrom(taylors, iso(T + 4 * MINUTE));

  const { title, message } = await chooseOn(taylors, file, T + 5 * MINUTE);

  expect([title, message]).toEqual([
    REPLACE,
    OWN_FILE('Nov 18, 2026 at 2:36 PM'),
  ]);
});

test('[BACKUP-11.3] counts a repayment the copy never sent when the export file holds it with another amount', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors);
  const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await changesAmountOn(taylors, id, 2500);
  await brisbaneBecomesACopy(taylors);

  const { title, message } = await chooseOn(taylors, file);

  expect(title).toBe(REPLACE);
  expect(message).toBe(
    `${OWN_FILE('Nov 18, 2026 at 2:33 PM')}\n\n${lostWithACopy(1)}`,
  );
});

test('[BACKUP-11.3] adds such a repayment to the unsent changes of the shared ledgers the phone is in, and then says how to send them first', async () => {
  const taylors = newPhone();
  await writeSharedBrisbane(taylors, true);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await repaysOn(taylors, 'Taylor', 'Casey', 2000, T + 2 * MINUTE);
  await brisbaneBecomesACopy(taylors);
  await onPhone(taylors, T + 3 * MINUTE, async (database) =>
    renameGroup(database, (await groupNamed(database, 'Tokyo')).id, 'Kyoto'),
  );
  expect((await storedOn(taylors)).unsent).toHaveLength(2);

  const { title, message } = await chooseOn(taylors, file);

  expect(title).toBe(REPLACE);
  expect(message).toBe(`${OWN_FILE('Nov 18, 2026 at 2:33 PM')}\n\n${lost(2)}`);
});

describe('once the confirmation has said so', () => {
  /** Taylor's phone with a repayment its read-only copy never sent, the app open on it, and Taylor's export file picked. */
  async function warned() {
    const { file } = await taylorsExport();
    const taylors = newPhone();
    await writeSharedBrisbane(taylors);
    await repaysOn(taylors, 'Taylor', 'Casey', 2000);
    await brisbaneBecomesACopy(taylors);
    const before = await storedOn(taylors);
    expect(before.repayments).toHaveLength(1);
    const app = await startOn(taylors, { now: iso(T + 4 * MINUTE) });
    const shown = alertsShown().length;
    await chooseFile(file);
    const [title] = await nextAlert(shown + 1);
    expect(title).toBe(REPLACE);
    return { taylors, app, before, message: written() };
  }

  test('[BACKUP-11.3] [BACKUP-13.3] Replace then loses the repayment the confirmation counted', async () => {
    const { taylors, app, message } = await warned();

    await pressAlertButton('Replace');
    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await settle();
    await close(app);

    expect(
      await read(taylors, async (database) => ({
        repayments: await listRepayments(database),
        unsent: await listUnsentSyncEvents(database),
      })),
    ).toEqual({ repayments: [], unsent: [] });
    expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
  });

  test('[BACKUP-11.3] [BACKUP-12.1] Cancel then keeps the repayment the confirmation counted, its unsent event, and the read-only copy', async () => {
    const { taylors, app, before, message } = await warned();

    await pressAlertButton('Cancel');
    await close(app);

    const after = await storedOn(taylors);
    expect(after).toEqual(before);
    expect(after.copy).toMatchObject({ reason: 'left' });
    expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
  });
});
