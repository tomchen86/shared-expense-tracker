/**
 * Writes a phone database with a lifetime of expenses, for measuring the screens on it (#206):
 *
 *   node apps/mobile/tests/tools/large-ledger.ts <file> [expenses] [currency]
 *
 * 500,000 expenses by default, over the last 40 years up to today, in the currency given (USD
 * unless named) with a few in EUR and JPY. Most are personal; the rest are in three groups that
 * are not shared, each with you and other members. A few are in the trash. The schema is the one
 * the app's migrations make, and each expense is stored as the app stores it, so the app opens
 * the file as its own: on an iOS simulator, put it in place of
 * `$(xcrun simctl get_app_container <udid> com.tomchen.sharedexpensetracker data)/Documents/SQLite/app.db`
 * while the app is not running. Writing through the app would take hours; this took 15 seconds
 * on the owner's Mac.
 */
import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { registerHooks } from 'node:module';
import { DatabaseSync } from 'node:sqlite';

// The app's modules import each other without extensions, as Metro and Jest resolve them.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try {
      return nextResolve(specifier, context);
    } catch (error) {
      if (!specifier.startsWith('.')) throw error;
      for (const suffix of ['.ts', '/index.ts'])
        try {
          return nextResolve(specifier + suffix, context);
        } catch {
          // The next suffix.
        }
      throw error;
    }
  },
});

const [file, countText = '500000', currency = 'USD'] = process.argv.slice(2);
const count = Number(countText);
if (!file || !Number.isSafeInteger(count) || count < 1) {
  console.error(
    'Usage: node apps/mobile/tests/tools/large-ledger.ts <file> [expenses] [currency]',
  );
  process.exit(1);
}
if (existsSync(file)) {
  console.error(`${file} exists; this writes a new file only.`);
  process.exit(1);
}

const { DEFAULT_CATEGORIES, currencyDecimals, splitEvenly } =
  await import('@shared-expense/domain');
const { openNodeDatabase } = await import('../../src/storage/node');
const { initializeDatabase } = await import('../../src/storage/migrations');
const { appMigrations } = await import('../../src/shell/migrations');
const { ensureLocalIdentity } = await import('../../src/shell/identity');
if (currencyDecimals(currency) === undefined) {
  console.error(`${currency} is not a currency the app knows.`);
  process.exit(1);
}

const started = Date.now();
// The start-up's own steps, in a Release build: the migrations, then you.
const app = openNodeDatabase(file);
const you = await initializeDatabase(app, appMigrations, false, (tx) =>
  ensureLocalIdentity(tx),
);
await app.run('UPDATE local_identity SET name = ? WHERE singleton = 1', ['Me']);
await app.close();

const database = new DatabaseSync(file);
database.exec('PRAGMA foreign_keys = ON');
database.exec('BEGIN');

/** The same random numbers on every run (mulberry32). */
let seed = 206;
function random() {
  seed = (seed + 0x6d2b79f5) | 0;
  let mixed = Math.imul(seed ^ (seed >>> 15), seed | 1);
  mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61);
  return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
}
const pick = <T>(items: readonly T[]) =>
  items[Math.floor(random() * items.length)];

let position = 0;
/** A space's default categories, as ensureDefaultCategories writes them. */
function categoriesOf(spaceId: string) {
  const insert = database.prepare(
    'INSERT INTO categories (id, name, color, isDefault, position, spaceId, isUncategorized) VALUES (?, ?, ?, 1, ?, ?, ?)',
  );
  return DEFAULT_CATEGORIES.map(({ name, color }) => {
    const id = randomUUID();
    position += 1;
    insert.run(
      id,
      name,
      color,
      position,
      spaceId,
      Number(name === 'Uncategorized'),
    );
    return { id, name, color };
  });
}

