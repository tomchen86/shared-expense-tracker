import { fireEvent, render, screen } from '@testing-library/react-native';
import { AppleButton } from '../../src/accounts/apple';

// What a screen reader finds of Apple's button, which iOS draws itself and nothing can disable:
// beyond accounts-apple.test.ts, and with Apple's module replaced as there.

jest.mock(
  'expo-apple-authentication',
  () => ({
    AppleAuthenticationButton: () => null,
    AppleAuthenticationButtonType: { SIGN_IN: 0 },
    AppleAuthenticationButtonStyle: { WHITE: 0, BLACK: 2 },
  }),
  { virtual: true },
);

test.each([false, true])(
  'a screen reader finds one button, "Sign in with Apple", and can tap it unless it is disabled: %s',
  async (disabled) => {
    const onPress = jest.fn();
    await render(
      <AppleButton onPress={onPress} disabled={disabled} appearance="light" />,
    );
    const button = screen.getByRole('button', {
      name: 'Sign in with Apple',
      disabled,
    });

    await fireEvent(button, 'accessibilityTap');

    expect(button.props.accessible).toBe(true);
    expect(onPress).toHaveBeenCalledTimes(disabled ? 0 : 1);
  },
);
