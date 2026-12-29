import {
  CASEYS_APPLE,
  DONE,
  EMAIL,
  GOOGLE_APP,
  HOUR,
  MINUTE,
  NAME,
  SECOND,
  TAYLORS_APPLE,
  TAYLORS_GOOGLE,
  accountPhone,
  answered,
  answersWith,
  ask,
  bodyOf,
  contents,
  keepEveryAccount,
  logged,
  refuseMoreAccounts,
  refusedFor,
  serverWithGoogle,
  signIn,
  signInOf,
  signInWith,
  signInWithToken,
  sendAs,
  signOut,
  tokenOf,
  useAccountsApi,
  type AccountPhone,
  type SignInInput,
} from './accounts-api';
import {
  CASEY,
  HOME,
  TAYLOR,
  now,
  plainDigestsOf,
  send,
  setTime,
  signedBy,
  timesStored,
  type Contents,
} from './sharing-api';
import { rowsHolding } from './sync-api';

// What the API keeps of a sign-in, and what it writes down (ADR-0101). Every token here
// carries an e-mail address and a name beside the ID of the account.

useAccountsApi();

/**
 * What the database holds beyond `before`: the values of each row that is new, sorted, a
 * time in seconds or as a date written in milliseconds. Checks that nothing it held then
 * has changed.
 */
async function addedSince(before: Contents): Promise<string[][]> {
  const added: string[][] = [];
  for (const [table, rows] of Object.entries(await contents())) {
    const held = before[table] ?? [];
    expect(rows).toEqual(expect.arrayContaining(held));
    for (const row of rows.filter((each) => !held.includes(each))) {
      added.push(
        Object.values(JSON.parse(row) as object)
          .map((value) => {
            const text = String(value);
            if (text.startsWith('date:')) {
              return String(Date.parse(text.slice('date:'.length)));
            }
            return /^\d{10}$/.test(text) ? `${text}000` : text;
          })
          .sort(),
      );
    }
  }
  return added;
}

const record = (...values: (string | number)[]) => values.map(String).sort();

describe('ACCOUNTS-27.1', () => {
  test('[ACCOUNTS-27.1] a sign-in leaves one record of four values, and nothing else', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const before = await contents();
    setTime(T + 5 * SECOND);
    expect(
      await signIn(taylor, { startedAtMs: T, issuedAtMs: T + 2 * SECOND }),
    ).toEqual(DONE);
    expect(await addedSince(before)).toEqual([
      record('apple', TAYLORS_APPLE, TAYLOR, T + 2 * SECOND),
    ]);
  });

  test('[ACCOUNTS-27.1] after another sign-in there is still one record of four values', async () => {
    const T = now();
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const before = await contents();
    const later: [SignInInput, string, string][] = [
      [{}, 'apple', TAYLORS_APPLE],
      [{}, 'apple', TAYLORS_APPLE],
      [{ sub: CASEYS_APPLE }, 'apple', CASEYS_APPLE],
      [{ provider: 'google' }, 'google', TAYLORS_GOOGLE],
    ];
    for (const [round, [input, provider, sub]] of later.entries()) {
      setTime(T + round * MINUTE);
      expect(await signIn(taylor, input, google)).toEqual(DONE);
      expect(await addedSince(before)).toEqual([
        record(provider, sub, TAYLOR, T + round * MINUTE),
      ]);
    }
    expect(await signOut(taylor)).toEqual(DONE);
    expect(await contents()).toEqual(before);
  });
});

describe('SHARING-42.3', () => {
  test('[SHARING-42.3] a phone that signs in leaves its account there, and neither its IP, a plain digest of it, nor another header', async () => {
    const casey = await accountPhone(CASEY);
    const request = signedBy(casey, signInOf(casey, { sub: CASEYS_APPLE }));
    const headers = { ...request.headers, 'user-agent': 'CaseysPhone/1.0' };
    expect(await send({ ...request, headers })).toEqual(DONE);

    expect(await rowsHolding(CASEYS_APPLE, CASEY)).toBe(1);
    const address = Uint8Array.of(203, 0, 113, 7);
    for (const trace of [
      HOME,
      address,
      ...plainDigestsOf(HOME),
      ...plainDigestsOf(address),
      'CaseysPhone',
    ]) {
      expect(await timesStored(trace)).toBe(0);
    }
  });
});

