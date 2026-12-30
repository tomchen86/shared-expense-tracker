import { StyleSheet } from 'react-native';
import { fireEvent } from '@testing-library/react-native';
import { nativeViews } from './shell-tabs-app';

// The SwiftUI menus that the app gives iOS: the `Menu` of @expo/ui, and no other. Only a device
// opens one, so the tests read what the app hands over, and tell the menu what the system would.
//
// Any other system menu, such as a context menu or one of another package, is not seen here: a +
// button that has one reads as offering nothing. An app that needs one needs these helpers changed
// first, which is the spec author's to do.

type HostView = ReturnType<typeof nativeViews>[number];

interface Modifier {
  $type?: string;
  label?: string;
  disabled?: boolean;
  order?: string;
}

export const modifiersOf = (view: HostView) =>
  (view.props.modifiers ?? []) as Modifier[];

/** Jest names every SwiftUI view alike, so what it is given tells which one it is. */
export const swiftViews = (prop: string, root: HostView) =>
  nativeViews(/ExpoUI/, root).filter(({ props }) => props[prop] !== undefined);
export const swiftMenus = (root: HostView) =>
  swiftViews('hasPrimaryAction', root);
export const swiftButtons = (root: HostView) =>
  swiftViews('onButtonPress', root);
export const swiftLabel = (view: HostView) =>
  modifiersOf(view).find(({ $type }) => $type === 'accessibilityLabel')
    ?.label ?? (view.props.label as string | undefined);
export const swiftDisabled = (view: HostView) =>
  modifiersOf(view).some(
    ({ $type, disabled }) => $type === 'disabled' && disabled !== false,
  );

/** The entries of a menu, the nearest to its button first when it opens upward, as from a + button. */
export function entriesFromTheButton(menu: HostView) {
  const entries = swiftButtons(menu);
  // iOS turns the order around by itself, unless it is told to keep it.
  const isFixed = modifiersOf(menu).some(
    ({ $type, order }) => $type === 'menuOrder' && order === 'fixed',
  );
  return isFixed ? entries.reverse() : entries;
}

// A + button that a system menu lies over

const isInside = (view: HostView, outer: HostView) => {
  for (let node = view.parent; node; node = node.parent)
    if (node === outer) return true;
  return false;
};

/** What floats over the screen as the button: the view that is placed there, itself or around it. */
export function floatingBox(button: HostView) {
  for (let view: HostView | null = button; view; view = view.parent)
    if (StyleSheet.flatten(view.props.style)?.position === 'absolute')
      return view;
  return button;
}

/** The system's menu that lies over the button and opens, if the app gave it one. */
export const menuOver = (button: HostView): HostView | undefined =>
  swiftMenus(floatingBox(button)).find((menu) => !swiftDisabled(menu));

/** Whether the button hears of a finger on it: a menu beside it, not in it, keeps the touch. */
export function hearsTouches(button: HostView) {
  const menu = menuOver(button);
  return menu === undefined || isInside(menu, button);
}

/** The system reports a tap to the menu over the button; one without an action of its own opens. */
export async function tapMenuOver(button: HostView) {
  const menu = menuOver(button);
  if (menu === undefined) return;
  expect(menu.props.hasPrimaryAction).toBe(true);
  await fireEvent(menu, 'primaryAction');
}

/**
 * Taps a + button as a finger does. Where a menu lies in it, both hear of the tap: React Native's
 * button and then the menu, as measured on iOS 27.2.
 */
export async function tapAddButton(button: HostView) {
  const isHeard = hearsTouches(button);
  if (isHeard) await fireEvent.press(button);
  await tapMenuOver(button);
}
