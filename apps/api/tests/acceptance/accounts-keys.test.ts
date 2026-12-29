import type { NodeServer } from '../../src/node';
import {
  CASEYS_APPLE,
  CASEYS_GOOGLE,
  DAY,
  DONE,
  ELSEWHERE_URL,
  KEYS_URL,
  MINUTE,
  SECOND,
  accountPhone,
  answersWith,
  appleKeyId,
  ask,
  askedTimes,
  ellipticKeyPair,
  es256,
  keyPair,
  leavingEverythingAsItWas,
  linkedTo,
  lists,
  newInstance,
  outsideRequests,
  refusedFor,
  rs512,
  sendAs,
  serverWithGoogle,
  signIn,
  signInOf,
  signingKey,
  sleep,
  timesAsked,
  tokenOf,
  useAccountsApi,
  type KeysAnswer,
  type SignInInput,
} from './accounts-api';
import { CASEY, TAYLOR, now, setTime, type Answer } from './sharing-api';

// How the API comes by the keys of Apple and Google, how long it keeps them, and how often
// it asks (ADR-0101). A stand-in answers for both providers (accounts-api.ts).

useAccountsApi();

/** What becomes of a sign-in, and when, by the machine's clock. */
async function timed(answer: Promise<Answer>) {
  return { answer: await answer, at: Date.now() };
}

/** One more key of Apple's, which it does not list yet. */
const nextKey = () => keyPair(2, appleKeyId());

describe('ACCOUNTS-21.1', () => {
  test('[ACCOUNTS-21.1] each provider gets one plain request at its own address, which says nothing of the sign-in', async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    const token = tokenOf(taylor);
    expect(await sendAs(taylor, signInOf(taylor), google)).toEqual(DONE);
    expect(
      await signIn(casey, { provider: 'google', sub: CASEYS_GOOGLE }, google),
    ).toEqual(DONE);
    const requests = outsideRequests();
    expect(requests.map(({ method, url }) => [method, url])).toEqual([
      ['GET', KEYS_URL.apple],
      ['GET', KEYS_URL.google],
    ]);
    for (const { headers, body } of requests) {
      expect(body).toBe('');
      const said = JSON.stringify(headers);
      for (const secret of [...token.split('.'), TAYLOR, CASEY]) {
        expect(said).not.toContain(secret);
      }
    }
  });

  test('[ACCOUNTS-21.1] [ACCOUNTS-10.1] keys of another kind in the list are passed over, and none of them is used', async () => {
    const taylor = await accountPhone(TAYLOR);
    const right = signingKey();
    const elliptic = ellipticKeyPair('EEEEEEEEEE');
    const encrypts = keyPair(2, 'NNNNNNNNNN');
    encrypts.listed.use = 'enc';
    const longer = keyPair(4, 'RRRRRRRRRR');
    longer.listed.alg = 'RS512';
    answersWith('apple', () => ({
      body: {
        keys: [
          elliptic.listed,
          encrypts.listed,
          longer.listed,
          { ...nextKey().listed, kid: undefined },
          null,
          right.listed,
        ],
      },
    }));
    expect(await signIn(taylor)).toEqual(DONE);
    // Each token is signed by the very key that its header names, as RS256 has it or as
    // the key does, and its header says the one or the other.
    const tokens: [string, SignInInput][] = [
      ['EC, called RS256', { key: elliptic, how: es256 }],
      ['EC', { key: elliptic, how: es256, header: { alg: 'ES256' } }],
      ['enc', { key: encrypts }],
      ['RS512, signed as RS256', { key: longer }],
      ['RS512, called RS256', { key: longer, how: rs512 }],
      ['RS512', { key: longer, how: rs512, header: { alg: 'RS512' } }],
    ];
    for (const [what, input] of tokens) {
      setTime(now() + 2 * MINUTE);
      expect([what, await signIn(taylor, input)]).toEqual([
        what,
        refusedFor('token'),
      ]);
    }
  });

  test('[ACCOUNTS-21.1] an RSA key that says neither its use nor its algorithm is good', async () => {
    const taylor = await accountPhone(TAYLOR);
    const { kty, kid, n, e } = signingKey().listed;
    answersWith('apple', () => ({ body: { keys: [{ kty, kid, n, e }] } }));
    expect(await signIn(taylor)).toEqual(DONE);
  });

  test('[ACCOUNTS-21.1] an answer that takes 3 seconds is waited for', async () => {
    const taylor = await accountPhone(TAYLOR);
    const list = { body: { keys: [signingKey().listed] } };
    answersWith('apple', () => sleep(3_000).then(() => list));
    expect(await signIn(taylor)).toEqual(DONE);
  });
});

