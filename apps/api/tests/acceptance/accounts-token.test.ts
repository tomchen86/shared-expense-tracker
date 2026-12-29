import { constants, createHmac, createPublicKey, sign } from 'node:crypto';
import appConfig from '../../../mobile/app.json';
import {
  APPLE_APP,
  CASEYS_APPLE,
  CASEYS_GOOGLE,
  DAY,
  DONE,
  ELSEWHERE_URL,
  GOOGLE_APP,
  GOOGLE_APP_TOO,
  HOUR,
  LINKED_TO_NONE,
  MINUTE,
  SECOND,
  TAYLORS_APPLE,
  TAYLORS_GOOGLE,
  accountPhone,
  answersWith,
  ask,
  base64url,
  bodyOf,
  certificateOf,
  claimsOf,
  headerOf,
  leavingEverythingAsItWas,
  linkedTo,
  nonceOf,
  outsideRequests,
  phoneOfTheVector,
  refusedFor,
  sendAs,
  serverWithGoogle,
  signIn,
  signInOf,
  signInWith,
  signInWithToken,
  signedToken,
  signingKey,
  strangersKey,
  timesAsked,
  tokenOf,
  useAccountsApi,
  type AccountPhone,
  type SignInInput,
  type SigningKey,
} from './accounts-api';
import {
  CASEY,
  TAYLOR,
  newPhone,
  now,
  send,
  setTime,
  signedBy,
} from './sharing-api';

// Which sign-ins the API takes (ADR-0101). Each token below is right but for the one thing
// its test names, and where something else would give it away, such as a signature over
// other words, the test signs what it wrote. So a refusal shows that this one thing was
// looked at.

useAccountsApi();

/**
 * Checks that each of these sign-ins is refused for its token and leaves nothing behind,
 * then that a right one of the same phone is taken: nothing else was wrong with them.
 */
async function expectEachRefused(
  phone: AccountPhone,
  tokens: [string, string][],
) {
  await leavingEverythingAsItWas(async () => {
    for (const [what, token] of tokens) {
      const answer = await signInWithToken(phone, token);
      expect([what, answer]).toEqual([what, refusedFor('token')]);
    }
  });
  expect(await signIn(phone)).toEqual(DONE);
}

/** The tokens that are right for `phone` but for these claims. */
const withClaims = (
  phone: AccountPhone,
  claims: [string, Record<string, unknown>][],
) =>
  claims.map(([what, changed]): [string, string] => [
    what,
    tokenOf(phone, { claims: changed }),
  ]);

/** The header and the claims of the right token for `phone`, as they are sent. */
const partsOf = (phone: AccountPhone, input: SignInInput = {}) => ({
  header: base64url(JSON.stringify(headerOf(input))),
  claims: base64url(JSON.stringify(claimsOf(phone, input))),
});

