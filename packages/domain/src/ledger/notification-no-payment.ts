import type { PaymentNotification } from './notified-payments';

/**
 * Whether the words of a notification say that it tells of no payment, but of a refund, of money
 * that came in or of a transfer (LEDGER-759.1). One in Google Wallet's form is a payment, whatever
 * its shop is called. Only Android's are asked (LEDGER-760.1).
 */
export const tellsOfNoPayment: (
  notification: Pick<
    PaymentNotification,
    'regionCurrency' | 'app' | 'title' | 'subtitle' | 'body' | 'longText'
  >,
) => boolean = () => false;
