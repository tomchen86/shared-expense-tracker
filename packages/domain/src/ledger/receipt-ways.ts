// The ways to set the amounts that stand between two rows beside them (LEDGER-503.1).
import { datesOf, type DatedRow } from './receipt-dates';
import { layOut, overlap, type Layout, type Loose } from './receipt-layout';
import type { ReceiptLine } from './receipt';
import { rowOf, type Line, type Row } from './receipt-row';

/** One way to set the amounts of a page. */
export interface Way {
  /** The row of each amount; undefined for one without a row, which has its own. */
  on: readonly (number | undefined)[];
  /** How far the amounts stand from their rows together, in rows. */
  distance: number;
}

/** A page, laid out. */
export interface Sheet extends Layout {
  page: number;
  /** Its rows with what stands on them for certain. */
  read: readonly Row[];
  /** The ways that count, the nearest first. */
  ways: readonly Way[];
}

/** An amount on a row, and how far below it. */
interface Moved {
  line: Line;
  off: number;
}

/** Whether two amounts are moved alike: bent paper moves them by about as much from row to row. */
const goesOn = (one: Moved, two: Moved, pitch: number) =>
  Math.abs(one.off - two.off) <=
  0.15 + (0.2 * Math.abs(one.line.place - two.line.place)) / pitch;

/** A way up to one of the amounts, or the start of them all. */
interface Step {
  before?: Step;
  /** The amount that it sets, and its row unless it has none. */
  set?: Moved & { row?: number };
  /** The last row with an amount. */
  last: number;
  /** So many amounts without a row, and so many labels that lack their amount. */
  lost: number;
  lacking: number;
  distance: number;
}

const START: Step = { last: -1, lost: 0, lacking: 0, distance: 0 };

const byWorth = (a: Step, b: Step) =>
  a.lost - b.lost || a.lacking - b.lacking || a.distance - b.distance;

/** So many ways are kept for each place of the last amount. */
const KEPT = 8;
/** So many rows apart, two amounts may be moved by whatever they like. */
const FAR = 7;

/** Whether an amount may stand on `row` after the ones before it, in the order of their words. */
function follows(
  before: Step,
  next: Moved,
  row: number,
  pitch: number,
): boolean {
  for (let one: Step | undefined = before; one; one = one.before) {
    const { set } = one;
    if (set?.row === undefined) continue;
    if (next.line.place - set.line.place > FAR * pitch) return true;
    if (set.row > row) return false;
    // Another column may be moved in another way.
    if (overlap(set.line, next.line))
      return set.row < row && goesOn(set, next, pitch);
  }
  return true;
}

/**
 * The ways to set the amounts that leave the fewest of them without a row and, of these, the
 * fewest rows without an amount that want one: the labels of a total, a subtotal or a payment.
 */
function waysOf(
  { rows, amounts, pitch }: Layout,
  wants: readonly boolean[],
): Way[] {
  if (!amounts.length) return [{ on: [], distance: 0 }];
  /** How many rows above each one want an amount. */
  const wanting = [0];
  for (const want of wants) wanting.push(wanting.at(-1)! + (want ? 1 : 0));

  let ways = [START];
  for (const { line, choices, isFixed } of amounts) {
    const extended = choices.map(({ row, off }) =>
      ways
        .filter((before) => follows(before, { line, off }, row, pitch))
        .map((before): Step => ({
          before,
          set: { line, off, row },
          last: Math.max(before.last, row),
          lost: before.lost,
          lacking:
            before.lacking +
            Math.max(0, wanting[row] - wanting[before.last + 1]),
          distance: before.distance + Math.abs(off),
        })),
    );
    if (!isFixed || !extended[0].length)
      extended.push(
        ways.map((before) => ({
          ...before,
          before,
          set: { line, off: 0 },
          lost: before.lost + 1,
        })),
      );
    ways = extended.flatMap((some) => some.sort(byWorth).slice(0, KEPT));
  }

  const whole = ways
    .map((step) => ({
      ...step,
      lacking: step.lacking + wanting[rows.length] - wanting[step.last + 1],
    }))
    .sort(byWorth);
  return whole
    .filter(
      ({ lost, lacking }) =>
        lost === whole[0].lost && lacking === whole[0].lacking,
    )
    .map((last) => {
      const on: (number | undefined)[] = [];
      for (let step: Step = last; step.before; step = step.before)
        on.push(step.set?.row);
      return { on: on.reverse(), distance: last.distance };
    });
}

