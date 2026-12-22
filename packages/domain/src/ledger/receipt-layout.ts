// The printed rows of a page, from the places of its lines, and the amounts and dates that stand
// between two rows (LEDGER-503.1).
import type { ReceiptLine } from './receipt';
import { isCurrencyCode } from './receipt-labels';
import { levelled, middle, type Placed } from './receipt-level';
import type { Line } from './receipt-row';
import { readCell } from './receipt-text';

/** An amount or a date alone in its line, which bent paper moves away from its row. */
export interface Loose {
  line: Line;
  /** The rows that it may stand on, the nearest first, and how far below each it is, in rows. */
  choices: readonly { row: number; off: number }[];
  /** Whether it stands on the first of them for certain. */
  isFixed: boolean;
}

export interface Layout {
  /** From top to bottom, the lines of each from left to right. */
  rows: readonly { place: number; lines: readonly Line[] }[];
  /** The amounts beside the rows, from top to bottom. Those that are fixed are in `rows` too. */
  amounts: readonly Loose[];
  /** The dates that stand between two rows. */
  dates: readonly Loose[];
  /** The usual distance between two rows. */
  pitch: number;
}

/** An amount within this part of the distance between two rows from one of them stands on it. */
const ON_ROW = 0.25;
/** One further than this from every row has a row of its own. */
const OFF_ROW = 0.75;

const NUMBER = /^[^a-z]{0,3}\d[^a-z]*$/i;
/** What belongs to a number beside it: a mark, a sign, a letter for tax, or a unit. */
const BESIDE_NUMBER =
  /^(?:[^a-z\d\s]|[a-z]{0,3}[$\u00a2-\u00a5\u0e3f\u20a0-\u20cf]|[a-z]|x\d+|cr|dr|am|pm|kg|ml|ea|each)$/i;
const isPiece = (text: string) =>
  text.length < 16 &&
  (NUMBER.test(text) || BESIDE_NUMBER.test(text) || isCurrencyCode(text));

/** Two lines side by side as one, when they are `apart` by so many of their letters. */
function joined(one: Placed, two: Placed, apart: number): Placed {
  const isDecimal =
    (/\d[.,]$/.test(one.text) && /^\d\d(?!\d)/.test(two.text)) ||
    (/\d$/.test(one.text) && /^[.,]\d\d(?!\d)/.test(two.text));
  // Anywhere else a number was cut, what is left of it is no amount: the mark keeps it from being one.
  const isCut = /[\d.,]$/.test(one.text) && /^[\d.,]/.test(two.text);
  const between = apart > 0.75 ? ' ' : isCut && !isDecimal ? '\u00a6' : '';
  return {
    text: one.text + between + two.text,
    left: Math.min(one.left, two.left),
    right: Math.max(one.right, two.right),
    place: (one.place + two.place) / 2,
    tall: Math.max(one.tall, two.tall),
  };
}

/** The lines, with the pieces of one number that recognition cut as one (LEDGER-502.1). */
function join(lines: readonly Placed[]): Placed[] {
  const pieces = lines.filter(({ text }) => isPiece(text));
  const whole: Placed[] = [];
  // From left to right, so that each piece is joined to all that stands before it.
  for (const piece of pieces.sort((a, b) => a.left - b.left)) {
    let nearest = -1;
    let least = 1.6;
    whole.forEach((one, index) => {
      const letters = one.text.length + piece.text.length;
      const letter =
        (one.right - one.left + piece.right - piece.left) / letters;
      const apart = (piece.left - one.right) / letter;
      if (
        Math.abs(one.place - piece.place) >
          0.5 * Math.max(one.tall, piece.tall) ||
        apart < -1.2 ||
        apart > least ||
        !/\d/.test(one.text + piece.text)
      )
        return;
      nearest = index;
      least = apart;
    });
    if (nearest < 0) whole.push(piece);
    else whole[nearest] = joined(whole[nearest], piece, least);
  }
  return [...lines.filter(({ text }) => !isPiece(text)), ...whole].sort(
    (a, b) => a.place - b.place,
  );
}

/** So many amounts, from all over the page, say how far their column leans. */
const TELLING = 40;

/**
 * How much further right the column of the amounts stands at the foot of the page than at its head.
 * On a photo that leans the columns lean too, and most on a long receipt.
 */
function skewOf(lines: readonly Line[]): number {
  const amounts = lines.filter(({ kind }) => kind === 'amount');
  // The price of one stands left of another amount, in a column of its own.
  const last = amounts.filter(
    (one, at) =>
      !amounts
        .slice(Math.max(0, at - 4), at + 5)
        .some(
          (other) =>
            other.left > one.right &&
            Math.abs(other.place - one.place) < 0.5 * one.tall,
        ),
  );
  const every = Math.ceil(last.length / TELLING);
  const some = last.filter((_, at) => at % every === 0);
  // Among so few, one amount in another column would count too much.
  if (some.length < 5) return 0;
  const slopes = some.flatMap((one, at) =>
    some
      .slice(at + 1)
      .map((two) => (two.right - one.right) / (two.place - one.place))
      // Anything steeper leads from one column to another.
      .filter((slope) => Math.abs(slope) < 1),
  );
  return middle(slopes.sort((a, b) => a - b)) ?? 0;
}

