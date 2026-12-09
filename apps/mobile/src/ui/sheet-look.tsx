import {
  createContext,
  useContext,
  useLayoutEffect,
  useState,
  type ReactNode,
} from 'react';
import { liquidGlass } from './form-presentation';
import { useReduceTransparency } from './reduce-transparency';

/**
 * How an iOS sheet draws (SHELL-67.5): the system's glass while it is shorter than the available
 * height; the system's opaque sheet at full height, with Reduce Transparency on (SHELL-36.1), and
 * on iOS without Liquid Glass.
 */
export type SheetLook = 'glass' | 'opaque';

const SheetLookContext = createContext<SheetLook | undefined>(undefined);

/** How the sheet around this view draws; undefined outside a sheet. */
export const useSheetLook = () => useContext(SheetLookContext);

export function SheetLookProvider({
  full,
  children,
}: {
  /** Whether the sheet is at the full available height. */
  full: boolean;
  children: ReactNode;
}) {
  const reduceTransparency = useReduceTransparency();
  return (
    <SheetLookContext.Provider
      value={full || reduceTransparency || !liquidGlass ? 'opaque' : 'glass'}
    >
      {children}
    </SheetLookContext.Provider>
  );
}

const SheetHeightReport = createContext<(full: boolean) => void>(() => {});

/** A router sheet (formPresentation): its screen reports whether it is at full height. */
export function RouterSheet({
  sheet,
  children,
}: {
  sheet: boolean;
  children: ReactNode;
}) {
  const [full, setFull] = useState(false);
  if (!sheet) return children;
  return (
    <SheetHeightReport.Provider value={setFull}>
      <SheetLookProvider full={full}>{children}</SheetLookProvider>
    </SheetHeightReport.Provider>
  );
}

/** Tells the router sheet around this screen, if any, whether it is at full height. */
export function useReportSheetHeight(full: boolean) {
  const report = useContext(SheetHeightReport);
  useLayoutEffect(() => report(full), [full, report]);
}
