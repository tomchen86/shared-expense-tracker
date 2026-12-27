import { act, fireEvent, within } from '@testing-library/react-native';
import { barItemsOn, barTitled } from './group-details-app';
import { expensesRoot, listTotalButton } from './ledger-expense-list-app';
import { formComesToRest, scanMenu } from './ledger-scan-app';
import { wait } from './ledger-trash-app';
import { settle } from './shell-appearance-app';
import {
  isHintContent,
  nativeViews,
  navigationBars,
  selectedTab,
  tab,
} from './shell-tabs-app';
import { menuOver } from './swift-menu-app';
import { closeTip, tipsShown, touchBesideTip } from './tip-stand-in';
import { pressOutsideTooltip } from './tooltip-stand-in';

// The hints beside +, the scan button, "Group actions" and the total above the expense list
// (LEDGER-670.2 to LEDGER-677.2, LEDGER-770.1 to LEDGER-773.1, GROUPS-225.1). The system draws them: on
// iOS as a tip, for which tip-stand-in stands in, and on Android as a tooltip of Compose, for which
// tooltip-stand-in does. No other test file knows how a hint is drawn.

type HostView = ReturnType<typeof nativeViews>[number];

export const PLUS_HINT = 'Touch and hold to scan a receipt.';
export const SCAN_HINT = 'Touch and hold to choose a photo or a file.';
/** The four that say what can be done: a phone has shown them unless its seed asks for them. */
export const FIRST_EXPENSE_HINT = 'Tap + to add your first expense.';
export const FIRST_SCAN_HINT =
  'Take a photo of a receipt to fill in the store and the amount.';
export const INVITE_HINT =
  'To invite someone, open this menu, then tap Members.';
export const INSIGHTS_HINT = 'Tap the total to see your spending by category.';

/** The form's title in both languages. */
const NEW_EXPENSE = ['New Expense', '新增支出'];

// Android's tooltips

/** What the app put in this slot of each tooltip that shows. Compose draws nothing beside the slots. */
const inSlot = (name: 'text' | 'action', root?: HostView) =>
  nativeViews(/ExpoUI/, root)
    .filter(({ props }) => props.tooltipShown === true)
    .flatMap((tooltip) => nativeViews(/ExpoUI/, tooltip).filter(isHintContent))
    .flatMap((content) => nativeViews(/ExpoUI/, content))
    .filter(({ props }) => props.slotName === name);

const wordsIn = (root: HostView) =>
  nativeViews(/ExpoUI/, root)
    .map(({ props }) => props.text)
    .filter((text): text is string => typeof text === 'string')
    .join(' ');

const buttons = () =>
  inSlot('action').flatMap((slot) =>
    nativeViews(/ExpoUI/, slot).filter(
      ({ props }) => props.onButtonPressed !== undefined,
    ),
  );

/** The names of the buttons on Android's hint. The one on iOS is the system's own. */
export const hintButtons = () => buttons().map(wordsIn);

// Both systems' hints

/** The words of each hint that shows. */
export const hints = () => [...tipsShown(), ...inSlot('text').map(wordsIn)];

/** Presses the hint's own button. */
export async function closeHint() {
  expect(hints()).toHaveLength(1);
  if (tipsShown().length > 0) await act(async () => closeTip());
  else {
    expect(buttons()).toHaveLength(1);
    await fireEvent(buttons()[0], 'buttonPressed');
  }
  await settle();
}

/** Presses a place that is neither the hint nor its button: the system closes it. */
export async function pressBesideHint() {
  await act(async () => {
    closeTip();
    pressOutsideTooltip();
  });
  await settle();
}

/** Whether the native view `view` lies in `outer`. */
function isInside(view: HostView, outer: HostView) {
  for (let node = view.parent; node; node = node.parent)
    if (node === outer) return true;
  return false;
}

/** Whether what the app has a ref to, in Jest the component that draws a view, is around `view`. */
function isAround(ref: unknown, view: HostView) {
  for (let fiber = view.unstable_fiber; fiber; fiber = fiber.return)
    if (fiber.stateNode === ref) return true;
  return false;
}

/**
 * A finger goes down on the button beside the hint, `button` or the menu that lies over it. Android
 * closes the hint, as for any press outside it. On iOS it is the app that has to, and the hint stands
 * at none of the buttons `besides`.
 */
async function fingerDownOn(
  button: HostView | { barButton: string },
  besides: HostView[] = [],
) {
  if (tipsShown().length === 0)
    return void (await act(async () => pressOutsideTooltip()));
  let isLetThrough = false;
  await act(async () => {
    isLetThrough = touchBesideTip((place) =>
      'barButton' in place || 'barButton' in button
        ? 'barButton' in place &&
          'barButton' in button &&
          place.barButton === button.barButton
        : isAround(place, button) &&
          !besides.some((other) => isAround(place, other)),
    );
  });
  // Else the touch does not reach the button: it only closes the hint.
  expect(isLetThrough).toBe(true);
  await settle();
}

/** The finger goes down on this + button. What it does there comes after. */
export const fingerDownOnPlus = (button: HostView) =>
  fingerDownOn(menuOver(button) ?? button);

/** The finger goes down on the scan button. */
export const fingerDownOnScan = (button = scanMenu()!) => fingerDownOn(button);

/**
 * The finger goes down on "Group actions" on the screen of this group. On Android the hint has to be in
 * the header of that screen; on iOS it has to name the button as the bar does.
 */
export async function fingerDownOnGroupActions(group: string) {
  const bar = barTitled(group)!;
  if (tipsShown().length === 0) expect(inSlot('text', bar)).toHaveLength(1);
  const [menu] = barItemsOn(bar, 'Right').filter(({ type }) => type === 'menu');
  await fingerDownOn({ barButton: menu?.accessibilityLabel ?? '' });
}

/**
 * The finger goes down on the total above the expense list. The hint stands at the total alone: on
 * Android the nearest view around both has no other button.
 */
export async function fingerDownOnTotal() {
  const total = listTotalButton();
  const others = within(expensesRoot())
    .getAllByRole('button')
    .filter((button) => button !== total);
  if (tipsShown().length === 0) {
    let around = total;
    while (inSlot('text', around).length === 0) around = around.parent!;
    expect(others.filter((other) => isInside(other, around))).toEqual([]);
  }
  await fingerDownOn(total, others);
}

/** Time passes in which a hint can show, and the system says nothing of any screen. */
export async function timePasses() {
  await wait(1000);
  await settle();
}

/**
 * The screen in front has come to rest: the system says so to it, and time passes. No test's
 * navigation does it by itself. A screen from which only a form or a sheet has gone is told nothing.
 */
export async function comesToRest() {
  if (navigationBars().some(({ props }) => NEW_EXPENSE.includes(props.title)))
    await formComesToRest();
  else {
    const screens = nativeViews(/^RNSScreen$/, tab(selectedTab()));
    await fireEvent(screens.at(-1)!, 'appear');
  }
  await timePasses();
}
