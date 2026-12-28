import { useEffect, useEffectEvent, useRef, type ComponentRef } from 'react';
import { Pressable, type View } from 'react-native';
import type { HintedPressableProps } from './button-hint';
import type { ButtonHint } from './held-actions';
import { hasTips, showTip } from './system-tip';

/**
 * Shows `hint` as iOS's own tip: at the button of the system's bar that has the accessibility label
 * `barButton`, or else at the view that is given this ref, all that a finger on the button can touch.
 */
export function useTip(hint: ButtonHint | undefined, barButton?: string) {
  const button = useRef<ComponentRef<typeof View>>(null);
  const onShow = useEffectEvent(() => hint?.onShow());
  const onEnd = useEffectEvent(() => hint?.onEnd());
  // The bar's button can get another label while its tip shows, and is the same button.
  const place = useEffectEvent(() =>
    barButton === undefined ? button.current! : { barButton },
  );
  const text = hint?.shows ? hint.text : undefined;
  useEffect(() => {
    if (text === undefined || !hasTips()) return;
    let isWanted = true;
    let takeAway: (() => void) | undefined;
    const show = async () => {
      takeAway = await showTip(place(), text, {
        // The button hears of the finger too.
        touched: () => onEnd(),
        closed: () => onEnd(),
      });
      if (isWanted) onShow();
      else takeAway();
    };
    // A tip that the system could not show counts as not shown, and comes with the next visit.
    show().catch(() => {});
    return () => {
      isWanted = false;
      takeAway?.();
    };
  }, [text]);
  return button;
}

/** The tip points at the middle of its edge. */
export function HintedPressable({ hint, ...props }: HintedPressableProps) {
  return <Pressable ref={useTip(hint)} {...props} />;
}
