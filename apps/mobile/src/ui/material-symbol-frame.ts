import { Platform, type ViewStyle } from 'react-native';

// On Android expo-symbols draws a font glyph. Let its frame fit the scaled text.
export const materialSymbolFrame = Platform.select<ViewStyle>({
  android: { width: 'auto', height: 'auto' },
});

/**
 * How much to scale a symbol that grows with the text beside it, at the system's `fontScale`:
 * the glyph on Android is text, which the system scales by itself.
 */
export const symbolScale = (fontScale: number) =>
  Platform.OS === 'android' ? 1 : fontScale;
