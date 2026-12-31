import { format } from 'node:util';
import {
  ANOTHER_GROUP,
  CASEYS_APPLE,
  CASEYS_APPLE_CODE,
  CASEYS_GOOGLE_CODE,
  GOOGLE_APP,
  HOUR,
  KID,
  MINUTE,
  NEW_PHONE,
  OLD_PHONE,
  SECOND,
  SIGNED_IN,
  T,
  TAYLORS_APPLE,
  TAYLORS_APPLE_CODE,
  codeOf,
  ellipticKeyPair,
  keyPair,
  listedKeys,
  nonceOf,
  otherKey,
  partsOf,
  proofOf,
  signingKey,
  strangersKey,
  type TokenChanges,
} from '../../../../packages/domain/tests/acceptance/accounts-proof-tokens';
import type { ShownProof } from '../../src/accounts/sign-in-proof';
import {
  APPLES_KEYS,
  BLAKE,
  BLAKES_PHONE,
  CASEY,
  ELSEWHERE,
  GOOGLES_KEYS,
  accountIs,
  addGroup,
  answers,
  appleAnswers,
  appleLists,
  checks,
  clockGoesOn,
  clockIs,
  endProofWorld,
  everythingOn,
  launchAgain,
  phoneHolds,
  represents,
  requests,
  sharesGroup,
  shownProof,
  startProofWorld,
  taylorsPhone,
  timesAsked,
  watched,
  works,
  type KeysAnswer,
  type ProofPhone,
} from './accounts-proof-app';

// Runs in Node on a phone database, with a stand-in for Apple and Google (accounts-proof-app):
// a phone of the group that checks the proof of a sign-in on another phone, by what it has of
// the group, and with keys that it gets from the provider itself (ADR-0103). What speaks
// against a proof, value by value, is tested where it is decided: in packages/domain.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./accounts-proof-app')>(
        './accounts-proof-app',
      )
      .secureStoreOfStartingPhone(),
  { virtual: true },
);
jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./accounts-proof-app')>(
      './accounts-proof-app',
    ).randomSource,
  { virtual: true },
);
jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

const environment = process.env;

beforeEach(startProofWorld);
afterEach(async () => {
  process.env = environment;
  await endProofWorld();
});

/** A phone that is in none of Taylor's groups yet, and the account of its user, Dana. */
const DANAS_PHONE = 'd1c0b9a8-7f6e-4d5c-8b4a-392817060504';
const DANAS_APPLE = '001234.d1d2d3d4d5d6d7d8d9d0e1e2e3e4e5e6.0634';

/** The one request for Apple's keys, with nothing of the app's in it. */
const ASKS_APPLE = {
  method: 'GET',
  url: APPLES_KEYS,
  headers: [],
  body: undefined,
  cookies: [],
};

// ACCOUNTS-65.1: what the phone has of the group

test('[ACCOUNTS-65.1] Casey’s sign-in on the new phone holds at Taylor’s phone', async () => {
  expect(await answers(await taylorsPhone())).toBe('holds');
});

test.each<[string, string | null]>([
  ['is not signed in', null],
  ['is signed in to another account', TAYLORS_APPLE_CODE],
])(
  '[ACCOUNTS-65.1] fails when the replaced phone is another member’s, who %s',
  async (_, code) => {
    const phone = await taylorsPhone();
    if (code) await accountIs(phone, BLAKE, { code, signedInAtMs: SIGNED_IN });

    const shown = shownProof({}, { replacedDeviceId: BLAKES_PHONE });
    expect(await answers(phone, shown)).toBe('fails');
    expect(await answers(phone)).toBe('holds');
  },
);

