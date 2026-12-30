import { restoreGlobals } from './sharing-crypto-like-hermes';
import {
  isAccountRefusal,
  isAccountResponse,
  signInNonceBytes,
  type SignInNonceInput,
} from '../../src/api';
import {
  accountCode,
  signInNonce,
  type AccountCodeInput,
} from '../../src/crypto';

// The value that binds a sign-in to a phone, how a phone reads what the API answers
// (ADR-0101), and the code that stands for an account in one group (ADR-0103). The hashes
// below were computed with Python's hashlib and with shasum from the words of ACCOUNTS-1.1
// and ACCOUNTS-50.1, not with the code under test. The code loads and runs without Web
// Crypto and Buffer, as on Hermes; importing `node:crypto` throws.

jest.mock('crypto', () => {
  throw new Error('The phone has no Node crypto');
});

afterAll(restoreGlobals);

/** Taylor's phone, with the keys of SHARING-21.1's and SHARING-136.1's scenarios. */
const TAYLOR: SignInNonceInput = {
  deviceId: '0f8fad5b-d9cb-469f-a165-70867728950e',
  signingKey:
    '6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8',
  boxKey: 'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75',
  startedAtMs: 1794983520000,
};
const TAYLORS_TEXT =
  '["shared-expense/sign-in/v1","0f8fad5b-d9cb-469f-a165-70867728950e","6fd0e31e547724487390b224a27934039e75568c032ed392a162b0537e9217f8","bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75",1794983520000]';
const TAYLORS_NONCE =
  '81e3c577a2496b11b2e198a3db56838a1cf72e9120b9366412c471397db469f5';

const text = (bytes: Uint8Array) => new TextDecoder().decode(bytes);

test('[ACCOUNTS-1.1] hashes the label, the device ID, the two public keys and the start as one JSON text', () => {
  expect(signInNonce(TAYLOR)).toBe(TAYLORS_NONCE);
  const bytes = signInNonceBytes(TAYLOR);
  expect(text(bytes)).toBe(TAYLORS_TEXT);
  expect(bytes).toHaveLength(216);
});

test.each<[string, Partial<SignInNonceInput>, string]>([
  [
    'another device ID',
    { deviceId: '7c9e6679-7425-40de-944b-e07fc1f90ae7' },
    'efe1811b1b1ff4586176c61bd4a0a7e3a8669fc009fdd059c6b4a51040406750',
  ],
  [
    'the two public keys in the other order',
    { signingKey: TAYLOR.boxKey, boxKey: TAYLOR.signingKey },
    '2e2b60f75d90bc4a41dafd1666fa62c456ed1e491d39dc0cc44bb41dd6786258',
  ],
  [
    'a start one millisecond later',
    { startedAtMs: 1794983520001 },
    'fc1e3309b83cfa96a12dadf54ac7e65a4b007a28e12ce8a87295de96baf21115',
  ],
  [
    'the smallest start',
    { startedAtMs: 0 },
    '969534e7a1527e677bd9b652d47c9b710acd411ee8f848547ef419acabce2e96',
  ],
  [
    'the largest start',
    { startedAtMs: 9007199254740991 },
    '43d62b74b92975f3802e37cf28825485190fcdd6726e89701422a91c89edef1c',
  ],
])('[ACCOUNTS-1.1] gives %s a nonce of its own', (_, changed, nonce) => {
  expect(signInNonce({ ...TAYLOR, ...changed })).toBe(nonce);
});

const PUBLIC_KEYS_WRITTEN_WRONGLY: [string, unknown][] = [
  ['has 62 characters', TAYLOR.boxKey.slice(2)],
  ['has 66 characters', `${TAYLOR.boxKey}00`],
  ['has capitals', TAYLOR.boxKey.toUpperCase()],
  ['has a letter that is no hexadecimal digit', `g${TAYLOR.boxKey.slice(1)}`],
  ['is not text', new Uint8Array(32)],
  ['is missing', undefined],
];

