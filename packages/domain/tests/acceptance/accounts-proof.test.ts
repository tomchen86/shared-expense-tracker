import { restoreGlobals } from './sharing-crypto-like-hermes';
import { judgeSignInProof } from '../../src/crypto';
import {
  ANOTHER_GROUP,
  APPLE_APP,
  BRISBANE,
  CASEYS_APPLE,
  CASEYS_APPLE_CODE,
  CASEYS_GOOGLE_CODE,
  GOOGLE_APP,
  GOOGLE_APP_TOO,
  HOUR,
  KID,
  MINUTE,
  NEW_PHONE,
  OTHER_KID,
  SECOND,
  SIGNED_IN,
  T,
  TAYLORS_APPLE,
  TAYLORS_APPLE_CODE,
  base64url,
  claimsOf,
  codeOf,
  ellipticKeyPair,
  es256,
  headerOf,
  hs256,
  keyPair,
  listedKeys,
  nonceOf,
  otherKey,
  partsOf,
  proofOf,
  ps256,
  rs384,
  rs512,
  signatureOf,
  signingKey,
  strangersKey,
  tokenOf,
  unsigned,
  withSignature,
  type TokenChanges,
} from './accounts-proof-tokens';

// What a phone makes of the proof of a sign-in on another phone, by the values alone
// (ADR-0103). The proof is Casey's: everything about it is right except what a test changes,
// and the provider's key signed the token as it then is. The code under test loads and runs
// without Web Crypto, Buffer and Node's crypto, as on Hermes.

jest.mock('crypto', () => {
  throw new Error('The phone has no Node crypto');
});

afterAll(restoreGlobals);

type Input = Parameters<typeof judgeSignInProof>[0];
type Provider = Input['proof']['provider'];

/** What Taylor's phone goes by when it judges Casey's proof. */
const inputOf = (provider: Provider = 'apple'): Input => ({
  proof: proofOf(provider),
  appIds: [provider === 'apple' ? APPLE_APP : GOOGLE_APP],
  groupId: BRISBANE,
  account: {
    code: provider === 'apple' ? CASEYS_APPLE_CODE : CASEYS_GOOGLE_CODE,
    signedInAtMs: SIGNED_IN,
  },
  keys: listedKeys(provider),
});

const judged = (changes: Partial<Input> = {}, provider: Provider = 'apple') =>
  judgeSignInProof({ ...inputOf(provider), ...changes });

/** The answer for Casey's proof with these changes to its token. */
const judgedToken = (changes: TokenChanges, provider: Provider = 'apple') =>
  judged({ proof: proofOf(provider, changes) }, provider);

/** The answer for a proof with another token, whatever it is. */
const judgedAs = (token: unknown) =>
  judged({ proof: { ...proofOf(), token: token as string } });

/**
 * That this proof fails, with the provider's keys and without them: nothing that speaks
 * against a proof waits for a key (ACCOUNTS-64.1). Casey's own proof holds meanwhile.
 */
function expectFails(changes: Partial<Input>, provider: Provider = 'apple') {
  expect({
    caseys: judged({}, provider),
    withKeys: judged(changes, provider),
    withoutKeys: judged({ ...changes, keys: undefined }, provider),
  }).toEqual({ caseys: 'holds', withKeys: 'fails', withoutKeys: 'fails' });
}

const expectTokenFails = (
  changes: TokenChanges,
  provider: Provider = 'apple',
) => expectFails({ proof: proofOf(provider, changes) }, provider);

test('the values that the spec writes are the ones the words give', () => {
  expect(nonceOf(NEW_PHONE)).toBe(
    '610096de7256100da393cd5eace7afe1f11bd69af419203ebcf97998e96b35aa',
  );
  expect(codeOf('apple', CASEYS_APPLE)).toBe(CASEYS_APPLE_CODE);
  expect(codeOf('apple', TAYLORS_APPLE)).toBe(TAYLORS_APPLE_CODE);
});

