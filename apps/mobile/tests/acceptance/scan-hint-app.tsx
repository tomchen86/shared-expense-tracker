import { act, fireEvent } from '@testing-library/react-native';
import { nameOf } from './ledger-expense-app';
import { formComesToRest } from './ledger-scan-app';
import { wait } from './ledger-trash-app';
import { settle } from './shell-appearance-app';
import {
  isHintContent,
  nativeViews,
  navigationBars,
  selectedTab,
  tab,
} from './shell-tabs-app';
import { swiftLabel } from './swift-menu-app';
import { pressOutsideTooltip } from './tooltip-stand-in';

// The hints that + and the scan button can be held (LEDGER-670.1 to LEDGER-673.1). The system draws
// them: on Android Compose, in a tooltip, and on iOS SwiftUI, in a popover. So the tests read what the
// app gives the system, and tell the app what the system would.

type HostView = ReturnType<typeof nativeViews>[number];

export const PLUS_HINT = 'Touch and hold to scan a receipt.';
export const SCAN_HINT = 'Touch and hold to choose a photo or a file.';

/** The form's title in both languages. */
const NEW_EXPENSE = ['New Expense', '新增支出'];

const expoViews = (root?: HostView) => nativeViews(/ExpoUI/, root);

/** The tooltips and popovers that show. */
const shown = () =>
  expoViews().filter(
    ({ props }) => props.tooltipShown === true || props.isPresented === true,
  );

const contentOf = (hint: HostView) => expoViews(hint).find(isHintContent)!;

const isButton = ({ props }: HostView) =>
  props.onButtonPressed !== undefined ||
  props.onButtonPress !== undefined ||
  props.accessibilityRole === 'button' ||
  props.role === 'button';

const buttonsIn = (root: HostView) =>
  root.queryAll((view) => typeof view.type === 'string' && isButton(view));

/** The texts under `root`: React Native's, Compose's and SwiftUI's. */
const textsIn = (root: HostView, inButtons = false): string[] =>
  root.children.flatMap((child) => {
    if (typeof child === 'string') return [child];
    if (isButton(child) && !inButtons) return [];
    const { text } = child.props;
    return [
      ...(typeof text === 'string' ? [text] : []),
      ...textsIn(child, inButtons),
    ];
  });

/** The words of each hint that shows, without the name of its button. */
export const hints = () =>
  shown().map((hint) => textsIn(contentOf(hint)).join(' '));

const buttonName = (button: HostView) =>
  swiftLabel(button) ?? (textsIn(button, true).join(' ') || nameOf(button));

/** The names of the buttons on the hint that shows. */
export const hintButtons = () =>
  shown().flatMap((hint) => buttonsIn(contentOf(hint)).map(buttonName));

/** Presses the hint's own button. */
export async function closeHint() {
  const [button] = shown().flatMap((hint) => buttonsIn(contentOf(hint)));
  expect(button).toBeDefined();
  if (button.props.onButtonPressed) await fireEvent(button, 'buttonPressed');
  else if (button.props.onButtonPress) await fireEvent(button, 'buttonPress');
  else await fireEvent.press(button);
  await settle();
}

/** A finger goes down beside the hint, on its button too: the system closes it. */
export async function pressBesideHint() {
  await act(async () => pressOutsideTooltip());
  for (const popover of shown())
    await fireEvent(popover, 'isPresentedChange', {
      nativeEvent: { isPresented: false },
    });
  await settle();
}

/**
 * The screen in front has come to rest: the system says so to it, and time passes. No test's
 * navigation does it by itself.
 */
export async function comesToRest() {
  if (navigationBars().some(({ props }) => NEW_EXPENSE.includes(props.title)))
    await formComesToRest();
  else {
    const screens = nativeViews(/^RNSScreen$/, tab(selectedTab()));
    await fireEvent(screens.at(-1)!, 'appear');
  }
  await wait(1000);
  await settle();
}
