import {
  compareSyncStamps,
  currencyDecimals,
  hasSyncTexts,
  hasUuidForId,
  isLocalDate,
  isSyncId,
  isSyncUuid,
  syncUnitIds,
  syncUnitUuids,
} from '@shared-expense/domain';
import { appMigrations } from '../shell';
import {
  compareMigrations,
  runMigrations,
  type Database,
  type SqlExecutor,
} from '../storage';
import { readDeviceIdentity } from '../sharing/device-identity';
import { tellDoorbell } from '../sharing/doorbell-signal';
import { openDatabaseFile } from '../storage/expo-files';
import { deleteGroupKeys } from '../sync/read-only-copy';
import { UNSENT_EVENTS, latestStamp, saveLatestStamp } from '../sync/records';
import { countLocalDataReplacement } from '../sync/replacements';
import { readGroupKey } from '../sync/transport';
import {
  STORED_REPAYMENT,
  listUnsentRepayments,
} from '../sync/unsent-repayments';
import { CREATE_EXPORT_TABLE, EXPORT_TABLE } from './export';

/** What the confirmation says about an export file (BACKUP-11.3). */
export interface ExportFileSummary {
  exportedAt: Date;
  /** Archived groups too. */
  groups: number;
  /** Without those in the Trash. */
  expenses: number;
  /**
   * The names of the shared ledgers this phone is in that the file would take from it, in
   * the order they were created: such a file is not imported (BACKUP-28.1).
   */
  memberOf: string[];
  /**
   * How many changes of the phone's shared groups an import of the file would lose: the
   * unsent events of the shared ledgers this phone is in that the file does not hold, and
   * the repayments a shared ledger or a read-only copy does not have whole that the file
   * does not hold as they are stored.
   */
  unsentLost: number;
  /**
   * How many of them are of shared ledgers this phone is in, which a sync would send first.
   * The others are repayments of read-only copies, which do not sync (SYNC-302.1).
   */
  couldBeSent: number;
  /** The file's shared ledgers that are no read-only copies, with their key epochs. */
  ledgers: { groupId: string; epoch: number }[];
}

/** The file is a sound export from a later version of the app than this one (BACKUP-17.1). */
export class NewerExportFile extends Error {}

function check(holds: boolean): asserts holds {
  if (!holds) throw new Error('The file cannot be used');
}

/**
 * What a database's schema holds, apart from SQLite's own tables and an export file's
 * table. The text is as SQLite wrote it, so `tests/tooling/sqlite-version.test.cjs` stops
 * a change of the SQLite the app ships until export files were checked across it.
 */
const schemaOf = async (executor: SqlExecutor) =>
  JSON.stringify(
    await executor.all(
      `SELECT type, name, tbl_name, sql FROM sqlite_master
       WHERE substr(name, 1, 7) <> 'sqlite_' AND name <> '${EXPORT_TABLE}'
       ORDER BY type, name`,
    ),
  );

