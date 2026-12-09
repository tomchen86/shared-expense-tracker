import { createContext, type ReactElement, type ReactNode } from 'react';
import { useNavigationState } from 'expo-router/react-navigation';
import { formPresentation } from './form-presentation';

/**
 * Whether what is drawn is in a sheet that rises from the bottom: a route presented as a form,
 * or a local Sheet. On iOS a card or section on a page is drawn differently (SHELL-74.1).
 */
export const InSheet = createContext(false);

/** A navigator's screenLayout that tells a screen presented as a form that it is in a sheet. */
export function sheetScreenLayout({
  route,
  options,
  children,
}: {
  route: { key: string };
  options: { presentation?: string };
  children: ReactElement;
}) {
  return (
    <ScreenInSheet
      routeKey={route.key}
      asForm={options.presentation === formPresentation.presentation}
    >
      {children}
    </ScreenInSheet>
  );
}

function ScreenInSheet({
  routeKey,
  asForm,
  children,
}: {
  routeKey: string;
  asForm: boolean;
  children: ReactNode;
}) {
  // A stack draws its first screen as a page whatever its presentation, as when a link opens
  // the app straight on a form.
  const first = useNavigationState(
    (state) => state.routes[0]?.key === routeKey,
  );
  return (
    <InSheet.Provider value={asForm && !first}>{children}</InSheet.Provider>
  );
}
