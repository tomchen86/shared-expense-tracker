import { useContext } from 'react';
import { StyleSheet, Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { ScreenWithSheet } from '../../src/ui/screen-with-sheet';
import { RevealContext, useReveal } from '../../src/ui/use-reveal';

// Android does not make the window smaller for the keyboard. Only a device shows what it covers.

const mockReveal = jest.fn();
const mockOnScroll = jest.fn();
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 24, right: 0, bottom: 24, left: 0 }),
}));
jest.mock('../../src/ui/use-keyboard-inset', () => ({
  useKeyboardInset: () => ({ marginBottom: 300 }),
}));
jest.mock('../../src/ui/use-reveal', () => ({
  ...jest.requireActual<object>('../../src/ui/use-reveal'),
  useReveal: jest.fn(() => ({ reveal: mockReveal, onScroll: mockOnScroll })),
}));

test('what the sheet holds ends above the keyboard, and can be brought into sight', async () => {
  let reveal: unknown;
  function Content() {
    reveal = useContext(RevealContext);
    return <Text>Content</Text>;
  }
  await render(
    <ThemeProvider value={DefaultTheme}>
      <ScreenWithSheet title="Sheet" sheet={<Content />} onClose={jest.fn()}>
        <Text>App</Text>
      </ScreenWithSheet>
    </ThemeProvider>,
  );

  expect(screen.getByText('Content')).toBeTruthy();
  const [scroll] = screen.container.queryAll(
    ({ type }) => type === 'RCTScrollView',
  );
  expect(StyleSheet.flatten(scroll.props.style).marginBottom).toBe(300);
  expect(reveal).toBe(mockReveal);
  expect(jest.mocked(useReveal).mock.lastCall![0].current).toBeTruthy();
  const event = { nativeEvent: { contentOffset: { x: 0, y: 40 } } };
  scroll.props.onScroll(event);
  expect(mockOnScroll).toHaveBeenCalledWith(event);
});
