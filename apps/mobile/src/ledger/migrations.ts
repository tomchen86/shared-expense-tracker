export const expenseMigrations: readonly string[] = [
  `CREATE TABLE expenses (
    id TEXT PRIMARY KEY NOT NULL,
    title TEXT NOT NULL CHECK (length(title) > 0),
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 1 AND 999999999999),
    currency TEXT NOT NULL,
    date TEXT NOT NULL,
    categoryId TEXT NOT NULL REFERENCES categories(id),
    categoryName TEXT NOT NULL,
    categoryColor TEXT NOT NULL,
    note TEXT,
    spaceId TEXT NOT NULL
  );
  CREATE TABLE expense_payments (
    expenseId TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    participant TEXT NOT NULL,
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 0 AND 999999999999),
    PRIMARY KEY (expenseId, participant)
  );
  CREATE TABLE expense_shares (
    expenseId TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    participant TEXT NOT NULL,
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 0 AND 999999999999),
    PRIMARY KEY (expenseId, participant)
  );`,
];

export const expenseTrashMigration = `ALTER TABLE expenses
  ADD COLUMN trashOrder INTEGER CHECK (trashOrder IS NULL OR trashOrder > 0)`;

/** Keep allocation order explicit, including allocations written before this migration. */
export const expenseAllocationOrderMigration = `
  ALTER TABLE expense_payments ADD COLUMN position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0);
  ALTER TABLE expense_shares ADD COLUMN position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0);
  UPDATE expense_payments SET position = (
    SELECT COUNT(*) FROM expense_payments AS earlier
    WHERE earlier.expenseId = expense_payments.expenseId AND earlier.rowid < expense_payments.rowid
  );
  UPDATE expense_shares SET position = (
    SELECT COUNT(*) FROM expense_shares AS earlier
    WHERE earlier.expenseId = expense_shares.expenseId AND earlier.rowid < expense_shares.rowid
  );
`;

/** An expense has no change time until the phone writes it (LEDGER-120.1). */
export const expenseListOrderMigration = `
  CREATE TABLE expense_changes (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    changedAt INTEGER NOT NULL CHECK (typeof(changedAt) = 'integer')
  );
  CREATE TABLE expense_list_orders (
    spaceId TEXT PRIMARY KEY NOT NULL,
    sortOrder TEXT NOT NULL CHECK (sortOrder IN ('newest', 'oldest', 'edited', 'highest', 'lowest'))
  );
`;

/** Each list's row keeps its order, its current conditions, and its named sets of conditions. */
export const expenseListFilterMigration = `
  ALTER TABLE expense_list_orders ADD COLUMN currentFilter TEXT CHECK (
    currentFilter IS NULL OR (
      json_valid(currentFilter) AND
      json_type(currentFilter, '$.categories') IS 'array' AND
      json_type(currentFilter, '$.ledgers') IS 'array' AND
      json_type(currentFilter, '$.payers') IS 'array' AND
      coalesce(json_type(currentFilter, '$.paidByMe'), '') IN ('true', 'false') AND
      json_type(currentFilter, '$.min') IS 'text' AND
      json_type(currentFilter, '$.max') IS 'text' AND
      json_type(currentFilter, '$.currency') IS 'text'
    )
  );
  ALTER TABLE expense_list_orders ADD COLUMN savedFilters TEXT NOT NULL DEFAULT '[]'
    CHECK (json_valid(savedFilters) AND json_type(savedFilters) = 'array');
`;

/**
 * What a screen asks for: the expenses in a period, latest first, the ones of a group, and
 * those in the trash (ADR-0053). An index of a date also orders by the expense's rowid.
 */
export const expenseIndexMigration = `
  CREATE INDEX expenses_by_date ON expenses (date);
  CREATE INDEX expenses_by_space ON expenses (spaceId, date);
  CREATE INDEX expenses_in_trash ON expenses (trashOrder) WHERE trashOrder IS NOT NULL;
`;

/**
 * The deleted expenses of a group that this phone has seen on its Deleted Expenses
 * (GROUPS-175.3). What is in the trash when a phone or an older export file first gets this
 * table counts as seen, so an update shows no count.
 */
export const seenDeletionsMigration = `
  CREATE TABLE seen_deletions (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE
  );
  INSERT INTO seen_deletions (expenseId) SELECT id FROM expenses WHERE trashOrder IS NOT NULL;
`;

