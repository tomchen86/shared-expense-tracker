import { ActionSheetIOS, Alert, type AlertButton } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import type { GroupMember } from '../../src/groups';
import { nativeViews, navigationBars, titleOfBar } from './shell-tabs-app';
import { groupsRoot, storedGroups } from './groups-app';
import { settle } from './shell-appearance-app';

// The group details tests open a group's screen from its card and the sheets it
// opens, as a person would, and read the groups back through listGroups. They find
// each screen or sheet by the title of its navigation bar, wherever the app shows
// it, and press its title bar actions as the native bar reports a press on iOS, or
// as React Native buttons on Android. A member's menu is an action sheet on iOS and
// a dialog on Android: the test files spy on both, and the tests read whichever
// opened.

type HostView = ReturnType<typeof nativeViews>[number];

export const NO_EXPENSES = 'No expenses in this group yet.';
export const NOT_FOUND = 'Group not found.';
export const ALREADY_EXISTS = 'A member with this name already exists.';
export const RETAINED =
  'If removed, their historical payments and shares will be retained.';
export const REMOVE_FAILED = [
  'Unable to Remove Member',
  'The member could not be removed. Please try again.',
];
export const ADD_FAILED = [
  'Unable to Add Member',
  'The member could not be saved. Please try again.',
];
export const RENAME_MEMBER_FAILED = [
  'Unable to Rename Member',
  'The member could not be saved. Please try again.',
];
export const RENAME_GROUP_FAILED = [
  'Unable to Rename Group',
  'Your group could not be saved. Please try again.',
];

/** The title and message of the alert that asks to add the former member `name` back. */
export const addBackAlert = (name: string) => [
  `Add ${name} Back?`,
  `${name} was in this group before. Adding them back reconnects their past payments and shares.`,
];

// Navigation bars and sheets

/** The navigation bar titled `title`, wherever the app shows it. */
export const barTitled = (title: string) =>
  navigationBars().find((bar) => titleOfBar(bar) === title);

export const isOpen = (title: string) => barTitled(title) !== undefined;

export async function expectOpen(title: string) {
  await waitFor(() => expect(isOpen(title)).toBe(true));
}

export async function expectClosed(title: string) {
  await waitFor(() => expect(isOpen(title)).toBe(false));
}

const isScreen = (view: HostView) =>
  /^RNS(Modal)?Screen$/.test(String(view.type));

const presentedOtherThanByPush = (view: HostView) => {
  const presentation: unknown = view.props.stackPresentation;
  return presentation !== undefined && presentation !== 'push';
};

/**
 * The native screen that shows the bar titled `title`. On iOS a modal screen holds
 * a stack of its own for its navigation bar, so this is the nearest screen out from
 * the bar that is presented other than by a push, if there is one.
 */
export function screenOf(title: string): HostView {
  const bar = barTitled(title);
  if (bar === undefined) throw new Error(`${title} is not open`);
  return screenForBar(bar);
}

/** A sheet can have the same title as the screen underneath it. */
export function screenForBar(bar: HostView): HostView {
  let nearest: HostView | undefined;
  for (let view = bar.parent; view; view = view.parent) {
    if (!isScreen(view)) continue;
    nearest ??= view;
    if (presentedOtherThanByPush(view)) return view;
  }
  if (nearest === undefined)
    throw new Error(`${titleOfBar(bar)} is on no screen`);
  return nearest;
}

/** Whether `view` is part of what `owner` shows, not of its title bar or of a sheet over it. */
function inContentOf(owner: HostView, view: HostView) {
  for (let node = view.parent; node; node = node.parent) {
    if (node === owner) return true;
    if (String(node.type) === 'RNSScreenStackHeaderConfig') return false;
    if (isScreen(node) && presentedOtherThanByPush(node)) return false;
  }
  return false;
}

/** Whether the native screen refuses to be swiped down, as a native sheet is otherwise. */
export const refusesSwipeDown = (view: HostView) =>
  view.props.gestureEnabled === false ||
  view.props.preventNativeDismiss === true;