test.each<[string, Record<string, unknown>]>([
  [
    'device ID in capitals',
    { deviceId: '0F8FAD5B-D9CB-469F-A165-70867728950E' },
  ],
  ['device ID that is no UUID', { deviceId: 'phone-a' }],
  ['device ID that is missing', { deviceId: undefined }],
  ...PUBLIC_KEYS_WRITTEN_WRONGLY.flatMap(
    ([how, key]): [string, Record<string, unknown>][] => [
      [`signing public key that ${how}`, { signingKey: key }],
      [`box public key that ${how}`, { boxKey: key }],
    ],
  ),
  ['start of -1', { startedAtMs: -1 }],
  ['start of 1.5', { startedAtMs: 1.5 }],
  ['start past the largest exact integer', { startedAtMs: 9007199254740992 }],
  ['start that is NaN', { startedAtMs: NaN }],
  ['start that is text', { startedAtMs: '1794983520000' }],
  ['start that is missing', { startedAtMs: undefined }],
])('[ACCOUNTS-2.1] refuses a %s', (_, changed) => {
  const input = { ...TAYLOR, ...changed } as SignInNonceInput;
  expect(() => signInNonce(input)).toThrow();
  expect(() => signInNonceBytes(input)).toThrow();
});

test('[ACCOUNTS-3.1] reads an answer, whatever else it says', () => {
  const account = { provider: 'apple', signedInAtMs: 1794983520000 };
  for (const answer of [
    { account },
    { account: { ...account, provider: 'google' } },
    { account: null },
    { account: { ...account, nobodyKnows: 1 }, nobodyKnows: [] },
    { account: null, nobodyKnows: true },
  ]) {
    expect([answer, isAccountResponse(answer)]).toEqual([answer, true]);
  }
});

test('[ACCOUNTS-3.1] reads a refusal, whatever else it says', () => {
  for (const refusal of [
    { error: 'request' },
    { error: 'token' },
    { error: 'unavailable' },
    { error: 'in-use' },
    { error: 'in-use', nobodyKnows: 3 },
  ]) {
    expect([refusal, isAccountRefusal(refusal)]).toEqual([refusal, true]);
  }
});

test('[ACCOUNTS-3.1] takes nothing for an answer or a refusal whose own fields are missing or wrong', () => {
  const account = { provider: 'apple', signedInAtMs: 1794983520000 };
  // Read as it should be, so that a reader which refuses everything does not pass.
  expect(isAccountResponse({ account })).toBe(true);
  expect(isAccountRefusal({ error: 'token' })).toBe(true);
  for (const value of [
    {},
    { account: undefined },
    { account: {} },
    { account: 'apple' },
    { account: [] },
    { account: { ...account, provider: 'Apple' } },
    { account: { ...account, provider: 'toString' } },
    { account: { signedInAtMs: 1794983520000 } },
    { account: { provider: 'apple' } },
    { account: { ...account, signedInAtMs: -1 } },
    { account: { ...account, signedInAtMs: 1.5 } },
    { account: { ...account, signedInAtMs: '1794983520000' } },
    { error: 'signature' },
    { error: 'toString' },
    { error: 1 },
    { reason: 'token' },
    null,
    undefined,
    'token',
    ['token'],
  ]) {
    expect([value, isAccountResponse(value), isAccountRefusal(value)]).toEqual([
      value,
      false,
      false,
    ]);
  }
});

/** Taylor's Apple account in Brisbane. */
const TAYLORS_ACCOUNT: AccountCodeInput = {
  provider: 'apple',
  subject: '001234.0a1b2c3d4e5f60718293a4b5c6d7e8f9.0632',
  groupId: '9b2f6c1e-8d47-4f3a-b1c5-2e7d90a4f6b8',
};
const TAYLORS_CODE =
  '1f962439817632b50fa524459f0d4434a35dbc00c6b3f0f4651b1919a0a52de6';

