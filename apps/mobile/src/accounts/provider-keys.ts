import type { Provider } from '@shared-expense/domain/api';
import { isProviderKey } from '@shared-expense/domain/crypto';
import { fetchAnswer } from '../sharing/api-request';
import { jsonIn } from '../sync/transport';

// The keys that Apple and Google check their tokens with, as the phone gets them from the
// provider itself (ACCOUNTS-68.1 to ACCOUNTS-71.1, ADR-0103).

/** How long keys are used after the provider sent them (ACCOUNTS-70.1). */
const KEEP_MS = 600_000;
/** The shortest time between two requests to a provider (ACCOUNTS-71.1). */
const ASK_INTERVAL_MS = 60_000;
/** How long a provider's answer may take, to its last byte (ACCOUNTS-68.1). */
const ANSWER_MS = 5_000;

const KEYS_URL: Record<Provider, string> = {
  apple: 'https://appleid.apple.com/auth/keys',
  google: 'https://www.googleapis.com/oauth2/v3/certs',
};

type Keys = readonly unknown[];

/** What the app has from a provider, and when it asked it last. */
interface Held {
  got?: { keys: Keys; atMs: number };
  askedAtMs: number;
  asking?: Promise<Keys | undefined>;
}

// In memory alone: an app that was launched again has none (ACCOUNTS-70.1).
const held = new Map<Provider, Held>();

/** The provider's keys that the app may still use without asking; undefined when it has none. */
export function keptKeys(provider: Provider): Keys | undefined {
  const got = held.get(provider)?.got;
  return got && Date.now() - got.atMs < KEEP_MS ? got.keys : undefined;
}

/** Asks a provider for its keys once. Nothing in the request says what they are for. */
async function fetchKeys(provider: Provider): Promise<Keys | undefined> {
  const answer = await fetchAnswer(
    KEYS_URL[provider],
    { method: 'GET', credentials: 'omit', redirect: 'error' },
    ANSWER_MS,
  );
  if (answer?.status !== 200) return undefined;
  const { keys } = Object(jsonIn(answer.body)) as { keys?: unknown };
  return Array.isArray(keys) && keys.some((key) => isProviderKey(key))
    ? keys
    : undefined;
}

/**
 * What the provider's key list has under `keys`, once it was asked for it; undefined when it
 * cannot be had, or was asked for less than a minute ago.
 */
export async function askForKeys(
  provider: Provider,
): Promise<Keys | undefined> {
  const own = held.get(provider) ?? { askedAtMs: -Infinity };
  held.set(provider, own);
  if (!own.asking && Date.now() - own.askedAtMs >= ASK_INTERVAL_MS) {
    own.askedAtMs = Date.now();
    // Whoever comes while this one is on its way waits for it (ACCOUNTS-71.1).
    own.asking = fetchKeys(provider).then((keys) => {
      if (keys) own.got = { keys, atMs: Date.now() };
      own.asking = undefined;
      return keys;
    });
  }
  return own.asking;
}
