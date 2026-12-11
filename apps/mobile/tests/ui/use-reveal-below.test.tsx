import type { ComponentRef } from 'react';
import {
  DeviceEventEmitter,
  Dimensions,
  Platform,
  type ScrollView,
  type View,
} from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useRevealBelow } from '../../src/ui/use-reveal-below';

jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 56,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));
let mockLiquidGlass = false;
jest.mock('../../src/ui/form-presentation', () => ({
  get liquidGlass() {
    return mockLiquidGlass;
  },
}));

const ios = Platform.OS === 'ios';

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
function setup() {
  const scrollTo = jest.fn();
  const scroll = {
    current: {
      ...at(100, 700).current,
      scrollTo,
    } as unknown as ComponentRef<typeof ScrollView>,
  };
  return { scroll, scrollTo };
}

const keyboardAt = (screenY: number) => ({
  endCoordinates: { screenX: 0, screenY, width: 400, height: 800 - screenY },
});
/** A keyboard that has finished opening with its top at `screenY`; iOS tells as it starts. */
function keyboardOpen(screenY: number) {
  if (ios) DeviceEventEmitter.emit('keyboardWillShow', keyboardAt(screenY));
  DeviceEventEmitter.emit('keyboardDidShow', keyboardAt(screenY));
}
/** The keyboard starts to close: iOS tells at once, while it is still on screen. */
const keyboardClosing = () =>
  DeviceEventEmitter.emit(
    ios ? 'keyboardWillHide' : 'keyboardDidHide',
    keyboardAt(800),
  );

async function revealed(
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

const windowSize = { width: 400, height: 800, scale: 2, fontScale: 1 };
beforeEach(() => {
  mockLiquidGlass = false;
  jest.useFakeTimers();
  Dimensions.set({ window: windowSize, screen: windowSize });
});

afterEach(() => {
  // React Native's Keyboard keeps what it last heard; the next test starts with none.
  DeviceEventEmitter.emit('keyboardDidHide', keyboardAt(800));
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
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(300, 50), at(640, 0), 'bottom', 200, () =>
    keyboardOpen(500),
  );
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (640 - 500) });
});

test('measures against where a closing keyboard is going, not where it still is', async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(300, 50), at(800, 0), 'bottom', 200, () => {
    keyboardOpen(500);
    keyboardClosing();
  });
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (800 - 766) });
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

test('a drag while the views are measured cancels that move, and the next reveal moves again', async () => {
  const { scroll, scrollTo } = setup();
  const { result } = await renderHook(() => useRevealBelow(scroll));
  result.current.onScroll({
    nativeEvent: { contentOffset: { x: 0, y: 200 } },
  } as Parameters<typeof result.current.onScroll>[0]);
  // Views that tell where they are only when answered.
  const answers: (() => void)[] = [];
  const later = (y: number, height: number) => ({
    current: {
      measureInWindow: (
        callback: (x: number, y: number, w: number, h: number) => void,
      ) => answers.push(() => callback(0, y, 400, height)),
    } as unknown as ComponentRef<typeof View>,
  });
  result.current.reveal({
    row: later(600, 50),
    end: later(900, 0),
    edge: 'bottom',
  });
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  expect(answers).toHaveLength(2);
  result.current.onScrollBeginDrag();
  await act(async () => {
    answers.forEach((answer) => answer());
  });
  expect(scrollTo).not.toHaveBeenCalled();

  result.current.reveal({ row: at(600, 50), end: at(900, 0), edge: 'bottom' });
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (900 - 766) });
});

// Liquid Glass and the keyboard's will events are iOS's own.
(ios ? describe : describe.skip)('on iOS', () => {
  test('under a transparent title, never scrolls the row above the title', async () => {
    mockLiquidGlass = true;
    const { scroll, scrollTo } = setup();
    await revealed(scroll, at(300, 50), at(1500, 0));
    expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (300 - (100 + 56)) });
  });

  test('under a transparent title, starts from the title’s inset before any offset is reported', async () => {
    mockLiquidGlass = true;
    const { scroll, scrollTo } = setup();
    const { result } = await renderHook(() => useRevealBelow(scroll));
    result.current.reveal({
      row: at(600, 50),
      end: at(900, 0),
      edge: 'bottom',
    });
    await act(async () => {
      jest.advanceTimersByTime(250);
    });
    expect(scrollTo).toHaveBeenCalledWith({ y: -56 + (900 - 766) });
  });

  test('measures against no keyboard once one that started to close before the form opened has closed', async () => {
    const { scroll, scrollTo } = setup();
    keyboardOpen(500);
    keyboardClosing();
    await revealed(scroll, at(300, 50), at(800, 0), 'bottom', 200, () =>
      DeviceEventEmitter.emit('keyboardDidHide', keyboardAt(800)),
    );
    expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (800 - 766) });
  });

  test('a keyboard that finishes closing after a newer one started to open leaves the newer one’s top', async () => {
    const { scroll, scrollTo } = setup();
    await revealed(scroll, at(300, 50), at(640, 0), 'bottom', 200, () => {
      keyboardOpen(450);
      keyboardClosing();
      DeviceEventEmitter.emit('keyboardWillShow', keyboardAt(500));
      DeviceEventEmitter.emit('keyboardDidHide', keyboardAt(800));
    });
    expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (640 - 500) });
  });
});