/** One row for each thing in the file that breaks a bookkeeping rule the schema cannot express (BACKUP-16.7). */
const BROKEN_RULES = `
  SELECT 1 WHERE NOT EXISTS (SELECT 1 FROM local_identity)
  UNION ALL
  SELECT 1 FROM (SELECT spaceId FROM categories UNION ALL SELECT spaceId FROM expenses)
    WHERE spaceId NOT IN (
      SELECT personalSpaceId FROM local_identity UNION ALL SELECT id FROM groups)
  UNION ALL
  SELECT 1 FROM (
      SELECT expenseId, participant FROM expense_payments
      UNION ALL
      SELECT expenseId, participant FROM expense_shares) AS allocation
    JOIN expenses ON expenses.id = allocation.expenseId
    CROSS JOIN local_identity
    WHERE CASE WHEN expenses.spaceId = local_identity.personalSpaceId
      THEN allocation.participant <> local_identity.personalParticipantId
      ELSE expenses.spaceId NOT IN (SELECT groupId FROM sync_groups)
        AND allocation.participant NOT IN (SELECT id FROM group_members WHERE groupId = expenses.spaceId)
    END
  UNION ALL
  SELECT 1 FROM expenses
    WHERE amountMinor <> (
        SELECT COALESCE(SUM(amountMinor), 0) FROM expense_payments WHERE expenseId = expenses.id)
      OR amountMinor <> (
        SELECT COALESCE(SUM(amountMinor), 0) FROM expense_shares WHERE expenseId = expenses.id)
  UNION ALL
  SELECT 1 FROM expense_splits AS split
    WHERE split.way = 'percentage' AND (
      (SELECT COALESCE(SUM(percentage), 0) FROM expense_split_percentages
        WHERE expenseId = split.expenseId) <> 100
      OR EXISTS (SELECT 1 FROM expense_shares AS share
        WHERE share.expenseId = split.expenseId AND share.participant NOT IN (
          SELECT participant FROM expense_split_percentages WHERE expenseId = split.expenseId))
      OR EXISTS (SELECT 1 FROM expense_split_percentages AS typed
        WHERE typed.expenseId = split.expenseId AND typed.participant NOT IN (
          SELECT participant FROM expense_shares WHERE expenseId = split.expenseId)))
  UNION ALL
  -- What goes with a split By amount (BACKUP-35.2): amounts of people in the split that come
  -- to no more than the expense's amount; shared equally, people in the split and not all of
  -- them; by percentage, one for each person in the split and no row, empty or not, for anyone
  -- else, 100 together. What the way of what is left does not use is let in. The tables check
  -- each amount and percentage, one for a person, and the way of what is left. An expense has
  -- one way: none that is split By amount has a row in expense_splits too.
  SELECT 1 FROM expense_splits_by_amount AS split
    WHERE split.expenseId IN (SELECT expenseId FROM expense_splits)
      OR (SELECT COALESCE(SUM(amountMinor), 0) FROM expense_split_amounts
        WHERE expenseId = split.expenseId)
        > (SELECT amountMinor FROM expenses WHERE id = split.expenseId)
      OR EXISTS (SELECT 1 FROM expense_split_amounts AS typed
        WHERE typed.expenseId = split.expenseId AND typed.participant NOT IN (
          SELECT participant FROM expense_shares WHERE expenseId = split.expenseId))
      OR split.leftOver <> 'proportion' AND EXISTS (
        SELECT 1 FROM expense_left_over_people AS person
        WHERE person.expenseId = split.expenseId AND person.participant NOT IN (
          SELECT participant FROM expense_shares WHERE expenseId = split.expenseId))
      OR split.leftOver = 'equally' AND
        (SELECT COUNT(*) FROM expense_left_over_people WHERE expenseId = split.expenseId)
        = (SELECT COUNT(*) FROM expense_shares WHERE expenseId = split.expenseId)
      OR split.leftOver = 'percentage' AND (
        (SELECT COALESCE(SUM(percentage), 0) FROM expense_left_over_people
          WHERE expenseId = split.expenseId) <> 100
        OR EXISTS (SELECT 1 FROM expense_shares AS share
          WHERE share.expenseId = split.expenseId AND share.participant NOT IN (
            SELECT participant FROM expense_left_over_people
            WHERE expenseId = split.expenseId AND percentage IS NOT NULL)))
  UNION ALL
  -- What goes with a split By item, a row above whose way is 'item' (BACKUP-44.2): no amounts
  -- of By amount; no more than 100 items, which come to no more than the expense's amount;
  -- an item's people in the split and not all of it. Its Left over setting is By amount's,
  -- checked above. Items go with a split By item only. The tables check each amount, and one
  -- row for a person in an item; readExportFile checks the names, trimmed as the form trims.
  SELECT 1 FROM expense_splits_by_amount AS split
    WHERE split.way = 'item' AND (
        EXISTS (SELECT 1 FROM expense_split_amounts WHERE expenseId = split.expenseId)
        OR (SELECT COUNT(*) FROM expense_split_items WHERE expenseId = split.expenseId) > 100
        OR (SELECT COALESCE(SUM(amountMinor), 0) FROM expense_split_items
          WHERE expenseId = split.expenseId)
          > (SELECT amountMinor FROM expenses WHERE id = split.expenseId)
        OR EXISTS (SELECT 1 FROM expense_split_item_people AS person
          WHERE person.expenseId = split.expenseId AND person.participant NOT IN (
            SELECT participant FROM expense_shares WHERE expenseId = split.expenseId))
        OR EXISTS (SELECT 1 FROM expense_split_items AS item
          WHERE item.expenseId = split.expenseId
            AND (SELECT COUNT(*) FROM expense_split_item_people
              WHERE expenseId = item.expenseId AND position = item.position)
            = (SELECT COUNT(*) FROM expense_shares WHERE expenseId = split.expenseId)))
      OR split.way = 'amount' AND EXISTS (
        SELECT 1 FROM expense_split_items WHERE expenseId = split.expenseId)
  UNION ALL
  -- A repayment is a group's, between two of its members, former ones too; a shared ledger's
  -- may name anyone, by an ID that OWN_IDS checks (BACKUP-31.1, BACKUP-45.2). Its table
  -- checks the amount and that the two differ.
  SELECT 1 FROM repayments
    WHERE spaceId NOT IN (SELECT id FROM groups)
      OR spaceId NOT IN (SELECT groupId FROM sync_groups) AND (
        payer NOT IN (SELECT id FROM group_members WHERE groupId = repayments.spaceId)
        OR receiver NOT IN (SELECT id FROM group_members WHERE groupId = repayments.spaceId))`;

