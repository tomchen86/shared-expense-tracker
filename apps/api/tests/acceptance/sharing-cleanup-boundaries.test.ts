import { randomBytes, randomUUID } from 'node:crypto';
import postgres from 'postgres';
import { app } from '../../src/app';
import { ipHashOf } from '../../src/sharing/ip';
import {
  HOME,
  ROOMY_USAGE,
  T,
  TAYLOR,
  databaseUrl,
  expectPassed,
  expectRefused,
  expectRegistered,
  fieldOf,
  newPhone,
  now,
  registered,
  registrationBy,
  send,
  setTime,
  signedBy,
  timesStored,
  useSharingApi,
  withField,
  withOneBitChanged,
  type Answer,
  type SentRequest,
} from './sharing-api';
import { expectLeft, leave } from './sharing-removal-api';
import {
  BRISBANE,
  NOT_A_MEMBER,
  createGroup,
  download,
  expectCreated,
  expectGroupRefused,
} from './sync-api';
import { DAY, cleanUpAt } from './sync-cleanup-api';

const ipHashKey = randomBytes(32).toString('hex');
useSharingApi({ ipHashKey });

const HOUR = 3_600_000;
const replayed = { error: 'replayed' } as const;
const tooManyRegistrations = { error: 'too-many-registrations' } as const;
const tooManyGroups = (retryAfterMs: number) =>
  ({ error: 'too-many-groups', retryAfterMs }) as const;

const unexpected = async (): Promise<never> => {
  throw new Error('Unexpected room or owner notification');
};

// A request meets a cleanup whose time is one millisecond later (#454): the request reads
// the API's time, and the cleanup commits before the request next asks the database
// anything. The request goes to the app as an entry file hands it over, with a database
// client of one connection and a clock of its own; the cleanup runs on the test's own
// client. When the clock is read, the test reserves the next free turn on the request's
// connection and gives it back once the cleanup has committed. That interrupts no
// transaction that is under way and looks at no SQL, and nothing waits for a time to pass.
// A request whose check has already had its turn may be answered before the cleanup
// commits: every test takes each answer the requirements allow.
async function acrossCleanup(
  request: SentRequest,
  boundary: number,
  earlierTicks = 0,
) {
  const client = postgres(databaseUrl(), { max: 1, fetch_types: false });
  const order: string[] = [];
  let readings = 0;
  let barrier: Promise<void> | undefined;
  const clock = () => {
    readings++;
    if (barrier) return boundary;
    if (earlierTicks-- > 0) return boundary - 1;
    order.push('clock');
    const turn = client.reserve();
    // Start cleanup on the next microtask, once this time has been returned.
    barrier = Promise.resolve().then(async () => {
      try {
        order.push('cleanup started');
        await cleanUpAt(boundary);
        order.push('cleanup committed');
      } finally {
        (await turn).release();
      }
    });
    // The finally block below reports a failure, even if it precedes the answer.
    void barrier.catch(() => undefined);
    return boundary - 1;
  };

  try {
    const { path, method, headers, body } = request;
    const response = await app.fetch(
      new Request(`http://localhost${path}`, {
        method,
        headers,
        ...(body.length ? { body } : {}),
      }),
      {
        sql: client,
        now: clock,
        appLinks: {},
        ipHash: () => ipHashOf(ipHashKey, HOME),
        rooms: { join: unexpected, joinGroup: unexpected, tell: unexpected },
        usage: {
          configuration: ROOMY_USAGE,
          notices: { openIssue: unexpected },
          afterAnswer: () => undefined,
        },
      },
    );
    order.push('answered');
    // As `send` reads an answer: parsed when it is JSON, and as text when it is not.
    const text = await response.text();
    let answered: unknown = text;
    try {
      answered = JSON.parse(text);
    } catch {
      // Not JSON: the text is the body.
    }
    const answer: Answer = { status: response.status, body: answered };
    return { answer, order, readings };
  } finally {
    try {
      await barrier;
    } finally {
      await client.end();
    }
  }
}

