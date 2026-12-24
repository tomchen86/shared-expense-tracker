import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex, utf8ToBytes } from '@noble/hashes/utils.js';
import {
  DEVICES_PATH,
  REPLACED_HEADER,
  REFUSAL_STATUS,
  SIGNED_REQUEST_HEADERS,
  SNAPSHOT_NEEDED_BY_HEADER,
  isRefusal,
  isRegisterDeviceResponse,
  signedRequestBytes,
  type Refusal,
  type RegisterDeviceRequest,
} from '@shared-expense/domain/api';
import { getRandomValues } from 'expo-crypto';
import type { Database } from '../storage';
import { localDataReplacements } from '../sync/replacements';
import {
  ensureDevice,
  readCorrectedTime,
  readSigningDevice,
  readStoredDevice,
  saveClockOffsetMs,
  saveRegistered,
  type SigningDevice,
} from './device-identity';

// The one way the phone sends a request to the API (ADR-0022): it makes and registers the
// device identity on first use, signs every request, and sends again only for the two
// refusals it can do something about.

export interface ApiRequest {
  /** Where the API is, such as `https://api.example.test`. */
  apiUrl: string;
  /** The HTTP method, in capitals. */
  method: string;
  /** The path with its query, from the `/` after the host. */
  path: string;
  /** The body to send; text is sent as its UTF-8 bytes. */
  body?: Uint8Array | string;
  /**
   * Makes the body anew, in place of `body`, each time the request is about to be signed,
   * as of the corrected time it is then signed with: a clock corrected in between cannot
   * make the API take a body that was checked against the old one (SHARING-504.1).
   */
  bodyAsOf?: (nowMs: number) => Promise<Uint8Array | string>;
  /**
   * The body to send instead when the API refused the request for its clock: asked for
   * once, after the new clock offset is saved and before the one resend (SHARING-27.2).
   */
  bodyAfterClockCorrection?: () => Promise<Uint8Array | string>;
  /** Before the first attempt, after registration and the identity check (SYNC-87.2). */
  beforeSend?: () => Promise<void>;
  /**
   * How long each request sent may take to be answered in full, in milliseconds: one that
   * takes longer is given up and has no answer, whatever arrives later (SYNC-97.1). Each
   * send has this long, the registration and a resend too, and no wait the API asks for
   * is part of it. Without it, a request waits as long as the platform does.
   */
  giveUpAfterMs?: number;
  /** Lets a caller distinguish a secure-store read failure from other request errors. */
  onSeedReadError?: (cause: unknown) => never;
  /**
   * The device identity the request was made for, read with what the request was made
   * from: the one stored when it is handed over, unless said, null when none was stored.
   * A phone holding another one by its device turn sends nothing (SHARING-321.1).
   */
  deviceId?: string | null;
}

/** What became of a request. */
export type ApiResult =
  /** The API's answer, whatever its status. */
  | ({ outcome: 'answered' } & Answer)
  /** Not sent: registering this device first got this answer. */
  | { outcome: 'not-registered'; status: number; body: Uint8Array }
  /** The registration or the request got no answer. */
  | { outcome: 'no-answer' }
  /** Not sent: this phone's authorization is lost. */
  | { outcome: 'authorization-lost' }
  /**
   * Not sent: the phone holds another device identity than the one the request was made
   * for, whose authorization need not be lost (SHARING-321.1, BACKUP-29.2), or its local
   * data was replaced while the request waited for its turn (BACKUP-86.1).
   */
  | { outcome: 'identity-changed' };

const NONCE_LENGTH = 16;
/** The longest the API can make this phone wait before it sends again (SHARING-28.1). */
const LONGEST_WAIT_MS = 60_000;
// A refusal and a registration's answer are far shorter, and all ASCII.
const LONGEST_JSON_ANSWER = 1024;

interface Outgoing {
  apiUrl: string;
  method: string;
  path: string;
  body: Uint8Array<ArrayBuffer>;
  contentType: string;
}

interface Answer {
  status: number;
  body: Uint8Array;
  snapshotNeededBy?: string;
  replacedBy?: string;
}

/**
 * Throws unless a request with this method and path can be signed (SHARING-18.1), before
 * anything is made or sent for it. The other fields stand in for a device's own.
 */
function assertSignable(method: string, path: string): void {
  signedRequestBytes({
    method,
    path,
    bodyHash: new Uint8Array(32),
    deviceId: '00000000-0000-4000-8000-000000000000',
    timestampMs: 0,
    nonce: '0'.repeat(32),
  });
}

/**
 * The bytes to sign and send, as a copy of their own: what is signed is what is sent,
 * whatever the caller does with its bytes meanwhile.
 */
const bytesToSend = (body: Uint8Array | string | undefined) =>
  Uint8Array.from(typeof body === 'string' ? utf8ToBytes(body) : (body ?? []));

