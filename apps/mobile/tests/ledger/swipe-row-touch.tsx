import { Pressable, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { SwipeAction, SwipeScrollView } from '../../src/ui/swipe-action';

// A list row with a swipe, and what a touch that moves on it does to the press of its button.
// React Native asks the views from the pressed one outwards which of them takes the touch; the
// one that takes it ends the press.

type Host = NonNullable<ReturnType<typeof screen.getByRole>>;

function touchHistory(from: number[], to: number[], time: number) {
  const track = {
    touchActive: true,
    startPageX: from[0],
    startPageY: from[1],
    startTimeStamp: 1,
    previousPageX: from[0],
    previousPageY: from[1],
    previousTimeStamp: 1,
    currentPageX: to[0],
    currentPageY: to[1],
    currentTimeStamp: time,
  };
  return {
    touchBank: [track],
    numberActiveTouches: 1,
    indexOfSingleActiveTouch: 0,
    mostRecentTimeStamp: time,
  };
}

/** Whether a view around the row's button takes a touch that moves by `dx` and `dy`. */
export function endsThePress(dx: number, dy: number) {
  const from = [300, 200];
  const ask = (name: string, to: number[], time: number) => {
    const event = {
      nativeEvent: { touches: [{}] },
      touchHistory: touchHistory(from, to, time),
    };
    let taken = false;
    let view: Host | null = screen.getByRole('button', { name: 'Dinners' });
    for (view = view.parent; view; view = view.parent)
      if (view.props[name]?.(event)) taken = true;
    return taken;
  };
  const to = [from[0] + dx, from[1] + dy];
  ask('onStartShouldSetResponderCapture', from, 1);
  ask('onMoveShouldSetResponderCapture', to, 20);
  return ask('onMoveShouldSetResponder', to, 20);
}

export async function renderSwipeRow() {
  await render(
    <SwipeScrollView>
      <SwipeAction
        icon="trash.fill"
        accessibilityLabel="Delete"
        staysInList
        onPress={jest.fn()}
      >
        <Pressable accessibilityRole="button" onPress={jest.fn()}>
          <Text>Dinners</Text>
        </Pressable>
      </SwipeAction>
    </SwipeScrollView>,
  );
}
