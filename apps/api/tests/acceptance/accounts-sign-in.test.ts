import { ACCOUNT_PATH, isAccountResponse } from '@shared-expense/domain/api';
import {
  CASEYS_APPLE,
  CASEYS_GOOGLE,
  DAY,
  DONE,
  HOUR,
  LINKED_TO_NONE,
  MINUTE,
  SECOND,
  TAYLORS_APPLE,
  TAYLORS_GOOGLE,
  accountPhone,
  ask,
  contents,
  hideAccounts,
  keepEveryAccount,
  leavingEverythingAsItWas,
  linkedTo,
  refuseMoreAccounts,
  refusedFor,
  serverWithGoogle,
  signIn,
  signInOf,
  signOut,
  sendAs,
  useAccountsApi,
} from './accounts-api';
import { CASEY, TAYLOR, now, setTime } from './sharing-api';
import { TAYLOR_TOKEN, handToken } from './sharing-push-api';
import {
  BRISBANE,
  addMember,
  answerHeaders,
  call,
  createGroup,
  download,
  event,
  expectCreated,
  expectPage,
  expectUploaded,
  relayed,
  rowsHolding,
  upload,
} from './sync-api';

// Which phone an account is linked to, and since when (ADR-0101): the first sign-in, the
// ones after it, another phone, another account, signing out and asking.

useAccountsApi();

/** Checks that the one record of the account `sub` names this phone and this time. */
async function expectRecord(sub: string, deviceId: string, atMs: number) {
  expect(await rowsHolding(sub)).toBe(1);
  expect(
    (await rowsHolding(sub, deviceId, atMs)) +
      (await rowsHolding(sub, deviceId, atMs / 1000)),
  ).toBe(1);
}

describe('ACCOUNTS-4.1', () => {
  test('[ACCOUNTS-4.1] a first sign-in links the account to the phone, with the time the token was issued', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    setTime(T + 5 * SECOND);
    expect(
      await signIn(taylor, { startedAtMs: T, issuedAtMs: T + 2 * SECOND }),
    ).toEqual(DONE);
    expect(await ask(taylor)).toEqual(linkedTo('apple', T + 2 * SECOND));
    await expectRecord(TAYLORS_APPLE, TAYLOR, T + 2 * SECOND);
  });

  test('[ACCOUNTS-4.1] a first sign-in with Google, whichever way Google writes its issuer', async () => {
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor, { provider: 'google' }, google)).toEqual(DONE);
    expect(
      await signIn(
        casey,
        {
          provider: 'google',
          sub: CASEYS_GOOGLE,
          claims: { iss: 'accounts.google.com' },
        },
        google,
      ),
    ).toEqual(DONE);
    for (const phone of [taylor, casey]) {
      expect(await ask(phone)).toEqual(linkedTo('google', now()));
    }
  });

  test('[ACCOUNTS-4.1] the same ID at the other provider, and one with a capital, are other accounts', async () => {
    const google = await serverWithGoogle();
    const [taylor, casey, dana] = [
      await accountPhone(),
      await accountPhone(),
      await accountPhone(),
    ];
    const sub = `${TAYLORS_GOOGLE}.a`;
    expect(await signIn(taylor, { sub }, google)).toEqual(DONE);
    expect(await signIn(casey, { provider: 'google', sub }, google)).toEqual(
      DONE,
    );
    expect(await signIn(dana, { sub: `${TAYLORS_GOOGLE}.A` }, google)).toEqual(
      DONE,
    );
    expect(await ask(taylor)).toEqual(linkedTo('apple', now()));
    expect(await ask(casey)).toEqual(linkedTo('google', now()));
    expect(await ask(dana)).toEqual(linkedTo('apple', now()));
  });
});

describe('ACCOUNTS-5.1', () => {
  test('[ACCOUNTS-5.1] the linked phone signs in again: the same answer, one record, and only its time is new', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + HOUR);
    expect(await signIn(taylor)).toEqual(DONE);
    await expectRecord(TAYLORS_APPLE, TAYLOR, T + HOUR);
    expect(await ask(taylor)).toEqual(linkedTo('apple', T + HOUR));
  });

  test('[ACCOUNTS-5.1] the same sign-in once more, signed anew, gets the same answer and changes nothing', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const request = signInOf(taylor, { issuedAtMs: T + 2 * SECOND });
    expect(await sendAs(taylor, request)).toEqual(DONE);
    setTime(T + MINUTE);
    expect(
      await leavingEverythingAsItWas(() => sendAs(taylor, request)),
    ).toEqual(DONE);
    expect(await ask(taylor)).toEqual(linkedTo('apple', T + 2 * SECOND));
  });

  test('[ACCOUNTS-5.1] another token of the same second gets the same answer and changes nothing', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(
      await leavingEverythingAsItWas(() =>
        signIn(taylor, { startedAtMs: T + 400, issuedAtMs: T }),
      ),
    ).toEqual(DONE);
  });
});

