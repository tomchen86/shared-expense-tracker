import type { HeldAction } from './held-actions';

export interface AddButtonProps {
  /** The button's accessible name. */
  label?: string;
  onPress: () => void;
  /** What holding the button offers, in this order. Without it a long press ends as a tap. */
  held?: HeldAction[];
}

export { AddButton } from './add-button.android';