/** The lines, moved sideways so that the columns stand upright. */
function upright(lines: readonly Line[]): Line[] {
  const skew = skewOf(lines);
  return lines.map((line) => {
    const aside = skew * (line.place - 0.5);
    return { ...line, left: line.left - aside, right: line.right - aside };
  });
}

/** Whether two lines stand above each other, so that they are not on one row. */
export const overlap = (one: Placed, two: Placed) =>
  Math.min(one.right, two.right) - Math.max(one.left, two.left) >
  0.3 * Math.min(one.right - one.left, two.right - two.left);

interface PlacedRow {
  place: number;
  lines: Line[];
}

/** Lines, from top to bottom, by the row they stand on: the nearest ones first. */
function gather(lines: readonly Line[]): PlacedRow[] {
  const rowOf = lines.map((_, index) => index);
  const rows = lines.map((line) => [line]);
  const gaps = lines
    .slice(1)
    .map((line, index) => ({ index, gap: line.place - lines[index].place }))
    .sort((a, b) => a.gap - b.gap);
  for (const { index, gap } of gaps) {
    const far = 0.5 * Math.max(lines[index].tall, lines[index + 1].tall);
    if (gap > far) continue;
    const [one, two] = [rowOf[index], rowOf[index + 1]];
    if (
      rows[two].at(-1)!.place - rows[one][0].place > far ||
      rows[one].some((a) => rows[two].some((b) => overlap(a, b)))
    )
      continue;
    rows[one].push(...rows[two]);
    rows[two] = [];
    for (let at = index + 1; rowOf[at] === two; at += 1) rowOf[at] = one;
  }
  return rows
    .filter((row) => row.length)
    .map((row) => {
      const width = row.reduce((sum, one) => sum + one.right - one.left, 0);
      const heights = row.reduce(
        (sum, one) => sum + one.place * (one.right - one.left),
        0,
      );
      return { place: width ? heights / width : row[0].place, lines: row };
    });
}

/**
 * The usual distance from one of these lines to the next one in its column, from top to bottom;
 * `Infinity` when none stands below another.
 */
function usual(lines: readonly Line[], least: number): number {
  const gaps = lines.flatMap((line, at) => {
    const next = lines
      .slice(at + 1, at + 9)
      .find(
        (other) => other.place - line.place > least && overlap(line, other),
      );
    return next ? [next.place - line.place] : [];
  });
  return gaps.length ? middle(gaps.sort((a, b) => a - b)) : Infinity;
}

/** Puts the lines of a page on its rows. */
export function layOut(page: readonly ReceiptLine[], currency: string): Layout {
  const lines = upright(
    join(levelled(page)).map((line): Line => ({
      ...line,
      ...readCell(line.text, currency),
    })),
  );
  const words = lines.filter(({ kind }) => kind === 'words');
  const worded = gather(words);
  const moving = lines.filter(
    ({ kind }) => kind === 'amount' || kind === 'date',
  );
  const tall = middle(lines.map((line) => line.tall).sort((a, b) => a - b));
  const pitch = Math.min(
    usual(words, 0.4 * tall),
    usual(moving, 0.4 * tall),
    2.5 * tall,
  );

  // What moves goes with the row above it or with the one below.
  let next = 0;
  const near = moving.map((line) => {
    while (next < worded.length && worded[next].place <= line.place) next += 1;
    // The distance between these two rows, or the usual one where a row is missing.
    const from = Math.min(Math.max(next - 1, 0), worded.length - 2);
    const gap = worded[from + 1]?.place - worded[from]?.place;
    const distance = gap < 1.6 * pitch ? gap : pitch;
    const choices = worded
      .slice(Math.max(next - 1, 0), next + 1)
      .map((row) => ({ row, off: (line.place - row.place) / distance }))
      .filter(
        ({ row, off }) =>
          Math.abs(off) <= OFF_ROW &&
          !row.lines.some((word) => overlap(word, line)),
      )
      .sort((a, b) => Math.abs(a.off) - Math.abs(b.off));
    const isFixed = choices.length > 0 && Math.abs(choices[0].off) <= ON_ROW;
    return { line, choices: isFixed ? [choices[0]] : choices, isFixed };
  });
  const alone = near.filter(({ choices }) => !choices.length);
  const rows = [...worded, ...gather(alone.map(({ line }) => line))].sort(
    (a, b) => a.place - b.place,
  );
  const index = new Map(rows.map((row, at) => [row, at]));
  const loose = near
    .filter(({ choices }) => choices.length)
    .map(({ line, choices, isFixed }) => ({
      line,
      choices: choices.map(({ row, off }) => ({ row: index.get(row)!, off })),
      isFixed,
    }));

  for (const { line, choices, isFixed } of loose)
    if (isFixed) rows[choices[0].row].lines.push(line);
  for (const bit of lines.filter(({ kind }) => kind === 'bit')) {
    const off = ({ place }: PlacedRow) => Math.abs(place - bit.place);
    const [nearest] = rows
      .filter((row) => off(row) <= 0.5 * pitch)
      .sort((a, b) => off(a) - off(b));
    nearest?.lines.push(bit);
  }
  for (const row of rows) row.lines.sort((a, b) => a.left - b.left);
  return {
    rows,
    amounts: loose.filter(({ line }) => line.kind === 'amount'),
    dates: loose.filter(
      ({ line, isFixed }) => line.kind === 'date' && !isFixed,
    ),
    pitch,
  };
}