/**
 * A group's repayments (ADR-0058). No foreign keys: a read-only copy's repayment stays while a
 * snapshot replaces the copy (LEDGER-354.4), and a shared ledger's may name any member ID.
 * `recordedAt` is the moment it was recorded and `changedAt` the moment of this phone's last
 * write to it since: an edit, a move to the trash or a restore, or the stamp of an applied event
 * that changed it; `changedAt` when set, else `recordedAt`, is its time under Recently Edited
 * (LEDGER-350.3). `addedAfter` is the expense last added before it,
 * which places it among the expenses of its day. `trashOrder` is set while it is in its group's
 * trash, and counts on with the expenses' own (LEDGER-379.1).
 * ponytail: no index by group. A group's repayments are few; add one if reading a group's
 * repayments ever shows up in a profile.
 */
export const repaymentMigration = `
  CREATE TABLE repayments (
    id TEXT PRIMARY KEY NOT NULL,
    spaceId TEXT NOT NULL,
    date TEXT NOT NULL,
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 1 AND 999999999999),
    currency TEXT NOT NULL,
    payer TEXT NOT NULL,
    receiver TEXT NOT NULL CHECK (receiver <> payer),
    recordedAt INTEGER NOT NULL CHECK (typeof(recordedAt) = 'integer'),
    addedAfter TEXT,
    changedAt INTEGER CHECK (changedAt IS NULL OR typeof(changedAt) = 'integer'),
    trashOrder INTEGER CHECK (trashOrder IS NULL OR trashOrder > 0)
  )
`;

/**
 * An expense's store (LEDGER-252.2): a name, which may have an address and a location; the
 * stamp the app before stores synced kept, as JSON, for a shared ledger's store it did not
 * send (SYNC-411.4); and the short address one with an address may have (LEDGER-485.1). An
 * expense from before this has none.
 */
export const expenseStoreMigration = `
  ALTER TABLE expenses ADD COLUMN storeName TEXT
    CHECK (storeName IS NULL OR (typeof(storeName) = 'text' AND length(storeName) > 0));
  ALTER TABLE expenses ADD COLUMN storeAddress TEXT CHECK (storeAddress IS NULL OR (
    storeName IS NOT NULL AND typeof(storeAddress) = 'text' AND length(storeAddress) > 0));
  ALTER TABLE expenses ADD COLUMN storeLatitude REAL CHECK (storeLatitude IS NULL OR (
    storeName IS NOT NULL AND typeof(storeLatitude) = 'real' AND storeLatitude BETWEEN -90 AND 90));
  ALTER TABLE expenses ADD COLUMN storeLongitude REAL CHECK (
    (storeLongitude IS NULL) = (storeLatitude IS NULL) AND (storeLongitude IS NULL OR (
      typeof(storeLongitude) = 'real' AND storeLongitude BETWEEN -180 AND 180)));
  ALTER TABLE expenses ADD COLUMN storeStamp TEXT;
  ALTER TABLE expenses ADD COLUMN storeShortAddress TEXT CHECK (storeShortAddress IS NULL OR (
    storeAddress IS NOT NULL AND typeof(storeShortAddress) = 'text' AND length(storeShortAddress) > 0));
`;

/**
 * How a group's expense was split, as the phone stores it (LEDGER-287.5): the way, and for a
 * split by percentage each sharer's percentage. An expense with no row has no stored way; in
 * a shared ledger its way is then the one its record's money gives (SYNC-391.2).
 * Neither table has a rowid, so each is one page while empty: a new table makes every export
 * file larger, and the file of SHARING-381.1's phone has to stay within one chunk of a move.
 */
export const expenseSplitMigration = `
  CREATE TABLE expense_splits (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    way TEXT NOT NULL CHECK (way IN ('equally', 'percentage'))
  ) WITHOUT ROWID;
  CREATE TABLE expense_split_percentages (
    expenseId TEXT NOT NULL REFERENCES expense_splits(expenseId) ON DELETE CASCADE,
    participant TEXT NOT NULL,
    percentage INTEGER NOT NULL CHECK (typeof(percentage) = 'integer' AND percentage BETWEEN 0 AND 100),
    PRIMARY KEY (expenseId, participant)
  ) WITHOUT ROWID;
`;

/**
 * What the phone keeps with a split By amount (LEDGER-287.5), which an expense has while it has
 * a row in the first table: how what is left over is split, each sharer's amount above 0, and
 * the people of what is left over: under 'equally' the ones who share it, with no row when
 * every sharer does, and under 'percentage' each sharer with their percentage. The way column
 * of expense_splits cannot take a third way without rebuilding that table, so these stand
 * beside it: an expense has a row there or here. Without rowids, as expense_splits is.
 */
