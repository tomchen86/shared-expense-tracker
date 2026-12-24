import { act } from '@testing-library/react-native';
import { settle } from '../acceptance/shell-appearance-app';
import { swiftMenus } from '../acceptance/swift-menu-app';

// What iOS tells the app as a system menu closes, for the tests of its two listeners, Paid by and
// Store. Only a device has the menu: here the tests say what modules/menu-closing would.

type HostView = ReturnType<typeof swiftMenus>[number];

/** The names of the modifiers a SwiftUI view is given, the innermost first. */
export const modifierNames = ({ props }: HostView) =>
  ((props.modifiers ?? []) as { $type: string }[]).map(({ $type }) => $type);

/**
 * The system menu inside `root` starts to close, or a touch on it ends without opening it, of
 * which iOS is expected to say the same. It says so only to a menu that asks.
 */
export async function menuCloses(root: HostView) {
  const [menu] = swiftMenus(root);
  if (menu === undefined) throw new Error('No system menu here');
  if (modifierNames(menu).includes('onMenuClose'))
    await act(async () =>
      menu.props.onGlobalEvent?.({ nativeEvent: { onMenuClose: {} } }),
    );
  await settle();
}
