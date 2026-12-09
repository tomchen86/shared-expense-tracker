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
 * (GROUPS-175.2). What is in the trash when a phone or an older export file first gets this
 * table counts as seen, so an update shows no count.
 */
export const seenDeletionsMigration = `
  CREATE TABLE seen_deletions (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE
  );
  INSERT INTO seen_deletions (expenseId) SELECT id FROM expenses WHERE trashOrder IS NOT NULL;
`;

/**
 * The repayments recorded on this phone (ADR-0058). No foreign keys: a repayment stays while its
 * shared ledger's copy is replaced (LEDGER-354.1), and a shared ledger's may name any member ID.
 * `recordedAt` is the moment it was saved; `addedAfter` is the expense last added before it, which
 * places it among the expenses of its day (LEDGER-350.1).
 * ponytail: no index by group. A group's repayments are few, and each index is a page more in
 * every export file, where the smallest transfer bundle has to stay one chunk (the
 * SHARING-381.1 tests); add one if reading a group's repayments ever shows up in a profile.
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
    addedAfter TEXT
  )
`;

/**
 * How a group's expense was split, which only this phone keeps (LEDGER-287.1): the way, and
 * for a split by percentage each sharer's percentage. An expense with no row has no stored way.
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
