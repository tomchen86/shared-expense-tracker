import {
  holdsNoAmount,
  paidTotal,
  payerPayments,
  storedPayers,
} from './payer-amounts';

const payers = (...typed: string[]) =>
  typed.map((paid, index) => ({ id: 'abc'[index], paid }));
const amounts = (
  amountMinor: number | undefined,
  currency: string,
  ...typed: string[]
) =>
  payerPayments(amountMinor, payers(...typed), currency)?.map(
    (payment) => payment.amountMinor,
  );

test('one payer pays the whole amount, and nobody pays nothing', () => {
  expect(amounts(10001, 'USD', '')).toEqual([10001]);
  expect(amounts(10001, 'USD')).toEqual([]);
});

test('payers with nothing typed share what the typed amounts leave, the first of them taking the uneven units', () => {
  expect(amounts(10001, 'USD', '', '', '')).toEqual([3334, 3334, 3333]);
  expect(amounts(10000, 'USD', '', '60', '')).toEqual([2000, 6000, 2000]);
  expect(amounts(10001, 'USD', '60', '', '')).toEqual([6000, 2001, 2000]);
  expect(amounts(1000, 'JPY', '', '', '')).toEqual([334, 333, 333]);
});

test('payers with nothing typed pay 0 once the typed amounts reach the amount', () => {
  expect(amounts(10001, 'USD', '100.01', '', '')).toEqual([10001, 0, 0]);
  expect(amounts(10001, 'USD', '120', '')).toEqual([12000, 0]);
});

test('typed amounts stay as typed, whatever they add up to', () => {
  const paid = payerPayments(10001, payers('40', '55'), 'USD')!;
  expect(paid.map((payment) => payment.amountMinor)).toEqual([4000, 5500]);
  expect(paidTotal(paid)).toBe(9500);
});

test.each(['0', '0.0', '0.00', ' 0 ', '０'])(
  'reads "%s" as 0 in USD',
  (zero) => {
    expect(amounts(10001, 'USD', zero, '')).toEqual([0, 10001]);
  },
);

test.each([
  ['USD', '00'],
  ['USD', '-0'],
  ['USD', '.0'],
  ['USD', '0.'],
  ['USD', '0.000'],
  ['USD', ' '],
  ['USD', '1,234.56'],
  ['USD', '10000000000.00'],
  ['JPY', '0.0'],
  ['JPY', '0.00'],
])(
  'takes "%s %s" for no amount, which leaves nothing to work out',
  (currency, text) => {
    expect(holdsNoAmount(payers('', text), currency)).toBe(true);
    expect(amounts(10001, currency, '', text)).toBeUndefined();
  },
);

test('works nothing out while the form has no amount', () => {
  expect(amounts(undefined, 'USD', '', '60')).toBeUndefined();
  expect(holdsNoAmount(payers('', '60'), 'USD')).toBe(false);
});

const paid = (...parts: [string, number][]) =>
  parts.map(([participant, amountMinor]) => ({ participant, amountMinor }));

test('opens with empty fields for payments that are the even split in their order', () => {
  expect(storedPayers(paid(['a', 5001], ['b', 5000]), 10001, 'USD')).toEqual([
    { id: 'a', paid: '' },
    { id: 'b', paid: '' },
  ]);
  expect(storedPayers(paid(['a', 10001]), 10001, 'USD')).toEqual([
    { id: 'a', paid: '' },
  ]);
});

test('opens with the stored amounts once they are not the even split', () => {
  expect(storedPayers(paid(['a', 5000], ['b', 5001]), 10001, 'USD')).toEqual([
    { id: 'a', paid: '50.00' },
    { id: 'b', paid: '50.01' },
  ]);
  expect(storedPayers(paid(['a', 400], ['b', 600]), 1000, 'JPY')).toEqual([
    { id: 'a', paid: '400' },
    { id: 'b', paid: '600' },
  ]);
});

test('leaves out a stored payment of 0, before the even split is looked for', () => {
  expect(
    storedPayers(paid(['a', 5001], ['c', 0], ['b', 5000]), 10001, 'USD'),
  ).toEqual([
    { id: 'a', paid: '' },
    { id: 'b', paid: '' },
  ]);
  expect(storedPayers(paid(['a', 10001], ['b', 0]), 10001, 'USD')).toEqual([
    { id: 'a', paid: '' },
  ]);
});

test('makes one payer of a person stored twice, with the sum', () => {
  expect(
    storedPayers(paid(['a', 3000], ['b', 4001], ['a', 3000]), 10001, 'USD'),
  ).toEqual([
    { id: 'a', paid: '60.00' },
    { id: 'b', paid: '40.01' },
  ]);
});
