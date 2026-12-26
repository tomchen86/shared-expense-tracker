import { act, render, screen, within } from '@testing-library/react-native';
import { PendingPaymentCard } from '../../src/ledger/expense-card';
import type { PendingPayment } from '../../src/ledger/pending-payments';
import { LanguageProvider } from '../../src/ui/i18n/provider';
import { SwipeScrollView } from '../../src/ui/swipe-action';
import { fingersOn, resetPans } from '../ui/pan-fingers';

// The Chinese words of what a swipe reveals beside a pending payment. The acceptance tests dismiss
// by the row's action for screen readers, which has words of its own.

jest.mock('react-native-gesture-handler', () =>
  jest
    .requireActual<typeof import('../ui/pan-fingers')>('../ui/pan-fingers')
    .gestureHandlerWithFingers(),
);
jest.mock('expo-localization', () => {
  const locales = () => [
    { languageTag: 'zh-Hant-TW', regionCode: 'TW', currencyCode: 'TWD' },
  ];
  return { getLocales: locales, useLocales: locales };
});
jest.mock('expo-router', () => ({ usePathname: () => '/' }));

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  resetPans();
});

test.each([
  ['a title', 'Bean Bar', '「Bean Bar」的付款不記帳'],
  ['no title', null, '付款不記帳'],
])('a swipe on a payment with %s reveals 不記帳', async (_, title, name) => {
  const payment = {
    title,
    amounts: [],
    date: '2026-11-18',
    category: { id: 'other', name: 'Other', color: '#888888', icon: null },
  } as unknown as PendingPayment;
  const dismiss = jest.fn();
  await render(
    <LanguageProvider>
      <SwipeScrollView>
        <PendingPaymentCard
          payment={payment}
          onPress={jest.fn()}
          onDismiss={dismiss}
        />
      </SwipeScrollView>
    </LanguageProvider>,
  );
  const button = () => screen.queryByRole('button', { name });
  expect(button()).toBeNull();

  await act(async () => {
    const finger = fingersOn();
    finger.down({ x: 330, y: 200 });
    finger.move([{ x: 250, y: 200 }]);
    finger.up();
    await jest.advanceTimersByTimeAsync(2_000);
  });

  expect(within(button()!).getByText('不記帳')).toBeOnTheScreen();
  expect(dismiss).not.toHaveBeenCalled();
});
