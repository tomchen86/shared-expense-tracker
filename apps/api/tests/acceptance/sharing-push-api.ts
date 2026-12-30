import { setTimeout as aWhile } from 'node:timers/promises';
import {
  signedBy,
  send,
  timesStored,
  type Answer,
  type Phone,
} from './sharing-api';

// The push tests stand in for Expo's push service (ADR-0068): the API reaches it with
// `fetch`, and the stand-in takes every request to `https://exp.host/`, records it, and
// answers as the test scripts it; every other request goes where it went before. The
// Node server and the Workers entry file both run in the test's own process, so what
// they send arrives here.

/** The Expo access token the tests serve the API with (SHARING-405.1). */
export const ACCESS_TOKEN = 'expo-test-access-token';

export const SEND_URL = 'https://exp.host/--/api/v2/push/send';
export const RECEIPTS_URL = 'https://exp.host/--/api/v2/push/getReceipts';

export const TAYLOR_TOKEN = 'ExponentPushToken[TaylorTaylorTaylorTayl]';
export const CASEY_TOKEN = 'ExponentPushToken[CaseyCaseyCaseyCaseyCa]';
export const DANA_TOKEN = 'ExponentPushToken[DanaDanaDanaDanaDanaDa]';

/** How long the API waits for Expo before it gives a request up (SHARING-404.1). */
export const GIVE_UP_AFTER_MS = 5_000;

export const PUSH_TOKEN_PATH = '/push-token';

/** A request Expo received. */
export interface ExpoRequest {
  url: string;
  method: string;
  /** Header names in lower case. */
  headers: Record<string, string>;
  /** The body, parsed when it is JSON and as text when it is not. */
  body: unknown;
  /** When it arrived, by the machine's clock. */
  receivedAt: number;
  /** When the API gave it up, if it did. */
  givenUpAt?: number;
}

/** What Expo does with a request: an answer, or `hang` for none at all. */
type ExpoAnswer =
  | { status: number; body: unknown }
  | { status: number; text: string }
  | 'hang'
  | 'unreachable';

type Script = (
  request: ExpoRequest,
) => ExpoAnswer | undefined | Promise<ExpoAnswer | undefined>;

const expo = {
  requests: [] as ExpoRequest[],
  script: undefined as Script | undefined,
  receipts: {} as Record<string, unknown>,
  ticketsMade: 0,
  /** Ends the requests that got no answer, when the test ends. */
  unhang: [] as (() => void)[],
};

/** The messages of a request to the send endpoint: its body as an array. */
export const messagesOf = (request: ExpoRequest) =>
  request.body as Record<string, unknown>[];

function defaultAnswer(request: ExpoRequest): ExpoAnswer {
  if (request.url === SEND_URL) {
    const messages = Array.isArray(request.body) ? request.body : [];
    return {
      status: 200,
      body: {
        data: messages.map(() => {
          expo.ticketsMade += 1;
          return { status: 'ok', id: `ticket-${expo.ticketsMade}` };
        }),
      },
    };
  }
  if (request.url === RECEIPTS_URL) {
    const ids = (request.body as { ids?: unknown })?.ids;
    const asked = Array.isArray(ids) ? (ids as string[]) : [];
    return {
      status: 200,
      body: {
        data: Object.fromEntries(
          asked
            .filter((id) => id in expo.receipts)
            .map((id) => [id, expo.receipts[id]]),
        ),
      },
    };
  }
  return { status: 404, body: { errors: [{ code: 'NOT_FOUND' }] } };
}

/**
 * Before each test in the calling scope: Expo's push service is the stand-in, which
 * answers every message with an `ok` ticket `ticket-1`, `ticket-2`, … and has no receipt
 * yet. Afterwards `fetch` is what it was.
 */
export function useExpo() {
  const passOn = globalThis.fetch;
  beforeEach(() => {
    expo.requests = [];
    expo.script = undefined;
    expo.receipts = {};
    expo.ticketsMade = 0;
    expo.unhang = [];
    globalThis.fetch = (async (
      input: RequestInfo | URL,
      init?: RequestInit,
    ) => {
      const sent = new Request(input, init);
      if (!sent.url.startsWith('https://exp.host/')) return passOn(input, init);
      const text = await sent.clone().text();
      let body: unknown = text;
      try {
        body = JSON.parse(text);
      } catch {
        // Kept as text.
      }
      const request: ExpoRequest = {
        url: sent.url,
        method: sent.method,
        headers: Object.fromEntries(sent.headers),
        body,
        receivedAt: Date.now(),
      };
      expo.requests.push(request);
      const answer = (await expo.script?.(request)) ?? defaultAnswer(request);
      if (answer === 'unreachable') throw new TypeError('fetch failed');
      if (answer === 'hang') {
        return new Promise<Response>((_, failed) => {
          const end = () => failed(new DOMException('Aborted', 'AbortError'));
          expo.unhang.push(end);
          sent.signal.addEventListener('abort', () => {
            request.givenUpAt = Date.now();
            end();
          });
        });
      }
      return 'text' in answer
        ? new Response(answer.text, { status: answer.status })
        : new Response(JSON.stringify(answer.body), {
            status: answer.status,
            headers: { 'content-type': 'application/json' },
          });
    }) as typeof fetch;
  });
  afterEach(() => {
    for (const unhang of expo.unhang) unhang();
    globalThis.fetch = passOn;
  });
}

