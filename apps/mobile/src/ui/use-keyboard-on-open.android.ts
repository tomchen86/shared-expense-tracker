import { useEffect, type ComponentRef, type RefObject } from 'react';
import { Keyboard, type TextInput } from 'react-native';

// Shows the keyboard for a field that has focus as its modal opens. The modal's window cannot have
// the keyboard while it opens, and no event says when it can: so this asks until the keyboard
// shows, since one ask at a fixed time came too early on a busy phone.
export function useKeyboardOnOpen(
  field: RefObject<ComponentRef<typeof TextInput> | null>,
) {
  useEffect(() => {
    let left = 8;
    let timer = setTimeout(ask, 150);
    function ask() {
      // With a hardware keyboard, the user can have moved the focus since.
      if (!Keyboard.isVisible() && field.current?.isFocused()) {
        // React Native ignores focus() on the field that it takes for the focused one.
        field.current.blur();
        field.current.focus();
      }
      left -= 1;
      if (left > 0) timer = setTimeout(ask, 400);
    }
    const shown = Keyboard.addListener('keyboardDidShow', () =>
      clearTimeout(timer),
    );
    return () => {
      clearTimeout(timer);
      shown.remove();
    };
  }, [field]);
}