/** The 94 visible ASCII characters, in the order of their codes. */
const VISIBLE = Array.from({ length: 94 }, (_, index) =>
  String.fromCharCode(33 + index),
).join('');

test.each<[string, Partial<AccountCodeInput>, string]>([
  ['Taylor’s Apple account in Brisbane', {}, TAYLORS_CODE],
  [
    'the same account in another group',
    { groupId: 'c4d5e6f7-0a1b-4c2d-8e3f-4a5b6c7d8e9f' },
    'a1d0acecdd7157b34545d0b479dca5dc02369cc84976ffae55f1abd20aca2c72',
  ],
  [
    'another person at Apple',
    { subject: '001234.f9e8d7c6b5a4938271605f4e3d2c1b0a.0633' },
    '4f3fd2184dcfff6ca7742d3079536d8a4ec301c024ce25b5d5ce380ab0df608c',
  ],
  [
    'an account at Google',
    { provider: 'google', subject: '110248495921238986420' },
    'f612ee8d51b2f04690b541d56f0c0488cfe37cb2837e00406ba3c3aa5080d5ce',
  ],
  [
    'the ID of that Google account at Apple',
    { subject: '110248495921238986420' },
    'fbc8f2dbb2c37914401b8735fddc049ce1eb8becec6fa5a399d9bca876627421',
  ],
  [
    'an ID with a quotation mark, a backslash and a slash',
    { subject: 'a"b\\c/d' },
    'f188efa9cfe34cc331422af7c1ae89670662d16018cb540e9c8d19254770b1db',
  ],
  [
    'an ID with every visible ASCII character',
    { provider: 'google', subject: VISIBLE },
    '5a0ebe279e80550dce64b777664c428e7998ee8895200725db52e4982f4a4055',
  ],
  [
    'the shortest ID',
    { provider: 'google', subject: '1' },
    '4567217fe060691a7d6a490a12b3dc3da56f9775b08ab75862935646d57c0e65',
  ],
  [
    'the longest ID',
    { provider: 'google', subject: '9'.repeat(255) },
    'ca1bb486d08598c47c7c47151d2d1a7eb8c5f4d905682f887f9381091c0f77c8',
  ],
])('[ACCOUNTS-50.1] gives %s its code', (_, changed, code) => {
  expect(accountCode({ ...TAYLORS_ACCOUNT, ...changed })).toBe(code);
});

test.each<[string, Record<string, unknown>]>([
  ['provider in capitals', { provider: 'Apple' }],
  ['provider that is neither of the two', { provider: 'facebook' }],
  ['provider that every object has', { provider: 'toString' }],
  ['provider that is missing', { provider: undefined }],
  ['`sub` that is empty', { subject: '' }],
  ['`sub` of 256 characters', { subject: '9'.repeat(256) }],
  ['`sub` with a space', { subject: '001234 0632' }],
  ['`sub` with a NUL character', { subject: '001234\u0000' }],
  ['`sub` with a DEL character', { subject: '001234\u007f' }],
  ['`sub` with an é', { subject: '001234é' }],
  ['`sub` that is a number', { subject: 1 }],
  ['`sub` that is missing', { subject: undefined }],
  ['group ID in capitals', { groupId: '9B2F6C1E-8D47-4F3A-B1C5-2E7D90A4F6B8' }],
  ['group ID that is no UUID', { groupId: 'brisbane' }],
  ['group ID that is missing', { groupId: undefined }],
])('[ACCOUNTS-51.1] refuses a %s', (_, changed) => {
  // Taylor's own values give a code, so a function that always throws does not pass.
  expect(accountCode(TAYLORS_ACCOUNT)).toBe(TAYLORS_CODE);
  expect(() =>
    accountCode({ ...TAYLORS_ACCOUNT, ...changed } as AccountCodeInput),
  ).toThrow();
});
