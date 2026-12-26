import { formatAmount, tidyStoreName } from '@shared-expense/domain';
import { namedStore, type Store } from './expenses';
import { amountPaid, type PaymentToEnter } from './pending-payments';
import { usedStore, type ScannedStore } from './scanned-store';
import type { GivenBy } from './use-expense-form';

/** What a payment fills in on New Expense; the store and what goes with it only with a shop. */
interface PaymentDraft {
  currency: string;
  amount: string;
  date: string;
  categoryId: string;
  fallbackCategoryId: string;
  title: string;
  store?: Store;
  storeSearch: string;
  scannedStore?: ScannedStore;
  givenBy: GivenBy;
}

/**
 * What New Expense holds as it opens from the payment (LEDGER-732.1). `stores` are the recent
 * stores, and `regionCurrency` is the currency when the payment's amounts do not share one.
 */
export function paymentDraft(
  payment: PaymentToEnter,
  stores: readonly Store[],
  today: string,
  regionCurrency: string,
): PaymentDraft {
  const { amounts, category, date, shop } = payment;
  const paid = amountPaid(payment);
  const currencies = [...new Set(amounts.map(({ currency }) => currency))];
  const draft: PaymentDraft = {
    currency: currencies.length === 1 ? currencies[0] : regionCurrency,
    amount: paid ? formatAmount(paid.amountMinor, paid.currency)! : '',
    // Still to come after a flight west, and no expense has such a day (LEDGER-18.1).
    date: date < today ? date : today,
    categoryId: category.id,
    fallbackCategoryId: category.id,
    title: '',
    storeSearch: '',
    // A scan leaves the day and the store as if the user had chosen them (LEDGER-735.1). It leaves
    // any title and amount that is there.
    givenBy: { date: 'user' },
  };
  if (shop === null) return draft;
  const title = tidyStoreName(shop);
  return {
    ...draft,
    title,
    storeSearch: title,
    store: usedStore(stores, shop, []) ?? namedStore(title),
    // As if a scan had read it (LEDGER-733.1). The look-up of the row's category never answers
    // Uncategorized: that one says that it has no answer.
    scannedStore: {
      printed: shop,
      categoryId: category.isUncategorized ? undefined : category.id,
    },
    givenBy: { date: 'user', store: 'user' },
  };
}
