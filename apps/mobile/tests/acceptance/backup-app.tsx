import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert, Text, type AlertButton } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ensureDefaultCategories } from '../../src/categories';
import { listGroups, removeGroupMember } from '../../src/groups';
import { groupMigrations } from '../../src/groups/migrations';
import {
  appMigrations,
  useChartType,
  useLocalIdentity,
  type LocalIdentity,
} from '../../src/shell';
import {
  expenseIndexMigration,
  paymentMarksMigration,
  personalExpenseItemsMigration,
} from '../../src/ledger/migrations';
import { applySeed, type Seed } from '../../src/shell/e2e-seed';
import { useAppearanceOption } from '../../src/shell/local-data-gate';
import {
  ensureLocalIdentity,
  saveLocalAppearance,
  saveLocalChartType,
} from '../../src/shell/identity';
import {
  initializeDatabase,
  runMigrations,
  type Database,
  type SqlExecutor,
  type SqlValue,
} from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { setPhoneClock } from './ledger-expense-app';
import { settle } from './shell-appearance-app';
import { push, selectedTab, startApp } from './shell-tabs-app';

// The backup tests start the whole app and stand in for the phone around it
// (ADR-0020): the phone database, a file of the phone the test picks; the phone's
// temporary files, share sheet and file picker, which the test file puts in place of
// src/storage/expo-files; the clock and time zone, as in the expense form tests; and
// the network. A test keeps what the app handed to the share sheet as a file outside
// the phone, as a user who saves it would, and hands a file to the picker the same
// way. An export file is a SQLite database (BACKUP-3.1), so the tests read it, and
// make the damaged and edited ones, with node:sqlite.

// Phones

export interface Phone {
  /** The phone database file. */
  database: string;
  /** Where the phone keeps temporary files. */
  temporary: string;
}

let root = '';
let count = 0;
const cleanups: (() => void)[] = [];

/** A new, empty directory outside any phone, where a user keeps files. */
function outside(): string {
  const directory = path.join(root, `outside-${++count}`);
  fs.mkdirSync(directory, { recursive: true });
  return directory;
}

/** A phone on which the app has never started. */
export function newPhone(): Phone {
  const directory = path.join(root, `phone-${++count}`);
  const temporary = path.join(directory, 'temporary');
  fs.mkdirSync(temporary, { recursive: true });
  return { database: path.join(directory, 'app.db'), temporary };
}

/** Every temporary file on the phone, by its path under the phone's temporary directory. */
export const temporaryFiles = (phone: Phone) =>
  fs
    .readdirSync(phone.temporary, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) =>
      path.relative(phone.temporary, path.join(entry.parentPath, entry.name)),
    );

// The phone the app runs on

const WRITE = /^\s*(INSERT|UPDATE|DELETE|REPLACE|CREATE|DROP|ALTER|VACUUM)\b/i;

const running = {
  phone: undefined as Phone | undefined,
  /** The app's connection, without the gate below. */
  database: undefined as Database | undefined,
  beforeWrite: (): Promise<void> => Promise.resolve(),
  /** Called as the app hands each statement to its connection, before the statement is queued. */
  onStatement: undefined as (() => void) | undefined,
  /** Called as the app starts a transaction, which begins once what this returns is done. */
  onTransaction: undefined as (() => Promise<void> | undefined) | undefined,
  filesOpened: [] as Database[],
};

/**
 * `database` with every statement that changes rows or schema behind `beforeWrite`.
 * The app's own connection also reports each statement it is handed, and each transaction.
 */
function gated(database: Database, isAppConnection: boolean): Database {
  const before = async (sql: string) => {
    if (isAppConnection) running.onStatement?.();
    if (WRITE.test(sql)) await running.beforeWrite();
  };
  const gate = <T extends SqlExecutor>(executor: T): T => ({
    ...executor,
    exec: async (sql: string) => {
      await before(sql);
      return executor.exec(sql);
    },
    run: async (sql: string, parameters?: readonly SqlValue[]) => {
      await before(sql);
      return executor.run(sql, parameters);
    },
    all: async <R,>(sql: string, parameters?: readonly SqlValue[]) => {
      await before(sql);
      return executor.all<R>(sql, parameters);
    },
  });
  return {
    ...gate(database),
    transaction: <R,>(work: (transaction: SqlExecutor) => Promise<R>) => {
      const begin = () =>
        database.transaction((transaction) => work(gate(transaction)));
      const change = isAppConnection ? running.onTransaction?.() : undefined;
      return change ? change.then(begin) : begin();
    },
  };
}

/** `text` as a phone reads it from a TEXT column: up to its first NUL. */
const asIOSReads = (value: unknown) =>
  typeof value === 'string' && value.includes('\u0000')
    ? value.slice(0, value.indexOf('\u0000'))
    : value;