describe('ACCOUNTS-22.1', () => {
  test('[ACCOUNTS-22.1] a provider that does not answer, or stops in the middle, is given up after 5 seconds', async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    answersWith('apple', () => 'hang');
    answersWith('google', () => 'half');
    await leavingEverythingAsItWas(async () => {
      const ends = await Promise.all([
        timed(signIn(taylor, {}, google)),
        timed(signIn(casey, { provider: 'google' }, google)),
      ]);
      const asked = outsideRequests();
      expect(asked).toHaveLength(2);
      ends.forEach(({ answer, at }, index) => {
        const url = [KEYS_URL.apple, KEYS_URL.google][index];
        const { receivedAt } = asked.find((request) => request.url === url)!;
        expect(answer).toEqual(refusedFor('unavailable'));
        expect(at - receivedAt).toBeGreaterThan(4_000);
        expect(at - receivedAt).toBeLessThan(8_000);
      });
    });
  });

  test('[ACCOUNTS-22.1] whatever a provider answers that is no key list, no sign-in is called false', async () => {
    const taylor = await accountPhone(TAYLOR);
    const right = { keys: [signingKey().listed] };
    const request = signInOf(taylor);
    const answers: [string, KeysAnswer][] = [
      ['no connection', 'unreachable'],
      ['500', { status: 500, body: right }],
      ['429', { status: 429, body: right }],
      ['404', { status: 404, body: right }],
      // Behind it is a list with a key under this very key ID.
      ['a redirect', { redirect: ELSEWHERE_URL }],
      ['a redirect to the list itself', { redirect: KEYS_URL.apple }],
      ['nothing', { text: '' }],
      ['a web page', { text: '<!doctype html><title>Sorry</title>' }],
      ['half a list', { text: JSON.stringify(right).slice(0, 200) }],
      ['null', { body: null }],
      ['a list alone', { body: [signingKey().listed] }],
      ['no keys', { body: {} }],
      ['keys that are no list', { body: { keys: {} } }],
      ['an empty list', { body: { keys: [] } }],
      [
        'only a key of another kind',
        { body: { keys: [ellipticKeyPair(signingKey().kid).listed] } },
      ],
    ];
    await leavingEverythingAsItWas(async () => {
      for (const [what, answer] of answers) {
        let first = true;
        answersWith('apple', () => {
          // A redirect that is followed gets the list the second time.
          const reply = first ? answer : { body: right };
          first = false;
          return reply;
        });
        const asked = timesAsked();
        expect([what, await sendAs(taylor, request)]).toEqual([
          what,
          refusedFor('unavailable'),
        ]);
        expect([what, timesAsked()]).toEqual([what, asked + 1]);
        setTime(now() + 2 * MINUTE);
      }
    });
    expect(outsideRequests().map(({ url }) => url)).not.toContain(
      ELSEWHERE_URL,
    );
    // The provider is back, and the same sign-in is taken.
    answersWith('apple', undefined);
    expect(await sendAs(taylor, request)).toEqual(DONE);
  });

  test('[ACCOUNTS-22.1] when one provider fails, sign-ins with the other are taken', async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    answersWith('apple', () => 'unreachable');
    expect(await signIn(taylor, {}, google)).toEqual(refusedFor('unavailable'));
    expect(
      await signIn(casey, { provider: 'google', sub: CASEYS_GOOGLE }, google),
    ).toEqual(DONE);
  });

  test('[ACCOUNTS-22.1] [ACCOUNTS-23.1] keys that the API has stay in use when a later request for keys fails', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    answersWith('apple', () => 'unreachable');
    setTime(T + 2 * MINUTE);
    expect(await signIn(taylor, { key: nextKey() })).toEqual(
      refusedFor('unavailable'),
    );
    expect(timesAsked()).toBe(2);
    setTime(T + 4 * MINUTE);
    expect(await signIn(casey, { sub: CASEYS_APPLE })).toEqual(DONE);
    expect(timesAsked()).toBe(2);
  });
});

