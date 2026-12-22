import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PeriodName } from '../../src/ui/period-name';

const FORTNIGHT = '2026年12月15日至2026年12月28日';
const MONTH = '2026年12月';
/** What the bar leaves the name on a screen 375 points wide. */
const ROOM = 200;

const nameBox = () =>
  screen.container.queryAll(
    (node) => typeof node.props.onLayout === 'function',
  )[0];
/** The width the name's box asks for; none when it is as wide as the line shown. */
const askedWidth = () => StyleSheet.flatten(nameBox().props.style).width;

async function boxIs(width: number) {
  await fireEvent(nameBox(), 'layout', { nativeEvent: { layout: { width } } });
}

async function textWants(width: number) {
  const [measuring] = screen.container.queryAll(
    (node) => typeof node.props.onTextLayout === 'function',
  );
  await fireEvent(measuring, 'textLayout', {
    nativeEvent: { lines: [{ width }] },
  });
}

const shownFontSize = (name: string) => {
  const [line] = screen
    .getAllByText(name, { includeHiddenElements: true })
    .filter((node) => node.props.numberOfLines === 1);
  return StyleSheet.flatten(line.props.style).fontSize;
};
const isMasked = () =>
  screen.container.queryAll((node) => String(node.type) === 'RNCMaskedView')
    .length > 0;

const named = (name: string) => (
  <PeriodName name={name} options={[]} onSelect={() => {}} />
);

test('shows a fortnight smaller instead of fading it, and a month at its full size again', async () => {
  await render(named(FORTNIGHT));
  await textWants(278);
  await boxIs(ROOM);

  const small = shownFontSize(FORTNIGHT);
  expect(small).toBeGreaterThanOrEqual(11);
  expect(small).toBeLessThan(16 * (ROOM / 278));
  expect(isMasked()).toBe(false);

  await screen.rerender(named(MONTH));
  await textWants(94);

  expect(shownFontSize(MONTH)).toBe(16);
  expect(askedWidth()).toBeUndefined();
  expect(isMasked()).toBe(false);
});

test('gives a fortnight all the room there is when the month before it took less', async () => {
  await render(named(MONTH));
  await textWants(94);
  await boxIs(94);

  await screen.rerender(named(FORTNIGHT));
  // Measured before the box has grown, the name is far too wide for it.
  await textWants(278);
  expect(askedWidth()).toBe(278);

  await boxIs(278);
  expect(shownFontSize(FORTNIGHT)).toBe(16);
  expect(isMasked()).toBe(false);
});
