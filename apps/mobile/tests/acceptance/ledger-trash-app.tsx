import { AccessibilityInfo, Alert } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { doAction, nameOf } from './ledger-expense-app';
import { card, cards, linesIn } from './ledger-expense-list-app';
import {
  contentButtons,
  openArchivedGroup,
  openArchivedGroups,
  settingsRoot,
} from './group-archive-app';
import {
  GROUP_ACTIONS,
  alertsShown,
  barTitled,
  chooseGroupAction,
  expectOpen,
  goBackFrom,
  isOpen,
  openGroup,
  pressAlertButton,
  screenOf,
} from './group-details-app';
import { settle } from './shell-appearance-app';
import {
  TAB_NAMES,
  nativeViews,
  navigationBars,
  tab,
  tapTab,
} from './shell-tabs-app';

// The trash tests start the app as the expense list tests do and move expenses to
// the trash through the card's Delete expense action, which Jest can deliver;
// swiping a card to show Delete is a gesture only the E2E flow makes (ADR-0008).
// They read the Undo notice wherever the app shows it, open Trash from its row on
// the Settings root, and find the details and the read-only details by the
// navigation bars titled Expense on the Expenses and Settings tabs.

type HostView = ReturnType<typeof tab>;

export const MOVED = 'Moved to Trash';
export const NO_DELETED = 'No deleted expenses.';
export const IN_TRASH = 'This expense is in the Trash.';
export const IN_DELETED = 'This expense is in Deleted Expenses.';
export const DELETED_EXPENSES = 'Deleted Expenses';
export const OLDER = 'Older';
/** The line of the Undo notice for an expense of the group named `group` (LEDGER-73.3). */
export const deletedFrom = (group: string) => `Deleted from ${group}`;
/** The line of the Undo notice for a payment (LEDGER-744.1). */
export const DISMISSED = 'Payment dismissed';
/** The line of the Undo notice: for a personal expense, a group's (LEDGER-73.3) or a payment. */
const NOTICE_LINE = /^(Moved to Trash|Deleted from .*|Payment dismissed)$/;
export const TRASH_FAILED = [
  'Unable to Update Trash',
  'Your change could not be saved. Please try again.',
];
export const DELETE_EXPENSE = [
  'Delete Expense?',
  'This permanently deletes the expense.',
];
export const EMPTY_TRASH = [
  'Empty Trash?',
  'This permanently deletes the expenses in the Trash.',
];

/** What the screen reader says when the expense titled `title` moves to the trash. */
export const movedAnnouncement = (title: string) =>
  `${title} moved to Trash. Undo available.`;

/** What the screen reader says when the expense titled `title` of the group named `group` moves to the trash. */
export const deletedAnnouncement = (title: string, group: string) =>
  `${title} deleted from ${group}. Undo available.`;

const textOf = (view: HostView): string =>
  view.children
    .map((child) => (typeof child === 'string' ? child : textOf(child)))
    .join('');

const isInside = (view: HostView, root: HostView) => {
  for (let node = view.parent; node; node = node.parent)
    if (node === root) return true;
  return false;
};

// The screen reader and the clock

const listeners = new Map<string, Set<(enabled: boolean) => void>>();

/** Whether VoiceOver or TalkBack is on when the app asks; keeps the app's listeners for changes. */
export function fakeScreenReader(enabled: boolean) {
  listeners.clear();
  jest
    .mocked(AccessibilityInfo.isScreenReaderEnabled)
    .mockImplementation(() => Promise.resolve(enabled));
  jest.mocked(AccessibilityInfo.addEventListener).mockImplementation(((
    event: string,
    handler: (enabled: boolean) => void,
  ) => {
    const handlers = listeners.get(event) ?? new Set();
    listeners.set(event, handlers);
    handlers.add(handler);
    return {
      remove: () => {
        handlers.delete(handler);
      },
    };
  }) as typeof AccessibilityInfo.addEventListener);
}

/** The user turns VoiceOver or TalkBack on or off while the app runs. */
export async function changeScreenReader(enabled: boolean) {
  jest
    .mocked(AccessibilityInfo.isScreenReaderEnabled)
    .mockImplementation(() => Promise.resolve(enabled));
  await act(async () =>
    listeners
      .get('screenReaderChanged')
      ?.forEach((listener) => listener(enabled)),
  );
}

