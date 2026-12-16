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

/** Brisbane with Casey and Blake, and Tokyo. */
const TWO_GROUPS = { Brisbane: ['Casey', 'Blake'], Tokyo: [] };

/**
 * Taylor's phone, device `phone-a`, with `groups` and their other members. Each of
 * `shared` becomes a shared ledger at T.
 */
async function writeGroups(
  on: Phone,
  groups: Record<string, string[]> = TWO_GROUPS,
  shared = ['Brisbane'],
) {
  jest.useFakeTimers();
  jest.setSystemTime(T);
  await writeData(
    on,
    {
      name: 'Taylor',
      groups: Object.entries(groups).map(([name, members]) => ({
        name,
        members,
      })),
    },
    async (database) => {
      for (const name of shared)
        await shareGroup(database, {
          groupId: (await groupNamed(database, name)).id,
          device: PHONE,
        });
    },
  );
}

/**
 * Records that `from` paid `to` back `amountMinor` USD on 2026-11-14, in Brisbane unless
 * `group` says where, and gives the repayment's ID.
 */
const repaysOn = (
  on: Phone,
  from: string,
  to: string,
  amountMinor: number,
  ms = T + MINUTE,
  group = 'Brisbane',
) =>
  onPhone(on, ms, async (database) => {
    const { id: spaceId, members } = await groupNamed(database, group);
    const before = (await listRepayments(database, spaceId)).map(
      ({ id }) => id,
    );
    await saveRepayment(database, {
      spaceId,
      date: '2026-11-14',
      amountMinor,
      currency: 'USD',
      payer: members.find(({ name }) => name === from)!.id,
      receiver: members.find(({ name }) => name === to)!.id,
    });
    const [added] = (await listRepayments(database, spaceId)).filter(
      ({ id }) => !before.includes(id),
    );
    return added.id;
  });

/** What a test changes in a repayment of Brisbane: the payer and the receiver by name. */
interface Change {
  date?: string;
  amountMinor?: number;
  currency?: string;
  from?: string;
  to?: string;
}

/** Changes the repayment of Brisbane (whatever Brisbane is called by now), as its form does. */
const changesOn = (
  on: Phone,
  id: string,
  { from, to, ...change }: Change,
  ms = T + 2 * MINUTE,
) =>
  onPhone(on, ms, async (database) => {
    const opened = (await readRepayment(database, id))!;
    const [brisbane] = await listGroups(database);
    const { date, amountMinor, currency, payer, receiver } = opened;
    await updateRepayment(
      database,
      id,
      {
        date,
        amountMinor,
        currency,
        payer: from === undefined ? payer : memberOf(brisbane, from),
        receiver: to === undefined ? receiver : memberOf(brisbane, to),
        ...change,
      },
      { values: opened, units: opened.units },
    );
  });

/** Moves the repayment to the trash, as Delete in its details does. */
const deletesOn = (on: Phone, id: string, ms = T + 2 * MINUTE) =>
  onPhone(on, ms, (database) => setRepaymentTrashed(database, id, true));

/**
 * The group has what the phone has written of the repayment so far: none of its events
 * waits to be sent any more.
 */
const sendsOn = (on: Phone, id: string) =>
  onPhone(on, T + MINUTE, (database) =>
    database.run(
      "DELETE FROM sync_outbox WHERE json_extract(content, '$.id') = ?",
      [id],
    ),
  );

/**
 * Leaves the repayment as an app from before repayments synced left it: stored, with no
 * record and no event.
 */
const forgetsRecordOn = (on: Phone, id: string) =>
  onPhone(on, T + MINUTE, async (database) => {
    await database.run(
      "DELETE FROM sync_outbox WHERE json_extract(content, '$.id') = ?",
      [id],
    );
    await database.run(
      "DELETE FROM sync_records WHERE type = 'repayment' AND id = ?",
      [id],
    );
  });

