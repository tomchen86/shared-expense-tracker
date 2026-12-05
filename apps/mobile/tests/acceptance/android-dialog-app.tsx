import { act, fireEvent, screen, within } from '@testing-library/react-native';
import { AlertDialog, BasicAlertDialog } from '@expo/ui/jetpack-compose';
import { linesIn } from './ledger-expense-list-app';
import { componentsIn } from './shell-tabs-app';

// The list dialog that a `more_vert` menu opens on Android (SHELL-48.3): Material's own
// dialog, which the app draws with Compose (@expo/ui), so the tests read it from the
// rendered tree. Each row and Cancel is a button named after its text, as TalkBack reads
// it; a row that shows extra text, such as a count, is named "<action>, <text>".

type HostView = ReturnType<typeof screen.getByText>;

/** The open list dialog's view, if one is open. */
export function listDialog(): HostView | undefined {
  const root = screen.root;
  if (!root) return undefined;
  return componentsIn(
    root,
    (type) => type === AlertDialog || type === BasicAlertDialog,
  ).at(-1)?.view;
}

function openDialog(): HostView {
  const dialog = listDialog();
  if (dialog === undefined) throw new Error('No list dialog is open');
  return dialog;
}

const nameOf = (view: HostView): string =>
  view.props.accessibilityLabel ??
  view.props['aria-label'] ??
  linesIn(view).join(' ');

/** The open dialog's title: its first line of text. */
export const listDialogTitle = () => linesIn(openDialog())[0];

/** The names of the open dialog's buttons, top to bottom: its rows, then Cancel. */
export const listDialogButtons = () =>
  within(openDialog()).queryAllByRole('button').map(nameOf);

/** The open dialog's rows, without Cancel. */
export const listDialogRows = () =>
  listDialogButtons().filter((name) => name !== 'Cancel');

/**
 * Presses the row named `name`, or "<name>, <extra text>", or Cancel, through whichever
 * handler the button has: React Native's press, or the button or item event of a
 * Compose control.
 */
export async function pressInListDialog(name: string) {
  const button = within(openDialog())
    .queryAllByRole('button')
    .find(
      (candidate) =>
        nameOf(candidate) === name || nameOf(candidate).startsWith(`${name}, `),
    );
  if (button === undefined)
    throw new Error(
      `No ${name} in the list dialog: ${listDialogButtons().join(' / ')}`,
    );
  for (let node: HostView | null = button; node; node = node.parent) {
    if (node.props.onPress) return void (await fireEvent.press(button));
    if (node.props.onButtonPressed)
      return void (await fireEvent(button, 'buttonPressed'));
    if (node.props.onItemPressed)
      return void (await fireEvent(button, 'itemPressed'));
  }
  throw new Error(`${name} in the list dialog takes no press`);
}

/** Closes the open dialog as the back button or a tap outside does (SHELL-51.1). */
export async function dismissListDialog() {
  await act(async () => {
    await fireEvent(openDialog(), 'dismissRequest');
  });
}