/** What the app asked the screen reader to say, in order. */
export const announcements = () =>
  [
    ...jest.mocked(AccessibilityInfo.announceForAccessibility).mock.calls,
    ...jest.mocked(AccessibilityInfo.announceForAccessibilityWithOptions).mock
      .calls,
  ].map(([message]) => message);

/** Moves the faked clock on by `ms` milliseconds. */
export const wait = (ms: number) => act(() => jest.advanceTimersByTime(ms));

// Cards on the expense list

interface ScreenReaderAction {
  name: string;
  label?: string;
}

const actionsOf = (view: HostView): ScreenReaderAction[] =>
  view.props.accessibilityActions ?? [];

/** What a screen reader offers for the card: the labels of its actions. */
export const actionLabels = (view: HostView) =>
  actionsOf(view).map((action) => action.label ?? action.name);

/** Uses the Delete expense action of the card titled `title`, as VoiceOver or TalkBack does. */
export async function deleteByAction(title: string) {
  const view = card(title);
  const action = actionsOf(view).find(
    (candidate) => (candidate.label ?? candidate.name) === 'Delete expense',
  );
  if (action === undefined)
    throw new Error(`The card of ${title} has no Delete expense action`);
  await fireEvent(view, 'accessibilityAction', {
    nativeEvent: { actionName: action.name },
  });
  await settle();
}

/** Waits until the expense list shows exactly the cards titled `titles`, top to bottom. */
export const expectCards = (titles: string[]) =>
  waitFor(() =>
    expect(cards().map((shown) => linesIn(shown)[0])).toEqual(titles),
  );

// The Undo notice

/** Whether the app shows the Undo notice anywhere, for an expense or a payment. */
export const noticeShown = () => screen.queryByText(NOTICE_LINE) !== null;

/** The Undo button of the notice for the expense titled `title`, if the app shows one. */
export const undoButton = (title: string) =>
  screen.queryByRole('button', { name: `Undo deletion of ${title}` });

/** The view that holds both the notice's text and its Undo button. */
export function noticeView() {
  const text = screen.getByText(NOTICE_LINE);
  for (let view = text.parent; view; view = view.parent)
    if (
      within(view)
        .queryAllByRole('button')
        .some((button) => /^Undo (deletion|dismissal) of /.test(nameOf(button)))
    )
      return view;
  throw new Error('The notice has no Undo button');
}

/** The lines of text on the notice, in order. */
export const noticeLines = () => linesIn(noticeView());

/** Whether the notice is part of what the tab named `name` shows: outside every tab, or inside that one. */
export function noticeShownOn(name: string) {
  const text = screen.queryByText(NOTICE_LINE);
  if (text === null) return false;
  const owners = TAB_NAMES.filter((other) => isInside(text, tab(other)));
  return owners.length === 0 || owners.includes(name);
}

/** Presses Undo on the notice for the expense titled `title` and lets the save, if any, finish. */
export async function pressUndo(title: string) {
  const button = undoButton(title);
  if (button === null) throw new Error(`No Undo for ${title}`);
  await fireEvent.press(button);
  await settle();
}

// renderRouter fakes the global timers; Node's own module keeps the real ones.
const { setImmediate: nextTurn } =
  jest.requireActual<typeof import('node:timers')>('node:timers');

/**
 * Runs `finish`, lets what it lets through answer, then presses `button` again, all in
 * one act(): React renders nothing in between, so the second press lands on the screen
 * the first press left, as a tap does on a phone before React commits what the first
 * press changed. `between` looks at that moment, just before the second press.
 */
export async function pressAgainBeforeRender(
  button: HostView,
  finish: () => Promise<unknown>,
  between: () => void,
) {
  await act(async () => {
    await finish();
    await new Promise((resolve) => nextTurn(resolve));
    between();
    await fireEvent.press(button);
  });
  await settle();
}

// Bars titled Expense: the details on the Expenses tab or on a group's tab, the
// read-only details on Settings

export type ExpenseTab = 'Expenses' | 'Groups' | 'Settings';

interface BarMenuItem {
  type: string;
  title?: string;
  menuId?: string;
  disabled?: boolean;
  destructive?: boolean;
}

interface BarItem {
  type: string;
  title?: string;
  accessibilityLabel?: string;
  variant?: string;
  icon?: { type?: string; name?: string };
  menu?: { items: BarMenuItem[] };
}