/**
 * `database` with every text it reads cut at its first NUL, as expo-sqlite reads a TEXT
 * column: on iOS with `String(cString:)` (SQLiteColumnValue.swift), on Android by handing
 * the text to fbjni's `make_jstring`, which measures it up to its first NUL
 * (NativeStatementBinding.cpp). `SELECT title` gives `Din` for `Din` + NUL + `ner`, while
 * `hex(title)` and `instr(title, char(0))` see the whole text. A file an import opens is
 * read this way unless the test asks for a reader that returns every byte
 * (`readEveryByteOfFiles`).
 */
function readAsOnIOS(database: Database): Database {
  const cut = <T extends SqlExecutor>(executor: T): T => ({
    ...executor,
    all: async <R,>(sql: string, parameters?: readonly SqlValue[]) =>
      (await executor.all<Record<string, unknown>>(sql, parameters)).map(
        (row) =>
          Object.fromEntries(
            Object.entries(row).map(([column, value]) => [
              column,
              asIOSReads(value),
            ]),
          ) as R,
      ),
  });
  return {
    ...cut(database),
    transaction: <R,>(work: (transaction: SqlExecutor) => Promise<R>) =>
      database.transaction((transaction) => work(cut(transaction))),
  };
}

function runningPhone(): Phone {
  if (running.phone === undefined) throw new Error('No phone is running');
  return running.phone;
}

/** Stands in for src/storage/expo: the database of the phone the app runs on. */
export async function openPhoneDatabase(): Promise<Database> {
  running.database = openNodeDatabase(runningPhone().database);
  return gated(running.database, true);
}

export function allowWrites() {
  running.beforeWrite = () => Promise.resolve();
}

/** Every write fails, to the phone database and to any file, as on a full disk. */
export function failWrites() {
  running.beforeWrite = () => Promise.reject(new Error('disk full'));
}

/** Lets the next `allowed` writes through and fails every write after them. */
export function failWritesAfter(allowed: number) {
  let left = allowed;
  running.beforeWrite = () =>
    left-- > 0 ? Promise.resolve() : Promise.reject(new Error('disk full'));
}

/** Every write waits until `release` is called. */
export function holdWrites() {
  let release: () => void = () => undefined;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  running.beforeWrite = () => held;
  return {
    release: async () => {
      await act(async () => release());
      await settle();
    },
  };
}

/**
 * Runs `work` on the connection of the app that is running, where it takes its turn with
 * what the app itself reads and writes.
 */
export const inTheApp = <R,>(work: (database: Database) => Promise<R>) =>
  work(running.database!);

/**
 * Runs `change` on the app's own connection just before the app's statement number
 * `position`, counting from now, so the change is queued ahead of that statement.
 * The returned function says whether the app got that far, once the change is saved.
 */
export function beforeStatement(
  position: number,
  change: (database: Database) => Promise<void>,
) {
  let seen = 0;
  let saved: Promise<void> | undefined;
  running.onStatement = () => {
    if (++seen !== position) return;
    running.onStatement = undefined;
    saved = change(running.database!);
  };
  return async () => {
    running.onStatement = undefined;
    await saved;
    return saved !== undefined;
  };
}

/**
 * Runs `change` on the app's own connection just before the app's transaction number
 * `position`, counting from now, begins: the app has already read whatever it reads ahead
 * of that transaction, and nothing it reads inside it. The returned function says whether
 * the app got that far.
 */
export function beforeTransaction(
  position: number,
  change: (database: Database) => Promise<void>,
) {
  let seen = 0;
  running.onTransaction = () => {
    if (++seen !== position) return undefined;
    running.onTransaction = undefined;
    return change(running.database!);
  };
  return () => {
    running.onTransaction = undefined;
    return seen >= position;
  };
}

// The phone's temporary files, share sheet and file picker

export interface SharedFile {
  /** The name of the file the app handed to the share sheet. */
  name: string;
  /** Where the app keeps that file on the phone. */
  onPhone: string;
  /** The copy the share sheet took, outside the phone. */
  copy: string;
}

const HELD = Symbol('held');

const system = {
  noRoomForTemporaryFiles: false,
  temporaryFilesCannotBeRemoved: false,
  removalsTried: 0,
  shareSheet: 'shares' as 'shares' | 'cancels' | 'cannot open' | 'stays open',
  closeShareSheet: undefined as (() => void) | undefined,
  shared: [] as SharedFile[],
  filePicker: 'opens' as 'opens' | 'cannot open' | 'cannot hand over the file',
  pick: undefined as string | undefined | typeof HELD,
  answerPicker: undefined as ((file: string | undefined) => void) | undefined,
  pickerOpened: 0,
  readsFilesWhole: false,
};