/** Swipes the sheet titled `title` down, which the native sheet reports as dismissed. */
export async function swipeDown(title: string) {
  const sheet = screenOf(title);
  if (refusesSwipeDown(sheet)) return;
  await act(async () => {
    await fireEvent(sheet, 'dismissed', { nativeEvent: { dismissCount: 1 } });
  });
  await settle();
}

/** Goes back from the pushed screen titled `title`, which the native stack reports as dismissed. */
export async function goBackFrom(title: string) {
  await act(async () => {
    await fireEvent(screenOf(title), 'dismissed', {
      nativeEvent: { dismissCount: 1 },
    });
  });
  await settle();
}

const textOf = (view: HostView): string =>
  view.children
    .map((child) => (typeof child === 'string' ? child : textOf(child)))
    .join('');

/** What a screen reader calls `view`: its label, or the text in it. */
export const accessibleName = (view: HostView): string =>
  view.props.accessibilityLabel ?? view.props['aria-label'] ?? textOf(view);

const isDisabled = (view: HostView) =>
  view.props.accessibilityState?.disabled === true ||
  view.props['aria-disabled'] === true;

/** Whether `view` is a group's large title, the button that opens and closes the full name (GROUPS-100.1). */
export const isLargeTitle = (view: HostView) =>
  view.props.accessibilityRole === 'button' &&
  view.props.accessibilityState?.expanded !== undefined;

function inLargeTitle(view: HostView) {
  for (let node: HostView | null = view; node; node = node.parent)
    if (isLargeTitle(node)) return true;
  return false;
}

/** The texts that `title`'s screen or sheet shows itself, top to bottom, besides a group's large title. */
export function textsOn(title: string) {
  const owner = screenOf(title);
  return within(owner)
    .queryAllByText(/./)
    .filter((view) => inContentOf(owner, view) && !inLargeTitle(view))
    .map(textOf);
}

// Title bar actions

interface BarMenuItem {
  title?: string;
  menuId?: string;
  disabled?: boolean;
}

interface BarItem {
  type: string;
  title?: string;
  accessibilityLabel?: string;
  variant?: string;
  disabled?: boolean;
  buttonId?: string;
  icon?: { type?: string; name?: string };
  menu?: { items: BarMenuItem[] };
}

export const barItemsOn = (bar: HostView, side: 'Left' | 'Right'): BarItem[] =>
  bar.props[`header${side}BarButtonItems`] ?? [];

function describeBarItem(item: BarItem) {
  if (item.type === 'menu')
    return {
      menu: item.accessibilityLabel,
      icon: item.icon?.type === 'sfSymbol' ? item.icon.name : item.icon,
      items: (item.menu?.items ?? []).map((entry) =>
        entry.disabled ? `${entry.title} (disabled)` : entry.title,
      ),
    };
  return `${item.accessibilityLabel || item.title} (${item.variant ?? 'plain'})`;
}

/** The iOS bar items on each side of the bar titled `title`; the right side starts from the trailing edge. */
export function barItems(title: string) {
  const bar = barTitled(title);
  if (bar === undefined) throw new Error(`${title} is not open`);
  return itemsOfBar(bar);
}

export function itemsOfBar(bar: HostView) {
  return {
    left: barItemsOn(bar, 'Left').map(describeBarItem),
    right: barItemsOn(bar, 'Right').map(describeBarItem),
  };
}

/** The Android header buttons on each side of the bar titled `title`, left to right. */
export function headerButtons(title: string) {
  const bar = barTitled(title);
  if (bar === undefined) throw new Error(`${title} is not open`);
  const sides: Record<'left' | 'right', string[]> = { left: [], right: [] };
  for (const subview of nativeViews(/^RNSScreenStackHeaderSubview$/, bar)) {
    const side: unknown = subview.props.type;
    if (side === 'left' || side === 'right')
      sides[side].push(
        ...within(subview).queryAllByRole('button').map(accessibleName),
      );
  }
  return sides;
}

interface Control {
  disabled: boolean;
  press: () => Promise<void>;
}

