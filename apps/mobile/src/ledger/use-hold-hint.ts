import { useEffect, useState } from 'react';
import { useHintShown, useScanSetting, type HoldHint } from '../shell';
import type { ButtonHint } from '../ui/held-actions';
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
function useAtRest(isAwaited: boolean) {
  const isInFront = useInFront();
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

/**
 * The hint that a button can be held, until it has shown and ended (LEDGER-670.1 to LEDGER-673.1).
 * `isOffered` is whether the button can be held now. The hint shows once that is so on a screen at
 * rest, and ends when one of the two is no longer so.
 */
export function useHoldHint(
  hint: HoldHint,
  text: string,
  isOffered: boolean,
): ButtonHint | undefined {
  const { hasShown, save } = useHintShown(hint);
  const [isShowing, setShowing] = useState(false);
  // Not `isOffered`: the phone may say only later that it can scan, on a screen long at rest.
  const isAwaited = useScanSetting() && (!hasShown || isShowing);
  const shows = useAtRest(isAwaited) && isOffered;
  useEffect(() => {
    if (shows) return () => setShowing(false);
  }, [shows]);
  if (!isOffered || (hasShown && !isShowing)) return undefined;
  return {
    text,
    shows,
    onShow: () => {
      setShowing(true);
      // The user has done nothing that could fail, so nothing tells them (LEDGER-672.1).
      void save().catch(() => {});
    },
    onEnd: () => setShowing(false),
  };
}
