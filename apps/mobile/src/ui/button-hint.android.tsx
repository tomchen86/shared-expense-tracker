import { useEffect, useEffectEvent, useRef } from 'react';
import { StyleSheet } from 'react-native';
import {
  Box,
  Text,
  TextButton,
  TooltipBox,
  type TooltipBoxRef,
} from '@expo/ui/jetpack-compose';
import { fillMaxSize } from '@expo/ui/jetpack-compose/modifiers';
import type { ButtonHint } from './held-actions';
import { useMessages } from './i18n/provider';
import { MaterialHost } from './material.android';

/**
 * Material's rich tooltip for the button that this lies in. It covers the button, for the tooltip to
 * stand at, and takes no touch. A press outside the tooltip closes it and still reaches what lies
 * there, as long as it takes no focus and Compose hears of no press on what it stands at
 * (LEDGER-676.1).
 */
export function HintTooltip({ hint }: { hint: ButtonHint }) {
  const t = useMessages();
  const box = useRef<TooltipBoxRef>(null);
  const onShow = useEffectEvent(() => hint.onShow());
  const onEnd = useEffectEvent(() => hint.onEnd());
  const { text, shows } = hint;
  useEffect(() => {
    const tooltip = box.current;
    if (!shows || !tooltip) return;
    let isTakenAway = false;
    // Settles only once the tooltip has gone. It fails while Compose has not drawn the box yet, as
    // when the button came with its hint already due.
    const show = () => {
      if (isTakenAway) return;
      tooltip.show().then(
        () => {
          if (!isTakenAway) onEnd();
        },
        () => requestAnimationFrame(show),
      );
    };
    show();
    onShow();
    return () => {
      isTakenAway = true;
      tooltip.dismiss().catch(() => {});
    };
  }, [shows]);
  return (
    <MaterialHost pointerEvents="none" style={StyleSheet.absoluteFill}>
      <TooltipBox ref={box} isPersistent enableUserInput={false}>
        <TooltipBox.RichTooltip>
          <TooltipBox.RichTooltip.Text>
            <Text>{text}</Text>
          </TooltipBox.RichTooltip.Text>
          <TooltipBox.RichTooltip.Action>
            <TextButton
              onClick={() => void box.current?.dismiss().catch(() => {})}
            >
              <Text>{t('common.ok')}</Text>
            </TextButton>
          </TooltipBox.RichTooltip.Action>
        </TooltipBox.RichTooltip>
        <Box modifiers={[fillMaxSize()]} />
      </TooltipBox>
    </MaterialHost>
  );
}