/** A button on the bar titled `title`: an iOS bar button or an Android header button. */
export function barAction(title: string, name: string): Control {
  const bar = barTitled(title);
  if (bar === undefined) throw new Error(`${title} is not open`);
  return barActionOn(bar, name);
}

/** A button on the navigation bar `bar`: an iOS bar button or an Android header button. */
export function barActionOn(bar: HostView, name: string): Control {
  const item = [...barItemsOn(bar, 'Left'), ...barItemsOn(bar, 'Right')].find(
    (candidate) =>
      candidate.type === 'button' &&
      (candidate.accessibilityLabel || candidate.title) === name,
  );
  if (item !== undefined) {
    const disabled = item.disabled === true;
    return {
      disabled,
      // The native bar reports a press by the button's ID, and none when disabled.
      press: async () => {
        if (!disabled)
          await fireEvent(bar, 'pressHeaderBarButtonItem', {
            nativeEvent: { buttonId: item.buttonId },
          });
      },
    };
  }
  const button = within(bar).getByRole('button', { name });
  const disabled = isDisabled(button);
  return {
    disabled,
    press: async () => {
      if (!disabled) await fireEvent.press(button);
    },
  };
}

/** Presses a button on the bar titled `title` and lets the save, if any, finish. */
export async function pressOnBar(title: string, name: string) {
  await barAction(title, name).press();
  await settle();
}

// Alerts

const alerts = () => jest.mocked(Alert.alert).mock.calls;

/** The alerts shown so far, as [title, message]. */
export const alertsShown = () => alerts().map((call) => call.slice(0, 2));

const buttonsOfLastAlert = (): AlertButton[] => alerts().at(-1)?.[2] ?? [];

export const lastAlertButtons = () =>
  buttonsOfLastAlert().map((button) => button.text);

/** The last alert's buttons, as [text, style]. */
export const lastAlertButtonStyles = () =>
  buttonsOfLastAlert().map(({ text, style }) => [text, style]);

/** Taps a button of the last alert, which runs its action, if it has one. */
export async function pressAlertButton(text: string) {
  const button = buttonsOfLastAlert().find(
    (candidate) => candidate.text === text,
  );
  if (button === undefined) throw new Error(`No ${text} in the last alert`);
  await act(() => button.onPress?.());
  await settle();
}

/** Whether Back or a tap outside closes the last alert on Android. */
export const lastAlertCancelable = () =>
  alerts().at(-1)?.[3]?.cancelable === true;

/** Closes the last alert as Back or a tap outside does on Android, which runs its onDismiss, if it has one. */
export async function dismissLastAlert() {
  const options = alerts().at(-1)?.[3];
  await act(() => options?.onDismiss?.());
  await settle();
}

// The group's screen

export async function openGroup(name: string) {
  await fireEvent.press(
    within(groupsRoot()).getByRole('button', { name: `Open ${name}` }),
  );
  await settle();
  await expectOpen(name);
}

/**
 * Chooses an action of the Group actions menu on the screen of the group named
 * `group`: from the native menu on iOS, or from the dialog of the more_vert button
 * on Android.
 */
export async function chooseGroupAction(group: string, action: string) {
  const bar = barTitled(group);
  if (bar === undefined) throw new Error(`${group} is not open`);
  const entries = barItemsOn(bar, 'Right').flatMap(
    (item) => item.menu?.items ?? [],
  );
  // iOS: the bar holds the native menu's items, so a missing one fails here.
  if (entries.length > 0)
    expect(entries.map((candidate) => candidate.title)).toContain(action);
  const entry = entries.find((candidate) => candidate.title === action);
  if (entry !== undefined) {
    if (!entry.disabled)
      await fireEvent(bar, 'pressHeaderBarButtonMenuItem', {
        nativeEvent: { menuId: entry.menuId },
      });
    await settle();
    return;
  }
  await fireEvent.press(
    within(bar).getByRole('button', { name: GROUP_ACTIONS }),
  );
  await settle();
  // Android's list dialog (SHELL-48.3), which only Android tests load.
  await jest
    .requireActual<typeof import('./android-dialog-app')>(
      './android-dialog-app',
    )
    .pressInListDialog(action);
  await settle();
}

