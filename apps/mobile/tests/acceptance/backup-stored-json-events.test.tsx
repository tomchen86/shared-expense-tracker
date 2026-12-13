import * as fs from 'node:fs';
import * as path from 'node:path';
import { ActionSheetIOS, Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listGroups, type Group } from '../../src/groups';
import { listExpenses, saveExpense } from '../../src/ledger/expenses';
import {
  readRepayment,
  saveRepayment,
  updateRepayment,
} from '../../src/ledger/repayments';
import type { LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  makeReadOnlyCopy,
  shareGroup,
} from '../../src/sync';
import {
  REPLACE,
  chooseFile,
  close,
  copyOf,
  edited,
  exportFrom,
  fileWith,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import {
  idIn,
  rowsIn,
  writeKeysTwice,
  type Twice,
} from './backup-stored-json-app';
import { openGroup } from './group-details-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { MINUTE, PHONE, relayed } from './sync-app';
import {
  CLOCK_TEXT,
  DISMISS,
  EXPENSE_CHANGE,
  HOUR,
  blocks,
  openSheet,
} from './sync-unapplied-app';

// As backup-stored-json.test.tsx, for the events a shared ledger stores beside its records:
// those waiting to upload (sync_outbox) and those of this phone that were not applied
// (sync_refusals). The import copies them as the export file holds them (BACKUP-13.3) and
// judges nothing in them. The phone uploads the text of an unsent event as it is stored,
// and the other phones read that text with JSON.parse, as this phone does where it sends,
// checks and takes back an event: an event that writes a key twice is the event with the
// last value. Each test here imports an export file in which one such event writes one key
// twice, the first value differing from the last, with Import Data and Replace, and then
// reads what the phone shows or does where it read that key with SQLite's JSON functions,
// which take the first.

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

/** The heading of a repayment's block on Changes Not Applied (LEDGER-387.1). */
const REPAYMENT_CHANGE = 'Repayment change not applied';

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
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

async function brisbaneIn(database: Database): Promise<Group> {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === 'Brisbane',
  );
  if (group === undefined) throw new Error('No group named Brisbane');
  return group;
}

const memberOf = (group: Group, name: string) =>
  group.members.find((member) => member.name === name)!.id;

/** An event as JSON.parse reads its stored text. */
interface Event {
  type: string;
  id: string;
  stamp: { ms: number };
  units?: Record<string, { value: unknown } | undefined>;
}

/** Whether an event gives an expense the title. */
const titles = (title: string) => (event: Event) =>
  event.type === 'expense' && event.units?.title?.value === title;

/** Whether an event gives a repayment an amount of `amountMinor`. */
const repays = (amountMinor: number) => (event: Event) =>
  event.type === 'repayment' &&
  (event.units?.money?.value as { amountMinor?: number } | undefined)
    ?.amountMinor === amountMinor;

/** Gives the expense of Brisbane titled `from` the title `to`, as its form does. */
const retitlesOn = (on: Phone, ms: number, from: string, to: string) =>
  onPhone(on, ms, async (database, identity) => {
    const brisbane = await brisbaneIn(database);
    const original = (await listExpenses(database, brisbane.id)).find(
      (expense) => expense.title === from,
    )!;
    await saveExpense(
      database,
      identity,
      {
        title: to,
        amountMinor: original.amountMinor,
        currency: original.currency,
        date: original.date,
        note: original.note,
        categoryId: original.category.id,
      },
      original,
      {
        groupId: brisbane.id,
        payerId: original.payments[0].participant,
        participants: original.shares.map((share) => share.participant),
      },
    );
  });

/** Records in Brisbane that Taylor paid `to` back `amountMinor` USD on 2026-11-18. */
async function repay(database: Database, to: string, amountMinor: number) {
  const brisbane = await brisbaneIn(database);
  await saveRepayment(database, {
    spaceId: brisbane.id,
    date: '2026-11-18',
    amountMinor,
    currency: 'USD',
    payer: memberOf(brisbane, 'Taylor'),
    receiver: memberOf(brisbane, to),
  });
}

/**
 * The phone's unsent event that `is` picks comes back in a download that every phone
 * refuses: under its own ID, uploaded by this phone, received an hour before its stamp, so
 * it is not applied for its clock (SYNC-9.1), and the phone takes it back (SYNC-351.1).
 */
const refusesOwnOn = (on: Phone, ms: number, is: (event: Event) => boolean) =>
  onPhone(on, ms, async (database) => {
    const own = (await listUnsentSyncEvents(database)).filter(({ content }) =>
      is(content as Event),
    );
    expect(own).toHaveLength(1);
    const [{ id, groupId, content }] = own;
    await applySyncEvents(database, groupId, [
      relayed(content, {
        id,
        device: PHONE,
        receivedAtMs: content.stamp.ms - HOUR,
      }),
    ]);
  });

