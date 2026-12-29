import {
  CASEYS_APPLE,
  DONE,
  HOUR,
  LINKED_TO_NONE,
  SECOND,
  SIGN_OUT,
  TAYLORS_APPLE,
  accountPhone,
  ask,
  contents,
  linkedTo,
  placeOf,
  refusedFor,
  sendAs,
  serverWithGoogle,
  signIn,
  signInOf,
  useAccountsApi,
  type AccountPhone,
} from './accounts-api';
import {
  now,
  setTime,
  signedBy,
  sql,
  type Answer,
  type RequestInput,
} from './sharing-api';
import {
  gatedClient,
  openOnce,
  sendThrough,
  useGates,
} from './sharing-gate-api';
import { rowsHolding } from './sync-api';

// Requests that touch the same account or the same phone at the same moment
// (ACCOUNTS-9.1). Sent together they hardly ever meet: one server's requests share its few
// connections, and those of one phone take turns at the checks on signed requests. So one
// of them goes to the app through a gate (sharing-gate-api.ts) that holds it before one of
// its turns on the database, and what the others send goes to the API meanwhile; the gate
// opens once that is answered or waits for the held one. A round that holds nothing counts
// the turns, and then a round runs for each of them.

useGates();
useAccountsApi();

/** Requests that meet, and what may become of them. */
interface Meeting {
  held: [AccountPhone, RequestInput];
  /** What is sent meanwhile: one request, or several one after the other. */
  free: [AccountPhone, RequestInput][];
  /** Checks what is left, and says which came first, the held one or the other. */
  first(
    held: Answer,
    free: Answer,
    ...after: Answer[]
  ): Promise<'held' | 'free' | 'either'>;
}

/** Runs one round, with the held request stopped before its turn numbered `before`. */
async function meet({ held, free, first }: Meeting, before: number) {
  const gate = await gatedClient();
  try {
    gate.closeBefore(before);
    const heldAnswer = sendThrough(gate, signedBy(...held), { now });
    const reached = await Promise.race([
      gate.held.then(() => true),
      heldAnswer.then(
        () => false,
        () => false,
      ),
    ]);
    const sendFree = async () => {
      const answers: Answer[] = [];
      for (const request of free) answers.push(await sendAs(...request));
      return answers;
    };
    const freeAnswers = sendFree();
    await openOnce(gate, freeAnswers);
    const [answer, ...after] = await freeAnswers;
    const came = await first(await heldAnswer, answer!, ...after);
    return { reached, turns: gate.queries(), came };
  } finally {
    await gate.end();
  }
}

/**
 * Lets the requests meet at each turn of the held one, each round with phones and accounts
 * of its own, and resolves with which came first in each round. The first round holds
 * nothing, so the held request is done before the others start; the second holds it before
 * its first turn, so the others are done before it.
 */
async function atEachTurn(prepare: () => Promise<Meeting>) {
  const control = await meet(await prepare(), Infinity);
  expect(control.reached).toBe(false);
  expect(control.turns).toBeGreaterThan(1);
  const came = [control.came];
  for (let turn = 0; turn < control.turns; turn += 1) {
    // An hour a round: the rounds' registrations do not add up against the address.
    setTime(now() + HOUR);
    const met = await meet(await prepare(), turn);
    // It was really stopped there while the other ran.
    expect([turn, met.reached]).toEqual([turn, true]);
    came.push(met.came);
  }
  return came;
}

/** Checks that the one record of the account `sub` names this phone, or that it has none. */
async function expectRecord(sub: string, phone: AccountPhone | undefined) {
  expect(await rowsHolding(sub)).toBe(phone ? 1 : 0);
  if (phone) expect(await rowsHolding(sub, phone.deviceId)).toBe(1);
}

/**
 * Which of two sign-ins of one phone came first, where `newerIs` tells which of them had the
 * newer token. That one is taken in either case, the older one only when it came first.
 */
function firstOfTwo(older: Answer, newer: Answer, newerIs: 'held' | 'free') {
  expect(newer).toEqual(DONE);
  if (older.status !== 200) {
    expect(older).toEqual(refusedFor('token'));
    return newerIs;
  }
  expect(older).toEqual(DONE);
  return newerIs === 'held' ? 'free' : 'held';
}

let rounds = 0;
/** Two accounts that no round before had. */
const newAccounts = () => {
  rounds += 1;
  return [`${TAYLORS_APPLE}.${rounds}`, `${CASEYS_APPLE}.${rounds}`] as const;
};