describe('ACCOUNTS-10.1', () => {
  /** `part` with bits set in its last character that belong to no byte. */
  function withSpareBits(part: string): string {
    const digits =
      'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const last = digits.indexOf(part.at(-1)!);
    const written = part.slice(0, -1) + digits[last + 1];
    // The same bytes to a reader that does not look at those bits.
    expect(Buffer.from(written, 'base64url')).toEqual(
      Buffer.from(part, 'base64url'),
    );
    expect(written).not.toBe(part);
    return written;
  }

  /** `value` as JSON whose length leaves a rest, so that base64url has bits to spare. */
  const written = (value: Record<string, unknown>) => {
    let text = JSON.stringify(value);
    while (Buffer.byteLength(text) % 3 === 0) text = ` ${text}`;
    return base64url(text);
  };

  test('[ACCOUNTS-10.1] a token that is not three parts, or not exactly them, is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const token = tokenOf(taylor);
    const [header, claims, signature] = token.split('.');
    await expectEachRefused(taylor, [
      ['empty', ''],
      ['a word', 'token'],
      ['two parts', `${header}.${claims}`],
      ['four parts', `${token}.${signature}`],
      ['a fourth part that is empty', `${token}.`],
      ['no header', `.${claims}.${signature}`],
      ['a space before', ` ${token}`],
      ['a space behind', `${token} `],
      ['a line break behind', `${token}\n`],
      ['a line break inside', `${header}.${claims}.\n${signature}`],
      ['Bearer before', `Bearer ${token}`],
    ]);
  });

  test('[ACCOUNTS-10.1] a part that base64url would write another way is refused, though the key signed it so', async () => {
    const taylor = await accountPhone(TAYLOR);
    const key = signingKey();
    const header = written(headerOf());
    const claims = written(claimsOf(taylor));
    const padded = (part: string) =>
      part.padEnd(Math.ceil(part.length / 4) * 4, '=');
    const right = signedToken(header, claims, key);
    const signature = right.split('.')[2]!;
    // A token whose signature has one of the two characters that base64 writes another
    // way: a claim that the API passes over changes until it does.
    let dashed = right;
    for (let round = 0; !/[-_][^.]*$/.test(dashed); round += 1) {
      dashed = tokenOf(taylor, { claims: { c_hash: `${round}` } });
    }
    await expectEachRefused(taylor, [
      ['padding in the header', signedToken(padded(header), claims, key)],
      ['padding in the claims', signedToken(header, padded(claims), key)],
      ['padding in the signature', padded(right)],
      [
        'spare bits in the header',
        signedToken(withSpareBits(header), claims, key),
      ],
      [
        'spare bits in the claims',
        signedToken(header, withSpareBits(claims), key),
      ],
      [
        'spare bits in the signature',
        `${header}.${claims}.${withSpareBits(signature)}`,
      ],
      [
        'the characters of base64',
        dashed.replace(/[^.]*$/, (written) =>
          written.replaceAll('-', '+').replaceAll('_', '/'),
        ),
      ],
      [
        'a space in the claims',
        signedToken(header, `${claims.slice(0, 8)} ${claims.slice(8)}`, key),
      ],
    ]);
  });

  test('[ACCOUNTS-10.1] a header or claims that are no JSON object are refused, though the key signed them', async () => {
    const taylor = await accountPhone(TAYLOR);
    const key = signingKey();
    const { header, claims } = partsOf(taylor);
    const contents: [string, string | Uint8Array][] = [
      ['null', 'null'],
      ['a list', '[]'],
      ['a text', '"text"'],
      ['half an object', '{'],
      ['nothing', ''],
      ['bytes that are not UTF-8', Buffer.from('{"alg":"\xff"}', 'latin1')],
    ];
    // The right claims in Latin-1: the name in them is then not UTF-8.
    contents.push([
      'the right claims in Latin-1',
      Buffer.from(JSON.stringify(claimsOf(taylor)), 'latin1'),
    ]);
    await expectEachRefused(taylor, [
      ...contents.map(([what, content]): [string, string] => [
        `the header is ${what}`,
        signedToken(base64url(content), claims, key),
      ]),
      ...contents.map(([what, content]): [string, string] => [
        `the claims are ${what}`,
        signedToken(header, base64url(content), key),
      ]),
    ]);
  });

  test('[ACCOUNTS-10.1] a token with another algorithm than RS256 is refused, signed as it says', async () => {
    const taylor = await accountPhone(TAYLOR);
    const { privateKey, listed } = signingKey();
    const publicKey = createPublicKey(privateKey);
    const nothing = () => new Uint8Array(0);
    const hmac = (secret: string | Buffer) => (content: string) =>
      createHmac('sha256', secret).update(content, 'latin1').digest();
    const other = (alg: unknown, how?: SignInInput['how']) =>
      tokenOf(taylor, { header: { alg }, how });
    await expectEachRefused(taylor, [
      ['none, with no signature', other('none', nothing)],
      ['None, with no signature', other('None', nothing)],
      ['none, signed all the same', other('none')],
      [
        'HS256 with the public key as PEM',
        other(
          'HS256',
          hmac(publicKey.export({ type: 'spki', format: 'pem' }) as string),
        ),
      ],
      [
        'HS256 with the public key as DER',
        other(
          'HS256',
          hmac(publicKey.export({ type: 'spki', format: 'der' }) as Buffer),
        ),
      ],
      [
        'HS256 with the modulus',
        other('HS256', hmac(Buffer.from(listed.n as string, 'base64url'))),
      ],
      [
        'RS512',
        other('RS512', (content) =>
          sign('sha512', Buffer.from(content), privateKey),
        ),
      ],
      [
        'PS256',
        other('PS256', (content) =>
          sign('sha256', Buffer.from(content), {
            key: privateKey,
            padding: constants.RSA_PKCS1_PSS_PADDING,
            saltLength: 32,
          }),
        ),
      ],
      ['rs256', other('rs256')],
      ['a list', other(['RS256'])],
      ['none said', other(undefined)],
    ]);
  });

  test('[ACCOUNTS-10.1] a header with no key ID, or with crit, is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const headers: [string, Record<string, unknown>][] = [
      ['no kid', { kid: undefined }],
      ['an empty kid', { kid: '' }],
      ['a number as kid', { kid: 1 }],
      ['a list as kid', { kid: [signingKey().kid] }],
      ['crit that names a claim', { crit: ['exp'] }],
      ['crit that names nothing', { crit: [] }],
    ];
    await expectEachRefused(
      taylor,
      headers.map(([what, header]) => [what, tokenOf(taylor, { header })]),
    );
  });
});

