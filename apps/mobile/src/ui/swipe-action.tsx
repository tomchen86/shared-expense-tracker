import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ComponentRef,
  type ReactNode,
  type Ref,
} from 'react';
import {
  Animated,
  FlatList,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
  type FlatListProps,
  type ScrollViewProps,
} from 'react-native';
import {
  GestureDetector,
  GestureHandlerRootView,
  GestureStateManager,
  State,
  useNativeGesture,
  usePanGesture,
  type NativeGesture,
} from 'react-native-gesture-handler';
import { useSharedValue, type SharedValue } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import { impactAsync, ImpactFeedbackStyle } from 'expo-haptics';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import { useThemeColors } from './theme';
import { movementOf, type Finger } from './fingers';
import { useCardRadius, useRowFill } from './grouped-section';
import { fontSizes } from './sizes';

/**
 * How a card, which has a caption under its action, and a row of a list, which has none, are
 * drawn. A card's corners are the card's own, which differ on iOS in a sheet and on a page.
 */
const CARD = { width: 72, gap: 8, circle: 44, icon: 20 };
const LIST_ROW = { width: 60, gap: 0, circle: 36, icon: 17 };

// Past this share of the row's width, letting go runs the action.
const FULL_SWIPE = 0.6;

const SwipeList = createContext<{
  scrollGesture: NativeGesture;
  openRows: Set<() => void>;
  backSwipe: boolean;
  touch: SharedValue<Touch>;
} | null>(null);

/** Where the fingers came down, on which row's pan, and the direction that they were seen to go in. */
interface Touch {
  handlerTag: number;
  fingers: Finger[];
  direction: 'pending' | 'horizontal' | 'none';
}

/**
 * What the SwipeAction rows of one list share: a row keeps a drag from the list, and the list
 * closes them as it scrolls. With backSwipe, on a pushed screen, iOS's full-screen back gesture
 * gets the drags to the right that a closed row has no use for. The list itself goes inside, as
 * a SwipeFlatList, with whatever else needs the list's scroll gesture around it.
 */
export function SwipeListScope({
  backSwipe = false,
  children,
}: {
  backSwipe?: boolean;
  children: ReactNode;
}) {
  const [openRows] = useState(() => new Set<() => void>());
  // ponytail: one touch per list, so a second finger on another row ends the swipe of the first,
  // and the other row's own begins; make it per row, which mounts slower, if that shows.
  const touch = useSharedValue<Touch>({
    handlerTag: 0,
    fingers: [],
    direction: 'pending',
  });
  const scrollGesture = useNativeGesture({
    // Otherwise Android stops scrolling when the finger leaves the list.
    shouldCancelWhenOutside: false,
    runOnJS: true,
    disableReanimated: true,
    // Not onScrollBeginDrag: Android sends that as soon as the scroll view would take the drag,
    // even when the row is about to keep it.
    onActivate: () => openRows.forEach((close) => close()),
  });
  return (
    <GestureHandlerRootView style={styles.list}>
      <SwipeList.Provider
        value={{
          scrollGesture,
          openRows,
          backSwipe: backSwipe && Platform.OS === 'ios',
          touch,
        }}
      >
        {children}
      </SwipeList.Provider>
    </GestureHandlerRootView>
  );
}

/** The scroll view for SwipeAction rows: a SwipeListScope around a scroll view. */
export function SwipeScrollView({
  backSwipe,
  ...props
}: ScrollViewProps & {
  backSwipe?: boolean;
  ref?: Ref<ComponentRef<typeof ScrollView>>;
}) {
  return (
    <SwipeListScope backSwipe={backSwipe}>
      <ListGesture>
        <ScrollView {...props} />
      </ListGesture>
    </SwipeListScope>
  );
}

/**
 * A list of SwipeAction rows that draws only the rows on and near the screen (LEDGER-118.2).
 * Goes inside a SwipeListScope.
 */
export function SwipeFlatList<Item>({
  listRef,
  ...props
}: FlatListProps<Item> & {
  /** The list itself, to scroll it from code. */
  listRef?: Ref<FlatList<Item>>;
}) {
  return (
    <ListGesture>
      <FlatList ref={listRef} {...props} />
    </ListGesture>
  );
}