/**
 * The helpers for the details titled `title`, whose bar holds the menu named `menu`:
 * an expense's (Expense, Expense actions) or a repayment's (Repayment, Repayment
 * actions, in ledger-repayment-app).
 */
export function detailsTitled(title: string, menu: string) {
  /** The navigation bars with the title on the tab, bottom first. */
  const bars = (on: ExpenseTab) =>
    navigationBars(tab(on)).filter((bar) => bar.props.title === title);

  function topBar(on: ExpenseTab) {
    const bar = bars(on).at(-1);
    if (bar === undefined) throw new Error(`No ${title} is open on ${on}`);
    return bar;
  }

  /** The native screen of the open details on the tab. */
  function screenOn(on: ExpenseTab): HostView {
    for (let view = topBar(on).parent; view; view = view.parent)
      if (String(view.type) === 'RNSScreen') return view;
    throw new Error('The details are not a screen');
  }

  const rightItems = (on: ExpenseTab): BarItem[] =>
    topBar(on).props.headerRightBarButtonItems ?? [];

  return {
    bars,
    /** The navigation bar of the open details on the tab. */
    bar: topBar,
    screen: screenOn,
    /** The lines of text on the open details on the tab, top to bottom. */
    lines: (on: ExpenseTab) => linesIn(screenOn(on)),
    /** The iOS bar items at the right of the open details' bar on the tab, from the trailing edge. */
    barItems: (on: ExpenseTab) =>
      rightItems(on).map((item) =>
        item.type === 'menu'
          ? {
              menu: item.accessibilityLabel,
              icon: item.icon?.type === 'sfSymbol' ? item.icon.name : item.icon,
              items: (item.menu?.items ?? []).map((entry) => ({
                title: entry.title,
                destructive: entry.destructive === true,
              })),
            }
          : {
              button: item.accessibilityLabel || item.title,
              variant: item.variant,
            },
      ),
    /** The items of the menu on the open details' bar on the tab, as iOS shows them. */
    menuItems: (on: ExpenseTab) =>
      rightItems(on)
        .filter((item) => item.type === 'menu')
        .flatMap((item) => item.menu?.items ?? [])
        .map((entry) => ({
          title: entry.title,
          disabled: entry.disabled === true,
        })),
    /** The Android header buttons at the right of the open details' bar on the tab, left to right. */
    headerButtons: (on: ExpenseTab) =>
      nativeViews(/^RNSScreenStackHeaderSubview$/, topBar(on))
        .filter((subview) => subview.props.type === 'right')
        .flatMap((subview) => within(subview).queryAllByRole('button')),
    /** Whether the open details' bar on the tab offers the menu, on iOS or Android. */
    hasActions: (on: ExpenseTab) =>
      rightItems(on).some(
        (item) => item.type === 'menu' && item.accessibilityLabel === menu,
      ) || within(topBar(on)).queryByRole('button', { name: menu }) !== null,
    /**
     * Chooses `action` in the menu of the open details on the tab: an iOS menu item, as
     * the native menu reports it, or a button of the Android dialog.
     */
    async chooseAction(on: ExpenseTab, action: string) {
      const bar = topBar(on);
      const entry = rightItems(on)
        .flatMap((item) => item.menu?.items ?? [])
        .find((candidate) => candidate.title === action);
      if (entry !== undefined) {
        if (!entry.disabled)
          await fireEvent(bar, 'pressHeaderBarButtonMenuItem', {
            nativeEvent: { menuId: entry.menuId },
          });
        await settle();
        return;
      }
      await fireEvent.press(within(bar).getByRole('button', { name: menu }));
      await settle();
      // Android's list dialog (SHELL-48.3), which only Android tests load.
      await jest
        .requireActual<typeof import('./android-dialog-app')>(
          './android-dialog-app',
        )
        .pressInListDialog(action);
      await settle();
    },
  };
}

const expense = detailsTitled('Expense', 'Expense actions');

/** The navigation bars titled Expense on the tab, bottom first. */
export const expenseBars = expense.bars;

/** The native screen of the open details on the tab. */
export const expenseScreen = expense.screen;

/** The lines of text on the open details on the tab, top to bottom. */
export const expenseLines = expense.lines;

/** The iOS bar items at the right of the open details' bar on the tab, from the trailing edge. */
export const expenseBarItems = expense.barItems;

/** The items of the Expense actions menu on the open details' bar on the tab, as iOS shows them. */
export const expenseMenuItems = expense.menuItems;

