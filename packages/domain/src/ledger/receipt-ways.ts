// The ways to set the amounts that stand between two rows beside them (LEDGER-503.1).
import { datesIn, type DatedRow } from './receipt-dates';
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

/** A way up to one of the amounts. */
interface Step extends Moved {
  before?: Step;
  row?: number;
  /** The last row with an amount. */
  last: number;
  /** So many amounts without a row, and so many labels that lack their amount. */
  lost: number;
  lacking: number;
  distance: number;
}

const byWorth = (a: Step, b: Step) =>
  a.lost - b.lost || a.lacking - b.lacking || a.distance - b.distance;

/** So many ways are kept for each place of the last amount. */
const KEPT = 16;
/** So many rows apart, two amounts may be moved by whatever they like. */
const FAR = 7;

/** Whether an amount may stand on `row` after the ones before it, in the order of their words. */
function follows(
  before: Step | undefined,
  next: Step,
  row: number,
  pitch: number,
): boolean {
  for (let one = before; one; one = one.before) {
    if (one.row === undefined) continue;
    if (next.line.place - one.line.place > FAR * pitch) return true;
    if (one.row > row) return false;
    // Another column may be moved in another way.
    if (overlap(one.line, next.line))
      return one.row < row && goesOn(one, next, pitch);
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

  let ways: (Step | undefined)[][] = [[undefined]];
  for (const { line, choices, isFixed } of amounts) {
    const after = (before: Step | undefined): Step => ({
      before,
      line,
      off: 0,
      last: before?.last ?? -1,
      lost: before?.lost ?? 0,
      lacking: before?.lacking ?? 0,
      distance: before?.distance ?? 0,
    });
    const extended = choices.map(({ row, off }) =>
      ways.flat().flatMap((before) => {
        const step: Step = { ...after(before), row, off };
        if (!follows(before, step, row, pitch)) return [];
        if (row > step.last) {
          step.lacking += wanting[row] - wanting[step.last + 1];
          step.last = row;
        }
        step.distance += Math.abs(off);
        return [step];
      }),
    );
    if (!isFixed || !extended[0].length)
      extended.push(
        ways.flat().map((before) => {
          const step = after(before);
          return { ...step, lost: step.lost + 1 };
        }),
      );
    ways = extended.map((some) => some.sort(byWorth).slice(0, KEPT));
  }

  const whole = ways
    .flat()
    .flatMap((step) => step ?? [])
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
      for (let step: Step | undefined = last; step; step = step.before)
        on.push(step.row);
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
  return sheet.read.map(({ page, words, dates }, at) => ({
    page,
    words,
    dates: [
      ...dates,
      ...loose
        .filter(({ row }) => row === at)
        .flatMap(({ date }) => datesIn(date.line.text)),
    ],
  }));
}