export const expenseAmountSplitMigration = `
  CREATE TABLE expense_splits_by_amount (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    leftOver TEXT NOT NULL CHECK (leftOver IN ('equally', 'percentage', 'proportion'))
  ) WITHOUT ROWID;
  CREATE TABLE expense_split_amounts (
    expenseId TEXT NOT NULL REFERENCES expense_splits_by_amount(expenseId) ON DELETE CASCADE,
    participant TEXT NOT NULL,
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 1 AND 999999999999),
    PRIMARY KEY (expenseId, participant)
  ) WITHOUT ROWID;
  CREATE TABLE expense_left_over_people (
    expenseId TEXT NOT NULL REFERENCES expense_splits_by_amount(expenseId) ON DELETE CASCADE,
    participant TEXT NOT NULL,
    percentage INTEGER CHECK (percentage IS NULL OR (typeof(percentage) = 'integer' AND percentage BETWEEN 0 AND 100)),
    PRIMARY KEY (expenseId, participant)
  ) WITHOUT ROWID;
`;

/**
 * What the phone keeps with a split By item (LEDGER-287.5). Its Left over setting is By
 * amount's, so a split By item is a row of expense_splits_by_amount whose way is 'item', and
 * it has no amounts there. Its items, in the form's order from 1, each with a name or none
 * and an amount, and the people of an item that is not for everyone in the split. The rules
 * the import checks beyond these (no more than 100 items, no empty name, people in the
 * split) are BACKUP-44.4's. Without rowids, as the tables before. The discount on all the
 * items is null when there is none (ADR-0090).
 */
export const expenseItemSplitMigration = `
  ALTER TABLE expense_splits_by_amount ADD COLUMN way TEXT NOT NULL DEFAULT 'amount'
    CHECK (way IN ('amount', 'item'));
  ALTER TABLE expense_splits_by_amount ADD COLUMN discountMinor INTEGER
    CHECK (discountMinor IS NULL OR (
      way = 'item' AND typeof(discountMinor) = 'integer' AND discountMinor BETWEEN 1 AND 999999999999));
  CREATE TABLE expense_split_items (
    expenseId TEXT NOT NULL REFERENCES expense_splits_by_amount(expenseId) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (typeof(position) = 'integer' AND position > 0),
    name TEXT CHECK (name IS NULL OR typeof(name) = 'text'),
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 0 AND 999999999999),
    PRIMARY KEY (expenseId, position)
  ) WITHOUT ROWID;
  CREATE TABLE expense_split_item_people (
    expenseId TEXT NOT NULL,
    position INTEGER NOT NULL,
    participant TEXT NOT NULL,
    PRIMARY KEY (expenseId, position, participant),
    FOREIGN KEY (expenseId, position) REFERENCES expense_split_items(expenseId, position) ON DELETE CASCADE
  ) WITHOUT ROWID;
`;

/**
 * The items of a personal expense (LEDGER-635.1), which has no split for them to go with
 * (ADR-0091): in the form's order from 1, each with a name or none and an amount; and the
 * discount on all of them, with no row when there is none. The rules the import checks beyond
 * these are BACKUP-113.1's. Without rowids, as the tables before.
 */
export const personalExpenseItemsMigration = `
  CREATE TABLE personal_expense_items (
    expenseId TEXT NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    position INTEGER NOT NULL CHECK (typeof(position) = 'integer' AND position > 0),
    name TEXT CHECK (name IS NULL OR typeof(name) = 'text'),
    amountMinor INTEGER NOT NULL CHECK (typeof(amountMinor) = 'integer' AND amountMinor BETWEEN 0 AND 999999999999),
    PRIMARY KEY (expenseId, position)
  ) WITHOUT ROWID;
  CREATE TABLE personal_expense_discounts (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    discountMinor INTEGER NOT NULL CHECK (typeof(discountMinor) = 'integer' AND discountMinor BETWEEN 1 AND 999999999999)
  ) WITHOUT ROWID;
`;

/**
 * What a phone keeps of a shared ledger's repayment beside its record (SYNC-424.2,
 * GROUPS-175.3), on the repayment itself, so that it goes with it. `ownMoney` is the money of
 * the last event this phone wrote itself that held the repayment's money unit, `ownMoneyStamp`
 * that event's stamp, both as JSON, and `overridden` whether an event has overridden that
 * change since. `deletionSeen` is whether Deleted Expenses has listed it since it was last
 * moved to the trash.
 */
