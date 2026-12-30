import { act, renderHook } from '@testing-library/react-native';
import { DeviceEventEmitter } from 'react-native';
import { useReveal } from '../../src/ui/use-reveal';
import { at, eachTest, keyboardAt, setup } from './reveal-below-fixtures';

// A scroll view from y = 100 to the bottom of an 800-point window, 56 of it under the title and
// 34 above the bottom safe area: what is in sight is from 156 to 766.

jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 56,
}));

eachTest();

/** Where the sheet scrolls to for a view at `y`, `height` tall, from an offset of 200. */
async function scrolledFor(y: number, height: number, sheetTop = 0) {
  const { scroll, scrollTo } = setup();
  const { result } = await renderHook(() =>
    useReveal(scroll, { title: 56, bottom: 34, sheetTop }),
  );
  result.current.onScroll({
    nativeEvent: { contentOffset: { x: 0, y: 200 } },
  } as Parameters<typeof result.current.onScroll>[0]);
  result.current.reveal(at(y, height));
  await act(async () => {
    jest.advanceTimersByTime(250);
  });
  return scrollTo.mock.calls.map(([to]) => to.y);
}

test('a view in sight moves nothing', async () => {
  expect(await scrolledFor(156, 610)).toEqual([]);
});

test('a view above what is in sight is scrolled down to', async () => {
  expect(await scrolledFor(106, 80)).toEqual([200 - 50]);
});

test('a view that ends below what is in sight is scrolled up', async () => {
  expect(await scrolledFor(700, 80)).toEqual([200 + 14]);
});

test('a view higher than what is in sight shows its end, from either side', async () => {
  expect(await scrolledFor(200, 700)).toEqual([200 + 134]);
  expect(await scrolledFor(0, 700)).toEqual([200 - 66]);
});

test('the keyboard covers what is under it, as an iOS sheet counts from its own top', async () => {
  DeviceEventEmitter.emit('keyboardDidShow', keyboardAt(500));
  expect(await scrolledFor(400, 80)).toEqual([]);
  expect(await scrolledFor(400, 80, 62)).toEqual([200 + 42]);
});
