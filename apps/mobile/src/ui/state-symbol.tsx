import { View } from 'react-native';
import { SymbolView, type AndroidSymbol, type SFSymbol } from 'expo-symbols';
import { materialSymbolFrame } from './material-symbol-frame';
import { fontSizes } from './sizes';
import { useThemeColors } from './theme';

export interface StateSymbolProps {
  ios: SFSymbol;
  android: AndroidSymbol;
  /** It turns once, rests and turns again, on iOS alone (SHARING-538.1). */
  turns?: boolean;
}

/** The large grey symbol above the title of a screen that says how something stands. */
export function StateSymbol({ android }: StateSymbolProps) {
  const { textMuted } = useThemeColors();
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <SymbolView
        name={{ android }}
        size={fontSizes.stateSymbol}
        style={materialSymbolFrame}
        tintColor={textMuted}
      />
    </View>
  );
}
