import type { ReactNode } from 'react';
import type { PressableProps } from 'react-native';
import type { ButtonHint } from './held-actions';

/** A Pressable that can have a hint beside it. It is the same one with a hint and without. */
export interface HintedPressableProps extends Omit<PressableProps, 'children'> {
  children: ReactNode;
  hint?: ButtonHint;
}

export { HintedPressable } from './button-hint.android';