// A protected request can be answered before cleanup commits. Either way
// cleanup must have started while the HTTP request was in flight.
function expectOverlap(order: string[]) {
  expect(order.slice(0, 2)).toEqual(['clock', 'cleanup started']);
  expect(order).toContain('cleanup committed');
  expect(order).toContain('answered');
}

test('[SHARING-31.2] [SYNC-143.1] a request sent for the first time passes the checks while a cleanup runs, and is recorded', async () => {
  const taylor = await registered(TAYLOR);
  setTime(T + 600_000);
  const request = signedBy(taylor);
  const boundary = T + 600_001;

  const { answer, order } = await acrossCleanup(request, boundary);

  expectOverlap(order);
  expectPassed(answer);
  setTime(boundary);
  expectRefused(await send(request), replayed);
});

test('[SHARING-36.1] [SYNC-143.1] a copy in flight when cleanup crosses 600,000 ms cannot create the group again', async () => {
  const taylor = await registered(TAYLOR);
  const original = signedBy(taylor, {
    method: 'PUT',
    path: `/groups/${BRISBANE}`,
    timestampMs: T + 300_000,
  });
  const nonce = Buffer.from(fieldOf(original, 'nonce'), 'hex');
  expectCreated(await send(original), BRISBANE);
  // A second execution is visible: the ID is free again.
  expectLeft(await leave(taylor, BRISBANE), taylor);
  expectGroupRefused(await download(taylor, BRISBANE, 0), NOT_A_MEMBER);
  setTime(T + 600_000);
  await cleanUpAt(now());
  expect(await timesStored(nonce)).toBe(1);
  expectRefused(await send(original), replayed);

  const boundary = T + 600_001;
  const { answer, order } = await acrossCleanup(original, boundary);
  setTime(boundary);
  const membership = await download(taylor, BRISBANE, 0);
  const stored = await timesStored(nonce);
  expectOverlap(order);
  const clock = { error: 'clock', serverTimeMs: boundary };
  expect(
    [replayed, clock].map((body) => ({
      answer: { status: 401, body },
      membership: { status: 403, body: NOT_A_MEMBER },
      stored: 0,
    })),
  ).toContainEqual({ answer, membership, stored });
  expectRefused(await send(original), {
    error: 'clock',
    serverTimeMs: boundary,
  });
  expectCreated(await createGroup(taylor, BRISBANE), BRISBANE);
});

test('[SHARING-31.2] [SHARING-36.1] [SYNC-143.1] a copy in flight when cleanup crosses 600,000 ms is refused as replayed or for its clock, not for the device limit that comes after them', async () => {
  const taylor = await registered(TAYLOR);
  const first = signedBy(taylor, { timestampMs: T + 300_000 });
  expectPassed(await send(first));
  setTime(T + 600_000);
  for (let i = 0; i < 60; i++) expectPassed(await send(signedBy(taylor)));
  const changed = withField(
    first,
    'signature',
    withOneBitChanged(fieldOf(first, 'signature')),
  );
  await cleanUpAt(now());
  expectRefused(await send(first), replayed);
  const fresh = signedBy(taylor);
  expectRefused(await send(fresh), {
    error: 'too-many-requests',
    retryAfterMs: 60_000,
  });
  const { answer, order } = await acrossCleanup(first, now() + 1);
  expectOverlap(order);
  setTime(now() + 1);
  expectRefused(await send(changed), { error: 'signature' });
  expectRefused(await send(first), { error: 'clock', serverTimeMs: now() });
  expectRefused(await send(fresh), {
    error: 'too-many-requests',
    retryAfterMs: 59_999,
  });
  setTime(T + 660_000);
  expectPassed(await send(fresh));
  expect([
    { status: 401, body: replayed },
    { status: 401, body: { error: 'clock', serverTimeMs: T + 600_001 } },
  ]).toContainEqual(answer);
});

test('[SHARING-41.1] [SYNC-144.1] registers a new device under the IP limit while a cleanup crosses the hour', async () => {
  const next = newPhone();
  setTime(T + HOUR - 1);

  const { answer, order } = await acrossCleanup(registrationBy(next), T + HOUR);

  expectOverlap(order);
  expectRegistered(answer, next);
});

