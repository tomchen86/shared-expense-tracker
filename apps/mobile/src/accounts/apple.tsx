import { requireOptionalNativeModule } from 'expo';
import { useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useMessages } from '../ui/i18n/provider';
import { PageButton } from '../ui/page-button';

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
export function hasAppleSignIn(): boolean {
  return (
    process.env.NODE_ENV !== 'test' &&
    !!requireOptionalNativeModule('ExpoAppleAuthentication')
  );
}

function apple(): typeof import('expo-apple-authentication') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  return require('expo-apple-authentication');
}

/**
 * Shows Apple's sheet for this sign-in nonce, and asks for nothing else (ACCOUNTS-38.1).
 * Never rejects. It can take as long as the user does, and may never resolve.
 */
export async function askApple(nonce: string): Promise<AppleAnswer> {
  try {
    const { identityToken } = await apple().signInAsync({ nonce });
    return identityToken
      ? { kind: 'token', token: identityToken }
      : { kind: 'failed' };
  } catch (error) {
    if (
      typeof error === 'object' &&
      error !== null &&
      'code' in error &&
      error.code === 'ERR_REQUEST_CANCELED'
    )
      return { kind: 'closed' };
    return { kind: 'failed' };
  }
}

const ignorePress = () => {};

/** Apple's button for signing in, as wide as what it is in. iOS gives it its words. */
export function AppleButton({
  onPress,
  disabled,
  appearance,
}: AppleButtonProps): ReactNode {
  const t = useMessages();
  const [height, setHeight] = useState(0);
  const {
    AppleAuthenticationButton,
    AppleAuthenticationButtonStyle: Style,
    AppleAuthenticationButtonType: Type,
  } = apple();
  return (
    <View
      accessible={disabled}
      accessibilityRole={disabled ? 'button' : undefined}
      accessibilityLabel={disabled ? t('accounts.signInWithApple') : undefined}
      accessibilityState={disabled ? { disabled } : undefined}
      style={{ width: '100%' }}
    >
      {/* SwiftUI sets the welcome button's height for the current text size. */}
      <View
        pointerEvents="none"
        accessibilityElementsHidden
        style={{ position: 'absolute', width: '100%', opacity: 0 }}
        onLayout={(event) => setHeight(event.nativeEvent.layout.height)}
      >
        <PageButton label={t('common.continue')} onPress={ignorePress} />
      </View>
      <View accessibilityElementsHidden={disabled}>
        <AppleAuthenticationButton
          buttonType={Type.SIGN_IN}
          buttonStyle={appearance === 'light' ? Style.BLACK : Style.WHITE}
          cornerRadius={height / 2}
          style={[
            { width: '100%', height },
            disabled && { opacity: 0.4, pointerEvents: 'none' },
          ]}
          onPress={disabled ? ignorePress : onPress}
        />
      </View>
    </View>
  );
}