describe('ACCOUNTS-9.1', () => {
  test('[ACCOUNTS-9.1] two phones sign in to one new account: one is linked, the other is told that it is in use', async () => {
    const came = await atEachTurn(async () => {
      const [sub] = newAccounts();
      const [taylor, casey] = [await accountPhone(), await accountPhone()];
      return {
        held: [taylor, signInOf(taylor, { sub })],
        free: [[casey, signInOf(casey, { sub })]],
        first: async (held, free) => {
          const heldFirst = held.status === 200;
          expect([held, free]).toEqual(
            heldFirst
              ? [DONE, refusedFor('in-use')]
              : [refusedFor('in-use'), DONE],
          );
          await expectRecord(sub, heldFirst ? taylor : casey);
          return heldFirst ? 'held' : 'free';
        },
      };
    });
    expect(came.slice(0, 2)).toEqual(['held', 'free']);
  }, 60_000);

  test.each([
    ['the earlier one is held', 0],
    ['the later one is held', 1],
  ])(
    '[ACCOUNTS-9.1] one phone signs in to two accounts: it ends with the later one, %s',
    async (_, later) => {
      const came = await atEachTurn(async () => {
        const subs = newAccounts();
        const phone = await accountPhone();
        const signInTo = (number: 0 | 1): [AccountPhone, RequestInput] => [
          phone,
          signInOf(phone, {
            sub: subs[number],
            issuedAtMs: now() + number * SECOND,
          }),
        ];
        return {
          held: signInTo(later ? 1 : 0),
          free: [signInTo(later ? 0 : 1)],
          first: async (held, free) => {
            await expectRecord(subs[0], undefined);
            await expectRecord(subs[1], phone);
            expect(await ask(phone)).toEqual(linkedTo('apple', now() + SECOND));
            return later
              ? firstOfTwo(free, held, 'held')
              : firstOfTwo(held, free, 'free');
          },
        };
      });
      expect(came.slice(0, 2)).toEqual(['held', 'free']);
    },
    60_000,
  );

  test("[ACCOUNTS-9.1] two phones sign in to each other's account: both are told that it is in use, and nothing changes", async () => {
    await atEachTurn(async () => {
      const [taylors, caseys] = newAccounts();
      const [taylor, casey] = [await accountPhone(), await accountPhone()];
      const linkedAt = now();
      expect(await signIn(taylor, { sub: taylors })).toEqual(DONE);
      expect(await signIn(casey, { sub: caseys })).toEqual(DONE);
      setTime(linkedAt + 60 * SECOND);
      return {
        held: [taylor, signInOf(taylor, { sub: caseys })],
        free: [[casey, signInOf(casey, { sub: taylors })]],
        first: async (held, free) => {
          expect([held, free]).toEqual([
            refusedFor('in-use'),
            refusedFor('in-use'),
          ]);
          await expectRecord(taylors, taylor);
          await expectRecord(caseys, casey);
          for (const phone of [taylor, casey]) {
            expect(await ask(phone)).toEqual(linkedTo('apple', linkedAt));
          }
          return 'either';
        },
      };
    });
  }, 60_000);

  const signsOut = () => SIGN_OUT;
  const movesOn = (phone: AccountPhone, next: string) =>
    signInOf(phone, { sub: next });
  test.each([
    ['signs out', 'held', signsOut],
    ['signs out', 'free', signsOut],
    ['signs in to another', 'held', movesOn],
    ['signs in to another', 'free', movesOn],
  ])(
    '[ACCOUNTS-9.1] a phone %s while a second one signs in to the account it leaves (the first is %s)',
    async (_, which, leaving) => {
      const firstIsHeld = which === 'held';
      const came = await atEachTurn(async () => {
        const [sub, next] = newAccounts();
        const [taylor, casey] = [await accountPhone(), await accountPhone()];
        expect(await signIn(taylor, { sub })).toEqual(DONE);
        setTime(now() + 60 * SECOND);
        const leaves: [AccountPhone, RequestInput] = [
          taylor,
          leaving(taylor, next),
        ];
        const comes: [AccountPhone, RequestInput] = [
          casey,
          signInOf(casey, { sub }),
        ];
        return {
          held: firstIsHeld ? leaves : comes,
          free: [firstIsHeld ? comes : leaves],
          first: async (held, free) => {
            const [left, arrived] = firstIsHeld ? [held, free] : [free, held];
            expect(left).toEqual(DONE);
            expect(await ask(taylor)).toEqual(
              leaving === signsOut ? LINKED_TO_NONE : linkedTo('apple', now()),
            );
            if (arrived.status === 200) {
              expect(arrived).toEqual(DONE);
              await expectRecord(sub, casey);
              return firstIsHeld ? 'held' : 'free';
            }
            expect(arrived).toEqual(refusedFor('in-use'));
            await expectRecord(sub, undefined);
            return firstIsHeld ? 'free' : 'held';
          },
        };
      });
      expect(came.slice(0, 2)).toEqual(['held', 'free']);
    },
    60_000,
  );

  test.each([
    ['the older one is held', 0],
    ['the newer one is held', 1],
  ])(
    '[ACCOUNTS-9.1] the linked phone signs in with two more tokens: the time ends as that of the newer one, %s',
    async (_, newer) => {
      const came = await atEachTurn(async () => {
        const [sub] = newAccounts();
        const phone = await accountPhone();
        expect(await signIn(phone, { sub })).toEqual(DONE);
        setTime(now() + 60 * SECOND);
        const signInAt = (number: 0 | 1): [AccountPhone, RequestInput] => [
          phone,
          signInOf(phone, { sub, issuedAtMs: now() + number * SECOND }),
        ];
        return {
          held: signInAt(newer ? 1 : 0),
          free: [signInAt(newer ? 0 : 1)],
          first: async (held, free) => {
            await expectRecord(sub, phone);
            expect(await ask(phone)).toEqual(linkedTo('apple', now() + SECOND));
            return newer
              ? firstOfTwo(free, held, 'held')
              : firstOfTwo(held, free, 'free');
          },
        };
      });
      expect(came.slice(0, 2)).toEqual(['held', 'free']);
    },
    60_000,
  );

  const signsInAgain = (phone: AccountPhone, _: string, sub: string) =>
    signInOf(phone, { sub, issuedAtMs: now() + SECOND });
  test.each([
    ['a sign-out', signsOut],
    ['a sign-in to the account', signsInAgain],
    ['a sign-in to another account', movesOn],
  ])(
    '[ACCOUNTS-9.1] %s that is still under way when the phone signs out and a second one signs in takes nothing from the second',
    async (_, underWay) => {
      await atEachTurn(async () => {
        const [sub, next] = newAccounts();
        const [taylor, casey] = [await accountPhone(), await accountPhone()];
        expect(await signIn(taylor, { sub })).toEqual(DONE);
        setTime(now() + 60 * SECOND);
        return {
          held: [taylor, underWay(taylor, next, sub)],
          free: [
            [taylor, SIGN_OUT],
            [casey, signInOf(casey, { sub })],
          ],
          first: async (held, left, arrived) => {
            expect(left).toEqual(DONE);
            if (underWay === signsInAgain && arrived.status !== 200) {
              // The held one came between the other two, with the newer token.
              expect([held, arrived]).toEqual([DONE, refusedFor('token')]);
              await expectRecord(sub, taylor);
              return 'either';
            }
            expect(arrived).toEqual(DONE);
            await expectRecord(sub, casey);
            expect(await ask(casey)).toEqual(linkedTo('apple', now()));
            if (underWay !== signsInAgain || held.status === 200) {
              expect(held).toEqual(DONE);
            } else {
              expect(held).toEqual(refusedFor('in-use'));
            }
            return 'either';
          },
        };
      });
    },
    60_000,
  );

  test('[ACCOUNTS-9.1] the same sign-in twice at the same moment: both are taken, and there is one record', async () => {
    await atEachTurn(async () => {
      const [sub] = newAccounts();
      const phone = await accountPhone();
      const request = signInOf(phone, { sub });
      return {
        held: [phone, request],
        free: [[phone, request]],
        first: async (held, free) => {
          expect([held, free]).toEqual([DONE, DONE]);
          await expectRecord(sub, phone);
          return 'either';
        },
      };
    });
  }, 60_000);

  test('[ACCOUNTS-9.1] the database itself takes no second account for a phone and no second phone for an account', async () => {
    const google = await serverWithGoogle();
    const [taylor, casey] = [await accountPhone(), await accountPhone()];
    const [dana, evan] = [await accountPhone(), await accountPhone()];
    expect(await signIn(taylor)).toEqual(DONE);
    expect(await signIn(casey, { sub: CASEYS_APPLE })).toEqual(DONE);
    expect(await signIn(dana, { provider: 'google' }, google)).toEqual(DONE);
    const before = await contents();
    // Found by what they hold: the spec names no table and no column.
    const account = await placeOf(CASEYS_APPLE);
    const phone = await placeOf(casey.deviceId, CASEYS_APPLE);
    expect(phone.table).toBe(account.table);
    const change = (column: string, value: string) =>
      sql()`
        UPDATE ${sql()(account.table)} SET ${sql()(column)} = ${value}
        WHERE ${sql()(account.column)} = ${CASEYS_APPLE}`.then(
        ({ count }) => count,
        () => 'refused',
      );
    expect(await change(phone.column, taylor.deviceId)).toBe('refused');
    // Also when the phone's account is one at the other provider.
    expect(await change(phone.column, dana.deviceId)).toBe('refused');
    expect(await change(account.column, TAYLORS_APPLE)).toBe('refused');
    expect(await contents()).toEqual(before);
    // It was the rule that refused them: a phone and an account that are free are taken.
    expect(await change(phone.column, evan.deviceId)).toBe(1);
    expect(await change(account.column, `${CASEYS_APPLE}.free`)).toBe(1);
  });
});