test.each([
  ['after', ANOTHER_GROUP],
  ['before', '0a1b2c3d-1111-4222-8333-444455556666'],
])(
  '[ACCOUNTS-65.1] holds in each of two groups that the replaced phone is in, the second with an ID that sorts %s the first one’s',
  async (_, groupId) => {
    const phone = await taylorsPhone();
    const caseyThere = 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d';
    await addGroup(phone, groupId, [
      { id: 'b1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', name: 'Taylor' },
      { id: caseyThere, name: 'Casey' },
    ]);
    await sharesGroup(phone, groupId);
    await represents(phone, OLD_PHONE, caseyThere, { groupId });
    const code = codeOf('apple', CASEYS_APPLE, groupId);
    await accountIs(
      phone,
      caseyThere,
      { code, signedInAtMs: SIGNED_IN },
      { groupId, by: OLD_PHONE },
    );

    expect([
      await answers(phone),
      await answers(phone, shownProof({}, { groupId })),
    ]).toEqual(['holds', 'holds']);
  },
);

test('[ACCOUNTS-65.1] the same proof fails when it is checked again after Casey has signed in later', async () => {
  const phone = await taylorsPhone();
  expect(await answers(phone)).toBe('holds');

  await accountIs(phone, CASEY, {
    code: CASEYS_APPLE_CODE,
    signedInAtMs: T + HOUR,
  });

  expect(await answers(phone)).toBe('fails');
});

test.each<[string, (phone: ProofPhone) => Promise<void>]>([
  [
    'Casey has signed in later',
    (phone) =>
      accountIs(phone, CASEY, {
        code: CASEYS_APPLE_CODE,
        signedInAtMs: T + HOUR,
      }),
  ],
  [
    'the replaced phone represents no one',
    (phone) => represents(phone, shownProof().replacedDeviceId, null),
  ],
])(
  '[ACCOUNTS-65.1] fails when the phone learns that %s while Apple is asked',
  async (_, learns) => {
    const phone = await taylorsPhone();
    appleAnswers({ half: true, rest: 3 * SECOND });
    const check = checks(phone);
    const seen = watched(check);
    await clockGoesOn(SECOND);
    expect([seen.answer, timesAsked()]).toEqual(['waits', 1]);

    await learns(phone);
    await clockGoesOn(2 * SECOND);

    expect(await check).toBe('fails');
  },
);

test('[ACCOUNTS-65.1] fails for a sign-in with Google, whatever the variables of the build say', async () => {
  // Every variable that nobody has set holds the ID that the token was issued for.
  process.env = new Proxy(environment, {
    get: (all, name) =>
      typeof name === 'string' && !(name in all)
        ? GOOGLE_APP
        : Reflect.get(all, name),
    has: () => true,
  });
  // Read as no compiler can answer it: Expo's puts another object in place of `process.env`.
  expect(Reflect.get(process.env, 'EXPO_PUBLIC_ANY_NAME')).toBe(GOOGLE_APP);
  const phone = await taylorsPhone();
  expect(await answers(phone)).toBe('holds');
  const asked = requests().length;

  await accountIs(phone, CASEY, {
    code: CASEYS_GOOGLE_CODE,
    signedInAtMs: SIGNED_IN,
  });
  const withGoogle = { ...shownProof(), ...proofOf('google') };

  expect(await answers(phone, withGoogle)).toBe('fails');
  expect(requests()).toHaveLength(asked);
});

// ACCOUNTS-66.1: a replaced phone that stands for no member

test.each<[string, (phone: ProofPhone) => Promise<ShownProof>]>([
  [
    'the roster has no record of the replaced phone',
    async () => shownProof({}, { replacedDeviceId: DANAS_PHONE }),
  ],
  [
    'the replaced phone represents no one',
    async (phone) => {
      const shown = shownProof();
      await represents(phone, shown.replacedDeviceId, null);
      return shown;
    },
  ],
  [
    'the replaced phone represents nobody that the group has',
    async (phone) => {
      const shown = shownProof();
      const nobody = '5d2c0e4f-8b1a-4c3d-9e7f-6a5b4c3d2e1f';
      await represents(phone, shown.replacedDeviceId, nobody);
      // Of this member only the account has arrived, and it is Casey's.
      await accountIs(
        phone,
        nobody,
        { code: CASEYS_APPLE_CODE, signedInAtMs: SIGNED_IN },
        { by: shown.replacedDeviceId },
      );
      return shown;
    },
  ],
  [
    'the group is not on this phone',
    async () => shownProof({}, { groupId: ANOTHER_GROUP }),
  ],
  [
    'the group is on this phone and not shared',
    async (phone) => {
      await addGroup(phone, ANOTHER_GROUP, [
        { id: 'a1b2c3d4-e5f6-4a7b-8c9d-0e1f2a3b4c5d', name: 'Taylor' },
      ]);
      return shownProof({}, { groupId: ANOTHER_GROUP });
    },
  ],
  [
    'the group is a read-only copy',
    async (phone) => {
      await phone.sync.makeReadOnlyCopy(
        phone.database,
        shownProof().groupId,
        'left',
      );
      return shownProof();
    },
  ],
])('[ACCOUNTS-66.1] fails when %s', async (_, happens) => {
  const phone = await taylorsPhone();
  const shown = await happens(phone);

  expect(await answers(phone, shown)).toBe('fails');
  expect(requests()).toEqual([]);
});