/** The accessible name of a group's Group actions: with the dot of GROUPS-175.3, or without. */
export const GROUP_ACTIONS = /^Group actions(, new deleted expenses)?$/;

// Members

export async function openMembers(group: string) {
  await chooseGroupAction(group, 'Members');
  await expectOpen('Members');
  // The members are read from the local data once Members opens.
  await waitFor(() =>
    expect(membersShown().some((row) => row.endsWith(' (You)'))).toBe(true),
  );
}

/**
 * The buttons of Members that are no row of its list: the one above it, and those of the
 * notification section below it (GROUPS-215.1).
 */
const OUTSIDE_THE_LIST = [
  'Invite with Link',
  'Open System Settings',
  'Turn On Notifications',
  'Try Again',
];

/**
 * The buttons of the member list in Members, top to bottom, and the row marked (You)
 * when it is not a button, so the other tests still find it. Invite with Link sits
 * above the list and is no row of it (GROUPS-106.4).
 */
function memberRows() {
  const members = screenOf('Members');
  const all = members.queryAll(() => true, { includeSelf: true });
  const buttons = within(members)
    .queryAllByRole('button')
    .filter((button) => !OUTSIDE_THE_LIST.includes(accessibleName(button)));
  const inAButton = (view: HostView) =>
    buttons.some(
      (button) =>
        button.queryAll((node) => node === view, { includeSelf: true }).length,
    );
  return [
    ...within(members)
      .queryAllByText(/^.+ \(You\)$/)
      .filter((view) => !inAButton(view)),
    ...buttons,
  ]
    .filter((view) => inContentOf(members, view))
    .sort((a, b) => all.indexOf(a) - all.indexOf(b));
}

/** What Members lists, top to bottom: each row by its text, or a button by its accessible name. */
export const membersShown = () =>
  memberRows().map((view) =>
    view.props.accessibilityRole === 'button' || view.props.role === 'button'
      ? accessibleName(view)
      : textOf(view),
  );

/** Waits until Members lists `rows`, top to bottom. */
export async function expectMembers(rows: string[]) {
  await waitFor(() => expect(membersShown()).toEqual(rows));
}

/** A button in Members, by its accessible name. */
export function membersButton(name: string) {
  const members = screenOf('Members');
  const button = within(members)
    .queryAllByRole('button', { name })
    .find((view) => inContentOf(members, view));
  if (button === undefined) throw new Error(`No ${name} in Members`);
  return button;
}

export const isEnabled = (view: HostView) => !isDisabled(view);

/** A member's menu as the app shows it: an iOS action sheet or an Android dialog. */
export interface MemberMenu {
  title?: string | null;
  message?: string | null;
  items: string[];
  destructive: string[];
  cancel?: string;
  /** Whether a tap outside the menu, or Back on Android, closes it. */
  cancelable: boolean;
  choose: (item: string) => Promise<void>;
  /** Closes the menu as a tap outside it, or Back on Android, does. */
  dismiss: () => Promise<void>;
}

interface ActionSheetOptions {
  title?: string;
  message?: string;
  options: string[];
  destructiveButtonIndex?: number | number[];
  cancelButtonIndex?: number;
}

/** The action sheet calls so far, when the test file spies on them. */
const actionSheets = (): [ActionSheetOptions, (index: number) => void][] =>
  (
    ActionSheetIOS.showActionSheetWithOptions as unknown as {
      mock?: { calls: [ActionSheetOptions, (index: number) => void][] };
    }
  ).mock?.calls ?? [];

function sheetMenu([options, callback]: [
  ActionSheetOptions,
  (index: number) => void,
]): MemberMenu {
  const destructive = [options.destructiveButtonIndex ?? []].flat();
  const cancelIndex = options.cancelButtonIndex;
  return {
    title: options.title,
    message: options.message,
    items: options.options,
    destructive: destructive.map((index) => options.options[index]),
    cancel:
      cancelIndex === undefined ? undefined : options.options[cancelIndex],
    // iOS answers a tap outside an action sheet with its cancel button.
    cancelable: cancelIndex !== undefined,
    choose: async (item) => {
      const index = options.options.indexOf(item);
      if (index < 0) throw new Error(`No ${item} in the action sheet`);
      await act(() => callback(index));
      await settle();
    },
    dismiss: async () => {
      if (cancelIndex !== undefined) await act(() => callback(cancelIndex));
      await settle();
    },
  };
}

