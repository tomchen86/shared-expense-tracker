/** A finger on a view and where it is, as gesture-handler's touch events have it. */
export interface Finger {
  id: number;
  absoluteX: number;
  absoluteY: number;
}

/**
 * What the fingers on a view that one finger swipes sideways do, by where each was when the last of
 * them came down and where they are now. Undefined until they have gone far enough to tell.
 *
 * `scroll` is for the list around the view, which goes by the middle of the fingers. A `pinch` is
 * all else that two fingers do: it swipes nothing, but the view has to take it, or a button under it
 * counts it as a press.
 */
export function movementOf(
  start: Finger[],
  now: Finger[],
): 'swipe' | 'scroll' | 'pinch' | undefined {
  'worklet';
  let [x, y, farthest] = [0, 0, 0];
  for (const { id, absoluteX, absoluteY } of now) {
    const from = start.find((finger) => finger.id === id)!;
    const dx = absoluteX - from.absoluteX;
    const dy = absoluteY - from.absoluteY;
    x += dx / now.length;
    y += dy / now.length;
    farthest = Math.max(farthest, Math.abs(dx), Math.abs(dy));
  }
  if (Math.abs(y) > 5 && Math.abs(y) >= Math.abs(x)) return 'scroll';
  if (start.length === 1) return Math.abs(x) > 5 ? 'swipe' : undefined;
  return farthest > 10 ? 'pinch' : undefined;
}