/** Stands in for src/storage/expo-files on the phone the app runs on. */
export const phoneFiles = {
  async createTemporaryDirectory() {
    if (system.noRoomForTemporaryFiles) throw new Error('No space left');
    return fs.mkdtempSync(path.join(runningPhone().temporary, 'made-'));
  },
  async removeTemporaryFiles() {
    system.removalsTried += 1;
    if (system.temporaryFilesCannotBeRemoved)
      throw new Error('The temporary files cannot be removed');
    const { temporary } = runningPhone();
    for (const name of fs.readdirSync(temporary))
      fs.rmSync(path.join(temporary, name), { recursive: true, force: true });
  },
  async removePath(target: string) {
    fs.rmSync(target, { recursive: true, force: true });
  },
  async openDatabaseFile(file: string) {
    const database = openNodeDatabase(file);
    running.filesOpened.push(database);
    return system.readsFilesWhole
      ? gated(database, false)
      : readAsOnIOS(gated(database, false));
  },
  async shareFile(file: string) {
    if (system.shareSheet === 'cannot open')
      throw new Error('The share sheet cannot open');
    // The share sheet reads the file as it opens: a file that is not there fails here.
    const copy = path.join(outside(), path.basename(file));
    fs.copyFileSync(file, copy);
    system.shared.push({ name: path.basename(file), onPhone: file, copy });
    if (system.shareSheet === 'stays open')
      await new Promise<void>((resolve) => {
        system.closeShareSheet = resolve;
      });
  },
  async pickFile() {
    if (system.filePicker === 'cannot open')
      throw new Error('The file picker cannot open');
    system.pickerOpened += 1;
    const picked =
      system.pick === HELD
        ? await new Promise<string | undefined>((resolve) => {
            system.answerPicker = resolve;
          })
        : system.pick;
    if (picked === undefined) return undefined;
    if (system.filePicker === 'cannot hand over the file')
      throw new Error('The file picker cannot copy the file');
    // The picker hands the app a copy among the phone's temporary files.
    const copy = path.join(
      fs.mkdtempSync(path.join(runningPhone().temporary, 'picked-')),
      path.basename(picked),
    );
    fs.copyFileSync(picked, copy);
    return copy;
  },
  async readFileBytes(file: string) {
    return new Uint8Array(fs.readFileSync(file));
  },
  async writeFileBytes(file: string, bytes: Uint8Array) {
    fs.writeFileSync(file, bytes);
  },
} satisfies typeof import('../../src/storage/expo-files');

/** The phone has no room for a new temporary directory. */
export function leaveNoRoomForTemporaryFiles() {
  system.noRoomForTemporaryFiles = true;
}

export function makeRoomForTemporaryFiles() {
  system.noRoomForTemporaryFiles = false;
}

/** The phone refuses when the app asks to delete all its earlier temporary files. */
export function keepTemporaryFilesFromBeingRemoved() {
  system.temporaryFilesCannotBeRemoved = true;
}

/** How many times the app has tried to delete all its temporary files. */
export const removalsTried = () => system.removalsTried;

/**
 * A temporary file an earlier run of the app left on `phone`, as when the system
 * ends the app while the file picker's copy is still there.
 */
export function leaveATemporaryFileOn(phone: Phone) {
  fs.writeFileSync(
    path.join(
      fs.mkdtempSync(path.join(phone.temporary, 'picked-')),
      'Expenses Backup 2026-11-17 0900.sqlite',
    ),
    'left behind',
  );
}

/**
 * What happens when the app opens the share sheet: the user shares the file, cancels,
 * the sheet cannot open, or it stays open until `closeShareSheet`.
 */
export function shareSheet(behavior: typeof system.shareSheet) {
  system.shareSheet = behavior;
}

/** The user finishes with the share sheet that stayed open. */
export async function closeShareSheet() {
  await act(async () => system.closeShareSheet?.());
  await settle();
}

/** The files the app has handed to the share sheet, in order. */
export const sharedFiles = () => system.shared;

/**
 * What happens when the app opens the file picker: it opens, it cannot open, or it
 * opens and cannot make the copy of the file the user picks.
 */
export function filePicker(behavior: typeof system.filePicker) {
  system.filePicker = behavior;
}

/** How many times the file picker has opened for the app. */
export const pickerOpened = () => system.pickerOpened;

/**
 * From now on every text of a file an import opens is read whole, what follows a NUL
 * too. No phone reads a text so: a rule that holds under this reader and under the one
 * that stops at a NUL does not rest on where a reading stops. Until the next `resetPhones`.
 */
export function readEveryByteOfFiles() {
  system.readsFilesWhole = true;
}

// Starting the app

function Probe() {
  return (
    <Text testID="backup-probe">
      {JSON.stringify({
        identity: useLocalIdentity(),
        chartType: useChartType(),
        appearance: useAppearanceOption(),
      })}
    </Text>
  );
}