// ACCOUNTS-54.1: a proof that holds

test.each<Provider>(['apple', 'google'])(
  '[ACCOUNTS-54.1] Casey’s sign-in on the new phone holds (%s)',
  (provider) => {
    expect(judged({}, provider)).toBe('holds');
  },
);

test('[ACCOUNTS-54.1] holds for a token whose JSON is written another way', () => {
  const spaced = (value: object) =>
    JSON.stringify(value, null, 2).replaceAll('/', '\\/');

  expect(
    judgedToken({
      headerBytes: spaced(headerOf('apple')),
      claimsBytes: spaced(claimsOf('apple')),
    }),
  ).toBe('holds');
});

test.each(['1970-01-01T00:00:00Z', '2040-01-01T00:00:00Z'])(
  '[ACCOUNTS-54.1] holds when the phone’s clock says %s',
  (now) => {
    jest.useFakeTimers({ now: Date.parse(now) });
    try {
      expect(judged()).toBe('holds');
    } finally {
      jest.useRealTimers();
    }
  },
);

test.each<[string, unknown]>([
  ['nothing', undefined],
  ['null', null],
  ['a number', 7],
  ['a text', 'proof'],
  ['an empty object', {}],
  ['a list', []],
])('[ACCOUNTS-54.1] answers that %s for a proof fails', (_, proof) => {
  expectFails({ proof: proof as Input['proof'] });
});

test('[ACCOUNTS-54.1] answers whatever the unit and the key list are', () => {
  const nobody = proofOf('apple', { claims: { sub: undefined } });
  for (const unit of [{}, 'account', 7, [], { code: 7 }, { signedInAtMs: 0 }]) {
    const account = unit as unknown as Input['account'];
    expect(judged({ account })).toBe('fails');
    expect(judged({ account, proof: nobody })).toBe('fails');
  }
  for (const keys of [null, 'keys', 7, {}, [undefined]]) {
    expect(judged({ keys: keys as unknown as Input['keys'] })).toBe('unknown');
  }
});

// ACCOUNTS-55.1: the token's form and its header

const TOKEN = tokenOf('apple');
const [HEADER, CLAIMS, SIGNATURE] = partsOf(TOKEN);

test.each<[string, unknown]>([
  ['is empty', ''],
  ['has only two parts', `${HEADER}.${CLAIMS}`],
  ['has an empty third part', `${HEADER}.${CLAIMS}.`],
  ['has a fourth part', `${TOKEN}.${SIGNATURE}`],
  ['has an empty fourth part', `${TOKEN}.`],
  ['has a space before it', ` ${TOKEN}`],
  ['has a space behind it', `${TOKEN} `],
  ['has a line break behind it', `${TOKEN}\n`],
  ['has a line break in its signature', TOKEN.replace(/.{9}$/, '\n$&')],
  ['has a space in its signature', TOKEN.replace(/.{9}$/, ' $&')],
  ['has padding on its signature', `${TOKEN}==`],
  ['is a number', 7],
  ['is a list of the right one', [TOKEN]],
  ['is null', null],
  ['is missing', undefined],
])('[ACCOUNTS-55.1] fails when the token %s', (_, token) => {
  expectFails({ proof: { ...proofOf(), token: token as string } });
});

const LETTERS =
  'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
/** The same bytes in base64url, but for bits of the last character that belong to no byte. */
const withSpareBit = (part: string) => {
  expect([2, 3]).toContain(part.length % 4);
  return (
    part.slice(0, -1) + LETTERS[LETTERS.indexOf(part.at(-1)!) + 1] // The spare bits were zeros.
  );
};
/** JSON that base64url writes with a `-`, a `_` and spare bits in its last character. */
const HARD = {
  headerBytes: `${JSON.stringify({ ...headerOf('apple'), x: '~~~???>>>' })}  `,
  claimsBytes: `${JSON.stringify({ ...claimsOf('apple'), x: '~~~???>>>' })}  `,
};
const hardened = (key: keyof typeof HARD) => {
  let text = HARD[key];
  while (base64url(text).length % 4 === 0) text += ' ';
  return text;
};
const HARD_TOKEN: TokenChanges = {
  headerBytes: hardened('headerBytes'),
  claimsBytes: hardened('claimsBytes'),
};