describe('ACCOUNTS-11.1', () => {
  test('[ACCOUNTS-11.1] a sign-in with Apple whose token has another issuer is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['Google', { iss: 'https://accounts.google.com' }],
        ['a slash behind', { iss: 'https://appleid.apple.com/' }],
        ['no scheme', { iss: 'appleid.apple.com' }],
        ['another scheme', { iss: 'http://appleid.apple.com' }],
        ['a list', { iss: ['https://appleid.apple.com'] }],
        ['none', { iss: undefined }],
      ]),
    );
  });

  test('[ACCOUNTS-11.1] a sign-in with Google whose token has another issuer is refused', async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    for (const iss of [
      'https://appleid.apple.com',
      'https://accounts.google.com/',
      'http://accounts.google.com',
      undefined,
    ]) {
      const answer = await signIn(
        taylor,
        { provider: 'google', claims: { iss } },
        google,
      );
      expect([iss, answer]).toEqual([iss, refusedFor('token')]);
    }
    expect(await signIn(taylor, { provider: 'google' }, google)).toEqual(DONE);
  });

  test("[ACCOUNTS-11.1] a right token of one provider is refused under the other's name", async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const apples = bodyOf(taylor, tokenOf(taylor));
    const googles = bodyOf(taylor, tokenOf(taylor, { provider: 'google' }), {
      provider: 'google',
    });
    for (const body of [
      { ...apples, provider: 'google' },
      { ...googles, provider: 'apple' },
    ]) {
      expect(await sendAs(taylor, signInWith(body), google)).toEqual(
        refusedFor('token'),
      );
    }
    for (const body of [apples, googles]) {
      expect(await sendAs(taylor, signInWith(body), google)).toEqual(DONE);
    }
  });
});

describe('ACCOUNTS-12.1', () => {
  test('[ACCOUNTS-12.1] a token that Apple issued for another app is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['another app', { aud: 'com.example.other' }],
        ['capitals', { aud: APPLE_APP.toUpperCase() }],
        ['more behind it', { aud: `${APPLE_APP}.dev` }],
        ['a part of it', { aud: 'com.tomchen' }],
        ["the app's ID at Google", { aud: GOOGLE_APP }],
        ['a list', { aud: [APPLE_APP] }],
        ['none', { aud: undefined }],
      ]),
    );
  });

  test("[ACCOUNTS-12.1] the app's ID at Apple is the bundle ID it is built with", () => {
    expect(appConfig.expo.ios.bundleIdentifier).toBe(APPLE_APP);
  });

  test('[ACCOUNTS-12.1] a token that Google issued for another app is refused by an API that has an ID there', async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const aud = '123456789012-other.apps.googleusercontent.com';
    for (const claims of [
      { aud },
      // This app asked for it, on behalf of the other one.
      { aud, azp: GOOGLE_APP },
      { aud: APPLE_APP },
      { aud: [GOOGLE_APP] },
      { aud: undefined },
    ]) {
      const answer = await signIn(
        taylor,
        { provider: 'google', claims },
        google,
      );
      expect([claims, answer]).toEqual([claims, refusedFor('token')]);
    }
    expect(await signIn(taylor, { provider: 'google' }, google)).toEqual(DONE);
  });

  test('[ACCOUNTS-12.1] an API that has more than one ID at Google takes a token for each', async () => {
    const google = await serverWithGoogle();
    for (const [aud, sub] of [
      [GOOGLE_APP, TAYLORS_GOOGLE],
      [GOOGLE_APP_TOO, CASEYS_GOOGLE],
    ]) {
      const answer = await signIn(
        await accountPhone(),
        { provider: 'google', sub, claims: { aud } },
        google,
      );
      expect([aud, answer]).toEqual([aud, DONE]);
    }
  });

  test('[ACCOUNTS-12.1] every sign-in with Google is refused while the app has no ID there, and Google is not asked', async () => {
    const taylor = await accountPhone(TAYLOR);
    await leavingEverythingAsItWas(async () => {
      for (const aud of [GOOGLE_APP, APPLE_APP, '', null, undefined]) {
        const answer = await signIn(taylor, {
          provider: 'google',
          claims: { aud },
        });
        expect([aud, answer]).toEqual([aud, refusedFor('token')]);
      }
    });
    expect(timesAsked('google')).toBe(0);
  });
});

