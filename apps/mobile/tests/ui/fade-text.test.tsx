import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { FadeText } from '../../src/ui/fade-text';

const FONT_SIZE = 34;

/** Shows the text, then reports how wide it wants to be and how wide its box is, as the native layout does. */
async function showText(
  props: { minFontSize?: number; expanded?: boolean },
  { box, text }: { box: number; text: number },
) {
  await render(
    <FadeText style={{ fontSize: FONT_SIZE }} {...props}>
      Brisbane
    </FadeText>,
  );
  const [measuring] = screen.container.queryAll(
    (node) => typeof node.props.onTextLayout === 'function',
  );
  await fireEvent(measuring, 'textLayout', {
    nativeEvent: { lines: [{ width: text }] },
  });
  const [container] = screen.container.queryAll(
    (node) => typeof node.props.onLayout === 'function',
  );
  await fireEvent(container, 'layout', {
    nativeEvent: { layout: { width: box } },
  });
}

const shownLine = () => screen.getByText('Brisbane');
const shownFontSize = () =>
  StyleSheet.flatten(shownLine().props.style).fontSize;
const isMasked = () =>
  screen.container.queryAll((node) => String(node.type) === 'RNCMaskedView')
    .length > 0;

test('leaves text that fits as it is', async () => {
  await showText({}, { box: 200, text: 100 });

  expect(shownFontSize()).toBe(FONT_SIZE);
  expect(shownLine().props.numberOfLines).toBe(1);
  expect(isMasked()).toBe(false);
});

test('fades the end of text that does not fit', async () => {
  await showText({}, { box: 200, text: 400 });

  expect(shownFontSize()).toBe(FONT_SIZE);
  expect(shownLine().props.ellipsizeMode).toBe('clip');
  expect(isMasked()).toBe(true);
});

test('shrinks text that does not fit, down to its minimum, before it fades', async () => {
  await showText({ minFontSize: 24 }, { box: 300, text: 400 });

  expect(shownFontSize()).toBeCloseTo(FONT_SIZE * 0.75 * 0.98);
  expect(isMasked()).toBe(false);
});

test('fades text that does not fit at its minimum size', async () => {
  await showText({ minFontSize: 24 }, { box: 200, text: 400 });

  expect(shownFontSize()).toBeCloseTo(24);
  expect(isMasked()).toBe(true);
});

test('wraps expanded text at the size its line uses, with no fade', async () => {
  await showText({ minFontSize: 24, expanded: true }, { box: 200, text: 400 });

  expect(shownFontSize()).toBeCloseTo(24);
  expect(shownLine().props.numberOfLines).toBeUndefined();
  expect(isMasked()).toBe(false);
});

/** A line that starts with `kept`, wide enough to need `text`, of which the kept part takes `start`. */
async function showKept({
  box,
  text,
  start,
}: {
  box: number;
  text: number;
  start: number;
}) {
  await render(
    <FadeText style={{ fontSize: FONT_SIZE }} keepInSight="Bris">
      Brisbane
    </FadeText>,
  );
  const measuring = screen.container.queryAll(
    (node) => typeof node.props.onTextLayout === 'function',
  );
  for (const [index, width] of [text, start].entries())
    await fireEvent(measuring[index], 'textLayout', {
      nativeEvent: { lines: [{ width }] },
    });
  const [container] = screen.container.queryAll(
    (node) => typeof node.props.onLayout === 'function',
  );
  await fireEvent(container, 'layout', {
    nativeEvent: { layout: { width: box } },
  });
}

test('shrinks a line that does not fit until the part to keep in sight is clear of the fade', async () => {
  await showKept({ box: 200, text: 400, start: 160 });

  expect(shownFontSize()).toBeCloseTo(FONT_SIZE * (150 / 160) * 0.98);
  expect(isMasked()).toBe(true);
});

test('keeps the size of a line whose part to keep in sight is clear of the fade already', async () => {
  await showKept({ box: 200, text: 400, start: 100 });
  expect(shownFontSize()).toBe(FONT_SIZE);
  expect(isMasked()).toBe(true);
});

test('leaves a line that fits as it is, whatever is to be kept in sight', async () => {
  await showKept({ box: 200, text: 190, start: 190 });
  expect(shownFontSize()).toBe(FONT_SIZE);
  expect(isMasked()).toBe(false);
});

test('needs no room for a fade when nothing follows the part to keep in sight', async () => {
  await showKept({ box: 200, text: 400, start: 400 });

  expect(shownFontSize()).toBeCloseTo(FONT_SIZE * 0.5 * 0.98);
  expect(isMasked()).toBe(false);
});
