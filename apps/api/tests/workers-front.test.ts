import { randomBytes, randomUUID } from 'node:crypto';
import {
  groupSocketPath,
  transferPath,
  transferSocketPath,
} from '@shared-expense/domain/api';
import { runMigrations } from '../src/database/migrate';
import { migrations } from '../src/migrations';
import { keyedIpHash } from '../src/sharing/ip';
import database from '../src/workers';
import { notedRooms, roomWorkOf } from '../src/workers-between';
import front from '../src/workers-front';
import {
  newPhone,
  registrationBy,
  signedBy,
  type Phone,
  type RequestInput,
  type SentRequest,
} from './acceptance/sharing-api';
import { useTestDatabase } from './support/database';

// The two Workers of ADR-0064 as one request passes through them, on Node: the entry file
// the phones reach, with the entry file next to the database behind its service binding
// and a namespace of rooms that only records what reaches it. The Workers runtime, the
// Durable Object and the binding itself are what tests/entries.test.ts and
// tests/rooms-check.test.ts run.

const KEY = 'a key for this test';
const ADDRESS = '203.0.113.7';
/** Headers in which a request can claim an address, none of which Cloudflare sets over it. */
const CLAIMED_ADDRESS = {
  'X-Forwarded-For': '198.51.100.9',
  'X-Real-IP': '198.51.100.9',
  'True-Client-IP': '198.51.100.9',
  Forwarded: 'for=198.51.100.9',
};
const context = {
  waitUntil: () => {},
  passThroughOnException: () => {},
  props: {},
};

const testDatabase = useTestDatabase();

/** A request that reached a room, as the room would read it. */
interface Reached {
  room: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
}

/** `key` is the Worker's secret, which `null` takes away. */
function world({ key = KEY as string | null } = {}) {
  const handedOn: Request[] = [];
  const reached: Reached[] = [];
  const env = {
    APP_LINKS: {
      iosAppIds: ['TEAM.com.example.app'],
      androidApps: [
        { packageName: 'com.example.app', certFingerprints: ['AB'] },
      ],
      iosDownloadUrl: 'https://example.com/the-iphone-app',
    },
    ...(key === null ? {} : { IP_HASH_KEY: key }),
    DATABASE_API: {
      fetch: (request: Request) => {
        handedOn.push(request.clone());
        return database.fetch(
          request,
          {
            HYPERDRIVE: { connectionString: testDatabase.url },
            // A limit no test database comes near: without one the API creates no
            // group (ADR-0065).
            DATABASE_USAGE: {
              environment: 'test',
              planBytes: 1_000_000_000_000_000,
              tellAtPercent: 70,
              refuseAtPercent: 90,
            },
          },
          context,
        );
      },
    },
    ROOMS: {
      idFromName: (name: string) => name,
      get: (id: unknown) => ({
        fetch: async (request: Request) => {
          const text = await request.text();
          reached.push({
            room: id as string,
            method: request.method,
            headers: Object.fromEntries(request.headers),
            body: text === '' ? undefined : JSON.parse(text),
          });
          return new Response(`the answer of the room ${id as string}`);
        },
      }),
    },
  };
  const send = (
    signed: SentRequest,
    headers: Record<string, string> = { 'CF-Connecting-IP': ADDRESS },
  ) =>
    front.fetch(
      new Request(`https://api.test${signed.path}`, {
        method: signed.method,
        headers: { ...signed.headers, ...headers },
        ...(signed.body.length > 0 ? { body: signed.body } : {}),
      }),
      env,
      context,
    );
  const by = (phone: Phone, input: RequestInput = {}) =>
    send(signedBy(phone, { ...input, timestampMs: Date.now() }));
  return { env, handedOn, reached, send, by };
}

async function registered(send: ReturnType<typeof world>['send']) {
  const phone = newPhone();
  const answer = await send(registrationBy(phone, { timestampMs: Date.now() }));
  expect(answer.status).toBe(200);
  return phone;
}

test('the Worker in front answers the three routes of an invite link itself, with its own app-link binding', async () => {
  const { env, handedOn, reached } = world();
  const get = (path: string) =>
    front.fetch(new Request(`https://api.test${path}`), env, context);

  const apple = await get('/.well-known/apple-app-site-association');
  const android = await get('/.well-known/assetlinks.json');
  const page = await get('/i/a-code');

  expect([apple.status, android.status, page.status]).toEqual([200, 200, 200]);
  expect(await apple.json()).toMatchObject({
    applinks: { details: [{ appIDs: ['TEAM.com.example.app'] }] },
  });
  expect(await android.json()).toMatchObject([
    {
      target: {
        package_name: 'com.example.app',
        sha256_cert_fingerprints: ['AB'],
      },
    },
  ]);
  expect(await page.text()).toContain('https://example.com/the-iphone-app');
  // None was handed on: the Worker behind has no app-link binding to answer them with.
  expect(handedOn).toEqual([]);
  expect(reached).toEqual([]);
});

