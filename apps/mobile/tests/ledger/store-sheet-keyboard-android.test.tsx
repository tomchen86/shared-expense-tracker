import { act, render, renderHook } from '@testing-library/react-native';
import { DeviceEventEmitter, TextInput } from 'react-native';
import { StoreSheet } from '../../src/ledger/store-field';
import { useKeyboardOnOpen } from '../../src/ui/use-keyboard-on-open';

// Android gives the Store sheet's field no keyboard while the sheet opens, so the app asks for it
// until it shows. An ask takes the focus from the field and gives it back.

const ASK = ['blur', 'focus'];
const asks = (count: number) => Array.from({ length: count }, () => ASK).flat();

let calls: string[];
let focused: boolean;

const keyboard = (event: 'keyboardDidShow' | 'keyboardDidHide') =>
  act(async () => {
    DeviceEventEmitter.emit(event, {
      endCoordinates: { screenX: 0, screenY: 500, width: 400, height: 300 },
    });
  });

const wait = (milliseconds: number) =>
  act(async () => {
    jest.advanceTimersByTime(milliseconds);
  });

beforeEach(() => {
  jest.useFakeTimers();
  calls = [];
  // As autoFocus leaves it.
  focused = true;
  for (const name of ['blur', 'focus'] as const)
    jest.spyOn(TextInput.prototype, name).mockImplementation(() => {
      calls.push(name);
      focused = name === 'focus';
    });
  jest
    .spyOn(TextInput.prototype, 'isFocused')
    .mockImplementation(() => focused);
});

afterEach(async () => {
  // React Native's Keyboard keeps what it last heard; the next test starts with none.
  await keyboard('keyboardDidHide');
  jest.useRealTimers();
  jest.restoreAllMocks();
});

const openSheet = () =>
  render(
    <StoreSheet
      text=""
      recent={{ stores: [], center: undefined }}
      onPick={jest.fn()}
      onCancel={jest.fn()}
    />,
  );

test('asks for the keyboard until it shows, and leaves it hidden once the user hides it', async () => {
  await openSheet();
  expect(calls).toEqual([]);
  await wait(150);
  expect(calls).toEqual(asks(1));
  await wait(400);
  expect(calls).toEqual(asks(2));

  await keyboard('keyboardDidShow');
  await wait(100);
  await keyboard('keyboardDidHide');
  await wait(60_000);
  expect(calls).toEqual(asks(2));
});

test('leaves the field alone while the keyboard of the form still shows', async () => {
  await keyboard('keyboardDidShow');
  await openSheet();
  await wait(150);
  expect(calls).toEqual([]);

  await keyboard('keyboardDidHide');
  await wait(400);
  expect(calls).toEqual(asks(1));
});

test('takes no focus back that the user has moved with a hardware keyboard', async () => {
  await openSheet();
  await wait(150);
  expect(calls).toEqual(asks(1));

  focused = false;
  await wait(800);
  expect(calls).toEqual(asks(1));

  // Back in the field, which still has no keyboard.
  focused = true;
  await wait(400);
  expect(calls).toEqual(asks(2));
});

test.each([
  ['before the first ask', 100, 0],
  ['between two asks', 200, 1],
])('asks no more once the sheet has closed %s', async (_when, open, asked) => {
  // Without the sheet, whose field is gone as it closes, so that a late ask would show.
  const field = { current: TextInput.prototype };
  const { unmount } = await renderHook(() => useKeyboardOnOpen(field));
  await wait(open);
  await unmount();
  await wait(60_000);
  expect(calls).toEqual(asks(asked));
});

test('stops asking after eight times when no keyboard comes, as with a hardware keyboard', async () => {
  await openSheet();
  await wait(60_000);
  expect(calls).toEqual(asks(8));
});