interface Space {
  id: string;
  /** The share of all expenses that are in this space. */
  weight: number;
  categories: { id: string; name: string; color: string }[];
  /** The participants; the first is you. */
  members: string[];
}
const spaces: Space[] = [
  {
    id: you.personalSpaceId,
    weight: 0.7,
    categories: categoriesOf(you.personalSpaceId),
    members: [you.personalParticipantId],
  },
];
const groups = [
  { name: 'Home', weight: 0.2, others: ['Alex', 'Sam'] },
  { name: 'Trips', weight: 0.08, others: ['Kai', 'Lee', 'Max'] },
  { name: 'Work', weight: 0.02, others: ['Ana'] },
];
for (const [index, group] of groups.entries()) {
  const id = randomUUID();
  database
    .prepare('INSERT INTO groups (id, name, position) VALUES (?, ?, ?)')
    .run(id, group.name, index + 1);
  const members = ['Me', ...group.others].map((name, at) => {
    const memberId = randomUUID();
    database
      .prepare(
        'INSERT INTO group_members (id, groupId, userId, name, position) VALUES (?, ?, ?, ?, ?)',
      )
      .run(memberId, id, at === 0 ? you.userId : null, name, at + 1);
    return memberId;
  });
  spaces.push({
    id,
    weight: group.weight,
    categories: categoriesOf(id),
    members,
  });
}

const TITLES = [
  'Coffee',
  'Lunch',
  'Dinner',
  'Groceries',
  'Bus',
  'Train',
  'Taxi',
  'Fuel',
  'Rent',
  'Electricity',
  'Water bill',
  'Internet',
  'Phone',
  'Books',
  'Cinema',
  'Concert',
  'Pharmacy',
  'Doctor',
  'Hotel',
  'Flight',
  'Gift',
  'Clothes',
  'Shoes',
  'Haircut',
  'Gym',
  'Bakery',
  'Market',
  'Snacks',
  'Parking',
  'Museum',
];
const NOTES = ['Split later', 'Receipt kept', 'With friends', 'Paid by card'];

const DAY = 86_400_000;
const today = Date.now();
const first = today - 40 * 365.25 * DAY;
const step = (today - first) / count;
const insertExpense = database.prepare(
  `INSERT INTO expenses (id, title, amountMinor, currency, date, categoryId, categoryName,
   categoryColor, note, spaceId, trashOrder) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
);
const insertPayment = database.prepare(
  'INSERT INTO expense_payments (expenseId, participant, amountMinor, position) VALUES (?, ?, ?, ?)',
);
const insertShare = database.prepare(
  'INSERT INTO expense_shares (expenseId, participant, amountMinor, position) VALUES (?, ?, ?, ?)',
);
const insertChange = database.prepare(
  'INSERT INTO expense_changes (expenseId, changedAt) VALUES (?, ?)',
);
let trashOrder = 0;
for (let index = 0; index < count; index += 1) {
  // In the order they happened, but one in twenty added a few weeks late.
  const late = random() < 0.05 ? random() * 30 * DAY : 0;
  const time = first + index * step - late;
  const date = new Date(time).toISOString().slice(0, 10);
  let at = random();
  const space =
    spaces.find((item) => (at -= item.weight) < 0) ?? spaces.at(-1)!;
  const kind = random();
  const expenseCurrency = kind < 0.04 ? 'EUR' : kind < 0.05 ? 'JPY' : currency;
  const amountMinor = 100 + Math.floor(random() * 20_000);
  const category = pick(space.categories.slice(0, -1));
  const id = randomUUID();
  const trashed = random() < 0.001;
  insertExpense.run(
    id,
    pick(TITLES),
    amountMinor,
    expenseCurrency,
    date,
    category.id,
    category.name,
    category.color,
    random() < 0.1 ? pick(NOTES) : null,
    space.id,
    trashed ? (trashOrder += 1) : null,
  );
  const payer =
    space.members.length > 1 ? pick(space.members) : space.members[0];
  insertPayment.run(id, payer, amountMinor, 0);
  const sharers =
    space.members.length > 2 && random() < 0.3
      ? space.members.slice(0, 2)
      : space.members;
  for (const [order, share] of splitEvenly(amountMinor, sharers)!.entries())
    insertShare.run(id, share.participant, share.amountMinor, order);
  insertChange.run(id, Math.round(time + random() * DAY));
}
database.exec('COMMIT');
database.close();
console.log(
  `Wrote ${count} expenses to ${file} in ${((Date.now() - started) / 1000).toFixed(1)} s.`,
);
