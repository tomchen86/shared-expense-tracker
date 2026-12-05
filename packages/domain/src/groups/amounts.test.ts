import { groupAmounts } from './amounts';

test('lists the currencies in code order, with every member and every other participant who pays or shares', () => {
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
      },
      {
        currency: 'EUR',
        total: 50n,
        paid: [{ participant: 'former', amountMinor: 50n }],
        shares: [{ participant: 'payer', amountMinor: 50n }],
      },
    ],
    { members: [{ id: 'payer' }, { id: 'quiet' }] },
  );

  expect(amounts).toEqual([
    {
      currency: 'EUR',
      total: 50n,
      members: new Map([
        ['payer', { paid: 0n, share: 50n, net: -50n }],
        ['quiet', { paid: 0n, share: 0n, net: 0n }],
        ['former', { paid: 50n, share: 0n, net: 50n }],
      ]),
    },
    {
      currency: 'USD',
      total: 300n,
      members: new Map([
        ['payer', { paid: 300n, share: 100n, net: 200n }],
        ['quiet', { paid: 0n, share: 0n, net: 0n }],
        ['former', { paid: 0n, share: 200n, net: -200n }],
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
      },
    ],
    { members: [{ id: 'payer' }, { id: 'friend' }] },
  );

  expect(amounts.total).toBe(9_999_999_999_990_000n);
  expect(amounts.members.get('payer')).toEqual({
    paid: 9_999_999_999_990_000n,
    share: 5_000_000_000_000_000n,
    net: 4_999_999_999_990_000n,
  });
  expect(amounts.members.get('friend')).toEqual({
    paid: 0n,
    share: 4_999_999_999_990_000n,
    net: -4_999_999_999_990_000n,
  });
});