/**
 * An ID as SQLite's `hex` writes it where it is text, and NULL where it is not: on iOS a
 * text is read up to its first NUL (ADR-0061), and bytes are no ID however they read.
 */
const inHex = (column: string) =>
  `CASE typeof(${column}) WHEN 'text' THEN hex(${column}) END`;

/**
 * The file's own IDs that SYNC-451.1 rules, each `inHex`: an expense's and a repayment's
 * own, in every space and the trash (BACKUP-46.2); a repayment's payer and receiver, which
 * in a group that is no shared ledger are members of it, checked below (BACKUP-45.2); a
 * group's that is no shared ledger, and those of its members, former ones too; and every
 * category's, whatever its space (BACKUP-49.1). A shared ledger's group and members are
 * its stored records (BACKUP-48.2).
 */
const OWN_IDS = `
  SELECT ${inHex('id')} AS id FROM expenses
  UNION ALL
  SELECT ${inHex('id')} FROM repayments
  UNION ALL
  SELECT ${inHex('payer')} FROM repayments
  UNION ALL
  SELECT ${inHex('receiver')} FROM repayments
  UNION ALL
  SELECT ${inHex('id')} FROM groups WHERE id NOT IN (SELECT groupId FROM sync_groups)
  UNION ALL
  SELECT ${inHex('id')} FROM group_members
    WHERE groupId NOT IN (SELECT groupId FROM sync_groups)
  UNION ALL
  SELECT ${inHex('id')} FROM categories`;

/**
 * What the shared ledgers' and read-only copies' records hold, and the received results
 * kept beside them (SYNC-351.1), each as `{"record": …}`, with its ID column `inHex`.
 */
const STORED_RECORDS = `
  SELECT type, ${inHex('id')} AS id, '{"record":' || record || '}' AS state
    FROM sync_records
  UNION ALL
  SELECT type, ${inHex('id')}, state FROM sync_received WHERE state IS NOT NULL`;

/** One or more visible ASCII characters, U+0021 to U+007E, as SQLite's `hex` writes them. */
const VISIBLE_ASCII_IN_HEX = /^(?:2[1-9A-F]|[3-6][0-9A-F]|7[0-9A-E])+$/;

/** Whether an ID `inHex` is one SYNC-451.1 lets in. */
const isSyncIdInHex = (id: string | null): id is string =>
  id !== null && VISIBLE_ASCII_IN_HEX.test(id);

/** The ID that one `inHex` of visible ASCII characters is. */
const idOfHex = (hex: string) =>
  hex.replace(/../g, (byte) => String.fromCharCode(parseInt(byte, 16)));