describe('ACCOUNTS-13.1', () => {
  test("[ACCOUNTS-13.1] a token is good until the millisecond before it expires, by the API's time", async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const request = signInOf(taylor, {
      claims: { exp: (T + HOUR) / SECOND },
    });
    setTime(T + HOUR - 1);
    expect(await sendAs(taylor, request)).toEqual(DONE);
    setTime(T + HOUR);
    expect(
      await leavingEverythingAsItWas(() => sendAs(taylor, request)),
    ).toEqual(refusedFor('token'));
  });

  test('[ACCOUNTS-13.1] a token with no time at which it expires is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const exp = (now() + DAY) / SECOND;
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['none', { exp: undefined }],
        ['a text', { exp: `${exp}` }],
        ['a fraction', { exp: exp + 0.5 }],
        ['null', { exp: null }],
        ['a list', { exp: [exp] }],
        ['true', { exp: true }],
      ]),
    );
  });
});

describe('ACCOUNTS-14.1', () => {
  test('[ACCOUNTS-14.1] [ACCOUNTS-1.1] the phone of the fixed values signs in with the fixed nonce', async () => {
    const start = 1794983520000;
    const taylor = await phoneOfTheVector();
    const token = tokenOf(taylor, {
      startedAtMs: start,
      claims: {
        nonce:
          '81e3c577a2496b11b2e198a3db56838a1cf72e9120b9366412c471397db469f5',
        exp: (now() + DAY) / SECOND,
      },
    });
    expect(
      await signInWithToken(taylor, token, { startedAtMs: start }),
    ).toEqual(DONE);
    expect(await ask(taylor)).toEqual(linkedTo('apple', start));
  });

  test('[ACCOUNTS-14.1] a token bound to another phone, another key or another start is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const other = await accountPhone();
    const bound = (changed: Partial<AccountPhone>, startedAtMs = now()) => ({
      nonce: nonceOf({ ...taylor, ...changed }, startedAtMs),
    });
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['another device ID', bound({ deviceId: CASEY })],
        ['another signing key', bound({ publicKey: other.publicKey })],
        ['another box key', bound({ boxKey: other.boxKey })],
        [
          'the two keys in the other order',
          bound({ publicKey: taylor.boxKey, boxKey: taylor.publicKey }),
        ],
        ['a start a millisecond later', bound({}, now() + 1)],
        ['a start a millisecond earlier', bound({}, now() - 1)],
      ]),
    );
  });

  test('[ACCOUNTS-14.1] a sign-in that names another box key or another start than its token is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const other = await accountPhone();
    const right = bodyOf(taylor, tokenOf(taylor));
    await leavingEverythingAsItWas(async () => {
      for (const changed of [
        { boxKey: other.boxKey },
        { startedAtMs: now() + 1 },
      ]) {
        expect(
          await sendAs(taylor, signInWith({ ...right, ...changed })),
        ).toEqual(refusedFor('token'));
      }
    });
    expect(await sendAs(taylor, signInWith(right))).toEqual(DONE);
  });

  test('[ACCOUNTS-14.1] a phone that sends on the sign-in of another is refused, and the other is taken', async () => {
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    const request = signInOf(taylor);
    expect(
      await leavingEverythingAsItWas(() => sendAs(casey, request)),
    ).toEqual(refusedFor('token'));
    expect(await sendAs(taylor, request)).toEqual(DONE);
    expect(await ask(casey)).toEqual(LINKED_TO_NONE);
  });

  test('[ACCOUNTS-14.1] a nonce that is not written as it should be is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const nonce = nonceOf(taylor, now());
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['capitals', { nonce: nonce.toUpperCase() }],
        ['its last character missing', { nonce: nonce.slice(0, -1) }],
        ['one character more', { nonce: `${nonce}0` }],
        ['a list', { nonce: [nonce] }],
        ['null', { nonce: null }],
        ['empty', { nonce: '' }],
        ['none', { nonce: undefined }],
      ]),
    );
  });
});

