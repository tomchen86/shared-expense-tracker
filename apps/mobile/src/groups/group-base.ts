/**
 * Where a group's screens are, one place for each tab: Groups, Settings for an archived group, and
 * Expenses for a group that a search there found (LEDGER-441.1).
 */
export type GroupBase =
  '/groups' | '/settings/archived-groups' | '/matched-group';