const TEST_ROUTES = { './(tabs)/(expenses)/backup-probe.tsx': Probe };

/** The next launch, however a test does it, is on `phone`, in Taipei at 2026-11-18 14:32. */
export function takePhone(
  phone: Phone,
  { timeZone = 'Asia/Taipei', now = '2026-11-18T06:32:00Z' } = {},
) {
  running.phone = phone;
  jest.useFakeTimers();
  setPhoneClock(timeZone, now);
}

/** Starts the app on `phone`, on Settings unless `url` says otherwise, in Taipei at 2026-11-18 14:32. */
export async function startOn(
  phone: Phone,
  {
    url = '/settings',
    timeZone = 'Asia/Taipei',
    now = '2026-11-18T06:32:00Z',
  } = {},
) {
  // Set before the app starts as well, as startExpenses does: the expense list opens on the
  // month of the day the app starts on (LEDGER-107.3).
  takePhone(phone, { timeZone, now });
  const app = await startApp(url, TEST_ROUTES);
  setPhoneClock(timeZone, now);
  await settle();
  return app;
}

/** Closes the app. */
export async function close(app: { unmount: () => Promise<void> }) {
  await app.unmount();
  await settle();
}

/** The local identity, chart type and appearance option the app uses now, read on a test screen pushed onto the Expenses tab. */
export async function appState(): Promise<{
  identity: LocalIdentity;
  chartType: string;
  appearance: string;
}> {
  await push('/backup-probe');
  const probe = await screen.findByTestId('backup-probe');
  const state = JSON.parse(String(probe.props.children));
  await act(async () => router.back());
  await waitFor(() => expect(screen.queryByTestId('backup-probe')).toBeNull());
  return state;
}

// Settings

export const NOTE =
  'Export saves all the data on this phone to a file. The file is not encrypted, so anyone who has it can read it. Import replaces all the data on this phone with the data in a file. Move to a New Phone moves everything, including your place in shared groups, to another phone.';

type DataRow = 'Export Data' | 'Import Data' | 'Move to a New Phone';
/** The same rows in Traditional Chinese (SHELL-79.2). */
type ChineseDataRow = '匯出資料' | '匯入資料';

export const dataRow = (name: DataRow | ChineseDataRow) =>
  screen.getByRole('button', { name });

/** Presses a DATA row and lets the app answer. */
export async function pressRow(name: DataRow | ChineseDataRow) {
  await fireEvent.press(dataRow(name));
  await settle();
  await settle();
}

/** Presses Export Data and waits for the file the app hands to the share sheet. */
export async function exportData(
  row: 'Export Data' | '匯出資料' = 'Export Data',
): Promise<SharedFile> {
  const before = system.shared.length;
  await fireEvent.press(dataRow(row));
  await waitFor(() => expect(system.shared).toHaveLength(before + 1));
  await settle();
  return system.shared[before];
}

/**
 * Presses Import Data; the user picks `file` in the file picker, or cancels when it
 * is undefined.
 */
export async function chooseFile(
  file: string | undefined,
  row: 'Import Data' | '匯入資料' = 'Import Data',
) {
  system.pick = file;
  await pressRow(row);
}

/** Presses Import Data and leaves the file picker open until `answerPicker`. */
export async function openPicker() {
  system.pick = HELD;
  await pressRow('Import Data');
}

/** The user picks `file` in the picker that stayed open, or cancels. */
export async function answerPicker(file: string | undefined) {
  await act(async () => system.answerPicker?.(file));
  await settle();
  await settle();
}

// Alerts

export const EXPORT_FAILED = [
  'Unable to Export Data',
  'Your data could not be exported. Please try again.',
];
export const CANNOT_USE_FILE = [
  'Unable to Import Data',
  'This file is damaged or was not exported by this app. Your data was not changed.',
];
export const NEWER_FILE = [
  'Unable to Import Data',
  'This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.',
];
export const IMPORT_FAILED = [
  'Unable to Import Data',
  'Your data could not be imported. Your data was not changed.',
];
export const REPLACE = 'Replace All Data?';

/** The confirmation's message for a file exported at `exported` with these counts. */
export const replaceMessage = (
  exported: string,
  groups: string,
  expenses: string,
) =>
  `This file was exported on ${exported} and has ${groups} and ${expenses}. Importing it replaces all the data on this phone. This cannot be undone.`;

const alerts = () => jest.mocked(Alert.alert).mock.calls;

/** A date or time as written, whichever space the platform puts before AM or PM. */
const plainSpaces = (text?: string | null) => text?.replace(/\s+/g, ' ');

/** The alerts shown so far, as [title, message]. */
export const alertsShown = () =>
  alerts().map(([title, message]) => [title, plainSpaces(message)]);

/** The last alert's buttons, as [text, style]. */
export const lastAlertButtons = () =>
  ((alerts().at(-1)?.[2] ?? []) as AlertButton[]).map((button) => [
    button.text,
    button.style,
  ]);

