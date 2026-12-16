import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import {
  SYNC_TIMING_LIMIT_MS,
  runSteps,
  timedDownloads,
  upgradeAnswer,
  upgradeWhereItArrived,
  type Step,
} from './rooms/parts';

// What the rooms check says only of a deployed API (ADR-0064), which
// tests/rooms-check.test.ts cannot show on this machine: a download over the limit, an
// upgrade a placed Worker answered, and that neither stops the scenarios after it.

/** A server that answers every upgrade with 101 and these headers, as written. */
async function upgrading(headers: string[]): Promise<Server> {
  const server = createServer();
  server.on('upgrade', (_, socket) => {
    socket.end(
      [
        'HTTP/1.1 101 Switching Protocols',
        'Upgrade: websocket',
        'Connection: Upgrade',
        ...headers,
        '',
        '',
      ].join('\r\n'),
    );
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  return server;
}

const urlOf = (server: Server) =>
  new URL(`http://127.0.0.1:${(server.address() as AddressInfo).port}/`);

test('a deployed API whose median download is over the limit fails, and this machine is held to none', () => {
  const over = SYNC_TIMING_LIMIT_MS + 1;
  const times = [over, 20, 9_000, over, 30];

  expect(() => timedDownloads(times, 'remote-SIN', false)).toThrow(
    `A download took ${over} ms (the median of 20, 30, ${over}, ${over}, 9000), over the limit of 1500 ms; cf-placement: remote-SIN`,
  );
  expect(timedDownloads(times, null, true)).toBe(
    `a sync download is answered in ${over} ms (the median of 20, 30, ${over}, ${over}, 9000); no limit holds on this machine; cf-placement: none`,
  );
  // At the limit, and with two far over it, a deployed API passes.
  expect(timedDownloads([1_500, 20, 9_000, 30, 9_000], null, false)).toBe(
    'a sync download is answered in 1500 ms (the median of 20, 30, 1500, 9000, 9000); the limit is 1500 ms; cf-placement: none',
  );
});

test('an upgrade answered with cf-placement: remote-… fails, as it is read from the answer itself', async () => {
  const placed = await upgrading(['CF-Placement: remote-SIN']);
  const unplaced = await upgrading([]);
  const near = await upgrading(['cf-placement: local-TPE']);
  try {
    const answer = await upgradeAnswer(urlOf(placed), {}, 5_000);
    expect(answer).toEqual({ answer: '101', placement: 'remote-SIN' });
    expect(() => upgradeWhereItArrived(answer)).toThrow(
      'The upgrade was answered with cf-placement: remote-SIN',
    );

    expect(
      upgradeWhereItArrived(await upgradeAnswer(urlOf(unplaced), {}, 5_000)),
    ).toBe(
      'an upgrade the API takes is answered where it arrived, by no placed Worker (cf-placement: none)',
    );
    expect(
      upgradeWhereItArrived(await upgradeAnswer(urlOf(near), {}, 5_000)),
    ).toContain('(cf-placement: local-TPE)');
  } finally {
    for (const server of [placed, unplaced, near]) server.close();
  }
});

test('a refused upgrade is no upgrade answered where it arrived', async () => {
  const server = createServer((_, response) => {
    response.writeHead(403, { 'CF-Placement': 'local-TPE' }).end('{"no":1}');
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const answer = await upgradeAnswer(urlOf(server), {}, 5_000);

    expect(answer).toEqual({ answer: '403 {"no":1}', placement: 'local-TPE' });
    expect(() => upgradeWhereItArrived(answer)).toThrow(
      'Got 403 {"no":1}, not 101',
    );
  } finally {
    server.close();
  }
});

test('a failed step that stands alone fails the check without stopping it, and any other failed step ends it', async () => {
  const failing = () => Promise.reject(new Error('too slow'));
  const steps = (alone?: 'alone'): Step[] => [
    ['the first', () => Promise.resolve()],
    ['the timing', failing, alone],
    ['a room scenario', () => Promise.resolve('a room scenario, renamed')],
  ];
  const lines: string[] = [];

  expect(await runSteps(steps('alone'), (line) => lines.push(line))).toBe(
    false,
  );
  expect(lines).toEqual([
    'ok    the first',
    'FAIL  the timing: too slow',
    'ok    a room scenario, renamed',
  ]);

  lines.length = 0;
  expect(await runSteps(steps(), (line) => lines.push(line))).toBe(false);
  expect(lines).toEqual(['ok    the first', 'FAIL  the timing: too slow']);

  expect(await runSteps([steps()[0], steps()[2]], () => {})).toBe(true);
});
