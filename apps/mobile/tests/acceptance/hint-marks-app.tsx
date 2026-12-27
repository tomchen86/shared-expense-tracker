import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { appMigrations } from '../../src/shell';
import type { Database } from '../../src/storage';
import {
  MAY_HAVE_MOVED,
  close,
  edited,
  exportFrom,
  fileWith,
  fromBefore,
  newPhone,
  ownTablesOf,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import {
  taylorsFile,
  withARowInEachTable,
} from './backup-stored-json-file-app';
import { openGroup } from './group-details-app';
import { expectFormClosed, openNewExpense, press } from './ledger-expense-app';
import { storedGroup } from './ledger-group-expense-app';
import {
  FIRST_EXPENSE_HINT,
  FIRST_SCAN_HINT,
  INVITE_HINT,
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  hints,
} from './scan-hint-app';
import { tapTab } from './shell-tabs-app';

// Which of the five hints have shown (LEDGER-672.2), as the local data, an export file and a move
// take it along (BACKUP-132.1): phones on which some have shown, data of the versions that had only
// some of the hints or none, and what still shows. The tests see that on the screens alone. Where
// today's version keeps it is up to the app: in columns, in a table of its own or in one text.

export const ALL_HINTS = [
  FIRST_EXPENSE_HINT,
  INVITE_HINT,
  FIRST_SCAN_HINT,
  PLUS_HINT,
  SCAN_HINT,
];
type Hint = string;

// What still shows

/** What shows where, each time one visit after another until one shows nothing. */
export interface StillShow {
  expenses: Hint[];
  /** On the screen of Osaka, a group with only you in it. */
  osaka: Hint[];
  newExpense: Hint[];
}

export const NOTHING: StillShow = { expenses: [], osaka: [], newExpense: [] };

/**
 * Each hint that has shown by itself, and what still shows then. The app shows the hint that the scan
 * button can be held only after the one that says what scanning does: without that one it is from data
 * of an older version, and the last row has it as this version saves it.
 */
export const BY_ITSELF: [Hint[], StillShow][] = [
  [
    [FIRST_EXPENSE_HINT],
    {
      expenses: [PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
  [
    [INVITE_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
  [
    [FIRST_SCAN_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [SCAN_HINT],
    },
  ],
  [
    [PLUS_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
  [
    [SCAN_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [],
    },
  ],
  [
    [FIRST_SCAN_HINT, SCAN_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [],
    },
  ],
];

/** The hints that are not among `seen`. */
export const othersThan = (seen: Hint[]) =>
  ALL_HINTS.filter((hint) => !seen.includes(hint));

/** The hints of one screen: `comeBack` brings it in front once more. */
async function untilNone(comeBack: () => Promise<void>) {
  const shown: Hint[] = [];
  // Five hints, and a visit without one: more would never end.
  for (let visit = 0; visit < 6; visit += 1) {
    if (visit > 0) await comeBack();
    await comesToRest();
    const now = hints();
    if (now.length === 0) return shown;
    shown.push(...now);
    await closeHint();
  }
  throw new Error(`These go on showing: ${shown.join(' ')}`);
}

/**
 * Goes to the Expenses tab, to Osaka's screen and to New Expense, to each until nothing shows, and
 * gives the hints that did. The scan setting is on, and there is a hint to add the first expense only
 * where there is no expense.
 */
export async function hintsThatShow(): Promise<StillShow> {
  await tapTab('Expenses');
  const expenses = await untilNone(async () => {
    await tapTab('Settings');
    await tapTab('Expenses');
  });
  await tapTab('Groups');
  await openGroup('Osaka');
  const osaka = await untilNone(async () => {
    await tapTab('Settings');
    await tapTab('Groups');
  });
  await tapTab('Expenses');
  await openNewExpense();
  const newExpense = await untilNone(async () => {
    await press('Cancel');
    await expectFormClosed();
    await openNewExpense();
  });
  await press('Cancel');
  await expectFormClosed();
  return { expenses, osaka, newExpense };
}

// Phones on which some have shown

/** Turns the scan setting on, in the data of a phone whose app is closed. */
export const scans = (database: Database) =>
  database.exec('UPDATE local_identity SET scansReceipts = 1');

/** No expense, Brisbane with Casey, Osaka with only you, and the scan setting on: no hint has shown. */
export const TAYLORS_GROUPS = {
  name: 'Taylor',
  groups: [{ name: 'Brisbane', members: ['Casey'] }, { name: 'Osaka' }],
};
const writeGroups = (phone: Phone) =>
  writeData(phone, { ...TAYLORS_GROUPS, firstHints: true }, scans);

/** Starts the app where `hint` is due, at rest there. */
async function startAt(phone: Phone, hint: Hint) {
  const groupNamed = async (name: string) =>
    `/groups/${(await storedGroup(phone.database, name)).id}`;
  const url =
    hint === FIRST_EXPENSE_HINT
      ? '/'
      : hint === INVITE_HINT
        ? await groupNamed('Osaka')
        : hint === PLUS_HINT
          ? await groupNamed('Brisbane')
          : '/expenses/new';
  const app = await startOn(phone, { url });
  await comesToRest();
  return app;
}

/** Shows `hint`, where no other is due before it, and closes the app. */
async function see(phone: Phone, hint: Hint) {
  const app = await startAt(phone, hint);
  expect(hints()).toEqual([hint]);
  await close(app);
}

/**
 * Shows exactly the hints of `seen` on the phone, whose app is closed and has shown none, one after
 * another as the app shows them. The app shows the hint that the scan button can be held only after the
 * one that says what scanning does, so without that one the phone has first the version of the app that
 * had only the two that a button can be held.
 */
export async function sees(phone: Phone, seen: Hint[]) {
  let left = ALL_HINTS.filter((hint) => seen.includes(hint));
  if (left.includes(SCAN_HINT) && !left.includes(FIRST_SCAN_HINT)) {
    await becomes(phone, HOLD_HINTS_ONLY, [SCAN_HINT]);
    left = left.filter((hint) => hint !== SCAN_HINT);
  }
  for (const hint of left) await see(phone, hint);
}

const phones = new Map<string, Buffer>();

/** A phone with TAYLORS_GROUPS on which exactly the hints of `seen` have shown. */
export async function phoneThatSaw(...seen: Hint[]): Promise<Phone> {
  const key = ALL_HINTS.filter((hint) => seen.includes(hint)).join();
  const phone = newPhone();
  if (!phones.has(key)) {
    await writeGroups(phone);
    await sees(phone, seen);
    phones.set(key, fs.readFileSync(phone.database));
  }
  fs.writeFileSync(phone.database, phones.get(key)!);
  return phone;
}

/**
 * Starts the app where each of the five hints is due, one after another, and each time the phone ends
 * it, which can do nothing more then: what it has not saved by now is lost. Gives what showed each time.
 */
export async function endsWhileEachShows(phone: Phone): Promise<Hint[][]> {
  const shown: Hint[][] = [];
  for (const hint of ALL_HINTS) {
    const app = await startAt(phone, hint);
    shown.push(hints());
    const saved = fs.readFileSync(phone.database);
    // Closed for the test, and then without what the app wrote as it went.
    await close(app);
    fs.writeFileSync(phone.database, saved);
  }
  return shown;
}

// Data of older versions

export const HOLD_HINTS_ONLY = 'only the hints that a button can be held';
export const NO_HINTS = 'no hints';
export type OlderVersion = typeof HOLD_HINTS_ONLY | typeof NO_HINTS;

/**
 * How many migrations each of the two had: the last version without the hints that say what can be
 * done, and the last one before any hint.
 */
const MIGRATIONS = { [HOLD_HINTS_ONLY]: 37, [NO_HINTS]: 34 };

/**
 * The SHA-256 of those migrations. Phones have run them, so a change to one would keep the data of
 * those phones from being opened (SHELL-4.1) and their export files from being imported
 * (BACKUP-15.1), and data made here with the changed ones would not show it. What the data has to
 * keep besides takes a migration of its own, after all that the app's list has.
 */
const AS_PHONES_RAN_THEM =
  'fa45c9eeeca63c9aaa0c967c132167b70a587124022e4e95dcafbe20af72c0d1';

function migrationsOf(version: OlderVersion) {
  const ran = appMigrations.slice(0, MIGRATIONS[HOLD_HINTS_ONLY]);
  const sha256 = createHash('sha256').update(JSON.stringify(ran)).digest('hex');
  if (sha256 !== AS_PHONES_RAN_THEM)
    throw new Error(
      `A migration that phones have run is not as they ran it: ${sha256}`,
    );
  return ran.slice(0, MIGRATIONS[version]);
}

/**
 * `file`, a phone's database or an export file, as that version of the app would have it, where
 * exactly those of its hints have shown that `seen` names. The columns are those of that version.
 */
export async function asOf(
  version: OlderVersion,
  file: string,
  seen: Hint[] = [],
): Promise<string> {
  const older = await fromBefore(file, migrationsOf(version).length);
  if (version === NO_HINTS) return older;
  const mark = (hint: Hint) => Number(seen.includes(hint));
  return edited(
    older,
    `UPDATE local_identity SET addHintShown = ${mark(PLUS_HINT)}, scanHintShown = ${mark(SCAN_HINT)}`,
  );
}

/** The phone, whose app is closed, has that version of the app from now on. */
export async function becomes(
  phone: Phone,
  version: OlderVersion,
  seen?: Hint[],
) {
  fs.copyFileSync(await asOf(version, phone.database, seen), phone.database);
}

let exported: { name: string; bytes: Buffer } | undefined;

/** An export file with TAYLORS_GROUPS from that version of the app. */
export async function groupsExportedBy(version: OlderVersion, seen?: Hint[]) {
  if (exported === undefined) {
    const phone = newPhone();
    await writeGroups(phone);
    const { file } = await exportFrom(phone);
    exported = { name: path.basename(file), bytes: fs.readFileSync(file) };
  }
  return asOf(version, fileWith(exported.name, exported.bytes), seen);
}

// Everything else in the data

/** The device identity that `withARowInEachTable` gives the phone. */
export const DEVICE = 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d';

/**
 * A phone, whose app is closed, with a row in each table, and in the one of the local identity no value
 * that new data has: what `withARowInEachTable` has, Osaka with only you in it, Tokyo, which is
 * archived, and Perth with Taxi of 30.00, split By amount.
 */
export async function phoneWithARowInEachTable(): Promise<Phone> {
  const phone = newPhone();
  const file = withARowInEachTable(await taylorsFile());
  const own = (await ownTablesOf(file)).map((name) => `DROP TABLE "${name}"`);
  fs.copyFileSync(edited(file, own.join('; ')), phone.database);
  await writeData(
    phone,
    {
      groups: [
        { name: 'Osaka' },
        { name: 'Tokyo', archived: true },
        { name: 'Perth', members: ['Casey'] },
      ],
      expenses: [{ title: 'Taxi', amount: '30', group: 'Perth' }],
      firstHints: true,
    },
    (database) =>
      database.exec(
        `DELETE FROM expense_splits WHERE expenseId = (SELECT id FROM expenses WHERE title = 'Taxi');
         INSERT INTO expense_splits_by_amount (expenseId, leftOver, way)
           SELECT id, 'equally', 'amount' FROM expenses WHERE title = 'Taxi';
         INSERT INTO expense_split_amounts (expenseId, participant, amountMinor)
           SELECT expenseId, participant, 1200 FROM expense_shares
             WHERE expenseId = (SELECT id FROM expenses WHERE title = 'Taxi') AND position = 0;
         UPDATE local_identity SET appearance = 'dark', chartType = 'bar', scansReceipts = 1`,
      ),
  );
  return phone;
}

/**
 * What `file` holds in the tables and columns that `version` had, by table: the rows in their order,
 * which the order of expenses on one date follows, and every value as SQLite writes it, which shows its
 * type. MAY_HAVE_MOVED is left out: the screens show what became of those. It fails where the file
 * lacks one of the tables or of the other columns.
 */
export function contentFrom(
  version: OlderVersion,
  file: string,
): Record<string, string[]> {
  const older = new DatabaseSync(':memory:');
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    for (const migration of migrationsOf(version)) older.exec(migration);
    const tables = older
      .prepare(
        `SELECT name, wr AS hasNoRowid FROM pragma_table_list
          WHERE schema = 'main' AND type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name`,
      )
      .all() as { name: string; hasNoRowid: number }[];
    return Object.fromEntries(
      tables.map(({ name, hasNoRowid }) => {
        const columns = older
          .prepare('SELECT name FROM pragma_table_info(?)')
          .all(name) as { name: string }[];
        const row = columns
          .filter(
            (column) => !MAY_HAVE_MOVED.includes(`${name}.${column.name}`),
          )
          .map(
            (column) =>
              `'${column.name}: ' || quote("${name}"."${column.name}")`,
          )
          .join(` || ', ' || `);
        const rows = database
          .prepare(
            `SELECT ${row} AS row FROM "${name}" ${hasNoRowid ? '' : 'ORDER BY rowid'}`,
          )
          .all() as { row: string }[];
        return [name, rows.map((each) => each.row)];
      }),
    );
  } finally {
    older.close();
    database.close();
  }
}