/** Taps a button of the last alert. */
export async function pressAlertButton(text: string) {
  const button = ((alerts().at(-1)?.[2] ?? []) as AlertButton[]).find(
    (candidate) => candidate.text === text,
  );
  if (button === undefined) throw new Error(`No ${text} in the last alert`);
  await act(() => button.onPress?.());
  await settle();
}

/** Waits until the app has shown `expected` alerts in all, and returns the last. */
export async function nextAlert(expected: number) {
  await waitFor(() => expect(alerts()).toHaveLength(expected));
  return alertsShown()[expected - 1];
}

/**
 * Picks `file`, waits for the confirmation, and presses Replace. Resolves once the
 * app is back on the Expenses tab, where an import leaves it (BACKUP-14.1).
 */
export async function importFile(file: string) {
  const before = alerts().length;
  await chooseFile(file);
  expect((await nextAlert(before + 1))[0]).toBe(REPLACE);
  await pressAlertButton('Replace');
  await waitFor(() => expect(selectedTab()).toBe('Expenses'));
  await settle();
}

// The network

/** Takes the network away, and returns how many requests the app has tried since. */
export function goOffline() {
  const fetchBefore = globalThis.fetch;
  const offline = jest.fn(() =>
    Promise.reject(new TypeError('Network request failed')),
  );
  globalThis.fetch = offline as unknown as typeof fetch;
  cleanups.push(() => {
    globalThis.fetch = fetchBefore;
  });
  const opened =
    typeof XMLHttpRequest === 'undefined'
      ? undefined
      : jest.spyOn(XMLHttpRequest.prototype, 'open').mockImplementation(() => {
          throw new TypeError('Network request failed');
        });
  return () => offline.mock.calls.length + (opened?.mock.calls.length ?? 0);
}

// Reading data

/** Every row of every table, by table: each row as JSON, sorted. */
export type Data = Record<string, string[]>;

/** What the SQLite database file at `file` holds. */
export function dataIn(file: string): Data {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    const tables = database
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
      )
      .all() as { name: string }[];
    return Object.fromEntries(
      tables.map(({ name }) => [
        name,
        database
          .prepare(`SELECT * FROM "${name}"`)
          .all()
          .map((row) => JSON.stringify(row))
          .sort(),
      ]),
    );
  } finally {
    database.close();
  }
}

/** The tables of `data` that `like` also has, which leaves out an export file's own table. */
export const tablesIn = (data: Data, like: Data): Data =>
  Object.fromEntries(Object.keys(like).map((name) => [name, data[name]]));

/** The rows of `table` in `data`, parsed. */
export const rowsOf = <T,>(data: Data, table: string) =>
  (data[table] ?? []).map((row) => JSON.parse(row) as T);

/**
 * `data` as the version of the app that wrote the export file `older` could hold it: the
 * app's tables that version had and, of each row, the columns it had. A table or a column
 * that a later version added is left out, and so is the record of the migrations.
 */
export function asHeldIn(older: string, data: Data): Data {
  const database = new DatabaseSync(older, { readOnly: true });
  try {
    const columnsOf = (table: string) =>
      (
        database.prepare(`PRAGMA table_info("${table}")`).all() as {
          name: string;
        }[]
      ).map((column) => column.name);
    return Object.fromEntries(
      Object.keys(dataIn(older))
        .filter((table) => table !== '_migrations' && table in data)
        .map((table) => {
          const columns = columnsOf(table);
          return [
            table,
            rowsOf<Record<string, unknown>>(data, table)
              .map((row) =>
                JSON.stringify(
                  Object.fromEntries(columns.map((name) => [name, row[name]])),
                ),
              )
              .sort(),
          ];
        }),
    );
  } finally {
    database.close();
  }
}

// Writing data

/**
 * Writes `seed` to a phone as the screens would (ADR-0018), before the app starts
 * on it or between two starts, and then whatever `more` writes.
 */
export async function writeData(
  phone: Phone,
  seed: Seed,
  more?: (database: Database, identity: LocalIdentity) => Promise<void>,
) {
  const database = openNodeDatabase(phone.database);
  try {
    const identity = await initializeDatabase(
      database,
      appMigrations,
      false,
      async (transaction) => {
        const local = await ensureLocalIdentity(transaction);
        await ensureDefaultCategories(transaction, local.personalSpaceId);
        return local;
      },
    );
    const you = await applySeed(database, identity, seed);
    await more?.(database, you);
  } finally {
    await database.close();
  }
}