const wait = (ms: number) =>
  ms > 0
    ? new Promise<void>((resolve) => setTimeout(resolve, ms))
    : Promise.resolve();

/** What the bytes say as JSON; undefined when they are not a short JSON text in ASCII. */
function jsonIn(bytes: Uint8Array): unknown {
  if (bytes.length > LONGEST_JSON_ANSWER || bytes.some((byte) => byte > 127)) {
    return undefined;
  }
  try {
    return JSON.parse(String.fromCharCode(...bytes));
  } catch {
    return undefined;
  }
}

/** The refusal that an answer is, when its status and its body both say so. */
export function refusalIn(answer: Answer): Refusal | undefined {
  const said = jsonIn(answer.body);
  return isRefusal(said) && REFUSAL_STATUS[said.error] === answer.status
    ? said
    : undefined;
}

/**
 * The four fields that sign a request as of this moment (SHARING-25.1), or as of the
 * reading of the corrected time that its body was just made with.
 */
export async function signatureHeaders(
  database: Database,
  device: SigningDevice,
  method: string,
  path: string,
  body: Uint8Array,
  bodyMadeAtMs?: number,
): Promise<Record<string, string>> {
  // A retry can wake after a join replaced this device. Check the ID again before signing.
  const nowMs = await readCorrectedTime(database, device.deviceId);
  const timestampMs = bodyMadeAtMs ?? nowMs;
  const nonce = bytesToHex(getRandomValues(new Uint8Array(NONCE_LENGTH)));
  const signature = device.sign(
    signedRequestBytes({
      method,
      path,
      bodyHash: sha256(body),
      deviceId: device.deviceId,
      timestampMs,
      nonce,
    }),
  );
  return {
    [SIGNED_REQUEST_HEADERS.deviceId]: device.deviceId,
    [SIGNED_REQUEST_HEADERS.timestamp]: String(timestampMs),
    [SIGNED_REQUEST_HEADERS.nonce]: nonce,
    [SIGNED_REQUEST_HEADERS.signature]: bytesToHex(signature),
  };
}

/**
 * Signs the request as of this moment, with the corrected time and a new nonce, and sends
 * it once (SHARING-25.1). Resolves with the API's answer, or with nothing when there was
 * none, or none in full within `giveUpAfterMs`.
 */
async function sendSigned(
  database: Database,
  device: SigningDevice,
  { apiUrl, method, path, body: given, contentType }: Outgoing,
  { bodyAsOf, giveUpAfterMs }: Pick<ApiRequest, 'bodyAsOf' | 'giveUpAfterMs'>,
): Promise<Answer | undefined> {
  let body = given;
  let madeAtMs: number | undefined;
  if (bodyAsOf) {
    madeAtMs = await readCorrectedTime(database, device.deviceId);
    body = bytesToSend(await bodyAsOf(madeAtMs));
  }
  const headers = await signatureHeaders(
    database,
    device,
    method,
    path,
    body,
    madeAtMs,
  );
  // Said outright: left to itself, iOS calls a body with no type a submitted form.
  if (body.length > 0) headers['content-type'] = contentType;
  return fetchAnswer(
    `${apiUrl}${path}`,
    {
      method,
      headers,
      credentials: 'omit',
      ...(body.length > 0 ? { body } : {}),
    },
    giveUpAfterMs,
  );
}

