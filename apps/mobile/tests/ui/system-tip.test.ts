import type { ComponentRef } from 'react';
import type { View } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { hasTips, showTip } from '../../src/ui/system-tip';

// The real ui/system-tip on the app's own module, which no acceptance test sees: they stand in for
// that file. What the module itself does, only an iPhone shows.

type MockListener = (event: { tip: number }) => void;

jest.mock('expo', () => {
  const heard: Record<string, Set<MockListener>> = {
    touched: new Set(),
    closed: new Set(),
  };
  const module = {
    hasTips: () => true,
    show: jest.fn(),
    showInBar: jest.fn(),
    hide: jest.fn(),
    addListener: (name: string, listener: MockListener) => {
      heard[name].add(listener);
      return {
        // As Expo's own, which needs the subscription it is called on.
        remove(this: object | undefined) {
          if (!this) throw new TypeError('remove has lost its subscription');
          heard[name].delete(listener);
        },
      };
    },
    tell: (name: string, tip: number) => {
      for (const listener of [...heard[name]]) listener({ tip });
    },
    listenerCount: () => heard.touched.size + heard.closed.size,
  };
  return { requireOptionalNativeModule: () => module };
});

jest.mock('react-native', () => ({
  findNodeHandle: (view: { tag: number }) => view.tag,
}));

const native = requireOptionalNativeModule<{
  show: jest.Mock;
  showInBar: jest.Mock;
  hide: jest.Mock;
  tell(name: 'touched' | 'closed', tip: number): void;
  listenerCount(): number;
}>('SystemTip')!;

const button = { tag: 42 } as unknown as ComponentRef<typeof View>;

async function show(text = 'Hold me.') {
  const listener = { touched: jest.fn(), closed: jest.fn() };
  const takeAway = await showTip(button, text, listener);
  const tip = native.show.mock.calls.at(-1)![0] as number;
  return { listener, takeAway, tip };
}

beforeEach(() => {
  native.show.mockReset().mockResolvedValue(undefined);
  native.showInBar.mockReset().mockResolvedValue(undefined);
  native.hide.mockReset().mockResolvedValue(undefined);
});

test('shows the text at the button, and tells of a finger on it, with the tip still there', async () => {
  expect(hasTips()).toBe(true);
  const { listener, takeAway, tip } = await show('Hold me.');
  expect(native.show.mock.calls).toEqual([[tip, 42, 'Hold me.']]);

  native.tell('touched', tip);
  expect(listener.touched).toHaveBeenCalledTimes(1);
  expect(native.hide).not.toHaveBeenCalled();
  takeAway();
});

test('takes a tip away once, and tells nothing of it after that', async () => {
  const { listener, takeAway, tip } = await show();
  takeAway();
  takeAway();
  expect(native.hide.mock.calls).toEqual([[tip]]);

  native.tell('touched', tip);
  native.tell('closed', tip);
  expect(listener.touched).not.toHaveBeenCalled();
  expect(listener.closed).not.toHaveBeenCalled();
  expect(native.listenerCount()).toBe(0);
});

test('tells once that the user closed it, and only the one that shows it', async () => {
  const first = await show();
  const second = await show();
  native.tell('closed', first.tip);
  native.tell('closed', first.tip);
  expect(first.listener.closed).toHaveBeenCalledTimes(1);
  expect(second.listener.closed).not.toHaveBeenCalled();
  // The system closed the tip; the window that held it is still there.
  expect(native.hide.mock.calls).toEqual([[first.tip]]);
  second.takeAway();
});

test('shows the text at a button of the bar, by its label', async () => {
  const listener = { touched: jest.fn(), closed: jest.fn() };
  const takeAway = await showTip({ barButton: 'More' }, 'Tap me.', listener);
  const [[tip, ...shown]] = native.showInBar.mock.calls;
  expect(shown).toEqual(['More', 'Tap me.']);
  expect(native.show).not.toHaveBeenCalled();

  native.tell('touched', tip);
  expect(listener.touched).toHaveBeenCalledTimes(1);
  takeAway();
  expect(native.hide.mock.calls).toEqual([[tip]]);
});

test('a tip that the system could not show fails, and leaves nothing behind', async () => {
  const failure = new Error('The button is on no screen');
  native.show.mockRejectedValue(failure);
  native.showInBar.mockRejectedValue(failure);
  const listener = { touched: jest.fn(), closed: jest.fn() };
  await expect(showTip(button, 'Hold me.', listener)).rejects.toBe(failure);
  await expect(
    showTip({ barButton: 'More' }, 'Tap me.', listener),
  ).rejects.toBe(failure);
  expect(listener.closed).not.toHaveBeenCalled();
  expect(native.listenerCount()).toBe(0);
});