// ACCOUNTS-73.1: which phone wrote the account

test('[ACCOUNTS-73.1] for a phone that took a place over, a sign-in of the one before fails, and one of its own user holds once it has written its account', async () => {
  const phone = await taylorsPhone();
  // What the approval of a takeover writes (SHARING-323.1).
  await represents(phone, DANAS_PHONE, CASEY);
  await represents(phone, OLD_PHONE, null);
  const forDanas = { replacedDeviceId: DANAS_PHONE };

  expect(await answers(phone, shownProof({}, forDanas))).toBe('fails');
  expect(requests()).toEqual([]);

  await accountIs(
    phone,
    CASEY,
    { code: codeOf('apple', DANAS_APPLE), signedInAtMs: SIGNED_IN },
    { by: DANAS_PHONE },
  );

  expect(await answers(phone, shownProof({}, forDanas))).toBe('fails');
  expect(requests()).toEqual([]);
  const danas = shownProof({ claims: { sub: DANAS_APPLE } }, forDanas);
  expect(await answers(phone, danas)).toBe('holds');
});

/** When Blake's phone writes the old phone's record in the roster. */
const RECORD = T + 3 * HOUR;

test.each([
  {
    answer: 'holds',
    name: 'the replaced phone itself wrote an hour before the roster had its record',
    by: OLD_PHONE,
    ms: RECORD - HOUR,
  },
  {
    answer: 'fails',
    name: 'another phone wrote an hour before the roster had that record',
    by: BLAKES_PHONE,
    ms: RECORD - HOUR,
  },
  {
    answer: 'fails',
    name: 'another phone wrote an hour after the roster had that record',
    by: BLAKES_PHONE,
    ms: RECORD + HOUR,
  },
])(
  '[ACCOUNTS-73.1] a proof $answer by an account that $name',
  async ({ answer, by, ms }) => {
    const phone = await taylorsPhone({ casey: 'never signed in' });
    await represents(phone, OLD_PHONE, CASEY, { at: { ms: RECORD } });
    const account = { code: CASEYS_APPLE_CODE, signedInAtMs: SIGNED_IN };
    await accountIs(phone, CASEY, account, { by, at: { ms } });

    expect(await answers(phone)).toBe(answer);
    expect(requests()).toHaveLength(answer === 'holds' ? 1 : 0);
  },
);

test('[ACCOUNTS-73.1] an account that a second phone of the same member wrote counts for that phone alone', async () => {
  const phone = await taylorsPhone({ casey: 'never signed in' });
  await represents(phone, DANAS_PHONE, CASEY);
  const account = { code: CASEYS_APPLE_CODE, signedInAtMs: SIGNED_IN };
  await accountIs(phone, CASEY, account, { by: DANAS_PHONE });

  expect(await answers(phone)).toBe('fails');
  expect(requests()).toEqual([]);
  const forDanas = shownProof({}, { replacedDeviceId: DANAS_PHONE });
  expect(await answers(phone, forDanas)).toBe('holds');
});

// ACCOUNTS-67.1: nobody is asked in vain

