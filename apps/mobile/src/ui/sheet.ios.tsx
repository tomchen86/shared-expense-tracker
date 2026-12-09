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
import {
  contentUnderSheetTitle,
  formScrollInsetAdjustment,
} from './form-presentation';
import type { HeaderAction } from './header-actions';
import type { SheetProps } from './sheet';
import { SheetLookProvider } from './sheet-look';
import { useThemeColors } from './theme';

type SheetItemProps = ComponentProps<typeof ScreenStackItem> & {
  headerHeight: number;
  measureDetent?: boolean;
};

function SheetItem(props: SheetItemProps) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const [contentHeight, setContentHeight] = useState(0);
  const availableHeight = height - insets.top;
  const requiredHeight = contentHeight + props.headerHeight + insets.bottom;
  // Content taller than the available height opens the sheet at full height.
  const full = contentHeight > 0 && requiredHeight >= availableHeight;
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
  // bottom by the header's height: reserve that overrun and the bottom safe area when the sheet is
  // shorter than its content, so the last row can scroll above them. Under a transparent title the
  // frame is the sheet's, and the system's inset keeps the end above the bottom edge.
  const scrollEndSpace =
    requiredHeight > availableHeight && !contentUnderSheetTitle
      ? headerHeight + insets.bottom
      : 0;
  return (
    <ScreenStackItem
      {...screen}
      // Transparent on a glass sheet, so the system's glass shows from the title down; RNS draws a
      // form sheet's content colour over the whole sheet.
      contentStyle={{ backgroundColor: colors.background }}
      headerConfig={{
        ...screen.headerConfig,
        titleColor: colors.text,
        backgroundColor: 'transparent',
        hideShadow: true,
        translucent: contentUnderSheetTitle,
      }}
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
        contentInsetAdjustmentBehavior={formScrollInsetAdjustment}
        keyboardShouldPersistTaps="handled"
        style={{ flexGrow: 0 }}
        contentContainerStyle={{ paddingBottom: scrollEndSpace }}
      >
        <View
          style={styles.content}
          onLayout={({ nativeEvent }) =>
            onContentHeight(nativeEvent.layout.height)
          }
        >
          {children}
        </View>
      </ScrollView>
      {/* The content runs under the title (SHELL-67.4): see TitleSpace in form-presentation. */}
      {contentUnderSheetTitle && <View style={{ height: headerHeight }} />}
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
            headerRightBarButtonItems: button(confirm, 'prominent'),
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
