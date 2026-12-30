import {
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ComponentProps,
  type ComponentRef,
} from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  ScreenStack,
  ScreenStackItem,
  type HeaderBarButtonItem,
} from 'react-native-screens';
import { formScrollInsetAdjustment, liquidGlass } from './form-presentation';
import type { HeaderAction } from './header-actions';
import { useCoversScreens } from './in-front';
import type { SheetProps } from './sheet';
import { SheetLookProvider, useKeyboardFillsSheet } from './sheet-look';
import { SwipeScrollView } from './swipe-action';
import { useThemeColors } from './theme';
import { RevealContext, useReveal } from './use-reveal';

type SheetItemProps = ComponentProps<typeof ScreenStackItem> & {
  headerHeight: number;
  measureDetent?: boolean;
  fullHeight?: boolean;
  swipeRows?: boolean;
};

function SheetItem(props: SheetItemProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [contentHeight, setContentHeight] = useState(0);
  const availableHeight = height - insets.top;
  const requiredHeight = contentHeight + props.headerHeight + insets.bottom;
  // Content taller than the available height opens the sheet at full height; the keyboard can
  // push it there too. A sheet held at full height is there whatever it holds, and so opaque
  // from its first frame (LEDGER-420.1, SHELL-67.5).
  const pushed = useKeyboardFillsSheet(contentHeight > 0 ? requiredHeight : 0);
  const full =
    !!props.fullHeight ||
    (contentHeight > 0 && requiredHeight >= availableHeight) ||
    pushed;
  return (
    <SheetLookProvider full={full}>
      <SheetScreen
        {...props}
        contentHeight={contentHeight}
        onContentHeight={setContentHeight}
      />
    </SheetLookProvider>
  );
}

function SheetScreen({
  children,
  headerHeight,
  measureDetent,
  fullHeight,
  swipeRows,
  contentHeight,
  onContentHeight,
  ...screen
}: SheetItemProps & {
  contentHeight: number;
  onContentHeight: (height: number) => void;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const colors = useThemeColors();
  const availableHeight = height - insets.top;
  const requiredHeight = contentHeight + headerHeight + insets.bottom;
  // RNS sizes a modal's native scroll view to the sheet. Where the content stops under the title
  // row, the scroll view's origin stays below the header, so it runs past the sheet's visible
  // bottom by the header's height; under a transparent title it starts at the sheet's top. When
  // the sheet is shorter than its content, reserve the bottom safe area and that overrun where
  // there is one, so the last row can scroll above them.
  const scrollEndSpace =
    requiredHeight > availableHeight
      ? insets.bottom + (liquidGlass ? 0 : headerHeight)
      : 0;
  const Scroll = swipeRows ? SwipeScrollView : ScrollView;
  // Swipe rows put the list's gesture around the scroll view, where RNS does not always find it to
  // size it (#363). So it gets the sheet's height here, with the title's height in it where the
  // content runs under the title.
  const titleSpace = liquidGlass ? headerHeight : 0;
  const ownHeight =
    swipeRows && contentHeight > 0
      ? Math.min(
          contentHeight + titleSpace + scrollEndSpace,
          availableHeight - headerHeight + titleSpace,
        )
      : undefined;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Only a sheet at full height, right below the status bar, has anything to scroll.
  const { reveal, onScroll } = useReveal(scroll, {
    title: titleSpace,
    bottom: insets.bottom,
    sheetTop: insets.top,
  });
  return (
    <ScreenStackItem
      {...screen}
      scrollEdgeEffects={{
        top: 'soft',
        bottom: 'automatic',
        left: 'automatic',
        right: 'automatic',
      }}
      // Transparent on a glass sheet, so the system's glass shows from the title down; RNS draws a
      // form sheet's content colour over the whole sheet.
      contentStyle={{ backgroundColor: colors.background }}
      headerConfig={{
        ...screen.headerConfig,
        titleColor: colors.text,
        backgroundColor: 'transparent',
        hideShadow: true,
        translucent: liquidGlass,
      }}
      // Invite can replace its one-line placeholder during presentation. Send
      // each measured height to UIKit even if the first fit is already in use.
      // One detent, the full available height, from the first frame: nothing the sheet
      // lists later changes its height (LEDGER-420.1).
      sheetAllowedDetents={
        fullHeight
          ? [1]
          : measureDetent &&
              contentHeight > 0 &&
              headerHeight > 0 &&
              availableHeight > 0
            ? [Math.min(1, requiredHeight / availableHeight)]
            : 'fitToContents'
      }
    >
      <Scroll
        ref={scroll}
        onScroll={onScroll}
        scrollEventThrottle={16}
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior={formScrollInsetAdjustment}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0, height: ownHeight }}
        contentContainerStyle={{ paddingBottom: scrollEndSpace }}
      >
        <View
          style={styles.content}
          onLayout={({ nativeEvent }) =>
            onContentHeight(nativeEvent.layout.height)
          }
        >
          <RevealContext value={reveal}>{children}</RevealContext>
        </View>
      </Scroll>
      {/* The content runs under the title (SHELL-67.5): see TitleSpace in form-presentation. */}
      {liquidGlass && ownHeight === undefined && (
        <View style={{ height: headerHeight }} />
      )}
    </ScreenStackItem>
  );
}

