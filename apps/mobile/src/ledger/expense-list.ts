import type { CategoryTemplate } from '@shared-expense/domain';
import { currencyCodes, currencyDecimals } from '@shared-expense/domain';
import type { SqlExecutor, SqlValue } from '../storage';
import { boundInMinor, type ListFilter } from './list-filter';
import { RECENTLY_EDITED, type ListOrder } from './list-order';
import type { Dates } from './list-period';

/**
 * What a list shows, worked out by the phone's database (ADR-0053). Each condition here is the
 * one the list's JavaScript used to apply to every expense: `participation` and `passesFilter` in
 * list-filter.ts, the dates of a period in list-period.ts, and the orders of LEDGER-121.1.
 */

/** You in the local data: your personal space and participant, and your user ID. */
export interface ListIdentity {
  personalSpaceId: string;
  personalParticipantId: string;
  userId: string;
}

/**
 * The expenses a list shows: a group's (`groupId`) or the expense list's, dated in `dates` or on
 * any date, that pass `filter`.
 */
export interface ListSelection {
  groupId?: string;
  dates?: Dates;
  filter: ListFilter;
}

/** SQL parameters, each numbered as it is added, so that a fragment can name one anywhere. */
class Parameters {
  readonly values: SqlValue[] = [];
  private named = new Map<string, string>();
  add(value: SqlValue, name?: string) {
    const known = name === undefined ? undefined : this.named.get(name);
    if (known) return known;
    this.values.push(value);
    const placeholder = `?${this.values.length}`;
    if (name !== undefined) this.named.set(name, placeholder);
    return placeholder;
  }
}

/** Whether `participant` is you in the space of the expense `e`: your personal participant or your member of its group. */
function isYou(sql: Parameters, identity: ListIdentity, participant: string) {
  return `(${participant} = ${sql.add(identity.personalParticipantId, 'participant')} OR EXISTS (
    SELECT 1 FROM group_members AS you
    WHERE you.id = ${participant} AND you.groupId = e.spaceId
      AND you.userId = ${sql.add(identity.userId, 'user')}))`;
}

const paidByYou = (sql: Parameters, identity: ListIdentity) =>
  `EXISTS (SELECT 1 FROM expense_payments AS paid
    WHERE paid.expenseId = e.id AND ${isYou(sql, identity, 'paid.participant')})`;

/** The amount on an expense's card: a group's whole amount, or your share on the expense list. */
const cardAmount = (
  sql: Parameters,
  identity: ListIdentity,
  inGroup: boolean,
) =>
  inGroup
    ? 'e.amountMinor'
    : `(SELECT COALESCE(SUM(share.amountMinor), 0) FROM expense_shares AS share
        WHERE share.expenseId = e.id AND ${isYou(sql, identity, 'share.participant')})`;

/**
 * The expenses a list can show on any date, none in the trash: a group's, or on the expense list
 * those of your personal space and those you pay or share.
 */
function inList(
  sql: Parameters,
  identity: ListIdentity,
  groupId: string | undefined,
) {
  if (groupId !== undefined)
    return `e.trashOrder IS NULL AND e.spaceId = ${sql.add(groupId, 'group')}`;
  return `e.trashOrder IS NULL AND (e.spaceId = ${sql.add(identity.personalSpaceId)}
    OR ${paidByYou(sql, identity)}
    OR EXISTS (SELECT 1 FROM expense_shares AS shared
      WHERE shared.expenseId = e.id AND ${isYou(sql, identity, 'shared.participant')}))`;
}

/** Each currency's code with `value` of its decimal places, as JSON for json_extract. */
const byCurrency = (value: (decimals: number) => number) =>
  JSON.stringify(
    Object.fromEntries(
      currencyCodes().map((code) => [code, value(currencyDecimals(code)!)]),
    ),
  );

/**
 * A limit in minor units of each currency. Every amount is far below the largest safe integer,
 * so a larger limit leaves the same expenses and still fits in JSON.
 */
const limits = (text: string, minimum: boolean) =>
  byCurrency((decimals) =>
    Math.min(boundInMinor(text, decimals, minimum), Number.MAX_SAFE_INTEGER),
  );

