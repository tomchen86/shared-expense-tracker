import { listGroups } from '../groups';
import { hasExpenses } from '../ledger/expenses';
import { readNotificationAccess } from '../ledger/recorded-notifications';
import { readRecordingSetting } from '../ledger/recorded-payments';
import { canReadReceiptsIn, canScanReceipts } from '../ledger/scan-receipt';
import { defaultCurrency } from '../ledger/use-expense-form';
import type { Database } from '../storage';
import type { LocalIdentity } from './identity';
import { isWelcomePassed } from './welcome-mark';
import type { WelcomeRow } from './welcome-page';

/**
 * Asks the phone at once what it can do, and gives what says whether this launch shows the welcome page,
 * and with which rows. It does to a user with nothing of their own in the data who never tapped
 * "Continue" on this phone (SHELL-140.1), and has a row for what Settings then has a switch or a row for,
 * by what the phone has said until then: nobody waits for its answer (SHELL-142.1).
 *
 * That never rejects: a page that the app cannot decide on keeps nobody out (SHELL-146.1).
 */
export function prepareWelcome() {
  let canScan = false;
  let canRecord = false;
  void canScanReceipts().then((can) => {
    canScan = can;
  });
  void Promise.all([readRecordingSetting(), readNotificationAccess()]).then(
    ([recording]) => {
      canRecord = recording !== null;
    },
    // Android could not say whether the app has the access: Settings has no row then either.
    () => {},
  );
  return async (
    database: Database,
    { name }: LocalIdentity,
  ): Promise<WelcomeRow[] | undefined> => {
    try {
      // The mark first: once it is there, no launch waits for a read of the data.
      const isDue =
        !name &&
        !(await isWelcomePassed(database)) &&
        !(await hasExpenses(database)) &&
        (await listGroups(database)).length === 0;
      if (!isDue) return undefined;
      const rows: WelcomeRow[] = ['add', 'share'];
      if (canScan && canReadReceiptsIn(defaultCurrency())) rows.push('scan');
      if (canRecord) rows.push('record');
      return rows;
    } catch {
      return undefined;
    }
  };
}