describe.each([
  ['header', 0],
  ['claims', 1],
] as const)('the %s', (name, at) => {
  test.each<[string, (part: string) => string]>([
    ['has padding', (part) => part + '='.repeat(4 - (part.length % 4))],
    [
      'has `+` and `/`',
      (part) => part.replaceAll('-', '+').replaceAll('_', '/'),
    ],
    ['has spare bits in its last character', withSpareBit],
    [
      'has a line break in it',
      (part) => `${part.slice(0, 8)}\n${part.slice(8)}`,
    ],
    ['has a space in it', (part) => `${part.slice(0, 8)} ${part.slice(8)}`],
  ])(`[ACCOUNTS-55.1] fails when the part of the ${name} %s`, (_, writes) => {
    expect(judgedToken(HARD_TOKEN)).toBe('holds');

    const changes: TokenChanges = {
      ...HARD_TOKEN,
      writes(part, index) {
        if (index !== at) return part;
        const written = writes(part);
        expect(written).not.toBe(part);
        return written;
      },
    };
    expectTokenFails(changes);
  });
});

test('[ACCOUNTS-55.1] fails when the part of the signature has `+` and `/`, or spare bits in its last character', () => {
  const written = SIGNATURE.replaceAll('-', '+').replaceAll('_', '/');
  // Of 342 characters some are a `-` or a `_`.
  expect(written).not.toBe(SIGNATURE);

  for (const signature of [written, withSpareBit(SIGNATURE)]) {
    expectFails({
      proof: { ...proofOf(), token: `${HEADER}.${CLAIMS}.${signature}` },
    });
  }
});

/** The bytes of an object's JSON with a member behind it that holds a byte no UTF-8 text has. */
const notUtf8 = (value: object) => {
  const text = JSON.stringify(value).slice(0, -1);
  return Uint8Array.of(
    ...new TextEncoder().encode(`${text},"x":"`),
    0xff,
    ...new TextEncoder().encode('"}'),
  );
};

test.each<[string, TokenChanges]>([
  ...(['null', '[]', '"text"', '{', ''] as const).flatMap(
    (text): [string, TokenChanges][] => [
      [`header is ${text || 'empty'}`, { headerBytes: text }],
      [`claims are ${text || 'empty'}`, { claimsBytes: text }],
    ],
  ),
  ['header is not UTF-8', { headerBytes: notUtf8(headerOf('apple')) }],
  ['claims are not UTF-8', { claimsBytes: notUtf8(claimsOf('apple')) }],
])('[ACCOUNTS-55.1] fails when the %s', (_, changes) => {
  expectTokenFails(changes);
});

test.each<[string, TokenChanges]>([
  ['none, unsigned', { header: { alg: 'none' }, signs: unsigned }],
  ['none, signed as it should be', { header: { alg: 'none' } }],
  [
    'HS256, with the public key for the secret',
    { header: { alg: 'HS256' }, signs: hs256 },
  ],
  ['RS384', { header: { alg: 'RS384' }, signs: rs384 }],
  ['RS512', { header: { alg: 'RS512' }, signs: rs512 }],
  ['PS256', { header: { alg: 'PS256' }, signs: ps256 }],
  ['rs256', { header: { alg: 'rs256' } }],
  ['a list of the right one', { header: { alg: ['RS256'] } }],
  ['missing', { header: { alg: undefined } }],
])('[ACCOUNTS-55.1] fails when the algorithm is %s', (_, changes) => {
  expectTokenFails(changes);
});