describe('ACCOUNTS-15.1', () => {
  const lasting = () => ({ exp: (now() + 2 * DAY + HOUR) / SECOND });

  test("[ACCOUNTS-15.1] a token issued a day before or after the start is taken, whatever the API's time is", async () => {
    for (const issuedAtMs of [now() - DAY, now() + DAY]) {
      const phone = await accountPhone();
      const sub = `${issuedAtMs}`;
      expect(
        await signIn(phone, { sub, issuedAtMs, claims: lasting() }),
      ).toEqual(DONE);
      expect(await ask(phone)).toEqual(linkedTo('apple', issuedAtMs));
    }
    // The phone began long ago, and so did its token.
    const phone = await accountPhone();
    const startedAtMs = now() - 40 * DAY;
    expect(await signIn(phone, { startedAtMs, claims: lasting() })).toEqual(
      DONE,
    );
  });

  test('[ACCOUNTS-15.1] a token issued a day and a second before or after the start is refused', async () => {
    for (const issuedAtMs of [now() - DAY - SECOND, now() + DAY + SECOND]) {
      const phone = await accountPhone();
      const sub = `${issuedAtMs}`;
      expect(
        await leavingEverythingAsItWas(() =>
          signIn(phone, { sub, issuedAtMs, claims: lasting() }),
        ),
      ).toEqual(refusedFor('token'));
      // The start alone makes the difference.
      const startedAtMs = issuedAtMs;
      expect(
        await signIn(phone, { sub, startedAtMs, claims: lasting() }),
      ).toEqual(DONE);
    }
  });

  test('[ACCOUNTS-15.1] a token issued a day and a millisecond before the start is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const startedAtMs = now() + 1;
    expect(
      await signIn(taylor, {
        startedAtMs,
        issuedAtMs: now() - DAY,
        claims: lasting(),
      }),
    ).toEqual(refusedFor('token'));
  });

  test('[ACCOUNTS-15.1] a token with no time at which it was issued is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const iat = now() / SECOND;
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['none', { iat: undefined }],
        ['a text', { iat: `${iat}` }],
        ['a fraction', { iat: iat + 0.5 }],
        ['null', { iat: null }],
        ['a list', { iat: [iat] }],
      ]),
    );
  });
});

describe('ACCOUNTS-16.1', () => {
  test('[ACCOUNTS-16.1] an ID of 255 characters is taken, and one of 256 refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    const longest = `~${'a'.repeat(253)}!`;
    expect(await signIn(taylor, { sub: longest })).toEqual(DONE);
    expect(await ask(taylor)).toEqual(linkedTo('apple', now()));
    expect(await signIn(casey, { sub: `${longest}!` })).toEqual(
      refusedFor('token'),
    );
  });

  test('[ACCOUNTS-16.1] a token that names no person is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    await expectEachRefused(
      taylor,
      withClaims(taylor, [
        ['none', { sub: undefined }],
        ['empty', { sub: '' }],
        ['a number', { sub: 1 }],
        ['a list', { sub: [TAYLORS_APPLE] }],
        ['null', { sub: null }],
        ['a space', { sub: '001234 0632' }],
        ['a line break behind it', { sub: `${TAYLORS_APPLE}\n` }],
        ['a NUL', { sub: '001234\u00000632' }],
        ['a letter that is not ASCII', { sub: '001234é0632' }],
      ]),
    );
  });
});

