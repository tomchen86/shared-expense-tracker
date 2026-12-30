import { render } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import ExpensesLayout from '../../app/(tabs)/(expenses)/_layout';
import GroupsLayout from '../../app/(tabs)/groups/_layout';
import SettingsLayout from '../../app/(tabs)/settings/_layout';
import { formPresentation } from '../../src/ui/form-presentation';
import { Sheet } from '../../src/ui/sheet';

jest.mock('expo-router', () => ({
  Stack: Object.assign(
    jest.fn(() => null),
    { Screen: () => null },
  ),
}));

test('form sheets fade their content under the header', () => {
  expect(formPresentation).toHaveProperty('scrollEdgeEffects.top', 'soft');
});

test('a local sheet fades its content under the header', async () => {
  const { container } = await render(
    <SafeAreaInsetsContext.Provider
      value={{ top: 0, bottom: 0, left: 0, right: 0 }}
    >
      <Sheet visible title="Filters" onClose={jest.fn()}>
        {null}
      </Sheet>
    </SafeAreaInsetsContext.Provider>,
  );
  const screens = container.queryAll((node) => node.type === 'RNSScreen');
  expect(screens.at(-1)?.props.topScrollEdgeEffect).toBe('soft');
});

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
