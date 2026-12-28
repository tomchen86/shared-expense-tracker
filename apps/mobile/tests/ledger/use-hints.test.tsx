import { act, renderHook } from '@testing-library/react-native';
import { useHints, type ScreenHint } from '../../src/ledger/use-hints';
import type { Hint } from '../../src/shell';

// What the acceptance tests cannot hold back: a read that takes longer than a screen to come to rest.

const mockShown: Partial<Record<Hint, boolean>> = {};

jest.mock('../../src/shell', () => ({
  useHintsShown: () => ({ shown: mockShown, save: async () => {} }),
}));
jest.mock('../../src/ui/in-front', () => ({ useInFront: () => true }));

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('a hint waits for the one before it until that is known not to be due', async () => {
  const { result, rerender } = await renderHook(
    (isDue: ScreenHint['isDue']) =>
      useHints([
        { name: 'firstExpense', isDue },
        { name: 'add', isDue: true },
      ]),
    { initialProps: undefined },
  );
  await act(async () => jest.advanceTimersByTime(60_000));
  expect(result.current).toBeUndefined();

  await rerender(false);
  expect(result.current).toMatchObject({ name: 'add', hint: { shows: true } });
  await rerender(true);
  expect(result.current).toMatchObject({
    name: 'firstExpense',
    hint: { shows: true },
  });
});