describe('ACCOUNTS-29.1', () => {
  test('[ACCOUNTS-29.1] a token that says no more than the API needs is taken', async () => {
    const taylor = await accountPhone(TAYLOR);
    const needed = ['iss', 'aud', 'exp', 'iat', 'sub', 'nonce'];
    const others = Object.keys(claimsOf(taylor)).filter(
      (claim) => !needed.includes(claim),
    );
    expect(others).toContain('email');
    const claims = Object.fromEntries(others.map((name) => [name, undefined]));
    expect(await signIn(taylor, { claims })).toEqual(DONE);
  });

  test('[ACCOUNTS-29.1] a token that says more than the API knows is taken', async () => {
    const taylor = await accountPhone(TAYLOR);
    expect(
      await signIn(taylor, {
        header: { typ: 'JWT', cty: 'anything' },
        claims: {
          azp: 'com.example.other',
          email_verified: 'false',
          transfer_sub: CASEYS_APPLE,
          something: { new: [1, null] },
        },
      }),
    ).toEqual(DONE);
  });

  test('[ACCOUNTS-29.1] a key or an address of keys in the header is never used, under a key ID that is listed or not', async () => {
    const taylor = await accountPhone(TAYLOR);
    for (const kid of [signingKey().kid, 'ABCDE12345']) {
      const key = strangersKey(kid);
      const headers: Record<string, unknown>[] = [
        { jwk: key.listed },
        { jku: ELSEWHERE_URL },
        { x5c: [certificateOf(key)] },
        { x5u: ELSEWHERE_URL },
      ];
      await leavingEverythingAsItWas(async () => {
        for (const header of headers) {
          const what = [kid, ...Object.keys(header)];
          const answer = await signIn(taylor, { key, header });
          expect([what, answer]).toEqual([what, refusedFor('token')]);
          // So that the API may ask for the key again.
          setTime(now() + 2 * MINUTE);
        }
      });
    }
    expect(await signIn(taylor)).toEqual(DONE);
    expect(outsideRequests().map(({ url }) => url)).not.toContain(
      ELSEWHERE_URL,
    );
  });
});

describe('ACCOUNTS-17.1', () => {
  test('[ACCOUNTS-17.1] a token is checked as it was sent, however its JSON is written', async () => {
    const taylor = await accountPhone(TAYLOR);
    const spread = (value: Record<string, unknown>) =>
      JSON.stringify(value, null, 2)
        .replaceAll('\n', '\r\n')
        .replaceAll('/', '\\/');
    const [header, claims] = [spread(headerOf()), spread(claimsOf(taylor))];
    expect(claims).toContain('https:\\/\\/appleid.apple.com');
    const token = signedToken(
      base64url(header),
      base64url(claims),
      signingKey(),
    );
    expect(await signInWithToken(taylor, token)).toEqual(DONE);
  });

  test('[ACCOUNTS-17.1] a token whose signature or claims were changed is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const [header, claims, signature] = tokenOf(taylor).split('.');
    const changed = Buffer.from(signature!, 'base64url');
    changed[100]! ^= 1;
    const others = tokenOf(taylor, { sub: CASEYS_APPLE }).split('.');
    await expectEachRefused(taylor, [
      ['a bit of the signature', `${header}.${claims}.${base64url(changed)}`],
      ["another account's claims", `${header}.${others[1]}.${signature}`],
      ["another token's signature", `${header}.${claims}.${others[2]}`],
      ['no signature', `${header}.${claims}.`],
      ['a short signature', `${header}.${claims}.AAAA`],
    ]);
  });

  test("[ACCOUNTS-17.1] a token that somebody else's key signed is refused, under any key ID", async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const strangers = strangersKey(signingKey('apple').kid);
    expect(await signIn(taylor, { key: strangers }, google)).toEqual(
      refusedFor('token'),
    );
    // Google's own key, which this API has as well, signs for Google alone.
    expect(
      await signIn(
        taylor,
        { provider: 'google', key: signingKey('google') },
        google,
      ),
    ).toEqual(DONE);
    setTime(now() + 2 * MINUTE);
    expect(await signIn(taylor, { key: signingKey('google') }, google)).toEqual(
      refusedFor('token'),
    );
    expect(await signIn(taylor, {}, google)).toEqual(DONE);
  });

  test('[ACCOUNTS-17.1] a token whose key ID the provider does not list is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const right = signingKey();
    for (const kid of ['ABCDE12345', '__proto__', 'constructor']) {
      const asked = timesAsked();
      const key: SigningKey = { ...right, kid };
      const answer = await signIn(taylor, { key });
      expect([kid, answer]).toEqual([kid, refusedFor('token')]);
      // It was the list of just now that did not have the key.
      expect(timesAsked()).toBe(asked + 1);
      setTime(now() + 2 * MINUTE);
    }
    expect(await signIn(taylor)).toEqual(DONE);
  });
});