/** A local native sheet keeps its parent's route and scroll view mounted. */
export function Sheet({
  visible,
  title,
  cancel,
  confirm,
  menu,
  onClose,
  dismissible = true,
  measureDetent,
  fullHeight,
  swipeRows,
  children,
}: SheetProps) {
  const id = useId();
  useCoversScreens(visible);
  const [presented, setPresented] = useState(visible);
  useLayoutEffect(() => {
    if (visible) setPresented(true);
  }, [visible]);
  const [headerHeight, setHeaderHeight] = useState(0);
  const button = (
    action: HeaderAction | undefined,
    variant: 'plain' | 'prominent',
  ): HeaderBarButtonItem[] =>
    action
      ? [
          {
            type: 'button',
            title: action.label,
            icon: {
              type: 'sfSymbol',
              name: variant === 'plain' ? 'xmark' : 'checkmark',
            },
            accessibilityLabel: action.label,
            disabled: !!action.disabled,
            onPress: action.onPress,
            variant,
          },
        ]
      : [];

  if (!visible && !presented) return null;

  const right = button(confirm, 'prominent');
  if (menu) {
    right.unshift({
      type: 'menu',
      accessibilityLabel: menu.label,
      icon: { type: 'sfSymbol', name: 'ellipsis.circle' },
      menu: {
        items: menu.actions.map((action) => ({
          type: 'action',
          title: action.label,
          subtitle: action.detail,
          disabled: action.disabled,
          destructive: action.destructive,
          onPress: action.onPress,
        })),
      },
    });
  }

  return (
    <ScreenStack
      style={StyleSheet.absoluteFill}
      pointerEvents="box-none"
      onFinishTransitioning={() => {
        if (!visible) setPresented(false);
      }}
    >
      <ScreenStackItem
        screenId={`${id}-base`}
        activityState={2}
        pointerEvents="none"
        headerConfig={{ hidden: true }}
        style={StyleSheet.absoluteFill}
      />
      {visible && (
        <SheetItem
          screenId={id}
          headerHeight={headerHeight}
          measureDetent={measureDetent}
          fullHeight={fullHeight}
          swipeRows={swipeRows}
          activityState={2}
          stackPresentation="formSheet"
          sheetInitialDetentIndex={0}
          sheetExpandsWhenScrolledToEdge={false}
          gestureEnabled={dismissible}
          preventNativeDismiss={!dismissible}
          onDismissed={() => {
            setPresented(false);
            onClose();
          }}
          onHeaderHeightChange={({ nativeEvent }) =>
            setHeaderHeight(nativeEvent.headerHeight)
          }
          headerConfig={{
            title,
            hideBackButton: true,
            headerLeftBarButtonItems: button(cancel, 'plain'),
            headerRightBarButtonItems: right,
          }}
          style={StyleSheet.absoluteFill}
        >
          {children}
        </SheetItem>
      )}
    </ScreenStack>
  );
}

const styles = StyleSheet.create({ content: { padding: 20 } });
