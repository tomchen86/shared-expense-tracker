/**
 * What a group's expenses out of the trash add up to in one currency: their total, and the sum
 * of each participant's payments and of each participant's shares.
 */
export interface GroupCurrencySums {
  currency: string;
  total: bigint;
  paid: readonly { participant: string; amountMinor: bigint }[];
  shares: readonly { participant: string; amountMinor: bigint }[];
}

interface Balance {
  paid: bigint;
  share: bigint;
  net: bigint;
}

/**
 * Per-currency totals and member balances, in the order of the currency codes, from what the
 * group's expenses out of the trash add up to. Every member of `group` has a balance, also when it
 * is zero; a participant who is no longer a member has one where they pay or share.
 */
export function groupAmounts(
  sums: readonly GroupCurrencySums[],
  group: { members: readonly { id: string }[] },
) {
  const byCurrency = new Map(sums.map((sum) => [sum.currency, sum]));
  return [...byCurrency.keys()].sort().map((currency) => {
    const { total, paid, shares } = byCurrency.get(currency)!;
    const members = new Map<string, Balance>();
    for (const member of group.members)
      members.set(member.id, { paid: 0n, share: 0n, net: 0n });
    for (const [field, allocations] of [
      ['paid', paid],
      ['share', shares],
    ] as const) {
      for (const { participant, amountMinor } of allocations) {
        let balance = members.get(participant);
        if (!balance) {
          balance = { paid: 0n, share: 0n, net: 0n };
          members.set(participant, balance);
        }
        balance[field] += amountMinor;
        balance.net = balance.paid - balance.share;
      }
    }
    return { currency, total, members };
  });
}