/** Taylor's data, as the backup spec's Purpose describes it. */
export const writeTaylorsData = (phone: Phone) =>
  writeData(
    phone,
    {
      name: 'Taylor',
      groups: [
        { name: 'Brisbane', members: ['Casey', 'Blake'] },
        { name: 'Tokyo', archived: true },
      ],
      categories: [
        { name: 'Gym' },
        { name: 'Travel', archived: true },
        { name: 'Flights', group: 'Brisbane' },
      ],
      expenses: [
        { title: 'Coffee run', amount: '8.75', date: '2026-11-10' },
        { title: 'Train', amount: '3', date: '2026-11-11', category: 'Gym' },
        {
          title: 'Dinner',
          amount: '100.01',
          date: '2026-11-12',
          group: 'Brisbane',
          category: 'Flights',
          paidBy: 'Casey',
        },
        { title: 'Lunch', amount: '12', date: '2026-11-13', trashed: true },
      ],
    },
    async (database) => {
      const [brisbane] = await listGroups(database);
      const blake = brisbane.members.find((member) => member.name === 'Blake')!;
      await removeGroupMember(database, brisbane.id, blake.id);
      await saveLocalAppearance(database, 'dark');
      await saveLocalChartType(database, 'bar');
    },
  );

/** Sam's data: the name Sam, the group Osaka, the expense Bus, and Tea in the Trash. */
export const writeSamsData = (phone: Phone) =>
  writeData(phone, {
    name: 'Sam',
    groups: [{ name: 'Osaka' }],
    expenses: [
      { title: 'Bus', amount: '2.5', date: '2026-11-01' },
      { title: 'Tea', amount: '4', date: '2026-11-02', trashed: true },
    ],
  });

// Export files

export interface ExportFile {
  /** The export file, outside any phone. */
  file: string;
  /** What the phone database held when the file was exported. */
  data: Data;
}

/** Starts the app on `phone`, exports with Export Data, and closes the app. */
export async function exportFrom(phone: Phone, now?: string) {
  const app = await startOn(phone, { now });
  const shared = await exportData();
  const exported = { file: shared.copy, data: dataIn(phone.database) };
  await close(app);
  system.shared = [];
  jest.mocked(Alert.alert).mockClear();
  return exported;
}

let taylors: { name: string; bytes: Buffer; data: Data } | undefined;

/**
 * An export file of Taylor's data, exported in Taipei at 2026-11-18 14:32 by the app
 * itself. The app exports it once for the whole test file; each test gets a copy.
 */
export async function taylorsExport(): Promise<ExportFile> {
  if (taylors === undefined) {
    const phone = newPhone();
    await writeTaylorsData(phone);
    const { file, data } = await exportFrom(phone);
    taylors = { name: path.basename(file), bytes: fs.readFileSync(file), data };
  }
  const file = path.join(outside(), taylors.name);
  fs.writeFileSync(file, taylors.bytes);
  return { file, data: taylors.data };
}

/** A copy of `file` outside any phone, under the same name. */
export function copyOf(file: string): string {
  const copy = path.join(outside(), path.basename(file));
  fs.copyFileSync(file, copy);
  return copy;
}

/** A file outside any phone that holds `bytes`. */
export function fileWith(name: string, bytes: string | Uint8Array): string {
  const file = path.join(outside(), name);
  fs.writeFileSync(file, bytes);
  return file;
}

/**
 * A copy of the database file `file` after `sql` ran on it, with no CHECK or foreign
 * key constraint in the way, as a file edited by hand or written by a broken app.
 */
export function edited(file: string, sql: string): string {
  const copy = copyOf(file);
  const database = new DatabaseSync(copy, {
    enableForeignKeyConstraints: false,
  });
  try {
    database.exec('PRAGMA ignore_check_constraints = ON');
    database.exec(sql);
  } finally {
    database.close();
  }
  return copy;
}

/** The first half of `file`. */
export function firstHalfOf(file: string): string {
  const bytes = fs.readFileSync(file);
  return fileWith(
    path.basename(file),
    bytes.subarray(0, Math.floor(bytes.length / 2)),
  );
}

/** `file` with a stretch in its middle overwritten. */
export function damagedInTheMiddle(file: string): string {
  const bytes = fs.readFileSync(file);
  const page = 4096;
  const start = Math.floor(bytes.length / page / 2) * page;
  bytes.fill(0xa5, start, Math.min(start + 2 * page, bytes.length));
  return fileWith(path.basename(file), bytes);
}

/** A migration that this version of the app does not have. */
const FROM_A_NEWER_VERSION = 'CREATE TABLE from_a_newer_version (id TEXT)';

/** `file` as a version of the app with one more migration would have exported it. */
export async function fromANewerVersion(file: string): Promise<string> {
  const copy = copyOf(file);
  const database = openNodeDatabase(copy);
  await runMigrations(database, [...appMigrations, FROM_A_NEWER_VERSION]);
  await database.close();
  return copy;
}

