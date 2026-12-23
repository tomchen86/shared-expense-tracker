import { runMigrations } from '../../src/database/migrate';
import { migrations } from '../../src/migrations';
import { startServer, type NodeServer } from '../../src/node';
import { createTestDatabase } from '../support/database';
import { addMemberDevice } from '../support/group-members';
import {
  CASEY,
  T,
  TAYLOR,
  expectPassed,
  expectRefused,
  newPhone,
  now,
  registered,
  send,
  setTime,
  signedBy,
  usageOptions,
  type Phone,
} from './sharing-api';
import {
  approvalOf,
  approve,
  caseyAsked,
  expectApproved,
} from './sharing-decisions-api';
import { bothInBrisbane } from './sharing-invites-api';
import {
  OPPOSITE,
  UNCHANGED,
  changingSettings,
  expectSettings,
  notificationsPath,
  readingSettings,
  turn,
} from './sharing-notifications-api';
import {
  expectLeft,
  expectRotated,
  leave,
  rotate,
  rotationOf,
  threeInBrisbane,
} from './sharing-removal-api';
import {
  REPLACED,
  caseyAsksWithDanaIn,
  caseyForDana,
  expectTakenOver,
  takeOver,
} from './sharing-takeover-api';
import {
  NEW_PHONE,
  approve as approveMove,
  brisbane,
  expectApproved as expectMoveApproved,
  expectFinished,
  expectOpened,
  finish,
  finishOf,
  newId,
  open,
} from './sharing-transfers-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  REQUEST,
  TOKYO,
  addMember,
  call,
  callForHeaders,
  callOn,
  createGroup,
  expectCreated,
  expectGroupRefused,
  leavingGroupsAsTheyWere,
  useSyncApi,
} from './sync-api';
import { THIRTY_DAYS, cleanUpAt, reach } from './sync-cleanup-api';

// Which notifications a member phone wants for a group (ADR-0077): it reads and changes
// its own settings there with signed requests. What the settings do to the pushes is in
// sharing-push-uploads.test.ts and sharing-push.test.ts.

useSyncApi();

const BLAKE = 'e7f3a6c2-4b1d-4f8a-9c3e-5d6b7a8c9d0e';

/** Casey's phone, a member phone of Brisbane that Taylor's phone approved at T. */
async function caseyApproved(): Promise<[Phone, Phone]> {
  const { taylor, casey, P, S } = await caseyAsked();
  const approval = approvalOf(P, S);
  expectApproved(
    await approve(taylor, BRISBANE, casey, approval),
    casey,
    approval,
    [1],
  );
  return [taylor, casey];
}

