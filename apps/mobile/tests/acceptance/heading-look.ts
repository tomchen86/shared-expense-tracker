import { StyleSheet } from 'react-native';
import { renderHook, within } from '@testing-library/react-native';
import { useThemeColors } from '../../src/ui/theme';
import { nameOf } from './ledger-expense-app';
import { asRead } from './ledger-expense-list-app';
import { sameColor } from './ledger-list-filter-app';
import type { nativeViews } from './shell-tabs-app';

// How a section heading, a date above the cards or a label is drawn (SHELL-160.1 to SHELL-163.1,
// LEDGER-790.1). The look is read from the text on the screen, whatever component draws it: its
// words as they are drawn, its size, weight and color, its own or those of the text it is part
// of, and whatever keeps it from growing with the text size or cuts it off.

type HostView = ReturnType<typeof nativeViews>[number];

/** What a section heading or a date looks like on a platform: SHELL-161.1 to SHELL-163.1. */
export interface Look {
  size: number;
  weight: string;
  color: unknown;
}

/** The theme's colors. Call it before the app starts: a hook's render becomes what `screen` queries. */
export const themeColors = async () =>
  (await renderHook(() => useThemeColors())).result.current;

/** How section headings look on iOS (SHELL-161.1). Call it before the app starts. */
export const iosLook = async (): Promise<Look> => ({
  size: 17,
  weight: '600',
  color: (await themeColors()).textMuted,
});

/** How section headings look on Android (SHELL-162.1). Call it before the app starts. */
export const androidLook = async (): Promise<Look> => ({
  size: 14,
  weight: '500',
  color: (await themeColors()).accent,
});

/** How the dates above the cards look on Android (SHELL-163.1). Call it before the app starts. */
export const androidDateLook = async (): Promise<Look> => ({
  size: 13,
  weight: '400',
  color: (await themeColors()).textMuted,
});

const isText = (view: HostView) => String(view.type) === 'Text';

const textOf = (view: HostView): string =>
  view.children
    .map((child) => (typeof child === 'string' ? child : textOf(child)))
    .join('');

const WEIGHTS: Record<string, string> = {
  normal: '400',
  medium: '500',
  semibold: '600',
  bold: '700',
};

/** The innermost texts in `root`, itself included, that read `words` whatever their case. */
function textsReading(root: HostView, words: string) {
  const reads = (view: HostView) =>
    isText(view) && asRead(textOf(view)).toLowerCase() === words.toLowerCase();
  return root
    .queryAll(reads, { includeSelf: true })
    .filter(
      (view) =>
        !view.children.some(
          (child) => typeof child !== 'string' && reads(child),
        ),
    );
}

/** The style of the text `view`: its own, and what it takes from the texts it is part of. */
function styleOf(view: HostView) {
  const style: Record<string, unknown> = {};
  for (
    let text: HostView | null = view;
    text && isText(text);
    text = text.parent
  )
    for (const [key, value] of Object.entries(
      StyleSheet.flatten(text.props.style) ?? {},
    ))
      style[key] ??= value;
  return style;
}

/** How the text `view` is drawn, and what keeps its words from being whole at every text size. */
export function drawn(view: HostView, color: unknown) {
  const style = styleOf(view);
  const cut: string[] = [];
  for (
    let text: HostView | null = view;
    text && isText(text);
    text = text.parent
  ) {
    if (text.props.numberOfLines) cut.push('numberOfLines');
    if (text.props.allowFontScaling === false) cut.push('allowFontScaling');
    if (text.props.maxFontSizeMultiplier) cut.push('maxFontSizeMultiplier');
    if (text.props.adjustsFontSizeToFit) cut.push('adjustsFontSizeToFit');
  }
  const capitals = style.textTransform ?? 'none';
  const weight = String(style.fontWeight ?? '400');
  return {
    words:
      capitals === 'none'
        ? asRead(textOf(view))
        : `${asRead(textOf(view))} in ${String(capitals)}`,
    size: style.fontSize,
    weight: WEIGHTS[weight] ?? weight,
    color: sameColor(style.color, color) ? 'as it should be' : style.color,
    cut,
  };
}

/** What `drawn` gives for `words` in the look `look`. */
export const asLook = (words: string, { size, weight }: Look) => ({
  words,
  size,
  weight,
  color: 'as it should be',
  cut: [],
});

/** The headings in `root` that a screen reader reads as `name`. */
const headingsNamed = (root: HostView, name: string) =>
  within(root)
    // React Native's own name for the role, and the one of the web that it takes for the same.
    .queryAllByRole(/^head(er|ing)$/)
    .filter((view) => asRead(nameOf(view)) === name);

/** What a screen reader reads for each heading in `root`, top to bottom. */
export const headingNames = (root: HostView) =>
  within(root)
    .queryAllByRole(/^head(er|ing)$/)
    .map((view) => asRead(nameOf(view)));

/** A heading: what the screen reader reads and what is drawn, the same unless given as two. */
export type Heading = string | [read: string, drawn: string];

/** How each of `headings` is drawn in `root`, or what is wrong with it as a heading. */
export const headingsDrawn = (
  root: HostView,
  headings: readonly Heading[],
  { color }: Look,
) =>
  headings.map((heading) => {
    const [read, words] =
      typeof heading === 'string' ? [heading, heading] : heading;
    const found = headingsNamed(root, read);
    if (found.length !== 1) return `${found.length} headings read ${read}`;
    const texts = textsReading(found[0], words);
    if (texts.length !== 1) return `${read} draws ${texts.length} ${words}`;
    return drawn(texts[0], color);
  });

/** What `headingsDrawn` gives when each heading is as SHELL-160.1 and `look` say. */
export const inLook = (headings: readonly Heading[], look: Look) =>
  headings.map((heading) =>
    asLook(typeof heading === 'string' ? heading : heading[1], look),
  );

/** How each text in `root` that reads `words` is drawn, top to bottom, with its color as one of `colors`. */
export const textsDrawn = (
  root: HostView,
  words: string,
  colors: Record<string, unknown>,
) =>
  textsReading(root, words).map((view) => {
    const { words: written, size, weight } = drawn(view, undefined);
    const own = styleOf(view).color;
    const color = Object.keys(colors).find((key) =>
      sameColor(own, colors[key]),
    );
    return { words: written, size: Number(size), weight, color: color ?? own };
  });
