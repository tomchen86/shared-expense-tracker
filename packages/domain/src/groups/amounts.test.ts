import { groupAmounts } from './amounts';

const none = { paid: 0n, share: 0n, repaid: 0n, received: 0n, net: 0n };

test('lists the currencies in code order, with every member and every other participant who pays, shares or is in a repayment', () => {
  const amounts = groupAmounts(
    [
      {
        currency: 'USD',
        total: 300n,
        paid: [{ participant: 'payer', amountMinor: 300n }],
        shares: [
          { participant: 'payer', amountMinor: 100n },
          { participant: 'former', amountMinor: 200n },
        ],
        repaid: [],
        received: [],
      },
      {
        currency: 'EUR',
        total: 50n,
        paid: [{ participant: 'former', amountMinor: 50n }],
        shares: [{ participant: 'payer', amountMinor: 50n }],
        repaid: [{ participant: 'payer', amountMinor: 30n }],
        received: [{ participant: 'gone', amountMinor: 30n }],
      },
    ],
    { members: [{ id: 'payer' }, { id: 'quiet' }] },
  );

  expect(amounts).toEqual([
    {
      currency: 'EUR',
      total: 50n,
      members: new Map([
        ['payer', { ...none, share: 50n, repaid: 30n, net: -20n }],
        ['quiet', none],
        ['former', { ...none, paid: 50n, net: 50n }],
        ['gone', { ...none, received: 30n, net: -30n }],
      ]),
    },
    {
      currency: 'USD',
      total: 300n,
      members: new Map([
        ['payer', { ...none, paid: 300n, share: 100n, net: 200n }],
        ['quiet', none],
        ['former', { ...none, share: 200n, net: -200n }],
      ]),
    },
  ]);
});

test('large group totals conserve every minor unit beyond the safe number range', () => {
  const [amounts] = groupAmounts(
    [
      {
        currency: 'USD',
        total: 9_999_999_999_990_000n,
        paid: [{ participant: 'payer', amountMinor: 9_999_999_999_990_000n }],
        shares: [
          { participant: 'payer', amountMinor: 5_000_000_000_000_000n },
          { participant: 'friend', amountMinor: 4_999_999_999_990_000n },
        ],
        repaid: [],
        received: [],
      },
    ],
    { members: [{ id: 'payer' }, { id: 'friend' }] },
  );

  expect(amounts.total).toBe(9_999_999_999_990_000n);
  expect(amounts.members.get('payer')).toEqual({
    ...none,
    paid: 9_999_999_999_990_000n,
    share: 5_000_000_000_000_000n,
    net: 4_999_999_999_990_000n,
  });
  expect(amounts.members.get('friend')).toEqual({
    ...none,
    share: 4_999_999_999_990_000n,
    net: -4_999_999_999_990_000n,
  });
});
