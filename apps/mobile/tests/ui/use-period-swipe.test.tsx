import { act, renderHook } from '@testing-library/react-native';
import { usePeriodSwipe } from '../../src/ui/use-period-swipe';

// What a swipe on the period does when the finger lets go, by the way the finger went from where
// it went down. On a busy phone the pan becomes active late, and its translation starts only
// there. No E2E flow shows this: whether the app is busy during a swipe is chance.

type Handler = 'onTouchesDown' | 'onActivate' | 'onUpdate' | 'onDeactivate';
let mockPan: Record<Handler, (event?: object) => void>;
jest.mock('react-native-gesture-handler', () => ({
  ...jest.requireActual<typeof import('react-native-gesture-handler')>(
    'react-native-gesture-handler',
  ),
  usePanGesture: (config: object) => {
    mockPan = config as typeof mockPan;
  },
  useNativeGesture: () => undefined,
}));

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

const DOWN = 200;

/**
 * Swipes sideways by `by` points, `late` of them before the pan becomes active, and lets go at
 * `velocityX`. Returns the periods it chose.
 */
async function swipe(
  by: number,
  { late = 0, velocityX = 0, canceled = false, isFirst = false } = {},
) {
  const onSelect = jest.fn();
  await renderHook(() =>
    usePeriodSwipe({
      selectedKey: 'November',
      previous: isFirst ? undefined : 'October',
      next: 'December',
      enabled: true,
      onSelect,
    }),
  );
  await act(async () => {
    const at = (moved: number) => ({
      absoluteX: DOWN + moved,
      translationX: moved - late,
    });
    mockPan.onTouchesDown({
      changedTouches: [{ absoluteX: DOWN, absoluteY: 100 }],
    });
    mockPan.onActivate(at(late));
    mockPan.onUpdate(at(by));
    mockPan.onDeactivate({ ...at(by), velocityX, canceled });
    await jest.advanceTimersByTimeAsync(1_000);
  });
  return onSelect.mock.calls.flat();
}

test('a slow swipe that the pan takes late changes the period', async () => {
  expect(await swipe(160, { late: 130 })).toEqual(['October']);
  expect(await swipe(-160, { late: -130 })).toEqual(['December']);
});

test('a slow swipe that the pan takes at once changes the period', async () => {
  expect(await swipe(160, { late: 6 })).toEqual(['October']);
  expect(await swipe(-160, { late: -6 })).toEqual(['December']);
});

test('a short slow drag changes nothing, whenever the pan takes it', async () => {
  expect(await swipe(50, { late: 6 })).toEqual([]);
  expect(await swipe(50, { late: 45 })).toEqual([]);
});

test('a short flick changes the period, and a swipe thrown back does not', async () => {
  expect(await swipe(30, { late: 6, velocityX: 600 })).toEqual(['October']);
  expect(await swipe(100, { late: 90, velocityX: -600 })).toEqual([]);
});

test('a swipe that is canceled, or towards no period, changes nothing', async () => {
  expect(await swipe(160, { late: 130, canceled: true })).toEqual([]);
  expect(await swipe(160, { late: 130, isFirst: true })).toEqual([]);
});