function dialogMenu(call: Parameters<typeof Alert.alert>): MemberMenu {
  const [title, message, buttons = [], options] = call;
  return {
    title,
    message,
    items: buttons.map((button) => button.text ?? ''),
    destructive: buttons
      .filter((button) => button.style === 'destructive')
      .map((button) => button.text ?? ''),
    cancel: buttons.find((button) => button.style === 'cancel')?.text,
    cancelable: options?.cancelable === true,
    choose: async (item) => {
      const button = buttons.find((candidate) => candidate.text === item);
      if (button === undefined) throw new Error(`No ${item} in the dialog`);
      await act(() => button.onPress?.());
      await settle();
    },
    dismiss: async () => {
      await act(() => options?.onDismiss?.());
      await settle();
    },
  };
}

/** Taps a member's row in Members; the menu it opened, if any. */
export async function tapMember(name: string): Promise<MemberMenu | undefined> {
  return menuAfterPressing(membersButton(name));
}

/** Only a menu that this tap opened, whether on Members or on Invite. */
export async function menuAfterPressing(
  button: HostView,
): Promise<MemberMenu | undefined> {
  const sheetsBefore = actionSheets().length;
  const alertsBefore = alerts().length;
  await fireEvent.press(button);
  await settle();
  const sheet = actionSheets()[sheetsBefore];
  if (sheet !== undefined) return sheetMenu(sheet);
  const dialog = alerts()[alertsBefore];
  return dialog === undefined ? undefined : dialogMenu(dialog);
}

/** Chooses an item of a member's menu. */
export async function chooseForMember(name: string, item: string) {
  const menu = await tapMember(name);
  if (menu === undefined) throw new Error(`Tapping ${name} opened no menu`);
  await menu.choose(item);
}

// The name forms (Rename Member, Rename Group) and Members' name field

export const memberNameField = () => screen.getByLabelText('Member name');
export const groupNameField = () => screen.getByLabelText('Group name');

/** Presses Return in a name field and lets the save, if any, finish. */
export async function pressReturn(field: HostView) {
  await act(async () => {
    await fireEvent(field, 'submitEditing', {
      nativeEvent: { text: field.props.value },
    });
  });
  await settle();
}

/** The name field in Members itself (GROUPS-29.2), if it shows one, not one on a screen over Members. */
export function memberField(): HostView | undefined {
  if (!isOpen('Members')) return undefined;
  const members = screenOf('Members');
  return within(members)
    .queryAllByLabelText('Member name')
    .find((field) => inContentOf(members, field));
}

/** Presses Add Member in Members and waits for the name field in Members (GROUPS-29.2). */
export async function openMemberField() {
  await fireEvent.press(membersButton('Add Member'));
  await settle();
  await waitFor(() => expect(memberField()).toBeDefined());
}

/**
 * Starts adding a member from Members, as the app lets a person: in a name field in
 * Members itself (GROUPS-29.2), or in a form over it, as the app did before. Tests
 * of other rules add members through these, so they hold either way.
 */
export async function startAddingMember() {
  if (memberField() === undefined) {
    await fireEvent.press(membersButton('Add Member'));
    await settle();
  }
  await waitFor(() =>
    expect(memberField() !== undefined || isOpen('Add Member')).toBe(true),
  );
  return { inForm: isOpen('Add Member') };
}

/** Opens the Add Member form the app had before GROUPS-29.2, for tests outside the acceptance tests that still use it. */
export async function openAddMember() {
  await fireEvent.press(membersButton('Add Member'));
  await settle();
  await expectOpen('Add Member');
}