const ofCurrency = (json: string) =>
  `json_extract(${json}, '$.' || e.currency)`;

/** The conditions of the filter (LEDGER-129.2); none when it is off. */
function passing(
  sql: Parameters,
  identity: ListIdentity,
  filter: ListFilter,
  inGroup: boolean,
) {
  const conditions: string[] = [];
  const list = (values: string[]) =>
    `(SELECT value FROM json_each(${sql.add(JSON.stringify(values))}))`;
  // The name on the card: the category's own, or the one the expense keeps once it is gone.
  if (filter.categories.length)
    conditions.push(
      `COALESCE((SELECT name FROM categories WHERE id = e.categoryId), e.categoryName)
        IN ${list(filter.categories)}`,
    );
  if (filter.stores?.length) {
    // IS, so that null finds the expenses without a store.
    const stores = sql.add(JSON.stringify(filter.stores));
    conditions.push(
      `EXISTS (SELECT 1 FROM json_each(${stores}) WHERE value IS e.storeName)`,
    );
  }
  if (filter.ledgers.length)
    conditions.push(`e.spaceId IN ${list(filter.ledgers)}`);
  if (filter.payers.length)
    conditions.push(
      `EXISTS (SELECT 1 FROM expense_payments AS payer
        WHERE payer.expenseId = e.id AND payer.participant IN ${list(filter.payers)})`,
    );
  if (filter.paidByMe) conditions.push(paidByYou(sql, identity));
  if (filter.currency)
    conditions.push(`e.currency = ${sql.add(filter.currency)}`);
  const amount = cardAmount(sql, identity, inGroup);
  if (filter.min)
    conditions.push(
      `${amount} >= ${ofCurrency(sql.add(limits(filter.min, true)))}`,
    );
  if (filter.max)
    conditions.push(
      `${amount} <= ${ofCurrency(sql.add(limits(filter.max, false)))}`,
    );
  return conditions;
}

/** Everything a list shows on any date, then in its period. */
function where(
  sql: Parameters,
  identity: ListIdentity,
  { groupId, dates, filter }: ListSelection,
) {
  const conditions = [
    inList(sql, identity, groupId),
    ...passing(sql, identity, filter, groupId !== undefined),
  ];
  if (dates)
    conditions.push(
      `e.date BETWEEN ${sql.add(dates.from)} AND ${sql.add(dates.to)}`,
    );
  return conditions.join(' AND ');
}

/**
 * The order of the cards (LEDGER-121.1). Ties keep the order of LEDGER-28.1, latest date first and
 * then the one added last, except that Oldest First turns all of it around.
 */
function ordering(
  sql: Parameters,
  identity: ListIdentity,
  order: ListOrder,
  inGroup: boolean,
) {
  switch (order) {
    case 'newest':
      return 'e.date DESC, e.rowid DESC';
    case 'oldest':
      return 'e.date, e.rowid';
    case 'edited':
      return RECENTLY_EDITED;
    case 'highest':
    case 'lowest': {
      // The amount in the currency's whole units, as a double, as JavaScript divides it.
      const units = `CAST(${cardAmount(sql, identity, inGroup)} AS REAL) / ${ofCurrency(
        sql.add(byCurrency((decimals) => 10 ** decimals)),
      )}`;
      return `${units} ${order === 'highest' ? 'DESC' : 'ASC'}, e.date DESC, e.rowid DESC`;
    }
  }
}

export interface ListSummary {
  /** Whether the list has an expense on any date, whatever its filter. */
  any: boolean;
  /** How many expenses the list shows. */
  count: number;
  /** The sum of their card amounts in each of their currencies, by currency code. */
  totals: { currency: string; total: bigint }[];
  /**
   * When the period shows none of the list's expenses: the latest date before the period of an
   * expense that passes the filter, if there is one (LEDGER-116.4).
   */
  latestBefore?: string;
}

