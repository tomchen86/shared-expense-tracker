import { View } from 'react-native';
import { act, render } from '@testing-library/react-native';
import { useTip } from '../../src/ui/button-hint.ios';
import { showTip } from '../../src/ui/system-tip';

// What the acceptance tests' stand-in for iOS's tips leaves out: the system answers later whether it
// shows the tip, and sometimes it cannot.

jest.mock('../../src/ui/system-tip', () => ({
  hasTips: () => true,
  showTip: jest.fn(),
}));

const mockShow = jest.mocked(showTip);
const onShow = jest.fn();
const onEnd = jest.fn();
const takeAway = jest.fn();

function Button({ shows, bar }: { shows: boolean; bar?: string }) {
  const place = useTip({ text: 'Tap me.', shows, onShow, onEnd }, bar);
  return <View ref={place} />;
}

beforeEach(() => jest.clearAllMocks());

test('a hint has shown once the system shows its tip, and is taken away with its button', async () => {
  let answer!: () => void;
  mockShow.mockReturnValue(
    new Promise((resolve) => (answer = () => resolve(takeAway))),
  );
  const { rerender } = await render(<Button shows bar="More" />);
  expect(mockShow.mock.calls[0].slice(0, 2)).toEqual([
    { barButton: 'More' },
    'Tap me.',
  ]);
  expect(onShow).not.toHaveBeenCalled();
  await act(async () => answer());
  expect(onShow).toHaveBeenCalledTimes(1);
  expect(takeAway).not.toHaveBeenCalled();
  await rerender(<Button shows={false} bar="More" />);
  expect(takeAway).toHaveBeenCalledTimes(1);
});

test('a hint whose tip the system cannot show has not shown, and comes the next time', async () => {
  mockShow.mockRejectedValueOnce(new Error('The button is on no screen'));
  mockShow.mockResolvedValue(takeAway);
  const { rerender } = await render(<Button shows />);
  expect(onShow).not.toHaveBeenCalled();
  expect(onEnd).not.toHaveBeenCalled();
  await rerender(<Button shows={false} />);
  await rerender(<Button shows />);
  expect(mockShow).toHaveBeenCalledTimes(2);
  expect(onShow).toHaveBeenCalledTimes(1);
});

test('a tip that comes too late goes at once, and its hint has not shown', async () => {
  let answer!: () => void;
  mockShow.mockReturnValue(
    new Promise((resolve) => (answer = () => resolve(takeAway))),
  );
  const { rerender } = await render(<Button shows />);
  await rerender(<Button shows={false} />);
  await act(async () => answer());
  expect(takeAway).toHaveBeenCalledTimes(1);
  expect(onShow).not.toHaveBeenCalled();
});
