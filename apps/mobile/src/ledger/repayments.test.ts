import { withRepayments, type RepaymentRow } from './repayments';

const card = (
  id: string,
  date: string,
  addedOrder: number,
  amountMinor = 1000,
  changedAt: number | null = null,
) => ({ id, date, addedOrder, amountMinor, currency: 'USD', changedAt });

const repayment = (
  id: string,
  date: string,
  addedOrder: number,
  addedAfter: number,
  amountMinor = 1000,
  recordedAt = 0,
): RepaymentRow => ({
  id,
  spaceId: 'group',
  date,
  amountMinor,
  currency: 'USD',
  payer: 'a',
  receiver: 'b',
  payerName: null,
  payerUserId: null,
  receiverName: null,
  receiverUserId: null,
  recordedAt,
  addedOrder,
  addedAfter,
});

const ids = (items: { id: string }[]) => items.map(({ id }) => id).join(' ');

test('puts a repayment after the expense added last before it, within its day', () => {
  const cards = [card('c3', '2026-10-30', 3), card('c1', '2026-10-30', 1)];
  const rows = [
    repayment('r1', '2026-10-30', 1, 1),
    repayment('r2', '2026-10-30', 2, 1),
    repayment('old', '2026-10-28', 3, 3),
    repayment('first', '2026-10-30', 4, 0),
  ];
  expect(ids(withRepayments(cards, rows, 'newest', true))).toBe(
    'c3 r2 r1 c1 first old',
  );
  expect(ids(withRepayments(cards.toReversed(), rows, 'oldest', true))).toBe(
    'old first c1 r1 r2 c3',
  );
});

test('orders by amount in whole units and by the moment recorded', () => {
  const big = card('big', '2026-10-01', 1, 6000, 10);
  const small = card('small', '2026-10-02', 2, 500, null);
  const yen = {
    ...repayment('yen', '2026-10-03', 1, 2, 30, 20),
    currency: 'JPY',
  };
  expect(ids(withRepayments([big, small], [yen], 'highest', true))).toBe(
    'big yen small',
  );
  expect(ids(withRepayments([small, big], [yen], 'lowest', true))).toBe(
    'small yen big',
  );
  // A card the phone never wrote has no time and comes last.
  expect(ids(withRepayments([big, small], [yen], 'edited', true))).toBe(
    'yen big small',
  );
});

test('holds back the repayments after the last card read until every card is read', () => {
  const cards = [card('c2', '2026-10-30', 2)];
  const rows = [
    repayment('newer', '2026-10-31', 1, 2),
    repayment('older', '2026-10-01', 2, 2),
  ];
  expect(ids(withRepayments(cards, rows, 'newest', false))).toBe('newer c2');
  expect(ids(withRepayments(cards, rows, 'newest', true))).toBe(
    'newer c2 older',
  );
});
