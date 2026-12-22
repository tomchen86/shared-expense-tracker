import type { ComponentProps, Ref } from 'react';
import { act, render } from '@testing-library/react-native';
import type { Stack } from 'expo-router';
import type { SearchBarCommands } from 'react-native-screens';
import { HeaderSearch } from '../../src/ui/header-search';

type Field = Omit<ComponentProps<typeof Stack.SearchBar>, 'ref'> & {
  ref?: Ref<SearchBarCommands>;
};
let mockField: Field;
jest.mock('expo-router', () => ({
  Stack: {
    SearchBar: (props: Field) => {
      mockField = props;
      return null;
    },
  },
}));

const commands = () =>
  ({
    focus: jest.fn(),
    blur: jest.fn(),
    setText: jest.fn(),
  }) as unknown as jest.Mocked<SearchBarCommands>;

/** The header mounts the field, or draws it again, and hands its commands over. */
const hand = (to: SearchBarCommands | null) =>
  act(async () => {
    (mockField.ref as (commands: SearchBarCommands | null) => void)(to);
  });

test('opens on the text it is given once, also when the header draws the field again', async () => {
  await render(
    <HeaderSearch
      placeholder="Search"
      initialText="taxi"
      onChangeText={jest.fn()}
    />,
  );
  const first = commands();
  await hand(first);
  expect(first.setText.mock.calls).toEqual([['taxi']]);
  expect(first.focus).toHaveBeenCalledTimes(1);

  const second = commands();
  await hand(null);
  await hand(second);
  expect(second.setText).not.toHaveBeenCalled();
  expect(second.focus).not.toHaveBeenCalled();

  // The commands it has are the last ones: Search on the keyboard only hides it.
  await act(async () => {
    mockField.onSearchButtonPress?.({ nativeEvent: {} } as never);
  });
  expect(second.blur).toHaveBeenCalledTimes(1);
  expect(first.blur).not.toHaveBeenCalled();
});

test('stays closed without a text, and says when the search changes and ends', async () => {
  const onChangeText = jest.fn();
  await render(
    <HeaderSearch placeholder="Search" onChangeText={onChangeText} />,
  );
  const field = commands();
  await hand(field);
  expect(field.setText).not.toHaveBeenCalled();
  expect(field.focus).not.toHaveBeenCalled();

  await act(async () => {
    mockField.onChangeText?.({ nativeEvent: { text: 'din' } } as never);
    mockField.onCancelButtonPress?.({ nativeEvent: {} } as never);
  });
  expect(onChangeText.mock.calls).toEqual([['din'], ['']]);
});
