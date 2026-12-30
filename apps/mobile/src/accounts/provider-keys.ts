import type { Provider } from '@shared-expense/domain/api';

// The keys that Apple and Google check their tokens with, as the phone gets them from the
// provider itself (ACCOUNTS-68.1 to ACCOUNTS-71.1, ADR-0103).

/**
 * What the provider's key list has under `keys`, once it was asked for it; undefined when it
 * cannot be had, or was asked for less than a minute ago.
 */
export async function askForKeys(
  provider: Provider,
): Promise<readonly unknown[] | undefined> {
  void provider;
  throw new Error('Not implemented');
}