describe('ACCOUNTS-23.1', () => {
  test('[ACCOUNTS-23.1] the keys are asked for once in ten minutes', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const asked: number[] = [];
    for (const later of [0, 30 * SECOND, 9 * MINUTE, 11 * MINUTE]) {
      setTime(T + later);
      expect(await signIn(taylor)).toEqual(DONE);
      asked.push(timesAsked());
    }
    expect(asked).toEqual([1, 1, 1, 2]);
  });

  test('[ACCOUNTS-23.1] the keys are good for ten minutes and no longer when the provider is away', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    answersWith('apple', () => 'unreachable');
    setTime(T + 9 * MINUTE);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + 11 * MINUTE);
    expect(await signIn(taylor)).toEqual(refusedFor('unavailable'));
    expect(await ask(taylor)).toEqual(linkedTo('apple', T + 9 * MINUTE));
  });

  test('[ACCOUNTS-23.1] a new list takes the place of the old one: a key that the provider took back is no longer good', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const [first, second] = [signingKey(), nextKey()];
    const third = keyPair(4, appleKeyId());
    lists('apple', first, second);
    expect(await signIn(taylor, { key: first })).toEqual(DONE);
    lists('apple', second, third);
    setTime(T + 6 * MINUTE);
    expect(await signIn(taylor, { key: third })).toEqual(DONE);
    setTime(T + 8 * MINUTE);
    expect(await signIn(taylor, { key: first })).toEqual(refusedFor('token'));
    expect(await signIn(taylor, { key: second })).toEqual(DONE);
  });
});

describe('ACCOUNTS-24.1', () => {
  test('[ACCOUNTS-24.1] a key that the provider added is asked for, once', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    lists('apple', signingKey(), nextKey());
    setTime(T + 5 * MINUTE);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(timesAsked()).toBe(2);
  });

  test('[ACCOUNTS-24.1] a token of a key added within the minute is put off, not called false', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    lists('apple', signingKey(), nextKey());
    setTime(T + 50 * SECOND);
    const request = signInOf(taylor);
    expect(await sendAs(taylor, request)).toEqual(refusedFor('unavailable'));
    expect(timesAsked()).toBe(1);
    setTime(T + 70 * SECOND);
    expect(await sendAs(taylor, request)).toEqual(DONE);
    expect(timesAsked()).toBe(2);
  });

  test('[ACCOUNTS-24.1] a sign-in whose key the API has does not wait while the provider is asked', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    let fail!: (answer: KeysAnswer) => void;
    answersWith(
      'apple',
      () =>
        new Promise<KeysAnswer>((resolve) => {
          fail = resolve;
        }),
    );
    setTime(T + 2 * MINUTE);
    // More of them wait than one server has connections to the database.
    let settled = 0;
    const waiting = Array.from({ length: 6 }, () =>
      signIn(taylor, { key: nextKey() }).finally(() => {
        settled += 1;
      }),
    );
    await askedTimes(2);
    await sleep(500);
    expect(
      await Promise.race([signIn(casey, { sub: CASEYS_APPLE }), sleep(5_000)]),
    ).toEqual(DONE);
    expect(settled).toBe(0);
    fail({ status: 500, body: {} });
    expect(await Promise.all(waiting)).toEqual(
      waiting.map(() => refusedFor('unavailable')),
    );
  });

  test('[ACCOUNTS-24.1] when the provider never answers, whoever waits is refused with the one that made the API ask', async () => {
    const server = await newInstance();
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    answersWith('apple', () => 'hang');
    const first = timed(signIn(taylor, {}, server));
    await askedTimes(1);
    await sleep(3_000);
    setTime(T + 3 * SECOND);
    const second = timed(signIn(casey, { sub: CASEYS_APPLE }, server));
    const { receivedAt } = outsideRequests()[0]!;
    for (const end of [first, second]) {
      const met = await Promise.race([end, sleep(9_000)]);
      expect(met && met.answer).toEqual(refusedFor('unavailable'));
      expect(met!.at - receivedAt).toBeGreaterThan(4_000);
      // The second one's own five seconds would end after eight.
      expect(met!.at - receivedAt).toBeLessThan(7_000);
    }
    expect(timesAsked()).toBe(1);
  }, 30_000);
});