test('[ACCOUNTS-55.1] fails for a token that an elliptic-curve key signed, which is listed too', () => {
  const key = ellipticKeyPair('elliptic1');
  expectFails({
    proof: proofOf('apple', {
      header: { alg: 'ES256', kid: key.kid },
      key,
      signs: es256,
    }),
    keys: [...listedKeys(), key.listed],
  });
});

test.each<[string, Record<string, unknown>]>([
  ['has no key ID', { kid: undefined }],
  ['has an empty key ID', { kid: '' }],
  ['has a number for a key ID', { kid: 1 }],
  ['has `crit`', { crit: ['exp'] }],
  ['has an empty `crit`', { crit: [] }],
])('[ACCOUNTS-55.1] fails when the header %s', (_, header) => {
  // The key is listed under what the header has for a key ID, too.
  const { listed } = signingKey();
  const kid = 'kid' in header ? header.kid : KID.apple;
  expectFails({
    proof: proofOf('apple', { header }),
    keys: [...listedKeys(), { ...listed, kid }],
  });
});

// ACCOUNTS-56.1: the provider

test.each(['https://accounts.google.com', 'accounts.google.com'])(
  '[ACCOUNTS-56.1] holds for a token of Google’s whose issuer is %s',
  (iss) => {
    expect(judgedToken({ claims: { iss } }, 'google')).toBe('holds');
  },
);

test.each<[Provider, unknown]>([
  ['apple', 'https://accounts.google.com'],
  ['apple', 'https://appleid.apple.com/'],
  ['apple', 'appleid.apple.com'],
  ['apple', ['https://appleid.apple.com']],
  ['apple', undefined],
  ['google', 'https://appleid.apple.com'],
  ['google', 'https://accounts.google.com/'],
  ['google', undefined],
])('[ACCOUNTS-56.1] fails when a proof with %s has the issuer %j', (p, iss) => {
  expectTokenFails({ claims: { iss } }, p);
});

test.each<[string, Provider, unknown]>([
  ['Apple’s names Google', 'apple', 'google'],
  ['Google’s names Apple', 'google', 'apple'],
  ['Apple’s names `Apple`', 'apple', 'Apple'],
  ['Apple’s names `toString`', 'apple', 'toString'],
  ['Apple’s names nobody', 'apple', undefined],
])('[ACCOUNTS-56.1] fails when a proof of %s', (_, provider, named) => {
  const { sub } = claimsOf(provider);
  // The app's IDs, the keys and the member's code are the ones that go with that name.
  expectFails(
    {
      proof: { ...proofOf(provider), provider: named as Provider },
      appIds: [APPLE_APP, GOOGLE_APP],
      account: {
        code: codeOf(named as string, sub),
        signedInAtMs: SIGNED_IN,
      },
    },
    provider,
  );
});

// ACCOUNTS-57.1: the app

test.each<[unknown]>([
  ['com.example.other'],
  ['COM.TOMCHEN.SHAREDEXPENSETRACKER'],
  ['com.tomchen.sharedexpensetracker.dev'],
  [['com.tomchen.sharedexpensetracker']],
  [undefined],
])('[ACCOUNTS-57.1] fails for a token that is for %j', (aud) => {
  expectTokenFails({ claims: { aud } });
});

test('[ACCOUNTS-57.1] holds for either of two IDs of the app, and for none where it has none', () => {
  const two = [GOOGLE_APP_TOO, GOOGLE_APP];
  for (const aud of two) {
    const proof = proofOf('google', { claims: { aud } });
    expect(judged({ proof, appIds: two }, 'google')).toBe('holds');
  }
  expectFails({ appIds: [] }, 'google');
  expectFails(
    { proof: proofOf('google', { claims: { aud: undefined } }), appIds: [] },
    'google',
  );
});

// ACCOUNTS-58.1: the new phone's keys and its start

