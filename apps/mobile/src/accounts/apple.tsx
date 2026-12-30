import type { ReactNode } from 'react';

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
  throw new Error('Not implemented: #568');
}

/**
 * Shows Apple's sheet for this sign-in nonce, and asks for nothing else (ACCOUNTS-38.1).
 * Never rejects. It can take as long as the user does, and may never resolve.
 */
export async function askApple(nonce: string): Promise<AppleAnswer> {
  void nonce;
  throw new Error('Not implemented: #568');
}

/** Apple's button for signing in, as wide as what it is in. iOS gives it its words. */
export function AppleButton(props: AppleButtonProps): ReactNode {
  void props;
  throw new Error('Not implemented: #568');
}
