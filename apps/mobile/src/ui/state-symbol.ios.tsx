import { Host, Image } from '@expo/ui/swift-ui';
import {
  accessibilityHidden,
  frame,
  symbolEffect,
} from '@expo/ui/swift-ui/modifiers';
import { fontSizes } from './sizes';
import type { StateSymbolProps } from './state-symbol';
import { useThemeColors } from './theme';
import { useReduceMotion } from './use-reduce-motion';

/** SwiftUI's, because expo-symbols cannot turn one. */
export function StateSymbol({ ios, turns }: StateSymbolProps) {
  const { textMuted } = useThemeColors();
  const still = useReduceMotion();
  return (
    // A size of its own: a sheet measures its content before SwiftUI has said how large it is.
    <Host ignoreSafeArea="all" style={{ width: BOX, height: BOX }}>
      <Image
        systemName={ios}
        size={fontSizes.stateSymbol}
        color={textMuted}
        modifiers={[
          // The host puts a smaller view at its start, not in its middle.
          frame({ width: BOX, height: BOX }),
          accessibilityHidden(),
          ...(turns && !still ? [turn] : []),
        ]}
      />
    </Host>
  );
}

// The hourglass has to fit crosswise too.
const BOX = 72;

// Below iOS 18 Expo UI draws the symbol without it.
const turn = symbolEffect(
  { effect: 'rotate', scope: 'wholeSymbol' },
  { options: { repeat: { delay: 1.5 } } },
);
