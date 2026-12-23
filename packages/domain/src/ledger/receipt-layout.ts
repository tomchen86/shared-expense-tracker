// The printed rows of a page, from the places of its lines, and the amounts and dates that stand
// between two rows (LEDGER-503.1).
import type { ReceiptLine } from './receipt';
import { levelled, middle, type Placed } from './receipt-level';
import type { Line } from './receipt-row';
import { isMarkBehind, isMarkInFront, readCell } from './receipt-text';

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
/** Whether a line may be a piece of a number, or belongs to the one right beside it. */
const isPiece = (text: string) =>
  text.length < 16 &&
  (text.length === 1 ||
    NUMBER.test(text) ||
    isMarkInFront(text) ||
    isMarkBehind(text) ||
    /^(?:x\d+|ea|each)$/i.test(text));

const wide = ({ left, right }: Placed) => right - left;

/** Two lines side by side as one, when they are `apart` by so many of their letters. */
function joined(one: Placed, two: Placed, apart: number): Placed {
  const isDecimal =
    (/\d[.,]$/.test(one.text) && /^\d\d(?!\d)/.test(two.text)) ||
    (/\d$/.test(one.text) && /^[.,]\d\d(?!\d)/.test(two.text));
  // Anywhere else a number was cut, what is left of it is no amount: the mark keeps it from being one.
  const isCut = /[\d.,]$/.test(one.text) && /^[\d.,]/.test(two.text);
  const between = apart > 0.75 ? ' ' : isCut && !isDecimal ? '\u00a6' : '';
  // The longer one says more of the place: a mark stands where its amount does.
  const [first, second] = [one.text.length, two.text.length];
  return {
    text: one.text + between + two.text,
    left: Math.min(one.left, two.left),
    right: Math.max(one.right, two.right),
    place: (one.place * first + two.place * second) / (first + second),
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
      const letter = (wide(one) + wide(piece)) / letters;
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

/** Whether two lines stand above each other, so that they are not on one row. */
export const overlap = (one: Placed, two: Placed) =>
  Math.min(one.right, two.right) - Math.max(one.left, two.left) >
  0.3 * Math.min(wide(one), wide(two));

/** From top to bottom, the lines of two rows are no further apart than this many. */
const NEAR = 12;

/**
 * The lines, with each mark that has a column of its own right beside its amount, where it says the
 * same (LEDGER-502.1): `-` `12.00`, or `12.00` `CR`. So it stays with the amount on bent paper too,
 * though that moves the one further left by less.
 */
function withMarks(lines: readonly Line[], currency: string): Line[] {
  const used = new Set<Line>();
  const off = (one: Line, two: Line) => Math.abs(one.place - two.place);
  const marked = lines.map((line, at) => {
    if (!line.amounts.length) return line;
    const around = lines.slice(Math.max(0, at - NEAR), at + NEAR + 1);
    // What is nearer to the amount above or below it is on the row of that one.
    const others = around.filter(
      (other) => other.amounts.length > 0 && overlap(line, other),
    );
    const near = around.filter(
      (other) =>
        off(line, other) <= Math.max(line.tall, other.tall) &&
        others.every((one) => off(line, other) <= off(one, other)),
    );
    // Of what stands in one column only the nearest is on its row.
    const row = near
      .filter(
        (other) =>
          !near.some(
            (one) => off(line, one) < off(line, other) && overlap(one, other),
          ),
      )
      .sort((a, b) => a.left - b.left);
    const place = row.indexOf(line);
    let from = place;
    while (from > 0 && isMarkInFront(row[from - 1].text)) from -= 1;
    let to = place + 1;
    while (to < row.length && isMarkBehind(row[to].text)) to += 1;
    // Only at the end of a row does a mark belong to the amount in front of it.
    const front = row.slice(from, place);
    const behind = to < row.length ? [] : row.slice(place + 1);
    if (!front.length && !behind.length) return line;
    for (const mark of [...front, ...behind]) used.add(mark);
    const letter = wide(line) / line.text.length;
    const text = (marks: readonly Line[]) => marks.map((mark) => mark.text);
    const width = (marks: readonly Line[]) =>
      text(marks).join(' ').length * letter + marks.length * letter;
    return {
      ...line,
      ...readCell(
        [...text(front), line.text, ...text(behind)].join(' '),
        currency,
      ),
      left: line.left - width(front),
      right: line.right + width(behind),
    };
  });
  return marked.filter((line) => !used.has(line));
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
      const width = row.reduce((sum, one) => sum + wide(one), 0);
      const heights = row.reduce((sum, one) => sum + one.place * wide(one), 0);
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
    withMarks(
      join(levelled(page)).map((line) => ({
        ...line,
        ...readCell(line.text, currency),
      })),
      currency,
    ),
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
