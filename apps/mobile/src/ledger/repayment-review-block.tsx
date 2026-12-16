import { useRef } from 'react';
import { Alert } from 'react-native';
import {
  formatCurrency,
  type SyncRepaymentMoney,
} from '@shared-expense/domain';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import type { Database } from '../storage';
import { useDisplayLocale } from '../ui/use-display-locale';
import { repaymentTitle } from './expense-card';
import {
  keepCurrentRepaymentMoney,
  restoreOwnRepaymentMoney,
  type RepaymentDetails,
  type RepaymentPeople,
} from './repayments';
import { ReviewAction, ReviewPanel, ReviewSideLines } from './review-block';
import { REPLACED } from './review-mark';

/**
 * The mark's block above the details of a repayment that needs review (LEDGER-385.2): the
 * money it has now beside the money the user entered, each with who paid whom, and the two
 * ways to settle it (LEDGER-386.1).
 */
export function RepaymentReviewBlock({
  repayment,
  yours,
}: {
  repayment: RepaymentDetails;
  yours: SyncRepaymentMoney & RepaymentPeople;
}) {
  const locale = useDisplayLocale();
  const database = useLocalDatabase();
  const { userId } = useLocalIdentity();
  // A press while a choice is being saved does nothing (LEDGER-386.1).
  const saving = useRef(false);
  const { changedBy } = repayment;

  async function choose(
    save: (database: Database, id: string) => Promise<void>,
  ) {
    if (saving.current) return;
    saving.current = true;
    try {
      await save(database, repayment.id);
    } catch {
      Alert.alert(
        'Unable to Save Repayment',
        'Your repayment could not be saved. Please try again.',
      );
    } finally {
      saving.current = false;
    }
  }

  const side = (
    heading: string,
    money: SyncRepaymentMoney & RepaymentPeople,
    more: readonly string[],
  ) => (
    <ReviewSideLines
      heading={heading}
      summary={formatCurrency(money.amountMinor, money.currency, locale)}
      lines={[repaymentTitle(money, userId), ...more]}
    />
  );
  return (
    <ReviewPanel
      title={REPLACED}
      explanation="This repayment was changed on another phone before your change reached it. Choose which version to keep."
    >
      {side(
        'CURRENT',
        repayment,
        // Who changed it, written as the block's other lines write you (LEDGER-415.1).
        changedBy
          ? [
              `Changed by ${changedBy.userId === userId ? 'you' : changedBy.name}`,
            ]
          : [],
      )}
      {side('YOURS', yours, [])}
      <ReviewAction
        label="Keep Current"
        onPress={() => void choose(keepCurrentRepaymentMoney)}
      />
      <ReviewAction
        label="Use Mine"
        disabled={repayment.archived === 1}
        onPress={() => void choose(restoreOwnRepaymentMoney)}
      />
    </ReviewPanel>
  );
}
