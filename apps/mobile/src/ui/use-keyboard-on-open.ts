import type { ComponentRef, RefObject } from 'react';
import type { TextInput } from 'react-native';

// iOS shows the keyboard itself for a field that has focus as its sheet opens.
export const useKeyboardOnOpen: (
  field: RefObject<ComponentRef<typeof TextInput> | null>,
) => void = () => {};
