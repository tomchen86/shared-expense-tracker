import type { AccessibilityActionEvent } from 'react-native';

/** One of the things that holding a button offers, with an SF Symbol in iOS's menu. */
export interface HeldAction {
  label: string;
  icon: string;
  onPress: () => void;
}

/** A hint beside a button that says what holding it does. The system draws it. */
export interface ButtonHint {
  text: string;
  /** Whether it is to show now, or the button only has one to come. */
  shows: boolean;
  /** It shows. Never called on a phone whose system has no such hints. */
  onShow: () => void;
  /** It has gone although it was still to show: the user closed it, or touched the button. */
  onEnd: () => void;
}

/** The props of a button that give a screen reader what holding it offers, as its actions. */
export const screenReaderActions = (held: HeldAction[]) => ({
  accessibilityActions: held.map(({ label }) => ({ name: label, label })),
  onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) =>
    held.find(({ label }) => label === nativeEvent.actionName)?.onPress(),
});
