import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { router } from 'expo-router';
import { anyButton, nameOf } from './ledger-expense-app';
import { card, emojiIn } from './ledger-expense-list-app';
import { isDisabled, isSelected, shownText } from './ledger-group-expense-app';
import { settle } from './shell-appearance-app';
import { navigationBars, push, tab, tapTab } from './shell-tabs-app';

// What the tests of a category's chosen icon share (CATEGORIES-64.1 to CATEGORIES-69.1):
// the 40 icons, the ICON section of the category form, and the emoji on an expense's card.
// The form is found as the other category tests find it: by its name field, its buttons by
// their role and accessibility labels, in a navigation bar or as views.

/** The 40 icons the app offers, in order, each as CATEGORIES-64.1 writes it. */
export const ICONS = [
  '\u{1F37D}️',
  '☕️',
  '\u{1F37A}',
  '\u{1F6D2}',
  '\u{1F6CD}️',
  '\u{1F455}',
  '\u{1F484}',
  '✂️',
  '\u{1F697}',
  '⛽️',
  '\u{1F68C}',
  '\u{1F686}',
  '\u{1F6B2}',
  '✈️',
  '\u{1F3E8}',
  '\u{1F3E0}',
  '\u{1F6CB}️',
  '\u{1F527}',
  '⚡️',
  '\u{1F4A7}',
  '\u{1F4F1}',
  '\u{1F4BB}',
  '\u{1F39F}️',
  '\u{1F3AE}',
  '\u{1F3B5}',
  '⚽️',
  '\u{1F3C3}',
  '\u{1F4DA}',
  '\u{1F393}',
  '\u{1F48A}',
  '\u{1F3E5}',
  '\u{1F476}',
  '\u{1F43E}',
  '\u{1F381}',
  '❤️',
  '\u{1F4BC}',
  '\u{1F4B0}',
  '\u{1F4B3}',
  '\u{1F6E1}️',
  '\u{1F3F7}️',
];

// The icons and emoji the scenarios name.
export const COFFEE = '☕️';
export const CART = '\u{1F6D2}';
export const BAGS = '\u{1F6CD}️';
export const PLANE = '✈️';
export const HOTEL = '\u{1F3E8}';
export const GAME = '\u{1F3AE}';
export const NOTE = '\u{1F3B5}';
export const RUNNER = '\u{1F3C3}';
export const GIFT = '\u{1F381}';
export const TAG = '\u{1F3F7}️';
/** An emoji the app does not offer. */
export const TREX = '\u{1F996}';

/** The accessibility label of "Automatic icon", which stands for no chosen icon. */
export const AUTOMATIC = 'Automatic icon';

/** The accessibility label of an icon's button. */
export const select = (icon: string) => `Select icon ${icon}`;

/** The labels of the 41 buttons under ICON, in order. */
export const ICON_LABELS = [AUTOMATIC, ...ICONS.map(select)];

// Manage Categories and Group Categories, on the Settings tab

const settingsTitle = () => navigationBars(tab('Settings')).at(-1)?.props.title;

/** Opens Manage Categories from the Settings root, or a group's Group Categories by its URL. */
export async function openCategories(groupId?: string) {
  await tapTab('Settings');
  if (groupId === undefined)
    await fireEvent.press(screen.getByText('Manage Categories'));
  else
    await push(
      `/settings/manage-categories?scopeKind=group&spaceId=${groupId}`,
    );
  await waitFor(() =>
    expect(settingsTitle()).toBe(
      groupId === undefined ? 'Manage Categories' : 'Group Categories',
    ),
  );
  await settle();
}

/** Goes back to the Settings root, and selects Expenses. */
export async function closeCategories() {
  await act(async () => router.back());
  await waitFor(() => expect(settingsTitle()).toBe('Settings'));
  await tapTab('Expenses');
  await settle();
}

// The category form

const nameField = () => screen.queryByLabelText('Category name');

export const formIsOpen = () => nameField() !== null;

