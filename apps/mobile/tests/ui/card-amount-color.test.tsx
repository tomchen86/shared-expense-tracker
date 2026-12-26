import { StyleSheet } from 'react-native';
import { render, renderHook, screen } from '@testing-library/react-native';
import {
  ExpenseCard,
  PendingPaymentCard,
  RepaymentCard,
} from '../../src/ledger/expense-card';
import type { PendingPayment } from '../../src/ledger/pending-payments';
import type { RepaymentRow } from '../../src/ledger/repayments';
import type { ExpenseView } from '../../src/ledger/use-expenses';
import { SwipeListScope } from '../../src/ui/swipe-action';
import { useThemeColors } from '../../src/ui/theme';
import { fakePhoneAppearance } from '../acceptance/shell-appearance-app';

// The cards share the line with the amount, and its color tells a payment that waits from an
// expense. Here and not under ledger/, because the colors are other ones on each platform.

jest.mock('../../src/shell', () => ({
  useLocalIdentity: () => ({ userId: 'me' }),
  useLocalDatabase: () => null,
}));

afterEach(() => jest.restoreAllMocks());

const category = {
  id: 'food',
  name: 'Food',
  color: '#34c759',
  emoji: '🍜',
};
const expense = {
  id: 'expense',
  title: 'Dinner',
  amountMinor: 1100,
  currency: 'USD',
  date: '2026-11-18',
  note: '',
  category,
  categorySnapshot: category,
  categoryEmoji: '🍜',
  members: [],
  payments: [],
} as unknown as ExpenseView;
const repayment = {
  id: 'repayment',
  amountMinor: 2200,
  currency: 'USD',
  date: '2026-11-18',
  payerName: 'Sam',
  payerUserId: null,
  receiverName: 'Alex',
  receiverUserId: null,
} as unknown as RepaymentRow;
const payment = {
  id: 'payment',
  title: 'Bean Bar',
  amounts: [{ amountMinor: 3300, currency: 'USD' }],
  date: '2026-11-18',
  category,
} as unknown as PendingPayment;

test.each(['light', 'dark'] as const)(
  'in %s, an amount is in the main color, and gray only on a pending payment',
  async (mode) => {
    fakePhoneAppearance(mode);
    const { text, textMuted } = (await renderHook(() => useThemeColors()))
      .result.current;
    expect(text).not.toEqual(textMuted);
    await render(
      <SwipeListScope>
        <ExpenseCard expense={expense} onPress={() => {}} />
        <RepaymentCard repayment={repayment} onPress={() => {}} />
        <PendingPaymentCard
          payment={payment}
          onPress={() => {}}
          onDismiss={() => {}}
        />
      </SwipeListScope>,
    );

    const colorOf = (amount: string) =>
      StyleSheet.flatten(screen.getByText(amount).props.style).color;
    expect(colorOf('$11.00')).toEqual(text);
    expect(colorOf('$22.00')).toEqual(text);
    expect(colorOf('$33.00')).toEqual(textMuted);
  },
);