describe('ACCOUNTS-6.1', () => {
  test('[ACCOUNTS-6.1] a token a second older than the last one is refused, and the time stays', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    setTime(T + MINUTE);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(
      await leavingEverythingAsItWas(() =>
        signIn(taylor, { issuedAtMs: T + 59 * SECOND }),
      ),
    ).toEqual(refusedFor('token'));
    expect(await ask(taylor)).toEqual(linkedTo('apple', T + MINUTE));
  });

  test('[ACCOUNTS-6.1] an older token of an account that another phone has is refused as a token, not as in use', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    setTime(T + MINUTE);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(
      await leavingEverythingAsItWas(() =>
        signIn(casey, { issuedAtMs: T + 59 * SECOND }),
      ),
    ).toEqual(refusedFor('token'));
  });

  test('[ACCOUNTS-6.1] a token of the same second is not older: the phone moves on to its account', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(await signIn(taylor, { sub: CASEYS_APPLE })).toEqual(DONE);
    await expectRecord(CASEYS_APPLE, TAYLOR, T);
    expect(await rowsHolding(TAYLORS_APPLE)).toBe(0);
  });

  test('[ACCOUNTS-6.1] a late copy of a sign-in does not bring back the account the phone had before', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const first = signInOf(taylor);
    expect(await sendAs(taylor, first)).toEqual(DONE);
    setTime(T + MINUTE);
    expect(await signIn(taylor, { sub: CASEYS_APPLE })).toEqual(DONE);
    expect(await leavingEverythingAsItWas(() => sendAs(taylor, first))).toEqual(
      refusedFor('token'),
    );
    await expectRecord(CASEYS_APPLE, TAYLOR, T + MINUTE);
    expect(await rowsHolding(TAYLORS_APPLE)).toBe(0);
  });
});

describe('ACCOUNTS-7.1', () => {
  test('[ACCOUNTS-7.1] a second phone is refused, and the account stays with the first', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + MINUTE);
    expect(await leavingEverythingAsItWas(() => signIn(casey))).toEqual(
      refusedFor('in-use'),
    );
    expect(await ask(casey)).toEqual(LINKED_TO_NONE);
    expect(await ask(taylor)).toEqual(linkedTo('apple', T));
  });

  test('[ACCOUNTS-7.1] a second phone that has an account keeps it', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(await signIn(casey, { sub: CASEYS_APPLE })).toEqual(DONE);
    setTime(T + MINUTE);
    expect(await leavingEverythingAsItWas(() => signIn(casey))).toEqual(
      refusedFor('in-use'),
    );
    await expectRecord(TAYLORS_APPLE, TAYLOR, T);
    await expectRecord(CASEYS_APPLE, CASEY, T);
  });
});

describe('ACCOUNTS-8.1', () => {
  test('[ACCOUNTS-8.1] a phone that signs in to another account leaves the one it had, which is free again', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + MINUTE);
    expect(await signIn(taylor, { sub: CASEYS_APPLE })).toEqual(DONE);
    await expectRecord(CASEYS_APPLE, TAYLOR, T + MINUTE);
    expect(await rowsHolding(TAYLORS_APPLE)).toBe(0);
    // Also with a token older than the one Taylor's phone has now: nothing is kept of it.
    expect(await signIn(casey, { issuedAtMs: T })).toEqual(DONE);
    await expectRecord(TAYLORS_APPLE, CASEY, T);
  });

  test('[ACCOUNTS-8.1] a phone that signs in at the other provider leaves the account it had', async () => {
    const T = now();
    const google = await serverWithGoogle();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor, {}, google)).toEqual(DONE);
    setTime(T + MINUTE);
    expect(await signIn(taylor, { provider: 'google' }, google)).toEqual(DONE);
    expect(await ask(taylor)).toEqual(linkedTo('google', T + MINUTE));
    expect(await rowsHolding(TAYLORS_APPLE)).toBe(0);
    await expectRecord(TAYLORS_GOOGLE, TAYLOR, T + MINUTE);
  });

  test('[ACCOUNTS-8.1] a phone keeps the account it had when the database does not take the other one', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    await refuseMoreAccounts(TAYLORS_APPLE);
    setTime(T + MINUTE);
    const answer = await leavingEverythingAsItWas(() =>
      signIn(taylor, { sub: CASEYS_APPLE }),
    );
    expect(answer.status).toBe(500);
    expect(await ask(taylor)).toEqual(linkedTo('apple', T));
  });
});