/** Opens New Category from the open categories screen. */
export async function openNewCategory() {
  await anyButton('Add category').press();
  await waitFor(() => expect(formIsOpen()).toBe(true));
  await settle();
}

/** Opens the Edit Category of the category named `name` on the open categories screen. */
export async function openEditCategory(name: string) {
  await fireEvent.press(within(tab('Settings')).getByText(name));
  await waitFor(() => expect(formIsOpen()).toBe(true));
  await settle();
}

/** Types `name` into the form's name field. */
export async function typeName(name: string) {
  await fireEvent.changeText(screen.getByLabelText('Category name'), name);
}

/** Presses a button of the form, which may then stay open. */
export async function pressInForm(name: 'Add' | 'Save' | 'Cancel') {
  await anyButton(name).press();
  await settle();
}

/** Presses Add, Save or Cancel, and waits for the form to close. */
export async function closeForm(name: 'Add' | 'Save' | 'Cancel') {
  await pressInForm(name);
  await waitFor(() => expect(formIsOpen()).toBe(false));
  await settle();
}

// The ICON section (CATEGORIES-66.1)

type HostView = ReturnType<typeof screen.getByRole>;

/** The buttons under ICON, in screen order: "Automatic icon" and each "Select icon <icon>". */
export const iconButtons = (): HostView[] =>
  screen.queryAllByRole('button', {
    name: /^(Automatic icon|Select icon .+)$/,
  });

/** Their accessibility labels, in screen order. */
export const iconLabels = () => iconButtons().map(nameOf);

/** The labels of the ones marked as selected. */
export const selectedIcons = () => iconButtons().filter(isSelected).map(nameOf);

/** The labels of the ones that are disabled. */
export const disabledIcons = () => iconButtons().filter(isDisabled).map(nameOf);

/** Presses "Automatic icon", or an icon's button. */
export async function pressIcon(label: string) {
  await fireEvent.press(screen.getByRole('button', { name: label }));
  await settle();
}

/** Everything "Automatic icon" shows, as one text: the word and the emoji the name gives. */
export const automaticShows = () =>
  shownText(screen.getByRole('button', { name: AUTOMATIC }));

// Whole changes, as a person makes them

/**
 * Adds the category `name` in Manage Categories, or in the group's Group Categories when
 * `groupId` is given, pressing the button labelled `icon` first when one is given; ends on
 * the Expenses tab.
 */
export async function addCategoryWithIcon(
  name: string,
  icon?: string,
  groupId?: string,
) {
  await openCategories(groupId);
  await openNewCategory();
  await typeName(name);
  if (icon !== undefined) await pressIcon(icon);
  await closeForm('Add');
  await closeCategories();
}

/**
 * Changes the category `name` in its Edit Category: presses the button labelled `icon`
 * when one is given, types `newName` when one is given, and saves; ends on the Expenses tab.
 */
export async function changeCategory(
  name: string,
  change: { icon?: string; newName?: string; color?: string },
  groupId?: string,
) {
  await openCategories(groupId);
  await openEditCategory(name);
  if (change.newName !== undefined) await typeName(change.newName);
  if (change.color !== undefined)
    await fireEvent.press(
      screen.getByRole('button', { name: `Select color ${change.color}` }),
    );
  if (change.icon !== undefined) await pressIcon(change.icon);
  await closeForm('Save');
  await closeCategories();
}

/** Gives the category `name` the icon whose button is labelled `icon`. */
export const chooseIcon = (name: string, icon: string, groupId?: string) =>
  changeCategory(name, { icon }, groupId);

/**
 * The labels marked as selected under ICON when the Edit Category of `name` opens; closes
 * the form with Cancel and ends on the Expenses tab.
 */
export async function selectedFor(name: string, groupId?: string) {
  await openCategories(groupId);
  await openEditCategory(name);
  const selected = selectedIcons();
  await closeForm('Cancel');
  await closeCategories();
  return selected;
}

// An expense's card

/** The emoji on the card titled `title` on the expense list (LEDGER-33.5). */
export const emojiOn = (title: string) => emojiIn(card(title));
