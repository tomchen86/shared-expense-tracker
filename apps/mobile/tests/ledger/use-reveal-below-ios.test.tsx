import { act, renderHook } from '@testing-library/react-native';
import { DeviceEventEmitter } from 'react-native';
import { useRevealBelow } from '../../src/ui/use-reveal-below';
import {
  at,
  eachTest,
  keyboardAt,
  revealed,
  setup,
} from '../ui/reveal-below-fixtures';

// The expense form's reveal on iOS alone: the keyboard's will events and Liquid Glass are iOS's
// own, and every test under tests/ui/ also runs on Android.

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

beforeEach(() => {
  mockLiquidGlass = false;
});
eachTest();

/** A keyboard that has finished opening with its top at `screenY`; iOS tells as it starts. */
function keyboardOpen(screenY: number) {
  DeviceEventEmitter.emit('keyboardWillShow', keyboardAt(screenY));
  DeviceEventEmitter.emit('keyboardDidShow', keyboardAt(screenY));
}
/** The keyboard starts to close: iOS tells at once, while it is still on screen. */
const keyboardClosing = () =>
  DeviceEventEmitter.emit('keyboardWillHide', keyboardAt(800));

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
  result.current.reveal({ row: at(600, 50), end: at(900, 0), edge: 'bottom' });
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  expect(scrollTo).toHaveBeenCalledWith({ y: -56 + (900 - 766) });
});
