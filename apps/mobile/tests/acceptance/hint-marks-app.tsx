import * as fs from 'node:fs';
import { listExpenses } from '../../src/ledger';
import {
  deleteTrashedExpenses,
  moveExpenseToTrash,
} from '../../src/ledger/trash';
import type { Database } from '../../src/storage';
import { close, newPhone, startOn, writeData, type Phone } from './backup-app';
import { openGroup } from './group-details-app';
import {
  addExpense,
  expectFormClosed,
  openNewExpense,
  press,
} from './ledger-expense-app';
import { storedGroup } from './ledger-group-expense-app';
import {
  FIRST_EXPENSE_HINT,
  FIRST_SCAN_HINT,
  INSIGHTS_HINT,
  INVITE_HINT,
  PLUS_HINT,
  SCAN_HINT,
  closeHint,
  comesToRest,
  hints,
} from './scan-hint-app';
import { tapTab } from './shell-tabs-app';

// Which of the six hints have shown (LEDGER-672.3), as the local data, an export file and a move
// take it along: phones on which some have shown, and what still shows. The tests see that on the
// screens alone. Where the app keeps it is up to the app: in columns, in a table of its own or in one
// text.
//
// The first hint asks for no expense and the last one for five: a phone here has none, gets five for
// the last hint and loses them for good.

export const ALL_HINTS = [
  FIRST_EXPENSE_HINT,
  INVITE_HINT,
  FIRST_SCAN_HINT,
  PLUS_HINT,
  SCAN_HINT,
  INSIGHTS_HINT,
];
type Hint = string;

// What still shows

/** What shows where, each time one visit after another until one shows nothing. */
interface StillShow {
  expenses: Hint[];
  /** On the screen of Osaka, a group with only you in it. */
  osaka: Hint[];
  newExpense: Hint[];
  /** On the Expenses tab once there are five expenses. */
  fiveExpenses: Hint[];
}

export const NOTHING: StillShow = {
  expenses: [],
  osaka: [],
  newExpense: [],
  fiveExpenses: [],
};

/**
 * Each hint that has shown by itself, and what still shows then. The app shows the hint that the scan
 * button can be held only after the one that says what scanning does (LEDGER-771.2): the two are the
 * last row.
 */
export const BY_ITSELF: [Hint[], StillShow][] = [
  [
    [FIRST_EXPENSE_HINT],
    {
      expenses: [PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
      fiveExpenses: [INSIGHTS_HINT],
    },
  ],
  [
    [INVITE_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
      fiveExpenses: [INSIGHTS_HINT],
    },
  ],
  [
    [FIRST_SCAN_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [SCAN_HINT],
      fiveExpenses: [INSIGHTS_HINT],
    },
  ],
  [
    [PLUS_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
      fiveExpenses: [INSIGHTS_HINT],
    },
  ],
  [
    [INSIGHTS_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
      fiveExpenses: [],
    },
  ],
  [
    [FIRST_SCAN_HINT, SCAN_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [],
      fiveExpenses: [INSIGHTS_HINT],
    },
  ],
];

/**
 * The hints that are not among `seen`, for another phone to have shown. It cannot have shown that the
 * scan button can be held without the one that says what scanning does, so it then has that one too.
 */
export const othersThan = (seen: Hint[]) =>
  ALL_HINTS.filter(
    (hint) =>
      !seen.includes(hint) ||
      (hint === FIRST_SCAN_HINT && !seen.includes(SCAN_HINT)),
  );

/** The hints of one screen: `comeBack` brings it in front once more. */
async function untilNone(comeBack: () => Promise<void>) {
  const shown: Hint[] = [];
  // Six hints, and a visit without one: more would never end.
  for (let visit = 0; visit < 7; visit += 1) {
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
 * Goes to the Expenses tab, to Osaka's screen and to New Expense, adds five expenses there, and goes
 * to the Expenses tab once more: to each until nothing shows, and gives the hints that did. The scan
 * setting is on and there is no expense before.
 */
export async function hintsThatShow(): Promise<StillShow> {
  const untilNoneOnExpenses = () =>
    untilNone(async () => {
      await tapTab('Settings');
      await tapTab('Expenses');
    });
  await tapTab('Expenses');
  const expenses = await untilNoneOnExpenses();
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
  for (let added = 0; added < 5; added += 1) await addExpense();
  const fiveExpenses = await untilNoneOnExpenses();
  return { expenses, osaka, newExpense, fiveExpenses };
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

/** Of the day on which startOn starts the app, so that the total is an amount. */
const FIVE_EXPENSES = Array.from({ length: 5 }, () => ({
  title: 'Coffee run',
  amount: '8.75',
  date: '2026-11-18',
}));

/** Deletes every personal expense for good on a phone whose app is closed. */
export const deletesExpenses = (phone: Phone) =>
  writeData(
    phone,
    { firstHints: true },
    async (database, { personalSpaceId }) => {
      for (const { id } of await listExpenses(database))
        await moveExpenseToTrash(database, personalSpaceId, id);
      await deleteTrashedExpenses(database, personalSpaceId);
    },
  );

/** Starts the app where `hint` is due, at rest there. */
async function startAt(phone: Phone, hint: Hint) {
  if (hint === INSIGHTS_HINT)
    await writeData(phone, { expenses: FIVE_EXPENSES, firstHints: true });
  const groupNamed = async (name: string) =>
    `/groups/${(await storedGroup(phone.database, name)).id}`;
  const url =
    hint === FIRST_EXPENSE_HINT || hint === INSIGHTS_HINT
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
  await deletesExpenses(phone);
}

/**
 * Shows exactly the hints of `seen` on the phone, whose app is closed and has shown none, one after
 * another as the app shows them.
 */
export async function sees(phone: Phone, seen: Hint[]) {
  for (const hint of ALL_HINTS.filter((each) => seen.includes(each)))
    await see(phone, hint);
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
 * Starts the app where each of the six hints is due, one after another, and each time the phone ends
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
  await deletesExpenses(phone);
  return shown;
}