describe('SHARING-453.1', () => {
  test('[SHARING-453.1] the phone that created the group and one that was approved into it have requests to join and repayments on, and new expenses off', async () => {
    const [taylor, casey] = await caseyApproved();

    await expectSettings(taylor, BRISBANE);
    await expectSettings(casey, BRISBANE);
  });

  test("[SHARING-453.1] a phone's settings are its own, in one group: those of another phone there and its own in another group stay as they were", async () => {
    const [taylor, casey] = await bothInBrisbane();
    expectCreated(await createGroup(taylor, TOKYO), TOKYO);
    await addMember(TOKYO, casey);

    await turn(taylor, BRISBANE, OPPOSITE);

    await expectSettings(taylor, BRISBANE, OPPOSITE);
    await expectSettings(taylor, TOKYO);
    await expectSettings(casey, BRISBANE);
    await expectSettings(casey, TOKYO);
  });

  test('[SHARING-453.1] a phone that was a member phone before the API kept settings has those of one that changed none', async () => {
    const database = await createTestDatabase();
    let server: NodeServer | undefined;
    try {
      const { sql } = database;
      const before = migrations.findIndex(
        ({ name }) => name === 'sharing/0013-add-push-language',
      );
      await runMigrations(sql, migrations.slice(0, before + 1));
      const taylor = newPhone(TAYLOR);
      await sql`
        INSERT INTO devices (id, public_key)
        VALUES (${TAYLOR}, ${Buffer.from(taylor.publicKey, 'hex')})`;
      await sql`INSERT INTO groups (id) VALUES (${BRISBANE})`;
      await addMemberDevice(sql, { groupId: BRISBANE, deviceId: TAYLOR });

      await runMigrations(sql, migrations);
      server = await startServer({
        databaseUrl: database.url,
        now,
        ...usageOptions(),
      });

      expect(await callOn(server, taylor, readingSettings(BRISBANE))).toEqual({
        status: 200,
        body: UNCHANGED,
      });
    } finally {
      await server?.close();
      await database.drop();
    }
  });

  test.each([
    [
      'left',
      async (_taylor: Phone, casey: Phone) =>
        expectLeft(await leave(casey, BRISBANE), casey),
    ],
    [
      'was removed',
      async (taylor: Phone) => {
        const removal = rotationOf([taylor], { remove: [CASEY] });
        expectRotated(await rotate(taylor, BRISBANE, removal), removal, [2]);
      },
    ],
    [
      'was counted as having left by the cleanup',
      async (taylor: Phone) => {
        // Taylor's phone has downloaded since, and Casey's has not (SYNC-152.1).
        setTime(T + THIRTY_DAYS);
        await reach(taylor, 0);
        await cleanUpAt(T + THIRTY_DAYS + 1);
      },
    ],
  ])(
    '[SHARING-453.1] [SHARING-400.3] a phone that %s and is a member phone again has the settings of one that changed none',
    async (_how, goes) => {
      const [taylor, casey] = await caseyApproved();
      await turn(casey, BRISBANE, OPPOSITE);

      await goes(taylor, casey);
      expectGroupRefused(
        await call(casey, readingSettings(BRISBANE)),
        NOT_A_MEMBER,
      );
      await addMember(BRISBANE, casey);

      await expectSettings(casey, BRISBANE);
    },
  );

  test("[SHARING-453.1] a phone that takes over another's place has the settings of one that changed none, not the other's", async () => {
    const world = await caseyAsksWithDanaIn();
    const { taylor, casey, dana } = world;
    await turn(dana, BRISBANE, OPPOSITE);
    const takeover = caseyForDana(world);

    expectTakenOver(
      await takeOver(taylor, BRISBANE, casey, takeover),
      casey,
      takeover,
      [1],
    );

    await expectSettings(casey, BRISBANE);
  });
});

describe('SHARING-454.1', () => {
  test("[SHARING-454.1] answers with the asking phone's own settings and Cache-Control: no-store, and changes nothing", async () => {
    const [taylor, casey] = await bothInBrisbane();
    await turn(casey, BRISBANE, OPPOSITE);

    const answer = await leavingGroupsAsTheyWere(() =>
      callForHeaders(taylor, readingSettings(BRISBANE)),
    );

    expect(answer.status).toBe(200);
    expect(answer.body).toEqual({
      joinRequests: true,
      newExpenses: false,
      repayments: true,
    });
    expect(answer.headers.get('cache-control')).toBe('no-store');
    await expectSettings(casey, BRISBANE, OPPOSITE);
  });
});

describe('SHARING-455.1', () => {
  test.each(['joinRequests', 'newExpenses', 'repayments'] as const)(
    '[SHARING-455.1] changes %s and no other setting; the same request again is answered the same and changes nothing',
    async (kind) => {
      const [taylor] = await bothInBrisbane();
      const changed = { [kind]: !UNCHANGED[kind] };

      await turn(taylor, BRISBANE, changed);
      await expectSettings(taylor, BRISBANE, changed);
      await leavingGroupsAsTheyWere(() => turn(taylor, BRISBANE, changed));

      // And back.
      await turn(taylor, BRISBANE, {});
      await expectSettings(taylor, BRISBANE);
    },
  );

  test('[SHARING-454.1] [SHARING-455.1] answers and stores as usual while the group needs a key rotation', async () => {
    const [taylor, casey] = await bothInBrisbane();
    expectLeft(await leave(casey, BRISBANE), casey);

    await expectSettings(taylor, BRISBANE);
    await turn(taylor, BRISBANE, { repayments: false });

    await expectSettings(taylor, BRISBANE, { repayments: false });
  });
});

