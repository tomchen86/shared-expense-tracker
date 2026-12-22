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

/** Reports how wide the name is at its full size and at its smallest, in either order. */
async function textWants(
  widths: { full: number; smallest: number },
  order: ('full' | 'smallest')[] = ['full', 'smallest'],
) {
  for (const size of order) {
    const measuring = screen.container.queryAll(
      (node) =>
        typeof node.props.onTextLayout === 'function' &&
        StyleSheet.flatten(node.props.style).fontSize ===
          (size === 'full' ? 16 : 11),
    )[0];
    // Without the measurement at the smallest size there is nothing to report to.
    if (measuring)
      await fireEvent(measuring, 'textLayout', {
        nativeEvent: { lines: [{ width: widths[size] }] },
      });
  }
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
  await textWants({ full: 278, smallest: 196 });
  await boxIs(ROOM);

  const small = shownFontSize(FORTNIGHT);
  expect(small).toBeGreaterThanOrEqual(11);
  expect(small).toBeLessThan(16 * (ROOM / 278));
  expect(isMasked()).toBe(false);

  await screen.rerender(named(MONTH));
  await textWants({ full: 94, smallest: 66 });

  expect(shownFontSize(MONTH)).toBe(16);
  expect(askedWidth()).toBeUndefined();
  expect(isMasked()).toBe(false);
});

test('gives a fortnight all the room there is when the month before it took less', async () => {
  await render(named(MONTH));
  await textWants({ full: 94, smallest: 66 });
  await boxIs(94);

  await screen.rerender(named(FORTNIGHT));
  // Measured before the box has grown, the name is far too wide for it.
  await textWants({ full: 278, smallest: 196 });
  expect(askedWidth()).toBe(278);

  await boxIs(278);
  expect(shownFontSize(FORTNIGHT)).toBe(16);
  expect(isMasked()).toBe(false);
});

test.each([
  // In proportion it would take 199 at the smallest size; iOS sets small text wider.
  { full: 290, smallest: 209 },
  // Android breaks a line that is over by a fraction, and its end is gone.
  { full: 285, smallest: 200.3 },
])(
  'fades a name that is too wide at the smallest size: $full, $smallest',
  async (widths) => {
    await render(named(FORTNIGHT));
    await textWants(widths);
    await boxIs(ROOM);

    expect(shownFontSize(FORTNIGHT)).toBe(11);
    expect(isMasked()).toBe(true);
  },
);

const ORDERS: ('full' | 'smallest')[][] = [
  ['full', 'smallest'],
  ['smallest', 'full'],
];

test.each(
  ORDERS.flatMap((order) => [
    { order, full: 240, smallest: 170, atLeast: 11.5 },
    // In proportion to its full size the name would be 12.5 here, and 205 wide in 200.
    { order, full: 250, smallest: 185, atLeast: 11 },
  ]),
)(
  'sizes a name by its width at both sizes, whichever comes first: $order, $full',
  async ({ order, full, smallest, atLeast }) => {
    await render(named(MONTH));
    await textWants({ full: 94, smallest: 66 }, order);
    await boxIs(ROOM);

    await screen.rerender(named(FORTNIGHT));
    await textWants({ full, smallest }, order);

    // Android leaves more to spare than iOS, because it rounds a size up to a whole pixel.
    const size = shownFontSize(FORTNIGHT);
    const drawnWidth = smallest + ((size - 11) / (16 - 11)) * (full - smallest);
    expect(size).toBeGreaterThanOrEqual(atLeast);
    expect(drawnWidth).toBeLessThanOrEqual(ROOM);
    expect(isMasked()).toBe(false);

    await screen.rerender(named(MONTH));
    await textWants({ full: 94, smallest: 66 }, order);
    expect(shownFontSize(MONTH)).toBe(16);
    expect(isMasked()).toBe(false);
  },
);
