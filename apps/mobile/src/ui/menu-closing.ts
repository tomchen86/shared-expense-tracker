import { createModifierWithEventListener } from '@expo/ui/swift-ui/modifiers';

/**
 * Has a system menu call `onClose` as it starts to close, whatever closes it, and maybe as a touch
 * on it ends without opening it (modules/menu-closing). The module does it with the style of the
 * menu's button, and SwiftUI takes the style nearest to the menu: this goes before any
 * `buttonStyle`. An app that was built without the module draws that one, and never calls.
 */
export const onMenuClose = (onClose: () => void) =>
  createModifierWithEventListener('onMenuClose', onClose);