/** The units the phone's data holds for the repayment, sorted, and how many of its events wait. */
const recordOn = (on: Phone, id: string) =>
  read(on, async (database) => {
    const [row] = await database.all<{ record: string }>(
      "SELECT record FROM sync_records WHERE type = 'repayment' AND id = ?",
      [id],
    );
    return {
      units:
        row === undefined
          ? undefined
          : Object.keys(
              (JSON.parse(row.record) as { units: object }).units,
            ).sort(),
      waiting: (await listUnsentSyncEvents(database)).filter(
        ({ content }) => (content as { id?: string }).id === id,
      ).length,
    };
  });

/** The group named `name` is a read-only copy on the phone from now on, as after the phone left it. */
const becomesACopy = (on: Phone, name = 'Brisbane', ms = T + 5 * MINUTE) =>
  onPhone(on, ms, async (database) =>
    makeReadOnlyCopy(database, (await groupNamed(database, name)).id, 'left'),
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
async function chooseOn(on: Phone, file: string, ms = T + 6 * MINUTE) {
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
const OWN_FILE = (time: string, groups = '2 groups') =>
  replaceMessage(time, groups, '0 expenses');

/** What the confirmation adds when all an import would lose are repayments of read-only copies. */
const lostWithACopy = (count: number) =>
  count === 1
    ? "1 change in your shared groups hasn't been sent yet and will be lost."
    : `${count} changes in your shared groups haven't been sent yet and will be lost.`;

/** What it adds when some of them could still be sent. */
const lost = (count: number) =>
  count === 1
    ? "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again."
    : `${count} changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.`;

/**
 * States of a repayment of Brisbane that the group does not have whole, each built while
 * Brisbane is a shared ledger: what the phone's data then holds for it, and how many of its
 * events wait.
 */
const NOT_WHOLE: [
  string,
  (on: Phone, id: string) => Promise<unknown>,
  { units: string[] | undefined; waiting: number },
][] = [
  [
    'one with no record and no event, as an app from before repayments synced left it',
    forgetsRecordOn,
    { units: undefined, waiting: 0 },
  ],
  [
    'one whose record has only the units of a change that was not sent',
    async (on, id) => {
      await forgetsRecordOn(on, id);
      await changesOn(on, id, { amountMinor: 2500 });
    },
    { units: ['money'], waiting: 1 },
  ],
  [
    'one whose record lacks units, with the units it has sent',
    async (on, id) => {
      await forgetsRecordOn(on, id);
      await changesOn(on, id, { amountMinor: 2500 });
      await sendsOn(on, id);
    },
    { units: ['money'], waiting: 0 },
  ],
];

test('[BACKUP-11.3] counts a repayment a read-only copy never sent among what the import would lose, without saying how to send it first, and no other unsent change of the copy', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeGroups(taylors);
  await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await onPhone(taylors, T + 2 * MINUTE, async (database) =>
    renameGroup(
      database,
      (await groupNamed(database, 'Brisbane')).id,
      'Brissie',
    ),
  );
  await becomesACopy(taylors, 'Brissie');
  // The repayment's first event, and the new name.
  expect((await storedOn(taylors)).unsent).toHaveLength(2);

  const { title, message } = await chooseOn(taylors, file);

  expect(title).toBe(REPLACE);
  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
});

test('[BACKUP-11.3] counts each such repayment once, however many of its events wait, one in the trash too', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeGroups(taylors);
  const first = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await changesOn(taylors, first, { amountMinor: 2500 });
  const second = await repaysOn(taylors, 'Blake', 'Taylor', 500);
  await deletesOn(taylors, second);
  await becomesACopy(taylors);
  const stored = await storedOn(taylors);
  expect(stored.unsent).toHaveLength(4);
  expect(stored.repayments.map(({ trashed }) => trashed)).toEqual([
    false,
    true,
  ]);

  const { message } = await chooseOn(taylors, file);

  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(2)}`);
});

test('[BACKUP-11.3] counts a repayment the copy never sent whose every unit a later unsent event wrote again: its amount and its date changed, then moved to the trash', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeGroups(taylors);
  const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  // Each change is based on what recording it wrote, which waits to be sent too.
  await changesOn(taylors, id, { amountMinor: 2500 });
  await changesOn(taylors, id, { date: '2026-11-15' }, T + 3 * MINUTE);
  await deletesOn(taylors, id, T + 4 * MINUTE);
  await becomesACopy(taylors);
  expect(await recordOn(taylors, id)).toEqual({
    units: ['date', 'money', 'trashed'],
    waiting: 4,
  });

  const { message } = await chooseOn(taylors, file);

  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
});

test.each(NOT_WHOLE)(
  '[BACKUP-11.3] counts a repayment of a read-only copy that the group does not have whole: %s',
  async (_which, leave, held) => {
    const { file } = await taylorsExport();
    const taylors = newPhone();
    await writeGroups(taylors);
    const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
    await leave(taylors, id);
    await becomesACopy(taylors);
    expect(await recordOn(taylors, id)).toEqual(held);

    const { message } = await chooseOn(taylors, file);

    expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
  },
);

test('[BACKUP-11.3] counts a repayment of a read-only copy whose record is whole when the group has only some of its units: the events of the others were not sent', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeGroups(taylors);
  const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await forgetsRecordOn(taylors, id);
  await changesOn(taylors, id, { amountMinor: 2500 });
  // The group has the amount. The date and the deletion were written after that.
  await sendsOn(taylors, id);
  await changesOn(taylors, id, { date: '2026-11-15' }, T + 3 * MINUTE);
  await deletesOn(taylors, id, T + 4 * MINUTE);
  await becomesACopy(taylors);
  expect(await recordOn(taylors, id)).toEqual({
    units: ['date', 'money', 'trashed'],
    waiting: 2,
  });

  const { message } = await chooseOn(taylors, file);

  expect(message).toBe(`${TAYLORS_FILE}\n\n${lostWithACopy(1)}`);
});

test('[BACKUP-11.3] does not count the unsent change of a repayment the group already has', async () => {
  const { file } = await taylorsExport();
  const taylors = newPhone();
  await writeGroups(taylors);
  const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  // The group has it: its first event is no longer waiting to be sent.
  await sendsOn(taylors, id);
  await changesOn(taylors, id, { amountMinor: 2500 });
  await becomesACopy(taylors);
  expect((await storedOn(taylors)).unsent).toHaveLength(1);

  const { title, message } = await chooseOn(taylors, file);

  expect([title, message]).toEqual([REPLACE, TAYLORS_FILE]);
});

test('[BACKUP-11.3] does not count a repayment the copy never sent when the export file holds the same repayment', async () => {
  const taylors = newPhone();
  await writeGroups(taylors);
  await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  await becomesACopy(taylors);
  const { file } = await exportFrom(taylors, iso(T + 6 * MINUTE));

  const { title, message } = await chooseOn(taylors, file, T + 7 * MINUTE);

  expect([title, message]).toEqual([
    REPLACE,
    OWN_FILE('Nov 18, 2026 at 2:38 PM'),
  ]);
});

test.each<[string, (on: Phone, id: string) => Promise<unknown>]>([
  ['with another amount', (on, id) => changesOn(on, id, { amountMinor: 2500 })],
  ['with another date', (on, id) => changesOn(on, id, { date: '2026-11-15' })],
  ['with another payer', (on, id) => changesOn(on, id, { from: 'Blake' })],
  ['with another receiver', (on, id) => changesOn(on, id, { to: 'Blake' })],
  ['in another currency', (on, id) => changesOn(on, id, { currency: 'EUR' })],
  ['out of the trash, while the phone has it in the trash', deletesOn],
])(
  '[BACKUP-11.3] counts a repayment the copy never sent when the export file holds it %s',
  async (_what, change) => {
    const taylors = newPhone();
    await writeGroups(taylors);
    const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
    const { file } = await exportFrom(taylors, iso(T + MINUTE));
    await change(taylors, id);
    await becomesACopy(taylors);

    const { title, message } = await chooseOn(taylors, file);

    expect(title).toBe(REPLACE);
    expect(message).toBe(
      `${OWN_FILE('Nov 18, 2026 at 2:33 PM')}\n\n${lostWithACopy(1)}`,
    );
  },
);

test('[BACKUP-11.3] counts a repayment the copy never sent when the export file holds only another one with the same payer, receiver, amount, currency, date and trash state', async () => {
  const taylors = newPhone();
  await writeGroups(taylors);
  await repaysOn(taylors, 'Taylor', 'Casey', 2000);
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await repaysOn(taylors, 'Taylor', 'Casey', 2000, T + 2 * MINUTE);
  await becomesACopy(taylors);
  const stored = await storedOn(taylors);
  expect(
    stored.repayments.map(({ amountMinor, trashed }) => [amountMinor, trashed]),
  ).toEqual([
    [2000, false],
    [2000, false],
  ]);
  expect(stored.unsent).toHaveLength(2);

  const { title, message } = await chooseOn(taylors, file);

  expect(title).toBe(REPLACE);
  expect(message).toBe(
    `${OWN_FILE('Nov 18, 2026 at 2:33 PM')}\n\n${lostWithACopy(1)}`,
  );
});

test('[BACKUP-11.3] adds the repayments of every read-only copy to the unsent changes of the shared ledgers the phone is in, counts a repayment waiting in such a ledger by its event only, and then says how to send them first', async () => {
  const taylors = newPhone();
  const all = { ...TWO_GROUPS, Tokyo: ['Dana'], Paris: ['Erin'] };
  await writeGroups(taylors, all, Object.keys(all));
  const { file } = await exportFrom(taylors, iso(T + MINUTE));
  await repaysOn(taylors, 'Taylor', 'Casey', 2000, T + 2 * MINUTE);
  await repaysOn(taylors, 'Erin', 'Taylor', 700, T + 2 * MINUTE, 'Paris');
  await becomesACopy(taylors, 'Brisbane');
  await becomesACopy(taylors, 'Paris');
  // Tokyo still syncs: its repayment is one unsent event, and no more than that.
  await repaysOn(taylors, 'Taylor', 'Dana', 300, T + 5 * MINUTE, 'Tokyo');
  expect((await storedOn(taylors)).unsent).toHaveLength(3);

  const { title, message } = await chooseOn(taylors, file);

  expect(title).toBe(REPLACE);
  expect(message).toBe(
    `${OWN_FILE('Nov 18, 2026 at 2:33 PM', '3 groups')}\n\n${lost(3)}`,
  );
});

describe('in a shared ledger the phone is in', () => {
  // Without the state the first one is in after a change, which an unsent event already counts.
  const NO_EVENT = NOT_WHOLE.filter(([, , { waiting }]) => waiting === 0);

  test.each(NO_EVENT)(
    '[BACKUP-11.3] counts a repayment the group does not have whole and no unsent event points at, and says how to send it first: %s',
    async (_which, leave, held) => {
      const taylors = newPhone();
      await writeGroups(taylors);
      const { file } = await exportFrom(taylors, iso(T + MINUTE));
      const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
      await leave(taylors, id);
      expect(await recordOn(taylors, id)).toEqual(held);
      expect((await storedOn(taylors)).copy).toBeUndefined();

      const { title, message } = await chooseOn(taylors, file);

      expect(title).toBe(REPLACE);
      expect(message).toBe(
        `${OWN_FILE('Nov 18, 2026 at 2:33 PM')}\n\n${lost(1)}`,
      );
    },
  );

  test('[BACKUP-11.3] does not count such a repayment when the export file holds the same repayment', async () => {
    const taylors = newPhone();
    await writeGroups(taylors);
    const id = await repaysOn(taylors, 'Taylor', 'Casey', 2000);
    await forgetsRecordOn(taylors, id);
    const { file } = await exportFrom(taylors, iso(T + 2 * MINUTE));

    const { title, message } = await chooseOn(taylors, file);

    expect([title, message]).toEqual([
      REPLACE,
      OWN_FILE('Nov 18, 2026 at 2:34 PM'),
    ]);
  });
});

describe('once the confirmation has said so', () => {
  /** Taylor's phone with a repayment its read-only copy never sent, the app open on it, and Taylor's export file picked. */
  async function warned() {
    const { file } = await taylorsExport();
    const taylors = newPhone();
    await writeGroups(taylors);
    await repaysOn(taylors, 'Taylor', 'Casey', 2000);
    await becomesACopy(taylors);
    const before = await storedOn(taylors);
    expect(before.repayments).toHaveLength(1);
    const app = await startOn(taylors, { now: iso(T + 6 * MINUTE) });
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