function ListGesture({ children }: { children: ReactNode }) {
  return (
    <GestureDetector gesture={useListScrollGesture()}>
      {children}
    </GestureDetector>
  );
}

/**
 * The scroll gesture of the surrounding SwipeListScope, for a sideways drag in the list that has
 * to be decided before the list scrolls.
 */
export function useListScrollGesture() {
  return useContext(SwipeList)!.scrollGesture;
}

/**
 * Props for a view inside which a sideways drag presses nothing: the view takes the touch once
 * it moves sideways, so a button under it does not count a drag that ends on it as a press.
 */
export function useSidewaysDragIsNoPress() {
  return useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gesture) =>
          Math.abs(gesture.dx) > 10 &&
          Math.abs(gesture.dx) > Math.abs(gesture.dy),
      }).panHandlers,
    [],
  );
}

/** Closes the rows of the surrounding SwipeListScope that show their action. */
export function useCloseSwipeRows() {
  const { openRows } = useContext(SwipeList)!;
  return () => openRows.forEach((close) => close());
}

export function SwipeAction({
  children,
  caption,
  icon,
  accessibilityLabel,
  disabled = false,
  staysInList = false,
  onPress,
}: {
  children: ReactNode;
  /** The text under the action's circle. A row without one is drawn as a row of a list. */
  caption?: string;
  icon: SymbolViewProps['name'];
  accessibilityLabel?: string;
  /** The row moves nothing, and a sideways drag on it stays a drag. */
  disabled?: boolean;
  /** The row is still there after its action, so it closes then, as opposed to leaving the list. */
  staysInList?: boolean;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const { scrollGesture, openRows, backSwipe, touch } = useContext(SwipeList)!;
  const metrics = caption ? CARD : LIST_ROW;
  const cardRadius = useCardRadius();
  const rowFill = useRowFill();
  const radius = caption ? cardRadius : 0;
  const openOffset = -(metrics.width + metrics.gap);
  const [translation] = useState(() => new Animated.Value(0));
  // The space the row has moved out of, the only place the action shows (SHELL-75.2): otherwise a
  // short swipe shows it outside the row's rounded corner.
  const [uncoveredWidth] = useState(() => Animated.multiply(translation, -1));
  // 0 at rest, 1 once a full swipe would run the action.
  const [armedProgress] = useState(() => new Animated.Value(0));
  const offset = useRef(0);
  const rowWidth = useRef(0);
  const armed = useRef(false);
  const comeBackTimer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(comeBackTimer.current), []);
  const latestPress = useRef(onPress);
  useLayoutEffect(() => {
    latestPress.current = onPress;
  });
  // The action is only there once the row moves, since a long list has many rows that never do.
  const [revealed, setRevealed] = useState(false);
  const [open, setOpen] = useState(false);

  const setArmed = useCallback(
    (next: boolean) => {
      if (armed.current === next) return;
      armed.current = next;
      if (next)
        void impactAsync(ImpactFeedbackStyle.Medium).catch(() => undefined);
      Animated.timing(armedProgress, {
        toValue: next ? 1 : 0,
        duration: 140,
        useNativeDriver: false,
      }).start();
    },
    [armedProgress],
  );
  const finish = useCallback(
    (next: number) => {
      setArmed(false);
      offset.current = next;
      setOpen(next !== 0);
      Animated.spring(translation, {
        toValue: next,
        useNativeDriver: false,
        overshootClamping: true,
      }).start(({ finished }) => {
        if (finished && next === 0) setRevealed(false);
      });
    },
    [setArmed, translation],
  );
  const runAction = useCallback(() => {
    Animated.timing(translation, {
      toValue: -rowWidth.current,
      duration: 160,
      useNativeDriver: false,
    }).start(() => {
      latestPress.current();
      if (staysInList) finish(0);
      // ponytail: the row normally leaves the list once the action is saved; if it stays (a failed
      // save), it comes back after this pause. Have onPress report the save if the pause shows.
      else comeBackTimer.current = setTimeout(() => finish(0), 800);
    });
  }, [finish, staysInList, translation]);
  const follow = useCallback(
    (moved: number) => {
      if (disabled) return;
      const next = Math.max(
        -rowWidth.current,
        Math.min(0, offset.current + moved),
      );
      translation.setValue(next);
      setArmed(next < -rowWidth.current * FULL_SWIPE);
    },
    [disabled, setArmed, translation],
  );
  const release = useCallback(
    (canceled: boolean, velocityX: number, moved: number) => {
      if (disabled) return;
      if (!canceled && armed.current) {
        runAction();
        return;
      }
      finish(
        canceled
          ? offset.current
          : velocityX > 500
            ? 0
            : offset.current + moved < openOffset / 2 || velocityX < -500
              ? openOffset
              : 0,
      );
    },
    [disabled, finish, openOffset, runAction],
  );
  const leavesRightDrag = backSwipe && !open;
  // The pan taking the drag does not always end the press under it on iOS: now and then a sheet
  // opens without the recognizer that gesture-handler cancels presses with, and then a full swipe
  // on a row also pressed it. Not on Android, where taking the drag here can cancel the pan.
  const dragIsNoPress = useSidewaysDragIsNoPress();
  /**
   * Whether the touch on the row's pan is one with this direction. It is none once another finger
   * has joined a swipe; one on another row has the touch to itself.
   */
  const goes = (handlerTag: number, way: 'pending' | 'horizontal') => {
    'worklet';
    return (
      touch.value.direction === way && touch.value.handlerTag === handlerTag
    );
  };
  const pan = usePanGesture({
    // Decide on the UI thread, before the native scroll recognizer takes the drag, and keep that
    // direction until release. From JavaScript, a quick drag can end before the answer arrives and
    // count as a tap. The row itself follows from JavaScript, since animated styles on every row
    // take a long list half as long again to mount.
    manualActivation: true,
    block: scrollGesture,
    onTouchesDown: ({ handlerTag, changedTouches, allTouches }) => {
      if (
        changedTouches.length === allTouches.length ||
        goes(handlerTag, 'pending')
      ) {
        touch.value = { handlerTag, fingers: allTouches, direction: 'pending' };
      } else if (goes(handlerTag, 'horizontal')) {
        // A second finger ends the swipe, and the row goes back: the pan is now in the middle of
        // the two, and jumps as one of them goes.
        touch.value = { ...touch.value, direction: 'none' };
        scheduleOnRN(release, true, 0, 0);
      }
    },
    onTouchesMove: ({ handlerTag, state, allTouches }) => {
      if (!goes(handlerTag, 'pending')) {
        // A finger on another row has the touch. While this pan is undecided, the list waits for it
        // and does not scroll.
        if (touch.value.handlerTag !== handlerTag && state !== State.ACTIVE)
          GestureStateManager.fail(handlerTag);
        return;
      }
      const { fingers } = touch.value;
      const movement = movementOf(fingers, allTouches);
      if (!movement) return;
      const isSwipe =
        movement === 'swipe' &&
        !(leavesRightDrag && allTouches[0].absoluteX > fingers[0].absoluteX);
      touch.value = {
        ...touch.value,
        direction: isSwipe ? 'horizontal' : 'none',
      };
      if (isSwipe || movement === 'pinch')
        GestureStateManager.activate(handlerTag);
      else GestureStateManager.fail(handlerTag);
    },
    onActivate: () => {
      scheduleOnRN(setRevealed, !disabled);
    },
    // How far the finger is from where it went down, not the pan's translation: on a busy phone
    // the pan starts late, and its translation missed half of a quick drag, so a card stayed open.
    onUpdate: (event) => {
      if (goes(event.handlerTag, 'horizontal'))
        scheduleOnRN(
          follow,
          event.absoluteX - touch.value.fingers[0].absoluteX,
        );
    },
    onDeactivate: (event) => {
      scheduleOnRN(
        release,
        event.canceled || !goes(event.handlerTag, 'horizontal'),
        event.velocityX,
        event.absoluteX - touch.value.fingers[0].absoluteX,
      );
    },
  });
  useEffect(() => {
    if (!open) return;
    const close = () => finish(0);
    openRows.add(close);
    return () => {
      openRows.delete(close);
    };
  }, [open, openRows, finish]);

  return (
    <GestureDetector gesture={pan}>
      <View
        onLayout={(event) => {
          rowWidth.current = event.nativeEvent.layout.width;
        }}
        style={[styles.container, { borderRadius: radius }]}
        {...(Platform.OS === 'ios' && dragIsNoPress)}
      >
        {revealed && (
          <Animated.View
            pointerEvents="box-none"
            style={[styles.uncovered, { width: uncoveredWidth }]}
          >
            <ActionButton
              metrics={metrics}
              caption={caption}
              icon={icon}
              accessibilityLabel={accessibilityLabel}
              enabled={!disabled && open}
              shown={open}
              translation={translation}
              armedProgress={armedProgress}
              onPress={() => {
                if (staysInList) finish(0);
                onPress();
              }}
            />
          </Animated.View>
        )}
        <Animated.View
          style={[
            styles.row,
            {
              borderRadius: radius,
              backgroundColor: caption ? colors.background : rowFill,
              transform: [{ translateX: translation }],
            },
          ]}
        >
          {children}
        </Animated.View>
      </View>
    </GestureDetector>
  );
}

