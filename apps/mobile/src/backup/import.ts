import {
  checkSyncEvent,
  compareSyncStamps,
  currencyDecimals,
  hasSyncTexts,
  hasUuidForId,
  isColor,
  isInviteSecret,
  isLocalDate,
  isStamp,
  isSyncId,
  isSyncUnitValue,
  isSyncUuid,
  isWholeSyncRecord,
  MAX_SYNC_PLAINTEXT_BYTES,
  syncRecordValues,
  syncUnitIds,
  syncUnitUuids,
  utf8Text,
  type SyncEvent,
  type SyncStamp,
} from '@shared-expense/domain';
import { isInviteCode } from '@shared-expense/domain/api';
import { hexToBytes } from '@noble/hashes/utils.js';
import { appMigrations } from '../shell/migrations';
import {
  compareMigrations,
  runMigrations,
  type Database,
  type SqlExecutor,
} from '../storage';
import {
  readClockOffsetMs,
  readCorrectedTime,
  readDeviceIdentity,
  saveClockOffsetMs,
} from '../sharing/device-identity';
import { tellDoorbell } from '../sharing/doorbell-signal';
import { openDatabaseFile } from '../storage/expo-files';
import { deleteGroupKeys } from '../sync/read-only-copy';
import {
  UNSENT_EVENTS,
  isOnlyAnAccount,
  latestStamp,
  saveLatestStamp,
  stampRoom,
} from '../sync/records';
import { countLocalDataReplacement } from '../sync/replacements';
import { storedJson } from '../sync/stored-json';
import { eventPlaintext, readGroupKey } from '../sync/transport';
import {
  STORED_REPAYMENT,
  listUnsentRepayments,
} from '../sync/unsent-repayments';
import { readCategoryIdentities, validCategoryName } from './category-names';
import { CREATE_EXPORT_TABLE, EXPORT_TABLE } from './export';

/** What the confirmation says about an export file (BACKUP-11.5). */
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
   * unsent events of the shared ledgers this phone is in that the file does not hold,
   * without those that carry only a member's account, and the repayments a shared ledger or
   * a read-only copy does not have whole that the file does not hold as they are stored.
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

/**
 * The import has written nothing: it would take from the phone the shared ledgers named in
 * `groups`, which the phone is in by the time its data would be replaced (BACKUP-115.1).
 */
export class LeaveGroupsFirst extends Error {
  constructor(readonly groups: string[]) {
    super('The phone is in groups that the file would take from it');
  }
}

function check(holds: boolean): asserts holds {
  if (!holds) throw new Error('The file cannot be used');
}

/**
 * What a database's schema holds, apart from an export file's table. What SQLite names
 * itself is part of it (BACKUP-24.1): of those names the app's migrations make only the
 * indexes of their keys, so a file with a `sqlite_stat1` or a `sqlite_sequence` differs
 * from the phone. Each value is compared as the bytes stored, which SQLite's `hex` writes,
 * and not as a phone reads it, up to a NUL, and by its type of value, which `hex` does not
 * show: the checks made from the schema choose their tables by the stored type, so a type
 * of `table` followed by NUL, or of `table` stored as a BLOB, would hide a table from
 * them. `hex` also writes NULL, which is the SQL of an index SQLite names itself, as an
 * empty text, and `kinds` tells those two apart. The SQL is as SQLite wrote it, so
 * `tests/tooling/sqlite-version.test.cjs` stops a change of the SQLite the app ships until
 * export files were checked across it.
 */
const schemaOf = async (executor: SqlExecutor) =>
  JSON.stringify(
    await executor.all(
      `SELECT hex(type) AS type, hex(name) AS name, hex(tbl_name) AS tbl_name,
           hex(sql) AS sql,
           typeof(type) || typeof(name) || typeof(tbl_name) || typeof(sql) AS kinds
         FROM sqlite_master
       WHERE name <> '${EXPORT_TABLE}'
       ORDER BY type, name`,
    ),
  );

/**
 * How many views and triggers a file's schema holds (BACKUP-24.1), by the type of each
 * entry as SQLite reads it when it loads the schema, not as the file stores it: a BLOB as
 * the text of its bytes, up to the first NUL, without regard to the case of ASCII letters.
 * A trigger stored as `TRIGGER`, or as `trigger` followed by NUL, is a trigger to SQLite.
 */
const PROGRAMS = `
  SELECT count(*) AS programs FROM sqlite_master
   WHERE lower(substr(CAST(type AS TEXT), 1,
           instr(CAST(type AS TEXT) || char(0), char(0)) - 1)) IN ('view', 'trigger')`;

