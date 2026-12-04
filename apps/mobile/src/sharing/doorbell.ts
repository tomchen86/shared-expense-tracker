import type { Database } from '../storage';

/** What keeps a phone connected to the rooms of its groups, until it is stopped. */
export interface Doorbell {
  /** Closes every connection and tries no more. */
  stop(): void;
}

/**
 * Connects this phone to the room of each shared ledger it holds and of each request of
 * its own that waits for an answer (ADR-0050), keeps those connections up, and does what
 * a room's notice says: it syncs the ledger, lists its requests, or asks what became of
 * the request (docs/specs/sync/spec.md, SYNC-370.1 to 374.1; docs/specs/sharing/spec.md,
 * SHARING-392.1 and 393.1). Issue 277 builds it: until then this is a stub, so that the
 * tests that call it build and fail.
 */
export function startDoorbell(
  database: Database,
  options: { apiUrl: string },
): Doorbell {
  void database;
  void options;
  throw new Error('Not implemented: issue 277');
}
