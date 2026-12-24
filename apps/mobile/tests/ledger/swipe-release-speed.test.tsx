import { act, screen } from '@testing-library/react-native';
import { renderSwipeRow } from './swipe-row-touch';

// What a row does when the finger lets go of it: a quick drag opens or closes it however short it
// is, a slow one only past half of the action's width. No E2E flow shows either limit: a slow
// runner loses a flow's quick swipe, and the flows' slow drags stay well clear of that half.

type Handler = 'onTouchesDown' | 'onActivate' | 'onUpdate' | 'onDeactivate';
let mockPan: Record<Handler, (event?: object) => void>;
jest.mock('react-native-gesture-handler', () => {
  const actual = jest.requireActual<
    typeof import('react-native-gesture-handler')
  >('react-native-gesture-handler');
  return {
    ...actual,
    usePanGesture: (config: object) => {
      mockPan = config as typeof mockPan;
      return actual.usePanGesture(config);
    },
  };
});

beforeEach(() => {
  jest.useFakeTimers();
});
afterEach(() => {
  jest.useRealTimers();
});

/** A drag sideways by `by` points that lets go at `velocityX`, and the row's own move after it. */
const drag = (by: number, velocityX: number) =>
  act(async () => {
    const end = { absoluteX: 300 + by, absoluteY: 200 };
    mockPan.onTouchesDown({
      changedTouches: [{ absoluteX: 300, absoluteY: 200 }],
    });
    mockPan.onActivate();
    mockPan.onUpdate(end);
    mockPan.onDeactivate({ ...end, velocityX, canceled: false });
    await jest.advanceTimersByTimeAsync(1_000);
  });
const isOpen = () => screen.queryByRole('button', { name: 'Delete' }) !== null;

test('a short slow drag to the right leaves an open row open', async () => {
  await renderSwipeRow();
  await drag(-100, 0);
  expect(isOpen()).toBe(true);

  await drag(10, 100);
  expect(isOpen()).toBe(true);
});

test('a slow drag to the right past half of the action closes an open row', async () => {
  await renderSwipeRow();
  await drag(-100, 0);
  expect(isOpen()).toBe(true);

  await drag(45, 100);
  expect(isOpen()).toBe(false);
});

test('a short quick drag to the right closes an open row', async () => {
  await renderSwipeRow();
  await drag(-100, 0);
  expect(isOpen()).toBe(true);

  await drag(10, 600);
  expect(isOpen()).toBe(false);
});

test('a short quick drag to the left opens a closed row', async () => {
  await renderSwipeRow();
  expect(isOpen()).toBe(false);

  await drag(-10, -600);
  expect(isOpen()).toBe(true);
});

test('a short slow drag to the left leaves a closed row closed', async () => {
  await renderSwipeRow();
  expect(isOpen()).toBe(false);

  await drag(-10, -100);
  expect(isOpen()).toBe(false);
});
