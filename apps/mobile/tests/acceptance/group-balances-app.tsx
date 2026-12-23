import { StyleSheet } from 'react-native';
import { fireEvent, within } from '@testing-library/react-native';
import { nameOf } from './ledger-expense-app';
import { asRead, linesIn } from './ledger-expense-list-app';
import { settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { cards } from './groups-app';
import {
  expectClosed,
  expectOpen,
  isOpen,
  openGroup,
  pressOnBar,
  screenOf,
} from './group-details-app';
import { totalButtons, totalRead } from './ledger-list-period-app';

// The group amount tests add group expenses through New Expense, as the group
// expense tests do (ledger-group-expense-app), and read the amounts where the app
// shows them: the lines of text on the group's screen and what a screen reader reads
// for the total under its period row (ledger-list-period-app), Balances, found by the title
// of its navigation bar wherever it opens, and the group's card on the Groups root,
// whose name stays Open <group>, so a screen reader reads the rest of the card as
// its accessibility value.

type HostView = ReturnType<typeof screenOf>;

export const NO_SPENDING = 'No spending yet';

/** Selects the Groups tab and shows the group's screen, opening it from its card unless it is open. */
export async function showGroup(group: string) {
  await tapTab('Groups');
  if (!isOpen(group)) await openGroup(group);
  await settle();
}

/**
 * What a screen reader reads for the total on the group's screen, <period>: <total>, which on
 * the whole period without a filter is Group Total: <total> (GROUPS-68.10); nothing while the
 * screen shows no total.
 */
export const groupTotals = (group: string) => totalRead(screenOf(group));

/** The buttons on the group's screen that open Insights: the total under its period row. */
export const groupTotalButtons = (group: string) =>
  totalButtons(screenOf(group));

/** The cards of your net on the group's screen, also while another screen covers it if `covered`. */
const netCards = (group: string, covered: boolean) =>
  within(screenOf(group))
    .queryAllByRole('button', { includeHiddenElements: covered })
    .filter((button) => button.props.accessibilityHint === 'Opens Balances');

/** The card of your net on the group's screen, a button that opens Balances (GROUPS-69.7). */
export const balanceButtons = (group: string) => netCards(group, false);

/**
 * Your net on the group's screen, one entry for each line of its card, top to bottom: which way
 * it goes and how much, such as You owe $20.00, or Settled up. The card shows the amount before
 * the words, in one text or in two. A card that shows anything else gives its texts as they are.
 * The screen may be covered, as by the details of a repayment.
 */
export function balanceLines(group: string) {
  const [card] = netCards(group, true);
  if (card === undefined) return [];
  const texts = linesIn(card).filter(
    (line) => line !== 'Balances' && line !== '›',
  );
  const shown = texts.join(' ');
  const nets = [...shown.matchAll(/(\S+) (You owe|You're owed)(?= |$)/g)];
  if (nets.length === 0 || nets.map(([net]) => net).join(' ') !== shown)
    return texts;
  return nets.map(([, amount, way]) => `${way} ${amount}`);
}

/** The whole text a text view shows, with that of the texts inside it. */
export function textIn(view: HostView) {
  const words = (node: HostView | string): string =>
    typeof node === 'string' ? node : node.children.map(words).join('');
  return asRead(words(view));
}

type Drawn = { color?: unknown; size?: number; weight?: unknown };

/**
 * How each text that reads exactly `text` in `root` is drawn, top to bottom: its color, font size
 * and weight, its own or those of the text it is part of.
 */
export function drawnIn(root: HostView, text: string): Drawn[] {
  const reads = (view: HostView) => textIn(view) === text;
  const texts = root.queryAll((view) => String(view.type) === 'Text');
  return texts
    .filter(
      (view) =>
        reads(view) &&
        !texts.some((other) => other.parent === view && reads(other)),
    )
    .map((view) => {
      const drawn: Drawn = {};
      for (
        let outer: HostView | null = view;
        outer && String(outer.type) === 'Text';
        outer = outer.parent
      ) {
        const style = StyleSheet.flatten(outer.props.style) ?? {};
        drawn.color ??= style.color;
        drawn.size ??= style.fontSize;
        drawn.weight ??= style.fontWeight;
      }
      return drawn;
    });
}

/** Opens the group's Balances by pressing your net balance on its screen. */
export async function openBalances(group: string) {
  const [button] = balanceButtons(group);
  if (button === undefined) throw new Error(`${group} shows no balance`);
  await fireEvent.press(button);
  await settle();
  await expectOpen('Balances');
  await settle();
}

/** The name of the row above the blocks of an unarchived group's Balances (GROUPS-178.1). */
export const RECORD_REPAYMENT = 'Record Repayment';

/** The line at the top of Balances while every net in it is 0 (GROUPS-181.1). */
export const EVERYONE_SETTLED = 'Everyone is settled up';

/** Every line Balances shows, top to bottom, with Everyone is settled up and its Record Repayment row. */
export const allBalancesLines = () => linesIn(screenOf('Balances'));

/** What makes up a net, such as Paid $60.00 (GROUPS-71.4). */
const NET_ITEM = /^(Paid|Share|Repaid|Received) /;

/**
 * The lines of the blocks of Balances, top to bottom: what it shows without Everyone is settled
 * up (GROUPS-181.1) and its Record Repayment row (GROUPS-178.1). What makes up a person's net is
 * one entry, whether the row draws it as one text or as several, as long as it draws the "·"
 * between two items: items with none between them stay entries of their own.
 */
export function balancesLines() {
  const lines = allBalancesLines().filter((line) => line !== EVERYONE_SETTLED);
  const row = lines.indexOf(RECORD_REPAYMENT);
  if (row >= 0) lines.splice(row, lines[row + 1] === '›' ? 2 : 1);
  const read: string[] = [];
  for (const line of lines) {
    const last = read.at(-1) ?? '';
    if (NET_ITEM.test(last) && (last.endsWith('·') || line.startsWith('·')))
      read[read.length - 1] = `${last} ${line}`;
    else read.push(line);
  }
  return read;
}

/** What a screen reader reads for each person in Balances, item by item, top to bottom (GROUPS-206.1). */
export function readInBalances(root = screenOf('Balances')) {
  const isItem = (view: HostView) =>
    view.props.accessible === true ||
    (String(view.type) === 'Text' && view.props.accessible !== false);
  const isInsideItem = (view: HostView) => {
    for (let outer = view.parent; outer; outer = outer.parent)
      if (isItem(outer)) return true;
    return false;
  };
  return root
    .queryAll((view) => isItem(view) && !isInsideItem(view))
    .map((view) => asRead(nameOf(view)))
    .filter(
      (name) =>
        ![RECORD_REPAYMENT, '記錄還款', EVERYONE_SETTLED].includes(name),
    );
}

export async function closeBalances() {
  await pressOnBar('Balances', 'Close');
  await expectClosed('Balances');
}

/** The group's card on the Groups root. */
export function groupRootCard(group: string): HostView {
  const found = cards().find((card) => nameOf(card) === `Open ${group}`);
  if (found === undefined) throw new Error(`No card for ${group}`);
  return found;
}

/** The lines of text on the group's card on the Groups root, top to bottom. */
export const groupRootCardLines = (group: string) =>
  linesIn(groupRootCard(group));

/** What a screen reader reads for `view` after its name: its accessibility value. */
export const readAfterName = (view: HostView) =>
  asRead(
    String(
      view.props.accessibilityValue?.text ?? view.props['aria-valuetext'] ?? '',
    ),
  );
