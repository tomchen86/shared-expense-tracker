import {
  useEffect,
  useImperativeHandle,
  useRef,
  useState,
  type ComponentType,
} from 'react';
import type {
  TooltipBox as ComposeTooltipBox,
  TooltipBoxProps,
} from '@expo/ui/jetpack-compose';

// Compose's TooltipBox in Jest, on Android: jest.setup.cjs puts it in the place of @expo/ui's, whose
// `show` and `dismiss` only a phone has. It draws what @expo/ui draws, says in `tooltipShown` whether
// the tooltip shows, and does what Compose's documentation of TooltipState and TooltipBox says:
//
// - `show()` ends only once the tooltip has gone.
// - One tooltip shows at a time: another one's `show()` closes it.
// - One that is not persistent goes by itself after a short time.
// - A press outside it closes it, and says so to nobody but whoever waits for `show()`. The press
//   still reaches what lies there.
// - It goes with its box.
//
// It refuses what Compose does otherwise then: a tooltip that is `focusable` takes the first press
// outside it, and one with user input opens again when its button is held, and takes that press.

/** Longer than none, and shorter than anyone reads. */
const SHORT_MS = 1500;

/** Closes the tooltip that shows now. */
let closeShown: (() => void) | undefined;

type TooltipBox = typeof ComposeTooltipBox;

export function standInFor(compose: { TooltipBox: TooltipBox }): TooltipBox {
  function TooltipBox({ ref, ...props }: TooltipBoxProps) {
    const [isShown, setShown] = useState(false);
    const close = useRef<() => void>(undefined);
    const { isPersistent, enableUserInput, focusable } = props;
    if (focusable || enableUserInput !== false)
      throw new Error(
        'The first press beside this tooltip would be lost: leave out focusable, and set enableUserInput to false',
      );
    useImperativeHandle(
      ref,
      () => ({
        show: () =>
          new Promise<void>((resolve) => {
            closeShown?.();
            const end = () => {
              if (close.current !== end) return;
              clearTimeout(timer);
              close.current = undefined;
              if (closeShown === end) closeShown = undefined;
              setShown(false);
              resolve();
            };
            const timer = isPersistent ? undefined : setTimeout(end, SHORT_MS);
            close.current = end;
            closeShown = end;
            setShown(true);
          }),
        dismiss: async () => close.current?.(),
      }),
      [isPersistent],
    );
    useEffect(() => () => close.current?.(), []);
    const Drawn = compose.TooltipBox as ComponentType<
      TooltipBoxProps & { tooltipShown: boolean }
    >;
    return <Drawn {...props} tooltipShown={isShown} />;
  }
  return Object.assign(TooltipBox, {
    PlainTooltip: compose.TooltipBox.PlainTooltip,
    RichTooltip: compose.TooltipBox.RichTooltip,
  });
}

/** A finger goes down outside the tooltip that shows. Call it in `act`. */
export const pressOutsideTooltip = () => closeShown?.();