describe('ACCOUNTS-18.1', () => {
  test('[ACCOUNTS-18.1] a sign-in whose body is not exactly its four fields is refused', async () => {
    const taylor = await accountPhone(TAYLOR);
    const right = bodyOf(taylor, tokenOf(taylor));
    const without = (field: string) =>
      Object.fromEntries(
        Object.entries(right).filter(([name]) => name !== field),
      );
    const bodies: [string, unknown][] = [
      ['empty', ''],
      ['not JSON', '{'],
      ['null', null],
      ['a list', [right]],
      ['no provider', without('provider')],
      ['no token', without('token')],
      ['no box key', without('boxKey')],
      ['no start', without('startedAtMs')],
      ['a fifth field', { ...right, nobodyKnows: true }],
      ['Apple', { ...right, provider: 'Apple' }],
      ['facebook', { ...right, provider: 'facebook' }],
      ['a provider every object has', { ...right, provider: 'toString' }],
      ['a token that is a number', { ...right, token: 1 }],
      ['a token that is null', { ...right, token: null }],
      ['a box key in capitals', { ...right, boxKey: 'AB'.repeat(32) }],
      ['a short box key', { ...right, boxKey: taylor.boxKey.slice(1) }],
      ['a long box key', { ...right, boxKey: `${taylor.boxKey}00` }],
      ['a start of -1', { ...right, startedAtMs: -1 }],
      ['a start of 1.5', { ...right, startedAtMs: 1.5 }],
      ['a start as text', { ...right, startedAtMs: `${now()}` }],
      ['a start too large', { ...right, startedAtMs: 9007199254740992 }],
    ];
    await leavingEverythingAsItWas(async () => {
      for (const [what, body] of bodies) {
        const answer = await sendAs(taylor, signInWith(body));
        expect([what, answer]).toEqual([what, refusedFor('request')]);
      }
    });
    expect(await sendAs(taylor, signInWith(right))).toEqual(DONE);
  });

  test('[ACCOUNTS-18.1] a query, or a body with a sign-out, is refused, and the phone stays linked', async () => {
    const taylor = await accountPhone(TAYLOR);
    const right = bodyOf(taylor, tokenOf(taylor));
    expect(await sendAs(taylor, signInWith(right))).toEqual(DONE);
    await leavingEverythingAsItWas(async () => {
      for (const request of [
        signInWith(right, '?x=1'),
        { method: 'DELETE', path: '/account?all=1' },
        { method: 'DELETE', path: '/account', body: '{}' },
        { path: '/account?of=me' },
      ]) {
        expect([request.path, await sendAs(taylor, request)]).toEqual([
          request.path,
          refusedFor('request'),
        ]);
      }
    });
    expect(await ask(taylor)).toEqual(linkedTo('apple', now()));
  });
});

