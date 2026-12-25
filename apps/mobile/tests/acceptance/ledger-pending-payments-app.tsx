import { DatabaseSync } from 'node:sqlite';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { listCategories } from '../../src/categories/repository';
import { saveExpense } from '../../src/ledger/expenses';
import type { Seed } from '../../src/shell/e2e-seed';
import type { Database, SqlExecutor, SqlValue } from '../../src/storage';
import {
  openPhoneDatabase,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import { nameOf, phoneLocales, setPhoneClock } from './ledger-expense-app';
import {
  asRead,
  cards,
  drawnTexts,
  expensesRoot,
  inContentOf,
  linesIn,
} from './ledger-expense-list-app';
import { settle } from './shell-appearance-app';
import { nativeViews } from './shell-tabs-app';

// The pending payments of the expense list. A test writes the recorded payments that they come
// from into the phone database (LEDGER-694.2), before the app starts on it, and reads the rows as
// a screen reader finds them: a row is the one element that says Pending (LEDGER-723.2), which
// no card does. The phone is in Los Angeles, on 2026-11-18 at 15:00, in a region whose currency
// is USD, and was there when the payments were recorded.

type HostView = ReturnType<typeof nativeViews>[number];

export const TODAY = '2026-11-18';
const TIME_ZONE = 'America/Los_Angeles';

/** `time` on `date` where the phone is, in winter time, as an instant. */
export const at = (time: string, date = TODAY) =>
  Date.parse(`${date}T${time}:00-08:00`);

/** The phone's offset from UTC in `at`'s winter time, in minutes. */
export const UTC_OFFSET = -480;

/** Starts the app on `phone`, on Expenses, at 15:00 on 2026-11-18. */
export const open = (phone: Phone, now = at('15:00'), timeZone = TIME_ZONE) =>
  startOn(phone, {
    url: '/',
    timeZone,
    now: new Date(now).toISOString(),
  });

// The recorded payments

export interface Notification {
  arrivedAt?: number;
  /** The phone's offset from UTC and its region's currency then; those that it has unless given. */
  utcOffsetMinutes?: number;
  regionCurrency?: string | null;
  app?: string | null;
  title?: string | null;
  subtitle?: string | null;
  body?: string | null;
  /** The longer text that only a phone with Android records, which this one was then. */
  longText?: string | null;
}

/** What Wallet says of a payment of `amount` at `shop`, `$4.50` today at noon unless given. */
export const wallet = (
  shop: string,
  { amount = '$4.50', ...rest }: Notification & { amount?: string } = {},
): Notification => ({
  app: 'Wallet',
  title: 'Everyday Card',
  subtitle: shop,
  body: amount,
  ...rest,
});

/** What an app that is not Wallet says of a payment. */
export const bank = (body: string, rest: Notification = {}): Notification => ({
  app: 'Example Bank',
  body,
  ...rest,
});

/** Sentences of which nobody can tell which amount was paid. */
export const NO_AMOUNT = 'You spent $4.50. Available balance $1,204.33';

let written = 0;

/**
 * Writes to `phone`, whose app has opened its database and is closed, that these were recorded.
 * Gives the ID of each.
 */
export function record(phone: Phone, ...notifications: Notification[]) {
  const database = new DatabaseSync(phone.database);
  // Later ones have smaller IDs, so that an order by ID is not the order of arrival.
  const ids = notifications.map(
    () =>
      `5b2f3c8e-1d47-4a60-9c3b-${String(999_999 - ++written).padStart(12, '0')}`,
  );
  try {
    const insert = database.prepare(
      `INSERT INTO recorded_payments (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, title, subtitle, body, longText)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    );
    for (const [index, notification] of notifications.entries())
      insert.run(
        ids[index],
        notification.arrivedAt ?? at('12:00'),
        notification.utcOffsetMinutes ?? UTC_OFFSET,
        notification.regionCurrency === undefined
          ? phoneLocales()[0].currencyCode
          : notification.regionCurrency,
        notification.longText === undefined ? 'ios' : 'android',
        notification.app ?? null,
        notification.title ?? null,
        notification.subtitle ?? null,
        notification.body ?? null,
        notification.longText ?? null,
      );
  } finally {
    database.close();
  }
  return ids;
}

// Expenses

type SeedExpense = NonNullable<Seed['expenses']>[number];

/** A personal expense of 4.50 USD today, unless `fields` say otherwise. */
export const expense = (
  title: string,
  fields: Partial<SeedExpense> = {},
): SeedExpense => ({ title, amount: '4.50', date: TODAY, ...fields });

/**
 * Writes `seed` to `phone`, whose app is closed, as the screens would at `now`, 8:00 today unless
 * given: after what the phone already holds.
 */
export async function write(
  phone: Phone,
  seed: Seed = {},
  now = at('08:00'),
  more?: Parameters<typeof writeData>[2],
) {
  jest.useFakeTimers();
  setPhoneClock(TIME_ZONE, new Date(now).toISOString());
  await writeData(phone, seed, more);
}

/** Writes a personal expense of 4.50 today with what a seed cannot say: its currency or its store. */
export const writeWith = (
  phone: Phone,
  title: string,
  { currency = 'USD', store }: { currency?: string; store?: string },
) =>
  write(phone, {}, undefined, async (database, identity) => {
    const [category] = await listCategories(database, identity.personalSpaceId);
    await saveExpense(database, identity, {
      title,
      amountMinor: 450,
      currency,
      date: TODAY,
      categoryId: category.id,
      ...(store && {
        store: { name: store, address: null, latitude: null, longitude: null },
      }),
    });
  });

// The reading of the recorded payments

let beforePayments: () => Promise<void> = () => Promise.resolve();

/** What each thing that the app asks of the phone's database waits for first. */
let beforeAnything: () => Promise<void> = () => Promise.resolve();

/** Call from beforeEach: the recorded payments can be read, at once. */
export function resetPaymentReads() {
  beforePayments = () => Promise.resolve();
  beforeAnything = () => Promise.resolve();
}

/** The phone's database, in which the reads of the recorded payments can be held or fail. */
export async function openPhoneDatabaseWithPayments(): Promise<Database> {
  const database = await openPhoneDatabase();
  const behindGate = <E extends SqlExecutor>(executor: E): E => ({
    ...executor,
    all: async <T,>(sql: string, parameters?: readonly SqlValue[]) => {
      await beforeAnything();
      if (/\bfrom\s+recorded_payments\b/i.test(sql)) await beforePayments();
      return executor.all<T>(sql, parameters);
    },
  });
  return {
    ...behindGate(database),
    transaction: <T,>(work: (transaction: SqlExecutor) => Promise<T>) =>
      database.transaction((transaction) => work(behindGate(transaction))),
  };
}

/** Holds every read of the recorded payments until the returned function is called. */
export function holdPayments() {
  let release = () => undefined as void;
  const held = new Promise<void>((resolve) => {
    release = resolve;
  });
  beforePayments = () => held;
  return async () => {
    beforePayments = () => Promise.resolve();
    await act(async () => release());
    await settle();
  };
}

/** Every read of the recorded payments fails. */
export function failPayments() {
  beforePayments = () =>
    Promise.reject(new Error('database disk image is malformed'));
}

// renderRouter fakes the global timers; Node's own module keeps the real ones.
const { setImmediate: nextTurn } =
  jest.requireActual<typeof import('node:timers')>('node:timers');

/** From now on, each read of the database takes several turns of the event loop, as on a slow phone. */
export function slowDownReads(turns = 5) {
  beforeAnything = async () => {
    for (let turn = 0; turn < turns; turn += 1)
      await new Promise<void>((resolve) => nextTurn(resolve));
  };
}

// The rows

const parts = (view: HostView) => asRead(nameOf(view)).split(/, |，/);

/** The rows of pending payments in `root`, top to bottom, which say `word`. */
export const rowsIn = (root: HostView, word: string) =>
  root.queryAll(
    (view) =>
      typeof view.type === 'string' &&
      view.props.accessible === true &&
      inContentOf(root, view) &&
      parts(view).includes(word),
  );

/** The rows of pending payments that the expense list draws, top to bottom. */
export const rows = () => rowsIn(expensesRoot(), 'Pending');

/** The title of a row: its first line. */
const titleOf = (row: HostView) => linesIn(row)[0];

export function row(title: string) {
  const found = rows().find((candidate) => titleOf(candidate) === title);
  if (found === undefined) throw new Error(`No row for ${title}`);
  return found;
}

/** The one text of the row `shown` with `text` in it. */
export function textIn(shown: HostView, text: string) {
  const texts = new Set(
    linesIn(shown).filter((shownLine) => shownLine.includes(text)),
  );
  const found = [...texts].flatMap((line) => drawnTexts(shown, line));
  if (found.length !== 1)
    throw new Error(`The row has ${found.length} texts with ${text}`);
  return found[0];
}

/** `title` as `listed` names the row of a pending payment. */
export const pending = (title: string) => `${title} (pending)`;

/** What the expense list lists from top to bottom: the dates, the cards and the rows, by title. */
export function listed() {
  const root = expensesRoot();
  const all = root.queryAll(() => true);
  const dates = within(root)
    .queryAllByRole('header')
    .filter((view) => inContentOf(root, view))
    .map((view) => [view, asRead(nameOf(view))] as const)
    .filter(([, name]) => /\d{4}$/.test(name) && !name.startsWith('No '));
  return [
    ...dates,
    ...cards().map((view) => [view, titleOf(view)] as const),
    ...rows().map((view) => [view, pending(titleOf(view))] as const),
  ]
    .sort(([one], [other]) => all.indexOf(one) - all.indexOf(other))
    .map(([, name]) => name);
}

/** Waits until the expense list lists exactly `expected`, from top to bottom. */
export const expectListed = (expected: readonly string[]) =>
  waitFor(() => expect(listed()).toEqual(expected));

/**
 * The titles of the rows that the list has had until those of `titles` show and well after, each
 * list of them once, looked at after every turn of the event loop.
 */
export async function rowsUntil(titles: readonly string[]) {
  const seen: string[][] = [];
  for (let after = 0, turn = 0; after < 60; turn += 1) {
    await settle();
    const now = rows().map(titleOf);
    if (String(now) !== String(seen.at(-1))) seen.push(now);
    if (after > 0 || String(now) === String(titles)) after += 1;
    if (turn > 1000) throw new Error(`The rows were ${JSON.stringify(seen)}`);
  }
  return seen;
}

/** Waits until the rows of the list are those of `titles`, from top to bottom. */
export const expectRows = (titles: readonly string[]) =>
  waitFor(() => expect(rows().map(titleOf)).toEqual(titles));

/**
 * Scrolls the expense list to its end, however often it reads on, and gives what it listed each
 * time that it had drawn more. Jest lays nothing out, so each view that asks where it is hears
 * that it is as high as a card and under the one before it.
 */
export async function scrollToTheEnd() {
  const HEIGHT = 100;
  const SCREEN = 800;
  const place = (y: number, height = HEIGHT) => ({
    nativeEvent: { layout: { x: 0, y, width: 390, height } },
  });
  let height = 0;
  // The cards are a list inside the list that scrolls, which asks how high it is and where.
  const { measureLayout } = jest.requireActual<{
    default: { measureLayout: jest.Mock };
  }>('@react-native/jest-preset/jest/MockNativeMethods').default;
  measureLayout.mockImplementation(
    (_: unknown, tell: (...of: number[]) => void) => tell(0, 0, 390, height),
  );
  const shown = [listed()];
  // At most forty times: a list whose end keeps changing fails the test instead of holding it.
  for (let quiet = 0, tries = 0; quiet < 3 && tries < 40; tries += 1) {
    const [list] = expensesRoot().queryAll(
      (view) =>
        /ScrollView$/.test(String(view.type)) &&
        view.props.horizontal !== true &&
        inContentOf(expensesRoot(), view),
    );
    const asking = list.queryAll((view) => view.props.onLayout !== undefined);
    height = asking.length * HEIGHT;
    await act(async () => {
      await fireEvent(list, 'layout', place(0, SCREEN));
      await fireEvent(list, 'contentSizeChange', 390, height);
      for (const [index, view] of asking.entries())
        view.props.onLayout(place(index * HEIGHT));
      await fireEvent.scroll(list, {
        nativeEvent: {
          contentOffset: { x: 0, y: Math.max(0, height - SCREEN) },
          contentSize: { width: 390, height },
          layoutMeasurement: { width: 390, height: SCREEN },
        },
      });
      jest.advanceTimersByTime(200);
    });
    await settle();
    const now = listed();
    if (now.at(-1) !== shown.at(-1)!.at(-1)) {
      shown.push(now);
      quiet = 0;
    } else quiet += 1;
  }
  measureLayout.mockReset();
  return shown;
}
