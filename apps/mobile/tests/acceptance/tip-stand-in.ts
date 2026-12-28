import type { TipListener, TipPlace } from '../../src/ui/system-tip';

// What the acceptance tests put in the place of ui/system-tip, the one file through which the app
// reaches iOS's tips (ADR-0059). A test file stands in for it with
//
//   jest.mock('../../src/ui/system-tip', () =>
//     jest.requireActual('./tip-stand-in'),
//   );
//
// It does what the system did when it was tried on an iPhone simulator, and no more. A tip stays
// until its close button or another place is pressed, or the app takes it away. A finger on the
// button it stands at reaches the button and leaves the tip there, and only the app can end it then.
// So can only the app when the button's screen is left or covered. Two tips that show at once are
// both here, for a test to see.
//
// A tip at a button of iOS's own bar, such as "Group actions", stands at no view: the app names the
// button instead.

interface Tip {
  button: TipPlace;
  text: string;
  listener: TipListener;
}

let tips: Tip[] = [];
let isOnIOS16 = false;

/** Before each test: no tip shows, and the phone has iOS 17 or later. */
export function resetTips() {
  tips = [];
  isOnIOS16 = false;
}

/** The iPhone has iOS 16, which has no tips, or no longer. */
export function hasIOS16(is: boolean) {
  isOnIOS16 = is;
}

export const hasTips = () => !isOnIOS16;

export function showTip(button: TipPlace, text: string, listener: TipListener) {
  if (isOnIOS16) throw new Error('iOS 16 has no tips');
  if (!button) throw new Error('A tip needs a button to stand at');
  const tip = { button, text, listener };
  tips.push(tip);
  return () => {
    tips = tips.filter((other) => other !== tip);
  };
}

/** The tips that show, by their texts. */
export const tipsShown = () => tips.map(({ text }) => text);

/** The user presses the tip's close button, or a place that is not the button. Call it in `act`. */
export function closeTip() {
  const closed = tips;
  tips = [];
  for (const { listener } of closed) listener.closed();
}

/**
 * A finger goes down somewhere, and `isInside` says whether that is in the place of a tip. Gives
 * whether a tip lets the touch through. Call it in `act`.
 */
export function touchBesideTip(isInside: (place: TipPlace) => boolean) {
  const touched = tips.filter(({ button }) => isInside(button));
  for (const { listener } of touched) listener.touched();
  return touched.length > 0;
}
