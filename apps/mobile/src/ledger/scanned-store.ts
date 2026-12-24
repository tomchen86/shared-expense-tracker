// The store that a scan read, and which of those used before it is (LEDGER-660.1, LEDGER-661.1).
import {
  compareReceiptAddress,
  storeMerchant,
  storeNameKey,
  tidyStoreName,
  type ReceiptLine,
} from '@shared-expense/domain';
import type { Store } from './expenses';

/** The store that a scan read. */
export interface ScannedStore {
  /** Its name, as the receipt prints it. */
  printed: string;
  /** The recent store that it is, when there is exactly one that it can be. */
  used?: Store;
  /** The category that it has in the form's space, when it has one there (LEDGER-664.1). */
  categoryId?: string;
}

/**
 * The one of the recent stores `stores` that a receipt with the text `pages` can be of, when it
 * prints `printed` as its store's name; undefined when none or several can (LEDGER-661.1).
 */
export function usedStore(
  stores: readonly Store[],
  printed: string,
  pages: readonly (readonly ReceiptLine[])[],
): Store | undefined {
  const merchant = storeMerchant(printed);
  const names = [printed, tidyStoreName(printed)].map(storeNameKey);
  const atAddress: Store[] = [];
  const byName: Store[] = [];
  for (const store of stores) {
    const isNamed = names.includes(storeNameKey(store.name));
    if (!isNamed && !(merchant && storeMerchant(store.name) === merchant))
      continue;
    const answer =
      store.address === null
        ? undefined
        : compareReceiptAddress(pages, store.address);
    if (answer === 'same') atAddress.push(store);
    // The map names every branch of a merchant alike, so there the address has to say which.
    else if (isNamed && !answer && (store.address === null || !merchant))
      byName.push(store);
  }
  const [first, ...others] = atAddress.length ? atAddress : byName;
  return others.every(
    ({ name, address }) =>
      storeNameKey(name) === storeNameKey(first.name) &&
      address === first.address,
  )
    ? first
    : undefined;
}
