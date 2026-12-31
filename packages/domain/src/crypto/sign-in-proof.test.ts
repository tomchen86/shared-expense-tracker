import {
  APPLE_APP,
  BRISBANE,
  CASEYS_APPLE_CODE,
  SIGNED_IN,
  base64url,
  listedKeys,
  proofOf,
  signingKey,
} from '../../tests/acceptance/accounts-proof-tokens';
import { base64urlBytes } from './base64url';
import { isRs256Key, verifiesRs256, type RsaPublicKey } from './rs256';
import { judgeSignInProof } from './sign-in-proof';

// The check of a proof beyond the acceptance tests of docs/specs/accounts/spec.md: what neither a
// provider nor a phone with this app writes, but somebody could, and what must not pass for right.

const key = signingKey().listed as unknown as RsaPublicKey;

test('a text with one letter too many writes no bytes, though the letter says nothing', () => {
  expect(base64urlBytes('QUJD')).toEqual(new Uint8Array([65, 66, 67]));
  expect(base64urlBytes('QUJDA')).toBeUndefined();
});

test('RS256 is checked with no key that has a zero byte in front of its modulus', () => {
  const n = base64url(new Uint8Array([0, ...base64urlBytes(key.n)!]));

  expect(isRs256Key(key)).toBe(true);
  expect(isRs256Key({ ...key, n })).toBe(false);
});

test.each([undefined, null, 'a'.repeat(256)])(
  'takes %p for no signature, and does not throw',
  (signature) => {
    const given = { key, message: new Uint8Array(), signature };

    expect(verifiesRs256(given as never)).toBe(false);
  },
);

test.each<[unknown, string]>([
  [SIGNED_IN, 'holds'],
  [undefined, 'fails'],
  [null, 'fails'],
  [String(SIGNED_IN), 'fails'],
  [-1, 'fails'],
  [1.5, 'fails'],
])(
  'with an account of the right code and the time %p, a proof %s',
  (signedInAtMs, verdict) => {
    expect(
      judgeSignInProof({
        proof: proofOf('apple'),
        appIds: [APPLE_APP],
        groupId: BRISBANE,
        account: { code: CASEYS_APPLE_CODE, signedInAtMs } as never,
        keys: listedKeys(),
      }),
    ).toBe(verdict);
  },
);
