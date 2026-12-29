import { accountsMigrations } from './accounts/migrations';
import type { Migration } from './database/migrate';
import { sharingMigrations } from './sharing/migrations';
import { syncMigrations } from './sync/migrations';

/**
 * Every capability's SQL migrations, in the order they run (ADR-0007). A database records
 * each migration it ran by its place in this list, so a new one goes at the end,
 * whichever capability it belongs to, and none that has merged moves.
 */
export const migrations: readonly Migration[] = [
  sharingMigrations[0],
  syncMigrations[0],
  sharingMigrations[1],
  syncMigrations[1],
  syncMigrations[2],
  sharingMigrations[2],
  sharingMigrations[3],
  syncMigrations[3],
  sharingMigrations[4],
  sharingMigrations[5],
  sharingMigrations[6],
  sharingMigrations[7],
  sharingMigrations[8],
  sharingMigrations[9],
  syncMigrations[4],
  sharingMigrations[10],
  sharingMigrations[11],
  sharingMigrations[12],
  sharingMigrations[13],
  accountsMigrations[0],
];