describe('ACCOUNTS-25.1', () => {
  test('[ACCOUNTS-25.1] a phone that signs out has no account and leaves nothing of it; other phones keep theirs', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(casey, { sub: CASEYS_APPLE })).toEqual(DONE);
    const before = await contents();
    expect(await signIn(taylor)).toEqual(DONE);
    expect(await signOut(taylor)).toEqual(DONE);
    expect(await contents()).toEqual(before);
    expect(await ask(taylor)).toEqual(LINKED_TO_NONE);
    expect(await ask(casey)).toEqual(linkedTo('apple', T));
  });

  test('[ACCOUNTS-25.1] an account is free again once its phone has signed out', async () => {
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    expect(await signOut(taylor)).toEqual(DONE);
    expect(await signIn(casey)).toEqual(DONE);
    await expectRecord(TAYLORS_APPLE, CASEY, now());
  });

  test('[ACCOUNTS-25.1] a phone that signs out stays a member phone of its groups, and keeps its push token', async () => {
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
    await addMember(BRISBANE, casey);
    expect((await handToken(taylor, TAYLOR_TOKEN)).status).toBe(200);
    const before = await contents();
    expect(await signIn(taylor)).toEqual(DONE);
    expect(await signOut(taylor)).toEqual(DONE);
    expect(await contents()).toEqual(before);
    const added = event();
    expectUploaded(await upload(taylor, BRISBANE, [added]), [added], [1]);
    expectPage(await download(taylor, BRISBANE, 0), {
      events: [relayed(added, { sequence: 1, by: taylor, at: now() })],
      more: false,
    });
    const members = await call(casey, { path: `/groups/${BRISBANE}/devices` });
    expect(members.status).toBe(200);
    expect(
      (members.body as { devices: { deviceId: string }[] }).devices
        .map(({ deviceId }) => deviceId)
        .sort(),
    ).toEqual([TAYLOR, CASEY].sort());
  });

  test('[ACCOUNTS-25.1] a phone with no account signs out as well, as often as it likes', async () => {
    const taylor = await accountPhone(TAYLOR);
    await leavingEverythingAsItWas(async () => {
      expect(await signOut(taylor)).toEqual(DONE);
      expect(await signOut(taylor)).toEqual(DONE);
    });
  });

  test('[ACCOUNTS-25.1] a sign-out that the database refuses is not called done', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    await keepEveryAccount(TAYLORS_APPLE);
    const answer = await leavingEverythingAsItWas(() => signOut(taylor));
    expect(answer.status).toBe(500);
    expect(await ask(taylor)).toEqual(linkedTo('apple', T));
  });
});

describe('ACCOUNTS-26.1', () => {
  test('[ACCOUNTS-26.1] a phone that asks gets its provider and the time of its last sign-in, and nothing else', async () => {
    const T = now();
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    setTime(T + DAY / 2);
    const answer = await ask(taylor);
    expect(answer).toEqual(linkedTo('apple', T));
    expect(isAccountResponse(answer.body)).toBe(true);
  });

  test('[ACCOUNTS-26.1] a phone that never signed in is linked to none, whatever others have', async () => {
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    const answer = await ask(casey);
    expect(answer).toEqual(LINKED_TO_NONE);
    expect(isAccountResponse(answer.body)).toBe(true);
  });

  test('[ACCOUNTS-26.1] nothing on the way keeps the answer, whether the phone is linked or not', async () => {
    const taylor = await accountPhone(TAYLOR);
    const casey = await accountPhone(CASEY);
    expect(await signIn(taylor)).toEqual(DONE);
    for (const phone of [taylor, casey]) {
      const headers = await answerHeaders(phone, { path: ACCOUNT_PATH });
      expect(headers.get('cache-control')).toBe('no-store');
    }
  });

  test('[ACCOUNTS-26.1] when the database cannot be read, no phone is told that it is linked to none', async () => {
    const taylor = await accountPhone(TAYLOR);
    expect(await signIn(taylor)).toEqual(DONE);
    await hideAccounts(TAYLORS_APPLE);
    const answer = await ask(taylor);
    expect(answer.status).toBe(500);
    expect(isAccountResponse(answer.body)).toBe(false);
  });
});
