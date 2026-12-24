/**
 * What a phone keeps of a shared ledger. `ownMemberId` is the member this phone is while
 * its own roster entry names none of the ledger's (SYNC-251.2): the one it created the
 * group as, or the one it joined as. `readOnly` is why the ledger is a read-only copy on
 * this phone, and empty while it is none (SYNC-302.1); `takenOver` and `transferred` say
 * which replaced the phone, when the API said so (SYNC-330.2). `maxEpoch` is the highest
 * key epoch among the events of the pages the phone has stored (SYNC-304.1).
 * `transferEvent` is the roster event that finishes a transfer and `transferId` the
 * transfer, while the ledger waits to finish it (SHARING-352.3, SHARING-353.1,
 * SHARING-355.2).
 *
 * Ordering evidence stays with the outbox event (ADR-0070). A jump in the ledger's
 * cursor skips only the writes already waiting. The preceding stamp is of this
 * device; fixed bases name the units already following a recovered version.
 *
 * `returned` says that a page the phone stored carried the event as its own: the API has
 * it, though the answer to its upload was lost. `sent` is set before an upload leaves, so
 * it does not say that (SYNC-520.1).
 */
export const syncMigration = `
  CREATE TABLE sync_groups (
    groupId TEXT PRIMARY KEY NOT NULL REFERENCES groups(id),
    device TEXT NOT NULL,
    ownMemberId TEXT,
    lastSyncedAt INTEGER,
    skippedThrough INTEGER NOT NULL DEFAULT 0 CHECK (skippedThrough >= 0),
    waitsForSnapshot INTEGER NOT NULL DEFAULT 0 CHECK (waitsForSnapshot IN (0, 1)),
    snapshotNeedingUpdate TEXT,
    readOnly TEXT CHECK (readOnly IN ('not-a-member', 'left', 'lapsed')),
    takenOver INTEGER CHECK (takenOver IS NULL OR (takenOver = 1 AND readOnly IS 'not-a-member')),
    transferred INTEGER CHECK (transferred IS NULL OR (transferred = 1 AND readOnly IS 'not-a-member')),
    maxEpoch INTEGER NOT NULL DEFAULT 0,
    transferEvent TEXT CHECK (transferEvent IS NULL OR readOnly IS NULL),
    transferId TEXT CHECK ((transferId IS NULL) = (transferEvent IS NULL))
  );
  CREATE TABLE sync_clock (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    ms INTEGER NOT NULL,
    counter INTEGER NOT NULL,
    device TEXT NOT NULL
  );
  CREATE TABLE sync_records (
    groupId TEXT NOT NULL REFERENCES sync_groups(groupId),
    type TEXT NOT NULL,
    id TEXT NOT NULL,
    created TEXT NOT NULL,
    record TEXT NOT NULL,
    seeded INTEGER NOT NULL DEFAULT 0 CHECK (seeded IN (0, 1)),
    PRIMARY KEY (groupId, type, id)
  );
  CREATE TABLE sync_outbox (
    position INTEGER PRIMARY KEY,
    id TEXT NOT NULL UNIQUE,
    groupId TEXT NOT NULL REFERENCES sync_groups(groupId),
    content TEXT NOT NULL,
    writtenAtCursor INTEGER NOT NULL DEFAULT 0 CHECK (writtenAtCursor >= 0),
    sent INTEGER NOT NULL DEFAULT 0 CHECK (sent IN (0, 1)),
    held INTEGER NOT NULL DEFAULT 0 CHECK (held IN (0, 1)),
    kept INTEGER NOT NULL DEFAULT 0 CHECK (kept IN (0, 1)),
    earlierMs INTEGER CHECK (earlierMs BETWEEN 0 AND 9007199254740991),
    earlierCounter INTEGER CHECK (earlierCounter BETWEEN 0 AND 9007199254740991),
    fixedBases TEXT NOT NULL DEFAULT '',
    returned INTEGER NOT NULL DEFAULT 0 CHECK (returned IN (0, 1)),
    CHECK ((earlierMs IS NULL) = (earlierCounter IS NULL))
  );
  CREATE TABLE sync_refusals (
    position INTEGER PRIMARY KEY,
    groupId TEXT NOT NULL REFERENCES sync_groups(groupId),
    id TEXT NOT NULL,
    device TEXT NOT NULL,
    receivedAtMs INTEGER NOT NULL,
    content TEXT NOT NULL,
    reason TEXT NOT NULL,
    UNIQUE (groupId, id)
  );
`;

/**
 * What a phone keeps to sync a shared ledger with the API (ADR-0027): its cursor, its key
 * epoch, whether its last download stopped at an event in a format version it does not
 * know and whether its last upload was refused because the group is full, and which
 * unsent events have had their stamp checked.
 */
