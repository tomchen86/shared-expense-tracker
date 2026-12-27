import type { Database } from '../storage';

/**
 * Whether "Continue" was tapped on this phone's welcome page (SHELL-143.1). The phone keeps it and not
 * the data: in a small file beside the database, as the periods of storage/phone-preferences. This is
 * the only file that reads or writes it: jest.setup.cjs stands in for it, so that every test starts on
 * a phone that has passed the page.
 */

/** Rejects when it cannot be read (SHELL-146.1). */
export async function isWelcomePassed(database: Database): Promise<boolean> {
  throw new Error(`No welcome page yet for ${typeof database}`);
}

/** "Continue" was tapped. Rejects when that cannot be saved (SHELL-147.1). */
export async function passWelcome(database: Database): Promise<void> {
  throw new Error(`No welcome page yet for ${typeof database}`);
}