/**
 * The texts a person typed that the file's tables hold, whatever their space, an expense's
 * note apart (BACKUP-54.1): what a shared ledger's events take from them (SYNC-468.1), the
 * local identity's name, which names a member, and a join request's name, which the phone
 * sends again. Each as SQLite's `hex` writes it, and NULL as an empty text: read as a text,
 * one ends at its first NUL on iOS (ADR-0061). A column another phone fills is not here.
 */
const TYPED_TEXTS = `
  SELECT hex(title) AS text FROM expenses
  UNION ALL
  SELECT hex(categoryName) FROM expenses
  UNION ALL
  SELECT hex(storeName) FROM expenses
  UNION ALL
  SELECT hex(storeAddress) FROM expenses
  UNION ALL
  SELECT hex(name) FROM expense_split_items
  UNION ALL
  SELECT hex(name) FROM categories
  UNION ALL
  SELECT hex(name) FROM groups
  UNION ALL
  SELECT hex(name) FROM group_members
  UNION ALL
  SELECT hex(name) FROM local_identity
  UNION ALL
  SELECT hex(name) FROM join_requests`;

/** Every expense's note, as `TYPED_TEXTS` gives a text. */
const TYPED_NOTES = 'SELECT hex(note) AS text FROM expenses';

/**
 * A control character, U+0000 to U+001F or U+007F to U+009F, in a text as SQLite's `hex`
 * writes its UTF-8 bytes (SYNC-468.1): a byte below 20, the byte 7F, or C2 before a byte
 * from 80 to 9F. A byte below 80 is a character by itself, and C2 only ever starts one, so
 * nothing else reads so. Whether the bytes are UTF-8 at all is not judged (BACKUP-54.1).
 */
const CONTROL_IN_HEX = /^(?:..)*?(?:[01].|7F|C2[89].)/;

/** The same in a note, which may hold a tab, 09, and a line feed, 0A. */
const CONTROL_IN_NOTE_IN_HEX = /^(?:..)*?(?:0[0-8B-F]|1.|7F|C2[89].)/;

/**
 * Whether a stored record, or a received result, is one an event or a snapshot may bring.
 * Its ID column and the IDs in it follow SYNC-451.1 (BACKUP-48.2): its own, and those its
 * units' values hold. A group's or a member's ID, in the column and in the JSON, each by
 * itself, is a UUID, and so are the member ID and the user ID a roster entry represents
 * (SYNC-467.1), and the texts its units' values hold have no character SYNC-468.1 refuses
 * (BACKUP-55.1). It is read as a record of the type its row gives and as one of the type
 * its JSON gives, both. What is no record of the app's holds nothing from where it differs,
 * and no rule here is about it: an ID that is absent and a value that is no text are not
 * judged, and a unit that cannot be read leaves the others.
 */
function isStoredRecord(
  type: string,
  id: string | null,
  state: string,
): boolean {
  const ids: unknown[] = [];
  const uuids: unknown[] = [];
  let ofUuid = hasUuidForId(type);
  let texts = true;
  try {
    const { record } = JSON.parse(state) as {
      record: { id?: unknown; type?: unknown; units: Record<string, unknown> };
    };
    ids.push(record.id);
    ofUuid ||= hasUuidForId(record.type);
    for (const [name, unit] of Object.entries(record.units))
      for (const of of [type, record.type]) {
        const value = (unit as { value?: unknown } | null)?.value;
        ids.push(...syncUnitIds(of, name, value));
        uuids.push(...syncUnitUuids(of, name, value));
        texts &&= hasSyncTexts(of, name, value);
      }
  } catch {
    // Not JSON, or of another shape.
  }
  const found = (list: unknown[]) => list.filter((one) => one !== undefined);
  // The record's own ID is the first found, when its JSON writes one.
  if (ofUuid) uuids.push(...ids.slice(0, 1));
  return (
    isSyncIdInHex(id) &&
    found(ids).every(isSyncId) &&
    (!ofUuid || isSyncUuid(idOfHex(id))) &&
    found(uuids).every(isSyncUuid) &&
    texts
  );
}

/**
 * Whether the names of the split's rows in an own money change, which Use Mine makes an
 * event of (SYNC-132.1), have no character SYNC-468.1 refuses (BACKUP-55.1). What is no JSON
 * holds none.
 */