// The export files

let exported: { name: string; shared: Buffer; copy: Buffer } | undefined;

/**
 * Two export files of Taylor's phone, device `phone-a`, each exported once for the whole
 * test file; each test gets a copy. Brisbane has Casey and Blake, Dinner of 100.01 USD on
 * 2026-11-18 and Lunch of 60.00 USD the day before, and two repayments from Taylor to
 * Casey, of 10.00 USD and of 20.00 USD, and is a shared ledger since T. Taylor then gave
 * Dinner the title Supper, and a minute later the title Late Supper: two unsent events.
 * Taylor's next two changes came back refused and are changes not applied: Lunch titled
 * Brunch, and the second repayment at 30.00. `shared` is exported then. After it Taylor
 * recorded 50.00 USD paid back to Blake, a third unsent event, and Brisbane became a
 * read-only copy: `copy` is exported then.
 */
async function taylorsFiles(): Promise<{ shared: string; copy: string }> {
  if (exported === undefined) {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
        expenses: [
          {
            title: 'Dinner',
            amount: '100.01',
            date: '2026-11-18',
            group: 'Brisbane',
          },
          {
            title: 'Lunch',
            amount: '60',
            date: '2026-11-17',
            group: 'Brisbane',
          },
        ],
      },
      async (database) => {
        for (const amountMinor of [1000, 2000])
          await repay(database, 'Casey', amountMinor);
        const brisbane = await brisbaneIn(database);
        await shareGroup(database, { groupId: brisbane.id, device: PHONE });
      },
    );
    await retitlesOn(taylors, T + MINUTE, 'Dinner', 'Supper');
    await retitlesOn(taylors, T + 2 * MINUTE, 'Supper', 'Late Supper');
    await retitlesOn(taylors, T + 3 * MINUTE, 'Lunch', 'Brunch');
    await refusesOwnOn(taylors, T + 3 * MINUTE, titles('Brunch'));
    await onPhone(taylors, T + 4 * MINUTE, async (database) => {
      const [{ id }] = await database.all<{ id: string }>(
        'SELECT id FROM repayments WHERE amountMinor = 2000',
      );
      const opened = (await readRepayment(database, id))!;
      await updateRepayment(
        database,
        id,
        { ...opened, amountMinor: 3000 },
        { values: opened, units: opened.units },
      );
    });
    await refusesOwnOn(taylors, T + 4 * MINUTE, repays(3000));
    const shared = await exportFrom(taylors, iso(T + 5 * MINUTE));
    await onPhone(taylors, T + 6 * MINUTE, (database) =>
      repay(database, 'Blake', 5000),
    );
    await onPhone(taylors, T + 7 * MINUTE, async (database) =>
      makeReadOnlyCopy(database, (await brisbaneIn(database)).id, 'left'),
    );
    const copy = await exportFrom(taylors, iso(T + 8 * MINUTE));
    exported = {
      name: path.basename(shared.file),
      shared: fs.readFileSync(shared.file),
      copy: fs.readFileSync(copy.file),
    };
  }
  return {
    shared: fileWith(exported.name, exported.shared),
    copy: fileWith(exported.name, exported.copy),
  };
}

/** The event ID of the one event `table` holds in `file` that `is` picks, as JSON.parse reads it. */
function eventIn(
  file: string,
  table: 'sync_outbox' | 'sync_refusals',
  is: (event: Event) => boolean,
): string {
  const found = rowsIn<{ id: string; content: string }>(
    file,
    `SELECT id, content FROM ${table}`,
  ).filter(({ content }) => is(JSON.parse(content) as Event));
  expect(found).toHaveLength(1);
  return found[0].id;
}

/**
 * A copy of `file` in which that event writes the key of `twice` twice: first with the
 * value given for it, then with the value it has (writeKeysTwice).
 */
function withEventKeyTwice(
  file: string,
  table: 'sync_outbox' | 'sync_refusals',
  is: (event: Event) => boolean,
  twice: Twice,
): string {
  const copy = copyOf(file);
  writeKeysTwice(
    copy,
    { table, column: 'content', where: 'id = ?' },
    [eventIn(copy, table, is)],
    [twice],
  );
  return copy;
}

/**
 * Starts the app on the test's phone, which never ran it, and imports `file` with Import
 * Data: the app asks "Replace All Data?", and Replace is pressed (importFile).
 */
