import type { ComponentProps, RefObject } from 'react';
import { act, render } from '@testing-library/react-native';
import type { Stack } from 'expo-router';
import type { SearchBarCommands } from 'react-native-screens';
import { HeaderSearch } from '../../src/ui/header-search';

let mockField: ComponentProps<typeof Stack.SearchBar>;
jest.mock('expo-router', () => ({
  Stack: {
    SearchBar: (props: ComponentProps<typeof Stack.SearchBar>) => {
      mockField = props;
      return null;
    },
  },
  useFocusEffect: (effect: () => (() => void) | undefined) =>
    jest
      .requireActual<typeof import('react')>('react')
      .useEffect(effect, [effect]),
}));

const setText = jest.fn();

/** The field opens, by itself with `autoFocus` or by its button. */
async function open() {
  const ref = mockField.ref as RefObject<SearchBarCommands | null>;
  ref.current = { setText } as unknown as SearchBarCommands;
  await act(async () => {
    mockField.onOpen?.();
  });
}

beforeEach(() => setText.mockClear());

test('opens by itself on the text it is given, and later without it', async () => {
  const onChangeText = jest.fn();
  await render(
    <HeaderSearch
      placeholder="Search"
      initialText="taxi"
      onChangeText={onChangeText}
    />,
  );
  expect(mockField.autoFocus).toBe(true);
  await open();
  expect(setText.mock.calls).toEqual([['taxi']]);

  await act(async () => {
    mockField.onClose?.();
  });
  expect(onChangeText.mock.calls).toEqual([['']]);
  await open();
  expect(setText).toHaveBeenCalledTimes(1);
});

test('waits for its button without a text', async () => {
  await render(<HeaderSearch placeholder="Search" onChangeText={jest.fn()} />);
  expect(mockField.autoFocus).toBe(false);
  await open();
  expect(setText).not.toHaveBeenCalled();
});
