import { act, renderHook } from '@testing-library/react-native';
import { usePeriodSwipe } from '../../src/ui/use-period-swipe';
import { fingersOn, resetPans } from './pan-fingers';

// What a swipe on the period does when the finger lets go, by the way the finger went from where
// it went down. On a busy phone the pan becomes active late, and its translation starts only
// there. No E2E flow shows this: whether the app is busy during a swipe is chance.

jest.mock('react-native-gesture-handler', () =>
  jest
    .requireActual<typeof import('./pan-fingers')>('./pan-fingers')
    .gestureHandlerWithFingers(),
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

/** The swipe of a period between two others, or of the first one, and the periods it chooses. */
async function swipeable({ isFirst = false } = {}) {
  resetPans();
  const chosen: string[] = [];
  const { result } = await renderHook(() =>
    usePeriodSwipe({
      selectedKey: 'November',
      previous: isFirst ? undefined : 'October',
      next: 'December',
      enabled: true,
      onSelect: (key) => chosen.push(key),
    }),
  );
  return { chosen, offset: () => result.current.offset.value };
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(1_000));

/**
 * One finger goes sideways by `by` points, `late` of them before the app sees it move, and lets go
 * at `velocityX`. Returns the periods that this chose.
 */
async function swipe(
  by: number,
  { late = 0, velocityX = 0, canceled = false, isFirst = false } = {},
) {
  const { chosen } = await swipeable({ isFirst });
  await act(async () => {
    const finger = fingersOn();
    finger.down({ x: 200, y: 100 });
    finger.move([{ x: 200 + late, y: 100 }], 1);
    finger.move([{ x: 200 + by, y: 100 }]);
    if (canceled) finger.cancel();
    else finger.up(0, velocityX);
  });
  await settle();
  return chosen;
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

test('the page goes as far as the finger, and a fifth of it towards no period', async () => {
  for (const [isFirst, by, expected] of [
    [false, 90, 90],
    [false, -90, -90],
    [true, 90, 18],
  ] as const) {
    const { offset } = await swipeable({ isFirst });
    await act(async () => {
      const finger = fingersOn();
      finger.down({ x: 200, y: 100 });
      finger.move([{ x: 200 + by / 2, y: 100 }], 1);
      finger.move([{ x: 200 + by, y: 100 }]);
    });
    expect(offset()).toBeCloseTo(expected);
  }
});

describe('with a second finger', () => {
  // The first finger is at the left, the second one lands 200 points to its right.
  const first = { x: 90, y: 300 };
  const second = { x: 290, y: 300 };

  test.each([
    ['a pinch', 'takes', { x: 140, y: 300 }, { x: 240, y: 300 }],
    ['a swipe with both', 'takes', { x: 250, y: 300 }, { x: 450, y: 300 }],
    ['a swipe beside one that rests', 'takes', undefined, { x: 150, y: 300 }],
    ['a scroll down', 'leaves', { x: 90, y: 450 }, { x: 290, y: 450 }],
  ])('%s changes nothing, and %s the touch', async (_, touch, one, other) => {
    for (const lifts of [0, 1]) {
      const { chosen, offset } = await swipeable();
      await act(async () => {
        const fingers = fingersOn();
        fingers.down(first);
        fingers.down(second);
        fingers.move([one, other]);
        expect(fingers.hasTaken()).toBe(touch === 'takes');
        expect(fingers.hasGivenUp()).toBe(touch === 'leaves');
        expect(offset()).toBe(0);
        fingers.up(lifts);
        fingers.up();
      });
      await settle();
      expect(chosen).toEqual([]);
      expect(offset()).toBe(0);
    }
  });

  test('two that come down in one moment change nothing, also after a swipe', async () => {
    const { chosen } = await swipeable();
    await act(async () => {
      const finger = fingersOn();
      finger.down(first);
      finger.move([{ x: 130, y: 300 }]);
      finger.up();
    });
    await settle();
    await act(async () => {
      const fingers = fingersOn();
      fingers.down(first, second);
      fingers.move([undefined, { x: 100, y: 300 }]);
      fingers.up();
      fingers.up();
    });
    await settle();
    expect(chosen).toEqual([]);
  });

  test('a swipe that it joins ends: the page goes back before any of them lifts', async () => {
    const { chosen, offset } = await swipeable();
    const fingers = fingersOn();
    await act(async () => {
      fingers.down(first);
      fingers.move([{ x: 250, y: 300 }]);
    });
    expect(offset()).toBeCloseTo(160);

    await act(async () => fingers.down({ x: 300, y: 300 }));
    await settle();
    expect(offset()).toBe(0);

    await act(async () => {
      fingers.move([undefined, { x: 20, y: 300 }]);
      expect(offset()).toBe(0);
      fingers.up(1);
      fingers.move([{ x: 330, y: 300 }]);
      fingers.up();
    });
    await settle();
    expect(chosen).toEqual([]);
    expect(offset()).toBe(0);
  });

  /** Two views with the same swipe, as a page's header and its list, and the periods it chooses. */
  async function twoViews() {
    resetPans();
    const chosen: string[] = [];
    await renderHook(() => {
      const { panConfig } = usePeriodSwipe({
        selectedKey: 'November',
        previous: 'October',
        next: 'December',
        enabled: true,
        onSelect: (key) => chosen.push(key),
      });
      jest
        .requireMock<typeof import('react-native-gesture-handler')>(
          'react-native-gesture-handler',
        )
        .usePanGesture(panConfig);
    });
    return { chosen, finger: fingersOn(0), other: fingersOn(1) };
  }

  test('one on each of two views with the same swipe leaves the page a scroll', async () => {
    const { finger, other } = await twoViews();
    await act(async () => {
      finger.down(first);
      other.down({ x: 300, y: 500 });
      finger.move([{ x: 90, y: 150 }]);
      other.move([{ x: 300, y: 350 }]);
    });
    // The page waits for both pans before it scrolls.
    expect(finger.hasGivenUp()).toBe(true);
    expect(other.hasGivenUp()).toBe(true);
  });

  test('one that comes down on another view with the same swipe ends it, and has its own', async () => {
    const { chosen, finger, other } = await twoViews();
    await act(async () => {
      finger.down(first);
      finger.move([{ x: 110, y: 300 }]);
      other.down({ x: 300, y: 500 });
      finger.move([{ x: 120, y: 300 }]);
      finger.up();
    });
    await settle();
    expect(chosen).toEqual([]);

    await act(async () => {
      other.move([{ x: 200, y: 500 }]);
      other.up();
    });
    await settle();
    expect(chosen).toEqual(['December']);
  });
});
