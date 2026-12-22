// The lines of a page where they would stand if the page were level (LEDGER-503.1). A photo leans,
// and its paper curls, so that the lean changes down the page.
import type { ReceiptLine } from './receipt';
import { cleanLine } from './receipt-text';

/** A line in its place: places are fractions of the page. */
export interface Placed {
  /** As `cleanLine` gives it. */
  text: string;
  left: number;
  right: number;
  /** The height of its middle, from the top. */
  place: number;
  /** How tall its text is. */
  tall: number;
}

/** The one in the middle, or the first of the two there; undefined when there is none. */
export const middle = (sorted: readonly number[]) =>
  sorted[Math.floor((sorted.length - 1) / 2)];

/** A lean for each height of the page, from the top: how far the text falls over the page's width. */
type Lean = (height: number) => number;

/** Where the middle of a line stands on the level page, which turns around its own middle. */
function placeOf({ x, y, width, height }: ReceiptLine, lean: Lean): number {
  const printed = y + height / 2;
  const away = x + width / 2 - 0.5;
  let place = printed;
  for (let round = 0; round < 3; round += 1)
    place = printed - lean(place) * away;
  return place;
}

/** How much of the page around a row says how far it leans. */
const AROUND = 0.12;
/** So many heights have a lean of their own; it goes evenly from one to the next. */
const STEPS = 17;

/**
 * The lean of a page, from the slopes of its lines. At each height it is on the straight line that
 * fits the slopes around there best: wide lines count most, and a slope far off was misread.
 */
function leanOf(lines: readonly ReceiptLine[]): Lean {
  const slopes = lines.map(({ slope }) => slope);
  const least = Math.min(...slopes);
  if (!lines.length || Math.max(...slopes) - least < 1e-4)
    return () => (lines.length ? least : 0);
  // Recognition says 0 for a short line whose slope it cannot tell.
  const telling = lines.filter(
    ({ slope, width }) => slope !== 0 || width > 0.12,
  );
  let leans: readonly number[] = Array.from({ length: STEPS + 1 }, () => 0);
  const lean: Lean = (height) => {
    const at = Math.min(Math.max(height, 0), 0.9999) * STEPS;
    const from = Math.floor(at);
    return leans[from] + (leans[from + 1] - leans[from]) * (at - from);
  };
  for (let round = 0; round < 3; round += 1) {
    const points = telling.map((line) => ({
      place: placeOf(line, lean),
      slope: line.slope,
      weight: line.width ** 2,
    }));
    leans = leans.map((_, step) => leanAt(points, step / STEPS));
  }
  return lean;
}

/** The lean at one height, from the slopes of the lines at their places. */
function leanAt(
  points: readonly { place: number; slope: number; weight: number }[],
  height: number,
): number {
  const near = points.map(({ place, slope, weight }) => {
    const away = Math.min(1, Math.abs(place - height) / AROUND);
    // The rest of the page counts a little, for a height without lines.
    return {
      x: place - height,
      slope,
      weight: weight * ((1 - away ** 3) ** 3 + 0.002),
    };
  });
  let level = 0;
  let change = 0;
  // Three rounds, each without the slopes too far from the line of the last.
  for (const reach of [Infinity, 0.03, 0.015]) {
    let [sum, sumX, sumY, sumXX, sumXY] = [0, 0, 0, 0, 0];
    for (const { x, slope, weight } of near) {
      const miss = Math.abs(slope - level - change * x) / reach;
      if (miss >= 1) continue;
      const counts = weight * (1 - miss ** 2) ** 2;
      sum += counts;
      sumX += counts * x;
      sumY += counts * slope;
      sumXX += counts * x * x;
      sumXY += counts * x * slope;
    }
    if (!sum) break;
    // Lines at about one height do not say how the lean changes: then it hardly does.
    const steady = sum * (0.06 * AROUND) ** 2;
    change = (sum * sumXY - sumX * sumY) / (sum * (sumXX + steady) - sumX ** 2);
    level = (sumY - change * sumX) / sum;
  }
  return level;
}

/** In whatever order they come, the same lines are read the same way. */
const inOrder = (a: ReceiptLine, b: ReceiptLine) =>
  a.y - b.y ||
  a.x - b.x ||
  a.width - b.width ||
  Number(a.text > b.text) - Number(a.text < b.text);

/** The lines of a page in their places, from top to bottom, without those that run up or down it. */
export function levelled(page: readonly ReceiptLine[]): Placed[] {
  const lines = page
    .map((line) => ({ ...line, text: cleanLine(line.text) }))
    .filter(
      ({ text, width, height }) =>
        text && (height < 2 * width || text.length < 4),
    )
    .sort(inOrder);
  const lean = leanOf(lines);
  return lines
    .map((line) => ({
      text: line.text,
      left: line.x,
      right: line.x + line.width,
      place: placeOf(line, lean),
      // The box of a line that leans is taller than its text.
      tall: Math.max(
        line.height - Math.abs(line.slope) * line.width,
        line.height * 0.4,
      ),
    }))
    .sort((a, b) => a.place - b.place);
}