test.each<[string, Partial<typeof NEW_PHONE>]>([
  ['another device ID', { deviceId: '0f8fad5b-d9cb-469f-a165-70867728950e' }],
  ['another signing key', { signingKey: '6fd0e31e'.repeat(8) }],
  ['another box key', { boxKey: 'bc908a55'.repeat(8) }],
  ['a start one millisecond later', { startedAtMs: T + 1 }],
  [
    'the two public keys in the other order',
    { signingKey: NEW_PHONE.boxKey, boxKey: NEW_PHONE.signingKey },
  ],
])('[ACCOUNTS-58.1] fails when the token is shown with %s', (_, shown) => {
  expectFails({ proof: { ...proofOf(), ...shown } });
});

const NONCE = nonceOf(NEW_PHONE);

test.each<[string, unknown]>([
  ['in capitals', NONCE.toUpperCase()],
  ['without its last character', NONCE.slice(0, -1)],
  ['as a list', [NONCE]],
  ['null', null],
  ['missing', undefined],
])('[ACCOUNTS-58.1] fails when the nonce of the token is %s', (_, nonce) => {
  expectTokenFails({ claims: { nonce } });
});

test.each<[string, Record<string, unknown>]>([
  ['a device ID that is no UUID', { deviceId: 'phone-a' }],
  ['no device ID', { deviceId: undefined }],
  [
    'a signing key in capitals',
    { signingKey: NEW_PHONE.signingKey.toUpperCase() },
  ],
  ['a box key of 62 characters', { boxKey: NEW_PHONE.boxKey.slice(2) }],
  ['a start of -1', { startedAtMs: -1 }],
  ['a start of 1.5', { startedAtMs: 1.5 }],
  ['a start that is a text', { startedAtMs: String(T) }],
])(
  '[ACCOUNTS-58.1] fails for %s, whether the token has their hash or no nonce',
  (_, how) => {
    const shown = { ...NEW_PHONE, ...how } as typeof NEW_PHONE;
    for (const nonce of [nonceOf(shown), undefined]) {
      const claims = {
        nonce,
        // Issued at the start, as near as such a start lets it be.
        iat: Math.max(0, Math.trunc(Number(shown.startedAtMs) / SECOND)),
      };
      expectFails({
        proof: { ...proofOf('apple', { claims }), ...shown },
        account: { code: CASEYS_APPLE_CODE, signedInAtMs: 0 },
      });
    }
  },
);

// ACCOUNTS-59.1: a day from the start

test.each<[string, number, 'holds' | 'fails']>([
  ['a day before the start', -86_400, 'holds'],
  ['a day after the start', 86_400, 'holds'],
  ['a day and a second before the start', -86_401, 'fails'],
  ['a day and a second after the start', 86_401, 'fails'],
])('[ACCOUNTS-59.1] a token issued %s %s', (_, seconds, answer) => {
  const claims = { iat: T / SECOND + seconds };

  if (answer === 'fails') expectTokenFails({ claims });
  else expect(judgedToken({ claims })).toBe('holds');
});

test('[ACCOUNTS-59.1] fails when the token was issued a day and a millisecond before the start', () => {
  const phone = { ...NEW_PHONE, startedAtMs: T + 1 };
  const at = (iat: number) => ({
    ...proofOf('apple', { claims: { iat, nonce: nonceOf(phone) } }),
    ...phone,
  });

  expect(judged({ proof: at(T / SECOND - 86_399) })).toBe('holds');
  expectFails({ proof: at(T / SECOND - 86_400) });
});

test.each<[unknown]>([[undefined], ['1794983580'], [1794983580.5], [null]])(
  '[ACCOUNTS-59.1] fails when the token was issued at %j',
  (iat) => {
    expectTokenFails({ claims: { iat } });
  },
);

// ACCOUNTS-60.1: the member's account

