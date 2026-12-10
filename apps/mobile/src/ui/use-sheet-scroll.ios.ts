import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { formScrollInsetAdjustment, liquidGlass } from './form-presentation';
import { useKeyboardFillsSheet, useReportSheetHeight } from './sheet-look';

export function useSheetScroll(enabled = true) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [contentHeight, setContentHeight] = useState(0);
  // The native sheet sizes its scroll view to the sheet. Where the content stops under the title
  // row, the scroll view starts there and runs past the sheet's visible bottom by the header's
  // height; under a transparent title it starts at the sheet's top. Add scrollable space only when
  // the content needs scrolling: the bottom safe area, and that overrun where there is one.
  const sheetHeight = contentHeight + headerHeight + insets.bottom;
  const fullHeight = height - insets.top;
  const overflowing = enabled && sheetHeight > fullHeight;
  const bottomPadding = overflowing
    ? insets.bottom + (liquidGlass ? 0 : headerHeight)
    : 0;
  // At full height, whether it opened there or the keyboard pushed it there, the sheet is the
  // system's opaque one (SHELL-67.5).
  const pushed = useKeyboardFillsSheet(enabled ? sheetHeight : 0);
  useReportSheetHeight(overflowing || pushed);
  return {
    screenOptions: enabled
      ? {
          sheetAllowedDetents: overflowing ? [1] : ('fitToContents' as const),
          sheetInitialDetentIndex: 0,
          sheetExpandsWhenScrolledToEdge: false,
        }
      : {},
    scrollProps: {
      contentInsetAdjustmentBehavior: enabled
        ? formScrollInsetAdjustment
        : ('automatic' as const),
      onContentSizeChange: (_width: number, size: number) =>
        setContentHeight(size - bottomPadding),
    },
    bottomPadding,
    /**
     * The sheet's height at full height. While the sheet fits its content, that content has no
     * bottom edge, so React lays a scroll view out as tall as what it holds; react-native-screens
     * then sizes the scroll view to the sheet from native code, but only when the sheet's layout
     * finds it. When it does not, the scroll view stays taller than the sheet and cannot scroll to
     * its end (#363). This bounds it.
     */
    maxScrollHeight: enabled ? fullHeight : undefined,
  };
}
