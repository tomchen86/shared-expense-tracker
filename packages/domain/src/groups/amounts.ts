type Sums = readonly { participant: string; amountMinor: bigint }[];

/**
 * What a group's expenses out of the trash and its repayments add up to in one currency: the
 * expenses' total, the sum of each participant's payments and of each participant's shares, and
 * the sum of what each participant paid back and of what each was paid back.
 */
export interface GroupCurrencySums {
  currency: string;
  total: bigint;
  paid: Sums;
  shares: Sums;
  repaid: Sums;
  received: Sums;
}

interface Balance {
  paid: bigint;
  share: bigint;
  repaid: bigint;
  received: bigint;
  /** paid − share + repaid − received */
  net: bigint;
}

const zero = (): Balance => ({
  paid: 0n,
  share: 0n,
  repaid: 0n,
  received: 0n,
  net: 0n,
});

/**
 * Per-currency totals and member balances, in the order of the currency codes, from what the
 * group's expenses out of the trash and its repayments add up to. Every member of `group` has a
 * balance, also when it is zero; a participant who is no longer a member has one where they pay,
 * share, pay back or are paid back.
 */
export function groupAmounts(
  sums: readonly GroupCurrencySums[],
  group: { members: readonly { id: string }[] },
) {
  const byCurrency = new Map(sums.map((sum) => [sum.currency, sum]));
  return [...byCurrency.keys()].sort().map((currency) => {
    const { total, paid, shares, repaid, received } = byCurrency.get(currency)!;
    const members = new Map<string, Balance>();
    for (const member of group.members) members.set(member.id, zero());
    for (const [field, allocations] of [
      ['paid', paid],
      ['share', shares],
      ['repaid', repaid],
      ['received', received],
    ] as const) {
      for (const { participant, amountMinor } of allocations) {
        let balance = members.get(participant);
        if (!balance) {
          balance = zero();
          members.set(participant, balance);
        }
        balance[field] += amountMinor;
        balance.net =
          balance.paid - balance.share + balance.repaid - balance.received;
      }
    }
    return { currency, total, members };
  });
}
