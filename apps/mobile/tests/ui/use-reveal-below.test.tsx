import type { ComponentRef } from 'react';
import type { View } from 'react-native';
import { act, renderHook } from '@testing-library/react-native';
import { useRevealBelow } from '../../src/ui/use-reveal-below';
import { at, eachTest, revealed, setup } from './reveal-below-fixtures';

// A form that is a page, as a link can open it on iOS too: it is measured from the window's top.
// The keyboard's events differ by platform: use-reveal-below-android.test.tsx, and on iOS, with
// Liquid Glass or in a sheet, tests/ledger/use-reveal-below-ios.test.tsx.

jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 56,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('../../src/ui/form-presentation', () => ({ liquidGlass: false }));

eachTest();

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
