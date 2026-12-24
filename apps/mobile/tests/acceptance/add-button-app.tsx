import { act, fireEvent } from '@testing-library/react-native';
import {
  listDialog,
  listDialogRows,
  pressInListDialog,
} from './android-dialog-app';
import { nameOf } from './ledger-expense-app';
import { actionLabels } from './ledger-trash-app';
import { holdDown, liftFinger } from './shell-actions-app';
import { settle } from './shell-appearance-app';
import { isInHint, type nativeViews } from './shell-tabs-app';
import {
  entriesFromTheButton,
  floatingBox,
  hearsTouches,
  menuOver,
  swiftLabel,
  swiftMenus,
  tapMenuOver,
} from './swift-menu-app';

// Holding a + button (LEDGER-641.1). On Android the button hears of it and opens the app's list
// dialog. On iOS the system opens the menu that the app laid over the button, which only a device
// shows, so the tests read that menu.

type HostView = ReturnType<typeof nativeViews>[number];

/** Longer than both React Native and iOS wait before a press is a long one. */
const LONG_PRESS_MS = 700;

/** Puts a finger on the button. */
export async function touchAddButton(button: HostView) {
  if (hearsTouches(button)) await holdDown(button);
}

/**
 * Lifts the finger again at once, which makes it a tap. A menu over the button hears of it in the
 * same moment, before any time passes, as measured on iOS 27.2.
 */
export async function liftFromAddButton(button: HostView) {
  const tapMenu = () => tapMenuOver(button);
  if (hearsTouches(button)) await liftFinger(button, tapMenu);
  else await tapMenu();
  await settle();
}

/**
 * Holds the button, lifts the finger, and gives what is then offered: from the button on, or in
 * Android's dialog from the top down. React Native's button can hear of the finger's lifting also
 * while iOS's menu is open, as it did after 0.7 seconds on iOS 27.2.
 */
export async function holdAddButton(button: HostView) {
  const menu = menuOver(button);
  if (hearsTouches(button)) {
    await holdDown(button);
    await act(async () => {
      jest.advanceTimersByTime(LONG_PRESS_MS);
    });
    await liftFinger(button);
  }
  await settle();
  if (menu) return entriesFromTheButton(menu).map(swiftLabel);
  return listDialog() ? listDialogRows() : [];
}

/** Holds the button and chooses one of what it offers. */
export async function chooseOnAddButton(button: HostView, entry: string) {
  expect(await holdAddButton(button)).toContain(entry);
  const menu = menuOver(button);
  if (menu)
    await fireEvent(
      entriesFromTheButton(menu).find((view) => swiftLabel(view) === entry)!,
      'buttonPress',
    );
  else await pressInListDialog(entry);
  await settle();
}

/** Runs one of the button's actions, as VoiceOver or TalkBack does. */
export async function runAddButtonAction(button: HostView, entry: string) {
  expect(actionLabels(button)).toContain(entry);
  const { name } = (
    button.props.accessibilityActions as { name: string; label?: string }[]
  ).find((action) => (action.label ?? action.name) === entry)!;
  await fireEvent(button, 'accessibilityAction', {
    nativeEvent: { actionName: name },
  });
  await settle();
}

/** The names of what a screen reader finds where the button is, each an element of its own. */
export function elementsAt(button: HostView) {
  const box = floatingBox(button);
  const menus = swiftMenus(box);
  const found: (string | undefined)[] = [];
  const look = (view: HostView) => {
    // A hint is no part of the button it stands beside.
    if (isInHint(view)) return;
    const { props } = view;
    if (
      props.accessibilityElementsHidden === true ||
      props.importantForAccessibility === 'no-hide-descendants'
    )
      return;
    // What is inside an element is not found by itself.
    if (props.accessible === true) return void found.push(nameOf(view));
    if (menus.includes(view)) return void found.push(swiftLabel(view));
    for (const child of view.children)
      if (typeof child !== 'string') look(child);
  };
  look(box);
  return found;
}