/** What readListSummary gives for all dates without a filter, where nothing is added up (LEDGER-35.7). */
export async function readListCount(
  database: SqlExecutor,
  identity: ListIdentity,
): Promise<ListSummary> {
  const sql = new Parameters();
  const [{ count }] = await database.all<{ count: number }>(
    `SELECT COUNT(*) AS count FROM expenses AS e WHERE ${inList(sql, identity, undefined)}`,
    sql.values,
  );
  return { count, any: count > 0, totals: [] };
}

/** Whether the expense list can list five expenses, of any dates (LEDGER-773.1). Looks for no more. */
export async function hasFiveExpenses(
  database: SqlExecutor,
  identity: ListIdentity,
): Promise<boolean> {
  const sql = new Parameters();
  const found = await database.all(
    `SELECT 1 FROM expenses AS e WHERE ${inList(sql, identity, undefined)} LIMIT 5`,
    sql.values,
  );
  return found.length === 5;
}

/** The count and totals of what the list shows, and what it says when it shows nothing. */
export async function readListSummary(
  database: SqlExecutor,
  identity: ListIdentity,
  selection: ListSelection,
): Promise<ListSummary> {
  const inGroup = selection.groupId !== undefined;
  const sql = new Parameters();
  const rows = await database.all<{
    currency: string;
    count: number;
    total: string;
  }>(
    `SELECT e.currency AS currency, COUNT(*) AS count,
       CAST(SUM(${cardAmount(sql, identity, inGroup)}) AS TEXT) AS total
     FROM expenses AS e WHERE ${where(sql, identity, selection)}
     GROUP BY e.currency ORDER BY e.currency`,
    sql.values,
  );
  const count = rows.reduce((sum, row) => sum + row.count, 0);
  const totals = rows.map(({ currency, total }) => ({
    currency,
    total: BigInt(total),
  }));
  if (count > 0) return { any: true, count, totals };
  const any = new Parameters();
  const [{ found }] = await database.all<{ found: number }>(
    `SELECT EXISTS (SELECT 1 FROM expenses AS e
       WHERE ${inList(any, identity, selection.groupId)}) AS found`,
    any.values,
  );
  if (!found || !selection.dates) return { any: found === 1, count, totals };
  const before = new Parameters();
  const [latest] = await database.all<{ date: string }>(
    `SELECT e.date AS date FROM expenses AS e
     WHERE ${where(before, identity, { ...selection, dates: undefined })}
       AND e.date < ${before.add(selection.dates.from)}
     ORDER BY e.date DESC LIMIT 1`,
    before.values,
  );
  return { any: true, count, totals, latestBefore: latest?.date };
}

/**
 * Whether the list can show the expense `id` on some date but its filter hides it (LEDGER-142.1):
 * on the expense list only an expense you are involved in counts.
 */
export async function filterHides(
  database: SqlExecutor,
  identity: ListIdentity,
  selection: Omit<ListSelection, 'dates'>,
  id: string,
) {
  const sql = new Parameters();
  const expense = sql.add(id);
  const [{ listed, passes }] = await database.all<{
    listed: number;
    passes: number;
  }>(
    `SELECT
       EXISTS (SELECT 1 FROM expenses AS e
         WHERE e.id = ${expense} AND ${inList(sql, identity, selection.groupId)}) AS listed,
       EXISTS (SELECT 1 FROM expenses AS e
         WHERE e.id = ${expense} AND ${where(sql, identity, selection)}) AS passes`,
    sql.values,
  );
  return listed === 1 && passes === 0;
}

/** The SQL that picks every expense the list shows, for listExpensesForCards. */
export function insightsSelection(
  identity: ListIdentity,
  selection: ListSelection,
) {
  const sql = new Parameters();
  return {
    where: `WHERE ${where(sql, identity, selection)}`,
    parameters: sql.values,
  };
}

/**
 * The SQL that picks the first `limit` expenses the list shows, in its order: a WHERE clause of
 * their rowids, its ORDER BY and their parameters, for listExpensesForCards.
 */
export function listPage(
  identity: ListIdentity,
  selection: ListSelection,
  order: ListOrder,
  limit: number,
) {
  const sql = new Parameters();
  const inGroup = selection.groupId !== undefined;
  const orderBy = ordering(sql, identity, order, inGroup);
  return {
    where: `WHERE e.rowid IN (SELECT e.rowid FROM expenses AS e
      WHERE ${where(sql, identity, selection)}
      ORDER BY ${orderBy} LIMIT ${sql.add(limit)})`,
    orderBy,
    parameters: sql.values,
  };
}