test('[SHARING-41.1] [SYNC-144.1] the registration crossing the hour cannot free an IP slot a millisecond early next hour', async () => {
  for (let i = 0; i < 30; i++) await registered();
  const next = newPhone();
  setTime(T + HOUR - 1);
  await cleanUpAt(now());
  expectRefused(
    await send(registrationBy(next, { timestampMs: now() - 300_001 })),
    { error: 'clock', serverTimeMs: now() },
  );
  expectRefused(await send(registrationBy(next)), tooManyRegistrations);

  const { answer, order } = await acrossCleanup(registrationBy(next), T + HOUR);
  expectOverlap(order);
  setTime(T + HOUR);
  // A refusal before cleanup and an acceptance after it both leave one
  // registration at the hour once the former is retried.
  if (answer.status === 429) {
    expectRefused(answer, tooManyRegistrations);
    expectRefused(await send(signedBy(next)), { error: 'signature' });
    expectRegistered(await send(registrationBy(next)), next);
  } else {
    expectRegistered(answer, next);
  }
  expectPassed(await send(signedBy(next)));
  for (let i = 1; i < 30; i++) await registered();
  expectRegistered(await send(registrationBy(next)), next);
  const last = newPhone();
  setTime(T + 2 * HOUR - 1);
  const early = await send(registrationBy(last));
  setTime(T + 2 * HOUR);
  expectRegistered(await send(registrationBy(last)), last);
  expectRefused(early, tooManyRegistrations);
});

test('[SYNC-378.1] [SYNC-379.1] creates a group under the limit while a cleanup crosses the day', async () => {
  const phone = await registered();
  const id = randomUUID();
  setTime(T + DAY - 1);

  const { answer, order } = await acrossCleanup(
    signedBy(phone, { method: 'PUT', path: `/groups/${id}` }),
    T + DAY,
  );

  expectOverlap(order);
  expectCreated(answer, id);
});

test('[SYNC-378.1] [SYNC-379.1] a creation crossing the day cannot free a slot a millisecond early next day', async () => {
  // The signature and the group quota can use different times. Move the
  // boundary through all times observed on an otherwise identical refusal.
  // The control bounds the sweep without prescribing a number of clock reads.
  const outcomes: Answer[] = [];
  let positions = 1;
  for (let earlier = 0; earlier < positions; earlier++) {
    const start = T + earlier * 2 * DAY;
    setTime(start);
    const phone = await registered();
    for (let i = 0; i < 5; i++) {
      const id = randomUUID();
      expectCreated(await createGroup(phone, id), id);
    }
    const next = randomUUID();
    setTime(start + DAY - 1);
    await cleanUpAt(now());
    const request = () =>
      signedBy(phone, { method: 'PUT', path: `/groups/${next}` });
    const control = await acrossCleanup(request(), start + DAY, Infinity);
    expectGroupRefused(control.answer, tooManyGroups(1));
    if (earlier === 0) positions = control.readings;
    const { answer, order } = await acrossCleanup(
      request(),
      start + DAY,
      earlier,
    );
    expectOverlap(order);
    setTime(start + DAY);
    if (answer.status === 429) {
      expectGroupRefused(answer, tooManyGroups(1));
      expectGroupRefused(await download(phone, next, 0), NOT_A_MEMBER);
      expectCreated(await createGroup(phone, next), next);
    } else {
      expectCreated(answer, next);
    }
    for (let i = 1; i < 5; i++) {
      const id = randomUUID();
      expectCreated(await createGroup(phone, id), id);
    }
    const last = randomUUID();
    setTime(start + 2 * DAY - 1);
    outcomes.push(await createGroup(phone, last));
    setTime(start + 2 * DAY);
    expectCreated(await createGroup(phone, last), last);
  }
  expect(outcomes.length).toBeGreaterThan(0);
  for (const early of outcomes) expectGroupRefused(early, tooManyGroups(1));
});
