import { useContext } from 'react';
import { Text } from 'react-native';
import { render, screen } from '@testing-library/react-native';
import { DefaultTheme, ThemeProvider } from 'expo-router/react-navigation';
import { Sheet } from '../../src/ui/sheet';
import { RevealContext, useReveal } from '../../src/ui/use-reveal';

// Only a device shows where a sheet scrolls to. This checks that the sheet's own scroll view is
// the one that is measured, tells where it is scrolled, and is reached by what the sheet holds.

const mockReveal = jest.fn();
const mockOnScroll = jest.fn();
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 62, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('../../src/ui/use-reveal', () => ({
  ...jest.requireActual<object>('../../src/ui/use-reveal'),
  useReveal: jest.fn(() => ({ reveal: mockReveal, onScroll: mockOnScroll })),
}));

test.each([false, true])(
  'what a sheet holds can be brought into sight (swipe rows: %s)',
  async (swipeRows) => {
    let reveal: unknown;
    function Content() {
      reveal = useContext(RevealContext);
      return <Text>Content</Text>;
    }
    await render(
      <ThemeProvider value={DefaultTheme}>
        <Sheet visible title="Sheet" swipeRows={swipeRows} onClose={jest.fn()}>
          <Content />
        </Sheet>
      </ThemeProvider>,
    );

    expect(reveal).toBe(mockReveal);
    const [scroll] = jest.mocked(useReveal).mock.lastCall!;
    expect(scroll.current).toBeTruthy();
    const [view] = screen.container.queryAll(
      ({ type }) => type === 'RCTScrollView',
    );
    const event = { nativeEvent: { contentOffset: { x: 0, y: 40 } } };
    view.props.onScroll(event);
    expect(mockOnScroll).toHaveBeenCalledWith(event);
  },
);