/** Proofs of which one thing is not right that can be told without a key. */
const WRONG: Record<string, () => ShownProof> = {
  'a fourth part': () => {
    const shown = shownProof();
    return { ...shown, token: `${shown.token}.${partsOf(shown.token)[2]}` };
  },
  'another algorithm': () => shownProof({ header: { alg: 'HS256' } }),
  'another issuer': () =>
    shownProof({ claims: { iss: 'https://accounts.google.com' } }),
  'another app': () => shownProof({ claims: { aud: 'com.example.other' } }),
  'another phone’s keys': () =>
    shownProof({}, { boxKey: NEW_PHONE.signingKey }),
  'a day and a second from the start': () =>
    shownProof({ claims: { iat: T / SECOND + 86_401 } }),
  'an empty signature': () => {
    const shown = shownProof();
    const [header, claims] = partsOf(shown.token);
    return { ...shown, token: `${header}.${claims}.` };
  },
  'another person': () => shownProof({ claims: { sub: TAYLORS_APPLE } }),
};

test.each(Object.keys(WRONG))(
  '[ACCOUNTS-67.1] fails for %s without asking Apple',
  async (name) => {
    const phone = await taylorsPhone();

    expect(await answers(phone, WRONG[name]())).toBe('fails');
    expect(requests()).toEqual([]);
  },
);

test.each<[string, Parameters<typeof taylorsPhone>[0]]>([
  ['has never signed in', { casey: 'never signed in' }],
  ['has signed out', { casey: null }],
  [
    'has signed in later',
    { casey: { code: CASEYS_APPLE_CODE, signedInAtMs: T + HOUR } },
  ],
])(
  '[ACCOUNTS-67.1] fails for a member who %s without asking Apple',
  async (_, options) => {
    const phone = await taylorsPhone(options);

    expect(await answers(phone)).toBe('fails');
    expect(requests()).toEqual([]);
  },
);

// ACCOUNTS-68.1: the provider itself is asked

test('[ACCOUNTS-68.1] asks Apple with one bare GET, without the cookie that Apple has set before', async () => {
  const phone = await taylorsPhone();

  expect(await answers(phone)).toBe('holds');
  expect(requests()).toEqual([ASKS_APPLE]);

  await clockGoesOn(11 * MINUTE);
  expect(await answers(phone)).toBe('holds');
  expect(requests()).toEqual([ASKS_APPLE, ASKS_APPLE]);
});

test('[ACCOUNTS-68.1] gets Google’s two keys from Google with one bare GET', async () => {
  const phone = await taylorsPhone();

  expect(await phone.keys.askForKeys('google')).toEqual(listedKeys('google'));
  expect(requests()).toEqual([{ ...ASKS_APPLE, url: GOOGLES_KEYS }]);
});

test('[ACCOUNTS-68.1] takes a list that has other things beside the keys that count', async () => {
  const phone = await taylorsPhone();
  const { n, e, ...withoutBoth } = keyPair('third', 'Th1rdKey00').listed;
  expect([n, e]).toEqual([expect.any(String), 'AQAB']);
  appleAnswers({
    body: {
      keys: [
        ellipticKeyPair('elliptic1').listed,
        null,
        ...listedKeys(),
        withoutBoth,
      ],
    },
  });

  expect(await answers(phone)).toBe('holds');
});

test('[ACCOUNTS-68.1] takes an answer that is there in full after 4 seconds', async () => {
  const phone = await taylorsPhone();
  appleAnswers({ half: true, after: 2 * SECOND, rest: 2 * SECOND });

  const check = checks(phone);
  await clockGoesOn(4 * SECOND);

  expect(await check).toBe('holds');
});

// ACCOUNTS-69.1: the keys cannot be had

test.each<[string, KeysAnswer, boolean]>([
  ['never answers', 'hang', false],
  ['never answers, and the request does not end', 'hang', true],
  ['stops halfway', { half: true }, false],
  ['stops halfway, and the request does not end', { half: true }, true],
  [
    'begins after 3 seconds, and stops halfway',
    { half: true, after: 3 * SECOND },
    false,
  ],
])(
  '[ACCOUNTS-69.1] says after 5 seconds that it cannot tell yet when Apple %s',
  async (_, answer, deafToAbort) => {
    const phone = await taylorsPhone();
    appleAnswers(answer, { deafToAbort });
    const check = checks(phone);
    const seen = watched(check);
    await works();
    expect(timesAsked()).toBe(1);

    await clockGoesOn(4_900);
    expect(seen.answer).toBe('waits');
    await clockGoesOn(100);
    expect(seen.answer).toBe('unknown');
  },
);