test.each<[string, Input['account']]>([
  ['has no account unit', undefined],
  ['has signed out', null],
  [
    'is signed in to another account',
    { code: TAYLORS_APPLE_CODE, signedInAtMs: SIGNED_IN },
  ],
  [
    'has the code of another group',
    {
      code: codeOf('apple', CASEYS_APPLE, ANOTHER_GROUP),
      signedInAtMs: SIGNED_IN,
    },
  ],
  [
    'has the code of the same `sub` at the other provider',
    { code: codeOf('google', CASEYS_APPLE), signedInAtMs: SIGNED_IN },
  ],
])('[ACCOUNTS-60.1] fails when the member %s', (_, account) => {
  expectFails({ account });
});

test('[ACCOUNTS-60.1] fails when the token is of another person’s sign-in', () => {
  expectTokenFails({ claims: { sub: TAYLORS_APPLE } });
});

test.each<[string, unknown]>([
  ['missing', undefined],
  ['empty', ''],
  ['the number 1', 1],
  ['a list of the right one', [CASEYS_APPLE]],
  ['of 256 characters', '9'.repeat(256)],
  ['one with a space', '001234 0633'],
])('[ACCOUNTS-60.1] fails when the `sub` is %s', (_, sub) => {
  // The member's unit holds what such a value would be hashed to.
  expectFails({
    proof: proofOf('apple', { claims: { sub } }),
    account: { code: codeOf('apple', sub), signedInAtMs: SIGNED_IN },
  });
});

test('[ACCOUNTS-60.1] fails when the group ID gives no code', () => {
  const groupId = BRISBANE.toUpperCase();
  expectFails({
    groupId,
    account: {
      code: codeOf('apple', CASEYS_APPLE, groupId),
      signedInAtMs: SIGNED_IN,
    },
  });
});

// ACCOUNTS-61.1: later than the sign-in that the group knows

test.each<[string, number, 'holds' | 'fails']>([
  ['at the same time', T + MINUTE, 'fails'],
  ['a millisecond before it', T + MINUTE - 1, 'holds'],
  ['a millisecond after it', T + MINUTE + 1, 'fails'],
  ['a second before it', T + MINUTE - SECOND, 'holds'],
  ['an hour after the start', T + HOUR, 'fails'],
  ['at the largest time there is', 9007199254740991, 'fails'],
])(
  '[ACCOUNTS-61.1] with a sign-in of the member %s, the proof %3$s',
  (_, signedInAtMs, answer) => {
    const account = { code: CASEYS_APPLE_CODE, signedInAtMs };

    if (answer === 'fails') expectFails({ account });
    else expect(judged({ account })).toBe('holds');
  },
);

// ACCOUNTS-62.1: what plays no part

test.each<[string, unknown]>([
  ['0', 0],
  ['a second before the token was issued', (T + MINUTE) / SECOND - 1],
  ['a text', 'soon'],
  ['null', null],
  ['missing', undefined],
])('[ACCOUNTS-62.1] holds when `exp` is %s', (_, exp) => {
  expect(judgedToken({ claims: { exp } })).toBe('holds');
});

test('[ACCOUNTS-62.1] holds for a token that says no more than the check needs, and for one that says more', () => {
  const { iss, aud, iat, sub, nonce } = claimsOf('google');
  const least = proofOf('google', {
    headerBytes: JSON.stringify({ alg: 'RS256', kid: KID.google }),
    claimsBytes: JSON.stringify({ iss, aud, iat, sub, nonce }),
  });
  const most = proofOf('google', {
    header: { typ: 'at+jwt', nobodyKnows: 1 },
    claims: {
      azp: GOOGLE_APP_TOO,
      email: 'casey@example.com',
      email_verified: false,
      nobodyKnows: { nonce: null },
    },
  });

  expect(judged({ proof: least }, 'google')).toBe('holds');
  expect(judged({ proof: most }, 'google')).toBe('holds');
});

