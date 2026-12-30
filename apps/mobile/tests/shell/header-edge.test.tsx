import { render } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import ExpensesLayout from '../../app/(tabs)/(expenses)/_layout';
import GroupsLayout from '../../app/(tabs)/groups/_layout';
import SettingsLayout from '../../app/(tabs)/settings/_layout';

jest.mock('expo-router', () => ({
  Stack: Object.assign(
    jest.fn(() => null),
    { Screen: () => null },
  ),
}));

test.each([
  ['expenses', ExpensesLayout],
  ['groups', GroupsLayout],
  ['settings', SettingsLayout],
])('%s fades the list under the header', async (_, Layout) => {
  const stack = jest.mocked(Stack).mockClear();
  await render(<Layout />);
  expect(stack.mock.lastCall?.[0].screenOptions).toMatchObject({
    scrollEdgeEffects: { top: 'soft' },
  });
});