/**
 * What a row reveals: a red circle with a white symbol, over its caption. Once a full swipe would
 * run the action, the circle becomes a capsule that follows the row's edge, growing to the left past
 * this button. The button itself is only the revealed part, since its middle is where a screen
 * reader presses.
 */
function ActionButton({
  metrics,
  caption,
  icon,
  accessibilityLabel,
  enabled,
  shown,
  translation,
  armedProgress,
  onPress,
}: {
  metrics: typeof CARD;
  caption?: string;
  icon: SymbolViewProps['name'];
  accessibilityLabel?: string;
  enabled: boolean;
  shown: boolean;
  translation: Animated.Value;
  armedProgress: Animated.Value;
  onPress: () => void;
}) {
  const colors = useThemeColors();
  const { width, gap, circle, icon: iconSize } = metrics;
  const [pillWidth] = useState(() =>
    Animated.add(
      circle,
      Animated.multiply(
        armedProgress,
        Animated.add(Animated.multiply(translation, -1), -(width + gap)),
      ),
    ),
  );
  const [captionOpacity] = useState(() =>
    armedProgress.interpolate({ inputRange: [0, 1], outputRange: [1, 0] }),
  );
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      onPress={onPress}
      style={[styles.action, { width }]}
    >
      {({ pressed }) => (
        <>
          <Animated.View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.pill,
              {
                width: pillWidth,
                height: circle,
                marginRight: (width - circle) / 2,
                paddingLeft: (circle - iconSize) / 2,
                borderRadius: circle / 2,
                backgroundColor: colors.error,
              },
              pressed && styles.pressed,
            ]}
          >
            {/* eslint-disable-next-line no-restricted-syntax -- white on the destructive fill, as iOS draws a swipe action (ADR-0054). */}
            <SymbolView name={icon} size={iconSize} tintColor="#FFFFFF" />
          </Animated.View>
          {caption && (
            <Animated.Text
              numberOfLines={1}
              style={[
                styles.caption,
                { width, color: colors.textMuted, opacity: captionOpacity },
              ]}
            >
              {caption}
            </Animated.Text>
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  container: { overflow: 'hidden', borderCurve: 'continuous' },
  // The row matches the card's shape, so no square corner shows behind it.
  row: { borderCurve: 'continuous' },
  uncovered: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    overflow: 'hidden',
  },
  action: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
    alignItems: 'flex-end',
    gap: 4,
  },
  pill: { justifyContent: 'center', alignItems: 'flex-start' },
  pressed: { opacity: 0.6 },
  caption: { fontSize: fontSizes.caption1, textAlign: 'center' },
});