test('a request the Worker in front does not answer goes on as the phone sent it, and its answer comes back as it is', async () => {
  await runMigrations(testDatabase.sql, migrations);
  const { handedOn, send } = world();
  const unsigned = { method: 'POST', path: '/i/a', body: new Uint8Array(0) };

  const response = await send({ ...unsigned, headers: { 'X-Other': 'kept' } });

  // A method the route of an invite link does not take is checked like any request.
  expect([response.status, await response.json()]).toEqual([
    401,
    { error: 'signature' },
  ]);
  expect(handedOn).toHaveLength(1);
  expect(handedOn[0].method).toBe('POST');
  expect(handedOn[0].url).toBe('https://api.test/i/a');
  expect(handedOn[0].headers.get('x-other')).toBe('kept');
});

test('no header that only the two Workers set reaches a phone, on an answer with work for the rooms or without', async () => {
  const { env, reached } = world();
  const rooms = JSON.stringify({ tell: [['a group', []]] });
  const answers: Record<string, string>[] = [
    { 'X-Api-Later': 'of a Worker behind deployed later', 'X-Kept': 'kept' },
    { 'X-Api-Later': 'the same', 'X-Api-Rooms': rooms, 'X-Kept': 'kept' },
  ];

  for (const headers of answers) {
    env.DATABASE_API.fetch = () =>
      Promise.resolve(new Response('the answer', { status: 404, headers }));
    const response = await front.fetch(
      new Request('https://api.test/health'),
      env,
      context,
    );

    expect([response.status, await response.text()]).toEqual([
      404,
      'the answer',
    ]);
    expect(
      [...response.headers.keys()].filter((name) => name.startsWith('x-')),
    ).toEqual(['x-kept']);
  }
  expect(reached.map(({ room }) => room)).toEqual(['group:a group']);
});

test('every group an answer names is told, each with its own orders', async () => {
  const { env, reached } = world();
  const groups = ['one', 'two', 'three'].map(
    (name) =>
      [name, [{ notify: 'ledger', device: `a device of ${name}` }]] as const,
  );
  env.DATABASE_API.fetch = () =>
    Promise.resolve(
      new Response('the answer', {
        headers: { 'X-Api-Rooms': JSON.stringify({ tell: groups }) },
      }),
    );

  const response = await front.fetch(
    new Request('https://api.test/transfers/a/finish', { method: 'POST' }),
    env,
    context,
  );

  expect(await response.text()).toBe('the answer');
  expect(
    reached
      .map(({ room, body }) => [room, body])
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  ).toEqual(
    groups
      .map(([name, orders]) => [`group:${name}`, orders])
      .sort(([a], [b]) => String(a).localeCompare(String(b))),
  );
});

test('a registration is counted under the keyed hash of the address Cloudflare gives, never one the request claims', async () => {
  await runMigrations(testDatabase.sql, migrations);
  const { handedOn, send } = world();
  const phone = newPhone();
  const claimed = 'f'.repeat(64);

  const response = await send(
    registrationBy(phone, { timestampMs: Date.now() }),
    {
      'CF-Connecting-IP': ADDRESS,
      ...CLAIMED_ADDRESS,
      'X-Api-Ip-Hash': claimed,
      'X-Api-Rooms': JSON.stringify({ tell: [['a group', []]] }),
    },
  );

  expect(response.status).toBe(200);
  const hash = await keyedIpHash(KEY, ADDRESS);
  expect(handedOn[0].headers.get('x-api-ip-hash')).toBe(hash);
  expect(handedOn[0].headers.get('x-api-rooms')).toBeNull();
  await expect(
    testDatabase.sql`SELECT encode(ip_hash, 'hex') AS hash FROM device_registrations`,
  ).resolves.toEqual([{ hash }]);
});

test.each([
  ['no key', null, { 'CF-Connecting-IP': ADDRESS }, 'IP_HASH_KEY'],
  ['no address', KEY, {}, 'no IP address'],
  ['only an address the request claims', KEY, CLAIMED_ADDRESS, 'no IP address'],
  [
    'an address that is no IP',
    KEY,
    { 'CF-Connecting-IP': 'unknown' },
    'no IP address',
  ],
] as const)(
  'with %s the API registers no device, and its log says which was missing',
  async (_, key, headers, logged) => {
    await runMigrations(testDatabase.sql, migrations);
    const { send } = world({ key });
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const response = await send(
        registrationBy(newPhone(), { timestampMs: Date.now() }),
        headers,
      );

      expect(response.status).toBe(500);
      expect(log).toHaveBeenCalledTimes(1);
      expect(log.mock.calls[0][0]).toContain(logged);
    } finally {
      log.mockRestore();
    }
    await expect(testDatabase.sql`SELECT 1 FROM devices`).resolves.toEqual([]);
  },
);

