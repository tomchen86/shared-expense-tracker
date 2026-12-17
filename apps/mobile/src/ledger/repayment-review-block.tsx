import { formatCurrency } from '../ui/i18n/formats';
import { useRef } from 'react';
import { Alert } from 'react-native';
import { type SyncRepaymentMoney } from '@shared-expense/domain';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import type { Database } from '../storage';
import {
  useLocale,
  message as currentMessage,
  useMessages,
} from '../ui/i18n/provider';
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
  const t = useMessages();

  const locale = useLocale();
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
        currentMessage('repayments.saveError'),
        currentMessage('repayments.saveFailed'),
        [{ text: currentMessage('common.ok') }],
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
      lines={[repaymentTitle(money, userId, t), ...more]}
    />
  );
  return (
    <ReviewPanel title={t(REPLACED)} explanation={t('sync.repaymentChanged')}>
      {side(
        t('sync.current'),
        repayment,
        // Who changed it, written as the block's other lines write you (LEDGER-415.1).
        changedBy
          ? [
              t('sync.changedBy', {
                name:
                  changedBy.userId === userId
                    ? t('groups.yourself')
                    : changedBy.name,
              }),
            ]
          : [],
      )}
      {side(t('sync.yours'), yours, [])}
      <ReviewAction
        label={t('sync.keep')}
        onPress={() => void choose(keepCurrentRepaymentMoney)}
      />
      <ReviewAction
        label={t('sync.mine')}
        disabled={repayment.archived === 1}
        onPress={() => void choose(restoreOwnRepaymentMoney)}
      />
    </ReviewPanel>
  );
}