function hasRowNamesOfEvents(money: string): boolean {
  try {
    return hasSyncTexts('expense', 'money', JSON.parse(money));
  } catch {
    return true;
  }
}

/**
 * Whether the phone holds the group key of its own key epoch for the ledger and lacks the
 * one of the epoch the file records: the file is from an earlier time in the group, whose
 * keys went when the ledger became a copy (BACKUP-28.1). A secure store that cannot be
 * read says nothing.
 */
async function lacksTheFilesKey(
  groupId: string,
  epoch: number,
  filedEpoch: number,
): Promise<boolean> {
  const held = (of: number) =>
    readGroupKey(groupId, of, (cause) => {
      throw cause;
    });
  try {
    return !!(await held(epoch)) && !(await held(filedEpoch));
  } catch {
    return false;
  }
}

/**
 * What an import of `file` would do to the shared ledgers this phone is in (ADR-0042):
 * which of them the file does not hold as this phone's shared ledger, and how many of
 * their unsent events it does not hold either. A read-only copy is not one the phone is in,
 * and none of its unsent events counts: it could not send them, and a rejoin drops them.
 * What a rejoin keeps of a copy does count (BACKUP-11.3): each repayment its group does not
 * have whole, once, however many unsent events point at it. In a shared ledger the phone is
 * in, such a repayment counts when no unsent event points at it, as one a build from before
 * repayments synced left: with one, its events are counted already. A repayment the file
 * holds as the phone stores it comes back with the import, and is not counted.
 */
async function sharedLedgersAtStake(database: Database, file: SqlExecutor) {
  const mine = await database.all<{
    groupId: string;
    name: string;
    device: string;
    epoch: number;
  }>(
    `SELECT s.groupId, g.name, s.device, s.epoch FROM sync_groups s
     JOIN groups g ON g.id = s.groupId WHERE s.readOnly IS NULL ORDER BY g.position`,
  );
  const filed = new Map(
    (
      await file.all<{ groupId: string; device: string; epoch: number }>(
        'SELECT groupId, device, epoch FROM sync_groups WHERE readOnly IS NULL',
      )
    ).map((ledger) => [ledger.groupId, ledger]),
  );
  const memberOf: string[] = [];
  for (const { groupId, name, device, epoch } of mine) {
    const theirs = filed.get(groupId);
    if (
      theirs?.device !== device ||
      (await lacksTheFilesKey(groupId, epoch, theirs.epoch))
    )
      memberOf.push(name);
  }
  const kept = new Set(
    (await file.all<{ id: string }>(`SELECT id FROM ${UNSENT_EVENTS}`)).map(
      ({ id }) => id,
    ),
  );
  const unsent = await database.all<{ id: string }>(
    `SELECT o.id FROM ${UNSENT_EVENTS} o JOIN sync_groups s ON s.groupId = o.groupId
     WHERE s.readOnly IS NULL`,
  );
  const filedRepayments = new Set(
    (
      await file.all<{ stored: string }>(
        `SELECT ${STORED_REPAYMENT} AS stored FROM repayments r`,
      )
    ).map(({ stored }) => stored),
  );
  const repayments = (await listUnsentRepayments(database)).filter(
    ({ inCopy, waiting, stored }) =>
      (inCopy || !waiting) && !filedRepayments.has(stored),
  );
  const lostEvents = unsent.filter(({ id }) => !kept.has(id)).length;
  return {
    memberOf,
    unsentLost: lostEvents + repayments.length,
    couldBeSent: lostEvents + repayments.filter(({ inCopy }) => !inCopy).length,
  };
}

/**
 * Checks the file at `path`, which comes from outside the app, in the order ADR-0020
 * gives, and brings an older one up to date. Resolves with what the confirmation shows,
 * and rejects with `NewerExportFile` for a file from a later version, or with another
 * error for a file that cannot be used (BACKUP-15.1). `database` is the phone's.
 */
