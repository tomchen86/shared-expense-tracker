import { useEffect, useEffectEvent, useRef } from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import {
  Box,
  Text,
  TextButton,
  TooltipBox,
  type TooltipBoxRef,
} from '@expo/ui/jetpack-compose';
import { fillMaxSize, padding } from '@expo/ui/jetpack-compose/modifiers';
import type { HintedPressableProps } from './button-hint';
import type { ButtonHint } from './held-actions';
import { useMessages } from './i18n/provider';
import { MaterialHost } from './material.android';

/**
 * Material's rich tooltip, at the view that this lies in and covers, a button or a row of them, or at the
 * part of it that `style` says. Where the tooltip has no room to the right of that place's left edge, its
 * right edge is the place's. It is up to 320 dp wide, and where that does not fit to the left either,
 * Material centers it on the place, off the screen if need be. So a place near the screen's right edge has
 * to end 320 dp or more from the left one. A press outside the tooltip closes it and still reaches what
 * lies there, as long as it takes no focus and Compose hears of no press on what it stands at
 * (LEDGER-676.3).
 *
 * The view around the host keeps every touch for the buttons. The host cannot: React Native asks only
 * its own views for `pointerEvents`, so the host would be what the finger touches. It goes when the
 * press closes the tooltip, and the rest of the touch would be lost with it.
 */
export function HintTooltip({
  hint,
  style = StyleSheet.absoluteFill,
}: {
  hint: ButtonHint;
  style?: StyleProp<ViewStyle>;
}) {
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
    <View pointerEvents="none" style={style}>
      <MaterialHost style={StyleSheet.absoluteFill}>
        <TooltipBox ref={box} isPersistent enableUserInput={false}>
          <TooltipBox.RichTooltip>
            <TooltipBox.RichTooltip.Text>
              {/* Material puts the first baseline 24 dp down, and larger text at the very edge. */}
              <Text modifiers={[padding(0, 8, 0, 0)]}>{text}</Text>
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
    </View>
  );
}

/** The tooltip stands at the middle, where the words of a button as wide as the screen are. */
export function HintedPressable({
  hint,
  children,
  ...props
}: HintedPressableProps) {
  return (
    <Pressable {...props}>
      {children}
      {hint && <HintTooltip hint={hint} style={styles.middle} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  middle: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1 },
});
