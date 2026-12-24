import type { AccessibilityActionEvent } from 'react-native';

/** One of the things that holding a button offers, with an SF Symbol in iOS's menu. */
export interface HeldAction {
  label: string;
  icon: string;
  onPress: () => void;
}

/** The props of a button that give a screen reader what holding it offers, as its actions. */
export const screenReaderActions = (held: HeldAction[]) => ({
  accessibilityActions: held.map(({ label }) => ({ name: label, label })),
  onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) =>
    held.find(({ label }) => label === nativeEvent.actionName)?.onPress(),
});