/** One HTTP exchange, including receipt of the entire body, for signed or public requests. */
export async function fetchAnswer(
  url: string,
  init: RequestInit,
  giveUpAfterMs?: number,
) {
  // Raced, not only aborted: what arrives after the limit is not used, whether or not
  // the platform's fetch stops at the signal.
  const givingUp =
    giveUpAfterMs === undefined ? undefined : new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const limit = new Promise<undefined>((resolve) => {
    if (givingUp)
      timer = setTimeout(() => {
        givingUp.abort();
        resolve(undefined);
      }, giveUpAfterMs);
  });
  try {
    return await Promise.race([
      fetch(url, {
        ...init,
        ...(givingUp && { signal: givingUp.signal }),
      }).then(async (response) => {
        const snapshotNeededBy = response.headers.get(
          SNAPSHOT_NEEDED_BY_HEADER,
        );
        const replacedBy = response.headers.get(REPLACED_HEADER);
        return {
          status: response.status,
          body: new Uint8Array(await response.arrayBuffer()),
          ...(snapshotNeededBy !== null && { snapshotNeededBy }),
          ...(replacedBy !== null && { replacedBy }),
        };
      }),
      limit,
    ]);
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends the request and resolves with the API's answer as it is, or with nothing when
 * there was none (SHARING-26.1). It sends again only after the two refusals the phone can
 * do something about, once each for a request: for the clock it takes the API's time
 * (SHARING-27.2), and for too many requests it waits as long as the API said
 * (SHARING-28.1). After the clock refusal it sends what `bodyAfterClockCorrection` gives,
 * when the caller gave one.
 */
async function exchange(
  database: Database,
  device: SigningDevice,
  request: Outgoing,
  options: Pick<
    ApiRequest,
    'bodyAsOf' | 'bodyAfterClockCorrection' | 'giveUpAfterMs'
  >,
): Promise<Answer | undefined> {
  const { bodyAfterClockCorrection } = options;
  let outgoing = request;
  let clockCorrected = false;
  let waited = false;
  for (;;) {
    const answer = await sendSigned(database, device, outgoing, options);
    const refusal = answer && refusalIn(answer);
    if (refusal?.error === 'clock') {
      await saveClockOffsetMs(database, refusal.serverTimeMs - Date.now());
      if (clockCorrected) return answer;
      clockCorrected = true;
      // Asked for once, and only now that the new offset is saved.
      if (bodyAfterClockCorrection) {
        // What it changes belongs to this identity: nothing changes once another holds it.
        await readCorrectedTime(database, device.deviceId);
        outgoing = {
          ...outgoing,
          body: bytesToSend(await bodyAfterClockCorrection()),
        };
      }
    } else if (
      refusal?.error === 'too-many-requests' &&
      refusal.retryAfterMs <= LONGEST_WAIT_MS &&
      !waited
    ) {
      waited = true;
      await wait(refusal.retryAfterMs);
    } else {
      return answer;
    }
  }
}

/**
 * Registers the device (SHARING-22.1). Resolves with nothing once the API has answered
 * that it is registered and the local data records it, and otherwise with what the caller
 * is told (SHARING-23.1).
 */
async function register(
  database: Database,
  device: SigningDevice,
  { apiUrl, giveUpAfterMs }: ApiRequest,
): Promise<ApiResult | undefined> {
  const content: RegisterDeviceRequest = { publicKey: device.publicKey };
  const answer = await exchange(
    database,
    device,
    {
      apiUrl,
      method: 'POST',
      path: DEVICES_PATH,
      body: bytesToSend(JSON.stringify(content)),
      contentType: 'application/json',
    },
    { giveUpAfterMs },
  );
  if (!answer) return { outcome: 'no-answer' };
  const said = jsonIn(answer.body);
  if (
    answer.status !== 200 ||
    !isRegisterDeviceResponse(said) ||
    said.deviceId !== device.deviceId
  ) {
    return {
      outcome: 'not-registered',
      status: answer.status,
      body: answer.body,
    };
  }
  await saveRegistered(database, device.deviceId);
  return undefined;
}

// Getting a device that is ready to send is done by one request at a time, so requests
// that start together make one device identity and register it once (SHARING-20.1).
let lastTurn: Promise<unknown> = Promise.resolve();

export function inDeviceTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = lastTurn.then(work);
  lastTurn = turn.catch(() => undefined);
  return turn;
}

/** Prepares a device for an encrypted request without registering it before the draft is saved. */
export function prepareSigningDevice(
  database: Database,
  onSeedReadError: (cause: unknown) => never,
) {
  return inDeviceTurn(() => ensureDevice(database, onSeedReadError));
}

/**
 * Sends a signed request to the API, making and registering this phone's device identity
 * first when it has none. Rejects when the method or the path cannot be signed, and when
 * the identity cannot be read or saved.
 */
export async function sendApiRequest(
  database: Database,
  request: ApiRequest,
): Promise<ApiResult> {
  const { apiUrl, method, path } = request;
  assertSignable(method, path);
  const body = bytesToSend(request.body);
  if (body.length > 0 && (method === 'GET' || method === 'HEAD')) {
    throw new Error(`A ${method} request cannot carry a body`);
  }

  // Read before waiting for the turn, which may be the one that replaces the identity.
  const replacements = localDataReplacements(database);
  const owner =
    request.deviceId ?? (await readStoredDevice(database))?.deviceId;
  const device = await inDeviceTurn(
    async (): Promise<SigningDevice | ApiResult> => {
      // Made on data that an import or a move has replaced by now, whoever's identity the
      // phone holds: one left with none makes none for it (BACKUP-86.1).
      if (localDataReplacements(database) !== replacements)
        return { outcome: 'identity-changed' };
      // A new identity is no stand-in for the request's own, lost or not.
      const ready = await (owner === undefined
        ? ensureDevice(database, request.onSeedReadError)
        : readSigningDevice(database, owner, request.onSeedReadError));
      if (!ready) return { outcome: 'identity-changed' };
      if (ready === 'lost') return { outcome: 'authorization-lost' };
      if (ready.registered) return ready;
      return (await register(database, ready, request)) ?? ready;
    },
  );
  if ('outcome' in device) return device;
  await request.beforeSend?.();

  const answer = await exchange(
    database,
    device,
    { apiUrl, method, path, body, contentType: 'application/octet-stream' },
    request,
  );
  return answer ? { outcome: 'answered', ...answer } : { outcome: 'no-answer' };
}