/** One row for each thing in the file that breaks a bookkeeping rule the schema cannot express (BACKUP-16.8). */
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
  -- What goes with a split By item, a row above whose way is 'item' (BACKUP-44.4): no amounts
  -- of By amount; no more than 100 items, which come to no more than the expense's amount, less
  -- a discount no larger than they are (BACKUP-110.2); an item's people in the split and not all
  -- of it. Its Left over setting is By amount's, checked above. Items go with a split By item
  -- only. The tables check each amount, the discount's way, and one row for a person in an item;
  -- readExportFile checks the names, trimmed as the form trims.
  SELECT 1 FROM expense_splits_by_amount AS split
    WHERE split.way = 'item' AND (
        EXISTS (SELECT 1 FROM expense_split_amounts WHERE expenseId = split.expenseId)
        OR (SELECT COUNT(*) FROM expense_split_items WHERE expenseId = split.expenseId) > 100
        OR (SELECT COALESCE(SUM(amountMinor), 0) FROM expense_split_items
          WHERE expenseId = split.expenseId) - COALESCE(split.discountMinor, 0)
          NOT BETWEEN 0 AND (SELECT amountMinor FROM expenses WHERE id = split.expenseId)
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
  -- What a personal expense keeps of its receipt, and no other expense (BACKUP-113.1): no more
  -- than 100 items, and a discount only with an item. What they come to is not looked at. The
  -- tables check each amount, and readExportFile the names, as a split's.
  SELECT 1 FROM personal_expense_items AS item JOIN expenses ON expenses.id = item.expenseId
    GROUP BY expenses.id
    HAVING COUNT(*) > 100
      OR expenses.spaceId <> (SELECT personalSpaceId FROM local_identity)
  UNION ALL
  SELECT 1 FROM personal_expense_discounts
    WHERE expenseId NOT IN (SELECT expenseId FROM personal_expense_items)
  UNION ALL
  -- A repayment is a group's, between two of its members, former ones too; a shared ledger's
  -- may name anyone, by an ID that OWN_IDS checks (BACKUP-31.1, BACKUP-45.2). Its table
  -- checks the amount and that the two differ.
  SELECT 1 FROM repayments
    WHERE spaceId NOT IN (SELECT id FROM groups)
      OR spaceId NOT IN (SELECT groupId FROM sync_groups) AND (
        payer NOT IN (SELECT id FROM group_members WHERE groupId = repayments.spaceId)
        OR receiver NOT IN (SELECT id FROM group_members WHERE groupId = repayments.spaceId))
  UNION ALL
  -- The table's CHECK requires the code, secret and applicant's name to be absent for
  -- these outcomes. The chosen member and the copy must also be absent (BACKUP-69.1).
  SELECT 1 FROM join_requests
    WHERE outcome IN ('declined', 'invalid') AND (memberId IS NOT NULL OR copyGroupId IS NOT NULL)
  UNION ALL
  -- The recorded reason alone, even without a notice. The event and device IDs here
  -- may be any text (BACKUP-76.1, BACKUP-77.1).
  SELECT 1 FROM sync_refusals
    WHERE reason NOT IN ('structure', 'device', 'clock', 'currency', 'sum', 'epoch')
  UNION ALL
  -- The latest stamp seen is a stamp SYNC-4.5 takes (BACKUP-74.2), its device among OWN_IDS.
  -- Compared here, not read: a phone reads an integer past the largest as another number.
  SELECT 1 FROM sync_clock
    WHERE ms NOT BETWEEN 0 AND 9007199254740991
      OR counter NOT BETWEEN 0 AND 9007199254740991`;

/**
 * One query for each table of the file, which reads a row where a column of the table
 * holds a value of another type than the column declares, NULL apart (BACKUP-53.2).
 * SQLite's `typeof` names the type of a stored value as the declared type reads in lower
 * case: text, integer or real. The tables and columns are the app's own: the file's schema
 * is the phone's by then.
 */
const OTHER_TYPES = `
  SELECT 'SELECT 1 FROM "' || tables.name || '" WHERE ' || group_concat(
      'typeof("' || columns.name || '") NOT IN (''null'', ''' || lower(columns.type) || ''')',
      ' OR ') AS query
    FROM sqlite_master AS tables JOIN pragma_table_info(tables.name) AS columns
    WHERE tables.type = 'table' AND substr(tables.name, 1, 7) <> 'sqlite_'
    GROUP BY tables.name`;

/**
 * One query for each table of the file that has a text column, which reads, for each row,
 * the bytes of every text the row holds as SQLite's `hex` writes them, all of them, those
 * after a NUL too (BACKUP-63.1): a phone reads a text as characters, other ones where the
 * bytes are wrong, and only up to a NUL. A row's texts follow one
 * another with a NUL, 00, between them, which is a character by itself and so ends one
 * that is cut short; NULL reads as an empty text. Every column holds a value of the type it
 * declares by then (BACKUP-53.2), so no other column holds a text. `_migrations` is one of
 * the tables, as an import copies it; the file's own table holds no text.
 */
const TEXT_BYTES = `
  SELECT 'SELECT ' || group_concat('hex("' || columns.name || '")', ' || ''00'' || ')
      || ' AS texts FROM "' || tables.name || '"' AS query
    FROM sqlite_master AS tables JOIN pragma_table_info(tables.name) AS columns
    WHERE tables.type = 'table' AND substr(tables.name, 1, 7) <> 'sqlite_'
      AND lower(columns.type) = 'text'
    GROUP BY tables.name`;

/**
 * One query, made from the file's schema, which reads a row where a text column of any
 * table an import copies holds NUL, the byte 00, anywhere among the bytes the file stores
 * for it (BACKUP-64.1). SQLite's `instr` looks at every byte of a text, where the text a
 * phone reads ends at the first NUL. NULL holds none. The tables and columns are those of
 * `TEXT_BYTES`, `_migrations` among them. Exported for its own test.
 */
export const TEXTS_WITH_NUL = `
  SELECT group_concat(query, ' UNION ALL ') || ' LIMIT 1' AS query FROM (
    SELECT 'SELECT 1 FROM "' || tables.name || '" WHERE ' || group_concat(
        'instr("' || columns.name || '", char(0))', ' OR ') AS query
      FROM sqlite_master AS tables JOIN pragma_table_info(tables.name) AS columns
      WHERE tables.type = 'table' AND substr(tables.name, 1, 7) <> 'sqlite_'
        AND lower(columns.type) = 'text'
      GROUP BY tables.name)`;

/**
 * Whether texts read with `TEXT_BYTES` are UTF-8, as the phone's own decoder reads the
 * bytes other phones send: no byte that begins no character, no character cut short, no
 * overlong form, no encoded surrogate and nothing above U+10FFFF (BACKUP-63.1).
 */
function isUtf8(hex: string): boolean {
  try {
    utf8Text(hexToBytes(hex));
    return true;
  } catch {
    return false;
  }
}

/**
 * An ID as SQLite's `hex` writes it: a phone reads a text up to its first NUL.
 * Each ID read so is a text by then: bytes in its column, which are no ID however they
 * read, are a value of another type than the column declares (BACKUP-53.2). NULL, which
 * a key not declared NOT NULL can hold, reads as an empty text, which is no ID.
 */
const inHex = (column: string) => `hex(${column})`;

/**
 * An ID `inHex` as the text it is, a character for each of its bytes, which reads as the
 * ID wherever the ID is ASCII.
 */
const idOf = (hex: string) =>
  hex.replace(/../g, (byte) => String.fromCharCode(parseInt(byte, 16)));

/** The people a table of `tables` names for an expense, each with the expense. */
const peopleIn = (...tables: string[]) =>
  tables
    .map((table) => `SELECT expenseId, participant FROM ${table}`)
    .join(' UNION ALL ');

/**
 * The file's own IDs that SYNC-451.1 rules, each `inHex`: an expense's and a repayment's
 * own, in every space and the trash (BACKUP-46.2); a repayment's payer and receiver, which
 * in a group that is no shared ledger are members of it, checked above (BACKUP-45.2);
 * every category's, whatever its space (BACKUP-49.2); and what a shared ledger's events
 * take from the local data (BACKUP-52.3): everyone a group's expense names in each row
 * kept with its split, used or not, in a group that is no shared ledger too, since sharing
 * it keeps the rows; everyone a shared ledger's or a read-only copy's expense names in its
 * payments and shares; and the device ID the phone syncs each of them as. A personal
 * expense never syncs. The latest stamp's device (BACKUP-74.2) and the expense a
 * repayment follows (BACKUP-75.1) take the same visible ASCII characters.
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
  SELECT ${inHex('addedAfter')} FROM repayments WHERE addedAfter IS NOT NULL
  UNION ALL
  SELECT ${inHex('id')} FROM categories
  UNION ALL
  SELECT ${inHex('person.participant')} FROM (${peopleIn(
    'expense_split_percentages',
    'expense_split_amounts',
    'expense_left_over_people',
    'expense_split_item_people',
  )}) AS person
    JOIN expenses ON expenses.id = person.expenseId
    WHERE expenses.spaceId IN (SELECT id FROM groups)
  UNION ALL
  SELECT ${inHex('allocation.participant')} FROM (${peopleIn(
    'expense_payments',
    'expense_shares',
  )}) AS allocation
    JOIN expenses ON expenses.id = allocation.expenseId
    WHERE expenses.spaceId IN (SELECT groupId FROM sync_groups)
  UNION ALL
  SELECT ${inHex('device')} FROM sync_groups
  UNION ALL
  SELECT ${inHex('device')} FROM sync_clock`;

/**
 * The file's IDs that are lowercase version-4 UUIDs, each `inHex`: every group's own and
 * every member's, former ones too, in a group that is no shared ledger, a shared ledger
 * and a read-only copy alike (BACKUP-50.1), the local identity's user ID (BACKUP-51.1),
 * its personal space ID (BACKUP-84.1),
 * and the event ID of every event this phone uploads, waiting or confirmed and still kept,
 * of a shared ledger and a read-only copy alike (BACKUP-65.1): the API takes an event ID
 * in no other form. The IDs of BACKUP-67.1 and BACKUP-68.1 need only have this form
 * when present. A received category is identified by its row's type even when it has
 * no state, so its creator is checked here independently of RECEIVED_RESULTS.
 */
const OWN_UUIDS = `
  SELECT ${inHex('id')} AS id FROM groups
  UNION ALL
  SELECT ${inHex('id')} FROM group_members
  UNION ALL
  SELECT ${inHex('userId')} FROM group_members WHERE userId IS NOT NULL
  UNION ALL
  SELECT ${inHex('userId')} FROM local_identity
  UNION ALL
  SELECT ${inHex('personalParticipantId')} FROM local_identity
  UNION ALL
  SELECT ${inHex('personalSpaceId')} FROM local_identity
  UNION ALL
  SELECT ${inHex('deviceId')} FROM device_identity
  UNION ALL
  SELECT ${inHex('createdByUserId')} FROM categories WHERE createdByUserId IS NOT NULL
  UNION ALL
  SELECT ${inHex('spaceId')} FROM expense_list_orders
  UNION ALL
  SELECT ${inHex('memberId')} FROM join_requests WHERE memberId IS NOT NULL
  UNION ALL
  SELECT ${inHex('copyGroupId')} FROM join_requests WHERE copyGroupId IS NOT NULL
  UNION ALL
  SELECT ${inHex('ownMemberId')} FROM sync_groups WHERE ownMemberId IS NOT NULL
  UNION ALL
  SELECT ${inHex('categoryCreator')} FROM sync_received
    WHERE type = 'category' AND categoryCreator IS NOT NULL
  UNION ALL
  SELECT ${inHex('id')} FROM sync_outbox`;

/**
 * Every invite code and secret, including those of expired invites and read-only
 * copies (BACKUP-70.1, BACKUP-71.1). A request's CHECK keeps the two together.
 * Only a group's invite stores a card digest (BACKUP-72.1).
 */
const INVITES = `
  SELECT id AS code, secret, cardHash FROM group_invites
  UNION ALL
  SELECT code, secret, NULL FROM pending_invites
  UNION ALL
  SELECT code, secret, NULL FROM join_requests WHERE code IS NOT NULL`;

/**
 * The texts a person typed that the file's tables hold, whatever their space, an expense's
 * note apart (BACKUP-54.2): what a shared ledger's events take from them (SYNC-468.1), the
 * local identity's name, which names a member, and a join request's name, which the phone
 * sends again. Each as SQLite's `hex` writes it, and NULL as an empty text: read as a text,
 * one ends at its first NUL. A column another phone fills is not here.
 * A request's group name comes from the invite card and may be any text (BACKUP-77.1).
 * With them, every category's chosen icon, which is held to the same characters
 * (BACKUP-56.2): a person chose it, and a shared ledger's events take it too (SYNC-473.1).
 * And every store's short address, which the map gave (BACKUP-105.1, SYNC-543.1).
 * One of the two that is an empty text, or a short address beside no address, fails its
 * column's CHECK before this is read.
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
  SELECT hex(storeShortAddress) FROM expenses
  UNION ALL
  SELECT hex(name) FROM expense_split_items
  UNION ALL
  SELECT hex(name) FROM personal_expense_items
  UNION ALL
  SELECT hex(name) FROM categories
  UNION ALL
  SELECT hex(icon) FROM categories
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
 * nothing else reads so: the bytes are UTF-8 by then (BACKUP-63.1).
 */
const CONTROL_IN_HEX = /^(?:..)*?(?:[01].|7F|C2[89].)/;

/** The same in a note, which may hold a tab, 09, and a line feed, 0A. */
const CONTROL_IN_NOTE_IN_HEX = /^(?:..)*?(?:0[0-8B-F]|1.|7F|C2[89].)/;

/**
 * This phone's own money changes, of expenses and of repayments, each with the kind of
 * record its money is a unit of (BACKUP-52.3).
 */
const OWN_MONEY = `
  SELECT 'expense' AS type, money FROM sync_own_money
  UNION ALL
  SELECT 'repayment', ownMoney FROM repayments WHERE ownMoney IS NOT NULL`;

/** What the shared ledgers' and read-only copies' records hold, with each ID column `inHex`. */
const STORED_RECORDS = `
  SELECT groupId, type, ${inHex('id')} AS id, record,
    type = 'member' AND (groupId, id) IN (SELECT groupId, id FROM group_members) AS shown
  FROM sync_records`;

/**
 * Every stamp kept as a text of its own. The creation stamp beside a record (BACKUP-48.5)
 * and each own money stamp (BACKUP-61.1) cover shared ledgers and read-only copies.
 * A store stamp counts in every space, even when the expense has no store (BACKUP-73.1).
 * None holds NUL by then (BACKUP-64.1), so the text read is the whole text.
 */
const STORED_STAMPS = `
  SELECT text FROM (
    SELECT created AS text FROM sync_records
    UNION ALL
    SELECT stamp FROM sync_own_money
    UNION ALL
    SELECT ownMoneyStamp FROM repayments WHERE ownMoneyStamp IS NOT NULL
    UNION ALL
    SELECT storeStamp FROM expenses WHERE storeStamp IS NOT NULL)`;

/** The received results kept beside those records (SYNC-351.1), with each ID column `inHex`. */
const RECEIVED_RESULTS = `
  SELECT groupId, type, ${inHex('id')} AS id, state FROM sync_received WHERE state IS NOT NULL`;

/**
 * Every text the shared ledgers and read-only copies store as JSON (BACKUP-58.1): a
 * record's content, a received result, the money unit of an own money change, and the
 * content of an event, one this phone uploads or one not applied. None holds NUL by then
 * (BACKUP-64.1), so the text read is the whole text. `event` says whose rule of
 * BACKUP-59.1 a content follows: 'uploaded' for an event this phone uploads, waiting or
 * confirmed and still kept, and 'unapplied' for an event not applied that is recorded as
 * a change not applied, dismissed or not. List filters follow only their table's CHECK
 * (BACKUP-78.1), which reads the first occurrence of a repeated key.
 */
const STORED_JSON = `
  SELECT text, event, groupId FROM (
    SELECT record AS text, NULL AS event, groupId FROM sync_records
    UNION ALL
    SELECT state, NULL, groupId FROM sync_received WHERE state IS NOT NULL
    UNION ALL
    SELECT money, NULL, NULL FROM sync_own_money
    UNION ALL
    SELECT ownMoney, NULL, NULL FROM repayments WHERE ownMoney IS NOT NULL
    UNION ALL
    SELECT content, 'uploaded', groupId FROM sync_outbox
    UNION ALL
    SELECT content, iif(position IN (SELECT refusal FROM sync_unapplied), 'unapplied', NULL), NULL
      FROM sync_refusals)`;

interface StoredText {
  groupId: string | null;
  text: string;
  event: 'uploaded' | 'unapplied' | null;
}

/**
 * The versions the units of an event the domain can apply are based on, one for each unit
 * that writes one, each the last written (BACKUP-60.1, BACKUP-85.2).
 */
const basesOf = (event: SyncEvent): SyncStamp[] =>
  'units' in event
    ? Object.values(event.units as Record<string, { base?: SyncStamp }>)
        .filter((unit) => Object.hasOwn(unit, 'base'))
        .map((unit) => unit.base as SyncStamp)
    : [];

/**
 * Whether one of those texts is JSON as `JSON.parse` reads it (BACKUP-58.1), and, where it
 * is an event's content, writes the record ID and the stamp its rule asks for
 * (BACKUP-59.1), each the last one written (BACKUP-60.1): an event this phone uploads
 * writes both, an ID of SYNC-451.1 and a stamp of SYNC-4.5, so content that is no object
 * fails; a change not applied writes no other ID or stamp, and one it does not write is
 * not judged. An event this phone uploads is also one the domain judges it can apply, as
 * an event not sent yet (BACKUP-87.1), based only on stamps (BACKUP-85.2), none of
 * them, its own neither, `ahead` (BACKUP-82.1), and is no larger than the API
 * stores, counted as the phone counts a change it saves (BACKUP-62.2, SYNC-27.3): the bytes
 * of its plaintext, not those of the text the file stores, with room for each of those
 * stamps to grow. A change not applied is never uploaded.
 */
function isStoredJson(
  { text, event }: StoredText,
  reserved: string | undefined,
  ahead: (stamp: unknown) => boolean,
): boolean {
  const content = storedJson(text);
  if (content === undefined) return false;
  if (event === 'uploaded' && !validCategoryName(content, reserved))
    return false;
  if (event === null) return true;
  const follows = (value: unknown, rule: (value: unknown) => boolean) =>
    (event === 'unapplied' && value === undefined) || rule(value);
  if (
    !follows(storedJson(text, 'id'), isSyncId) ||
    !follows(storedJson(text, 'stamp'), isStamp)
  )
    return false;
  if (event === 'unapplied') return true;
  const verdict = checkSyncEvent(content, null);
  if (verdict.status !== 'valid') return false;
  // The domain has judged each of them a stamp of SYNC-4.5.
  const stamps = [verdict.event.stamp, ...basesOf(verdict.event)];
  if (stamps.some(ahead)) return false;
  const room = stamps.reduce<number>((sum, stamp) => sum + stampRoom(stamp), 0);
  return eventPlaintext(text).length + room <= MAX_SYNC_PLAINTEXT_BYTES;
}

/**
 * Whether a stamp kept as a text of its own is, the whole of it, the JSON of a stamp
 * SYNC-4.5 takes, a key written twice read by its last value (BACKUP-48.5, BACKUP-61.1,
 * BACKUP-73.1).
 */
const isStoredStamp = ({ text }: { text: string }) => isStamp(storedJson(text));

/**
 * The stamps a stored record or a received result holds: `created`, its creation's, its
 * deletion's and every unit's, as far as it can be read (BACKUP-48.5).
 */
function recordStamps(record: unknown, created: unknown): unknown[] {
  const stamps = [created];
  try {
    const { units, deleted } = record as {
      deleted?: unknown;
      units: Record<string, { stamp?: unknown } | null>;
    };
    stamps.push(deleted);
    for (const unit of Object.values(units)) stamps.push(unit?.stamp);
  } catch {
    // Of another shape.
  }
  return stamps;
}

/** What was found among `values`: one that is absent is not judged. */
const found = (values: unknown[]) =>
  values.filter((value) => value !== undefined);

/**
 * Whether a stored record, or a received result, holds only what an event and a snapshot
 * may hold (BACKUP-48.5, BACKUP-55.1). Its IDs: the one in its ID column, `inHex`, and the
 * one its JSON writes, each an invite code for an invite record (SYNC-80.2) and an ID of
 * SYNC-451.1 for any other, and a UUID besides for a group's or a member's record
 * (SYNC-467.1); and those its units' values hold, read as a record of the type its row
 * gives and as one of the type its JSON gives, both, of which the member ID and the user ID
 * a roster entry represents are UUIDs too. Its texts, those a person typed that its units'
 * values hold, read both ways alike: none holds a character SYNC-468.1 refuses, and a
 * category's icon that is a text is one SYNC-469.1 takes (BACKUP-56.2). A member's account,
 * read both ways too: one SYNC-585.1 takes, with its stamp (BACKUP-134.2). Its stamps, each one SYNC-4.5
 * takes: every unit's, its deletion's, and `created`, its creation's, which a received
 * result holds; the one kept beside a record is a text of its own, which `isStoredStamp`
 * judges, and is undefined here. What is no record of the app's holds none from where it
 * differs, and no rule here is about it: an ID or a stamp that is absent and a value that is
 * no text are not judged, and a unit that cannot be read leaves the others.
 */
function syncs(
  type: string,
  id: string,
  record: unknown,
  created: unknown,
  reserved: string | undefined,
): boolean {
  if (!validCategoryName(record, reserved, type, idOf(id))) return false;
  const types: unknown[] = [type];
  const written: unknown[] = [];
  const ids: unknown[] = [];
  const uuids: unknown[] = [];
  let texts = true;
  let accounts = true;
  try {
    const { units, ...own } = record as {
      id?: unknown;
      type?: unknown;
      units: Record<string, { value?: unknown; stamp?: unknown } | null>;
    };
    written.push(own.id);
    types.push(own.type);
    for (const [name, unit] of Object.entries(units)) {
      // One at a time: a unit's list can be longer than a call takes arguments.
      for (const of of types) {
        for (const held of syncUnitIds(of, name, unit?.value)) ids.push(held);
        uuids.push(...syncUnitUuids(of, name, unit?.value));
        texts &&= hasSyncTexts(of, name, unit?.value);
        if (of === 'member' && name === 'account')
          accounts &&=
            isSyncUnitValue(of, name, unit?.value) && isStamp(unit?.stamp);
      }
    }
  } catch {
    // Of another shape.
  }
  const isCodeOrId = types.includes('invite') ? isInviteCode : isSyncId;
  const ofUuid = types.some(hasUuidForId);
  const isOwnId = (own: unknown) =>
    isCodeOrId(own) && (!ofUuid || isSyncUuid(own));
  return (
    isOwnId(idOf(id)) &&
    found(written).every((own) => isOwnId(own)) &&
    found(ids).every((held) => isSyncId(held)) &&
    found(uuids).every((held) => isSyncUuid(held)) &&
    texts &&
    accounts &&
    found(recordStamps(record, created)).every((stamp) => isStamp(stamp))
  );
}

/**
 * Whether the stored content of a member's record or of a roster record, the kind and the ID
 * as its row gives them, the ID `inHex`, is that record as a snapshot may hold it
 * (BACKUP-135.1). One that a group of the file shows as its member also has what the app
 * shows no member without. A record of another kind is not judged here.
 */
function isWhole(type: string, id: string, record: unknown, shown = 0) {
  if (type !== 'member' && type !== 'device') return true;
  return (
    isWholeSyncRecord(record) &&
    record.type === type &&
    record.id === idOf(id) &&
    (!shown || syncRecordValues(record) !== undefined)
  );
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
 * The names of the shared ledgers this phone is in that the export file does not hold as
 * this phone's shared ledger, in the order they were created: an import would take them
 * from the phone, and the API would go on counting it in them (BACKUP-28.1). `file` reads
 * the export file, as its database `schema`.
 */
async function ledgersToLeave(
  phone: SqlExecutor,
  file: SqlExecutor,
  schema: string,
): Promise<string[]> {
  const mine = await phone.all<{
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
        `SELECT groupId, device, epoch FROM ${schema}.sync_groups WHERE readOnly IS NULL`,
      )
    ).map((ledger) => [ledger.groupId, ledger]),
  );
  const names: string[] = [];
  for (const { groupId, name, device, epoch } of mine) {
    const theirs = filed.get(groupId);
    if (
      theirs?.device !== device ||
      (await lacksTheFilesKey(groupId, epoch, theirs.epoch))
    )
      names.push(name);
  }
  return names;
}

/**
 * What an import of `file` would do to the shared ledgers this phone is in (ADR-0042):
 * which of them the file does not hold as this phone's shared ledger, and how many of
 * their unsent events it does not hold either. A read-only copy is not one the phone is in,
 * and none of its unsent events counts: it could not send them, and a rejoin drops them.
 * Nor does one that carries only a member's account, in any ledger. What a rejoin keeps of a
 * copy does count (BACKUP-11.5): each repayment its group does not have whole, once, however
 * many unsent events point at it. In a shared ledger the phone is in, such a repayment counts
 * when no unsent event points at it, as one a build from before repayments synced left: with
 * one, its events are counted already. A repayment the file holds as the phone stores it
 * comes back with the import, and is not counted.
 */
async function sharedLedgersAtStake(database: Database, file: SqlExecutor) {
  const memberOf = await ledgersToLeave(database, file, 'main');
  const kept = new Set(
    (await file.all<{ id: string }>(`SELECT id FROM ${UNSENT_EVENTS}`)).map(
      ({ id }) => id,
    ),
  );
  const unsent = await database.all<{ id: string; content: string }>(
    `SELECT o.id, o.content FROM ${UNSENT_EVENTS} o
     JOIN sync_groups s ON s.groupId = o.groupId WHERE s.readOnly IS NULL`,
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
  const lostEvents = unsent.filter(
    ({ id, content }) => !kept.has(id) && !isOnlyAnAccount(content),
  ).length;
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
    const [{ programs }] = await file.all<{ programs: number }>(PROGRAMS);
    check(programs === 0);
    if (version === 'older') await runMigrations(file, appMigrations);

    // The phone's own schema is what the app's migrations make.
    check((await schemaOf(file)) === (await schemaOf(database)));
    // The file's one entry under the name of an export's table is that table as an export
    // makes it, compared in SQL, as the bytes stored and by their type of value: read as a
    // text, a type that holds NUL ends there, and the check of each column's type picks
    // its tables by the stored type (BACKUP-53.2).
    check(
      JSON.stringify(
        await file.all(
          `SELECT type = 'table' AND sql = ? AS same
             FROM sqlite_master WHERE name = '${EXPORT_TABLE}'`,
          [CREATE_EXPORT_TABLE],
        ),
      ) === '[{"same":1}]',
    );

    const times = await file.all<{ exportedAt: unknown }>(
      `SELECT exportedAt FROM ${EXPORT_TABLE}`,
    );
    const exportedAt = times.length === 1 ? times[0].exportedAt : undefined;
    check(typeof exportedAt === 'number' && Number.isInteger(exportedAt));
    check(!Number.isNaN(new Date(exportedAt).getTime()));

    // Every column holds a value of the type it declares (BACKUP-53.2): what follows
    // reads a text where the app wrote one, and no bytes as an ID.
    const tables = await file.all<{ query: string }>(OTHER_TYPES);
    const ofOtherTypes = tables.map(({ query }) => query).join(' UNION ALL ');
    check((await file.all(`${ofOtherTypes} LIMIT 1`)).length === 0);
    // Every text is UTF-8 (BACKUP-63.1): what follows reads the characters the file
    // stores, and what an import copies is what was read. A table at a time, so that no
    // more than one table's texts are held at once.
    for (const { query } of await file.all<{ query: string }>(TEXT_BYTES)) {
      const rows = await file.all<{ texts: string }>(query);
      check(rows.every(({ texts }) => isUtf8(texts)));
    }
    // No text holds NUL (BACKUP-64.1): a phone reads a text only up to one, and an import
    // copies every byte, so what follows judges the whole of each text it reads.
    const [withNul] = await file.all<{ query: string }>(TEXTS_WITH_NUL);
    check((await file.all(withNul.query)).length === 0);

    check((await file.all('PRAGMA foreign_key_check')).length === 0);
    check((await file.all(BROKEN_RULES)).length === 0);
    // A stored item name is not empty once trimmed as the name field trims (BACKUP-44.4,
    // BACKUP-113.1).
    const names = await file.all<{ name: string }>(
      `SELECT name FROM expense_split_items WHERE name IS NOT NULL
       UNION ALL SELECT name FROM personal_expense_items WHERE name IS NOT NULL`,
    );
    check(names.every(({ name }) => name.trim() !== ''));
    const reserved = await readCategoryIdentities(file);
    check(reserved !== undefined);
    // Check both colors independently of each other and the palette (BACKUP-66.1).
    const colors = await file.all<{ color: string }>(
      'SELECT color FROM categories UNION SELECT categoryColor FROM expenses',
    );
    check(colors.every(({ color }) => isColor(color)));
    // OWN_IDS takes visible ASCII, while OWN_UUIDS requires lowercase version-4 UUIDs.
    const own = await file.all<{ id: string }>(OWN_IDS);
    check(own.every(({ id }) => isSyncId(idOf(id))));
    const uuids = await file.all<{ id: string }>(OWN_UUIDS);
    check(uuids.every(({ id }) => isSyncUuid(idOf(id))));
    const invites = await file.all<{
      code: string;
      secret: string;
      cardHash: string | null;
    }>(INVITES);
    check(
      invites.every(
        ({ code, secret, cardHash }) =>
          isInviteCode(code) &&
          isInviteSecret(secret) &&
          (cardHash === null || /^[0-9a-f]{64}$/.test(cardHash)),
      ),
    );
    // No stamp is more than 10 minutes ahead of this phone's corrected time, not the
    // file's (BACKUP-82.1): the latest seen and each later write's are compared in SQL,
    // the others where they are read below. Whether each is a stamp is judged apart.
    const latestAllowed = (await readCorrectedTime(database)) + 600_000;
    const ahead = (stamp: unknown) =>
      isStamp(stamp) && stamp.ms > latestAllowed;
    check(
      (
        await file.all(
          `SELECT 1 FROM sync_clock WHERE ms > ?
           UNION ALL SELECT 1 FROM sync_outbox WHERE earlierMs > ?`,
          [latestAllowed, latestAllowed],
        )
      ).length === 0,
    );
    // Every text a shared ledger stores as JSON is JSON (BACKUP-58.1), and an event of
    // this phone writes the record ID and the stamp it must (BACKUP-59.1), is based on
    // stamps (BACKUP-85.2), is one the domain can apply (BACKUP-87.1) and is one the API
    // stores (BACKUP-62.2). What reads one of
    // these texts below reads JSON.
    const stored = await file.all<StoredText>(STORED_JSON);
    check(
      stored.every((row) =>
        isStoredJson(
          row,
          row.groupId === null ? undefined : reserved.get(row.groupId),
          ahead,
        ),
      ),
    );
    // A shared ledger that waits for a move to finish can finish it (BACKUP-83.2): one move
    // ID for all of them, the event of each a roster record of this phone, waiting, and a
    // device identity to send the finish request.
    const moves = await file.all<{
      transferId: string;
      device: string;
      content: string | null;
    }>(
      `SELECT s.transferId, s.device, o.content FROM sync_groups s
         LEFT JOIN ${UNSENT_EVENTS} o ON o.id = s.transferEvent AND o.groupId = s.groupId
         WHERE s.transferId IS NOT NULL`,
    );
    check(
      (moves.length === 0 ||
        (await file.all('SELECT 1 FROM device_identity')).length > 0) &&
        new Set(moves.map(({ transferId }) => transferId)).size <= 1 &&
        moves.every(
          ({ transferId, device, content }) =>
            /^[0-9a-f]{64}$/.test(transferId) &&
            storedJson(content, 'type') === 'device' &&
            storedJson(content, 'id') === device,
        ),
    );
    // An own money change that lacks a part holds no ID there, and no name of a split's
    // row, which no event takes with a character SYNC-468.1 refuses (BACKUP-55.1).
    const changes = await file.all<{ type: string; money: string }>(OWN_MONEY);
    check(
      changes.every(({ type, money }) => {
        const unit = storedJson(money);
        return (
          found(syncUnitIds(type, 'money', unit)).every((id) => isSyncId(id)) &&
          hasSyncTexts(type, 'money', unit)
        );
      }),
    );
    // No text a person typed holds a control character; a note may hold a line feed and a
    // tab (BACKUP-54.2). Nor does a category's chosen icon (BACKUP-56.2), nor a store's short
    // address (BACKUP-105.1).
    const typed = await file.all<{ text: string }>(TYPED_TEXTS);
    check(!typed.some(({ text }) => CONTROL_IN_HEX.test(text)));
    const notes = await file.all<{ text: string }>(TYPED_NOTES);
    check(!notes.some(({ text }) => CONTROL_IN_NOTE_IN_HEX.test(text)));
    // Nor does a phone store, for a record, an ID, a text or a stamp that none may hold
    // (BACKUP-48.5, BACKUP-55.1), a category's icon and a store's short address among the
    // texts (BACKUP-56.2, BACKUP-105.1), nor an account that none may hold (BACKUP-134.2),
    // nor a part of what a sync reads of the members and the roster (BACKUP-135.1).
    const records = await file.all<{
      groupId: string;
      type: string;
      id: string;
      record: string;
      shown: number;
    }>(STORED_RECORDS);
    check(
      records.every(({ groupId, type, id, record, shown }) => {
        const content = storedJson(record);
        return (
          syncs(type, id, content, undefined, reserved.get(groupId)) &&
          isWhole(type, id, content, shown) &&
          !recordStamps(content, undefined).some(ahead)
        );
      }),
    );
    // Creation, own money and store stamps must each be a whole stamp as stored.
    const stamps = await file.all<{ text: string }>(STORED_STAMPS);
    check(
      stamps.every(
        (stamp) => isStoredStamp(stamp) && !ahead(storedJson(stamp.text)),
      ),
    );
    const received = await file.all<{
      groupId: string;
      type: string;
      id: string;
      state: string;
    }>(RECEIVED_RESULTS);
    check(
      received.every(({ groupId, type, id, state }) => {
        const result = storedJson(state) as
          { record?: unknown; created?: unknown } | null | undefined;
        return (
          syncs(
            type,
            id,
            result?.record,
            result?.created,
            reserved.get(groupId),
          ) &&
          isWhole(type, id, result?.record) &&
          !recordStamps(result?.record, result?.created).some(ahead)
        );
      }),
    );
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
 * the later of the phone's and the file's latest sync stamps (BACKUP-13.5, BACKUP-27.2)
 * and the phone's own clock offset (BACKUP-86.1), and then runs `adjust` in the same
 * transaction. `replaceLocalData` runs the writes in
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
      // The file's offset is never read: it may be any integer, past what JavaScript holds.
      const clockOffsetMs = await readClockOffsetMs(transaction);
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
      // With no device identity in the file there is none, and no offset, to keep.
      await saveClockOffsetMs(transaction, clockOffsetMs);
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
 * Imports the accepted export file at `path` (BACKUP-13.5). Rejects with `LeaveGroupsFirst`
 * when that would take a shared ledger from the phone (BACKUP-115.1). On a phone that
 * holds no seed for the file's device identity, the file's shared ledgers become read-only
 * copies in the same transaction (BACKUP-29.2): the phone could never sync them, and what
 * it wrote meanwhile would never be sent.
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
    // Looked at again where nothing can come between the answer and the replacement: the
    // phone may have joined a group since the file was picked (BACKUP-115.1).
    (replace) =>
      replaceLocalData(async (transaction) => {
        const groups = await ledgersToLeave(transaction, transaction, ATTACHED);
        if (groups.length > 0) throw new LeaveGroupsFirst(groups);
        await replace(transaction);
      }),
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