export const syncLoopMigration = `
  ALTER TABLE sync_groups ADD COLUMN cursor INTEGER NOT NULL DEFAULT 0;
  ALTER TABLE sync_groups ADD COLUMN epoch INTEGER NOT NULL DEFAULT 1;
  ALTER TABLE sync_groups
    ADD COLUMN waitsForUpdate INTEGER NOT NULL DEFAULT 0 CHECK (waitsForUpdate IN (0, 1));
  ALTER TABLE sync_groups
    ADD COLUMN groupFull INTEGER NOT NULL DEFAULT 0 CHECK (groupFull IN (0, 1));
  ALTER TABLE sync_outbox ADD COLUMN checked INTEGER NOT NULL DEFAULT 0 CHECK (checked IN (0, 1));
`;

/**
 * This phone's own change of an expense's money (ADR-0029): the stamp and the money of the
 * last event it wrote itself that held the money unit, and whether an event has overridden
 * that change since. It goes with its expense when the expense is deleted for good.
 */
export const syncOwnMoneyMigration = `
  CREATE TABLE sync_own_money (
    expenseId TEXT PRIMARY KEY NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
    stamp TEXT NOT NULL,
    money TEXT NOT NULL,
    overridden INTEGER NOT NULL DEFAULT 0 CHECK (overridden IN (0, 1))
  );
`;

export const inviteMigration = `
  CREATE TABLE group_invites (
    id TEXT PRIMARY KEY NOT NULL,
    groupId TEXT NOT NULL REFERENCES sync_groups(groupId),
    secret TEXT NOT NULL,
    expiresAtMs INTEGER NOT NULL,
    cardHash TEXT NOT NULL,
    cardPending INTEGER NOT NULL DEFAULT 0 CHECK (cardPending IN (0, 1))
  );
  CREATE INDEX group_invites_by_expiry ON group_invites(groupId, expiresAtMs, id);
  CREATE TABLE pending_invites (
    groupId TEXT PRIMARY KEY NOT NULL REFERENCES sync_groups(groupId),
    code TEXT NOT NULL UNIQUE,
    secret TEXT NOT NULL
  );
`;

export const unappliedChangesMigration = `
  CREATE TABLE sync_received (
    groupId TEXT NOT NULL,
    type TEXT NOT NULL,
    id TEXT NOT NULL,
    state TEXT,
    categoryDefault INTEGER,
    categoryCreator TEXT,
    PRIMARY KEY (groupId, type, id),
    FOREIGN KEY (groupId, type, id) REFERENCES sync_records(groupId, type, id) ON DELETE CASCADE
  );
  CREATE TABLE sync_unapplied (
    refusal INTEGER PRIMARY KEY REFERENCES sync_refusals(position) ON DELETE CASCADE,
    dismissed INTEGER NOT NULL DEFAULT 0 CHECK (dismissed IN (0, 1))
  );
`;

/** A confirmed outbox row is held until its page arrives, or queued again at resendPosition. */
export const syncUploadedEventsMigration = `
  CREATE TABLE sync_uploaded_events (
    eventId TEXT PRIMARY KEY NOT NULL REFERENCES sync_outbox(id) ON DELETE CASCADE,
    resendPosition INTEGER
  );
`;

/**
 * The intervals in which a different amount overrides one pending write (SYNC-484.1).
 * A missing base is below every legal time. The device columns give the order relative
 * to the writer, which never changes when its stamp moves. One row per distinct interval.
 */
export const syncMoneyComparisonsMigration = `
  CREATE TABLE sync_money_comparisons (
    position INTEGER NOT NULL REFERENCES sync_outbox(position) ON DELETE CASCADE,
    incomingMs INTEGER NOT NULL CHECK (incomingMs BETWEEN 0 AND 9007199254740991),
    incomingCounter INTEGER NOT NULL CHECK (incomingCounter BETWEEN 0 AND 9007199254740991),
    incomingDeviceOrder INTEGER NOT NULL CHECK (incomingDeviceOrder IN (-1, 0, 1)),
    baseMs INTEGER NOT NULL CHECK (baseMs BETWEEN -1 AND 9007199254740991),
    baseCounter INTEGER NOT NULL CHECK (baseCounter BETWEEN 0 AND 9007199254740991),
    baseDeviceOrder INTEGER NOT NULL CHECK (baseDeviceOrder IN (-1, 0, 1)),
    CHECK (baseMs >= 0 OR (baseCounter = 0 AND baseDeviceOrder = 0)),
    PRIMARY KEY (position, incomingMs, incomingCounter, incomingDeviceOrder,
                 baseMs, baseCounter, baseDeviceOrder)
  ) WITHOUT ROWID;
`;
