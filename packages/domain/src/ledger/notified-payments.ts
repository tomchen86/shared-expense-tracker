/** An amount that a notification's text holds (LEDGER-705.1). */
export interface NotificationAmount {
  amountMinor: number;
  currency: string;
}

/** What a phone's automation handed over of one notification (LEDGER-694.1). */
export interface PaymentNotification {
  id: string;
  /** When it arrived, in milliseconds since 1970. */
  arrivedAt: number;
  /** The phone's offset from UTC then, in whole minutes east of it. */
  utcOffsetMinutes: number;
  /** The currency of the phone's region then, if it had one. */
  regionCurrency: string | null;
  app: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
  /** The longer text that Android shows once a notification is expanded. Null on iOS. */
  longText: string | null;
}

/** A payment that one notification tells of, or several of different apps (LEDGER-714.1). */
export interface NotifiedPayment {
  /** The IDs of its notifications, in the order in which they arrived. */
  notificationIds: string[];
  /** When the first of them arrived, in milliseconds since 1970. */
  arrivedAt: number;
  /** The offset from UTC that was kept with the first of them (LEDGER-716.1). */
  utcOffsetMinutes: number;
  /** The shop, or what the notification says; null when it says nothing but an amount. */
  title: string | null;
  /** The card or the app; null when neither is known. */
  source: string | null;
  /** The payment's amount, when it is the only one here, or else those that it may be (LEDGER-711.1). */
  amounts: NotificationAmount[];
}

/**
 * The amounts in `text` from left to right, null for one that no expense can hold
 * (LEDGER-705.1, LEDGER-707.1). `regionCurrency` is the phone region's currency, if it has one.
 */
export const notificationAmounts: (
  text: string,
  regionCurrency: string | null,
) => (NotificationAmount | null)[] = () => [];

/**
 * The payments that `notifications`, in any order, tell of, in the order in which they arrived
 * (LEDGER-714.1). `regionCurrency` is the currency of the phone's region now, for a notification
 * that was kept without one (LEDGER-708.1).
 */
export const notifiedPayments: (
  notifications: readonly PaymentNotification[],
  regionCurrency: string | null,
) => NotifiedPayment[] = () => [];
