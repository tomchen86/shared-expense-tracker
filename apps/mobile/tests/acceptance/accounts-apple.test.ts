import { fireEvent, render, screen } from '@testing-library/react-native';
import { createElement } from 'react';
import { Pressable } from 'react-native';
import type { AppleAnswer } from '../../src/accounts/apple';

// Runs on iOS. The one file of the app that names Apple's module, without the stand-in of
// the other accounts tests: here Apple's module itself is replaced, by what its own
// documentation says it does.

const mockSignIn = jest.fn();
/** Apple's native button: it has a style, and nothing that disables it. */
const mockButton = (props: { buttonStyle: number; onPress: () => void }) =>
  createElement(Pressable, {
    testID: `apples-style-${props.buttonStyle}`,
    onPress: props.onPress,
  });
jest.mock(
  'expo-apple-authentication',
  () => ({
    signInAsync: (options: unknown) => mockSignIn(options),
    isAvailableAsync: async () => true,
    AppleAuthenticationButton: (props: Parameters<typeof mockButton>[0]) =>
      mockButton(props),
    AppleAuthenticationButtonType: { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 },
    AppleAuthenticationButtonStyle: { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 },
    AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  }),
  { virtual: true },
);

const NONCE =
  '81e3c577a2496b11b2e198a3db56838a1cf72e9120b9366412c471397db469f5';
const theFile = () =>
  jest.requireActual<typeof import('../../src/accounts/apple')>(
    '../../src/accounts/apple',
  );
const askApple = (nonce: string): Promise<AppleAnswer> =>
  theFile().askApple(nonce);

/** What Apple's module hands over after a sign-in for which the app asked for neither a name nor an address. */
const credential = (identityToken: string | null) => ({
  user: '001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632',
  state: null,
  fullName: null,
  email: null,
  realUserStatus: 1,
  identityToken,
  authorizationCode: 'c0de.0.abcd',
});

const errorOf = (code: string) =>
  Object.assign(new Error('The authorization attempt failed'), { code });

beforeEach(() => mockSignIn.mockReset());

test('[ACCOUNTS-38.1] hands Apple the sign-in nonce as it is, and asks for no name and no address', async () => {
  mockSignIn.mockResolvedValue(credential('header.claims.signature'));

  const answer = await askApple(NONCE);

  expect(mockSignIn).toHaveBeenCalledTimes(1);
  const [asked] = mockSignIn.mock.calls[0] as [
    { nonce?: string; requestedScopes?: unknown[]; state?: string },
  ];
  expect(asked.nonce).toBe(NONCE);
  expect(asked.requestedScopes ?? []).toEqual([]);
  // The token alone: not the authorization code, nor anything else that Apple said.
  expect(answer).toEqual({ kind: 'token', token: 'header.claims.signature' });
});

test.each<[string, () => void, AppleAnswer]>([
  [
    'closed, when the user closed it',
    () => mockSignIn.mockRejectedValue(errorOf('ERR_REQUEST_CANCELED')),
    { kind: 'closed' },
  ],
  [
    'failed, for another error',
    () => mockSignIn.mockRejectedValue(errorOf('ERR_REQUEST_UNKNOWN')),
    { kind: 'failed' },
  ],
  [
    'failed, without a token',
    () => mockSignIn.mockResolvedValue(credential(null)),
    { kind: 'failed' },
  ],
])(
  "[ACCOUNTS-42.1] tells the app that Apple's sheet was %s",
  async (_, sheet, answer) => {
    sheet();

    expect(await askApple(NONCE)).toEqual(answer);
  },
);

test('[ACCOUNTS-41.1] writes nothing that Apple hands over to the log, the authorization code neither', async () => {
  const written: unknown[] = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const)
    jest
      .spyOn(console, method)
      .mockImplementation((...said: unknown[]) => void written.push(...said));

  mockSignIn.mockResolvedValue(credential('header.claims.signature'));
  await askApple(NONCE);
  mockSignIn.mockRejectedValue(errorOf('ERR_REQUEST_UNKNOWN'));
  await askApple(NONCE);

  jest.restoreAllMocks();
  expect(written).toEqual([]);
});

test.each([
  ['light', 'black', 2],
  ['dark', 'white', 0],
] as const)(
  "[ACCOUNTS-35.1] in the %s appearance Apple's button is the %s one",
  async (appearance, _, style) => {
    const onPress = jest.fn();
    await render(
      createElement(theFile().AppleButton, {
        onPress,
        disabled: false,
        appearance,
      }),
    );

    await fireEvent.press(screen.getByTestId(`apples-style-${style}`));

    expect(onPress).toHaveBeenCalledTimes(1);
  },
);

test("[ACCOUNTS-36.1] Apple's button does nothing while it is disabled", async () => {
  const onPress = jest.fn();
  await render(
    createElement(theFile().AppleButton, {
      onPress,
      disabled: true,
      appearance: 'light',
    }),
  );

  await fireEvent.press(
    screen.getByTestId('apples-style-2', { includeHiddenElements: true }),
  );

  expect(onPress).not.toHaveBeenCalled();
});