describe('SHARING-456.1', () => {
  test.each([
    ['a group ID in capitals', notificationsPath(BRISBANE.toUpperCase())],
    ['a group ID that is no UUID', notificationsPath('brisbane')],
    ['a query', notificationsPath(BRISBANE, '?x=1')],
  ])(
    '[SHARING-456.1] refuses to read or to change them with %s: the request is wrong',
    async (_case, path) => {
      const [taylor] = await bothInBrisbane();
      const body = JSON.stringify({ ...UNCHANGED, newExpenses: true });

      const answers = await leavingGroupsAsTheyWere(async () => [
        await call(taylor, { path }),
        await call(taylor, { method: 'PUT', path, body }),
      ]);

      for (const answer of answers) expectRefused(answer, REQUEST);
      await expectSettings(taylor, BRISBANE);
    },
  );

  const { joinRequests, newExpenses, repayments } = OPPOSITE;
  test.each([
    ['empty', ''],
    ['text that is not JSON', 'hello'],
    ['null', 'null'],
    ['an array', '[]'],
    ['an empty object', {}],
    ['without joinRequests', { newExpenses, repayments }],
    ['without newExpenses', { joinRequests, repayments }],
    ['without repayments', { joinRequests, newExpenses }],
    [
      'with a fourth field',
      { joinRequests, newExpenses, repayments, edits: true },
    ],
    ['with 1', { joinRequests, newExpenses: 1, repayments }],
    ['with the text "true"', { joinRequests, newExpenses, repayments: 'true' }],
    ['with null', { joinRequests: null, newExpenses, repayments }],
    [
      'not in UTF-8',
      Buffer.concat([
        Buffer.from('{"joinRequests":false,"newExpenses":true,"'),
        Buffer.from([0xff]),
        Buffer.from('":false}'),
      ]),
    ],
  ])(
    '[SHARING-456.1] refuses a change whose body is %s: the request is wrong',
    async (_case, body) => {
      const [taylor] = await bothInBrisbane();

      const answer = await leavingGroupsAsTheyWere(() =>
        call(taylor, changingSettings(BRISBANE, body)),
      );

      expectRefused(answer, REQUEST);
      await expectSettings(taylor, BRISBANE);
    },
  );

  test('[SHARING-456.1] says the request is wrong before it says who is no member', async () => {
    await bothInBrisbane();
    const blake = await registered(BLAKE);

    expectRefused(
      await call(blake, { path: notificationsPath(BRISBANE, '?x=1') }),
      REQUEST,
    );
    expectRefused(await call(blake, changingSettings(BRISBANE, {})), REQUEST);
  });

  test('[SHARING-456.1] refuses a request that is not signed, or signed by a phone that never registered, for its signature', async () => {
    const [taylor] = await bothInBrisbane();
    const change = changingSettings(BRISBANE, {
      ...UNCHANGED,
      newExpenses: true,
    });

    const answers = await leavingGroupsAsTheyWere(async () => [
      await send({
        ...signedBy(taylor, readingSettings(BRISBANE)),
        headers: {},
      }),
      await send({ ...signedBy(taylor, change), headers: {} }),
      await call(newPhone(), readingSettings(BRISBANE)),
      await call(newPhone(), change),
    ]);

    for (const answer of answers) {
      expectRefused(answer, { error: 'signature' });
    }
    await expectSettings(taylor, BRISBANE);
  });
});

/** Dana's phone, in Brisbane and in Tokyo, approved the move of both that the new phone opened. */
async function danaApprovedTheMove() {
  const [taylor, , dana] = await threeInBrisbane();
  expectCreated(await createGroup(dana, TOKYO), TOKYO);
  const fresh = await registered(NEW_PHONE);
  const X = newId();
  expectOpened(await open(fresh, X), T);
  expectMoveApproved(
    await approveMove(dana, X, [brisbane(), { ...brisbane(), groupId: TOKYO }]),
    T,
  );
  return { taylor, dana, fresh, X };
}

