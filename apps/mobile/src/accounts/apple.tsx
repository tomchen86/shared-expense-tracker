import { requireOptionalNativeModule } from 'expo';
import {
  AppleAuthenticationButton,
  AppleAuthenticationButtonStyle,
  AppleAuthenticationButtonType,
  signInAsync,
} from 'expo-apple-authentication';
import type { ReactNode } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { useMessages } from '../ui/i18n/provider';

// The only file that names `expo-apple-authentication` (ADR-0102): Apple's sheet and Apple's
// button. The acceptance tests put a stand-in in its place (ADR-0059).

/** What came of Apple's sheet. */
export type AppleAnswer =
  /** The user signed in: the ID token as Apple gave it. The authorization code stays here. */
  | { kind: 'token'; token: string }
  /** The user closed the sheet. */
  | { kind: 'closed' }
  /** Any other error of Apple's, or an answer without a token. */
  | { kind: 'failed' };

export interface AppleButtonProps {
  onPress: () => void;
  /** It then cannot be tapped, and the screen reader reads it as dimmed. */
  disabled: boolean;
  /** The app's, which Apple's black button is for when it is light, and the white one when dark. */
  appearance: 'light' | 'dark';
}

/** Whether this build, on this phone, has Apple's sign-in: not on Android, and not in Jest. */
export const hasAppleSignIn = (): boolean =>
  requireOptionalNativeModule('ExpoAppleAuthentication') !== null;

/**
 * Shows Apple's sheet for this sign-in nonce, and asks for nothing else (ACCOUNTS-38.1).
 * Never rejects. It can take as long as the user does, and may never resolve.
 */
export async function askApple(nonce: string): Promise<AppleAnswer> {
  try {
    const { identityToken } = await signInAsync({ nonce });
    return identityToken
      ? { kind: 'token', token: identityToken }
      : { kind: 'failed' };
  } catch (error) {
    const { code } = Object(error) as { code?: unknown };
    return { kind: code === 'ERR_REQUEST_CANCELED' ? 'closed' : 'failed' };
  }
}

// About as high as iOS makes the button of the welcome page (seen on iOS 27.2), and higher with
// larger text, as iOS sizes the words by the button's height. Only so far: at 80 points the English
// words are nearly as wide as the button on a phone 375 points wide, and iOS makes them no larger
// than fits.
const HEIGHT = 50;
const LARGEST_SCALE = 1.6;

/** Apple's button for signing in, as wide as what it is in. iOS gives it its words. */
export function AppleButton({
  onPress,
  disabled,
  appearance,
}: AppleButtonProps): ReactNode {
  const t = useMessages();
  const { fontScale } = useWindowDimensions();
  const height = HEIGHT * Math.min(Math.max(fontScale, 1), LARGEST_SCALE);
  return (
    // Apple's button has nothing that disables it, so what is around it stops the tap, and is what a
    // screen reader finds: one button, also while it is dimmed.
    <View
      accessible
      accessibilityRole="button"
      accessibilityLabel={t('accounts.signInWithApple')}
      accessibilityState={{ disabled }}
      onAccessibilityTap={disabled ? undefined : onPress}
      pointerEvents={disabled ? 'none' : 'auto'}
      style={disabled && { opacity: 0.4 }}
    >
      <AppleAuthenticationButton
        buttonType={AppleAuthenticationButtonType.SIGN_IN}
        buttonStyle={
          appearance === 'light'
            ? AppleAuthenticationButtonStyle.BLACK
            : AppleAuthenticationButtonStyle.WHITE
        }
        cornerRadius={height / 2}
        style={{ height }}
        onPress={onPress}
      />
    </View>
  );
}
