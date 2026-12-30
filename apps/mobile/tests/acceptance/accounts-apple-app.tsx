import { Buffer } from 'node:buffer';
import { randomBytes } from 'node:crypto';
import { Pressable } from 'react-native';
import type { AppleAnswer, AppleButtonProps } from '../../src/accounts/apple';

// Apple, in place of src/accounts/apple, the one file that names Apple's module (ADR-0102):
// the button that iOS draws, and the sheet. The sheet answers when the test says so, and
// hands over what a real iPhone got from Apple: an ID token with these claims, in which
// `nonce` is the text the app gave, unchanged, and `iat` is a whole second of Apple's own
// clock, whatever the phone's says. Each sign-in brings a new token, with the same `sub`.
//
// The state is on `globalThis`, as that of the other stand-ins: a test that loads the app's
// modules anew has the same Apple.

/** What Apple calls the app that asks. */
const APP = 'com.tomchen.sharedexpensetracker';
/** What Apple's own button says and is called; iOS has these words, not the app. */
export const APPLES_BUTTON = 'Sign in with Apple';
export const TAYLORS_APPLE = '001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632';
export const CASEYS_APPLE = '001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633';

export type Claims = Record<string, unknown>;

interface SigningIn {
  sub?: string;
  /** When Apple issues the token: now, by Apple's clock, unless given. */
  issuedAtMs?: number;
  /** The claims to put in the token in place of the right ones; `undefined` leaves one out. */
  claims?: Claims;
  /** What Apple hands over in place of the right token. */
  token?: (right: string) => string;
}

/** Apple's sheet, once the app has asked for it. */
export interface Sheet {
  /** What the app handed Apple. */
  nonce: string;
  /** The token it handed over, if it did. */
  token?: string;
  signIn(how?: SigningIn): void;
  close(): void;
  fail(): void;
}

interface Apple {
  available: boolean;
  /** Apple's clock, in milliseconds. */
  clock: () => number;
  /** Signs what a token says; a phone never checks it. */
  sign: (content: string) => { kid: string; signature: Uint8Array };
  sheets: Sheet[];
  /** What the user does with the sheets to come, in order. */
  next: ((sheet: Sheet) => void)[];
}

const newApple = (): Apple => ({
  available: true,
  clock: () => Date.now(),
  sign: () => ({ kid: 'Sf2lFqwkpX', signature: randomBytes(256) }),
  sheets: [],
  next: [],
});

const holder = globalThis as { appleInTheTests?: Apple };
const apple = (): Apple => (holder.appleInTheTests ??= newApple());

/** Call from beforeEach. Apple's clock is `clock`, the phone's own unless given. */
export function resetApple(
  options: Partial<Pick<Apple, 'clock' | 'sign' | 'available'>> = {},
) {
  holder.appleInTheTests = { ...newApple(), ...options };
}

/** The app was built without Apple's module. */
export function buildWithoutApple() {
  apple().available = false;
}

/** Every sheet the app asked for, in order. */
export const sheets = () => apple().sheets.slice();

/** What the user does with the next sheet that nothing is planned for yet; without a plan the user signs in to Taylor's account at once. */
export function onNextSheet(act: (sheet: Sheet) => void) {
  apple().next.push(act);
}

/** The next sheet stays open until the test does something with it. */
export const nextSheetWaits = () => onNextSheet(() => undefined);

const inBase64url = (content: string | Uint8Array) =>
  Buffer.from(content).toString('base64url');

function tokenFor(nonce: string, { sub, issuedAtMs, claims }: SigningIn) {
  const iat = Math.floor((issuedAtMs ?? apple().clock()) / 1000);
  const said = {
    iss: 'https://appleid.apple.com',
    aud: APP,
    exp: iat + 86_400,
    iat,
    sub: sub ?? TAYLORS_APPLE,
    nonce,
    c_hash: inBase64url(randomBytes(16)),
    auth_time: iat,
    nonce_supported: true,
    ...claims,
  };
  const { sign } = apple();
  // The key ID stands in the header, which is signed too.
  const { kid } = sign('');
  const content = `${inBase64url(JSON.stringify({ kid, alg: 'RS256' }))}.${inBase64url(JSON.stringify(said))}`;
  return `${content}.${inBase64url(sign(content).signature)}`;
}

function askApple(nonce: string): Promise<AppleAnswer> {
  return new Promise((resolve) => {
    const sheet: Sheet = {
      nonce,
      signIn(how = {}) {
        const right = tokenFor(nonce, how);
        const token = how.token ? how.token(right) : right;
        sheet.token ??= token;
        resolve({ kind: 'token', token });
      },
      close: () => resolve({ kind: 'closed' }),
      fail: () => resolve({ kind: 'failed' }),
    };
    apple().sheets.push(sheet);
    const act = apple().next.shift() ?? ((shown: Sheet) => shown.signIn());
    act(sheet);
  });
}

function AppleButton({ onPress, disabled, appearance }: AppleButtonProps) {
  return (
    <Pressable
      testID={`apple-button-${appearance}`}
      accessibilityRole="button"
      accessibilityLabel={APPLES_BUTTON}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
    />
  );
}

/** Stands in for src/accounts/apple. */
export const appleStandIn = {
  hasAppleSignIn: () => apple().available,
  askApple,
  AppleButton,
} satisfies typeof import('../../src/accounts/apple');
