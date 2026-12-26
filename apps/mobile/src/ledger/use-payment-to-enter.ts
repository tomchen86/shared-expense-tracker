import { useEffect, useState } from 'react';
import { useLocalDatabase, useLocalIdentity } from '../shell';
import { readPaymentToEnter, type PaymentToEnter } from './pending-payments';
import { defaultCurrency } from './use-expense-form';

/** How long New Expense waits for the payment that it opens from (LEDGER-736.1). */
const WAIT_MS = 2000;

/**
 * The payment that New Expense opens from, by the ID of one of its recorded payments: undefined
 * until it is known, and null when there is none that is pending, or none could be read in time
 * (LEDGER-736.1). The first answer is the only one: whatever becomes of the payment or of the ID
 * later, the form keeps it (LEDGER-737.1).
 */
export function usePaymentToEnter(id: string | undefined) {
  const database = useLocalDatabase();
  const identity = useLocalIdentity();
  const [payment, setPayment] = useState<PaymentToEnter | null | undefined>(
    id === undefined ? null : undefined,
  );
  useEffect(() => {
    if (id === undefined) return;
    const answer = (found: PaymentToEnter | null) =>
      setPayment((known) => (known === undefined ? found : known));
    const none = () => answer(null);
    const late = setTimeout(none, WAIT_MS);
    readPaymentToEnter(database, identity, defaultCurrency(), id).then(
      (found) => answer(found ?? null),
      none,
    );
    return () => clearTimeout(late);
  }, [database, identity, id]);
  return payment;
}
