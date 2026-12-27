import { StyleSheet } from 'react-native';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { nameOf, phoneDatabase, setPhoneClock } from './ledger-expense-app';
import { iconsIn } from './shell-actions-app';
import { settle } from './shell-appearance-app';
import { nativeViews, navigationBars, startApp, tab } from './shell-tabs-app';
import type { Database, SqlExecutor, SqlValue } from '../../src/storage';

// The expense list tests start the app as the expense form tests do
// (ledger-expense-app) and add expenses through New Expense. They read the expense
// list and an expense's details from what the app shows: the lines of text, top to
// bottom, the color dots, the buttons and the names a screen reader reads, and the items the
// details hand to the native navigation bar on iOS. A test can hold the app's reads
// to see a screen before its data arrives.

type HostView = ReturnType<typeof nativeViews>[number];

export const EMPTY_LIST =
  'No expenses to display. Add a personal expense or get involved in a group expense.';
export const NOT_FOUND = 'Expense not found.';
export const NO_EXPENSE_ID = '00000000-0000-4000-8000-000000000000';

// The phone database

let beforeRead: (sql: string) => Promise<void> = () => Promise.resolve();
// Null while no test holds transactions: they then start at once, as they do on the phone.
let transactionGate: Promise<void> | null = null;
const damaged = () => new Error('database disk image is malformed');

/** The phone database in `file`, as ledger-expense-app opens it, its reads and the start of its transactions behind gates. */
export function phoneDatabaseWithReads(file: string): Database {
  const database = phoneDatabase(file);
  return {
    ...database,
    all: async <T,>(sql: string, parameters?: readonly SqlValue[]) => {
      await beforeRead(sql);
      return database.all<T>(sql, parameters);
    },
    transaction: <T,>(work: (transaction: SqlExecutor) => Promise<T>) =>
      transactionGate === null
        ? database.transaction(work)
        : transactionGate.then(() => database.transaction(work)),
  };
}

export function allowReads() {
  beforeRead = () => Promise.resolve();
  transactionGate = null;
}

/**
 * Holds every transaction that starts from now on, before it reads or writes anything,
 * until the test lets them go on or fails them; a transaction that starts after that runs
 * as usual.
 */
export function holdTransactions() {
  let release!: () => void;
  let fail!: () => void;
  const held = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = () => reject(damaged());
  });
  held.catch(() => undefined);
  transactionGate = held;
  const done = () => {
    transactionGate = null;
  };
  return {
    release: () =>
      act(async () => {
        done();
        release();
      }),
    fail: () =>
      act(async () => {
        done();
        fail();
      }),
  };
}

/**
 * Fails every read outside a transaction, or only those of the table `table`, as
 * a damaged database does, until the test allows reads again.
 */
export function failReads(table?: string) {
  beforeRead = (sql) =>
    table === undefined || new RegExp(`\\b${table}\\b`).test(sql)
      ? Promise.reject(damaged())
      : Promise.resolve();
}

/** Holds every read outside a transaction until the test lets the reads through or fails them. */
export function holdReads() {
  let release!: () => void;
  let fail!: () => void;
  const held = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = () => reject(damaged());
  });
  held.catch(() => undefined);
  beforeRead = () => held;
  return {
    release: () => act(async () => release()),
    fail: () => act(async () => fail()),
  };
}

/**
 * Holds every read outside a transaction that starts from now on, each until the test lets
 * it go: `release(count)` lets the first `count` held reads go on, in the order they started,
 * or `count` of them after the first `past`, and every read that starts after that runs as usual.
 * `held()` counts those still held.
 */
export function holdReadsInTurn() {
  const held: (() => void)[] = [];
  beforeRead = () =>
    new Promise<void>((resolve) => {
      held.push(resolve);
    });
  return {
    held: () => held.length,
    release: (count: number, past = 0) =>
      act(async () => {
        beforeRead = () => Promise.resolve();
        for (const go of held.splice(past, count)) go();
      }),
  };
}

/**
 * Holds every read that starts from now on and looks for a store by its name alone, as the
 * category of a scanned store is found (LEDGER-664.1). The reads of the recent stores and of the
 * expenses, which have a store's address too, run as usual. `held()` counts those still held, and
 * `release` lets them go on in the order they started, and all later ones run as usual.
 *
 * It knows the look-up by the columns in its SQL: one that reads `storeAddress` too is not held,
 * and the pattern here then has to change with it.
 */
