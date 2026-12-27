import type { Database } from '../storage';
import { phoneMark } from '../storage/phone-preferences';

/**
 * Whether "Continue" was tapped on this phone's welcome page (SHELL-143.1). The phone keeps it and not
 * the data: in a small file beside the database, as the periods of storage/phone-preferences. This is
 * the only file that reads or writes it: jest.setup.cjs stands in for it, so that every test starts on
 * a phone that has passed the page.
 */
const passed = (database: Database) => phoneMark(database, 'welcome-passed');

/** Rejects when it cannot be read (SHELL-146.1). */
export async function isWelcomePassed(database: Database): Promise<boolean> {
  return (await passed(database)).isSet();
}

/** "Continue" was tapped. Rejects when that cannot be saved (SHELL-147.1). */
export async function passWelcome(database: Database): Promise<void> {
  (await passed(database)).set();
}
