import { useEffect, useState } from 'react';
import { useHintsShown, type Hint } from '../shell';
import type { ButtonHint } from '../ui/held-actions';
import { useMessages } from '../ui/i18n/provider';
import { useInFront } from '../ui/in-front';

/**
 * Longer than a screen takes to come to rest, and a form or a sheet over it to go. Only time tells:
 * iOS says nothing to the screen under a form or a sheet that has closed.
 */
const SETTLE_MS = 600;

/**
 * Whether the screen that asks is in front and has come to rest there. While no hint `isAwaited`, it
 * is not: that costs no timer and no render.
 */
function useAtRest(isInFront: boolean, isAwaited: boolean) {
  const [hasSettled, setSettled] = useState(false);
  useEffect(() => {
    if (!isInFront || !isAwaited) return;
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => {
      clearTimeout(timer);
      setSettled(false);
    };
  }, [isInFront, isAwaited]);
  return isInFront && hasSettled;
}

/** One of the hints that a screen can show. */
export interface ScreenHint {
  name: Hint;
  /** Whether what it asks for is so now. Undefined while that is not known, or may come any moment. */
  isDue: boolean | undefined;
}

/**
 * Which of a screen's `hints` its button is to show, until that has shown and ended (LEDGER-672.3,
 * LEDGER-673.3): at most one while the screen is in front, and the first of them that is due and has
 * not shown (LEDGER-771.2). One that is not known to be due yet holds back those after it. A form is
 * in front once, from when it opens until it closes, whatever covers it in between.
 */
export function useHints(
  hints: ScreenHint[],
  { isForm = false } = {},
): { name: Hint; hint: ButtonHint } | undefined {
  const t = useMessages();
  const { shown, save } = useHintsShown();
  const isInFront = useInFront();
  /** The hint that has shown since the screen came in front, and whether it still does. */
  const [latest, setLatest] = useState<{ name: Hint; isShowing: boolean }>();
  const next = hints.find(({ name, isDue }) =>
    latest
      ? latest.isShowing && latest.name === name
      : !shown[name] && isDue !== false,
  );
  const shows = useAtRest(isInFront, next !== undefined) && !!next?.isDue;
  useEffect(() => {
    if (shows)
      return () =>
        setLatest((current) => current && { ...current, isShowing: false });
  }, [shows]);
  useEffect(() => {
    if (!isInFront && !isForm) setLatest(undefined);
  }, [isInFront, isForm]);
  if (!next?.isDue) return undefined;
  const { name } = next;
  return {
    name,
    hint: {
      text: t(`hints.${name}`),
      shows,
      onShow: () => {
        setLatest({ name, isShowing: true });
        // The user has done nothing that could fail, so nothing tells them (LEDGER-672.3).
        void save(name).catch(() => {});
      },
      onEnd: () => setLatest({ name, isShowing: false }),
    },
  };
}