export async function readExportFile(
  database: Database,
  path: string,
): Promise<ExportFileSummary> {
  const file = await openDatabaseFile(path);
  try {
    // Nothing a schema can name runs with more rights than a query has, and a damaged
    // page is found before it is used.
    await file.exec('PRAGMA trusted_schema = OFF; PRAGMA cell_size_check = ON');
    check(
      JSON.stringify(await file.all('PRAGMA integrity_check')) ===
        '[{"integrity_check":"ok"}]',
    );

    const version = await compareMigrations(file, appMigrations);
    if (version === 'newer') throw new NewerExportFile();
    check(version !== 'different');

    // Before a migration runs on it, so that nothing the file brought is executed.
    const [{ programs }] = await file.all<{ programs: number }>(
      "SELECT count(*) AS programs FROM sqlite_master WHERE type IN ('view', 'trigger')",
    );
    check(programs === 0);
    if (version === 'older') await runMigrations(file, appMigrations);

    // The phone's own schema is what the app's migrations make.
    check((await schemaOf(file)) === (await schemaOf(database)));
    check(
      JSON.stringify(
        await file.all(
          `SELECT type, sql FROM sqlite_master WHERE name = '${EXPORT_TABLE}'`,
        ),
      ) === JSON.stringify([{ type: 'table', sql: CREATE_EXPORT_TABLE }]),
    );

    const times = await file.all<{ exportedAt: unknown }>(
      `SELECT exportedAt FROM ${EXPORT_TABLE}`,
    );
    const exportedAt = times.length === 1 ? times[0].exportedAt : undefined;
    check(typeof exportedAt === 'number' && Number.isInteger(exportedAt));
    check(!Number.isNaN(new Date(exportedAt).getTime()));

    check((await file.all('PRAGMA foreign_key_check')).length === 0);
    check((await file.all(BROKEN_RULES)).length === 0);
    // A stored item name is not empty once trimmed as the name field trims (BACKUP-44.2).
    const names = await file.all<{ name: string }>(
      'SELECT name FROM expense_split_items WHERE name IS NOT NULL',
    );
    check(names.every(({ name }) => name.trim() !== ''));
    // No ID the app gives, and none a phone stores for a record, is one that no event or
    // snapshot may hold (BACKUP-45.2, BACKUP-46.2, BACKUP-48.2, BACKUP-49.1), and neither is
    // a text a stored record holds (BACKUP-55.1).
    const own = await file.all<{ id: string | null }>(OWN_IDS);
    check(own.every(({ id }) => isSyncIdInHex(id)));
    const stored = await file.all<{
      type: string;
      id: string | null;
      state: string;
    }>(STORED_RECORDS);
    check(
      stored.every(({ type, id, state }) => isStoredRecord(type, id, state)),
    );
    const ownMoney = await file.all<{ money: string }>(
      'SELECT money FROM sync_own_money',
    );
    check(ownMoney.every(({ money }) => hasRowNamesOfEvents(money)));
    // No text a person typed holds a control character; a note may hold a line feed and a
    // tab (BACKUP-54.1).
    const typed = await file.all<{ text: string }>(TYPED_TEXTS);
    check(!typed.some(({ text }) => CONTROL_IN_HEX.test(text)));
    const notes = await file.all<{ text: string }>(TYPED_NOTES);
    check(!notes.some(({ text }) => CONTROL_IN_NOTE_IN_HEX.test(text)));
    const used = await file.all<{ currency: string; date: string }>(
      'SELECT currency, date FROM expenses UNION SELECT currency, date FROM repayments',
    );
    check(
      used.every(
        ({ currency, date }) =>
          currencyDecimals(currency) !== undefined && isLocalDate(date),
      ),
    );

    const [{ groups, expenses }] = await file.all<{
      groups: number;
      expenses: number;
    }>(
      `SELECT (SELECT count(*) FROM groups) AS groups,
        (SELECT count(*) FROM expenses WHERE trashOrder IS NULL) AS expenses`,
    );
    return {
      exportedAt: new Date(exportedAt),
      groups,
      expenses,
      ...(await sharedLedgersAtStake(database, file)),
      ledgers: await file.all<{ groupId: string; epoch: number }>(
        'SELECT groupId, epoch FROM sync_groups WHERE readOnly IS NULL',
      ),
    };
  } finally {
    await file.close().catch(() => undefined);
  }
}

const ATTACHED = 'export_file';

