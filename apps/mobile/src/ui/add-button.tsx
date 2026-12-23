export interface AddButtonProps {
  /** The button's accessible name. */
  label?: string;
  onPress: () => void;
  /**
   * What holding the button offers, in this order, each with an SF Symbol in iOS's menu
   * (LEDGER-641.1). Without it a long press ends as a tap.
   */
  held?: { label: string; icon: string; onPress: () => void }[];
}

export { AddButton } from './add-button.android';
