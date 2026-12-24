import { router, useNavigation } from 'expo-router';
import { useScanSetting } from '../shell';
import { useMessages } from '../ui/i18n/provider';
import { chooseScan, waysToScan } from './chosen-scan';
import { defaultCurrency } from './use-expense-form';
import { useHoldHint } from './use-hold-hint';
import { useCanScan } from './use-receipt-scan';

/**
 * What a + button that adds an expense does: a tap opens New Expense, for the group if there is
 * one, and holding it offers to scan a receipt there where Settings has the switch and it is on
 * (LEDGER-640.1). `whenAllowed` runs what it is given if an expense can be added.
 */
export function useAddExpense(
  groupId?: string,
  whenAllowed = (go: () => void) => go(),
) {
  const t = useMessages();
  const navigation = useNavigation();
  const canScan = useCanScan(defaultCurrency());
  const isOffered = useScanSetting() && canScan;
  const hint = useHoldHint('add', t('scan.holdAdd'), isOffered);
  const open = () =>
    router.navigate({ pathname: '/expenses/new', params: { groupId } });
  return {
    onPress: () => whenAllowed(open),
    held: isOffered
      ? waysToScan(t, (source) =>
          whenAllowed(() => {
            // New Expense is there already, for the choice before this one (LEDGER-644.1).
            if (!navigation.isFocused()) return;
            chooseScan(source);
            open();
          }),
        )
      : undefined,
    hint,
  };
}