/** Lays a page out, with the ways to set its amounts. */
export function sheetOf(
  lines: readonly ReceiptLine[],
  page: number,
  currency: string,
): Sheet {
  const layout = layOut(lines, currency);
  const read = layout.rows.map((row) => rowOf(page, row.lines, currency));
  const ways = waysOf(
    layout,
    read.map(
      ({ label, amounts }) =>
        !amounts.length && !!(label.total || label.subtotal || label.payment),
    ),
  );
  return { ...layout, page, read, ways };
}

/** So many ways to set the amounts of all pages are tried. */
const TRIED = 40;

/** The ways to set the amounts of all pages, one way for each page, the nearest first. */
export function waysTogether(sheets: readonly Sheet[]): Way[][] {
  let together: { ways: Way[]; distance: number }[] = [
    { ways: [], distance: 0 },
  ];
  for (const sheet of sheets)
    together = together
      .flatMap(({ ways, distance }) =>
        sheet.ways.map((way) => ({
          ways: [...ways, way],
          distance: distance + way.distance,
        })),
      )
      .sort((a, b) => a.distance - b.distance)
      .slice(0, TRIED);
  return together.map(({ ways }) => ways);
}

/** The rows of a page with its amounts set in one way. */
export function rowsIn(sheet: Sheet, way: Way, currency: string): Row[] {
  const { page, rows, amounts, read } = sheet;
  const beside = new Map<number, Line[]>();
  const alone: { place: number; row: Row }[] = [];
  amounts.forEach(({ line, isFixed }, index) => {
    if (isFixed) return;
    const at = way.on[index];
    if (at === undefined)
      alone.push({ place: line.place, row: rowOf(page, [line], currency) });
    else beside.set(at, [...(beside.get(at) ?? []), line]);
  });
  return [
    ...rows.map(({ place, lines }, at) => {
      const more = beside.get(at);
      if (!more) return { place, row: read[at] };
      const all = [...lines, ...more].sort((a, b) => a.left - b.left);
      return { place, row: rowOf(page, all, currency) };
    }),
    ...alone,
  ]
    .sort((a, b) => a.place - b.place)
    .map(({ row }) => row);
}

/**
 * The rows of a page whose amounts between two rows were not read. Such an amount still shows where
 * the column of the amounts is, and that the last one on a row beside it is the price of one.
 */
export function rowsWithout({ amounts, read }: Sheet): Row[] {
  const rows = [...read];
  for (const { line, choices, isFixed } of amounts)
    for (const { row: at } of isFixed ? [] : choices) {
      const row = rows[at];
      const last = row.amounts.at(-1);
      if (!last || last.right >= line.left) continue;
      const { minor } = line.amounts[0];
      const unread = { minor, right: line.right, isApart: true };
      const all = [...row.amounts, unread];
      rows[at] = { ...row, amounts: all, minor: undefined };
    }
  return rows;
}

/** The rows that a loose date may stand on beside amounts that are set in one way. */
function rowsFor(
  { line, choices }: Loose,
  { amounts, pitch }: Sheet,
  way: Way | undefined,
): number[] {
  const set = amounts.flatMap((one, index) => {
    const row = way
      ? way.on[index]
      : one.isFixed
        ? one.choices[0].row
        : undefined;
    const choice = one.choices.find((each) => each.row === row);
    return choice ? [{ line: one.line, off: choice.off }] : [];
  });
  const near = [
    ...set.filter((one) => one.line.place <= line.place).slice(-1),
    ...set.filter((one) => one.line.place > line.place).slice(0, 1),
  ];
  const fit = choices.filter(({ off }) =>
    near.every((one) => goesOn(one, { line, off }, pitch)),
  );
  return (fit.length ? fit : choices).map(({ row }) => row);
}

/**
 * The rows of a page with its dates, for LEDGER-510.1. A date between two rows may stand on either:
 * it is on the nearest one that it may stand on, or on the other one when `isOther`.
 */
export function datedRowsOf(
  sheet: Sheet,
  way: Way | undefined,
  isOther: boolean,
): DatedRow[] {
  const loose = sheet.dates.map((date) => {
    const [nearest, other] = rowsFor(date, sheet, way);
    return { row: isOther ? (other ?? nearest) : nearest, date };
  });
  return sheet.read.map(({ page, words, label, dates }, at) => ({
    page,
    words,
    label,
    dates: [
      ...dates,
      ...loose
        .filter(({ row }) => row === at)
        .flatMap(({ date }) => datesOf([date.line.text])),
    ],
  }));
}