/** What an expense has that a payment can be told by (LEDGER-720.2, LEDGER-721.1). */
export interface EnteredExpense {
  title: string;
  store: string | null;
  date: string;
  currency: string;
  amountMinor: number;
  /** What you paid of it. */
  yourPaid: number;
}

/**
 * The expenses on `dates` that the expense list can list, the one added first first, without
 * those that entered a payment: they take off no other (LEDGER-739.1).
 */
export function readEnteredExpenses(
  database: SqlExecutor,
  identity: ListIdentity,
  dates: readonly string[],
) {
  const sql = new Parameters();
  return database.all<EnteredExpense>(
    `SELECT e.title, e.storeName AS store, e.date, e.currency, e.amountMinor,
       (SELECT COALESCE(SUM(paid.amountMinor), 0) FROM expense_payments AS paid
        WHERE paid.expenseId = e.id AND ${isYou(sql, identity, 'paid.participant')}) AS yourPaid
     FROM expenses AS e WHERE ${inList(sql, identity, undefined)}
       AND e.date IN (SELECT value FROM json_each(${sql.add(JSON.stringify(dates))}))
       AND e.id NOT IN (SELECT expenseId FROM entered_payments)
     ORDER BY e.rowid`,
    sql.values,
  );
}

/** The words a search looks in for each expense (LEDGER-125.3). */
export interface ExpenseTexts {
  id: string;
  title: string;
  note: string | null;
  /** The name on its card. */
  categoryName: string;
  nameTemplate?: CategoryTemplate | null;
  isUncategorized?: number;
  /** The group it is in, or your space. */
  spaceId: string;
  /** Its group's, if it is in one. */
  groupName: string | null;
}

/** The words of the expenses `conditions` picks. */
const textsOf = (conditions: string) =>
  `SELECT e.id AS id, e.title AS title, e.note AS note,
     COALESCE(c.name, e.categoryName) AS categoryName, c.nameTemplate, c.isUncategorized,
     e.spaceId AS spaceId, (SELECT name FROM groups WHERE id = e.spaceId) AS groupName
   FROM expenses AS e LEFT JOIN categories c ON c.id=e.categoryId
   WHERE ${conditions}`;

/** The words of every expense the list shows on any date, in its order. */
export function readListTexts(
  database: SqlExecutor,
  identity: ListIdentity,
  selection: ListSelection,
  order: ListOrder,
) {
  const sql = new Parameters();
  const inGroup = selection.groupId !== undefined;
  return database.all<ExpenseTexts>(
    `${textsOf(where(sql, identity, { ...selection, dates: undefined }))}
     ORDER BY ${ordering(sql, identity, order, inGroup)}`,
    sql.values,
  );
}

/** The words of the groups' expenses the expense list leaves out (LEDGER-440.1). */
export function readTextsOutsideList(
  database: SqlExecutor,
  identity: ListIdentity,
) {
  const sql = new Parameters();
  return database.all<ExpenseTexts>(
    textsOf(
      `e.trashOrder IS NULL AND NOT (${inList(sql, identity, undefined)})`,
    ),
    sql.values,
  );
}

type OptionRow = {
  store: string | null;
  category: string;
  categoryId: string;
  currency: string;
  spaceId: string;
  seen: string;
};

/**
 * The lists of stable filter values, in first appearance order (LEDGER-130.2).
 * Keep the source IDs with the result so an open filter can relabel its choices
 * on a language change, without a second scan of the expenses (LEDGER-431.3).
 */
export class ListOptions {
  readonly categories: string[];
  readonly currencies: string[];
  readonly ledgers: string[];
  readonly payers: string[];
  /** Null for the expenses without a store (LEDGER-443.1). */
  readonly stores: (string | null)[];
  readonly #sources = new Map<string, Set<string>>();