const RIGHT_LIST = { keys: listedKeys() };

test.each<[string, KeysAnswer]>([
  ['cannot be reached', 'unreachable'],
  ['answers 500 with the list', { status: 500, body: RIGHT_LIST }],
  ['answers 429 with the list', { status: 429, body: RIGHT_LIST }],
  ['answers 404 with the list', { status: 404, body: RIGHT_LIST }],
  ['answers 206 with the list', { status: 206, body: RIGHT_LIST }],
  ['sends the phone to another address', { redirect: ELSEWHERE }],
  ['answers with nothing', { text: '' }],
  ['answers with a web page', { text: '<!doctype html><p>keys</p>' }],
  ['answers `null`', { body: null }],
  ['answers `[]`', { body: [] }],
  ['answers `{}`', { body: {} }],
  ['has an object for its keys', { body: { keys: {} } }],
  ['lists no key', { body: { keys: [] } }],
  [
    'lists only keys that do not count',
    {
      body: {
        keys: [
          ellipticKeyPair('elliptic1').listed,
          keyPair('small', 'small10241', 'apple', { bits: 1024 }).listed,
        ],
      },
    },
  ],
])('[ACCOUNTS-69.1] cannot tell yet when Apple %s', async (_, answer) => {
  const phone = await taylorsPhone();
  appleAnswers(answer);

  expect(await answers(phone)).toBe('unknown');
  expect(requests()).toEqual([ASKS_APPLE]);
});

test('[ACCOUNTS-69.1] the same proof holds two minutes later, when Apple is back', async () => {
  const phone = await taylorsPhone();
  appleAnswers('unreachable');
  expect(await answers(phone)).toBe('unknown');

  appleAnswers(undefined);
  await clockGoesOn(2 * MINUTE);

  expect(await answers(phone)).toBe('holds');
});

/** A proof that is right but for its key ID, which nobody lists. */
const madeUp = (kid: string) => shownProof({ header: { kid } });

/** Taylor's phone, which got Apple's keys for a check at T. */
async function withKeysSinceT() {
  const phone = await taylorsPhone();
  await clockGoesOn(HOUR);
  start = Date.now();
  expect(await answers(phone)).toBe('holds');
  expect(timesAsked()).toBe(1);
  return phone;
}
/** T of the scenarios about the time: when the phone first asked. */
let start = 0;
const at = (ms: number) => clockIs(start + ms);

test.each<[string, KeysAnswer]>([
  ['cannot be reached', 'unreachable'],
  ['answers 500', { status: 500, body: {} }],
  ['lists no key', { body: { keys: [] } }],
  [
    'lists only keys that do not count',
    {
      body: {
        keys: [
          { kid: undefined },
          { use: 'enc' },
          { alg: 'RS512' },
          { kty: 'EC' },
        ].map((changes) => ({ ...listedKeys()[0], ...changes })),
      },
    },
  ],
])(
  '[ACCOUNTS-69.1] goes on with the keys it has when Apple then %s',
  async (_, answer) => {
    const phone = await withKeysSinceT();
    appleAnswers(answer);

    await at(2 * MINUTE);
    expect(await answers(phone, madeUp('ABCDE12345'))).toBe('unknown');
    expect(timesAsked()).toBe(2);
    await at(4 * MINUTE);
    expect(await answers(phone)).toBe('holds');
    expect(timesAsked()).toBe(2);
  },
);

// ACCOUNTS-70.1: ten minutes, in memory

test('[ACCOUNTS-70.1] asks once in ten minutes for a key it has', async () => {
  const phone = await withKeysSinceT();

  for (const [ms, asked] of [
    [30 * SECOND, 1],
    [9 * MINUTE, 1],
    [11 * MINUTE, 2],
  ]) {
    await at(ms);
    expect([await answers(phone), timesAsked()]).toEqual(['holds', asked]);
  }
});