export const repaymentSyncMigration = `
  ALTER TABLE repayments ADD COLUMN ownMoneyStamp TEXT;
  ALTER TABLE repayments ADD COLUMN ownMoney TEXT
    CHECK ((ownMoney IS NULL) = (ownMoneyStamp IS NULL));
  ALTER TABLE repayments ADD COLUMN overridden INTEGER NOT NULL DEFAULT 0
    CHECK (overridden IN (0, 1) AND (overridden = 0 OR ownMoney IS NOT NULL));
  ALTER TABLE repayments ADD COLUMN deletionSeen INTEGER NOT NULL DEFAULT 0
    CHECK (deletionSeen IN (0, 1));
`;

/** What a version 4 UUID in lowercase matches, for GLOB. */
const LOWERCASE_UUID = [
  hexDigits(8),
  hexDigits(4),
  `4${hexDigits(3)}`,
  `[89ab]${hexDigits(3)}`,
  hexDigits(12),
].join('-');

function hexDigits(count: number) {
  return '[0-9a-f]'.repeat(count);
}

/** A text of a notification, or none: `length` counts the code points up to the first NUL. */
const notificationText = (column: string) =>
  `${column} TEXT CHECK (${column} IS NULL OR (typeof(${column}) = 'text' AND length(${column}) <= 5120 AND instr(${column}, char(0)) = 0))`;

/**
 * The payments that phones' notifications told of, as they came in (LEDGER-694.2, ADR-0097):
 * what each comes to, where and with which card is worked out when it is read, not kept. The
 * offset from UTC and the currency of the phone's region are those of the moment it arrived;
 * LEDGER-698.1 says why every phone's pass their checks. The moment itself is one that a
 * JavaScript date can have, from the first to the last, or no day could be worked out from it.
 * After a move a phone has those of the phone before it as well, so each says which system it
 * came in on. Nothing fills `longText` on iOS: it is the text that Android shows once a
 * notification is expanded (#504).
 */
export const recordedPaymentMigration = `
  CREATE TABLE recorded_payments (
    id TEXT PRIMARY KEY NOT NULL CHECK (typeof(id) = 'text' AND id GLOB '${LOWERCASE_UUID}'),
    arrivedAt INTEGER NOT NULL CHECK (typeof(arrivedAt) = 'integer'
      AND arrivedAt BETWEEN -8640000000000000 AND 8640000000000000),
    utcOffsetMinutes INTEGER NOT NULL
      CHECK (typeof(utcOffsetMinutes) = 'integer' AND utcOffsetMinutes BETWEEN -1439 AND 1439),
    regionCurrency TEXT CHECK (regionCurrency IS NULL
      OR (typeof(regionCurrency) = 'text' AND regionCurrency GLOB '[A-Z][A-Z][A-Z]')),
    system TEXT NOT NULL CHECK (system IN ('ios', 'android')),
    ${notificationText('app')},
    ${notificationText('title')},
    ${notificationText('subtitle')},
    ${notificationText('body')},
    ${notificationText('longText')},
    CHECK (longText IS NULL OR system = 'android')
  );
`;

/**
 * What the user has made of the recorded payments: those that they dismissed (LEDGER-742.1),
 * and those that an expense entered, by the expense's ID (LEDGER-738.1). Each is a row for
 * every notification that the payment had then, so that one that joins it later changes
 * nothing. A payment that was entered twice has two rows for each.
 *
 * The expense's ID refers to nothing: what holds once the expense is gone rests on how it went
 * (LEDGER-740.1). `leftWithGroup` is the ID of the group with whose copy it left this phone.
 * Without rowids, as the tables before, so that both are small in an export file.
 */
export const paymentMarksMigration = `
  CREATE TABLE dismissed_payments (
    recordedPaymentId TEXT PRIMARY KEY NOT NULL REFERENCES recorded_payments(id)
  ) WITHOUT ROWID;
  CREATE TABLE entered_payments (
    recordedPaymentId TEXT NOT NULL REFERENCES recorded_payments(id),
    expenseId TEXT NOT NULL CHECK (typeof(expenseId) = 'text' AND expenseId GLOB '${LOWERCASE_UUID}'),
    leftWithGroup TEXT CHECK (leftWithGroup IS NULL
      OR (typeof(leftWithGroup) = 'text' AND leftWithGroup GLOB '${LOWERCASE_UUID}')),
    PRIMARY KEY (recordedPaymentId, expenseId)
  ) WITHOUT ROWID;
`;
