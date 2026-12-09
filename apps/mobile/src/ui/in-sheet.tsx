import type { ReactElement, ReactNode } from 'react';
import { useNavigationState } from 'expo-router/react-navigation';
import { formPresentation, TitleSpace } from './form-presentation';
import { RouterSheet, useSheetLook } from './sheet-look';

/**
 * Whether what is drawn is in a sheet that rises from the bottom: a route presented as a form,
 * or a local Sheet. On iOS a card or section on a page is drawn differently (SHELL-74.1). The
 * sheet's look (sheet-look.tsx) is the one source: a sheet always has one.
 */
export const useInSheet = () => useSheetLook() !== undefined;

/**
 * A navigator's screenLayout: a screen presented as a form is in a sheet, and draws as the sheet
 * does (SHELL-67.5).
 */
export function sheetScreenLayout({
  route,
  options,
  children,
}: {
  route: { key: string };
  // headerTransparent can also be set per platform; the iOS value is a boolean.
  options: { presentation?: string; headerTransparent?: unknown };
  children: ReactElement;
}) {
  return (
    <ScreenInSheet
      routeKey={route.key}
      asForm={options.presentation === formPresentation.presentation}
      underTitle={options.headerTransparent === true}
    >
      {children}
    </ScreenInSheet>
  );
}

function ScreenInSheet({
  routeKey,
  asForm,
  underTitle,
  children,
}: {
  routeKey: string;
  asForm: boolean;
  underTitle: boolean;
  children: ReactNode;
}) {
  // A stack draws its first screen as a page whatever its presentation, as when a link opens
  // the app straight on a form.
  const first = useNavigationState(
    (state) => state.routes[0]?.key === routeKey,
  );
  const sheet = asForm && !first;
  return (
    <RouterSheet sheet={sheet}>
      {children}
      {sheet && underTitle && <TitleSpace />}
    </RouterSheet>
  );
}
