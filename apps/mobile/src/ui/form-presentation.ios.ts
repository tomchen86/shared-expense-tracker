import {
  Fragment,
  createElement,
  type ReactElement,
  type ReactNode,
} from 'react';
import { Platform, View } from 'react-native';
import { useHeaderHeight } from 'expo-router/react-navigation';
import { RouterSheet } from './sheet-look';

/**
 * Whether a sheet's content scrolls behind its title and buttons, where the system's scroll edge
 * effect fades it (SHELL-67.4): iOS with Liquid Glass. Older iOS stops it under the title row.
 */
export const contentUnderSheetTitle =
  parseInt(String(Platform.Version), 10) >= 26;

// As the system's sheets (SHELL-67.4): the title and buttons stand on the sheet, with no bar
// colour, no separator and no grabber.
export const formPresentation = {
  presentation: 'formSheet' as const,
  headerShown: true,
  headerTransparent: contentUnderSheetTitle,
  headerStyle: { backgroundColor: 'transparent' },
  headerShadowVisible: false,
  sheetAllowedDetents: 'fitToContents' as const,
};

/**
 * Under a transparent title, the system insets the scroll view by the title's height, so the
 * content starts below it at the top of its scroll. Where the content stops under the title row,
 * the sheet already leaves that space.
 */
export const formScrollInsetAdjustment = contentUnderSheetTitle
  ? ('automatic' as const)
  : ('never' as const);

/**
 * The title's height after a sheet's content. A sheet that fits its content measures the content
 * alone, which now runs under the title: this makes the sheet that much taller, and the system's
 * inset (formScrollInsetAdjustment) puts the content back below the title.
 */
function TitleSpace() {
  return createElement(View, { style: { height: useHeaderHeight() } });
}

/** A stack's screenLayout: what a form sheet shows draws as the sheet does (SHELL-67.4). */
export function sheetLayout({
  options,
  children,
}: {
  options: { presentation?: string; headerTransparent?: boolean };
  children: ReactNode;
}): ReactElement {
  const sheet = options.presentation === 'formSheet';
  return createElement(RouterSheet, {
    sheet,
    children: createElement(
      Fragment,
      null,
      children,
      sheet && options.headerTransparent ? createElement(TitleSpace) : null,
    ),
  });
}
