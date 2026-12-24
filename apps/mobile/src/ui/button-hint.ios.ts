import { useEffect, useEffectEvent, useRef, type ComponentRef } from 'react';
import type { View } from 'react-native';
import type { ButtonHint } from './held-actions';
import { hasTips, showTip } from './system-tip';

/**
 * Shows `hint` as iOS's own tip at the view that is given this ref: all that a finger on the button
 * can touch.
 */
export function useTip(hint: ButtonHint | undefined) {
  const button = useRef<ComponentRef<typeof View>>(null);
  const onShow = useEffectEvent(() => hint?.onShow());
  const onEnd = useEffectEvent(() => hint?.onEnd());
  const text = hint?.shows ? hint.text : undefined;
  useEffect(() => {
    if (text === undefined || !hasTips()) return;
    const takeAway = showTip(button.current!, text, {
      // The button hears of the finger too, and the tip has to go before what the button opens.
      touched: () => {
        takeAway();
        onEnd();
      },
      closed: () => onEnd(),
    });
    onShow();
    return takeAway;
  }, [text]);
  return button;
}
