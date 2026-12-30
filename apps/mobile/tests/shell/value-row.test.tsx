import { StyleSheet } from 'react-native';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ValueRow } from '../../src/shell/settings-screen';
import {
  IOS_TEXT_SIZE,
  resetTextSize,
  setTextSize,
} from '../acceptance/shell-appearance-app';

// Where a row of Settings that opens something has its value: beside its name, and below it at a
// large text size, where a long value would leave the name no room.

afterEach(resetTextSize);

test.each([
  ['beside', 'the default size', IOS_TEXT_SIZE.default, 'row'],
  ['beside', "Android's 130 %", 1.3, 'row'],
  ['below', "Android's 200 %", 2, 'column'],
  ['below', "iOS's largest", IOS_TEXT_SIZE.largestAccessibility, 'column'],
])(
  'has the value %s the name at %s, with the arrow',
  async (_where, _size, fontScale, direction) => {
    await setTextSize(fontScale);
    const onPress = jest.fn();
    await render(
      <ValueRow
        label="Account"
        value="Not Signed In"
        accessibilityLabel="Account, Not Signed In"
        onPress={onPress}
      />,
    );
    const row = screen.getByRole('button', { name: 'Account, Not Signed In' });
    const [name, beside, ...more] = row.children;

    expect(name).toBe(screen.getByText('Account'));
    expect(beside).toBe(screen.getByText('Not Signed In').parent);
    expect(beside).toBe(screen.getByText('›').parent);
    expect(more).toEqual([]);
    expect(StyleSheet.flatten(row.props.style)).toMatchObject({
      flexDirection: direction,
    });

    await fireEvent.press(row);
    expect(onPress).toHaveBeenCalledTimes(1);
  },
);
