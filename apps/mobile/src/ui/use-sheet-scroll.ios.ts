import { useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  contentUnderSheetTitle,
  formScrollInsetAdjustment,
} from './form-presentation';
import { useReportSheetHeight } from './sheet-look';

export function useSheetScroll(enabled = true) {
  const { height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const headerHeight = useHeaderHeight();
  const [contentHeight, setContentHeight] = useState(0);
  // The native sheet sizes its scroll view to the sheet. Where the content stops under the title
  // row, the scroll view starts there and runs past the sheet's visible bottom by the header's
  // height; under a transparent title it starts at the sheet's top. Add scrollable space only when
  // the content needs scrolling: the bottom safe area, and that overrun where there is one.
  const overflowing =
    enabled &&
    contentHeight + headerHeight + insets.bottom > height - insets.top;
  const bottomPadding = overflowing
    ? insets.bottom + (contentUnderSheetTitle ? 0 : headerHeight)
    : 0;
  // Opened at full height, the sheet is the system's opaque one (SHELL-67.4).
  useReportSheetHeight(overflowing);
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
  };
}