async function importOnNewPhone(file: string) {
  const app = await startOn(phone, { now: iso(T + 9 * MINUTE) });
  await importFile(file);
  return app;
}

// What Changes Not Applied shows right after the import

/** Opens Brisbane's Changes Not Applied and waits for its two blocks. */
async function openChangesNotApplied() {
  await tapTab('Groups');
  await openGroup('Brisbane');
  await openSheet('Brisbane');
  await waitFor(() => expect(blocks()).toHaveLength(2));
}

test("[BACKUP-14.1] [LEDGER-230.5] names the expense a change that was not applied was made to, after an import in which that event writes the ID of its record twice, the first another expense's", async () => {
  const { shared } = await taylorsFiles();
  const file = withEventKeyTwice(shared, 'sync_refusals', titles('Brunch'), [
    ['id'],
    idIn(shared, 'expenses', "title = 'Late Supper'"),
  ]);

  await importOnNewPhone(file);
  await openChangesNotApplied();

  expect(blocks()[0]).toEqual([
    EXPENSE_CHANGE,
    CLOCK_TEXT,
    'EXPENSE',
    'Lunch',
    'YOU ENTERED',
    'Brunch',
    DISMISS,
  ]);
});

test('[BACKUP-14.1] [LEDGER-387.1] names who paid whom in the repayment a change that was not applied was made to, after an import in which that event writes the type of its record twice, the first an expense', async () => {
  const { shared } = await taylorsFiles();
  const file = withEventKeyTwice(shared, 'sync_refusals', repays(3000), [
    ['type'],
    'expense',
  ]);

  await importOnNewPhone(file);
  await openChangesNotApplied();

  expect(blocks()[1]).toEqual([
    REPAYMENT_CHANGE,
    CLOCK_TEXT,
    'REPAYMENT',
    'You paid Casey',
    'YOU ENTERED',
    '$30.00',
    'You paid Casey',
    DISMISS,
  ]);
});

// What the phone does when a later change of its own is not applied

test.each<[string, (file: string) => Twice]>([
  [
    "the ID of its record twice, the first another expense's",
    (file) => [['id'], idIn(file, 'expenses', "title = 'Lunch'")],
  ],
  [
    'the type of its record twice, the first a category',
    () => [['type'], 'category'],
  ],
])(
  '[BACKUP-13.3] [SYNC-351.1] takes an expense back to what its other unsent event gave it when a later change of this phone is not applied, after an import in which that unsent event writes %s',
  async (_, twice) => {
    const { shared } = await taylorsFiles();
    const dinner = idIn(shared, 'expenses', "title = 'Late Supper'");
    const file = withEventKeyTwice(
      shared,
      'sync_outbox',
      titles('Supper'),
      twice(shared),
    );
    await close(await importOnNewPhone(file));

    await refusesOwnOn(phone, T + 10 * MINUTE, titles('Late Supper'));

    expect(
      await read(phone, async (database) =>
        (await listExpenses(database)).map(({ id, title }) => ({ id, title })),
      ),
    ).toContainEqual({ id: dinner, title: 'Supper' });
  },
);

// What the next import's confirmation counts

test.each<[string, (file: string) => Twice]>([
  [
    "the ID of its record twice, the first another repayment's",
    (file) => [['id'], idIn(file, 'repayments', 'amountMinor = 1000')],
  ],
  [
    'the type of its record twice, the first an expense',
    () => [['type'], 'expense'],
  ],
  ['its stamp twice, the first no stamp', () => [['stamp'], 'bad']],
  ['its units twice, the first no units', () => [['units'], 'none']],
])(
  '[BACKUP-11.3] counts a repayment a read-only copy never sent as a change the next import would lose, after an import in which the unsent event that recorded it writes %s',
  async (_, twice) => {
    const { copy } = await taylorsFiles();
    const file = withEventKeyTwice(
      copy,
      'sync_outbox',
      repays(5000),
      twice(copy),
    );
    // A file that no longer holds the repayment: an import of it would lose the repayment
    // the copy never sent, and nothing else.
    const without = edited(copy, 'DELETE FROM repayments');
    await importOnNewPhone(file);
    await tapTab('Settings');

    await chooseFile(without);

    const [title, message] = await nextAlert(2);
    expect(title).toBe(REPLACE);
    // As nextAlert gives it, with the blank line before the paragraph as one space; the
    // paragraph has only its first sentence, as for a read-only copy.
    expect(message).toMatch(
      /^This file was exported on .* This cannot be undone\. 1 change in your shared groups hasn't been sent yet and will be lost\.$/,
    );
  },
);
