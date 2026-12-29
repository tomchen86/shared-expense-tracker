import worker from '../../src/workers';
import {
  DONE,
  GOOGLE_APP,
  accountPhone,
  ask,
  linkedTo,
  refusedFor,
  signInOf,
  timesAsked,
  useAccountsApi,
  type SignInInput,
} from './accounts-api';
import {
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

/** Sends a request that `phone` signs to the entry file, in this environment. */
async function sendToWorker(
  phone: Phone,
  input: RequestInput,
  environment: unknown,
  headers: Record<string, string> = {},
): Promise<Answer> {
  const request = signedBy(phone, input);
  const response = await worker.fetch(
    new Request(`https://api.example.test${request.path}`, {
      method: request.method,
      headers: { ...headers, ...request.headers },
      ...(request.body.length > 0 ? { body: request.body } : {}),
    }),
    environment as never,
    {
      waitUntil: () => undefined,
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
        'x-google-client-id': GOOGLE_APP,
        'x-google-client-ids': GOOGLE_APP,
        authorization: `Bearer ${GOOGLE_APP}`,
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
