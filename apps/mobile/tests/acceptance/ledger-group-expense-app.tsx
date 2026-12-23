import { Alert, StyleSheet, type AlertButton } from 'react-native';
import {
  act,
  fireEvent,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  navigationBars,
  nativeViews,
  push,
  tab,
  tapTab,
} from './shell-tabs-app';
import { settle } from './shell-appearance-app';
import { createGroup, groupsRoot, saveName, storedGroups } from './groups-app';
import {
  addMember,
  barTitled,
  expectClosed,
  goBackFrom,
  isLargeTitle,
  largeTitle,
  membersShown,
  openGroup,
  openMembers,
  openWithMembers,
  pressOnBar,
  removeMember,
  renameMember,
  screenOf,
} from './group-details-app';
import {
  archiveByAction,
  openArchivedGroups,
  pressRestore,
} from './group-archive-app';
import { listCategories } from '../../src/categories';
import { useThemeColors } from '../../src/ui/theme';
import { openNodeDatabase } from '../../src/storage/node';
import {
  categoryListView,
  chooseCategory,
  doAction,
  listsAreMenus,
  menuField,
  menuFields,
  menuOptions,
  pressInMenu,
  expectFormClosed,
  fillForm,
  formScreen,
  nameOf,
  openCategoryList,
  openNewExpense,
  presentedScreen,
  press,
  startExpenses,
  type ExpenseInput,
} from './ledger-expense-app';
import { isListControl, linesIn } from './ledger-expense-list-app';

// The group expense tests start the app as the expense form tests do
// (ledger-expense-app), save Taylor as your name, and create groups and add members
// as a person would, through the Groups tab (groups-app, group-details-app). They
// add group expenses through the expense form, and read them back through the
// ledger's listExpenses and from what the app shows. The form's lists (Select
// Group, Who Paid?, Split Between, Split, Left Over, Shared Between and each item's Who
// Shares It?) are system menus on
// iOS, which the helpers read
// and press through the ui/ MenuField of each row (ledger-expense-app). On Android
// they are sheets, which may be screens of their own or views in the form: the
// helpers find each by its title, as a navigation bar title or a header. The switch
// may be React Native's Switch or another control with the switch role. Group
// screens and the details pushed from them are found by the titles of their
// navigation bars, on whichever tab shows them.

type HostView = ReturnType<typeof nativeViews>[number];

export const SPLIT = 'Split with others';
export const ADD_NEW_CATEGORY = '+ Add New Category';
export const FORMER_MEMBER_LOCK =
  "Someone in this expense was removed from this group, so its amount and split can't be changed here. Other details can still be saved.";
export const HISTORICAL = [
  'Historical Shared Expense',
  'Restore its group before editing this expense.',
];
export const SHARED_HISTORY = 'Shared history';
export const SHARED_HISTORY_TEXT =
  'Payments and shares are preserved as read-only history. Restore this group before editing.';
export const NO_GROUP_ID = '00000000-0000-4000-8000-000000000000';

// Starting with groups

/**
 * Starts the app as startExpenses does, saves Taylor as your name, and creates each
 * group in `groups` with its members, added in order; ends on the Expenses tab.
 */
export async function startWithGroups(
  groups: Record<string, readonly string[]> = {},
) {
  const app = await startExpenses();
  await saveName('Taylor');
  for (const [group, members] of Object.entries(groups)) {
    await createGroup(group);
    if (members.length === 0) continue;
    await openWithMembers(group, [...members]);
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await goBackFrom(group);
  }
  await tapTab('Expenses');
  return app;
}

/** The stored group named `group`, read through listGroups. */
export async function storedGroup(file: string, group: string) {
  const found = (await storedGroups(file)).find(
    (candidate) => candidate.name === group,
  );
  if (found === undefined) throw new Error(`No group named ${group}`);
  return found;
}

/** The member IDs of the group's current members, by name. */
export async function memberIds(file: string, group: string) {
  const { members } = await storedGroup(file, group);
  return Object.fromEntries(
    members.map((member) => [member.name, member.id]),
  ) as Record<string, string>;
}

/** A stored category of the space `spaceId` as an expense stores it: its ID, name and color. */
export async function categoryIn(file: string, spaceId: string, name: string) {
  const database = openNodeDatabase(file, { readOnly: true });
  try {
    const found = (await listCategories(database, spaceId)).find(
      (candidate) => candidate.name === name,
    );
    if (found === undefined) throw new Error(`No category named ${name}`);
    return { id: found.id, name: found.name, color: found.color };
  } finally {
    await database.close();
  }
}

// Changing groups as a person would, from the Groups tab

/** Opens the group's Members from the Groups root, does `change`, then goes back to the Groups root. */
async function inMembers(group: string, change: () => Promise<void>) {
  await tapTab('Groups');
  await openGroup(group);
  await openMembers(group);
  await change();
  await pressOnBar('Members', 'Close');
  await expectClosed('Members');
  await goBackFrom(group);
}

/** Removes `member` from the group. The test file spies on the iOS action sheet. */
export const removeFromGroup = (group: string, member: string) =>
  inMembers(group, async () => {
    await removeMember(member);
    await waitFor(() => expect(membersShown()).not.toContain(member));
  });

/** Adds `member` to the group, saying yes if the app asks to add a former member back. */
export const addToGroup = (group: string, member: string) =>
  inMembers(group, () => addMember(member));

/** Renames the member `from` of the group to `to`. */
export const renameInGroup = (group: string, from: string, to: string) =>
  inMembers(group, () => renameMember(from, to));

/** Archives the group through its card on the Groups root. */
export async function archiveGroup(group: string) {
  await tapTab('Groups');
  await archiveByAction(group);
  await waitFor(() =>
    expect(
      within(groupsRoot()).queryByRole('button', { name: `Open ${group}` }),
    ).toBeNull(),
  );
}

/** Restores the group from Archived Groups, then goes back to the Settings root. */
export async function restoreGroup(group: string) {
  await openArchivedGroups();
  await pressRestore(group);
  await goBackFrom('Archived Groups');
}

