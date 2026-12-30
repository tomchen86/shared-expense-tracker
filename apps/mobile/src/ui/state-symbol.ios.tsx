import { Host, Image } from '@expo/ui/swift-ui';
import { accessibilityHidden } from '@expo/ui/swift-ui/modifiers';
import { fontSizes } from './sizes';
import type { StateSymbolProps } from './state-symbol';
import { useThemeColors } from './theme';

export function StateSymbol({ ios }: StateSymbolProps) {
  const { textMuted } = useThemeColors();
  return (
    // A size of its own: a sheet measures its content before SwiftUI has said how large it is.
    <Host ignoreSafeArea="all" style={{ width: BOX, height: BOX }}>
      <Image
        systemName={ios}
        size={fontSizes.stateSymbol}
        color={textMuted}
        modifiers={[accessibilityHidden()]}
      />
    </Host>
  );
}

const BOX = 64;
