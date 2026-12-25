// What makes a notification a payment: an amount in one of its texts (LEDGER-689.1). It is
// looked for before anything of the notification is written on the phone, so the native code
// that writes it holds the pattern and the limit here a second time, as the same text and the
// same number, which a test compares (ADR-0097).

/** The longest text of a notification that is kept, in Unicode code points (LEDGER-695.1). */
export const NOTIFICATION_TEXT_LIMIT = 5120;

/**
 * The amounts of LEDGER-689.1 beside the marks of LEDGER-690.1, as one regular expression
 * without flags, in what JavaScript and ICU read alike: no `\d`, `\s`, `\b` or `\p`.
 */
export const NOTIFICATION_AMOUNT_PATTERN: string = '(?!)';

const amount = new RegExp(NOTIFICATION_AMOUNT_PATTERN);

/** Whether `text`, a notification's title, subtitle or body, holds an amount (LEDGER-689.1). */
export const hasNotificationAmount = (text: string): boolean =>
  amount.test(text);
