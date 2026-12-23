import { useEffect, useState } from 'react';
import { currencyDecimals } from '@shared-expense/domain';
import { canScanReceipts } from './scan-receipt';

/**
 * Whether a receipt can be scanned for an expense in `currency`: once the phone has said that it
 * can scan (LEDGER-560.1), and in a currency that a receipt is ever read in (LEDGER-501.1).
 */
export function useCanScan(currency: string) {
  const [phoneCan, setPhoneCan] = useState(false);
  useEffect(() => {
    void canScanReceipts().then(setPhoneCan);
  }, []);
  return phoneCan && currencyDecimals(currency) === 2;
}
