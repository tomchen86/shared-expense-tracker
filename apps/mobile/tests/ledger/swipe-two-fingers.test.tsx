import { Pressable, StyleSheet, Text, type ViewStyle } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { SwipeAction, SwipeScrollView } from '../../src/ui/swipe-action';
import { fingersOn, resetPans } from '../ui/pan-fingers';

// What a second finger does to the swipe of a row, which at worst would delete an expense or
// dismiss a payment, and to the press of its button, which the pan ends by taking the touch. No E2E
// flow has two fingers.

jest.mock('react-native-gesture-handler', () =>
  jest
    .requireActual<typeof import('../ui/pan-fingers')>('../ui/pan-fingers')
    .gestureHandlerWithFingers(),
);

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
  resetPans();
});

const ROWS = ['Dinner', 'Lunch'];

/** Two rows, each 350 points wide, and the names of those whose action has run. */
async function renderRows() {
  const deleted: string[] = [];
  await render(
    <SwipeScrollView>
      {ROWS.map((name) => (
        <SwipeAction
          key={name}
          icon="trash.fill"
          caption="Delete"
          accessibilityLabel={`Delete ${name}`}
          onPress={() => deleted.push(name)}
        >
          <Pressable accessibilityRole="button" onPress={jest.fn()}>
            <Text>{name}</Text>
          </Pressable>
        </SwipeAction>
      ))}
    </SwipeScrollView>,
  );
  await act(async () => {
    for (const name of ROWS) {
      let view = screen.getByRole('button', { name }).parent;
      while (view && !view.props.onLayout) view = view.parent;
      view!.props.onLayout({ nativeEvent: { layout: { width: 350 } } });
    }
  });
  return deleted;
}

const settle = () => act(async () => jest.advanceTimersByTimeAsync(2_000));
const isOpen = (name: string) =>
  screen.queryByRole('button', { name: `Delete ${name}` }) !== null;
/** How far the row has moved to the right. */
function placeOf(name: string): number {
  let view = screen.getByRole('button', { name }).parent;
  for (; view; view = view.parent) {
    const style = StyleSheet.flatten(view.props.style as ViewStyle | undefined);
    if (style?.transform)
      return (style.transform as [{ translateX: number }])[0].translateX;
  }
  throw new Error(`Nothing moves the row of ${name}`);
}

test('one finger opens a row, and all the way runs its action', async () => {
  const deleted = await renderRows();
  await act(async () => {
    const finger = fingersOn();
    finger.down({ x: 330, y: 200 });
    finger.move([{ x: 250, y: 200 }]);
    finger.up();
  });
  await settle();
  expect(isOpen('Dinner')).toBe(true);
  expect(deleted).toEqual([]);

  await act(async () => {
    const finger = fingersOn(1);
    finger.down({ x: 330, y: 300 });
    finger.move([{ x: 60, y: 300 }]);
    finger.up();
  });
  await settle();
  expect(deleted).toEqual(['Lunch']);
});

test.each([
  ['a pinch', 'takes', { x: 220, y: 200 }, { x: 280, y: 200 }],
  ['a pinch up and down', 'takes', { x: 160, y: 180 }, { x: 340, y: 220 }],
  ['a swipe with both', 'takes', { x: 20, y: 200 }, { x: 200, y: 200 }],
  ['a swipe beside a finger that rests', 'takes', undefined, { x: 60, y: 200 }],
  ['a scroll', 'leaves', { x: 160, y: 60 }, { x: 340, y: 60 }],
])(
  '%s moves no row, and the row %s the touch',
  async (_, touch, one, other) => {
    const deleted = await renderRows();
    for (const lifts of [0, 1]) {
      await act(async () => {
        const fingers = fingersOn();
        fingers.down({ x: 160, y: 200 });
        fingers.down({ x: 340, y: 200 });
        fingers.move([one, other]);
        expect(fingers.hasTaken()).toBe(touch === 'takes');
        expect(fingers.hasGivenUp()).toBe(touch === 'leaves');
        expect(placeOf('Dinner')).toBe(0);
        fingers.up(lifts);
        fingers.up();
      });
      await settle();
      expect(isOpen('Dinner')).toBe(false);
    }
    expect(deleted).toEqual([]);
  },
);

test('a swipe that a second finger joins does nothing, however far it went', async () => {
  const deleted = await renderRows();
  const fingers = fingersOn();
  await act(async () => {
    fingers.down({ x: 330, y: 200 });
    fingers.move([{ x: 60, y: 200 }]);
  });
  await settle();
  expect(placeOf('Dinner')).toBe(-270);

  // The row goes back before any of them lifts, and follows them no more.
  await act(async () => fingers.down({ x: 345, y: 200 }));
  await settle();
  expect(placeOf('Dinner')).toBe(0);
  await act(async () => fingers.move([{ x: 20, y: 200 }, undefined]));
  await settle();
  expect(placeOf('Dinner')).toBe(0);

  await act(async () => {
    fingers.up(1);
    fingers.move([{ x: 10, y: 200 }]);
    fingers.up();
  });
  await settle();
  expect(isOpen('Dinner')).toBe(false);
  expect(deleted).toEqual([]);
});

test('an open row stays open when a second finger joins a drag on it', async () => {
  const deleted = await renderRows();
  await act(async () => {
    const finger = fingersOn();
    finger.down({ x: 330, y: 200 });
    finger.move([{ x: 250, y: 200 }]);
    finger.up();
  });
  await settle();
  await act(async () => {
    const fingers = fingersOn();
    fingers.down({ x: 100, y: 200 });
    fingers.move([{ x: 160, y: 200 }]);
    fingers.down({ x: 300, y: 200 });
    fingers.up();
    fingers.up();
  });
  await settle();
  expect(isOpen('Dinner')).toBe(true);
  expect(deleted).toEqual([]);
});

test('two fingers on two rows leave the list a scroll', async () => {
  await renderRows();
  const one = fingersOn(0);
  const other = fingersOn(1);
  await act(async () => {
    one.down({ x: 160, y: 200 });
    other.down({ x: 260, y: 300 });
    one.move([{ x: 160, y: 60 }]);
    other.move([{ x: 260, y: 160 }]);
  });
  // The list waits for both pans before it scrolls.
  expect(one.hasGivenUp()).toBe(true);
  expect(other.hasGivenUp()).toBe(true);
});

test('a second finger on another row ends the swipe of the first, and has its own', async () => {
  const deleted = await renderRows();
  const finger = fingersOn(0);
  const other = fingersOn(1);
  await act(async () => {
    finger.down({ x: 80, y: 200 });
    finger.move([{ x: 60, y: 200 }]);
    other.down({ x: 340, y: 300 });
    finger.move([{ x: 50, y: 200 }]);
    finger.up();
  });
  await settle();
  expect(isOpen('Dinner')).toBe(false);
  expect(deleted).toEqual([]);

  await act(async () => {
    other.move([{ x: 260, y: 300 }]);
    other.up();
  });
  await settle();
  expect(isOpen('Lunch')).toBe(true);
  expect(deleted).toEqual([]);
});
