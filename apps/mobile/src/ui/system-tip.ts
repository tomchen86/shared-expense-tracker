import type { View } from 'react-native';

/**
 * iOS's own tip (TipKit): one sentence and the system's close button, in a small window whose point
 * is at a button. This is the only file that names the app's own module, modules/system-tip
 * (ADR-0059), and the acceptance tests stand in for it (tip-stand-in). Where the module is not built
 * in, as on Android and in Jest, the phone has no tips.
 */

/** What the app hears of a tip while it shows. */
export interface TipListener {
  /** A finger went down on the button. It reaches the button too, and the tip still shows. */
  touched(): void;
  /**
   * The tip has gone, and not by `takeAway`: its close button was pressed, or another place, which
   * hears nothing of that press; or the system took it away or could not show it.
   */
  closed(): void;
}

/** Whether this phone has tips: they begin with iOS 17. */
export const hasTips = (): boolean => false;

/**
 * Shows `text` in a tip at `button`, the view that holds all that a finger on the button can touch,
 * and gives `takeAway`, which removes the tip and does nothing once it has gone. The tip stays
 * through an alert over it, and nothing else ends it: whoever shows it takes it away when a finger
 * comes down on the button, and when the button is no longer in front.
 */
export function showTip(
  button: View,
  text: string,
  listener: TipListener,
): () => void {
  throw new Error(
    `No module shows "${text}" at ${button} yet, nor tells ${listener}`,
  );
}
