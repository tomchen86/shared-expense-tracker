import type { ComponentRef } from 'react';
import { Dimensions, Keyboard, type ScrollView, type View } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useRevealBelow } from '../../src/ui/use-reveal-below';

jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 56,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('../../src/ui/form-presentation', () => ({ liquidGlass: false }));

/** A view at `y` in the window, `height` tall. */
const at = (y: number, height: number) => ({
  current: {
    measureInWindow: (
      callback: (x: number, y: number, w: number, h: number) => void,
    ) => callback(0, y, 400, height),
  } as unknown as ComponentRef<typeof View>,
});

// A scroll view from y = 100 to the bottom of an 800-point window, whose visible part ends above
// the 34-point home indicator, at 766.
function setup(keyboardTop?: number) {
  const scrollTo = jest.fn();
  const scroll = {
    current: {
      ...at(100, 700).current,
      scrollTo,
    } as unknown as ComponentRef<typeof ScrollView>,
  };
  jest.spyOn(Keyboard, 'isVisible').mockReturnValue(keyboardTop !== undefined);
  jest
    .spyOn(Keyboard, 'metrics')
    .mockReturnValue(
      keyboardTop === undefined
        ? undefined
        : { screenX: 0, screenY: keyboardTop, width: 400, height: 300 },
    );
  return { scroll, scrollTo };
}

async function revealed(
  scroll: ReturnType<typeof setup>['scroll'],
  row: ReturnType<typeof at>,
  end: ReturnType<typeof at>,
  edge: 'top' | 'bottom' = 'bottom',
  offset = 200,
) {
  const { result } = await renderHook(() => useRevealBelow(scroll));
  result.current.onScroll({
    nativeEvent: { contentOffset: { x: 0, y: offset } },
  } as Parameters<typeof result.current.onScroll>[0]);
  result.current.reveal({ row, end, edge });
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  return result;
}

const windowSize = { width: 400, height: 800, scale: 2, fontScale: 1 };
beforeEach(() => {
  jest.useFakeTimers();
  Dimensions.set({ window: windowSize, screen: windowSize });
});

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('scrolls the bottom of what appeared to the bottom of what is visible, and no further', async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(600, 50), at(900, 0));
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (900 - 766) });
});

test('never scrolls the row above the top of what is visible', async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(300, 50), at(1500, 0));
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (300 - 100) });
});

test('does not move when what appeared is already visible', async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(300, 50), at(700, 0));
  expect(scrollTo).not.toHaveBeenCalled();
});

test('reveals above the keyboard', async () => {
  const { scroll, scrollTo } = setup(500);
  await revealed(scroll, at(300, 50), at(640, 0));
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (640 - 500) });
});

test("stops at the top edge of the row after what appeared, for a payer's fields", async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(600, 50), at(800, 50), 'top');
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (800 - 766) });
});

test('waits for the layout to settle, and does nothing once the user scrolls first', async () => {
  const { scroll, scrollTo } = setup();
  const { result } = await renderHook(() => useRevealBelow(scroll));
  result.current.reveal({ row: at(600, 50), end: at(900, 0), edge: 'bottom' });
  await act(async () => {
    jest.advanceTimersByTime(200);
  });
  result.current.onLayout();
  await act(async () => {
    jest.advanceTimersByTime(200);
  });
  expect(scrollTo).not.toHaveBeenCalled();
  result.current.onScrollBeginDrag();
  await act(async () => {
    jest.advanceTimersByTime(500);
  });
  expect(scrollTo).not.toHaveBeenCalled();
});
