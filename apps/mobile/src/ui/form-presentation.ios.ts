import { createElement, type ReactElement, type ReactNode } from 'react';
import { RouterSheet } from './sheet-look';

// As the system's sheets (SHELL-67.3): the title and buttons stand on the sheet, with no bar
// colour, no separator and no grabber.
export const formPresentation = {
  presentation: 'formSheet' as const,
  headerShown: true,
  headerTransparent: false,
  headerStyle: { backgroundColor: 'transparent' },
  headerShadowVisible: false,
  sheetAllowedDetents: 'fitToContents' as const,
};

// The native sheet already reserves its header's safe area.
export const formScrollInsetAdjustment = 'never' as const;

/** A stack's screenLayout: what a form sheet shows draws as the sheet does (SHELL-67.3). */
export function sheetLayout({
  options,
  children,
}: {
  options: { presentation?: string };
  children: ReactNode;
}): ReactElement {
  return createElement(RouterSheet, {
    sheet: options.presentation === 'formSheet',
    children,
  });
}