describe('ACCOUNTS-19.1', () => {
  test('[ACCOUNTS-19.1] a sign-in that is not signed, or by a phone that is not registered, is refused before all else', async () => {
    const taylor = await accountPhone(TAYLOR);
    const stranger = { ...newPhone(), boxKey: taylor.boxKey };
    for (const request of [
      { ...signedBy(taylor, signInOf(taylor)), headers: {} },
      signedBy(stranger, signInOf(stranger)),
    ]) {
      expect(await send(request)).toEqual({
        status: 401,
        body: { error: 'signature' },
      });
    }
    expect(outsideRequests()).toEqual([]);
    expect(await signIn(taylor)).toEqual(DONE);
  });

  test('[ACCOUNTS-19.1] a token that is wrong in itself is refused at once, and the provider is not asked', async () => {
    const taylor = await accountPhone(TAYLOR);
    const right = tokenOf(taylor);
    answersWith('apple', () => 'hang');
    const tokens: [string, string][] = [
      ['its form', `${right}.`],
      ['alg', tokenOf(taylor, { header: { alg: 'HS256' } })],
      ['kid', tokenOf(taylor, { header: { kid: undefined } })],
      ['crit', tokenOf(taylor, { header: { crit: ['exp'] } })],
      ...withClaims(taylor, [
        ['iss', { iss: 'https://accounts.google.com' }],
        ['aud', { aud: 'com.example.other' }],
        ['exp', { exp: now() / SECOND }],
        ['nonce', { nonce: nonceOf(taylor, now() + 1) }],
        ['iat', { iat: (now() - DAY - SECOND) / SECOND }],
        ['sub', { sub: '' }],
      ]),
    ];
    for (const [what, token] of tokens) {
      const answer = await signInWithToken(taylor, token);
      expect([what, answer]).toEqual([what, refusedFor('token')]);
    }
    // Nobody was asked, so none of them waited for anything.
    expect(outsideRequests()).toEqual([]);
    answersWith('apple', undefined);
    expect(await signInWithToken(taylor, right)).toEqual(DONE);
  });

  test('[ACCOUNTS-19.1] the way a sign-in is written comes before its token', async () => {
    const taylor = await accountPhone(TAYLOR);
    const token = tokenOf(taylor, { claims: { exp: now() / SECOND } });
    expect(await signInWithToken(taylor, token)).toEqual(refusedFor('token'));
    expect(
      await sendAs(
        taylor,
        signInWith({ ...bodyOf(taylor, token), nobodyKnows: true }),
      ),
    ).toEqual(refusedFor('request'));
  });

  test("[ACCOUNTS-19.1] a forged token does not learn that the account is another phone's", async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + MINUTE);
    const key = strangersKey(signingKey().kid);
    expect(await signIn(casey, { key })).toEqual(refusedFor('token'));
    expect(await signIn(casey)).toEqual(refusedFor('in-use'));
  });

  test("[ACCOUNTS-19.1] while the keys cannot be had, nobody learns that the account is another phone's or older", async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    setTime(T + MINUTE);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + HOUR);
    answersWith('apple', () => 'unreachable');
    expect(await signIn(casey)).toEqual(refusedFor('unavailable'));
    expect(await signIn(taylor, { issuedAtMs: T })).toEqual(
      refusedFor('unavailable'),
    );
  });
});

describe('ACCOUNTS-20.1', () => {
  test('[ACCOUNTS-20.1] a refusal is its reason alone, and leaves nothing behind but the count of the request', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(casey, { sub: CASEYS_APPLE })).toEqual(DONE);
    setTime(T + HOUR);
    await leavingEverythingAsItWas(async () => {
      expect(await sendAs(taylor, signInWith({}))).toEqual({
        status: 400,
        body: { error: 'request' },
      });
      expect(
        await signIn(taylor, { claims: { aud: 'com.example.other' } }),
      ).toEqual({ status: 403, body: { error: 'token' } });
      answersWith('apple', () => 'unreachable');
      expect(await signIn(taylor)).toEqual({
        status: 503,
        body: { error: 'unavailable' },
      });
      answersWith('apple', undefined);
      setTime(T + 2 * HOUR);
      expect(await signIn(taylor, { sub: CASEYS_APPLE })).toEqual({
        status: 409,
        body: { error: 'in-use' },
      });
    });
    expect(await ask(taylor)).toEqual(LINKED_TO_NONE);
  });

  test('[ACCOUNTS-20.1] a refused sign-in has used up its nonce, like any request that passed the checks', async () => {
    const taylor = await accountPhone(TAYLOR);
    const request = signedBy(
      taylor,
      signInOf(taylor, { claims: { aud: 'com.example.other' } }),
    );
    expect(await send(request)).toEqual(refusedFor('token'));
    expect(await send(request)).toEqual({
      status: 401,
      body: { error: 'replayed' },
    });
  });
});
