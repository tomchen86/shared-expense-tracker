import { Pressable, Text } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { SwipeAction, SwipeScrollView } from '../../src/ui/swipe-action';
import { fingersOn, resetPans } from '../ui/pan-fingers';

// On a pushed screen, iOS goes back with a drag to the right from anywhere. A row leaves it that
// drag, unless the row is open: then it closes the row.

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

test.each([
  ['on a pushed screen', true],
  ['on the first screen of a tab', false],
])('a drag to the right %s', async (_, backSwipe) => {
  await render(
    <SwipeScrollView backSwipe={backSwipe}>
      <SwipeAction icon="trash.fill" caption="Delete" onPress={jest.fn()}>
        <Pressable accessibilityRole="button" onPress={jest.fn()}>
          <Text>Dinner</Text>
        </Pressable>
      </SwipeAction>
    </SwipeScrollView>,
  );
  /** Drags the row sideways by `by`, and says whether the row took the drag. */
  const takes = async (by: number) => {
    const finger = fingersOn();
    await act(async () => {
      finger.down({ x: 200, y: 200 });
      finger.move([{ x: 200 + by, y: 200 }]);
    });
    const taken = finger.hasTaken();
    expect(finger.hasGivenUp()).toBe(!taken);
    await act(async () => {
      finger.up();
      await jest.advanceTimersByTimeAsync(1_000);
    });
    return taken;
  };

  expect(await takes(60)).toBe(!backSwipe);
  expect(await takes(-80)).toBe(true);
  expect(await takes(60)).toBe(true);
});
