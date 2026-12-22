import { translate } from '../ui/i18n';
import { formatCurrency } from '../ui/i18n/formats';
import { type groupAmounts } from '@shared-expense/domain';

type GroupAmounts = ReturnType<typeof groupAmounts>;

/** A member's balance in one currency, as Balances shows it. */
export function formatBalance(net: bigint, currency: string, locale: string) {
  if (net === 0n) return translate(locale)('groups.settled');
  return translate(locale)(net > 0n ? 'groups.receivable' : 'groups.payable', {
    amount: formatCurrency(net < 0n ? -net : net, currency, locale),
  });
}

/** The total of each currency, on one line; empty when there is none. */
export function groupTotals(
  amounts: readonly { currency: string; total: bigint }[],
  locale: string,
) {
  const t = translate(locale);
  return amounts
    .map(({ currency, total }) => formatCurrency(total, currency, locale))
    .join(t('common.listSeparator'));
}

// Leave Group only warns about outstanding balances.
export function outstandingBalances(
  amounts: GroupAmounts,
  ownId: string,
  locale: string,
) {
  const t = translate(locale);
  const owed = (sign: 1n | -1n) =>
    amounts
      .filter(({ members }) => sign * members.get(ownId)!.net > 0n)
      .map(({ currency, members }) =>
        formatCurrency(sign * members.get(ownId)!.net, currency, locale),
      )
      .join(t('common.listSeparator'));
  const youOwe = owed(-1n);
  const youAreOwed = owed(1n);
  const lines = [
    ...(youOwe ? [t('groups.youOwe', { amount: youOwe })] : []),
    ...(youAreOwed ? [t('groups.youAreOwed', { amount: youAreOwed })] : []),
  ];
  return lines;
}

/**
 * Your net in each currency where it is not 0, as the card on a group's screen lists them
 * (GROUPS-69.7): the currencies you owe before those you are owed, each by code.
 */
export function yourNets(amounts: GroupAmounts, ownId: string, locale: string) {
  const nets = amounts.map(({ currency, members }) => ({
    currency,
    net: members.get(ownId)!.net,
  }));
  return [
    ...nets.filter(({ net }) => net < 0n),
    ...nets.filter(({ net }) => net > 0n),
  ].map(({ currency, net }) => ({
    currency,
    owed: net > 0n,
    amount: formatCurrency(net < 0n ? -net : net, currency, locale),
  }));
}

/** The two lines under the name on a group's card; the second can be empty. */
export function groupCardLines(
  amounts: GroupAmounts,
  ownId: string,
  locale: string,
): [string, string] {
  const t = translate(locale);
  if (amounts.length === 0) return [t('groups.noSpending'), ''];
  const [first = t('groups.settled'), second] = outstandingBalances(
    amounts,
    ownId,
    locale,
  );
  if (second) return [first, second];
  const shares = amounts.map(({ currency, members }) =>
    formatCurrency(members.get(ownId)!.share, currency, locale),
  );
  return [
    t('groups.yourShare', { amount: shares.join(t('common.listSeparator')) }),
    first,
  ];
}