/** The Android header buttons at the right of the open details' bar on the tab, left to right. */
export const expenseHeaderButtons = expense.headerButtons;

/** Whether the open details' bar on the tab offers the Expense actions menu, on iOS or Android. */
export const hasExpenseActions = expense.hasActions;

/**
 * Chooses `action` in the Expense actions menu of the open details on the tab: an
 * iOS menu item, as the native menu reports it, or a button of the Android dialog.
 */
export const chooseExpenseAction = expense.chooseAction;

/** The buttons of the last alert, as [text, style]. */
export const lastAlertButtonStyles = () =>
  (jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? []).map(
    ({ text, style }) => [text, style],
  );

// Settings and Trash

/** The Trash row on the Settings root, found by the text it shows. */
export function trashRow() {
  const label = within(settingsRoot()).getByText('Trash');
  for (let view = label.parent; view; view = view.parent)
    if (
      view.props.accessibilityRole === 'button' ||
      view.props.role === 'button'
    )
      return view;
  throw new Error('Trash is not in a button');
}

/** The numbers that the Trash row shows. */
export const trashRowCounts = () =>
  within(trashRow())
    .queryAllByText(/^\d+$/)
    .map((view) => textOf(view));

const trashIsOpen = () =>
  navigationBars(tab('Settings')).some((bar) => bar.props.title === 'Trash');

/** Selects Settings and opens Trash from its row on the Settings root, unless Trash is open there. */
export async function openTrash() {
  await tapTab('Settings');
  if (!trashIsOpen()) {
    await fireEvent.press(within(settingsRoot()).getByText('Trash'));
    await settle();
  }
  await expectOpen('Trash');
}

/** The buttons Trash shows itself, top to bottom. */
const trashButtons = () => contentButtons('Trash');

/** The cards on Trash, top to bottom: its buttons besides Empty Trash. */
export const trashCards = () =>
  trashButtons().filter((button) => nameOf(button) !== 'Empty Trash');

/** The titles of the cards on Trash, top to bottom. */
export const trashTitles = () => trashCards().map((shown) => linesIn(shown)[0]);

/** The card on Trash whose first line is `title`. */
export function trashCard(title: string) {
  const found = trashCards().find(
    (candidate) => linesIn(candidate)[0] === title,
  );
  if (found === undefined) throw new Error(`No card for ${title} on Trash`);
  return found;
}

/** The names of the buttons Trash shows itself, top to bottom. */
export const trashButtonNames = () => trashButtons().map(nameOf);

/** The lines of text Trash shows, top to bottom. */
export function trashLines() {
  const bar = navigationBars(tab('Settings')).find(
    (candidate) => candidate.props.title === 'Trash',
  );
  if (bar === undefined) throw new Error('Trash is not open');
  for (let view = bar.parent; view; view = view.parent)
    if (String(view.type) === 'RNSScreen') return linesIn(view);
  throw new Error('Trash is not a screen');
}

/** Waits until Trash shows exactly the cards titled `titles`, top to bottom. */
export const expectTrash = (titles: string[]) =>
  waitFor(() => expect(trashTitles()).toEqual(titles));

/** Presses Empty Trash on Trash, which asks first. */
export async function pressEmptyTrash() {
  const button = trashButtons().find(
    (candidate) => nameOf(candidate) === 'Empty Trash',
  );
  if (button === undefined) throw new Error('Trash has no Empty Trash');
  await fireEvent.press(button);
  await settle();
}

/** Opens the read-only details of the expense titled `title` from its card on Trash. */
export async function openTrashed(title: string) {
  await waitFor(() => expect(trashTitles()).toContain(title));
  await fireEvent.press(trashCard(title));
  await waitFor(() => expect(expenseBars('Settings')).toHaveLength(1));
  await waitFor(() => expect(expenseLines('Settings')).toContain(title));
  await settle();
}

/** Presses Restore on the open read-only details and lets the save, if any, finish. */
export async function pressRestore() {
  await fireEvent.press(
    within(expenseScreen('Settings')).getByRole('button', { name: 'Restore' }),
  );
  await settle();
}

/** Opens the read-only details of `title` from Trash and restores it. */
export async function restoreFromTrash(title: string) {
  await openTrash();
  await openTrashed(title);
  await pressRestore();
}

