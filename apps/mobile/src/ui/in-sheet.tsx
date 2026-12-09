import { createContext, type ReactElement } from 'react';
import { formPresentation } from './form-presentation';

/**
 * Whether what is drawn is in a sheet that rises from the bottom: a route presented as a form,
 * or a local Sheet. On iOS a card or section on a page is drawn differently (SHELL-74.1).
 */
export const InSheet = createContext(false);

/** A navigator's screenLayout that tells a screen presented as a form that it is in a sheet. */
export function sheetScreenLayout({
  options,
  children,
}: {
  options: { presentation?: string };
  children: ReactElement;
}) {
  return (
    <InSheet.Provider
      value={options.presentation === formPresentation.presentation}
    >
      {children}
    </InSheet.Provider>
  );
}
