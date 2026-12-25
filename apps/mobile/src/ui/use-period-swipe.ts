import { useEffect, useLayoutEffect, useRef } from 'react';
import { useWindowDimensions } from 'react-native';
import {
  GestureStateManager,
  useNativeGesture,
  usePanGesture,
  type NativeGesture,
} from 'react-native-gesture-handler';
import {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

interface PeriodSwipeOptions {
  selectedKey: string | undefined;
  previous: string | undefined;
  next: string | undefined;
  enabled: boolean;
  /**
   * The gesture of the scroll view the swipe is in, when that has one of its own: the swipe is
   * decided before it scrolls. Without it, the scroll view takes the one returned here.
   */
  scrollGesture?: NativeGesture;
  onSelect: (key: string) => void;
}

/** A swipe that follows the finger and pages to the previous or next period. */
export function usePeriodSwipe({
  selectedKey,
  previous,
  next,
  enabled,
  scrollGesture: outerScrollGesture,
  onSelect,
}: PeriodSwipeOptions) {
  const { width } = useWindowDimensions();
  const ownScrollGesture = useNativeGesture();
  const scrollGesture = outerScrollGesture ?? ownScrollGesture;
  const offset = useSharedValue(0);
  // Where the finger went down, and on which pan: several views can have this swipe.
  const origin = useSharedValue({ handlerTag: 0, x: 0, y: 0 });
  const direction = useSharedValue<'pending' | 'horizontal' | 'none'>(
    'pending',
  );
  const available = useSharedValue({ previous: false, next: false });
  useEffect(() => {
    available.value = { previous: !!previous, next: !!next };
  }, [available, previous, next]);

  // The side the newly selected period slides in from, once it has rendered.
  const incoming = useRef(0);
  useLayoutEffect(() => {
    if (!incoming.current) return;
    cancelAnimation(offset);
    offset.value = incoming.current * width;
    offset.value = withTiming(0, { duration: 220 });
    incoming.current = 0;
  }, [offset, selectedKey, width]);

  /** Selects a period that slides in from `side`: -1 is the left, 1 the right. */
  function step(key: string, side: -1 | 1) {
    incoming.current = side;
    onSelect(key);
  }

  function release(projected: number) {
    const to = projected > 60 ? previous : projected < -60 ? next : undefined;
    if (!to) {
      offset.value = withTiming(0, { duration: 160 });
      return;
    }
    const side = projected > 0 ? 1 : -1;
    offset.value = withTiming(side * width, { duration: 140 }, (finished) => {
      if (finished) scheduleOnRN(step, to, side > 0 ? -1 : 1);
    });
  }

  /**
   * Whether the touch on the pan is one with this direction. It is none once another finger has
   * come down: on the same pan that ends the swipe, and on another the touch is that one's.
   */
  const goes = (handlerTag: number, way: 'pending' | 'horizontal') => {
    'worklet';
    return direction.value === way && origin.value.handlerTag === handlerTag;
  };

  const panConfig: NonNullable<Parameters<typeof usePanGesture>[0]> = {
    enabled,
    // Decide before the native scroll recognizer activates, and keep that
    // direction until release, as a category row does.
    manualActivation: true,
    block: scrollGesture,
    onTouchesDown: ({ handlerTag, changedTouches, numberOfTouches }) => {
      if (changedTouches.length === numberOfTouches) {
        const { absoluteX: x, absoluteY: y } = changedTouches[0];
        origin.value = { handlerTag, x, y };
        direction.value = 'pending';
      }
      if (numberOfTouches === 1) return;
      // A second finger ends the swipe, and the page goes back: the pan is now in the middle of the
      // two, and jumps as one of them goes. Only a pan that is not active yet can fail on iOS.
      if (goes(handlerTag, 'horizontal')) scheduleOnRN(release, 0);
      else if (goes(handlerTag, 'pending'))
        GestureStateManager.fail(handlerTag);
      direction.value = 'none';
    },
    onTouchesMove: (event) => {
      if (!goes(event.handlerTag, 'pending')) return;
      const touch = event.changedTouches[0];
      const dx = Math.abs(touch.absoluteX - origin.value.x);
      const dy = Math.abs(touch.absoluteY - origin.value.y);
      if (Math.max(dx, dy) <= 5) return;
      if (dx > dy) {
        direction.value = 'horizontal';
        GestureStateManager.activate(event.handlerTag);
      } else {
        direction.value = 'none';
        GestureStateManager.fail(event.handlerTag);
      }
    },
    onActivate: () => {
      cancelAnimation(offset);
    },
    // How far the finger is from where it went down, not the pan's translation, as in SwipeAction:
    // on a busy phone the pan starts late, and its translation missed most of a slow swipe, which
    // then changed no period.
    onUpdate: (event) => {
      if (!goes(event.handlerTag, 'horizontal')) return;
      const moved = event.absoluteX - origin.value.x;
      const open = moved > 0 ? available.value.previous : available.value.next;
      offset.value = moved * (open ? 1 : 0.2);
    },
    onDeactivate: (event) => {
      // Where the page would come to rest, so a short flick also pages.
      const projected =
        event.canceled || !goes(event.handlerTag, 'horizontal')
          ? 0
          : event.absoluteX - origin.value.x + event.velocityX * 0.15;
      scheduleOnRN(release, projected);
    },
  };
  const pan = usePanGesture(panConfig);

  const nameStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));
  const pageStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: offset.value }],
  }));

  return { pan, panConfig, scrollGesture, step, offset, nameStyle, pageStyle };
}