/** A database file whose first migration is not the app's. */
export async function withADifferentMigration(): Promise<string> {
  const file = path.join(outside(), 'different.sqlite');
  const database = openNodeDatabase(file);
  await runMigrations(database, ['CREATE TABLE different (id TEXT)']);
  await database.close();
  return file;
}

/** The names of the tables the app's migrations make. */
async function appTables(): Promise<Set<string>> {
  const database = openNodeDatabase(':memory:');
  await runMigrations(database, appMigrations);
  const tables = await database.all<{ name: string }>(
    "SELECT name FROM sqlite_master WHERE type = 'table'",
  );
  await database.close();
  return new Set(tables.map((table) => table.name));
}

/**
 * The export file's own tables: those the app's migrations do not make. ADR-0020
 * keeps the export time in one, whatever it is called.
 */
export async function ownTablesOf(file: string): Promise<string[]> {
  const known = await appTables();
  const own = Object.keys(dataIn(file)).filter((name) => !known.has(name));
  if (own.length === 0)
    throw new Error('The export file has no table of its own (ADR-0020)');
  return own;
}

/** `file` with the rows of its own tables, and so its export time, deleted. */
export async function withoutAnExportTime(file: string): Promise<string> {
  const own = await ownTablesOf(file);
  return edited(file, own.map((name) => `DELETE FROM "${name}"`).join('; '));
}

/**
 * `file` with every value in its own tables, and so its export time, replaced by one
 * that is no moment in time: text that is no date, or a number past the last date
 * JavaScript can hold, in milliseconds or in seconds. A
 * column that is the table's row ID stays as it is.
 */
export async function withAnExportTimeThatIsNoTime(
  file: string,
): Promise<string> {
  const copy = copyOf(file);
  const database = new DatabaseSync(copy, {
    enableForeignKeyConstraints: false,
  });
  try {
    database.exec('PRAGMA ignore_check_constraints = ON');
    for (const name of await ownTablesOf(file)) {
      const columns = database
        .prepare(`PRAGMA table_info("${name}")`)
        .all() as {
        name: string;
        type: string;
        pk: number;
      }[];
      const changes = columns
        .filter((column) => !(column.pk > 0 && /INT/i.test(column.type)))
        .map((column) =>
          /INT|REAL|FLOA|DOUB|NUM/i.test(column.type)
            ? `"${column.name}" = 9000000000000000`
            : `"${column.name}" = 'not a time'`,
        );
      database.exec(`UPDATE "${name}" SET ${changes.join(', ')}`);
    }
  } finally {
    database.close();
  }
  return copy;
}

/**
 * `file` as the version of the app before Insights had a chart type would have
 * exported it: that version's schema and migration records, every row the current
 * export has in the tables and columns that version had, and the export's own
 * tables as they are. A table that a later migration makes is left for the upgrade.
 */
export const fromBeforeChartTypes = (file: string): Promise<string> =>
  fromBefore(
    file,
    appMigrations.findIndex((sql) => sql.includes('chartType')),
  );

/**
 * `file` as the version of the app before its last migration would have exported it,
 * made as `fromBeforeChartTypes` makes its file: it has whatever that version had, so a
 * shared ledger of the file is still one.
 */
export const fromBeforeLastMigration = (file: string): Promise<string> =>
  fromBefore(file, appMigrations.length - 1);

/**
 * `file` as the version of the app that recorded payments, but could not enter or dismiss one yet
 * (LEDGER-738.1, LEDGER-742.1), would have exported it, whatever migrations come after that.
 */
export const fromBeforePaymentMarks = (file: string): Promise<string> =>
  fromBefore(file, appMigrations.indexOf(paymentMarksMigration));

/**
 * `file` as the version of the app before it kept which deleted expenses it has seen
 * (GROUPS-175.3) would have it: the migrations up to the expense indexes, the last ones
 * the app had when that rule was written, whatever migrations come after them. The same
 * works for a phone's own database, which is what an export file copies (ADR-0020).
 */
export const fromBeforeSeenDeletions = (file: string): Promise<string> =>
  fromBefore(file, appMigrations.indexOf(expenseIndexMigration) + 1);

/**
 * `file` as the version of the app before expenses had a store (LEDGER-252.3) would have
 * exported it: the migrations before the one that adds the store, whatever comes after it.
 * Until the app has that migration, the file is the current one.
 */
export function fromBeforeStores(file: string): Promise<string> {
  const stores = appMigrations.findIndex((sql) => sql.includes('storeName'));
  return fromBefore(file, stores === -1 ? appMigrations.length : stores);
}

/**
 * `file` as the version of the app before categories had a chosen icon (CATEGORIES-68.2)
 * would have exported it: the migrations before the first one that names an `icon`, whatever
 * comes after it. Until the app has that migration, the file is the current one.
 */
