import { useRef, useState, type ReactNode } from 'react';
import {
  PixelRatio,
  Platform,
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
 * The size at which a text fits `room`, when it does at `smallest` and does not at `full`. A text's
 * width is not proportional to its size: iOS sets small sizes wider, so the size goes by both
 * widths. Android draws a size at the next whole pixel, and with large text the sizes between the
 * two grow by up to 5% more than the smallest does (its FontScaleConverterFactory): there the size
 * goes up from the smallest with that much to spare.
 */
function sizeThatFits(
  room: number,
  smallest: { size: number; width: number },
  full: { size: number; width: number },
) {
  const size =
    Platform.OS === 'android'
      ? smallest.size * (room / smallest.width) * 0.95 - 1 / PixelRatio.get()
      : smallest.size +
        ((room - smallest.width) / (full.width - smallest.width)) *
          0.98 *
          (full.size - smallest.size);
  return Math.max(smallest.size, size);
}

/**
 * One line of text whose end fades out, instead of ending in "…", when it does not fit. With
 * `minFontSize` it first shrinks down to that size. `expanded` shows all of it, wrapped, at the
 * size the line uses. `keepInSight` is the start of the text that must be seen whatever its size,
 * with its own styles: the line shrinks as far as that takes. `widthOfText` is for a container in a
 * row that is only as wide as its text: it stays as wide as the text at its full size wants, or a
 * line that shrank would leave itself less room, shrink again, and stay small in a box that grew.
 * Such a text is measured at `minFontSize` too, so it is never cut without the fade.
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
  const smallestWidth = useRef(0);
  const smallestSize = widthOfText ? minFontSize : undefined;
  const [fit, setFit] = useState<{
    scale: number;
    fades: boolean;
    width?: number;
  }>({ scale: 1, fades: false });
  function measured() {
    if (boxWidth.current === 0) return;
    if (smallestSize && smallestWidth.current === 0) return;
    const tooWide = textWidth.current > boxWidth.current + 0.5;
    // A little under the exact fit: a line over by a fraction loses its last word on Android.
    const toFit = (room: number, width: number) => (room / width) * 0.98;
    let scale = 1;
    if (tooWide && smallestSize)
      scale =
        sizeThatFits(
          boxWidth.current,
          { size: smallestSize, width: smallestWidth.current },
          { size: fontSize, width: textWidth.current },
        ) / fontSize;
    else if (tooWide && minFontSize)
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
    // Nothing to spare at the smallest size: a line over by a fraction loses its end on Android.
    const fades =
      tooWide &&
      (smallestSize
        ? smallestWidth.current > boxWidth.current
        : textWidth.current * scale > boxWidth.current + 0.5);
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
        {smallestSize && (
          <Text
            style={[style, { fontSize: smallestSize }]}
            onTextLayout={(event) => {
              smallestWidth.current = event.nativeEvent.lines[0]?.width ?? 0;
              measured();
            }}
          >
            {children}
          </Text>
        )}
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
