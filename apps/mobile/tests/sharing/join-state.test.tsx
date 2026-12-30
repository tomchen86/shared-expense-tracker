import { act, render, screen } from '@testing-library/react-native';
import { AccessibilityInfo } from 'react-native';
import { JoinState } from '../../src/sharing/join-state';
import {
  changeReduceMotion,
  fakeReduceMotion,
} from '../acceptance/shell-appearance-app';
import { modifiersOf, swiftViews } from '../acceptance/swift-menu-app';

// Runs on iOS, where the hourglass of a request that waits turns. Only a device draws it: the
// tests read what SwiftUI is told.

const show = (state: 'waiting' | 'approved' | 'ended') =>
  render(<JoinState state={state} title="Title" sentence="Sentence" />);

/** The effects of the symbol, which is there whether it turns or not. */
function effects() {
  const symbols = swiftViews('systemName', screen.root!);
  expect(symbols).toHaveLength(1);
  return modifiersOf(symbols[0]).filter(
    ({ $type }) => $type === 'symbolEffect',
  );
}

const TURNS = [
  { effect: { effect: 'rotate' }, options: { repeatKind: 'periodic' } },
];

test('the hourglass turns, and stops and starts as Reduce Motion is switched', async () => {
  fakeReduceMotion(false);
  await show('waiting');
  expect(effects()).toMatchObject(TURNS);

  await changeReduceMotion(true);
  expect(effects()).toEqual([]);

  await changeReduceMotion(false);
  expect(effects()).toMatchObject(TURNS);
});

test('the hourglass stands still when Reduce Motion is on from the start', async () => {
  fakeReduceMotion(true);
  await show('waiting');
  expect(effects()).toEqual([]);

  await changeReduceMotion(false);
  expect(effects()).toMatchObject(TURNS);
});

test('the hourglass is there, and still, until the system has said whether to reduce motion; a switch meanwhile counts', async () => {
  fakeReduceMotion(false);
  let answer!: (on: boolean) => void;
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockReturnValue(new Promise((resolve) => (answer = resolve)));
  await show('waiting');
  expect(effects()).toEqual([]);

  await changeReduceMotion(true);
  await act(async () => answer(false));

  expect(effects()).toEqual([]);
});

test.each(['approved', 'ended'] as const)(
  'the symbol of a request that is %s never turns',
  async (state) => {
    fakeReduceMotion(false);
    await show(state);
    expect(effects()).toEqual([]);
  },
);