/** An instance of the API that has no keys: it never had any, or they are too old. */
const WITHOUT_KEYS: [string, () => Promise<NodeServer>][] = [
  ['an instance that has just begun', newInstance],
  [
    'an instance whose keys are too old',
    async () => {
      const server = await newInstance();
      const somebody = await accountPhone();
      expect(await signIn(somebody, { sub: 'somebody' }, server)).toEqual(DONE);
      setTime(now() + DAY);
      return server;
    },
  ],
];

describe.each(WITHOUT_KEYS)('ACCOUNTS-24.1 at %s', (_, instance) => {
  test('[ACCOUNTS-24.1] however many made-up key IDs arrive, the provider is asked once a minute', async () => {
    const server = await instance();
    const [T, asked] = [now(), timesAsked()];
    const taylor = await accountPhone(TAYLOR);
    const madeUp = () => {
      const key = { ...signingKey(), kid: appleKeyId() };
      return signIn(taylor, { key }, server);
    };
    const list = { body: { keys: [signingKey().listed] } };
    answersWith('apple', () => sleep(500).then(() => list));
    const together = await Promise.all(Array.from({ length: 40 }, madeUp));
    for (const answer of together) {
      expect([refusedFor('token'), refusedFor('unavailable')]).toContainEqual(
        answer,
      );
    }
    expect(timesAsked()).toBe(asked + 1);
    setTime(T + 30 * SECOND);
    for (let round = 0; round < 10; round += 1) {
      expect(await madeUp()).toEqual(refusedFor('unavailable'));
    }
    expect(timesAsked()).toBe(asked + 1);
    // Nobody's right sign-in is held up by it.
    expect(await signIn(await accountPhone(CASEY), {}, server)).toEqual(DONE);
    setTime(T + 70 * SECOND);
    expect(await madeUp()).toEqual(refusedFor('token'));
    expect(timesAsked()).toBe(asked + 2);
  });

  test('[ACCOUNTS-24.1] two sign-ins that come together are both taken on one answer', async () => {
    const server = await instance();
    const asked = timesAsked();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    const list = { body: { keys: [signingKey().listed] } };
    answersWith('apple', () => sleep(1_000).then(() => list));
    expect(
      await Promise.all([
        signIn(taylor, {}, server),
        signIn(casey, { sub: CASEYS_APPLE }, server),
      ]),
    ).toEqual([DONE, DONE]);
    expect(timesAsked()).toBe(asked + 1);
  });

  test('[ACCOUNTS-24.1] two sign-ins that come together are both put off when the provider fails', async () => {
    const server = await instance();
    const asked = timesAsked();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    answersWith('apple', () =>
      sleep(1_000).then(() => ({ status: 500, body: {} })),
    );
    expect(
      await Promise.all([
        signIn(taylor, {}, server),
        signIn(casey, { sub: CASEYS_APPLE }, server),
      ]),
    ).toEqual([refusedFor('unavailable'), refusedFor('unavailable')]);
    expect(timesAsked()).toBe(asked + 1);
  });

  test('[ACCOUNTS-24.1] a provider that failed is asked again after a minute, not before', async () => {
    const server = await instance();
    const [T, asked] = [now(), timesAsked()];
    const taylor = await accountPhone(TAYLOR);
    answersWith('apple', () => ({ status: 500, body: {} }));
    expect(await signIn(taylor, {}, server)).toEqual(refusedFor('unavailable'));
    answersWith('apple', undefined);
    setTime(T + 50 * SECOND);
    expect(await signIn(taylor, {}, server)).toEqual(refusedFor('unavailable'));
    expect(timesAsked()).toBe(asked + 1);
    setTime(T + 70 * SECOND);
    expect(await signIn(taylor, {}, server)).toEqual(DONE);
    expect(timesAsked()).toBe(asked + 2);
  });
});
