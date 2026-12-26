import type * as GestureHandler from 'react-native-gesture-handler';

// Fingers on the pans of a screen, told as react-native-gesture-handler tells of them on both
// platforms: an active pan is in the middle of its fingers, so it jumps as one comes or goes. No
// E2E flow has two fingers.

type Handler =
  | 'onTouchesDown'
  | 'onTouchesMove'
  | 'onActivate'
  | 'onUpdate'
  | 'onDeactivate';
type Pan = Record<Handler, (event: object) => void>;

/** The pans on the screen by their tags, the first one on it first. */
const pans = new Map<number, Pan>();
/** What the app has made of a touch on each: nothing yet, a drag of the pan, or none. */
const states = new Map<number, 'active' | 'failed'>();

/** The library, with pans that `fingersOn` can touch. */
export function gestureHandlerWithFingers() {
  const actual = jest.requireActual<typeof GestureHandler>(
    'react-native-gesture-handler',
  );
  return {
    ...actual,
    usePanGesture: (config: Parameters<typeof actual.usePanGesture>[0]) => {
      const gesture = actual.usePanGesture(config);
      pans.set(gesture.handlerTag, config as Pan);
      return gesture;
    },
    GestureStateManager: {
      activate: (tag: number) => states.set(tag, 'active'),
      fail: (tag: number) => {
        // On iOS a recognizer that is active cannot fail.
        if (states.get(tag) === 'active') throw new Error('The pan is active');
        states.set(tag, 'failed');
      },
    },
  };
}

export const resetPans = () => {
  pans.clear();
  states.clear();
};

interface Point {
  x: number;
  y: number;
}

/** Fingers on the pan that came on the screen as number `which`, from 0. */
export function fingersOn(which = 0) {
  const { State } = jest.requireActual<typeof GestureHandler>(
    'react-native-gesture-handler',
  );
  const [handlerTag, pan] = [...pans][which];
  const at: (Point & { id: number })[] = [];
  let came = 0;
  states.delete(handlerTag);
  const told = (fingers: typeof at) =>
    fingers.map(({ id, x, y }) => ({ id, absoluteX: x, absoluteY: y }));
  const touches = (changed: typeof at) => ({
    handlerTag,
    state: isActive() ? State.ACTIVE : State.BEGAN,
    numberOfTouches: at.length,
    allTouches: told(at),
    changedTouches: told(changed),
  });
  const middle = () => ({
    handlerTag,
    absoluteX: at.reduce((sum, { x }) => sum + x, 0) / at.length,
  });
  const isActive = () => states.get(handlerTag) === 'active';
  const isFailed = () => states.get(handlerTag) === 'failed';
  return {
    /** Whether the pan has given the touch up, which the list waits for before it scrolls. */
    hasGivenUp: isFailed,
    /** Whether the pan has taken the touch, which ends the press of a button under it. */
    hasTaken: isActive,
    /** Fingers come down at `points`, all in one moment. */
    down(...points: Point[]) {
      if (isFailed()) return;
      const changed = points.map((point) => ({ ...point, id: came++ }));
      at.push(...changed);
      pan.onTouchesDown(touches(changed));
    },
    /** Each finger goes to the point at its place, in `steps` steps; one without a point rests. */
    move(points: (Point | undefined)[], steps = 10) {
      const from = at.map((point) => ({ ...point }));
      for (let step = 1; step <= steps && !isFailed(); step += 1) {
        const changed = at.filter((_, index) => points[index]);
        at.forEach((point, index) => {
          const to = points[index];
          if (!to) return;
          point.x = from[index].x + ((to.x - from[index].x) * step) / steps;
          point.y = from[index].y + ((to.y - from[index].y) * step) / steps;
        });
        const wasActive = isActive();
        pan.onTouchesMove(touches(changed));
        if (!isActive()) continue;
        if (!wasActive) pan.onActivate(middle());
        pan.onUpdate(middle());
      }
    },
    /** The finger at place `index` goes up, and the drag ends with the last one, at `velocityX`. */
    up(index = 0, velocityX = 0) {
      const last = middle();
      at.splice(index, 1);
      if (!isActive()) return;
      if (at.length > 0) pan.onUpdate(middle());
      else pan.onDeactivate({ ...last, velocityX, canceled: false });
    },
    /** The system takes the drag away. */
    cancel() {
      const last = middle();
      at.length = 0;
      if (isActive())
        pan.onDeactivate({ ...last, velocityX: 0, canceled: true });
    },
  };
}