test('the Worker next to the database, asked without the Worker in front, has no address to count', async () => {
  await runMigrations(testDatabase.sql, migrations);
  const signed = registrationBy(newPhone(), { timestampMs: Date.now() });
  const log = jest.spyOn(console, 'error').mockImplementation(() => {});
  try {
    const response = await database.fetch(
      new Request(`https://api.test${signed.path}`, {
        method: signed.method,
        headers: { ...signed.headers, 'CF-Connecting-IP': ADDRESS },
        body: signed.body,
      }),
      { HYPERDRIVE: { connectionString: testDatabase.url } },
      context,
    );

    expect(response.status).toBe(500);
    expect(log.mock.calls[0][0]).toContain('no IP address');
  } finally {
    log.mockRestore();
  }
});

test("what a request tells its group's room, the Worker in front tells it before it answers, and the answer does not say it", async () => {
  await runMigrations(testDatabase.sql, migrations);
  const { by, send, reached, env } = world();
  const phone = await registered(send);
  const groupId = randomUUID();
  await by(phone, { method: 'PUT', path: `/groups/${groupId}` });
  const event = { id: randomUUID(), content: randomBytes(64).toString('hex') };
  const upload: RequestInput = {
    method: 'POST',
    path: `/groups/${groupId}/events`,
    body: JSON.stringify({ epoch: 1, events: [event] }),
  };
  reached.length = 0;

  const response = await by(phone, upload);

  expect([response.status, await response.json()]).toEqual([
    200,
    { events: [{ id: event.id, sequence: 1 }] },
  ]);
  expect(response.headers.get('x-api-rooms')).toBeNull();
  expect(response.headers.get('content-type')).toContain('application/json');
  expect(reached).toEqual([
    {
      room: `group:${groupId}`,
      method: 'POST',
      headers: expect.objectContaining({ 'x-room-kind': 'group' }),
      body: [
        { notify: 'ledger', members: [phone.deviceId], except: phone.deviceId },
      ],
    },
  ]);

  // A room that cannot be told changes no answer, as in the app (sync/room-news.ts).
  env.ROOMS.get = () => ({
    fetch: () => Promise.reject(new Error('The room cannot be reached')),
  });
  const again = await by(phone, {
    ...upload,
    body: JSON.stringify({
      epoch: 1,
      events: [{ id: randomUUID(), content: event.content }],
    }),
  });
  expect(again.status).toBe(200);
});

test("an upgrade the app lets through is answered by its room, which the Worker in front asks with the phone's request", async () => {
  await runMigrations(testDatabase.sql, migrations);
  const { send, by, reached, handedOn } = world();
  const phone = await registered(send);
  const stranger = await registered(send);
  const groupId = randomUUID();
  const transferId = randomBytes(32).toString('hex');
  await by(phone, { method: 'PUT', path: `/groups/${groupId}` });
  await by(phone, { method: 'PUT', path: transferPath(transferId) });
  reached.length = 0;
  handedOn.length = 0;
  const upgrade = (who: Phone, path: string) =>
    send(signedBy(who, { path, timestampMs: Date.now() }), {
      'CF-Connecting-IP': ADDRESS,
      Upgrade: 'websocket',
      // What only the Worker may tell a room is dropped on the way to it.
      'X-Room-Kind': 'transfer',
      'X-Room-Seat': '{"kind":"member","deviceId":"another"}',
    });

  const toGroup = await upgrade(phone, groupSocketPath(groupId));
  const toTransfer = await upgrade(phone, transferSocketPath(transferId));
  const refused = await upgrade(stranger, groupSocketPath(groupId));

  expect(await toGroup.text()).toBe(`the answer of the room group:${groupId}`);
  expect(await toTransfer.text()).toBe(`the answer of the room ${transferId}`);
  expect([refused.status, await refused.json()]).toEqual([
    403,
    { error: 'not-a-member' },
  ]);
  // The app decided each of the three, next to the database.
  expect(handedOn).toHaveLength(3);
  expect(reached).toEqual([
    {
      room: `group:${groupId}`,
      method: 'GET',
      headers: expect.objectContaining({
        upgrade: 'websocket',
        'x-room-kind': 'group',
        'x-room-seat': JSON.stringify({
          kind: 'member',
          deviceId: phone.deviceId,
        }),
      }),
      body: undefined,
    },
    {
      room: transferId,
      method: 'GET',
      headers: expect.objectContaining({
        upgrade: 'websocket',
        'x-room-kind': 'transfer',
        'x-room-side': 'receiver',
      }),
      body: undefined,
    },
  ]);
});

test('what the app asks of the rooms crosses between the Workers in a header of ASCII, whatever it holds', async () => {
  const noted = notedRooms();
  const orders = [
    { close: 'applicants' as const, applicants: { code: '家\u{1F600} é' } },
  ];
  await noted.rooms.tell('a group', orders);

  const said = noted.answer(new Response('the answer', { status: 201 }));
  const { work, answer } = roomWorkOf(said);

  // A header's value is bytes: undici refuses a character past them, as workerd does.
  expect(said.headers.get('x-api-rooms')).toMatch(/^[\x20-\x7e]+$/);
  expect(work).toEqual({ tell: [['a group', orders]] });
  expect([answer.status, await answer.text()]).toEqual([201, 'the answer']);
  expect(answer.headers.get('x-api-rooms')).toBeNull();
});
