import { useId, useLayoutEffect, useState, type ComponentProps } from 'react';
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
import type { HeaderAction } from './header-actions';
import { InSheet } from './in-sheet';
import type { SheetProps } from './sheet';
import { useThemeColors } from './theme';

function SheetItem({
  children,
  headerHeight,
  measureDetent,
  ...screen
}: ComponentProps<typeof ScreenStackItem> & {
  headerHeight: number;
  measureDetent?: boolean;
}) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [contentHeight, setContentHeight] = useState(0);
  const availableHeight = height - insets.top;
  const requiredHeight = contentHeight + headerHeight + insets.bottom;
  // RNS sizes a modal's native scroll view to the sheet, while its origin stays
  // below the header. Reserve that overrun when the sheet is shorter than its
  // content so the last row can scroll above the header and bottom safe area.
  const scrollEndSpace =
    requiredHeight > availableHeight ? headerHeight + insets.bottom : 0;
  return (
    <ScreenStackItem
      {...screen}
      // Invite can replace its one-line placeholder during presentation. Send
      // each measured height to UIKit even if the first fit is already in use.
      sheetAllowedDetents={
        measureDetent &&
        contentHeight > 0 &&
        headerHeight > 0 &&
        availableHeight > 0
          ? [Math.min(1, requiredHeight / availableHeight)]
          : 'fitToContents'
      }
    >
      <ScrollView
        automaticallyAdjustKeyboardInsets
        contentInsetAdjustmentBehavior="never"
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingBottom: scrollEndSpace }}
      >
        <View
          style={styles.content}
          onLayout={({ nativeEvent }) =>
            setContentHeight(nativeEvent.layout.height)
          }
        >
          {children}
        </View>
      </ScrollView>
    </ScreenStackItem>
  );
}

/** A local native sheet keeps its parent's route and scroll view mounted. */
export function Sheet({
  visible,
  title,
  cancel,
  confirm,
  onClose,
  dismissible = true,
  measureDetent,
  children,
}: SheetProps) {
  const id = useId();
  const colors = useThemeColors();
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
          activityState={2}
          stackPresentation="formSheet"
          sheetInitialDetentIndex={0}
          sheetGrabberVisible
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
            titleColor: colors.text,
            hideBackButton: true,
            headerLeftBarButtonItems: button(cancel, 'plain'),
            headerRightBarButtonItems: button(confirm, 'prominent'),
          }}
          contentStyle={{ backgroundColor: colors.background }}
          style={StyleSheet.absoluteFill}
        >
          <InSheet.Provider value>{children}</InSheet.Provider>
        </SheetItem>
      )}
    </ScreenStack>
  );
}

const styles = StyleSheet.create({ content: { padding: 20 } });