  constructor(
    rows: OptionRow[],
    groupId: string | undefined,
    payers: string[],
  ) {
    const options = (key: 'category' | 'currency' | 'spaceId') =>
      inFirstOrder(rows.map((row) => ({ value: row[key], seen: row.seen })));
    this.stores = inFirstOrder(
      rows.map(({ store, seen }) => ({ value: store, seen })),
    );
    this.categories = options('category');
    this.currencies = options('currency');
    this.ledgers = groupId === undefined ? options('spaceId') : [];
    this.payers = payers;
    for (const { category, categoryId } of rows) {
      const ids = this.#sources.get(category) ?? new Set<string>();
      ids.add(categoryId);
      this.#sources.set(category, ids);
    }
  }

  categoryIds(name: string): ReadonlySet<string> | undefined {
    return this.#sources.get(name);
  }
}

/**
 * A key that sorts an expense, and one of its payments, as LEDGER-28.1 and the payment order do,
 * the last first.
 */
const latest = (payment?: string) =>
  `MAX(printf('%s%020d', e.date, e.rowid)${
    payment === undefined
      ? ''
      : ` || printf('%010d%020d', 999999999 - ${payment}.position, 9223372036854775807 - ${payment}.rowid)`
  })`;

/** The values in the order of their rows' keys, the last first. No two rows have the same key. */
function inFirstOrder<T>(rows: { value: T; seen: string }[]) {
  return [
    ...new Set(
      rows.sort((a, b) => (a.seen < b.seen ? 1 : -1)).map(({ value }) => value),
    ),
  ];
}

/** Preserve the identities behind a filter value, including the distinction
 * between a current template and the literal spelling saved on an expense. */
export async function readListOptions(
  database: SqlExecutor,
  identity: ListIdentity,
  groupId: string | undefined,
): Promise<ListOptions> {
  const sql = new Parameters();
  const rows = await database.all<OptionRow>(
    `SELECT COALESCE((SELECT name FROM categories WHERE id = e.categoryId), e.categoryName) AS category,
       e.currency AS currency, e.spaceId AS spaceId, e.categoryId AS categoryId, e.storeName AS store, ${latest()} AS seen
     FROM expenses AS e WHERE ${inList(sql, identity, groupId)}
     GROUP BY 1, 2, 3, 4, 5`,
    sql.values,
  );
  let payers: string[] = [];
  if (groupId !== undefined) {
    const group = new Parameters();
    payers = inFirstOrder(
      await database.all<{ value: string; seen: string }>(
        `SELECT p.participant AS value, ${latest('p')} AS seen
         FROM expenses AS e JOIN expense_payments AS p ON p.expenseId = e.id
         WHERE ${inList(group, identity, groupId)} GROUP BY 1`,
        group.values,
      ),
    );
  }
  return new ListOptions(rows, groupId, payers);
}

/** The years the list has an expense in, latest first, whatever its filter (LEDGER-435.1). */
export async function readListYears(
  database: SqlExecutor,
  identity: ListIdentity,
  groupId?: string,
) {
  const sql = new Parameters();
  const rows = await database.all<{ year: string }>(
    `SELECT DISTINCT substr(e.date,1,4) AS year FROM expenses AS e
      WHERE ${inList(sql, identity, groupId)} ORDER BY year DESC`,
    sql.values,
  );
  return rows.map(({ year }) => year);
}

/** The dates of those of `ids`, expenses and repayments, that the list can show on some date. */
export function readListDates(
  database: SqlExecutor,
  identity: ListIdentity,
  groupId: string | undefined,
  ids: readonly string[],
) {
  const sql = new Parameters();
  const placed = `(SELECT value FROM json_each(${sql.add(JSON.stringify(ids))}))`;
  // A group's screen lists its repayments too (LEDGER-352.1).
  const repayments =
    groupId === undefined
      ? ''
      : `UNION ALL SELECT r.id, r.date FROM repayments AS r
         WHERE r.spaceId = ${sql.add(groupId, 'group')} AND r.id IN ${placed}`;
  return database.all<{ id: string; date: string }>(
    `SELECT e.id AS id, e.date AS date FROM expenses AS e
     WHERE ${inList(sql, identity, groupId)} AND e.id IN ${placed} ${repayments}`,
    sql.values,
  );
}