test('[ACCOUNTS-70.1] uses no key that it got more than ten minutes ago, though Apple is away', async () => {
  const phone = await withKeysSinceT();
  appleAnswers('unreachable');

  await at(9 * MINUTE);
  expect(await answers(phone)).toBe('holds');
  await at(11 * MINUTE);
  expect(await answers(phone)).toBe('unknown');
});

test('[ACCOUNTS-70.1] forgets a key that Apple lists no more once it has a newer list', async () => {
  const third = keyPair('third', 'Th1rdKey00');
  const phone = await withKeysSinceT();
  await at(5 * MINUTE);
  appleLists(otherKey(), third);

  await at(6 * MINUTE);
  const ofThird = shownProof({ header: { kid: third.kid }, key: third });
  expect(await answers(phone, ofThird)).toBe('holds');
  await at(8 * MINUTE);
  expect(await answers(phone)).toBe('unknown');
});

test('[ACCOUNTS-70.1] has no keys after a launch, and had written none down', async () => {
  const phone = await withKeysSinceT();
  for (const { kid, listed } of [signingKey(), otherKey()]) {
    expect(phoneHolds(phone, String(listed.n))).toBe(false);
    expect(phoneHolds(phone, kid)).toBe(false);
  }
  // What the search would find: the phone's data has the names of the members.
  expect(phoneHolds(phone, 'Casey')).toBe(true);

  const again = await launchAgain(phone);
  await at(MINUTE);

  expect(await answers(again)).toBe('holds');
  expect(timesAsked()).toBe(2);
});

// ACCOUNTS-71.1: once a minute

const newKey = () => keyPair('third', 'Th1rdKey00');
const ofNewKey = () =>
  shownProof({ header: { kid: newKey().kid }, key: newKey() });

test('[ACCOUNTS-71.1] asks again for a key that Apple has added', async () => {
  const phone = await withKeysSinceT();
  appleLists(otherKey(), signingKey(), newKey());

  await at(5 * MINUTE);
  expect(await answers(phone, ofNewKey())).toBe('holds');
  expect(timesAsked()).toBe(2);
});

test('[ACCOUNTS-71.1] does not ask for it within a minute of the last time', async () => {
  const phone = await withKeysSinceT();
  appleLists(otherKey(), signingKey(), newKey());

  await at(50 * SECOND);
  expect(await answers(phone, ofNewKey())).toBe('unknown');
  expect(timesAsked()).toBe(1);
  await at(70 * SECOND);
  expect(await answers(phone, ofNewKey())).toBe('holds');
  expect(timesAsked()).toBe(2);
});

test('[ACCOUNTS-71.1] asks once a minute, however many key IDs are made up', async () => {
  const phone = await taylorsPhone();
  const numbered = (from: number, count: number) =>
    Array.from({ length: count }, (_, index) =>
      madeUp(`MADEUP${1000 + from + index}`),
    );
  const all = (shown: ShownProof[]) =>
    Promise.all(shown.map((one) => answers(phone, one)));

  const together = await all(numbered(0, 20));
  await clockGoesOn(30 * SECOND);
  const later = await all(numbered(20, 5));

  expect([...together, ...later]).toEqual(Array(25).fill('unknown'));
  expect(requests()).toEqual([ASKS_APPLE]);
});

test('[ACCOUNTS-71.1] asks once for two checks at once, which both hold', async () => {
  const phone = await taylorsPhone();
  appleAnswers({ half: true, rest: SECOND });

  const first = checks(phone);
  await clockGoesOn(500);
  const second = checks(phone, shownProof({ claims: { exp: 0 } }));
  await clockGoesOn(500);

  expect(await Promise.all([first, second])).toEqual(['holds', 'holds']);
  expect(timesAsked()).toBe(1);
});

