import { AppState, Text, type AppStateStatus } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { useToday } from '../../src/ledger/use-today';

let hear: (state: AppStateStatus) => void;
const remove = jest.fn();

beforeEach(() => {
  // Noon, so that it is the same day in every time zone from -12 to +11.
  jest.useFakeTimers({ now: new Date('2026-10-31T12:00:00Z') });
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_, listener) => {
    hear = listener as typeof hear;
    return { remove } as never;
  });
});
afterEach(() => {
  jest.useRealTimers();
  // React Native's own mock keeps its calls through restoreAllMocks.
  jest.clearAllMocks();
  jest.restoreAllMocks();
});

function Day({ onReturn }: { onReturn?: (day: string) => void }) {
  return <Text testID="day">{useToday(onReturn)}</Text>;
}

const day = () => screen.getByTestId('day').props.children;
const tell = (...states: AppStateStatus[]) =>
  act(async () => states.forEach((state) => hear(state)));
const nextDay = () => jest.setSystemTime(new Date('2026-11-01T12:00:00Z'));

test('shows the day the user comes back on, and tells the latest onReturn once', async () => {
  const first = jest.fn();
  const latest = jest.fn();
  await render(<Day onReturn={first} />);
  expect(day()).toBe('2026-10-31');

  await tell('inactive', 'background');
  // The screen can render while the app is away, and still knows that it was.
  await screen.rerender(<Day onReturn={latest} />);
  nextDay();
  await tell('active');
  expect(day()).toBe('2026-11-01');
  expect(first).not.toHaveBeenCalled();
  expect(latest.mock.calls).toEqual([['2026-11-01']]);
});

test('does nothing while the app stays in front, as behind Control Center', async () => {
  const onReturn = jest.fn();
  await render(<Day onReturn={onReturn} />);
  nextDay();
  await tell('inactive', 'active');
  expect(day()).toBe('2026-10-31');
  expect(onReturn).not.toHaveBeenCalled();
});

test('listens once however often the screen renders, and stops with it', async () => {
  await render(<Day />);
  await screen.rerender(<Day />);
  expect(AppState.addEventListener).toHaveBeenCalledTimes(1);
  await screen.unmount();
  expect(remove).toHaveBeenCalledTimes(1);
});