test.each<[string, (key: ReturnType<typeof strangersKey>) => object]>([
  ['as `jwk`', ({ listed }) => ({ jwk: listed })],
  // A list of certificates: what stands in it is not looked at.
  ['as `x5c`', ({ listed }) => ({ x5c: [String(listed.n)] })],
  ['at `jku`', () => ({ jku: 'https://keys.example.test/list' })],
  ['at `x5u`', () => ({ x5u: 'https://keys.example.test/list' })],
])(
  '[ACCOUNTS-62.1] fails when somebody else signed the token, whose key the header has %s',
  (_, brings) => {
    const key = strangersKey(KID.apple);
    const proof = proofOf('apple', {
      header: brings(key) as Record<string, unknown>,
      key,
    });

    // The provider's own key would do, with that same header.
    expect(
      judgedToken({ header: brings(key) as Record<string, unknown> }),
    ).toBe('holds');
    expect(judged({ proof })).toBe('fails');
  },
);

// ACCOUNTS-63.1: the signature

test('[ACCOUNTS-63.1] fails when one bit of the signature is changed', () => {
  const signature = signatureOf(TOKEN);
  for (const at of [0, 100, 255]) {
    const damaged = signature.map((byte, index) =>
      index === at ? byte ^ 1 : byte,
    );
    expect(judgedAs(withSignature(TOKEN, damaged))).toBe('fails');
  }
  expect(judgedAs(withSignature(TOKEN, signature))).toBe('holds');
});

test('[ACCOUNTS-63.1] fails when the claims are not the ones that were signed', () => {
  const another = tokenOf('apple', { claims: { exp: 0 } });
  expect(judgedAs(another)).toBe('holds');

  // Two right tokens, with their signatures exchanged.
  expect(judgedAs(withSignature(another, signatureOf(TOKEN)))).toBe('fails');
  expect(judgedAs(withSignature(TOKEN, signatureOf(another)))).toBe('fails');
});

test('[ACCOUNTS-63.1] fails when another key than the one it names signed the token', () => {
  expect(judgedToken({ key: strangersKey(KID.apple) })).toBe('fails');
  // Listed, but under another key ID.
  expect(judgedToken({ key: otherKey() })).toBe('fails');
  expect(
    judgedToken({ key: otherKey(), header: { kid: OTHER_KID.apple } }),
  ).toBe('holds');
});

test.each([0, 255, 513])(
  '[ACCOUNTS-63.1] fails when the signature has %i bytes, whatever keys the phone has',
  (length) => {
    const signature = Uint8Array.from(
      { length },
      (_, index) => signatureOf(TOKEN)[index % 256],
    );
    const proof = { ...proofOf(), token: withSignature(TOKEN, signature) };

    expectFails({ proof });
    expect(judged({ proof, keys: [otherKey().listed] })).toBe('fails');
  },
);

test('[ACCOUNTS-63.1] fails when a key of 1024 bits signed the token, though it is listed', () => {
  const key = keyPair('small', 'small10241', 'apple', { bits: 1024 });
  expectFails({
    proof: proofOf('apple', { header: { kid: key.kid }, key }),
    keys: [...listedKeys(), key.listed],
  });
});

// ACCOUNTS-64.1: what the phone cannot tell yet

test.each<[string, Input['keys']]>([
  ['has no key list', undefined],
  ['has an empty one', []],
  ['has one without the key', [otherKey().listed]],
])('[ACCOUNTS-64.1] cannot tell yet while the phone %s', (_, keys) => {
  expect(judged()).toBe('holds');
  expect(judged({ keys })).toBe('unknown');
});

test.each(['ABCDE12345', '__proto__', 'constructor'])(
  '[ACCOUNTS-64.1] cannot tell yet when nobody lists the key ID %s',
  (kid) => {
    const headerBytes = JSON.stringify({ alg: 'RS256', kid });
    expect(judgedToken({ headerBytes })).toBe('unknown');
  },
);

test('[ACCOUNTS-64.1] cannot tell yet of a signature of 512 bytes without the key', () => {
  const signature = Uint8Array.from({ length: 512 }, () => 1);
  const proof = { ...proofOf(), token: withSignature(TOKEN, signature) };

  expect(judged({ proof, keys: undefined })).toBe('unknown');
});