test.each([
  ['first', false],
  ['last', true],
])(
  '[ACCOUNTS-71.1] judges each of three proofs that wait for one answer by itself, with Casey’s asked about %s',
  async (_, turned) => {
    const phone = await taylorsPhone();
    appleAnswers({ half: true, rest: SECOND });
    const asked: [ShownProof, string][] = [
      [shownProof(), 'holds'],
      [shownProof({ key: strangersKey(KID.apple) }), 'fails'],
      [madeUp('ABCDE12345'), 'unknown'],
    ];
    if (turned) asked.reverse();

    const all = asked.map(([shown]) => checks(phone, shown));
    await clockGoesOn(SECOND);

    expect(await Promise.all(all)).toEqual(asked.map(([, answer]) => answer));
    expect(timesAsked()).toBe(1);
  },
);

test('[ACCOUNTS-71.1] does not ask within a minute of a failure either', async () => {
  const phone = await taylorsPhone();
  start = Date.now();
  appleAnswers({ status: 500, body: {} });
  expect(await answers(phone)).toBe('unknown');
  appleAnswers(undefined);

  await at(50 * SECOND);
  expect(await answers(phone)).toBe('unknown');
  expect(timesAsked()).toBe(1);
  await at(70 * SECOND);
  expect(await answers(phone)).toBe('holds');
  expect(timesAsked()).toBe(2);
});

test('[ACCOUNTS-71.1] answers for a proof whose key it has while Apple is asked for another', async () => {
  const phone = await withKeysSinceT();
  appleAnswers('hang');
  await at(2 * MINUTE);
  const madeUpKey = checks(phone, madeUp('ABCDE12345'));
  const seen = watched(madeUpKey);
  await works();
  expect(timesAsked()).toBe(2);

  expect(await answers(phone)).toBe('holds');
  expect(seen.answer).toBe('waits');
  await clockGoesOn(5 * SECOND);
  expect(await madeUpKey).toBe('unknown');
});

// ACCOUNTS-72.1: nothing is left

/** Everything the app writes to the console from now on, whatever the method. */
function watchTheConsole() {
  const said: string[] = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const)
    jest.spyOn(console, method).mockImplementation((...words: unknown[]) => {
      said.push(format(...words));
    });
  return said;
}

/** What nobody may read anywhere of a proof. */
const secretsOf = ({ token }: ShownProof) => {
  const [header, claims, signature] = partsOf(token);
  return {
    header,
    claims,
    signature,
    sub: CASEYS_APPLE,
    nonce: nonceOf(NEW_PHONE),
    code: CASEYS_APPLE_CODE,
  };
};
const foundIn = (text: string, shown: ShownProof) =>
  Object.entries(secretsOf(shown)).flatMap(([name, secret]) =>
    text.includes(secret) ? [name] : [],
  );

test.each<{
  name: string;
  answer: string;
  changes?: TokenChanges;
  options?: Parameters<typeof taylorsPhone>[0];
  apple?: KeysAnswer;
}>([
  { name: 'holds', answer: 'holds' },
  {
    name: 'fails because of its signature',
    answer: 'fails',
    changes: { key: strangersKey(KID.apple) },
  },
  {
    name: 'fails because Casey is not signed in',
    answer: 'fails',
    options: { casey: null },
  },
  {
    name: 'cannot be judged yet',
    answer: 'unknown',
    apple: { status: 500, body: {} },
  },
])(
  '[ACCOUNTS-72.1] changes nothing on the phone and writes nothing about it when a proof $name',
  async ({ answer, changes, options, apple }) => {
    const phone = await taylorsPhone(options);
    appleAnswers(apple);
    const said = watchTheConsole();
    const before = everythingOn(phone);
    const shown = shownProof(changes);

    expect(await answers(phone, shown)).toBe(answer);

    expect(everythingOn(phone)).toEqual(before);
    expect(foundIn(said.join('\n'), shown)).toEqual([]);
  },
);

test('[ACCOUNTS-72.1] says nothing of the proof in the error of a check that cannot read the local data', async () => {
  const phone = await taylorsPhone();
  const said = watchTheConsole();
  const shown = shownProof();
  expect(await answers(phone, shown)).toBe('holds');
  await phone.database.close();

  const ended = await checks(phone, shown).catch((error: unknown) =>
    format(error),
  );

  expect(['holds', 'fails', 'unknown']).not.toContain(ended);
  expect(foundIn([ended, ...said].join('\n'), shown)).toEqual([]);
});
