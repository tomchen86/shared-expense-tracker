import { AppState, type AppStateStatus } from 'react-native';
import { untilInFront } from '../../src/ui/back-in-app';

// What the wait for the user leaves behind once it is over: nothing, neither at the app nor
// at the signal it was given.

const app = AppState as { currentState: AppStateStatus };
let hears: ((state: AppStateStatus) => void)[];

beforeEach(() => {
  hears = [];
  app.currentState = 'background';
  jest.spyOn(AppState, 'addEventListener').mockImplementation((_type, hear) => {
    hears.push(hear);
    return {
      remove: () => {
        hears = hears.filter((each) => each !== hear);
      },
    };
  });
});

afterEach(() => {
  jest.restoreAllMocks();
  app.currentState = 'active';
});

/** A signal, and how many listeners it has. */
function countedSignal() {
  const controller = new AbortController();
  const { signal } = controller;
  const listeners = new Set<unknown>();
  const add = signal.addEventListener.bind(signal);
  const remove = signal.removeEventListener.bind(signal);
  signal.addEventListener = (type: string, listener: () => void) => {
    listeners.add(listener);
    add(type, listener);
  };
  signal.removeEventListener = (type: string, listener: () => void) => {
    listeners.delete(listener);
    remove(type, listener);
  };
  return { controller, signal, listeners };
}

test('leaves no listener once the user is back', async () => {
  const { signal, listeners } = countedSignal();
  const waiting = untilInFront(signal);
  expect([hears.length, listeners.size]).toEqual([1, 1]);

  hears[0]('active');

  await waiting;
  expect([hears.length, listeners.size]).toEqual([0, 0]);
});

test('ends and leaves no listener once the signal is aborted', async () => {
  const { controller, signal, listeners } = countedSignal();
  const waiting = untilInFront(signal);

  controller.abort();

  await waiting;
  expect([hears.length, listeners.size]).toEqual([0, 0]);
});