describe('ACCOUNTS-28.1', () => {
  /** Checks that nothing out of these tokens, or of who sent them, is in the log or in an answer. */
  function expectNothingOf(tokens: string[], phones: AccountPhone[]) {
    const secrets = tokens.flatMap((token) => {
      const parts = token.split('.');
      const claims = JSON.parse(
        Buffer.from(parts[1]!, 'base64url').toString(),
      ) as Record<string, string>;
      return [...parts, claims.sub!, claims.nonce!];
    });
    const said = { log: logged(), answers: answered() };
    expect(said.answers).not.toBe('');
    const ofPhones = phones.flatMap(({ boxKey, deviceId }) => [
      boxKey,
      deviceId,
    ]);
    for (const secret of [...secrets, EMAIL, NAME, HOME, ...ofPhones]) {
      expect(secret).not.toBe('');
      expect(said.log).not.toContain(secret);
      expect(said.answers).not.toContain(secret);
    }
  }

  test('[ACCOUNTS-28.1] the API logs nothing when it takes or refuses, and no answer has anything of a sign-in', async () => {
    const T = now();
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    const tokens: string[] = [];
    const signInAs = async (phone: AccountPhone, input: SignInInput = {}) => {
      const token = tokenOf(phone, input);
      tokens.push(token);
      return signInWithToken(phone, token, input, google);
    };
    expect(await signInAs(taylor)).toEqual(DONE);
    expect(await signInAs(taylor)).toEqual(DONE);
    expect(await signInAs(casey, { provider: 'google' })).toEqual(DONE);
    // Refused for the request: a fifth field beside a right token.
    const body = { ...bodyOf(taylor, tokenOf(taylor)), more: EMAIL };
    tokens.push(body.token);
    expect(await sendAs(taylor, signInWith(body), google)).toEqual(
      refusedFor('request'),
    );
    // For the token: before its key is needed, for its signature, and as an older one.
    setTime(T + MINUTE);
    for (const input of [
      { claims: { aud: GOOGLE_APP } },
      { claims: { sub: `${TAYLORS_APPLE} ` } },
      { how: () => new Uint8Array(256) },
      { issuedAtMs: T - SECOND },
    ]) {
      expect(await signInAs(taylor, input)).toEqual(refusedFor('token'));
    }
    // As in use, and because the keys cannot be had.
    expect(await signInAs(casey)).toEqual(refusedFor('in-use'));
    setTime(T + HOUR);
    for (const answer of ['unreachable', { text: 'not JSON' }] as const) {
      answersWith('apple', () => answer);
      expect(await signInAs(taylor)).toEqual(refusedFor('unavailable'));
      setTime(now() + HOUR);
    }
    expect((await ask(taylor)).status).toBe(200);
    expect(await signOut(taylor)).toEqual(DONE);
    expectNothingOf(tokens, [taylor, casey]);
    expect(logged()).toBe('');
  });

  test('[ACCOUNTS-28.1] nothing of a sign-in is in the log or in the answer when the database refuses to store or to delete its record', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    const tokens = [tokenOf(taylor), tokenOf(casey, { sub: CASEYS_APPLE })];
    expect(await signInWithToken(taylor, tokens[0]!)).toEqual(DONE);
    await refuseMoreAccounts(TAYLORS_APPLE);
    const answer = await signInWithToken(casey, tokens[1]!);
    expect(answer.status).toBe(500);
    // Again as the linked phone, whose record the database does not let change.
    setTime(T + MINUTE);
    const later = tokenOf(taylor);
    expect((await signInWithToken(taylor, later)).status).toBe(500);
    // And when it signs out.
    await keepEveryAccount(TAYLORS_APPLE);
    expect((await signOut(taylor)).status).toBe(500);
    expectNothingOf([...tokens, later], [taylor, casey]);
  });
});
