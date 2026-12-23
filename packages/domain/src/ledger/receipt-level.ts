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

/** How tall the text of a line is: the box of one that leans is taller. */
const tallOf = ({ slope, width, height }: ReceiptLine) =>
  Math.max(height - Math.abs(slope) * width, height * 0.4);

/**
 * How long a line is, in heights of its text. Recognition misses the end of a line by about a tenth
 * of such a height, so that it knows the slope of a long line better than that of a short one. To
 * most that fall by less than 0.002 of the page it gives a slope of 0, however small their text is:
 * a 0 says no more than if the text were 0.02 tall.
 */
const lengthOf = (line: ReceiptLine) =>
  line.width / Math.max(tallOf(line), line.slope ? 0.001 : 0.02);

/** From the first line of a page to its last the lean may bend at so many steps. */
const STEPS = 10;

/** A line whose end misses the lean by more heights of its text than this was misread. */
const MISREAD = 0.5;

/**
 * How a lean is fitted to the slopes, round after round: by how many heights of its text the end of a
 * line may miss it, or else it does not count, and what a bend costs. At first the lean hardly bends,
 * or two lines misread at one end of the page would bend it there.
 */
const ROUNDS = [
  { reach: Infinity, stiff: 1e5 },
  { reach: 3 * MISREAD, stiff: 1000 },
  { reach: MISREAD, stiff: 100 },
  { reach: MISREAD, stiff: 100 },
];

/** The unknowns of as many equations: the last number of each is what the others add up to. */
function solve(equations: readonly number[][]): number[] {
  const sum = equations.length;
  equations.forEach((one, at) => {
    for (const other of equations) {
      const times = other === one ? 0 : other[at] / one[at];
      for (let index = at; index <= sum; index += 1)
        other[index] -= times * one[index];
    }
  });
  return equations.map((one, at) => one[sum] / one[at]);
}

/**
 * The lean of a page: the one that fits the slopes of its lines best and changes as smoothly as
 * paper curls. The lines around a row are not enough to say it. On a narrow receipt all of them are
 * short, and one slope misread there would set the names beside the amounts of the next rows.
 */
function leanOf(lines: readonly ReceiptLine[]): Lean {
  const heights = lines.map(({ y, height }) => y + height / 2);
  const top = Math.min(...heights);
  const extent = Math.max(0.01, Math.max(...heights) - top);
  /**
   * The step that a height comes after, and by what part of one. On curled paper the first and the
   * last line have their places beyond the heights where they stand on the photo: the lean goes on.
   */
  const stepOf = (height: number) => {
    const at = Math.min(Math.max((height - top) / extent, -1), 2) * STEPS;
    const from = Math.min(Math.max(Math.floor(at), 0), STEPS - 1);
    return { from, part: at - from };
  };
  let leans: readonly number[] = Array.from({ length: STEPS + 1 }, () => 0);
  const lean: Lean = (height) => {
    const { from, part } = stepOf(height);
    return leans[from] + (leans[from + 1] - leans[from]) * part;
  };
  /** By how many heights of its text the end of a line misses the lean at its place. */
  const missOf = (line: ReceiptLine, place: number) =>
    Math.abs(line.slope - lean(place)) * lengthOf(line);

  /** Fits the lean. If it changes by one over the height of a page, that costs `steady`. */
  const fit = (steady: number) => {
    for (const { reach, stiff } of ROUNDS) {
      const equations = leans.map(() => [...leans, 0].fill(0));
      /** That the leans from this step on, each times its share, should add up to `sum`. */
      const want = (
        weight: number,
        sum: number,
        from: number,
        ...shares: readonly number[]
      ) =>
        shares.forEach((share, row) => {
          const equation = equations[from + row];
          shares.forEach((other, column) => {
            equation[from + column] += weight * share * other;
          });
          equation[STEPS + 1] += weight * share * sum;
        });
      for (const line of lines) {
        const place = placeOf(line, lean);
        const miss = missOf(line, place) / reach;
        if (miss >= 1) continue;
        const { from, part } = stepOf(place);
        const weight = (lengthOf(line) * (1 - miss ** 2)) ** 2;
        want(weight, line.slope, from, 1 - part, part);
      }
      leans.forEach((last, step) => {
        if (step > 0) want((steady * STEPS) / extent ** 2, 0, step - 1, -1, 1);
        if (step > 1) want(stiff, 0, step - 2, 1, -2, 1);
        // When no slope counts, the lean stays about what it was.
        want(1e-6, last, step, 1);
      });
      leans = solve(equations);
    }
  };

  fit(0);
  // Over the height of a page the lean of paper changes by a few tenths at most. The more the slopes
  // miss even the lean that fits them best, the less do a few rows say that theirs changes faster.
  const misses = lines.map((line) =>
    Math.min(missOf(line, placeOf(line, lean)), MISREAD),
  );
  const squares = misses.reduce((sum, miss) => sum + miss ** 2, 0);
  fit((30 * squares) / Math.max(1, lines.length));
  return lean;
}

/** In whatever order they come, the same lines are read the same way. */
const inOrder = (a: ReceiptLine, b: ReceiptLine) =>
  a.y - b.y ||
  a.x - b.x ||
  a.width - b.width ||
  Number(a.text > b.text) - Number(a.text < b.text);

/**
 * The lines of a page in their places, from top to bottom, without those that run up or down it and
 * those with a number that no line on a page can have.
 */
export function levelled(page: readonly ReceiptLine[]): Placed[] {
  const lines = page
    .map((line) => ({ ...line, text: cleanLine(line.text) }))
    .filter(
      ({ text, x, y, width, height, slope }) =>
        text &&
        [x, y, width, height, slope].every((value) => Math.abs(value) < 2) &&
        (height < 2 * width || text.length < 4),
    )
    .sort(inOrder);
  const lean = leanOf(lines);
  return lines
    .map((line) => ({
      text: line.text,
      left: line.x,
      right: line.x + line.width,
      place: placeOf(line, lean),
      tall: tallOf(line),
    }))
    .sort((a, b) => a.place - b.place);
}