/**
 * From now on Expo answers each request as `script` says, once what it returns settles;
 * `undefined` is its usual answer.
 */
export function expoAnswers(script: Script) {
  expo.script = script;
}

/** From now on Expo answers as usual again. */
export function expoAnswersAsUsual() {
  expo.script = undefined;
}

/** From now on Expo has these receipts, by ticket ID, beside those it had. */
export function expoHasReceipts(receipts: Record<string, unknown>) {
  expo.receipts = { ...expo.receipts, ...receipts };
}

/** The ticket of a message whose device Expo, Apple or Google no longer knows. */
export const NOT_REGISTERED = {
  status: 'error',
  message:
    '"ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]" is not a registered push notification recipient',
  details: { error: 'DeviceNotRegistered' },
};

/** Every request Expo has received so far. */
export const expoRequests = () => expo.requests.slice();

/** The requests to the send endpoint so far. */
export const sends = () => expo.requests.filter(({ url }) => url === SEND_URL);

/** The requests to the receipts endpoint so far. */
export const receiptChecks = () =>
  expo.requests.filter(({ url }) => url === RECEIPTS_URL);

/** Every message Expo has been sent so far, in the order it received them. */
export const pushed = () => sends().flatMap(messagesOf);

/** The push tokens Expo has been sent a message for so far, in that order. */
export const pushedTo = () => pushed().map(({ to }) => to);

const sleep = (ms: number) =>
  new Promise<void>((resolve) => setTimeout(resolve, ms));

/**
 * Waits until the API has done what the requests so far caused: until Expo has received
 * nothing new for 200 milliseconds. A test that expects no push waits this out too.
 */
export async function quiet() {
  let seen = -1;
  while (seen !== expo.requests.length) {
    seen = expo.requests.length;
    await sleep(200);
  }
}

/** Waits until Expo has received `count` requests, at most two seconds, then until it is quiet. */
export async function expoReceived(count: number) {
  const until = Date.now() + 2_000;
  while (expo.requests.length < count && Date.now() < until) await sleep(20);
  await quiet();
}

// Expo can be quiet before the API commits its writes. Leave the verdict
// to the original assertion and cap retries even if the clock stops.
export async function waitForCount(
  read: () => Promise<number>,
  pending: (count: number) => boolean,
) {
  const until = Date.now() + 2_000;
  let count = await read();
  for (let retry = 0; pending(count) && retry < 100; retry++) {
    if (Date.now() >= until) break;
    await aWhile(20);
    count = await read();
  }
  return count;
}

export function waitForTicket(id: string) {
  return waitForCount(
    () => timesStored(id),
    (count) => count === 0,
  );
}

export async function expectTicketStoredOnce(id: string) {
  expect(await waitForTicket(id)).toBe(1);
}

// Handing a token (SHARING-397.2)

/** The request that hands `body`, for `signedBy`. */
export const tokenRequest = (body: unknown, query = '') => ({
  method: 'PUT',
  path: `${PUSH_TOKEN_PATH}${query}`,
  body: typeof body === 'string' ? body : JSON.stringify(body),
});

/** `phone` hands the push token `token`. */
export const handToken = (phone: Phone, token: string): Promise<Answer> =>
  send(signedBy(phone, tokenRequest({ token })));

/** `phone` has handed `token`, and the API took it. */
export async function hasToken(phone: Phone, token: string) {
  expect(await handToken(phone, token)).toEqual({ status: 200, body: {} });
}

// Messages (SHARING-401.3, SHARING-402.2, SHARING-450.1)

/** The message a request to join `groupId` sends to `token`. */
export const joinRequestMessage = (token: string, groupId: string) => ({
  to: token,
  title: 'Join Request',
  body: 'Someone wants to join your shared group.',
  sound: 'default',
  priority: 'high',
  ttl: 604_800,
  channelId: 'join-requests',
  threadId: groupId,
  data: { kind: 'join-request', groupId },
});

/** The message an approval of a request under `code` sends to `token`. */
export const approvedMessage = (token: string, code: string) => ({
  to: token,
  title: 'Request Approved',
  body: "You've joined the shared group.",
  sound: 'default',
  priority: 'high',
  ttl: 604_800,
  channelId: 'join-requests',
  data: { kind: 'join-approved', code },
});

/** The message a rejection of a request under `code` sends to `token`. */
export const declinedMessage = (token: string, code: string) => ({
  to: token,
  title: 'Request Declined',
  body: "Your request to join wasn't approved.",
  sound: 'default',
  priority: 'high',
  ttl: 604_800,
  channelId: 'join-requests',
  data: { kind: 'join-declined', code },
});

/** The message an upload that adds an expense to `groupId` sends to `token`. */
export const newExpenseMessage = (token: string, groupId: string) => ({
  to: token,
  title: 'New Expense',
  body: "There's a new expense in your shared group.",
  sound: 'default',
  priority: 'high',
  ttl: 604_800,
  channelId: 'new-expenses',
  threadId: groupId,
  data: { kind: 'new-expense', groupId },
});

/** The message an upload that adds a repayment to `groupId` sends to `token`. */
export const repaymentMessage = (token: string, groupId: string) => ({
  to: token,
  title: 'Repayment',
  body: "There's a new repayment in your shared group.",
  sound: 'default',
  priority: 'high',
  ttl: 604_800,
  channelId: 'repayments',
  threadId: groupId,
  data: { kind: 'new-repayment', groupId },
});
