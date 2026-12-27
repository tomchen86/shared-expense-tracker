import type { ComponentRef } from 'react';
import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { findNodeHandle, type View } from 'react-native';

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
   * hears nothing of that press; or the system took it away.
   */
  closed(): void;
}

/**
 * What a tip stands at: the view that holds all that a finger on the button can touch; or a button of
 * iOS's own bar, which is no view of the app, by its accessibility label in the bar of the screen in
 * front.
 */
export type TipPlace = ComponentRef<typeof View> | { barButton: string };

type TipEvent = (event: { tip: number }) => void;

/** The app's own module. It knows each tip by the number that it is shown with. */
const builtIn = requireOptionalNativeModule<
  InstanceType<typeof NativeModule<{ touched: TipEvent; closed: TipEvent }>> & {
    hasTips(): boolean;
    /** `button` is a view's tag. Rejects when the tip cannot show. */
    show(tip: number, button: number | null, text: string): Promise<void>;
    /** The same at a button of the bar, by its label. */
    showInBar(tip: number, button: string, text: string): Promise<void>;
    /** Does nothing for a tip that is not there. */
    hide(tip: number): Promise<void>;
  }
>('SystemTip');

/** Whether this phone has tips: they begin with iOS 17. */
export const hasTips = (): boolean => builtIn?.hasTips() ?? false;

let lastTip = 0;

/**
 * Shows `text` in a tip at `button`, and gives `takeAway` once it shows, which removes the tip and
 * does nothing when that has gone. Fails when the system cannot show it, as when the button is on no
 * screen. The tip stays through an alert over it, and nothing else ends it: whoever shows it takes it
 * away when a finger comes down on the button, and when the button is no longer in front.
 */
export async function showTip(
  button: TipPlace,
  text: string,
  listener: TipListener,
): Promise<() => void> {
  if (!builtIn) throw new Error('This phone has no tips');
  const module = builtIn;
  const tip = (lastTip += 1);
  let isThere = true;
  const takeAway = () => {
    if (!isThere) return;
    isThere = false;
    for (const each of heard) each.remove();
    void module.hide(tip);
  };
  const heard = [
    module.addListener('touched', (event) => {
      if (event.tip === tip) listener.touched();
    }),
    module.addListener('closed', (event) => {
      if (event.tip !== tip) return;
      takeAway();
      listener.closed();
    }),
  ];
  try {
    await ('barButton' in button
      ? module.showInBar(tip, button.barButton, text)
      : module.show(tip, findNodeHandle(button) ?? null, text));
  } catch (error) {
    takeAway();
    throw error;
  }
  return takeAway;
}