export function fromBeforeCategoryIcons(file: string): Promise<string> {
  const icons = appMigrations.findIndex((sql) => /\bicon\b/.test(sql));
  return fromBefore(file, icons === -1 ? appMigrations.length : icons);
}

/**
 * `file` as the version of the app before a personal expense could have items (LEDGER-635.1)
 * would have exported it: the migrations before the one that makes their tables, whatever
 * comes after it.
 */
export const fromBeforePersonalItems = (file: string): Promise<string> =>
  fromBefore(file, appMigrations.indexOf(personalExpenseItemsMigration));

/**
 * `file` as the version of the app that had the scan setting (SHELL-111.1) and no hints yet
 * (LEDGER-672.2) would have exported it: the migrations up to the one that adds the setting,
 * whatever comes after it.
 */
export const fromBeforeScanHints = (file: string): Promise<string> =>
  fromBefore(
    file,
    appMigrations.findIndex((sql) => sql.includes('scansReceipts')) + 1,
  );

/**
 * `file` as the version of the app before a group's members had an order would have
 * exported it: the migrations before the one that makes the members' table again and drops
 * the one that version had, and with it whatever belongs to that table. Each member in
 * `file` needs a user ID, as that version's members had.
 */
export const fromBeforeMemberOrder = (file: string): Promise<string> =>
  fromBefore(file, appMigrations.indexOf(groupMigrations[1]));

/**
 * A copy of `file` with the app's migrations it has not run yet run on it, as an import
 * brings an older file up to date (BACKUP-18.1).
 */
export async function upgraded(file: string): Promise<string> {
  const copy = copyOf(file);
  const database = openNodeDatabase(copy);
  await runMigrations(database, appMigrations);
  await database.close();
  return copy;
}

/**
 * What a version kept in columns that a later one may keep elsewhere, as `table.column`: whether each
 * of the two hints that a button can be held has shown (LEDGER-672.2).
 */
export const MAY_HAVE_MOVED = [
  'local_identity.addHintShown',
  'local_identity.scanHintShown',
];

/**
 * `file` as the version of the app that had only the first `count` migrations would have exported it.
 * Where `file` keeps one of MAY_HAVE_MOVED elsewhere, that column is as in new data.
 */
export async function fromBefore(file: string, count: number): Promise<string> {
  const copy = path.join(outside(), path.basename(file));
  const older = openNodeDatabase(copy);
  await runMigrations(older, appMigrations.slice(0, count));
  await older.close();
  const known = await appTables();

  const database = new DatabaseSync(copy, {
    enableForeignKeyConstraints: false,
  });
  try {
    database.exec(`ATTACH DATABASE '${file.replaceAll("'", "''")}' AS current`);
    const tablesOf = (schema: string) =>
      database
        .prepare(
          `SELECT name, sql FROM ${schema}.sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'`,
        )
        .all() as { name: string; sql: string }[];
    const had = new Set(tablesOf('main').map((table) => table.name));
    for (const { name, sql } of tablesOf('current')) {
      if (name === '_migrations') continue;
      if (!had.has(name)) {
        if (known.has(name)) continue;
        database.exec(sql);
      }
      const columnsIn = (schema: string) =>
        (
          database.prepare(`PRAGMA ${schema}.table_info("${name}")`).all() as {
            name: string;
          }[]
        ).map((column) => column.name);
      const kept = columnsIn('current');
      const columns = columnsIn('main')
        .filter(
          (column) =>
            kept.includes(column) ||
            !MAY_HAVE_MOVED.includes(`${name}.${column}`),
        )
        .map((column) => `"${column}"`)
        .join(', ');
      database.exec(
        `INSERT INTO main."${name}" (${columns}) SELECT ${columns} FROM current."${name}"`,
      );
    }
    database.exec('DETACH DATABASE current');
  } finally {
    database.close();
  }
  return copy;
}

// Before and after each test

/** A phone with nothing on it yet: call from beforeEach, after the Alert spy is in place. */
export function resetPhones() {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'backup-'));
  count = 0;
  running.phone = undefined;
  running.database = undefined;
  running.onStatement = undefined;
  running.onTransaction = undefined;
  running.filesOpened = [];
  allowWrites();
  system.noRoomForTemporaryFiles = false;
  system.temporaryFilesCannotBeRemoved = false;
  system.removalsTried = 0;
  system.shareSheet = 'shares';
  system.closeShareSheet = undefined;
  system.shared = [];
  system.filePicker = 'opens';
  system.pick = undefined;
  system.answerPicker = undefined;
  system.pickerOpened = 0;
  system.readsFilesWhole = false;
}

/** Call from afterEach: closes what the app left open and deletes every phone. */
export async function removePhones() {
  for (const cleanup of cleanups.splice(0)) cleanup();
  for (const database of running.filesOpened)
    await database.close().catch(() => undefined);
  fs.rmSync(root, { recursive: true, force: true });
}
