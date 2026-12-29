import type { Provider } from '@shared-expense/domain/api';
import type { AppEnv } from '../app';

/** How long keys are used after the provider sent them (ACCOUNTS-23.1). */
const KEEP_MS = 600_000;
/** The shortest time between two requests to a provider (ACCOUNTS-24.1). */
const ASK_INTERVAL_MS = 60_000;
/** How long a provider's answer may take, to its last byte (ACCOUNTS-21.1). */
const ANSWER_MS = 5_000;

const KEYS_URL: Record<Provider, string> = {
  apple: 'https://appleid.apple.com/auth/keys',
  google: 'https://www.googleapis.com/oauth2/v3/certs',
};

/** A provider's keys that RS256 can be checked with, by key ID. */
type Keys = Map<string, JsonWebKey>;

/** What this instance of the API has from a provider, and when it asked it last. */
interface Held {
  keys: Keys;
  gotAtMs: number;
  askedAtMs: number;
  asking?: Promise<Keys | undefined>;
}

const nothing = (): Held => ({
  keys: new Map(),
  gotAtMs: -Infinity,
  askedAtMs: -Infinity,
});
const held: Record<Provider, Held> = { apple: nothing(), google: nothing() };

/** Asks a provider for its keys once; resolves with nothing when they cannot be had. */
async function ask(provider: Provider): Promise<Keys | undefined> {
  try {
    const answer = await fetch(KEYS_URL[provider], {
      // workerd does not take `error`. A redirect is no 200, and goes no further.
      redirect: 'manual',
      signal: AbortSignal.timeout(ANSWER_MS),
    });
    if (answer.status !== 200) {
      await answer.body?.cancel();
      return undefined;
    }
    const list = (await answer.json()) as { keys: Iterable<unknown> };
    const keys: Keys = new Map();
    for (const listed of list.keys) {
      const { kty, kid, use, alg, n, e } = Object(listed) as JsonWebKey & {
        kid?: unknown;
      };
      if (
        kty === 'RSA' &&
        typeof kid === 'string' &&
        (use === undefined || use === 'sig') &&
        (alg === undefined || alg === 'RS256')
      ) {
        keys.set(kid, { kty, n, e });
      }
    }
    return keys.size > 0 ? keys : undefined;
  } catch {
    return undefined;
  }
}

/**
 * The provider's key of this ID. `token` when the provider does not list it, and
 * `unavailable` when that cannot be told now (ACCOUNTS-22.1).
 */
export async function providerKey(
  { now, usage }: AppEnv['Bindings'],
  provider: Provider,
  kid: string,
): Promise<JsonWebKey | 'token' | 'unavailable'> {
  const own = held[provider];
  const time = now();
  const key = time - own.gotAtMs < KEEP_MS && own.keys.get(kid);
  if (key) return key;
  // The minute alone decides, also while `asking` is set: a request whose Worker was
  // ended in the middle never settles, and must not keep every later sign-in waiting.
  if (time - own.askedAtMs >= ASK_INTERVAL_MS) {
    own.askedAtMs = time;
    own.asking = ask(provider).then((keys) => {
      if (keys) Object.assign(own, { keys, gotAtMs: now() });
      own.asking = undefined;
      return keys;
    });
    // Others wait for the same answer, so it does not end with the phone that hangs up.
    usage.afterAnswer(own.asking.then(() => undefined));
  }
  const keys = await own.asking;
  return keys ? (keys.get(kid) ?? 'token') : 'unavailable';
}
