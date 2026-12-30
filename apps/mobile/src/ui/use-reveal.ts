import {
  createContext,
  useCallback,
  useEffect,
  useRef,
  type ComponentRef,
  type RefObject,
} from 'react';
import {
  Dimensions,
  Keyboard,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type ScrollView,
  type View,
} from 'react-native';
import { SETTLE_MS } from './use-reveal-below';

type ViewRef = RefObject<ComponentRef<typeof View> | null>;

/** Scrolls the sheet around what calls it until all of a view is in sight. */
export const RevealContext = createContext<(view: ViewRef) => void>(
  () => undefined,
);

/**
 * What RevealContext gives in a sheet that scrolls with `scroll`: up or down, no further than it
 * takes, and not at all when the view is in sight. A view higher than the room for it shows its
 * end. It waits for the layout to settle first, as useRevealBelow does.
 *
 * `title` is how much of the scroll view is under the title, `bottom` the safe area at the bottom
 * of the screen, and `sheetTop` where the views' measures start in the window: iOS counts them
 * from the sheet's top.
 */
export function useReveal(
  scroll: RefObject<ComponentRef<typeof ScrollView> | null>,
  covered: { title: number; bottom: number; sheetTop: number },
) {
  const geometry = useRef(covered);
  geometry.current = covered;
  const offset = useRef<number>(undefined);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);

  const reveal = useCallback(
    (view: ViewRef) => {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        scroll.current?.measureInWindow((_x, frameY, _width, frameHeight) => {
          view.current?.measureInWindow((_left, y, _wide, height) => {
            const { title, bottom, sheetTop } = geometry.current;
            const end = Math.min(
              frameY + frameHeight,
              (Keyboard.metrics()?.screenY ??
                Dimensions.get('window').height - bottom) - sheetTop,
            );
            const by = Math.max(
              y + height - end,
              Math.min(0, y - frameY - title),
            );
            if (by !== 0)
              scroll.current?.scrollTo({ y: (offset.current ?? -title) + by });
          });
        });
      }, SETTLE_MS);
    },
    [scroll],
  );
  return {
    reveal,
    onScroll: ({
      nativeEvent: { contentOffset },
    }: NativeSyntheticEvent<NativeScrollEvent>) => {
      offset.current = contentOffset.y;
    },
  };
}