/** Stops adding: closes the form, or empties the name field in Members and presses Return, which puts Add Member back. */
export async function stopAddingMember({ inForm }: { inForm: boolean }) {
  if (inForm) {
    await pressOnBar('Add Member', 'Cancel');
    await expectClosed('Add Member');
    return;
  }
  const field = memberField();
  if (field === undefined) return;
  await fireEvent.changeText(field, '');
  await pressReturn(field);
  await waitFor(() => expect(memberField()).toBeUndefined());
}

/** The rows Members lists for its members, without Add Member. */
const memberRowsShown = () =>
  membersShown().filter((row) => row !== 'Add Member');

/** Adds `name` from Members, saying yes if the app asks to add a former member back, and leaves Members as it was. */
export async function addMember(name: string) {
  const rows = memberRowsShown().length;
  const adding = await startAddingMember();
  const field = adding.inForm ? memberNameField() : memberField()!;
  await fireEvent.changeText(field, name);
  const alertsBefore = alerts().length;
  if (adding.inForm) await pressOnBar('Add Member', 'Add');
  else await pressReturn(field);
  if (alerts().length > alertsBefore && lastAlertButtons().includes('Add Back'))
    await pressAlertButton('Add Back');
  await waitFor(() => expect(memberRowsShown()).toHaveLength(rows + 1));
  if (adding.inForm) {
    await expectClosed('Add Member');
    return;
  }
  await waitFor(() => expect(memberField()?.props.value ?? '').toBe(''));
  await stopAddingMember(adding);
}

/** The large title in the content of the group's screen, a button named after the group, if the screen shows one (GROUPS-100.1). */
export function largeTitle(group: string): HostView | undefined {
  if (barTitled(group) === undefined) return undefined;
  const owner = screenOf(group);
  return within(owner)
    .queryAllByRole('button')
    .find(
      (button) =>
        isLargeTitle(button) &&
        inContentOf(owner, button) &&
        accessibleName(button) === group,
    );
}

/** Long presses the group's large title. */
export async function longPressLargeTitle(group: string) {
  const title = largeTitle(group);
  if (title === undefined) throw new Error(`${group} has no large title`);
  await fireEvent(title, 'longPress');
  await settle();
}

/** Opens Rename Member from the row `row`, which holds `name` (yours ends in " (You)"). */
export async function openRenameMember(row: string, name = row) {
  await chooseForMember(row, 'Rename');
  await expectOpen('Rename Member');
  await waitFor(() => expect(memberNameField().props.value ?? '').toBe(name));
}

/** Renames the member `from` to `to` from Members. */
export async function renameMember(from: string, to: string) {
  await openRenameMember(from);
  await fireEvent.changeText(memberNameField(), to);
  await pressOnBar('Rename Member', 'Save');
  await expectClosed('Rename Member');
  await waitFor(() => expect(membersShown()).toContain(to.trim()));
}

export async function removeMember(name: string) {
  await chooseForMember(name, 'Remove from Group');
}

export async function openRenameGroup(group: string) {
  await chooseGroupAction(group, 'Rename Group');
  await expectOpen('Rename Group');
  await waitFor(() => expect(groupNameField().props.value ?? '').toBe(group));
}

/** Opens the group's Members from the Groups root and adds `members` in order. */
export async function openWithMembers(group: string, members: string[]) {
  await openGroup(group);
  await openMembers(group);
  for (const member of members) await addMember(member);
}

// The local data

/** The members of the group named `group`, read through listGroups. */
export async function storedMembers(
  file: string,
  group: string,
): Promise<GroupMember[]> {
  const found = (await storedGroups(file)).find(
    (candidate) => candidate.name === group,
  );
  if (found === undefined) throw new Error(`No group named ${group}`);
  return found.members;
}

export const storedMemberNames = async (file: string, group: string) =>
  (await storedMembers(file, group)).map((member) => member.name);

export async function storedMember(file: string, group: string, name: string) {
  const member = (await storedMembers(file, group)).find(
    (candidate) => candidate.name === name,
  );
  if (member === undefined) throw new Error(`No ${name} in ${group}`);
  return member;
}
