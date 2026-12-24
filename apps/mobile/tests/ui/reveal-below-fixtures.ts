import type { ComponentRef } from 'react';
import {
  DeviceEventEmitter,
  Dimensions,
  type ScrollView,
  type View,
} from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useRevealBelow } from '../../src/ui/use-reveal-below';

// What the tests of useRevealBelow share. Each test file mocks the title's height (56), the status
// bar (62), the home indicator (34), Liquid Glass and whether the form is in a sheet itself, since
// jest.mock applies to the file that calls it.

/** A view measured at `y`, `height` tall. */
export const at = (y: number, height: number) => ({
  current: {
    measureInWindow: (
      callback: (x: number, y: number, w: number, h: number) => void,
    ) => callback(0, y, 400, height),
  } as unknown as ComponentRef<typeof View>,
});

// A scroll view from y = 100 to `bottom`, the window's by default. Measured from the top of an
// 800-point window, its visible part ends above the 34-point home indicator, at 766.
export function setup(bottom = 800) {
  const scrollTo = jest.fn();
  const scroll = {
    current: {
      ...at(100, bottom - 100).current,
      scrollTo,
    } as unknown as ComponentRef<typeof ScrollView>,
  };
  return { scroll, scrollTo };
}

export const keyboardAt = (screenY: number) => ({
  endCoordinates: { screenX: 0, screenY, width: 400, height: 800 - screenY },
});

/** Reports the scroll offset, asks for a reveal, and lets the layout settle. */
export async function revealed(
  scroll: ReturnType<typeof setup>['scroll'],
  row: ReturnType<typeof at>,
  end: ReturnType<typeof at>,
  edge: 'top' | 'bottom' = 'bottom',
  offset = 200,
  before?: () => void,
) {
  const { result } = await renderHook(() => useRevealBelow(scroll));
  before?.();
  result.current.onScroll({
    nativeEvent: { contentOffset: { x: 0, y: offset } },
  } as Parameters<typeof result.current.onScroll>[0]);
  result.current.reveal({ row, end, edge });
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  return result;
}

/** Fake timers and an 800-point window for each test, and no keyboard after it. */
export function eachTest() {
  const windowSize = { width: 400, height: 800, scale: 2, fontScale: 1 };
  beforeEach(() => {
    jest.useFakeTimers();
    Dimensions.set({ window: windowSize, screen: windowSize });
  });
  afterEach(() => {
    // React Native's Keyboard keeps what it last heard; the next test starts with none.
    DeviceEventEmitter.emit('keyboardDidHide', keyboardAt(800));
    jest.useRealTimers();
    jest.restoreAllMocks();
  });
}