/** Goes back from the open read-only details, as the native back button reports it on iOS. */
export async function goBackFromTrashed() {
  await act(async () => {
    await fireEvent(expenseScreen('Settings'), 'dismissed', {
      nativeEvent: { dismissCount: 1 },
    });
  });
  await settle();
}

// A group's Deleted Expenses (LEDGER-241.2, GROUPS-174.2)

interface GroupMenuItem {
  title?: string;
  subtitle?: string;
}

interface GroupMenu {
  type: string;
  accessibilityLabel?: string;
  badge?: { value?: string };
  menu?: { items: GroupMenuItem[] };
}

/** The open group's Group actions as iOS's bar holds it (GROUPS-22.4): its name, its badge and its items. */
function groupMenu(group: string): GroupMenu {
  const bar = barTitled(group);
  if (bar === undefined) throw new Error(`${group} is not open`);
  const found = (
    (bar.props.headerRightBarButtonItems ?? []) as GroupMenu[]
  ).find(
    (item) =>
      item.type === 'menu' && GROUP_ACTIONS.test(item.accessibilityLabel ?? ''),
  );
  if (found === undefined) throw new Error(`${group} has no Group actions`);
  return found;
}

/** The titles of the open group's Group actions on iOS, in order. */
export const groupMenuTitles = (group: string) =>
  (groupMenu(group).menu?.items ?? []).map((item) => item.title);

/** The count the Deleted Expenses item of the group's Group actions shows on iOS, as its subtitle: none, or one. */
export function deletedCounts(group: string) {
  const item = (groupMenu(group).menu?.items ?? []).find(
    (candidate) => candidate.title === DELETED_EXPENSES,
  );
  if (item === undefined)
    throw new Error(`${group}'s menu has no Deleted Expenses`);
  return item.subtitle ? [item.subtitle] : [];
}

/** The accessible name of the group's Group actions on iOS. */
export const groupMenuName = (group: string) =>
  groupMenu(group).accessibilityLabel;

/** Whether the group's Group actions carries a badge, the dot of GROUPS-175.3, on iOS. */
export const groupMenuBadged = (group: string) =>
  groupMenu(group).badge !== undefined;

/** Opens Deleted Expenses from the Group actions of the group's screen, open on whichever tab, unless it is open. */
export async function openDeletedExpenses(group: string) {
  if (!isOpen(DELETED_EXPENSES))
    await chooseGroupAction(group, DELETED_EXPENSES);
  await expectOpen(DELETED_EXPENSES);
}

/**
 * Selects Groups, opens the screen of the group named `group` unless it is open, and opens
 * its Deleted Expenses.
 */
export async function showDeletedExpenses(group: string) {
  await tapTab('Groups');
  if (!isOpen(group) && !isOpen(DELETED_EXPENSES)) await openGroup(group);
  await settle();
  await openDeletedExpenses(group);
}

/** The cards on Deleted Expenses, top to bottom: its buttons besides the Older row. */
export const deletedCards = () =>
  contentButtons(DELETED_EXPENSES).filter((button) => nameOf(button) !== OLDER);

/** The Older row of Deleted Expenses (LEDGER-244.4), if it shows one. */
export const olderRow = () =>
  contentButtons(DELETED_EXPENSES).find((button) => nameOf(button) === OLDER);

/** Whether the Older section is expanded, as its row tells a screen reader. */
export function olderExpanded() {
  const row = olderRow();
  if (row === undefined) throw new Error('Deleted Expenses shows no Older');
  return row.props.accessibilityState?.expanded === true;
}

/** Presses the Older row, which folds or unfolds its section. */
export async function pressOlder() {
  const row = olderRow();
  if (row === undefined) throw new Error('Deleted Expenses shows no Older');
  await fireEvent.press(row);
  await settle();
}

/** The titles of the cards on Deleted Expenses, top to bottom. */
export const deletedTitles = () =>
  deletedCards().map((shown) => linesIn(shown)[0]);

/** The card on Deleted Expenses whose first line is `title`. */
export function deletedCard(title: string) {
  const found = deletedCards().find(
    (candidate) => linesIn(candidate)[0] === title,
  );
  if (found === undefined)
    throw new Error(`No card for ${title} on Deleted Expenses`);
  return found;
}

/** The lines of text Deleted Expenses shows, top to bottom. */
export const deletedLines = () => linesIn(screenOf(DELETED_EXPENSES));

