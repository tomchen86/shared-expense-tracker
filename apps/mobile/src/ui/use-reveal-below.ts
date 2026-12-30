import { useEffect, useRef, type ComponentRef, type RefObject } from 'react';
import {
  Keyboard,
  Platform,
  useWindowDimensions,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { liquidGlass } from './form-presentation';
import { useInSheet } from './in-sheet';

type Measurable = ComponentRef<typeof View> | ComponentRef<typeof ScrollView>;

/**
 * Where a view is in the window, in an iOS sheet from the sheet's top, or undefined when it is not
 * on screen.
 */
const measure = (view: Measurable | null) =>
  new Promise<{ y: number; height: number } | undefined>((resolve) => {
    if (!view) resolve(undefined);
    else
      view.measureInWindow((_x, y, _width, height) => resolve({ y, height }));
  });

/** What appeared below `row` ends at `end`: at its top edge, or at its bottom edge. */
export interface Reveal {
  row: RefObject<ComponentRef<typeof View> | null>;
  end: RefObject<ComponentRef<typeof View> | null>;
  edge: 'top' | 'bottom';
}

/**
 * How long a reveal waits after the last layout it is told of: the rows that appeared, and an
 * iOS sheet growing to fit them (SHELL-66.3), settle first.
 */
export const SETTLE_MS = 250;

/**
 * The keyboard events a reveal measures by. On iOS they tell where the keyboard is moving to, so
 * one still closing is not measured; Android sends only the events after a move.
 */
const keyboardMoves =
  Platform.OS === 'ios'
    ? ({ show: 'keyboardWillShow', hide: 'keyboardWillHide' } as const)
    : ({ show: 'keyboardDidShow', hide: 'keyboardDidHide' } as const);

/**
 * Moves a form down to bring into view what a choice added below a row (LEDGER-400.2): once the
 * layout settles, it scrolls until the bottom of the new part reaches the bottom of what is
 * visible, no further, and never so far that the row leaves the top. What is visible is the scroll
 * view below the title row and above the home indicator and the keyboard. A sheet that still grows
 * to fit shows the new part without a scroll, so nothing moves.
 *
 * The scroll view takes `onScroll`, alongside the keyboard's, and `onLayout` and
 * `onScrollBeginDrag`; the row and the end of the new part call `onLayout` too, as they move.
 */
export function useRevealBelow(
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
) {
  const { height: windowHeight } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  // Under a transparent title the scroll view starts at the sheet's top, and the system insets
  // the content by the title's height, which is also where its offset starts.
  const titleOverlap = liquidGlass ? headerHeight : 0;
  // iOS measures a view in a sheet from the sheet's top, but the window's height and the keyboard
  // count from the window's. Only a sheet at full height, right below the status bar, has to
  // scroll: a shorter one shows all it holds.
  const inSheet = useInSheet();
  const sheetTop = Platform.OS === 'ios' && inSheet ? insets.top : 0;
  const measures = {
    windowHeight,
    bottom: insets.bottom,
    titleOverlap,
    sheetTop,
  };
  const geometry = useRef(measures);
  geometry.current = measures;
  const offset = useRef<number>(undefined);
  const pending = useRef<Reveal>(undefined);
  // The request being measured, until a drag cancels its move.
  const measuring = useRef<Reveal>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  // The keyboard's top in the window, or undefined when it is closed.
  const keyboardTop = useRef(
    Keyboard.isVisible() ? Keyboard.metrics()?.screenY : undefined,
  );
  useEffect(() => {
    // Whether the last keyboard heard of here is opening or open.
    let opening = false;
    const subscriptions = [
      Keyboard.addListener(keyboardMoves.show, (event) => {
        opening = true;
        keyboardTop.current = event.endCoordinates.screenY;
      }),
      Keyboard.addListener(keyboardMoves.hide, () => {
        opening = false;
        keyboardTop.current = undefined;
      }),
    ];
    // A keyboard that started to close before this form opened is told of only once it has
    // closed; one that closes after a newer keyboard started to open leaves that one's top.
    if (Platform.OS === 'ios')
      subscriptions.push(
        Keyboard.addListener('keyboardDidHide', () => {
          if (!opening) keyboardTop.current = undefined;
        }),
      );
    return () => subscriptions.forEach((subscription) => subscription.remove());
  }, []);

  async function revealNow() {
    const request = pending.current;
    pending.current = undefined;
    if (!request) return;
    measuring.current = request;
    const [frame, row, end] = await Promise.all([
      measure(scroll.current),
      measure(request.row.current),
      measure(request.end.current),
    ]);
    if (measuring.current !== request) return;
    measuring.current = undefined;
    if (!frame || !row || !end) return;
    const { windowHeight, bottom, titleOverlap, sheetTop } = geometry.current;
    const visibleTop = frame.y + titleOverlap;
    const visibleBottom = Math.min(
      frame.y + frame.height,
      windowHeight - bottom - sheetTop,
      (keyboardTop.current ?? Infinity) - sheetTop,
    );
    const endY = request.edge === 'top' ? end.y : end.y + end.height;
    const by = Math.min(endY - visibleBottom, row.y - visibleTop);
    if (by > 0)
      scroll.current?.scrollTo({
        y: (offset.current ?? -titleOverlap) + by,
      });
  }

  /** Waits for the layout to settle again before revealing what is pending. */
  function onLayout() {
    if (!pending.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => void revealNow(), SETTLE_MS);
  }

  return {
    /** Brings what appeared below `request.row` into view once the layout settles. */
    reveal(request: Reveal) {
      pending.current = request;
      onLayout();
    },
    onLayout,
    onScroll: ({
      nativeEvent: { contentOffset },
    }: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = contentOffset.y;
    },
    /** The user scrolls first: what they do wins. */
    onScrollBeginDrag: () => {
      pending.current = undefined;
      measuring.current = undefined;
      clearTimeout(timer.current);
    },
  };
}