export function holdStoreLookups() {
  const held: (() => void)[] = [];
  beforeRead = (sql) =>
    /\bstoreName\b/.test(sql) && !/\bstoreAddress\b/.test(sql)
      ? new Promise<void>((resolve) => {
          held.push(resolve);
        })
      : Promise.resolve();
  return {
    held: () => held.length,
    release: () =>
      act(async () => {
        beforeRead = () => Promise.resolve();
        for (const go of held.splice(0)) go();
      }),
  };
}

/** Starts the app at `url`, in Taipei on 2026-10-30, as startExpenses does at `/`. */
export async function startExpensesAt(url: string) {
  jest.useFakeTimers();
  setPhoneClock('Asia/Taipei', '2026-10-30T04:00:00Z');
  const app = await startApp(url);
  setPhoneClock('Asia/Taipei', '2026-10-30T04:00:00Z');
  await settle();
  return app;
}

// Texts

const textOf = (node: HostView | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

/** A text as a reader sees it: any run of spaces, no-break ones too, as one space. */
export const asRead = (text: string) => text.replace(/\s+/g, ' ').trim();

function insideText(view: HostView, root: HostView) {
  for (let outer = view.parent; outer && outer !== root; outer = outer.parent)
    if (String(outer.type) === 'Text') return true;
  return false;
}

/** Whether `view` or a view around it is fully transparent, as text kept only to measure it is. */
function isInvisible(view: HostView) {
  for (let node: HostView | null = view; node; node = node.parent)
    if (StyleSheet.flatten(node.props.style)?.opacity === 0) return true;
  return false;
}

/**
 * The texts inside `root` that draw exactly `text` where it can be seen, also under a view a
 * screen reader skips. A copy kept only to measure the text is not one of them.
 */
export const drawnTexts = (root: HostView, text: string) =>
  within(root)
    .queryAllByText(text, { includeHiddenElements: true })
    .filter((view) => !isInvisible(view));

/** Whether two views sit side by side: the nearest view around both lays its children out in a row. */
export function inOneRow(one: HostView, other: HostView) {
  const around = new Set<HostView>();
  for (let node: HostView | null = one; node; node = node.parent)
    around.add(node);
  for (let node: HostView | null = other; node; node = node.parent)
    if (around.has(node))
      return StyleSheet.flatten(node.props.style)?.flexDirection === 'row';
  return false;
}

/**
 * Expects a text to stay on one line and to end with no ellipsis, as text that fades
 * out does (SHELL-68.1). Jest lays nothing out, so this reads what it asks the native
 * text for.
 */
export function expectOneFadingLine(text: HostView) {
  expect(text.props.numberOfLines).toBe(1);
  expect(text.props.ellipsizeMode).toBe('clip');
}

/** One or more emoji and nothing else: a pictograph, with the U+FE0F that asks for its emoji form. */
const ONLY_EMOJI = /^(?:\p{Extended_Pictographic}\uFE0F?)+$/u;

/**
 * The lines of text shown inside `root`, top to bottom. A text of emoji alone, such as a
 * card's category emoji (LEDGER-33.6), is not a line: `emojiIn` reads those.
 */
export const linesIn = (root: HostView) =>
  root
    .queryAll(
      (view) =>
        String(view.type) === 'Text' &&
        !insideText(view, root) &&
        !isInvisible(view) &&
        !ONLY_EMOJI.test(textOf(view)),
      { includeSelf: true },
    )
    .flatMap((view) => textOf(view).split('\n'))
    .map(asRead)
    .filter((line) => line !== '');

/**
 * How much of `expected`, from its start, `lines` shows in this order; a line may
 * hold more than one of them.
 */
export function shownInOrder(
  lines: readonly string[],
  expected: readonly string[],
) {
  const shown: string[] = [];
  let line = 0;
  let from = 0;
  for (const text of expected) {
    while (line < lines.length && !lines[line].includes(text, from)) {
      line += 1;
      from = 0;
    }
    if (line === lines.length) break;
    from = lines[line].indexOf(text, from) + text.length;
    shown.push(text);
  }
  return shown;
}

// The expense list

/** The bottom screen of the Expenses tab's stack: the expense list. */
export const expensesRoot = () =>
  nativeViews(/^RNSScreen$/, tab('Expenses'))[0];

/**
 * Whether `view` is part of what the screen `root` shows itself: not of its title bar, nor of a
 * sheet or a dialog over it. A sheet's own screen holds a stack for its navigation bar, whose
 * pushed screen is still the sheet.
 */
export function inContentOf(root: HostView, view: HostView) {
  for (let node = view.parent; node; node = node.parent) {
    if (node === root) return true;
    const type = String(node.type);
    if (type === 'RNSScreenStackHeaderConfig' || type === 'Modal') return false;
    const presentation: unknown = node.props.stackPresentation;
    if (
      /^RNS(Modal)?Screen$/.test(type) &&
      presentation !== undefined &&
      presentation !== 'push'
    )
      return false;
  }
  return false;
}

/** The capsule row of the list in `root`: the sideways scroll view among what the list shows itself, if it shows one. */
export const capsuleRow = (root: HostView): HostView | undefined =>
  root.queryAll(
    (view) =>
      typeof view.type === 'string' &&
      /ScrollView$/.test(view.type) &&
      (view.props.horizontal === true || /Horizontal/.test(view.type)) &&
      inContentOf(root, view),
  )[0];

const LIST_CONTROLS = [
  /^Previous period$/,
  /^Next period$/,
  /^Choose period\. /,
  /^Show /,
  /^From$/,
  /^To$/,
  /^Sort By, /,
  /^Clear Filters$/,
  /, \d+ expenses?$/,
];

/** Whether `view` is inside a scroll view that scrolls sideways, as a capsule of the capsule row is (LEDGER-133.3). */
function inSidewaysScrollView(view: HostView) {
  for (let node = view.parent; node; node = node.parent)
    if (
      typeof node.type === 'string' &&
      /ScrollView$/.test(node.type) &&
      (node.props.horizontal === true || /Horizontal/.test(node.type))
    )
      return true;
  return false;
}

/**
 * Whether a button above a list's cards is one of the list's own controls: the period row, the
 * dates of a custom range, the total, a group's net balance, the way out of a period with no
 * expense, the sort button, a capsule of the capsule row, or the Clear Filters under a notice
 * (LEDGER-108.4 to LEDGER-116.4, LEDGER-122.6, LEDGER-133.3, LEDGER-138.1, GROUPS-68.10,
 * GROUPS-69.7).
 */
export const isListControl = (button: HostView) =>
  LIST_CONTROLS.some((name) => name.test(nameOf(button))) ||
  ['Opens Insights', 'Opens Balances'].includes(
    String(button.props.accessibilityHint),
  ) ||
  inSidewaysScrollView(button);

/** Whether `view` is the row of a pending payment, by what a screen reader reads of it (LEDGER-722.2). */
export const isPendingRow = (view: HostView) =>
  asRead(nameOf(view))
    .split(/, |，/)
    .some((part) => part === 'Pending' || part === '待確認');

/**
 * The cards on the expense list, top to bottom: its buttons besides the + button, the list's
 * controls and the rows of pending payments.
 */
export const cards = () =>
  within(expensesRoot())
    .queryAllByRole('button')
    .filter(
      (button) =>
        inContentOf(expensesRoot(), button) &&
        nameOf(button) !== 'Add expense' &&
        !nameOf(button).startsWith('View expense insights.') &&
        !isListControl(button) &&
        !isPendingRow(button),
    );

/** The card whose first line is `title`. */
export function card(title: string) {
  const found = cards().find((candidate) => linesIn(candidate)[0] === title);
  if (found === undefined) throw new Error(`No card for ${title}`);
  return found;
}

/** The titles of the cards, top to bottom. */
export const cardTitles = () => cards().map((shown) => linesIn(shown)[0]);

/** What a screen reader reads for a card: its name. */
export const readOut = (shown: HostView) => asRead(nameOf(shown));

/** The button under the period row that shows the list's total and opens Insights (LEDGER-35.7). */
export const listTotalButton = () =>
  within(expensesRoot()).getByRole('button', {
    name: /^View expense insights\./,
  });

/**
 * What the total above the cards shows, without the › at its right: one line, or nothing while
 * the list shows no total.
 */
export const listTotal = () => {
  const root = expensesRoot();
  const amount = within(root).queryAllByRole('button', {
    name: /^View expense insights\./,
  });
  if (amount.length)
    return amount.flatMap(linesIn).filter((line) => line !== '›');
  const lines = linesIn(root);
  if (lines.includes('All Time') && capsuleRow(root) === undefined)
    return lines.filter((line) => /^\d[\d.,\s'’]* items?$/.test(line));
  return within(root)
    .queryAllByLabelText(/^Nothing spent in /)
    .flatMap(linesIn);
};

/** The count or dash remains readable without offering navigation. */
export async function expectPlainTotal(text: string, spoken = text) {
  const root = expensesRoot();
  const labeled = within(root).queryAllByLabelText(spoken);
  const views =
    labeled.length || spoken !== text
      ? labeled
      : within(root).queryAllByText(text);
  expect(views.map(readOut)).toEqual([spoken]);
  const [view] = views;
  expect(linesIn(view)).toEqual([text]);
  expect(view.props.accessibilityHint).toBeFalsy();
  expect(within(root).queryAllByRole('button').map(readOut)).not.toContain(
    spoken,
  );
  expect(
    root.queryAll((v) => v.props.accessibilityHint === 'Opens Insights'),
  ).toHaveLength(0);
  await fireEvent.press(view);
  await settle();
  expect(expensesRoot()).toBeVisible();
}

// Category color dots

/** The palette (CATEGORIES-1.2). */
export const PALETTE = [
  '#D81B60',
  '#1E88E5',
  '#FBC02D',
  '#00897B',
  '#8E24AA',
  '#F4511E',
  '#3949AB',
  '#6D4C41',
  '#757575',
  '#43A047',
  '#00ACC1',
  '#C62828',
  '#9E9D24',
  '#A66F5B',
  '#D99E77',
  '#A66A11',
  '#6C733F',
  '#8BD916',
  '#0B733C',
  '#36D9B8',
  '#1D6273',
  '#85BFF2',
  '#8861F2',
  '#DC85F2',
  '#F218B8',
  '#8C4D6F',
  '#F2858D',
];

function backgroundOf(view: HostView): string | undefined {
  const color = StyleSheet.flatten(view.props.style)?.backgroundColor;
  return typeof color === 'string' ? color.toUpperCase() : undefined;
}

/** The color dots inside `root`, top to bottom: every view filled with a palette color is one. */
export const colorDots = (root: HostView) =>
  nativeViews(/./, root).filter((view) =>
    PALETTE.includes(backgroundOf(view) ?? ''),
  );

/** The colors of the color dots inside `root`, top to bottom. */
export const dotColors = (root: HostView) => colorDots(root).map(backgroundOf);

// A card's category (LEDGER-33.6): its emoji (CATEGORIES-63.4) at the card's left, with no fill
// of its own, and a dot in the category's color before the category's name, which colorDots and
// dotColors find.

/** Whether `view` is in a view inside `root` filled with a palette color. */
function inTile(view: HostView, root: HostView) {
  for (
    let node: HostView | null = view;
    node && node !== root;
    node = node.parent
  )
    if (PALETTE.includes(backgroundOf(node) ?? '')) return true;
  return false;
}

/** The icons `root` draws outside any view filled with a palette color, such as a card's clock and marks. */
export const iconsBesideTile = (root: HostView, platform: 'ios' | 'android') =>
  iconsIn(root, platform).filter(({ view }) => !inTile(view, root));

/** The names of the icons `root` draws outside any view filled with a palette color. */
export const iconNamesBesideTile = (
  root: HostView,
  platform: 'ios' | 'android',
) => iconsBesideTile(root, platform).map(({ name }) => name);

/** The texts inside `root` that draw only emoji where they can be seen, top to bottom. */
export const emojiTexts = (root: HostView) =>
  root
    .queryAll(
      (view) =>
        String(view.type) === 'Text' &&
        !insideText(view, root) &&
        ONLY_EMOJI.test(textOf(view)),
    )
    .filter((view) => !isInvisible(view));

/** The emoji of each default category (CATEGORIES-63.4). */
export const DEFAULT_CATEGORY_EMOJI: [string, string][] = [
  ['Food & Dining', '🍽️'],
  ['Transportation', '🚗'],
  ['Shopping', '🛍️'],
  ['Entertainment', '🎟️'],
  ['Bills & Utilities', '⚡️'],
  ['Health', '💊'],
  ['Travel', '✈️'],
  ['Other', '🏷️'],
  ['Uncategorized', '🏷️'],
];

/** The emoji drawn inside `root`, top to bottom, exactly as written, U+FE0F included. */
export const emojiIn = (root: HostView) => emojiTexts(root).map(textOf);

/**
 * The size in points an emoji text is drawn at, at the text size `textSize`: its font size, grown
 * with the text unless it does not scale, up to its largest multiplier when it has one.
 */
export function drawnFontSize(text: HostView, textSize: number) {
  const fontSize = Number(StyleSheet.flatten(text.props.style)?.fontSize);
  if (text.props.allowFontScaling === false) return fontSize;
  const most = Number(text.props.maxFontSizeMultiplier ?? 0);
  return fontSize * (most >= 1 ? Math.min(textSize, most) : textSize);
}

/**
 * Android 14's font scaling, from AOSP's `FontScaleConverterFactory`: at each text size, the
 * size in dp that a text of each size in sp is drawn at. It grows large text less than small
 * text, so a size the app works out as fontSize × the text size, drawn without the system's
 * scaling, comes out larger than text the system scales.
 */
const ANDROID_14_SCALING: Record<number, { sp: number[]; dp: number[] }> = {
  1.5: {
    sp: [8, 10, 12, 14, 18, 20, 24, 30, 100],
    dp: [12, 15, 18, 22, 24, 26, 28, 30, 100],
  },
  2: {
    sp: [8, 10, 12, 14, 18, 20, 24, 30, 100],
    dp: [16, 20, 24, 26, 30, 34, 36, 38, 100],
  },
};

/** The size in dp that Android 14 draws text of `sp` at, at the text size `textSize`. */
function android14Dp(sp: number, textSize: number) {
  if (textSize === 1) return sp;
  const scaling = ANDROID_14_SCALING[textSize];
  if (scaling === undefined) throw new Error(`No scaling for ${textSize}`);
  const at = scaling.sp.findIndex((size) => size >= sp);
  if (scaling.sp[at] === sp) return scaling.dp[at];
  const [from, to] = [at - 1, at];
  const part = (sp - scaling.sp[from]) / (scaling.sp[to] - scaling.sp[from]);
  return scaling.dp[from] + part * (scaling.dp[to] - scaling.dp[from]);
}

/**
 * The size in dp an emoji text is drawn at on Android 14, at the text size `textSize`, as React
 * Native draws a font size: scaled by the system, unless it does not scale, and no larger than
 * its largest multiplier times its size when it has one.
 */
export function drawnFontSizeOnAndroid14(text: HostView, textSize: number) {
  const fontSize = Number(StyleSheet.flatten(text.props.style)?.fontSize);
  if (text.props.allowFontScaling === false) return fontSize;
  const most = Number(text.props.maxFontSizeMultiplier ?? 0);
  const scaled = android14Dp(fontSize, textSize);
  return most >= 1 ? Math.min(scaled, fontSize * most) : scaled;
}

/** The fills drawn between `view` and `root`, `view` included and `root` not: what `view` sits on inside `root`. */
export function fillsAround(view: HostView | undefined, root: HostView) {
  if (view === undefined) throw new Error('No view to look around');
  const fills: unknown[] = [];
  for (
    let node: HostView | null = view;
    node && node !== root;
    node = node.parent
  ) {
    const fill = StyleSheet.flatten(node.props.style)?.backgroundColor;
    if (fill != null && fill !== 'transparent') fills.push(fill);
  }
  return fills;
}

/** Whether a view is round: a square whose corners are rounded by half its side. */
export function isRound(view: HostView) {
  const { width, borderRadius } = StyleSheet.flatten(view.props.style) ?? {};
  return typeof width === 'number' && Number(borderRadius) >= width / 2;
}

/** The side of a square view in points: its width, which is also its height. */
export function sideOf(view: HostView) {
  const { width, height } = StyleSheet.flatten(view.props.style) ?? {};
  expect(height).toBe(width);
  return width;
}

/** Whether a screen reader skips `view`: it has no name and is no accessibility element. */
export const isUnread = (view: HostView) =>
  nameOf(view) === '' && view.props.accessible !== true;

/** The opacity `view` is drawn with inside `root`: its own and that of every view around it up to `root`. */
export function opacityIn(root: HostView, view: HostView) {
  let opacity = 1;
  for (let at: HostView | null = view; at; at = at.parent) {
    opacity *= StyleSheet.flatten(at.props.style)?.opacity ?? 1;
    if (at === root) break;
  }
  return opacity;
}

/** The first native subview of `view`; components that render nothing add none. */
function firstSubview(view: HostView): HostView | undefined {
  for (const child of view.children) {
    if (typeof child === 'string') return undefined;
    if (typeof child.type === 'string') return child;
    const subview = firstSubview(child);
    if (subview) return subview;
  }
  return undefined;
}

/** UIKit ties a large title to the scroll view it reaches through first subviews. */
export function scrollViewTheTitleFollows() {
  let view = firstSubview(expensesRoot());
  while (view !== undefined && String(view.type) !== 'RCTScrollView') {
    view = firstSubview(view);
  }
  return view;
}

// The details

/** The navigation bars of the expense details open on the Expenses tab. */
export const detailBars = () =>
  navigationBars(tab('Expenses')).filter(
    (bar) => bar.props.title === 'Expense',
  );

function detailBar() {
  const bar = detailBars().at(-1);
  if (bar === undefined) throw new Error('No expense details are open');
  return bar;
}

/** The native screen of the open details. */
export function detailScreen(): HostView {
  for (let outer = detailBar().parent; outer; outer = outer.parent)
    if (String(outer.type) === 'RNSScreen') return outer;
  throw new Error('The details are not a screen');
}

/** The lines of text on the open details, top to bottom. */
export const detailLines = () => linesIn(detailScreen());

export async function expectDetails(title: string) {
  await waitFor(() => expect(detailBars()).toHaveLength(1));
  await waitFor(() => expect(detailLines()).toContain(title));
  await settle();
}

/** Opens the details of the expense titled `title` from its card. */
export async function openDetails(title: string) {
  await fireEvent.press(card(title));
  await expectDetails(title);
}

/** Goes back from the details, as the native back button reports it on iOS. */
export async function goBackFromDetails() {
  await act(async () => {
    await fireEvent(detailScreen(), 'dismissed', {
      nativeEvent: { dismissCount: 1 },
    });
  });
  await settle();
}

interface BarItem {
  type: string;
  title?: string;
  accessibilityLabel?: string;
  variant?: string;
  disabled?: boolean;
  buttonId?: string;
}

const rightBarItems = (): BarItem[] =>
  detailBar().props.headerRightBarButtonItems ?? [];

/** The iOS bar items at the right of the details' navigation bar, from the trailing edge. */
export const detailBarItems = () =>
  rightBarItems().map((item) => ({
    type: item.type,
    title: item.title,
    variant: item.variant ?? 'plain',
  }));

/** The Android header buttons at the right of the details' bar, left to right. */
export const detailHeaderButtons = () =>
  nativeViews(/^RNSScreenStackHeaderSubview$/, detailBar())
    .filter((subview) => subview.props.type === 'right')
    .flatMap((subview) => within(subview).queryAllByRole('button'));

/** The details' Edit, as an iOS bar item or as a button in the header. */
function editItem() {
  const item = rightBarItems().find(
    (candidate) =>
      candidate.type === 'button' &&
      (candidate.accessibilityLabel || candidate.title) === 'Edit',
  );
  const button = within(detailBar()).queryByRole('button', { name: 'Edit' });
  return { item, button };
}

export const hasEdit = () => {
  const { item, button } = editItem();
  return item !== undefined || button !== null;
};

/** Presses Edit on the details, as the native bar reports a press on iOS. */
export async function pressEdit() {
  const { item, button } = editItem();
  if (item !== undefined) {
    if (!item.disabled)
      await fireEvent(detailBar(), 'pressHeaderBarButtonItem', {
        nativeEvent: { buttonId: item.buttonId },
      });
  } else if (button !== null) await fireEvent.press(button);
  else throw new Error('No Edit on the details');
}