/** Archives the group category `name`: Remove on its row in the group's Group Categories, then Archive. */
export async function archiveGroupCategory(groupId: string, name: string) {
  await tapTab('Settings');
  await push(`/settings/manage-categories?scopeKind=group&spaceId=${groupId}`);
  await waitFor(() =>
    expect(navigationBars(tab('Settings')).at(-1)?.props.title).toBe(
      'Group Categories',
    ),
  );
  await settle();
  await doAction(tab('Settings'), name, 'Remove');
  await chooseInAlert('Archive');
  await act(async () => router.back());
  await waitFor(() =>
    expect(navigationBars(tab('Settings')).at(-1)?.props.title).toBe(
      'Settings',
    ),
  );
  await tapTab('Expenses');
  await settle();
}

// Names and states

const textOf = (node: HostView | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

export const isSelected = (view: HostView) =>
  view.props.accessibilityState?.selected === true ||
  view.props['aria-selected'] === true;

/** Whether a control is disabled: through its accessibility state, or as a native switch is. */
export const isDisabled = (view: HostView) =>
  view.props.accessibilityState?.disabled === true ||
  view.props['aria-disabled'] === true ||
  view.props.disabled === true ||
  view.props.enabled === false ||
  view.props.editable === false;

const isOn = (view: HostView) =>
  view.props.value === true ||
  view.props.on === true ||
  view.props.accessibilityState?.checked === true ||
  view.props['aria-checked'] === true;

const inForm = () => within(formScreen());

// The switch and the rows under it

/**
 * The switch, found by its role and name among the form's native views: React
 * Native's Switch on Android is a native view that the testing library's role
 * queries do not take for an accessibility element.
 */
export function splitSwitch() {
  const found = formScreen().queryAll(
    (view) =>
      typeof view.type === 'string' &&
      (view.props.accessibilityRole === 'switch' ||
        view.props.role === 'switch') &&
      nameOf(view) === SPLIT,
  );
  if (found.length !== 1)
    throw new Error(`Expected one ${SPLIT} switch, found ${found.length}`);
  return found[0];
}

export const isSplitOn = () => isOn(splitSwitch());

/** Turns the switch on or off, as the native switch reports a change, else with a press. */
export async function setSplit(on: boolean) {
  const control = splitSwitch();
  if (isOn(control) !== on) {
    if (typeof control.props.onChange === 'function')
      await fireEvent(control, 'change', { nativeEvent: { value: on } });
    else await fireEvent.press(control);
  }
  await settle();
}

const ROWS = /^(Group|Paid by|Split between|Split), /;

export type RowLabel =
  'Group' | 'Paid by' | 'Split between' | 'Split' | 'Left over' | 'Between';

/**
 * How the names of the form's row labelled `row` start. The Left over row's label holds
 * what is left over, as in Left over $80.01 (LEDGER-293.3), so only its first words are
 * known.
 */
const rowStart = (row: RowLabel) =>
  row === 'Left over' ? `${row} ` : `${row}, `;

/**
 * The label of the form's menu for `row`, on iOS: `row` itself, but the whole label, such
 * as Left over $80.01, for the Left over row.
 */
const menuLabel = (row: RowLabel) =>
  row === 'Left over'
    ? (menuFields().find(({ props }) => props.label.startsWith(rowStart(row)))
        ?.props.label ?? row)
    : row;

/** The form's Group, Paid by, Split between and Split rows, top to bottom, by their names. */
export const splitRows = () =>
  (listsAreMenus()
    ? menuFields().map(({ props }) => `${props.label}, ${props.value}`)
    : inForm().queryAllByRole('button').map(nameOf)
  ).filter((name) => ROWS.test(name));

/** The form's row labelled `row`, such as Group: the view it draws on iOS, its button on Android. */
export function splitRow(row: RowLabel) {
  if (listsAreMenus()) return menuField(menuLabel(row)).view;
  const found = inForm()
    .queryAllByRole('button')
    .find((button) => nameOf(button).startsWith(rowStart(row)));
  if (found === undefined) throw new Error(`No ${row} on the form`);
  return found;
}

/**
 * What the row says after its label, such as Brisbane for Group, Brisbane. Not for the
 * Left over row, whose label changes: leftOver() gives its whole name.
 */
export const rowValue = (row: Exclude<RowLabel, 'Left over'>) =>
  listsAreMenus()
    ? menuField(row).props.value
    : nameOf(splitRow(row)).slice(row.length + 2);

/** Whether the row can't be pressed. */
export const isRowDisabled = (row: RowLabel) =>
  listsAreMenus()
    ? menuField(menuLabel(row)).props.disabled === true
    : isDisabled(splitRow(row));

/** Whether the form shows the row labelled `row`. */
export const hasRow = (row: RowLabel) =>
  listsAreMenus()
    ? menuFields().some(({ props }) =>
        `${props.label}, `.startsWith(rowStart(row)),
      )
    : inForm()
        .queryAllByRole('button')
        .some((button) => nameOf(button).startsWith(rowStart(row)));

// The lists the form opens

/** The lists one row of the form opens. */
export type RowListTitle =
  | 'Select Group'
  | 'Who Paid?'
  | 'Split Between'
  | 'Split'
  | 'Left Over'
  | 'Shared Between';

/** Those, and the list of who shares an item, which each item's For row opens (LEDGER-301.1). */
export type ListTitle = RowListTitle | 'Who Shares It?';

const ROW_OF_LIST = {
  'Select Group': 'Group',
  'Who Paid?': 'Paid by',
  'Split Between': 'Split between',
  Split: 'Split',
  'Left Over': 'Left over',
  'Shared Between': 'Between',
} as const;

const LIST_OF_ROW: Record<RowLabel, RowListTitle> = {
  Group: 'Select Group',
  'Paid by': 'Who Paid?',
  'Split between': 'Split Between',
  Split: 'Split',
  'Left over': 'Left Over',
  Between: 'Shared Between',
};

const CLOSERS: Record<ListTitle, string> = {
  'Select Group': 'Cancel',
  'Who Paid?': 'Done',
  'Split Between': 'Done',
  Split: 'Cancel',
  'Left Over': 'Cancel',
  'Shared Between': 'Done',
  'Who Shares It?': 'Done',
};

const SCREEN = /^RNS(Modal)?Screen$/;

function screenAround(view: HostView): HostView | undefined {
  for (let outer = view.parent; outer; outer = outer.parent)
    if (SCREEN.test(String(outer.type))) return outer;
  return undefined;
}

/**
 * The open list titled `title`: a screen with that title; else the React Native
 * Modal around a header with that title; else, drawn as a view in the form, the
 * nearest view around the header that holds the list's Cancel or Done and another
 * button, or failing that just its Cancel or Done, as an empty list does.
 */
function listView(title: ListTitle): HostView | undefined {
  const bar = navigationBars()
    .filter((candidate) => candidate.props.title === title)
    .at(-1);
  if (bar !== undefined) return screenAround(bar) ?? bar;
  const header = screen.queryAllByRole('header', { name: title }).at(-1);
  if (header === undefined) return undefined;
  let withCloser: HostView | undefined;
  for (let outer = header.parent; outer; outer = outer.parent) {
    if (String(outer.type) === 'Modal') return outer;
    if (SCREEN.test(String(outer.type))) break;
    const names = within(outer).queryAllByRole('button').map(nameOf);
    if (!names.includes(CLOSERS[title])) continue;
    if (names.some((name) => name !== CLOSERS[title])) return outer;
    withCloser ??= outer;
  }
  return withCloser;
}

/** Whether the list is open as a sheet, on Android. */
export const isListOpen = (title: ListTitle) => listView(title) !== undefined;

function openList(title: ListTitle) {
  const view = listView(title);
  if (view === undefined) throw new Error(`${title} is not open`);
  return view;
}

/** The names of the buttons that the list's navigation bar holds as iOS bar items. */
function barItemNames(title: ListTitle): string[] {
  const bar = barTitled(title);
  if (bar === undefined) return [];
  return (['Left', 'Right'] as const).flatMap((side) =>
    ((bar.props[`header${side}BarButtonItems`] as BarItem[] | undefined) ?? [])
      .filter((item) => item.type === 'button')
      .map((item) => item.accessibilityLabel || item.title || ''),
  );
}

/**
 * The buttons of the open list by name: those its navigation bar holds as iOS bar
 * items, then its views top to bottom, so its rows and, as a view, its Cancel or Done.
 */
export const listButtons = (title: ListTitle) => [
  ...barItemNames(title),
  ...within(openList(title)).queryAllByRole('button').map(nameOf),
];

/** The rows of the list open as a sheet, top to bottom, as [name, selected]. */
const sheetOptions = (title: ListTitle) =>
  within(openList(title))
    .queryAllByRole('button')
    .filter((button) => nameOf(button) !== CLOSERS[title])
    .map((button) => [nameOf(button), isSelected(button)] as const);

/** Presses the button named `name` in the list open as a sheet. */
async function pressInSheet(title: ListTitle, name: string) {
  const button = within(openList(title))
    .getAllByRole('button')
    .find((candidate) => nameOf(candidate) === name);
  if (button === undefined) throw new Error(`${title} has no ${name}`);
  await fireEvent.press(button);
  await settle();
}

/** The rows of the open list, top to bottom, as [name, selected]. */
export const listOptions = (title: RowListTitle) =>
  listsAreMenus()
    ? menuOptions(menuLabel(ROW_OF_LIST[title]))
    : sheetOptions(title);

/** Presses the row named `name` in the open list. */
export async function pressInList(title: RowListTitle, name: string) {
  if (listsAreMenus()) return pressInMenu(menuLabel(ROW_OF_LIST[title]), name);
  await pressInSheet(title, name);
}

/**
 * Whether the list stays open when one of its rows is pressed: on iOS its menu is one
 * for choosing several, on Android its sheet is still open after a press.
 */
export const listStaysOpen = (title: RowListTitle) =>
  listsAreMenus()
    ? menuField(menuLabel(ROW_OF_LIST[title])).props.multiple === true
    : isListOpen(title);

/** Waits for the list: on iOS only checks that its row can open its menu. */
export async function expectList(title: RowListTitle) {
  if (listsAreMenus()) {
    expect(isRowDisabled(ROW_OF_LIST[title])).toBe(false);
    return;
  }
  await waitFor(() => expect(isListOpen(title)).toBe(true));
  await settle();
}

export async function expectListClosed(title: ListTitle) {
  await waitFor(() => expect(isListOpen(title)).toBe(false));
}

/**
 * Closes the list. On iOS the form hears nothing when its menu closes, so this does
 * nothing there; on Android it presses the list's Cancel or Done, as its navigation
 * bar or as a button.
 */
export async function closeList(title: ListTitle) {
  if (listsAreMenus()) return;
  const bar = barTitled(title);
  if (bar !== undefined) await pressOnBar(title, CLOSERS[title]);
  else await pressInSheet(title, CLOSERS[title]);
  await expectListClosed(title);
}

/** Presses one of the form's rows and waits for the list it opens. */
export async function openRow(row: RowLabel) {
  if (listsAreMenus()) {
    expect(isRowDisabled(row)).toBe(false);
    return;
  }
  await fireEvent.press(splitRow(row));
  await expectList(LIST_OF_ROW[row]);
}

/** Picks a group in the open Select Group. */
export async function pickGroup(name: string) {
  await pressInList('Select Group', name);
  await expectListClosed('Select Group');
}

/**
 * Turns the switch on if it is off, then chooses the group named `name`. Turning it
 * on opens Select Group only on Android (LEDGER-46.2).
 */
export async function chooseGroup(name: string) {
  const wasOn = isSplitOn();
  if (!wasOn) await setSplit(true);
  if (wasOn || listsAreMenus()) await openRow('Group');
  await expectList('Select Group');
  await pickGroup(name);
}

/** The names Who Paid? marks as payers, top to bottom, with the list open. */
const markedPayers = () =>
  listOptions('Who Paid?')
    .filter(([, selected]) => selected)
    .map(([name]) => name);

/** Presses each of `names` in Who Paid?, in order, with the list already open. */
export async function togglePayers(...names: string[]) {
  for (const name of names) await pressInList('Who Paid?', name);
}

/** Opens Who Paid?, presses each of `names` in order, then closes it. */
export async function pressPayers(...names: string[]) {
  await openRow('Paid by');
  await togglePayers(...names);
  await closeList('Who Paid?');
}

/**
 * Makes the payers exactly `names`, in that order, by the names the list shows, such
 * as Taylor (You): takes out everyone Who Paid? marks, presses each name, then
 * closes the list.
 */
export async function choosePayers(...names: string[]) {
  await openRow('Paid by');
  await togglePayers(...markedPayers(), ...names);
  await closeList('Who Paid?');
}

/**
 * Makes `name` the only payer, by the name the list shows, such as Taylor (You):
 * presses them unless Who Paid? marks them already, takes out everyone else it
 * marks, then closes the list. On Android a list that closed at the first press, as
 * Who Paid? did while an expense had one payer, has left only that person, so there
 * is nothing more to press: the tests of LEDGER-48.3 and LEDGER-101.3 are the ones
 * that check the list stays open.
 */
export async function choosePayer(name: string) {
  await openRow('Paid by');
  if (!markedPayers().includes(name)) await pressInList('Who Paid?', name);
  if (!listsAreMenus() && !isListOpen('Who Paid?')) return;
  await togglePayers(...markedPayers().filter((marked) => marked !== name));
  await closeList('Who Paid?');
}

// The amount field of each payer, when two or more people pay (LEDGER-249.1)

type PayerName = string;

/** The amount field of the payer the form names `name`, such as Taylor (You). */
export const paidField = (name: PayerName) =>
  inForm().getByLabelText(`${name} paid`);

/** The names of the payers' amount fields on the form, top to bottom. */
export const paidFields = () =>
  inForm()
    .queryAllByLabelText(/ paid$/)
    .map(nameOf);

/** What the payer's amount field holds. */
export const paidText = (name: PayerName): string =>
  paidField(name).props.value ?? '';

/** The hint the payer's amount field shows while it is empty, if it has one. */
export const paidHint = (name: PayerName): string | undefined =>
  paidField(name).props.placeholder || undefined;

/** Types `text` over what the payer's amount field holds. */
export async function fillPaid(name: PayerName, text: string) {
  await fireEvent.changeText(paidField(name), text);
  await settle();
}

/**
 * The app's colours for text: call it before the app starts, as a hook's render becomes what
 * `screen` queries until then.
 */
export async function textColors() {
  const { textMuted, error } = (await renderHook(() => useThemeColors())).result
    .current;
  return { secondary: textMuted, error };
}

/** The colour a sentence under the fields is drawn in. */
export const colorOf = (sentence: { props: { style?: unknown } }) =>
  StyleSheet.flatten(
    sentence.props.style as Parameters<typeof StyleSheet.flatten>[0],
  )?.color;

/** The sentence under the payers' amount fields that says by how much they are off, if it is shown. */
export const paidNotice = () => inForm().queryByText(/^The amounts paid are /);

/** What that sentence says, if it is shown. */
export const paidNoticeText = () => {
  const notice = paidNotice();
  return notice === null ? undefined : textOf(notice);
};

/** Presses each of `names` in Split Between, in order, with the list already open. */
export async function toggleSharers(...names: string[]) {
  for (const name of names) await pressInList('Split Between', name);
}

/** The names Split Between marks as people to split between, top to bottom, with the list open. */
const markedSharers = () =>
  listOptions('Split Between')
    .filter(([, selected]) => selected)
    .map(([name]) => name);

/** Opens Split Between, presses each of `names` in order, then closes it. */
export async function pressSharers(...names: string[]) {
  await openRow('Split between');
  await toggleSharers(...names);
  await closeList('Split Between');
}

/**
 * Makes the split start from nobody and then presses each of `names` in order, by the
 * names the list shows, such as Taylor (You): takes out everyone Split Between marks,
 * as it marks every member once a group is chosen (LEDGER-50.6), presses each name,
 * then closes the list. A name given twice is pressed twice.
 */
export async function chooseSharers(...names: string[]) {
  await openRow('Split between');
  await toggleSharers(...markedSharers(), ...names);
  await closeList('Split Between');
}

// The way to split (LEDGER-282.3) and, by percentage, each person's field (LEDGER-283.2)

export type Way = 'Equally' | 'By percentage' | 'By amount' | 'By item';

/** Opens the Split list, chooses `way`, which closes it. */
export async function chooseWay(way: Way) {
  await openRow('Split');
  await pressInList('Split', way);
  await expectListClosed('Split');
}

/** The percentage field of the person the form names `name`, such as Taylor (You). */
export const percentageField = (name: string) =>
  inForm().getByLabelText(`${name} percentage`);

/**
 * The names of the people's percentage fields on the form, top to bottom. On Android the Split
 * row is named `Split, By percentage`, so the form's rows are left out.
 */
export const percentageFields = () =>
  inForm()
    .queryAllByLabelText(/ percentage$/)
    .map(nameOf)
    .filter((name) => !ROWS.test(name));

/** What the person's percentage field holds. */
export const percentageText = (name: string): string =>
  percentageField(name).props.value ?? '';

/** Types `text` over what the person's percentage field holds. */
export async function fillPercentage(name: string, text: string) {
  await fireEvent.changeText(percentageField(name), text);
  await settle();
}

/** Types each of `entries`, [the name the form shows, the text], into that person's percentage field. */
export async function fillPercentages(...entries: [string, string][]) {
  for (const [name, text] of entries) await fillPercentage(name, text);
}

/** The sentence under the percentage fields that says what they add up to, if it is shown. */
export const percentageNotice = () =>
  inForm().queryByText(/^The percentages add up to /);

/** What that sentence says, if it is shown. */
export const percentageNoticeText = () => {
  const notice = percentageNotice();
  return notice === null ? undefined : textOf(notice);
};

// By amount: each person's amount field (LEDGER-291.1), the Left over row (LEDGER-293.3),
// who shares what is left over (LEDGER-294.1) and each person's percentage of it
// (LEDGER-295.1)

/** The amount field of the person in the split the form names `name`, such as Taylor (You). */
export const amountField = (name: string) =>
  inForm().getByLabelText(`${name} amount`);

/**
 * The names of the people's amount fields on the form, top to bottom. On Android the Split
 * row is named `Split, By amount`, so the form's rows are left out.
 */
export const amountFields = () =>
  inForm()
    .queryAllByLabelText(/ amount$/)
    .map(nameOf)
    .filter((name) => !ROWS.test(name));

/** What the person's amount field holds. */
export const amountText = (name: string): string =>
  amountField(name).props.value ?? '';

/** Types `text` over what the person's amount field holds. */
export async function fillAmount(name: string, text: string) {
  await fireEvent.changeText(amountField(name), text);
  await settle();
}

/** Types each of `entries`, [the name the form shows, the text], into that person's amount field. */
export async function fillAmounts(...entries: [string, string][]) {
  for (const [name, text] of entries) await fillAmount(name, text);
}

/** The sentence under the amount fields that says by how much they are over, if it is shown. */
export const amountNoticeText = () => {
  const notice = inForm().queryByText(/^The split amounts are /);
  return notice === null ? undefined : textOf(notice);
};

/**
 * The whole name of the Left over row, such as Left over $80.01, Shared equally; undefined
 * when the form shows no such row.
 */
export const leftOver = (): string | undefined => {
  if (!hasRow('Left over')) return undefined;
  if (!listsAreMenus()) return nameOf(splitRow('Left over'));
  const { props } = menuField(menuLabel('Left over'));
  return `${props.label}, ${props.value}`;
};

export type LeftOverWay = 'Shared equally' | 'By percentage' | 'In proportion';

/** Opens the Left Over list, chooses `way`, which closes it. */
export async function chooseLeftOver(way: LeftOverWay) {
  await openRow('Left over');
  await pressInList('Left Over', way);
  await expectListClosed('Left Over');
}

/** Opens Shared Between, presses each of `names` in order, then closes it. */
export async function pressLeftOverSharers(...names: string[]) {
  await openRow('Between');
  for (const name of names) await pressInList('Shared Between', name);
  await closeList('Shared Between');
}

/** The names Shared Between marks, top to bottom: opens the list, reads it, then closes it. */
export async function leftOverSharers() {
  await openRow('Between');
  const marked = listOptions('Shared Between')
    .filter(([, selected]) => selected)
    .map(([name]) => name);
  await closeList('Shared Between');
  return marked;
}

/** The field for the percentage of what is left over of the person the form names `name`. */
export const leftOverPercentageField = (name: string) =>
  inForm().getByLabelText(`${name} percentage of left over`);

/** The names of those fields on the form, top to bottom. */
export const leftOverPercentageFields = () =>
  inForm()
    .queryAllByLabelText(/ percentage of left over$/)
    .map(nameOf);

/** What the person's field for a percentage of what is left over holds. */
export const leftOverPercentageText = (name: string): string =>
  leftOverPercentageField(name).props.value ?? '';

/** Types each of `entries`, [the name the form shows, the text], into that person's field for a percentage of what is left over. */
export async function fillLeftOverPercentages(...entries: [string, string][]) {
  for (const [name, text] of entries) {
    await fireEvent.changeText(leftOverPercentageField(name), text);
    await settle();
  }
}

// By item: a row of fields and a For row for each item (LEDGER-300.2, LEDGER-301.1), Add
// Item, and the sentences about the items (LEDGER-302.2, LEDGER-303.1). Items are counted
// from 1, as the form numbers them.

export const ITEM_LIMIT = 'An expense can have up to 100 items.';

/** The name field of the form's item number `item`. */
export const itemNameField = (item: number) =>
  inForm().getByLabelText(`Item ${item} name`);

/** The amount field of the form's item number `item`. */
export const itemAmountField = (item: number) =>
  inForm().getByLabelText(`Item ${item} amount`);

/** The names of the items' fields on the form, top to bottom. */
export const itemFields = () =>
  inForm()
    .queryAllByLabelText(/^Item \d+ (name|amount)$/)
    .map(nameOf);

/** How many items the form shows. */
export const itemCount = () =>
  inForm().queryAllByLabelText(/^Item \d+ name$/).length;

/** What the name and amount fields of each item hold, top to bottom. */
export const itemTexts = (): [string, string][] =>
  Array.from({ length: itemCount() }, (_, index) => [
    itemNameField(index + 1).props.value ?? '',
    itemAmountField(index + 1).props.value ?? '',
  ]);

/** The form's button named `name`, such as Add Item or Remove item 2, if it shows one. */
export const itemButton = (name: string) =>
  inForm()
    .queryAllByRole('button')
    .find((button) => nameOf(button) === name);

/** The names of the form's Remove item buttons, top to bottom. */
export const removeButtons = () =>
  inForm()
    .queryAllByRole('button')
    .map(nameOf)
    .filter((name) => /^Remove item \d+$/.test(name));

async function pressItemButton(name: string) {
  const button = itemButton(name);
  if (button === undefined) throw new Error(`No ${name} on the form`);
  await fireEvent.press(button);
  await settle();
}

/** Presses Add Item. */
export const addItem = () => pressItemButton('Add Item');

/** Presses Remove item `item`. */
export const removeItem = (item: number) =>
  pressItemButton(`Remove item ${item}`);

/** Types over the name, the amount or both of the form's item number `item`. */
export async function fillItem(
  item: number,
  { name, amount }: { name?: string; amount?: string },
) {
  if (name !== undefined) await fireEvent.changeText(itemNameField(item), name);
  if (amount !== undefined)
    await fireEvent.changeText(itemAmountField(item), amount);
  await settle();
}

/** The sentence that says by how much the items are over, if it is shown. */
export const itemsNoticeText = () => {
  const notice = inForm().queryByText(/^The items are /);
  return notice === null ? undefined : textOf(notice);
};

// The discount under By item (LEDGER-612.1), and what the form says below it: the items or the
// discount are over (LEDGER-302.2, LEDGER-614.1), or a receipt's items do not come to the
// amount (LEDGER-617.1).

/** The form's Discount field, or null when it shows none. */
export const discountField = () => inForm().queryByLabelText('Discount');

/** What the Discount field holds; undefined when the form shows none. */
export const discountText = (): string | undefined => {
  const field = discountField();
  return field === null ? undefined : (field.props.value ?? '');
};

/** Types `text` over what the Discount field holds. */
export async function fillDiscount(text: string) {
  const field = discountField();
  expect(field).not.toBeNull();
  await fireEvent.changeText(field!, text);
  await settle();
}

/** The sentences below the items and the discount that the form shows, top to bottom. */
export const itemSentences = () =>
  inForm().queryAllByText(
    /^(The items are |The discount is |There's a |Items may be |An item has )/,
  );
export const itemSentenceTexts = () => itemSentences().map(textOf);

/** The For rows of the items, top to bottom: their menus on iOS, their buttons on Android. */
const forMenus = () =>
  menuFields().filter(({ props }) => props.label === 'For');
const forButtons = () =>
  inForm()
    .queryAllByRole('button')
    .filter((button) => nameOf(button).startsWith('For, '));

function forMenu(item: number) {
  const found = forMenus()[item - 1];
  if (found === undefined) throw new Error(`No For row for item ${item}`);
  return found;
}

function forButton(item: number) {
  const found = forButtons()[item - 1];
  if (found === undefined) throw new Error(`No For row for item ${item}`);
  return found;
}

/** The view of the For row of item number `item`. */
export const itemForRow = (item: number) =>
  listsAreMenus() ? forMenu(item).view : forButton(item);

/** What the For row of each item says after its label, such as Everyone, top to bottom. */
export const itemsFor = (): string[] =>
  listsAreMenus()
    ? forMenus().map(({ props }) => props.value)
    : forButtons().map((button) => nameOf(button).slice('For, '.length));

/** Whether the For row of item number `item` can't be pressed. */
export const isItemForDisabled = (item: number) =>
  listsAreMenus()
    ? forMenu(item).props.disabled === true
    : isDisabled(forButton(item));

/** Presses the For row of item number `item` and waits for Who Shares It?. */
export async function openItemFor(item: number) {
  if (listsAreMenus()) {
    expect(isItemForDisabled(item)).toBe(false);
    return;
  }
  await fireEvent.press(forButton(item));
  await waitFor(() => expect(isListOpen('Who Shares It?')).toBe(true));
  await settle();
}

/** The rows of the Who Shares It? of item number `item`, open, as [name, selected]. */
export const itemForOptions = (item: number) => {
  if (!listsAreMenus()) return sheetOptions('Who Shares It?');
  const { props } = forMenu(item);
  return props.options.map(
    (option) => [option.name, props.selected.includes(option.id)] as const,
  );
};

/** Presses `name` in the Who Shares It? of item number `item`, which is open. */
export async function pressInItemFor(item: number, name: string) {
  if (!listsAreMenus()) return pressInSheet('Who Shares It?', name);
  const { props } = forMenu(item);
  if (props.disabled)
    throw new Error(`The For menu of item ${item} is disabled`);
  const option = props.options.find((candidate) => candidate.name === name);
  if (option === undefined) throw new Error(`Who Shares It? has no ${name}`);
  await act(async () => props.onSelect(option.id));
  await settle();
}

/** Whether the Who Shares It? of item number `item` stays open when a person is pressed. */
export const itemForStaysOpen = (item: number) =>
  listsAreMenus()
    ? forMenu(item).props.multiple === true
    : isListOpen('Who Shares It?');

/** Opens the Who Shares It? of item number `item`, presses each of `names` in order, then closes it. */
export async function pressItemPeople(item: number, ...names: string[]) {
  await openItemFor(item);
  for (const name of names) await pressInItemFor(item, name);
  await closeList('Who Shares It?');
}

/**
 * An item to add to the form: the name and the amount to type, where none types nothing,
 * and the people it is `for`, by the names the form shows: everyone in the split when
 * left out.
 */
export interface ItemInput {
  name?: string;
  amount?: string;
  for?: string[];
}

/**
 * Adds each of `items` after the items the form has, with Add Item, and fills it. `sharers`
 * are the people in the split, as the form names them: an item for only some of them has
 * the others pressed in its Who Shares It?.
 */
export async function addItems(sharers: string[], ...items: ItemInput[]) {
  for (const { for: people, ...typed } of items) {
    await addItem();
    const item = itemCount();
    await fillItem(item, typed);
    if (people !== undefined)
      await pressItemPeople(
        item,
        ...sharers.filter((name) => !people.includes(name)),
      );
  }
}

/** The names the Who Shares It? of item number `item` marks, top to bottom: opens it, reads it, then closes it. */
export async function itemPeople(item: number) {
  await openItemFor(item);
  const marked = itemForOptions(item)
    .filter(([, selected]) => selected)
    .map(([name]) => name);
  await closeList('Who Shares It?');
  return marked;
}

const isTitleBar = (view: HostView) =>
  String(view.type) === 'RNSScreenStackHeaderConfig';

/**
 * The lines of text inside `view`, top to bottom, besides those of a title bar: on Android the
 * form's bar holds its title, such as New Expense, as a text inside the screen.
 */
const linesOutsideBars = (view: HostView): string[] => {
  if (isTitleBar(view)) return [];
  if (view.queryAll(isTitleBar).length === 0) return linesIn(view);
  return view.children.flatMap((child) =>
    typeof child === 'string' ? [] : linesOutsideBars(child),
  );
};

/**
 * The lines of the RESULT block at the bottom of the form (LEDGER-286.3), after its
 * title: a name, a share and what comes of it for each person; undefined when the form
 * shows no such block.
 */
export const resultLines = (): string[] | undefined => {
  const lines = linesOutsideBars(formScreen());
  const title = lines.lastIndexOf('RESULT');
  return title < 0 ? undefined : lines.slice(title + 1);
};

/** The form's line titled RESULT, if it is shown. */
export const resultTitle = () => inForm().queryByText('RESULT');

// Adding group expenses through the form

export interface GroupExpenseInput extends ExpenseInput {
  group: string;
  /** The only payer as Who Paid? shows them, such as Taylor (You). */
  payer?: string;
  /**
   * In place of `payer`, the people who pay, in that order: each as [the name Who
   * Paid? shows, what to type in their amount field], where '' types nothing.
   */
  payers?: [string, string][];
  /** The people to split between, in the order to choose them. */
  sharers: string[];
  /**
   * Splits by percentage: what to type in the percentage field of each of `sharers`,
   * in their order, where '' types nothing.
   */
  percentages?: string[];
  /**
   * Splits by amount: what to type in the amount field of each of `sharers`, in their
   * order, where '' types nothing.
   */
  amounts?: string[];
  /** Splits By item: the items to add, in order. */
  items?: ItemInput[];
  /** With `items`, what to type in Discount. */
  discount?: string;
  /**
   * With `amounts` or `items`, how what is left over is split when not equally between everyone:
   * In proportion; equally between only `between`, by the names the form shows; or by
   * `percentages`, typed for each of `sharers` in their order, where '' types nothing.
   */
  leftOver?:
    'In proportion' | { between: string[] } | { percentages: string[] };
}

/**
 * Fills the open New Expense: amount, title, note and date first, then the group,
 * the payer or payers, the people to split between, their percentages or amounts or the
 * items if any and, last, the category, which the group's categories then hold.
 */
export async function fillGroupExpense({
  group,
  payer,
  payers,
  sharers,
  percentages,
  amounts,
  items,
  discount,
  leftOver: rest,
  category,
  ...input
}: GroupExpenseInput) {
  await fillForm({ amount: '100.01', title: 'Dinner', ...input });
  await chooseGroup(group);
  if (payers !== undefined) {
    await choosePayers(...payers.map(([name]) => name));
    for (const [name, typed] of payers)
      if (typed !== '') await fillPaid(name, typed);
  } else if (payer !== undefined) await choosePayer(payer);
  await chooseSharers(...sharers);
  if (percentages !== undefined) {
    await chooseWay('By percentage');
    for (const [index, typed] of percentages.entries())
      if (typed !== '') await fillPercentage(sharers[index], typed);
  }
  if (amounts !== undefined) {
    await chooseWay('By amount');
    for (const [index, typed] of amounts.entries())
      if (typed !== '') await fillAmount(sharers[index], typed);
  }
  if (items !== undefined) {
    await chooseWay('By item');
    await addItems(sharers, ...items);
    if (discount !== undefined) await fillDiscount(discount);
  }
  if (amounts !== undefined || items !== undefined) {
    if (rest === 'In proportion') await chooseLeftOver(rest);
    else if (rest !== undefined && 'percentages' in rest) {
      await chooseLeftOver('By percentage');
      await fillLeftOverPercentages(
        ...rest.percentages
          .map((typed, index): [string, string] => [sharers[index], typed])
          .filter(([, typed]) => typed !== ''),
      );
    } else if (rest !== undefined)
      await pressLeftOverSharers(
        ...sharers.filter((name) => !rest.between.includes(name)),
      );
  }
  if (category !== undefined) await chooseCategory(category);
}

/** Adds a group expense through New Expense on the Expenses tab: Dinner for 100.01 unless `input` says otherwise. */
export async function addGroupExpense(input: GroupExpenseInput) {
  await tapTab('Expenses');
  await openNewExpense();
  await fillGroupExpense(input);
  await press('Add');
  await expectFormClosed();
}

// The categories screen the form opens

const CATEGORY_SCREENS = ['Manage Categories', 'Group Categories'];

/** The navigation bar of the categories screen presented over the form, if one is open. */
export const categorySheetBar = () =>
  navigationBars()
    .filter((bar) => CATEGORY_SCREENS.includes(bar.props.title))
    .at(-1);

/** The title of the categories screen over the form, if one is open. */
export const categorySheetTitle = (): string | undefined =>
  categorySheetBar()?.props.title;

/** The native screen the categories screen over the form is presented in. */
export function categorySheet(): HostView {
  const bar = categorySheetBar();
  const sheet = bar && presentedScreen(bar);
  if (sheet === undefined) throw new Error('No categories screen is open');
  return sheet;
}

export async function expectCategorySheet(title: string) {
  await waitFor(() => expect(categorySheetTitle()).toBe(title));
  await settle();
}

/**
 * Opens the categories screen over the form by its URL: Manage Categories, or the
 * Group Categories of `groupId`. The form itself no longer leads there.
 */
export async function openCategorySheet(groupId?: string) {
  await push(
    groupId === undefined
      ? '/manage-categories'
      : `/manage-categories?scopeKind=group&spaceId=${groupId}`,
  );
  await waitFor(() => expect(categorySheetTitle()).toBeDefined());
  await settle();
}

/** Whether New Category is open over the form. */
export const isNewCategoryOpen = () =>
  barTitled('New Category') !== undefined ||
  screen.queryByLabelText('Category name') !== null;

/** Presses + Add New Category in the category list, which opens New Category over the form. */
export async function openNewCategory() {
  if (listsAreMenus()) {
    const { action } = menuField('Category').props;
    if (action === undefined) throw new Error('The menu has no action');
    expect(action.label).toBe(ADD_NEW_CATEGORY);
    await act(async () => action.onPress());
  } else {
    await openCategoryList();
    await fireEvent.press(
      within(categoryListView()).getByRole('button', {
        name: ADD_NEW_CATEGORY,
      }),
    );
  }
  await waitFor(() => expect(isNewCategoryOpen()).toBe(true));
  await settle();
}

/** Adds the category `name` from + Add New Category. */
export async function addNewCategoryFromForm(name: string) {
  await openNewCategory();
  await fireEvent.changeText(screen.getByLabelText('Category name'), name);
  await pressInCategoryForm('Add');
}

/** Presses Close on the categories screen over the form. */
export async function closeCategorySheet() {
  const title = categorySheetTitle();
  if (title === undefined) throw new Error('No categories screen is open');
  await pressOnBar(title, 'Close');
  await waitFor(() => expect(categorySheetTitle()).toBeUndefined());
  await settle();
}

/** Presses a button of the last alert. */
async function chooseInAlert(text: string) {
  const buttons: AlertButton[] =
    jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  const button = buttons.find((candidate) => candidate.text === text);
  if (button === undefined) throw new Error(`The last alert has no ${text}`);
  await act(async () => button.onPress?.());
  await settle();
}

/**
 * Presses `name` in the category form and waits for it to close: on its navigation
 * bar when it is a screen of its own, else the nearest button so named around its
 * name field, which is the form's and never the expense form's Add underneath.
 */
export async function pressInCategoryForm(name: 'Add' | 'Save') {
  const title = name === 'Add' ? 'New Category' : 'Edit Category';
  if (barTitled(title) !== undefined) await pressOnBar(title, name);
  else {
    const field = screen.getByLabelText('Category name');
    let button: HostView | undefined;
    for (let outer = field.parent; outer && !button; outer = outer.parent)
      button = within(outer)
        .queryAllByRole('button')
        .find((candidate) => nameOf(candidate) === name);
    if (button === undefined)
      throw new Error(`The category form has no ${name}`);
    await fireEvent.press(button);
  }
  await settle();
  await waitFor(() =>
    expect(screen.queryByLabelText('Category name')).toBeNull(),
  );
}

/** Removes a category on the categories screen over the form, then chooses `choice` in the alert. */
export async function removeCategoryInSheet(
  name: string,
  choice: 'Delete' | 'Archive',
) {
  await doAction(categorySheet(), name, 'Remove');
  await chooseInAlert(choice);
}

/**
 * The open Move list of `name`, found as categories.test.tsx finds it: a screen
 * with its title, or the nearest view around a header with its title that holds
 * its Cancel and the categories to move to.
 */
function moveListOf(name: string): HostView | undefined {
  const title = `Move ${name} Expenses`;
  const bar = navigationBars()
    .filter((candidate) => candidate.props.title === title)
    .at(-1);
  if (bar !== undefined) return screenAround(bar) ?? bar;
  const header = screen.queryAllByRole('header', { name: title }).at(-1);
  for (let outer = header?.parent; outer; outer = outer.parent) {
    const buttons = within(outer).queryAllByRole('button').map(nameOf);
    if (buttons.includes('Cancel') && buttons.some((it) => it !== 'Cancel'))
      return outer;
  }
  return undefined;
}

/** Moves a category's expenses to `to` on the categories screen over the form, which archives it. */
export async function moveExpensesInSheet(name: string, to: string) {
  await doAction(categorySheet(), name, 'Remove');
  await chooseInAlert('Move Expenses…');
  await waitFor(() => expect(moveListOf(name)).toBeDefined());
  await settle();
  await fireEvent.press(
    within(moveListOf(name)!).getByRole('button', { name: to }),
  );
  await settle();
}

// Group screens, on the Groups tab or, for archived groups, on the Settings tab

/** Whether `view` is in a title bar, which on iOS sits inside its screen. */
function inTitleBar(view: HostView) {
  for (let node = view.parent; node; node = node.parent)
    if (isTitleBar(node)) return true;
  return false;
}

/** The buttons on the screen of the group named `group`, besides its title bar. */
const groupButtons = (group: string) =>
  within(screenOf(group))
    .queryAllByRole('button')
    .filter((button) => !inTitleBar(button));

/** The expense cards on the group's screen, top to bottom: its buttons besides its large title, the number of expenses to review (GROUPS-107.3), the number of changes that were not applied (GROUPS-170.3), +, Restore Group, the repayments' rows (LEDGER-350.3) and the list's controls, which include the total and the card of your net. */
export const groupCards = (group: string) =>
  groupButtons(group).filter((button) => {
    const name = nameOf(button);
    return (
      !isLargeTitle(button) &&
      name !== 'Add expense' &&
      name !== 'Restore Group' &&
      !/, Repayment, /.test(name) &&
      !/^Group Total: /.test(name) &&
      // The card of your net (GROUPS-69.7).
      button.props.accessibilityHint !== 'Opens Balances' &&
      !/^\d+ expenses? needs? review$/.test(name) &&
      !/^\d+ changes? (wasn't|weren't) applied$/.test(name) &&
      !isListControl(button)
    );
  });

/** The titles of the cards on the group's screen, top to bottom. */
export const groupCardTitles = (group: string) =>
  groupCards(group).map((shown) => linesIn(shown)[0]);

/** The card on the group's screen whose first line is `title`. */
export function groupCard(group: string, title: string) {
  const found = groupCards(group).find(
    (candidate) => linesIn(candidate)[0] === title,
  );
  if (found === undefined) throw new Error(`No card for ${title} on ${group}`);
  return found;
}

/**
 * Uses the Delete expense action of the card titled `title` on the group's screen,
 * as VoiceOver or TalkBack does; swiping to show Delete is a gesture only the E2E
 * flow makes (ADR-0008).
 */
export async function deleteFromGroup(group: string, title: string) {
  const view = groupCard(group, title);
  const actions: { name: string; label?: string }[] =
    view.props.accessibilityActions ?? [];
  const action = actions.find(
    (candidate) => (candidate.label ?? candidate.name) === 'Delete expense',
  );
  if (action === undefined)
    throw new Error(
      `The card of ${title} on ${group} has no Delete expense action`,
    );
  await fireEvent(view, 'accessibilityAction', {
    nativeEvent: { actionName: action.name },
  });
  await settle();
}

/** The group screen's + button, if it shows one. */
export const groupAddButton = (group: string) =>
  groupButtons(group).find((button) => nameOf(button) === 'Add expense');

/** The lines of text on the group's screen under its large title, top to bottom. */
export const groupLines = (group: string) =>
  linesIn(screenOf(group)).slice(largeTitle(group) === undefined ? 0 : 1);

// Details on any tab

/** The navigation bars of the expense details open on the tab `tabName`. */
export const detailBarsOn = (tabName: string) =>
  navigationBars(tab(tabName)).filter((bar) => bar.props.title === 'Expense');

function detailBarOn(tabName: string) {
  const bar = detailBarsOn(tabName).at(-1);
  if (bar === undefined) throw new Error(`No expense details on ${tabName}`);
  return bar;
}

/** The native screen of the details open on the tab `tabName`. */
export function detailScreenOn(tabName: string): HostView {
  for (let outer = detailBarOn(tabName).parent; outer; outer = outer.parent)
    if (String(outer.type) === 'RNSScreen') return outer;
  throw new Error('The details are not a screen');
}

/** The lines of text on the details open on the tab `tabName`, top to bottom. */
export const detailLinesOn = (tabName: string) =>
  linesIn(detailScreenOn(tabName));

export async function expectDetailsOn(tabName: string, title: string) {
  await waitFor(() => expect(detailBarsOn(tabName)).toHaveLength(1));
  await waitFor(() => expect(detailLinesOn(tabName)).toContain(title));
  await settle();
}

interface BarItem {
  type: string;
  title?: string;
  accessibilityLabel?: string;
  disabled?: boolean;
  buttonId?: string;
}

/** The details' Edit on the tab `tabName`: whether it shows, and whether it is disabled. */
export function editOn(tabName: string) {
  const bar = detailBarOn(tabName);
  const item = (
    (bar.props.headerRightBarButtonItems as BarItem[] | undefined) ?? []
  ).find(
    (candidate) =>
      candidate.type === 'button' &&
      (candidate.accessibilityLabel || candidate.title) === 'Edit',
  );
  if (item !== undefined)
    return {
      disabled: item.disabled === true,
      press: () =>
        item.disabled === true
          ? Promise.resolve()
          : fireEvent(bar, 'pressHeaderBarButtonItem', {
              nativeEvent: { buttonId: item.buttonId },
            }),
    };
  const button = within(bar).queryByRole('button', { name: 'Edit' });
  if (button === null) return undefined;
  return {
    disabled: isDisabled(button),
    press: () => fireEvent.press(button),
  };
}

/** The text of a view, for the rare check that needs more than its lines. */
export const shownText = (view: HostView) => textOf(view);