/**
 * Replaces the local data with the rows of the accepted export file at `path`, keeping
 * the later of the phone's and the file's latest sync stamps (BACKUP-13.3, BACKUP-27.1),
 * and then runs `adjust` in the same transaction. `replaceLocalData` runs the writes in
 * one transaction on the phone's connection, so a failure leaves the local data as it was.
 * A sync that began before writes no answer to its downloads and uploads (SYNC-323.2).
 */
export async function replaceWithExportFile(
  database: Database,
  path: string,
  replaceLocalData: (
    replace: (transaction: SqlExecutor) => Promise<void>,
  ) => Promise<void>,
  adjust: (transaction: SqlExecutor) => Promise<void>,
): Promise<void> {
  // A transaction cannot attach a database, so the file is attached around it.
  await database.run(`ATTACH DATABASE ? AS ${ATTACHED}`, [path]);
  try {
    // `inOrder` is empty for a table that has no rowid: its rows are in its key's order.
    const tables = (
      await database.all<{ name: string; inOrder: string }>(
        `SELECT name, iif((SELECT wr FROM pragma_table_list AS listed
             WHERE listed.schema = 'main' AND listed.name = tables.name), '', ' ORDER BY rowid') AS inOrder
           FROM main.sqlite_master AS tables
           WHERE type = 'table' AND substr(name, 1, 7) <> 'sqlite_'`,
      )
    ).map(({ name, inOrder }) => ({
      table: `"${name.replaceAll('"', '""')}"`,
      inOrder,
    }));
    await replaceLocalData(async (transaction) => {
      countLocalDataReplacement(database);
      const previousStamp = await latestStamp(transaction);
      // ponytail: deferring covers every foreign key the schema has; one declared
      // ON DELETE RESTRICT fails at once, and then its children are deleted first.
      await transaction.exec('PRAGMA defer_foreign_keys = ON');
      for (const { table } of tables)
        await transaction.exec(`DELETE FROM main.${table}`);
      // In the file's row order, which the order of expenses on one date follows.
      for (const { table, inOrder } of tables)
        await transaction.exec(
          `INSERT INTO main.${table} SELECT * FROM ${ATTACHED}.${table}${inOrder}`,
        );
      if (previousStamp) {
        const importedStamp = await latestStamp(transaction);
        if (
          !importedStamp ||
          compareSyncStamps(previousStamp, importedStamp) > 0
        )
          await saveLatestStamp(transaction, previousStamp);
      }
      await adjust(transaction);
    });
    // No connection outlasts the data it was for, and what the new data holds connects
    // only when the app next opens (SYNC-370.2).
    tellDoorbell(database, { kind: 'replaced' });
  } finally {
    await database.exec(`DETACH DATABASE ${ATTACHED}`).catch(() => undefined);
  }
}

/**
 * Imports the accepted export file at `path` (BACKUP-13.3). On a phone that holds no
 * seed for the file's device identity, the file's shared ledgers become read-only copies
 * in the same transaction (BACKUP-29.1): the phone could never sync them, and what it
 * wrote meanwhile would never be sent.
 */
export async function importData(
  database: Database,
  path: string,
  replaceLocalData: (
    replace: (transaction: SqlExecutor) => Promise<void>,
  ) => Promise<void>,
): Promise<void> {
  let lapsed: { groupId: string; epoch: number }[] = [];
  await replaceWithExportFile(
    database,
    path,
    replaceLocalData,
    async (transaction) => {
      // A secure store that cannot be read is not a lost seed: the next sync finds out.
      const identity = await readDeviceIdentity(transaction).catch(
        () => undefined,
      );
      if (identity?.status === 'lost') {
        lapsed = await transaction.all(
          'SELECT groupId, epoch FROM sync_groups WHERE readOnly IS NULL',
        );
        await transaction.run(
          "UPDATE sync_groups SET readOnly = 'lapsed', transferEvent = NULL, transferId = NULL WHERE readOnly IS NULL",
        );
      }
    },
  );
  // A copy holds no group key (SYNC-302.1).
  for (const { groupId, epoch } of lapsed)
    await deleteGroupKeys(groupId, epoch);
}
