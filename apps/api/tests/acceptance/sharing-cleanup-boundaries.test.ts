import { randomBytes, randomUUID } from 'node:crypto';
import { ipHashOf } from '../../src/sharing/ip';
import {
  HOME,
  T,
  comeFrom,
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
import {
  gatedClient,
  openOnce,
  sendThrough,
  useGates,
} from './sharing-gate-api';
import { expectLeft, leave } from './sharing-removal-api';
import {
  NOT_A_MEMBER,
  createGroup,
  download,
  expectCreated,
  expectGroupRefused,
} from './sync-api';
import { DAY, cleanUpAt } from './sync-cleanup-api';

const ipHashKey = randomBytes(32).toString('hex');
useGates();
useSharingApi({ ipHashKey });

const HOUR = 3_600_000;
const replayed = { error: 'replayed' } as const;
const tooManyRegistrations = { error: 'too-many-registrations' } as const;
const tooManyGroups = (retryAfterMs: number) =>
  ({ error: 'too-many-groups', retryAfterMs }) as const;

// A request meets a cleanup whose time is one millisecond later (#454). The request reads
// the API's time; from that reading on, its connection to the database is held back (see
// sharing-gate-api.ts), also inside a transaction, until the cleanup, which runs on the
// test's own client, has committed, or waits for the request's connection. So no turn the
// request takes on the database after that reading comes before one of the two, and an
// implementation that makes the cleanup wait for the request is not stopped for good.
// `earlier` readings before that one get the time before the boundary and start nothing.
// A request that needs no further turn may be answered before the cleanup commits: every
// test takes each answer the requirements allow.
async function acrossCleanup(
  request: SentRequest,
  boundary: number,
  { earlier = 0, ip = HOME }: { earlier?: number; ip?: string } = {},
) {
  const gate = await gatedClient();
  const order: string[] = [];
  let readings = 0;
  let before = earlier;
  let barrier: Promise<void> | undefined;
  const clock = () => {
    readings++;
    if (barrier) return boundary;
    if (before-- > 0) return boundary - 1;
    order.push('clock');
    gate.close();
    // Start cleanup on the next microtask, once this time has been returned.
    barrier = Promise.resolve().then(async () => {
      order.push('cleanup started');
      const cleanup = cleanUpAt(boundary).then(() => {
        order.push('cleanup committed');
      });
      if ((await openOnce(gate, cleanup)) === 'waiting') {
        order.push('cleanup waits for the request');
      }
      order.push('gate opened');
      await cleanup;
    });
    // The finally block below reports a failure, even if it precedes the answer.
    void barrier.catch(() => undefined);
    return boundary - 1;
  };

  try {
    const answer = await sendThrough(gate, request, {
      now: clock,
      ipHash: () => ipHashOf(ipHashKey, ip),
    });
    order.push('answered');
    return { answer, order, readings };
  } finally {
    try {
      await barrier;
    } finally {
      await gate.end();
    }
  }
}

// The cleanup started while the request was in flight, and the gate opened only once the
// cleanup had committed or was waiting for the request.
function expectOverlap(order: string[]) {
  expect(order.slice(0, 2)).toEqual(['clock', 'cleanup started']);
  const opened = order.indexOf('gate opened');
  expect(opened).toBeGreaterThan(1);
  expect(order.slice(2, opened).filter((step) => step !== 'answered')).toEqual([
    expect.stringMatching(/^cleanup (committed|waits for the request)$/),
  ]);
  expect(order).toContain('cleanup committed');
  expect(order).toContain('answered');
}

// The checks can read the API's time more than once, and the cleanup can follow any of
// those readings. A round runs once for each reading counted on a control of its own that
// meets no cleanup, which bounds the sweep without prescribing a number of readings. Each
// round has its own two days, its own address, and phones and requests of its own.
async function atEachReading(
  round: (at: {
    start: number;
    ip: string;
    earlier: number;
  }) => Promise<number>,
) {
  let readings = 1;
  for (let earlier = 0; earlier < readings; earlier++) {
    const start = T + earlier * 2 * DAY;
    const ip = `203.0.113.${100 + earlier}`;
    setTime(start);
    comeFrom(ip);
    const counted = await round({ start, ip, earlier });
    if (earlier === 0) readings = counted;
  }
  expect(readings).toBeGreaterThan(0);
}

test('[SHARING-31.2] [SYNC-143.1] a request sent for the first time passes the checks while a cleanup runs, and is recorded', async () => {
  await atEachReading(async ({ start, earlier }) => {
    const phone = await registered();
    setTime(start + 600_000);
    const boundary = start + 600_001;
    const control = await acrossCleanup(signedBy(phone), boundary, {
      earlier: Infinity,
    });
    expectPassed(control.answer);
    const request = signedBy(phone);

    const { answer, order } = await acrossCleanup(request, boundary, {
      earlier,
    });

    expectOverlap(order);
    expectPassed(answer);
    setTime(boundary);
    expectRefused(await send(request), replayed);
    return control.readings;
  });
});

test('[SHARING-36.1] [SYNC-143.1] a copy in flight when cleanup crosses 600,000 ms cannot create the group again', async () => {
  await atEachReading(async ({ start, earlier }) => {
    const phone = await registered();
    const group = randomUUID();
    const original = signedBy(phone, {
      method: 'PUT',
      path: `/groups/${group}`,
      timestampMs: start + 300_000,
    });
    const nonce = Buffer.from(fieldOf(original, 'nonce'), 'hex');
    expectCreated(await send(original), group);
    // A second execution is visible: the ID is free again.
    expectLeft(await leave(phone, group), phone);
    expectGroupRefused(await download(phone, group, 0), NOT_A_MEMBER);
    setTime(start + 600_000);
    await cleanUpAt(now());
    expect(await timesStored(nonce)).toBe(1);
    expectRefused(await send(original), replayed);
    const boundary = start + 600_001;
    const control = await acrossCleanup(original, boundary, {
      earlier: Infinity,
    });
    expectRefused(control.answer, replayed);

    const { answer, order } = await acrossCleanup(original, boundary, {
      earlier,
    });
    setTime(boundary);
    const membership = await download(phone, group, 0);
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
    expectCreated(await createGroup(phone, group), group);
    return control.readings;
  });
});

test('[SHARING-31.2] [SHARING-36.1] [SYNC-143.1] a copy in flight when cleanup crosses 600,000 ms is refused as replayed or for its clock, not for the device limit that comes after them', async () => {
  await atEachReading(async ({ start, earlier }) => {
    const phone = await registered();
    const first = signedBy(phone, { timestampMs: start + 300_000 });
    expectPassed(await send(first));
    setTime(start + 600_000);
    for (let i = 0; i < 60; i++) expectPassed(await send(signedBy(phone)));
    const changed = withField(
      first,
      'signature',
      withOneBitChanged(fieldOf(first, 'signature')),
    );
    await cleanUpAt(now());
    expectRefused(await send(first), replayed);
    const fresh = signedBy(phone);
    expectRefused(await send(fresh), {
      error: 'too-many-requests',
      retryAfterMs: 60_000,
    });
    const control = await acrossCleanup(first, now() + 1, {
      earlier: Infinity,
    });
    expectRefused(control.answer, replayed);

    const { answer, order } = await acrossCleanup(first, now() + 1, {
      earlier,
    });

    expectOverlap(order);
    setTime(now() + 1);
    expectRefused(await send(changed), { error: 'signature' });
    expectRefused(await send(first), { error: 'clock', serverTimeMs: now() });
    expectRefused(await send(fresh), {
      error: 'too-many-requests',
      retryAfterMs: 59_999,
    });
    setTime(start + 660_000);
    expectPassed(await send(fresh));
    expect([
      { status: 401, body: replayed },
      { status: 401, body: { error: 'clock', serverTimeMs: start + 600_001 } },
    ]).toContainEqual(answer);
    return control.readings;
  });
});

test('[SHARING-41.1] [SYNC-144.1] registers a new device under the IP limit while a cleanup crosses the hour', async () => {
  await atEachReading(async ({ start, ip, earlier }) => {
    setTime(start + HOUR - 1);
    const boundary = start + HOUR;
    const other = newPhone();
    const control = await acrossCleanup(registrationBy(other), boundary, {
      earlier: Infinity,
      ip,
    });
    expectRegistered(control.answer, other);
    const next = newPhone();

    const { answer, order } = await acrossCleanup(
      registrationBy(next),
      boundary,
      { earlier, ip },
    );

    expectOverlap(order);
    expectRegistered(answer, next);
    return control.readings;
  });
});

test('[SHARING-41.1] [SYNC-144.1] the registration crossing the hour cannot free an IP slot a millisecond early next hour', async () => {
  await atEachReading(async ({ start, ip, earlier }) => {
    for (let i = 0; i < 30; i++) await registered();
    const next = newPhone();
    setTime(start + HOUR - 1);
    await cleanUpAt(now());
    expectRefused(
      await send(registrationBy(next, { timestampMs: now() - 300_001 })),
      { error: 'clock', serverTimeMs: now() },
    );
    expectRefused(await send(registrationBy(next)), tooManyRegistrations);
    const boundary = start + HOUR;
    const control = await acrossCleanup(registrationBy(next), boundary, {
      earlier: Infinity,
      ip,
    });
    expectRefused(control.answer, tooManyRegistrations);

    const { answer, order } = await acrossCleanup(
      registrationBy(next),
      boundary,
      { earlier, ip },
    );
    expectOverlap(order);
    setTime(boundary);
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
    setTime(start + 2 * HOUR - 1);
    const early = await send(registrationBy(last));
    setTime(start + 2 * HOUR);
    expectRegistered(await send(registrationBy(last)), last);
    expectRefused(early, tooManyRegistrations);
    return control.readings;
  });
});

test('[SYNC-378.1] [SYNC-379.1] creates a group under the limit while a cleanup crosses the day', async () => {
  await atEachReading(async ({ start, earlier }) => {
    const phone = await registered();
    setTime(start + DAY - 1);
    const boundary = start + DAY;
    const creation = (id: string) =>
      signedBy(phone, { method: 'PUT', path: `/groups/${id}` });
    const other = randomUUID();
    const control = await acrossCleanup(creation(other), boundary, {
      earlier: Infinity,
    });
    expectCreated(control.answer, other);
    const id = randomUUID();

    const { answer, order } = await acrossCleanup(creation(id), boundary, {
      earlier,
    });

    expectOverlap(order);
    expectCreated(answer, id);
    return control.readings;
  });
});

test('[SYNC-378.1] [SYNC-379.1] a creation crossing the day cannot free a slot a millisecond early next day', async () => {
  // The signature and the group quota can use different times: the control is an
  // otherwise identical refusal.
  const outcomes: Answer[] = [];
  await atEachReading(async ({ start, earlier }) => {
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
    const control = await acrossCleanup(request(), start + DAY, {
      earlier: Infinity,
    });
    expectGroupRefused(control.answer, tooManyGroups(1));
    const { answer, order } = await acrossCleanup(request(), start + DAY, {
      earlier,
    });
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
    return control.readings;
  });
  expect(outcomes.length).toBeGreaterThan(0);
  for (const early of outcomes) expectGroupRefused(early, tooManyGroups(1));
});
