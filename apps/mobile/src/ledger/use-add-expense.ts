import { router, useNavigation } from 'expo-router';
import { useScanSetting } from '../shell';
import { useMessages } from '../ui/i18n/provider';
import { chooseScan, waysToScan } from './chosen-scan';
import { defaultCurrency } from './use-expense-form';
import { useHints, type ScreenHint } from './use-hints';
import { useCanScan } from './use-receipt-scan';

/**
 * What a + button that adds an expense does: a tap opens New Expense, for the group if there is
 * one, and holding it offers to scan a receipt there where Settings has the switch and it is on
 * (LEDGER-640.1). `whenAllowed` runs what it is given if an expense can be added. The screen's own
 * hint, `first`, comes before the one of holding the button (LEDGER-771.1): `hint` is either.
 */
export function useAddExpense(
  groupId: string | undefined,
  whenAllowed: (go: () => void) => void,
  first: ScreenHint,
) {
  const t = useMessages();
  const navigation = useNavigation();
  const canScan = useCanScan(defaultCurrency());
  const isScanOn = useScanSetting();
  const isOffered = isScanOn && canScan;
  const hint = useHints([
    first,
    // The phone may say only later that it can scan, on a screen long at rest.
    { name: 'add', isDue: isScanOn && (canScan || undefined) },
  ]);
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
