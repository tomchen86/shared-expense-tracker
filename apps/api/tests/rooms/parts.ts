// The parts of the rooms check (check.ts) that say whether it passed, apart from the
// phones it sends: tests/rooms-check-parts.test.ts runs here what only a deployed API
// would show, a download over the limit and an answer of a placed Worker (ADR-0064).
import { request as httpRequest, type IncomingMessage } from 'node:http';
import { request as httpsRequest } from 'node:https';

// What a deployed API may take to answer one download, as the median of that many
// (ADR-0064). Three sync requests lie between a save on one phone and the other phone's
// list, which SYNC-375.1 gives 5 seconds: above this, it cannot hold. Next to its
// database a request took well under it; far from it, 2 seconds and more (#337).
export const SYNC_TIMING_LIMIT_MS = 1_500;
export const SYNC_TIMING_REQUESTS = 5;

/**
 * One step of the check: its name, and what it does, which may name itself otherwise once
 * it passed. Later steps build on a step, unless it stands `alone`: such a step only
 * looks at the API, and its failure fails the check without stopping it.
 */
export type Step = [
  name: string,
  action: () => Promise<string | void>,
  alone?: 'alone',
];

/**
 * Runs the steps in their order and says whether all passed. A failed step ends the run,
 * but for one that stands alone: the scenarios after it are shown whatever it found.
 */
export async function runSteps(
  steps: readonly Step[],
  log: (line: string) => void,
): Promise<boolean> {
  let ok = true;
  for (const [name, action, alone] of steps) {
    try {
      log(`ok    ${(await action()) ?? name}`);
    } catch (error) {
      ok = false;
      log(
        `FAIL  ${name}: ${error instanceof Error ? error.message : String(error)}`,
      );
      // The steps after a failure build on it.
      if (!alone) break;
    }
  }
  return ok;
}

/**
 * What the check says of the downloads it timed, each in ms. Only a deployed API is held
 * to the limit: this machine's load says nothing about Cloudflare. `placement` is where
 * the Worker next to the database ran, when Cloudflare says so on an answer that came
 * through a service binding, which its documentation leaves open.
 */
export function timedDownloads(
  times: readonly number[],
  placement: string | null,
  local: boolean,
): string {
  const sorted = [...times].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)];
  const measured = `${median} ms (the median of ${sorted.join(', ')})`;
  if (!local && median > SYNC_TIMING_LIMIT_MS) {
    throw new Error(
      `A download took ${measured}, over the limit of ${SYNC_TIMING_LIMIT_MS} ms; cf-placement: ${placement ?? 'none'}`,
    );
  }
  return `a sync download is answered in ${measured}; ${local ? 'no limit holds on this machine' : `the limit is ${SYNC_TIMING_LIMIT_MS} ms`}; cf-placement: ${placement ?? 'none'}`;
}

/** How the API answered an upgrade. */
export interface UpgradeAnswer {
  /** `101`, or the status and body of a refusal. */
  answer: string;
  /** The `cf-placement` header of either (ADR-0064). */
  placement: string | undefined;
}

/**
 * ADR-0063: a Worker that is placed and answers an upgrade relays every message of its
 * room through a far data center. The room's answer comes through the Worker the phones
 * reach alone (ADR-0064), so it says nothing of placement, or that the Worker ran where
 * the request arrived.
 */
export function upgradeWhereItArrived({
  answer,
  placement,
}: UpgradeAnswer): string {
  if (answer !== '101') throw new Error(`Got ${answer}, not 101`);
  if (placement?.startsWith('remote-')) {
    throw new Error(`The upgrade was answered with cf-placement: ${placement}`);
  }
  return `an upgrade the API takes is answered where it arrived, by no placed Worker (cf-placement: ${placement ?? 'none'})`;
}

/**
 * How the API at `url` answers an upgrade with these headers, which a WebSocket client
 * does not show.
 */
export function upgradeAnswer(
  url: URL,
  headers: Record<string, string>,
  timeoutMs: number,
): Promise<UpgradeAnswer> {
  return new Promise((resolve, reject) => {
    const outgoing = (url.protocol === 'https:' ? httpsRequest : httpRequest)(
      url,
      {
        headers: {
          Connection: 'Upgrade',
          Upgrade: 'websocket',
          'Sec-WebSocket-Version': '13',
          ...headers,
        },
        agent: false,
        timeout: timeoutMs,
      },
    );
    const placementOf = (response: IncomingMessage) =>
      [response.headers['cf-placement']].flat()[0];
    outgoing.on('upgrade', (response, socket) => {
      socket.destroy();
      resolve({ answer: '101', placement: placementOf(response) });
    });
    outgoing.on('response', (response) => {
      let text = '';
      response.on('data', (chunk: Buffer) => (text += chunk.toString()));
      response.on('end', () =>
        resolve({
          answer: `${response.statusCode} ${text}`,
          placement: placementOf(response),
        }),
      );
    });
    outgoing.on('timeout', () => outgoing.destroy(new Error('No answer')));
    outgoing.on('error', reject);
    outgoing.end();
  });
}
