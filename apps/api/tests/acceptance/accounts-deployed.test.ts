import worker from '../../src/workers';
import {
  CASEYS_APPLE,
  DONE,
  GOOGLE_APP,
  accountPhone,
  answersWith,
  ask,
  askedTimes,
  linkedTo,
  refusedFor,
  signInOf,
  sleep,
  timesAsked,
  useAccountsApi,
  type SignInInput,
} from './accounts-api';
import {
  CASEY,
  ROOMY_USAGE,
  TAYLOR,
  databaseUrl,
  now,
  setTime,
  signedBy,
  type Answer,
  type Phone,
  type RequestInput,
} from './sharing-api';

// The entry file that is deployed (ADR-0064) knows no ID of the app at Google, and nothing
// can tell it one (ADR-0101). Its time is the machine's clock, so this file is one of its
// own: within a file the API's time only goes forward.

useAccountsApi();

/** The bindings that the entry file has a use for, beside the two a request here needs. */
const KNOWN = [
  'EXPO_ACCESS_TOKEN',
  'OWNER_NOTICES',
  'GITHUB_ISSUES_TOKEN',
  'OWNER_EMAIL',
  'OWNER_EMAIL_ADDRESS',
];

/** An environment that has `value` under every name but those the API knows. */
const environmentWith = (value: unknown) =>
  new Proxy<Record<string, unknown>>(
    {
      HYPERDRIVE: { connectionString: databaseUrl() },
      DATABASE_USAGE: ROOMY_USAGE,
      ...Object.fromEntries(KNOWN.map((name) => [name, undefined])),
    },
    {
      get: (known, name) =>
        typeof name === 'string' && !(name in known)
          ? value
          : Reflect.get(known, name),
      has: () => true,
    },
  );

/** A copy of the entry file that is loaded for the test alone, so it never had a key. */
function newWorker(): typeof worker {
  let copy = worker;
  jest.isolateModules(() => {
    ({ default: copy } =
      jest.requireActual<typeof import('../../src/workers')>(
        '../../src/workers',
      ));
  });
  return copy;
}

/** Sends a request that `phone` signs to the entry file, in this environment. */
async function sendToWorker(
  phone: Phone,
  input: RequestInput,
  environment: unknown,
  how: {
    headers?: Record<string, string>;
    /** The copy of the entry file that gets it. */
    to?: typeof worker;
    /** Ends when the phone hangs up. */
    signal?: AbortSignal;
    /** What the entry file asks Cloudflare to keep going for. */
    waitUntil?: (work: Promise<unknown>) => void;
  } = {},
): Promise<Answer> {
  const request = signedBy(phone, input);
  const response = await (how.to ?? worker).fetch(
    new Request(`https://api.example.test${request.path}`, {
      method: request.method,
      headers: { ...how.headers, ...request.headers },
      ...(request.body.length > 0 ? { body: request.body } : {}),
      signal: how.signal,
    }),
    environment as never,
    {
      waitUntil: how.waitUntil ?? (() => undefined),
      passThroughOnException: () => undefined,
      props: {},
    },
  );
  const text = await response.text();
  try {
    return { status: response.status, body: JSON.parse(text) };
  } catch {
    return { status: response.status, body: text };
  }
}

test('[ACCOUNTS-12.1] the deployed API refuses every sign-in with Google, whatever its environment or a request says', async () => {
  setTime(Math.floor(Date.now() / 1000) * 1000);
  const taylor = await accountPhone(TAYLOR);
  const google: SignInInput = { provider: 'google' };
  for (const value of [
    GOOGLE_APP,
    [GOOGLE_APP],
    JSON.stringify([GOOGLE_APP]),
  ]) {
    const answer = await sendToWorker(
      taylor,
      signInOf(taylor, google),
      environmentWith(value),
      {
        headers: {
          'x-google-client-id': GOOGLE_APP,
          'x-google-client-ids': GOOGLE_APP,
          authorization: `Bearer ${GOOGLE_APP}`,
        },
      },
    );
    expect([value, answer]).toEqual([value, refusedFor('token')]);
  }
  expect(timesAsked('google')).toBe(0);

  // Nothing else was wrong with them: a sign-in with Apple is taken there.
  expect(
    await sendToWorker(taylor, signInOf(taylor), environmentWith(undefined)),
  ).toEqual(DONE);
  expect(await ask(taylor)).toEqual(linkedTo('apple', now()));
});

/** Something that ends when the test says so. */
function step() {
  let take!: () => void;
  const taken = new Promise<void>((resolve) => {
    take = resolve;
  });
  return { taken, take };
}

// When the connection of a phone breaks, Cloudflare ends the work of its request, all but
// what the Worker has handed to `waitUntil` by then. In this process nothing ends by itself,
// so the test looks at what was handed over: it has to be all of the asking.
test('[ACCOUNTS-24.1] what the deployed API has begun to ask goes on to its end when the phone that made it ask hangs up', async () => {
  setTime(Math.floor(Date.now() / 1000) * 1000);
  const to = newWorker();
  const environment = environmentWith(undefined);
  const taylor = await accountPhone(TAYLOR);
  const casey = await accountPhone(CASEY);
  const [headers, rest] = [step(), step()];
  answersWith('apple', () =>
    headers.taken.then(() => ({ restAfter: rest.taken })),
  );
  const phone = new AbortController();
  const handed: Promise<unknown>[] = [];
  const first = sendToWorker(taylor, signInOf(taylor), environment, {
    to,
    signal: phone.signal,
    waitUntil: (work) => void handed.push(work),
  }).catch(() => undefined);
  await askedTimes(1);
  phone.abort();
  let goesOn = true;
  const kept = Promise.all(handed).finally(() => {
    goesOn = false;
  });
  kept.catch(() => undefined);
  for (const [what, next] of Object.entries({ headers, rest })) {
    await sleep(200);
    expect([`waits for the ${what}`, goesOn]).toEqual([
      `waits for the ${what}`,
      true,
    ]);
    next.take();
  }
  await kept;
  // Whether the first sign-in is taken as well is nobody's business: its phone is gone.
  await first;

  answersWith('apple', () => 'unreachable');
  expect(
    await sendToWorker(
      casey,
      signInOf(casey, { sub: CASEYS_APPLE }),
      environment,
      { to },
    ),
  ).toEqual(DONE);
  expect(timesAsked()).toBe(1);
});