describe('SHARING-459.1', () => {
  /** Each phone reads its settings in the group and changes them: every request is refused alike, and nothing changes. */
  async function expectNoMemberPhones(
    ...asking: (readonly [phone: Phone, groupId: string])[]
  ) {
    const answers = await leavingGroupsAsTheyWere(async () => {
      const all = [];
      for (const [phone, groupId] of asking) {
        all.push(await callForHeaders(phone, readingSettings(groupId)));
        all.push(
          await callForHeaders(
            phone,
            changingSettings(groupId, { ...UNCHANGED, newExpenses: true }),
          ),
        );
      }
      return all;
    });

    expect(answers).toHaveLength(2 * asking.length);
    for (const { status, body, headers } of answers) {
      expectGroupRefused({ status, body }, NOT_A_MEMBER);
      expect(headers.get(REPLACED)).toBeNull();
    }
  }

  test('[SHARING-459.1] refuses a phone that is no member phone of the group, one another phone took the place of, and any phone for a group nobody created, without x-replaced', async () => {
    const world = await caseyAsksWithDanaIn();
    const { taylor, casey, dana } = world;
    const takeover = caseyForDana(world);
    expectTakenOver(
      await takeOver(taylor, BRISBANE, casey, takeover),
      casey,
      takeover,
      [1],
    );
    const blake = await registered(BLAKE);

    await expectNoMemberPhones(
      [blake, BRISBANE],
      [dana, BRISBANE],
      [taylor, TOKYO],
    );
  });

  test('[SHARING-459.1] refuses a phone that has asked to join the group and that nobody has answered yet', async () => {
    const { casey } = await caseyAsked();

    await expectNoMemberPhones([casey, BRISBANE]);
  });

  test('[SHARING-459.1] refuses the new phone of a move that was approved and has not finished', async () => {
    const { fresh } = await danaApprovedTheMove();

    await expectNoMemberPhones([fresh, BRISBANE], [fresh, TOKYO]);
  });
});

describe('SHARING-457.1', () => {
  test.each(['HEAD', 'POST', 'PATCH', 'DELETE'])(
    '[SHARING-457.1] answers "not found" to a %s on the path, and changes no setting',
    async (method) => {
      const [taylor] = await bothInBrisbane();
      const withBody = method === 'POST' || method === 'PATCH';
      const { path, body } = changingSettings(BRISBANE, {
        ...UNCHANGED,
        newExpenses: true,
      });

      const answer = await leavingGroupsAsTheyWere(() =>
        call(taylor, { method, path, ...(withBody ? { body } : {}) }),
      );

      expectPassed(answer);
      await expectSettings(taylor, BRISBANE);
    },
  );
});

describe('SHARING-458.1', () => {
  test("[SHARING-458.1] a finished move gives the new phone the old phone's settings in each group, as they are when it finishes", async () => {
    const { taylor, dana, fresh, X } = await danaApprovedTheMove();
    await turn(dana, BRISBANE, OPPOSITE);
    const sent = finishOf(BRISBANE, TOKYO);

    expectFinished(await finish(fresh, X, sent), sent, [[1], [1]]);

    await expectSettings(fresh, BRISBANE, OPPOSITE);
    await expectSettings(fresh, TOKYO);
    await expectSettings(taylor, BRISBANE);
  });

  test('[SHARING-458.1] the same finish sent again leaves what the new phone has changed since', async () => {
    const { dana, fresh, X } = await danaApprovedTheMove();
    await turn(dana, BRISBANE, OPPOSITE);
    const sent = finishOf(BRISBANE, TOKYO);
    expectFinished(await finish(fresh, X, sent), sent, [[1], [1]]);
    // Neither what Dana's phone had nor what a phone starts with.
    const since = { joinRequests: false, repayments: false };
    await turn(fresh, BRISBANE, since);

    expectFinished(await finish(fresh, X, sent), sent, [[1], [1]]);

    await expectSettings(fresh, BRISBANE, since);
  });

  test("[SHARING-458.1] a refused finish leaves the old phone's settings as they were", async () => {
    const { dana, fresh, X } = await danaApprovedTheMove();
    await turn(dana, BRISBANE, OPPOSITE);

    // Tokyo is in the move, and the request leaves it out.
    const refused = await leavingGroupsAsTheyWere(() =>
      finish(fresh, X, finishOf(BRISBANE)),
    );

    expect(refused.status).toBe(400);
    await expectSettings(dana, BRISBANE, OPPOSITE);
  });
});
