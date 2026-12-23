import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act, waitFor } from '@testing-library/react-native';
import { writeExportFile } from '../../src/backup/export';
import { importData, readExportFile } from '../../src/backup/import';
import {
  idIn,
  rowsIn,
  writeKeysTwice,
  type Twice,
} from './backup-stored-json-app';
import { showGroup } from './group-balances-app';
import { linesIn } from './ledger-expense-list-app';
import {
  addGroupExpense,
  groupCard,
  groupCards,
} from './ledger-group-expense-app';
import { recordRepayment, repaymentRowOn } from './ledger-repayment-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import {
  goOffline,
  goOnline,
  mistakes,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { settle } from './shell-appearance-app';
import {
  YOU,
  appDatabase,
  eachTestGetsAPhone,
  groupId,
  unsent,
} from './sync-app';
import {
  apiEvent,
  plaintextByThisPhone,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import { hasClock } from './sync-status-app';

// As backup-stored-json-events.test.tsx, for the clock on the card of an expense and on the
// row of a repayment that is not uploaded yet (LEDGER-240.1, LEDGER-388.1): the phone marks
// what its unsent events change. No card shows a clock in a build that names no API, so
// these run as ledger-unsent-clock.test.tsx does: the whole app, with Brisbane a shared
// ledger that syncs with an event API a test can take offline. Those tests give the app no
// file picker, so the export file is written, checked and imported through the backup
// capability's own functions, on the app's own connection, as in
// backup-stored-json-add-back.test.tsx: `readExportFile` resolves for a file that Import
// Data answers with "Replace All Data?", and `importData` is its Replace. The last test
// reads what the phone uploads of such an event once it has a network again (SYNC-67.2).

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

jest.mock('../../src/storage/expo-files', () => ({
  openDatabaseFile: (file: string) =>
    jest
      .requireActual<typeof import('../../src/storage/node')>(
        '../../src/storage/node',
      )
      .openNodeDatabase(file),
}));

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

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('backup-stored-json-unsent-clock-');

let outside = '';

beforeEach(() => {
  resetWorld();
  startEventApi();
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'stored-json-file-'));
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  fs.rmSync(outside, { recursive: true, force: true });
  expect(wrong).toEqual([]);
});

/** Waits until the phone has no unsent event left. */
const expectAllUploaded = () =>
  waitFor(async () => expect(await unsent()).toEqual([]));

/** Adds an expense of 100.01 to Brisbane: Casey pays, split between Blake, Taylor and Casey. */
const add = (title: string) =>
  addGroupExpense({
    group: 'Brisbane',
    title,
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });

/** An unsent event as JSON.parse reads its stored text. */
interface Event {
  units?: Record<string, { value: unknown } | undefined>;
}

/**
 * Makes the one unsent event of the export file `file` that `is` picks write the key of
 * `twice` twice: first with the value given for it, then with the value it has
 * (writeKeysTwice).
 */
function writeEventKeyTwice(
  file: string,
  is: (event: Event) => boolean,
  twice: Twice,
) {
  const found = rowsIn<{ id: string; content: string }>(
    file,
    'SELECT id, content FROM sync_outbox',
  ).filter(({ content }) => is(JSON.parse(content) as Event));
  expect(found).toHaveLength(1);
  writeKeysTwice(
    file,
    { table: 'sync_outbox', column: 'content', where: 'id = ?' },
    [found[0].id],
    [twice],
  );
}

/**
 * Imports the export file on the phone the app runs on, which wrote it: the file is one
 * Import Data answers with "Replace All Data?", and the import is its Replace. Then shows
 * Brisbane, once it no longer has Taxi, which was added after the export.
 */
async function importOnThisPhone(file: string) {
  await expect(readExportFile(appDatabase(), file)).resolves.toMatchObject({
    groups: 1,
    memberOf: [],
  });
  await act(async () => {
    await importData(appDatabase(), file, (replace) =>
      appDatabase().transaction(replace),
    );
  });
  await settle();
  await showGroup('Brisbane');
  await waitFor(() =>
    expect(
      groupCards('Brisbane').map((shown) => linesIn(shown)[0]),
    ).not.toContain('Taxi'),
  );
}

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
  '[BACKUP-13.4] [LEDGER-240.1] draws the clock on the card of the expense an unsent event adds, and on no other card, after an import in which that event writes %s',
  async (_, twice) => {
    await startSynced();
    await add('Lunch');
    await expectAllUploaded();
    goOffline();
    await add('Dinner');
    expect(await unsent()).toHaveLength(1);
    const file = await writeExportFile(appDatabase(), outside);
    await add('Taxi');
    writeEventKeyTwice(
      file,
      (event) => event.units?.title?.value === 'Dinner',
      twice(file),
    );

    await importOnThisPhone(file);

    expect(
      ['Dinner', 'Lunch'].map((title) =>
        hasClock(groupCard('Brisbane', title)),
      ),
    ).toEqual([true, false]);
  },
);

test.each<[string, (file: string) => Twice]>([
  [
    "the ID of its record twice, the first another repayment's",
    (file) => [['id'], idIn(file, 'repayments', 'amountMinor = 5000')],
  ],
  [
    'the type of its record twice, the first an expense',
    () => [['type'], 'expense'],
  ],
])(
  '[BACKUP-13.4] [LEDGER-388.1] draws the clock on the row of the repayment an unsent event records, and on no other row, after an import in which that event writes %s',
  async (_, twice) => {
    await startSynced();
    // A group's screen offers a repayment once it has a balance.
    await add('Dinner');
    await recordRepayment('Brisbane', { to: 'Casey', amount: '50.00' });
    await expectAllUploaded();
    goOffline();
    await recordRepayment('Brisbane', { to: 'Blake', amount: '30.00' });
    expect(await unsent()).toHaveLength(1);
    const file = await writeExportFile(appDatabase(), outside);
    await add('Taxi');
    writeEventKeyTwice(
      file,
      (event) =>
        (event.units?.money?.value as { amountMinor?: number } | undefined)
          ?.amountMinor === 3000,
      twice(file),
    );

    await importOnThisPhone(file);

    expect(
      ['You paid Blake', 'You paid Casey'].map((title) =>
        hasClock(repaymentRowOn('Brisbane', title)),
      ),
    ).toEqual([true, false]);
  },
);

test('[SYNC-67.2] [BACKUP-60.1] uploads as its plaintext the JSON of what an unsent event holds, with its record ID written once, after an import in which that event writes the ID of its record twice', async () => {
  await startSynced();
  await add('Lunch');
  await expectAllUploaded();
  goOffline();
  await add('Dinner');
  expect(await unsent()).toHaveLength(1);
  const file = await writeExportFile(appDatabase(), outside);
  await add('Taxi');
  writeEventKeyTwice(file, (event) => event.units?.title?.value === 'Dinner', [
    ['id'],
    idIn(file, 'expenses', "title = 'Lunch'"),
  ]);
  const [{ id, content }] = rowsIn<{ id: string; content: string }>(
    file,
    'SELECT id, content FROM sync_outbox',
  );
  const held = JSON.stringify(JSON.parse(content));
  expect(held).not.toBe(content);
  expect(JSON.parse(held)).toMatchObject({
    id: idIn(file, 'expenses', "title = 'Dinner'"),
  });

  await importOnThisPhone(file);
  goOnline();
  await leaveAndComeBack();
  await expectAllUploaded();

  const brisbane = await groupId('Brisbane');
  const sent = apiEvent(brisbane, id);
  expect(sent).toBeDefined();
  expect(await plaintextByThisPhone(brisbane, 1, sent!)).toBe(held);
});