/** Waits until Deleted Expenses shows exactly the cards titled `titles`, top to bottom. */
export const expectDeleted = (titles: string[]) =>
  waitFor(() => expect(deletedTitles()).toEqual(titles));

/** Opens the read-only details of the expense titled `title` from its card on Deleted Expenses, open on the tab `on`. */
export async function openDeletedExpense(
  title: string,
  on: ExpenseTab = 'Groups',
) {
  await waitFor(() => expect(deletedTitles()).toContain(title));
  const before = expenseBars(on).length;
  await fireEvent.press(deletedCard(title));
  await waitFor(() => expect(expenseBars(on)).toHaveLength(before + 1));
  await waitFor(() => expect(expenseLines(on)).toContain(title));
  await settle();
}

/** Presses Restore on the read-only details open on the tab `on`, and lets the save, if any, finish. */
export async function pressRestoreOn(on: ExpenseTab) {
  await fireEvent.press(
    within(expenseScreen(on)).getByRole('button', { name: 'Restore' }),
  );
  await settle();
}

/**
 * Opens the group's Deleted Expenses on the Groups tab, restores `title` from its read-only
 * details, and goes back to the group's screen once the restore has taken the app back to
 * Deleted Expenses.
 */
export async function restoreFromDeleted(group: string, title: string) {
  await showDeletedExpenses(group);
  await openDeletedExpense(title);
  await pressRestoreOn('Groups');
  await waitFor(() => expect(expenseBars('Groups')).toHaveLength(0));
  await goBackFrom(DELETED_EXPENSES);
  await expectOpen(group);
}

/**
 * Opens the archived group's screen from Archived Groups on the Settings tab, opens its
 * Deleted Expenses and restores `title` from its read-only details; Deleted Expenses stays
 * open on the Settings tab.
 */
export async function restoreFromArchivedDeleted(group: string, title: string) {
  await openArchivedGroups();
  await openArchivedGroup(group);
  await openDeletedExpenses(group);
  await openDeletedExpense(title, 'Settings');
  await pressRestoreOn('Settings');
  await waitFor(() => expect(expenseBars('Settings')).toHaveLength(0));
}

// Manage Categories

/**
 * Removes the category named `name` in Manage Categories, and returns the alert it
 * shows as [title, message]; then closes it with Cancel and goes back to Expenses.
 */
export async function removeCategory(name: string) {
  await tapTab('Settings');
  await fireEvent.press(within(settingsRoot()).getByText('Manage Categories'));
  await expectOpen('Manage Categories');
  await settle();
  const before = alertsShown().length;
  await doAction(tab('Settings'), name, 'Remove');
  const shown = alertsShown().slice(before);
  if (shown.length !== 1)
    throw new Error(`Removing ${name} showed ${shown.length} alerts`);
  await pressAlertButton('Cancel');
  await goBackFrom('Manage Categories');
  await tapTab('Expenses');
  await settle();
  return shown[0];
}

/** The open list of where Move Expenses… can move the expenses of `name`: a screen with its title, or the view around a header with it. */
function moveList(name: string): HostView | undefined {
  const title = `Move ${name} Expenses`;
  const bar = navigationBars()
    .filter((candidate) => candidate.props.title === title)
    .at(-1);
  if (bar !== undefined)
    for (let view = bar.parent; view; view = view.parent)
      if (/^RNS(Modal)?Screen$/.test(String(view.type))) return view;
  const header = screen.queryAllByRole('header', { name: title }).at(-1);
  for (let outer = header?.parent; outer; outer = outer.parent)
    if (within(outer).queryAllByRole('button').length > 1) return outer;
  return undefined;
}

/**
 * Removes the category named `name` in Manage Categories, chooses Move Expenses…
 * and then `target`, and leaves Manage Categories open.
 */
export async function moveCategoryExpenses(name: string, target: string) {
  await tapTab('Settings');
  await fireEvent.press(within(settingsRoot()).getByText('Manage Categories'));
  await expectOpen('Manage Categories');
  await settle();
  await doAction(tab('Settings'), name, 'Remove');
  await pressAlertButton('Move Expenses…');
  await waitFor(() => expect(moveList(name)).toBeDefined());
  await settle();
  await fireEvent.press(
    within(moveList(name)!).getByRole('button', { name: target }),
  );
  await settle();
  await waitFor(() => expect(moveList(name)).toBeUndefined());
}
