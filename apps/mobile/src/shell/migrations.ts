import {
  categoryIconMigration,
  categoryNameMigration,
  categoryMigrations,
} from '../categories/migrations';
import { groupArchiveMigration, groupMigrations } from '../groups/migrations';
import {
  expenseAllocationOrderMigration,
  expenseAmountSplitMigration,
  expenseIndexMigration,
  expenseItemSplitMigration,
  expenseListFilterMigration,
  expenseListOrderMigration,
  expenseSplitMigration,
  expenseMigrations,
  expenseStoreMigration,
  expenseTrashMigration,
  paymentMarksMigration,
  personalExpenseItemsMigration,
  recordedPaymentMigration,
  repaymentMigration,
  repaymentSyncMigration,
  seenDeletionsMigration,
} from '../ledger/migrations';
import { joinRequestMigration, sharingMigrations } from '../sharing/migrations';
import {
  inviteMigration,
  syncLoopMigration,
  syncMigration,
  syncOwnMoneyMigration,
  unappliedChangesMigration,
  syncUploadedEventsMigration,
  syncMoneyComparisonsMigration,
} from '../sync/migrations';

/** Every capability's SQL migrations, in the order they run (ADR-0006). */
export const appMigrations: readonly string[] = [
  `CREATE TABLE local_identity (
    singleton INTEGER PRIMARY KEY CHECK (singleton = 1),
    userId TEXT NOT NULL,
    personalSpaceId TEXT NOT NULL,
    personalParticipantId TEXT NOT NULL,
    name TEXT NOT NULL,
    CHECK (userId <> personalSpaceId AND userId <> personalParticipantId AND personalSpaceId <> personalParticipantId)
  )`,
  categoryMigrations[0],
  `ALTER TABLE local_identity
    ADD COLUMN appearance TEXT NOT NULL DEFAULT 'system'
    CHECK (appearance IN ('system', 'light', 'dark'))`,
  groupMigrations[0],
  ...expenseMigrations,
  ...groupMigrations.slice(1),
  groupArchiveMigration,
  ...categoryMigrations.slice(1),
  expenseTrashMigration,
  expenseAllocationOrderMigration,
  `ALTER TABLE local_identity
    ADD COLUMN chartType TEXT NOT NULL DEFAULT 'auto'
    CHECK (chartType IN ('auto', 'donut', 'bar'))`,
  syncMigration,
  ...sharingMigrations,
  expenseListOrderMigration,
  expenseListFilterMigration,
  syncLoopMigration,
  syncOwnMoneyMigration,
  inviteMigration,
  joinRequestMigration,
  unappliedChangesMigration,
  syncUploadedEventsMigration,
  expenseIndexMigration,
  seenDeletionsMigration,
  repaymentMigration,
  expenseStoreMigration,
  expenseSplitMigration,
  expenseAmountSplitMigration,
  expenseItemSplitMigration,
  repaymentSyncMigration,
  categoryIconMigration,
  syncMoneyComparisonsMigration,
  categoryNameMigration,
  `ALTER TABLE local_identity
    ADD COLUMN scansReceipts INTEGER NOT NULL DEFAULT 0
    CHECK (scansReceipts IN (0, 1))`,
  personalExpenseItemsMigration,
  `
  ALTER TABLE local_identity ADD COLUMN addHintShown INTEGER NOT NULL DEFAULT 0
    CHECK (addHintShown IN (0, 1));
  ALTER TABLE local_identity ADD COLUMN scanHintShown INTEGER NOT NULL DEFAULT 0
    CHECK (scanHintShown IN (0, 1));
`,
  recordedPaymentMigration,
  paymentMarksMigration,
  `
  ALTER TABLE local_identity ADD COLUMN firstExpenseHintShown INTEGER NOT NULL DEFAULT 0
    CHECK (firstExpenseHintShown IN (0, 1));
  ALTER TABLE local_identity ADD COLUMN firstScanHintShown INTEGER NOT NULL DEFAULT 0
    CHECK (firstScanHintShown IN (0, 1));
  ALTER TABLE local_identity ADD COLUMN inviteHintShown INTEGER NOT NULL DEFAULT 0
    CHECK (inviteHintShown IN (0, 1));
  ALTER TABLE local_identity ADD COLUMN insightsHintShown INTEGER NOT NULL DEFAULT 0
    CHECK (insightsHintShown IN (0, 1));
`,
];