test.each<[string, Record<string, unknown>]>([
  ['is of another kind', { kty: 'EC' }],
  ['is of no kind', { kty: undefined }],
  ['is not for signatures', { use: 'enc' }],
  ['is for another algorithm', { alg: 'RS512' }],
  ['has no modulus', { n: undefined }],
])(
  '[ACCOUNTS-64.1] cannot tell yet when the listed key that signed the token %s',
  (_, listed) => {
    const keys = [otherKey().listed, { ...signingKey().listed, ...listed }];

    expect(judged()).toBe('holds');
    expect(judged({ keys })).toBe('unknown');
  },
);

test('[ACCOUNTS-64.1] cannot tell yet when the listed key that signed the token has the exponent 3', () => {
  const key = keyPair('three', 'three20481', 'apple', { exponent: 3 });
  const proof = proofOf('apple', { header: { kid: key.kid }, key });

  expect(judged({ proof, keys: [...listedKeys(), key.listed] })).toBe(
    'unknown',
  );
});

/** A modulus of so many bits, as a key list would write it. */
const modulusOf = (bits: number) =>
  base64url(Uint8Array.from({ length: bits / 8 }, () => 0xff));

test.each([1024, 8192])(
  '[ACCOUNTS-64.1] cannot tell yet when the key ID is that of a key of %i bits',
  (bits) => {
    const listed = { ...signingKey().listed, n: modulusOf(bits) };

    expect(judged({ keys: [otherKey().listed, listed] })).toBe('unknown');
  },
);

test('[ACCOUNTS-64.1] holds for a listed key that says less, whatever else is in the list', () => {
  const { kty, kid, n, e } = signingKey().listed;
  const nameless = { ...otherKey().listed };
  delete nameless.kid;

  expect(
    judged({
      keys: [
        null,
        'key',
        {},
        nameless,
        { ...nameless, kid: 7 },
        { kty, kid, n, e },
      ],
    }),
  ).toBe('holds');
});

test.each<[string, Record<string, unknown>]>([
  ['another key', { n: otherKey().listed.n }],
  ['a key of 1024 bits', { n: modulusOf(1024) }],
])(
  '[ACCOUNTS-64.1] holds when the key ID is listed twice, once for %s, in either order',
  (_, listed) => {
    const right = signingKey().listed;
    const other = { ...right, ...listed };

    expect(judged({ keys: [right, other] })).toBe('holds');
    expect(judged({ keys: [other, right] })).toBe('holds');
  },
);

test('[ACCOUNTS-64.1] fails without a key list when something else speaks against the proof', () => {
  const wrong: Record<string, Partial<Input>> = {
    'a fourth part': { proof: { ...proofOf(), token: `${TOKEN}.${CLAIMS}` } },
    'another algorithm': {
      proof: proofOf('apple', { header: { alg: 'HS256' } }),
    },
    'another issuer': {
      proof: proofOf('apple', { claims: { iss: 'accounts.google.com' } }),
    },
    'another app': { proof: proofOf('apple', { claims: { aud: GOOGLE_APP } }) },
    'another phone': { proof: { ...proofOf(), boxKey: NEW_PHONE.signingKey } },
    'a day and a second': {
      proof: proofOf('apple', { claims: { iat: T / SECOND + 86_401 } }),
    },
    'nobody signed in': { account: null },
    'another person': {
      proof: proofOf('apple', { claims: { sub: TAYLORS_APPLE } }),
    },
    'a later sign-in': {
      account: { code: CASEYS_APPLE_CODE, signedInAtMs: T + HOUR },
    },
  };
  const answers = Object.entries(wrong).map(([name, changes]) => [
    name,
    judged({ ...changes, keys: undefined }),
  ]);

  expect(judged({ keys: undefined })).toBe('unknown');
  expect(Object.fromEntries(answers)).toEqual(
    Object.fromEntries(Object.keys(wrong).map((name) => [name, 'fails'])),
  );
});
