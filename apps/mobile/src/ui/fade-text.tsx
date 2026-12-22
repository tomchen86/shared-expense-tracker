import { useRef, useState, type ReactNode } from 'react';
import {
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from 'react-native';
import { MaskedView } from './masked-view';

/** How wide the fade is, at least: a letter under it is hard to read. */
const FADE = 64;

/**
 * One line of text whose end fades out, instead of ending in "…", when it does not fit. With
 * `minFontSize` it first shrinks down to that size. `expanded` shows all of it, wrapped, at the
 * size the line uses. `keepInSight` is the start of the text that must be seen whatever its size,
 * with its own styles: the line shrinks as far as that takes. `widthOfText` is for a container in a
 * row that is only as wide as its text: it stays as wide as the text at its full size wants, or a
 * line that shrank would leave itself less room, shrink again, and stay small in a box that grew.
 */
export function FadeText({
  children,
  style,
  containerStyle,
  minFontSize,
  keepInSight,
  widthOfText = false,
  expanded = false,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  containerStyle?: StyleProp<ViewStyle>;
  minFontSize?: number;
  keepInSight?: ReactNode;
  widthOfText?: boolean;
  expanded?: boolean;
}) {
  const fontSize = StyleSheet.flatten(style)?.fontSize ?? 14;
  // Most text fits: only a change in the fit renders again, which a long list of cards would feel.
  const boxWidth = useRef(0);
  const textWidth = useRef(0);
  const keptWidth = useRef(0);
  const [fit, setFit] = useState<{
    scale: number;
    fades: boolean;
    width?: number;
  }>({ scale: 1, fades: false });
  function measured() {
    if (boxWidth.current === 0) return;
    const tooWide = textWidth.current > boxWidth.current + 0.5;
    // A little under the exact fit: a line over by a fraction loses its last word on Android.
    const toFit = (room: number, width: number) => (room / width) * 0.98;
    let scale = 1;
    if (tooWide && minFontSize)
      scale = Math.max(
        minFontSize / fontSize,
        toFit(boxWidth.current, textWidth.current),
      );
    if (tooWide && keptWidth.current > 0) {
      // Clear of the fade over the text that follows, or of part of it in a narrow box.
      const fade =
        textWidth.current > keptWidth.current + 0.5
          ? Math.min(FADE, boxWidth.current / 4)
          : 0;
      scale = Math.min(
        scale,
        toFit(boxWidth.current - fade, keptWidth.current),
      );
    }
    const fades = tooWide && textWidth.current * scale > boxWidth.current + 0.5;
    const width = widthOfText && scale < 1 ? textWidth.current : undefined;
    setFit((current) =>
      current.scale === scale &&
      current.fades === fades &&
      current.width === width
        ? current
        : { scale, fades, width },
    );
  }

  const shownFontSize = fontSize * fit.scale;
  const shownStyle = [style, { fontSize: shownFontSize }];
  const line = expanded ? (
    <Text style={shownStyle}>{children}</Text>
  ) : (
    <Text numberOfLines={1} ellipsizeMode="clip" style={shownStyle}>
      {children}
    </Text>
  );
  return (
    <View
      style={[containerStyle, fit.width ? { width: fit.width } : undefined]}
      onLayout={(event) => {
        boxWidth.current = event.nativeEvent.layout.width;
        measured();
      }}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        pointerEvents="none"
        style={styles.measure}
      >
        <Text
          style={style}
          onTextLayout={(event) => {
            textWidth.current = event.nativeEvent.lines[0]?.width ?? 0;
            measured();
          }}
        >
          {children}
        </Text>
        {keepInSight && (
          <Text
            style={style}
            onTextLayout={(event) => {
              keptWidth.current = event.nativeEvent.lines[0]?.width ?? 0;
              measured();
            }}
          >
            {keepInSight}
          </Text>
        )}
      </View>
      {fit.fades && !expanded ? (
        <MaskedView
          maskElement={
            <View style={styles.mask}>
              <View style={styles.solid} />
              <View
                style={[
                  styles.fade,
                  { width: Math.max(FADE, shownFontSize * 3.5) },
                ]}
              />
            </View>
          }
        >
          {line}
        </MaskedView>
      ) : (
        line
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  // Wide enough that the first line reports the width the text wants.
  measure: { position: 'absolute', width: 4000, opacity: 0 },
  mask: { flex: 1, flexDirection: 'row' },
  // eslint-disable-next-line no-restricted-syntax -- a mask: only the alpha counts (ADR-0054).
  solid: { flex: 1, backgroundColor: '#000' },
  fade: {
    experimental_backgroundImage:
      'linear-gradient(to right, #000, transparent 88%)',
  },
});
