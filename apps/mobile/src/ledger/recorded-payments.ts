import type { Database, SqlExecutor, SqlValue } from '../storage';

/** A payment, as the notification that told of it came in (LEDGER-694.1). */
export interface RecordedPayment {
  id: string;
  /** When its notification was recorded, in milliseconds since 1970. */
  arrivedAt: number;
  /** How far the phone's time zone was from UTC then, in minutes, more than zero east of it. */
  utcOffsetMinutes: number;
  /** The ISO 4217 code of the currency of the phone's region then, not the payment's. */
  regionCurrency: string | null;
  /** The system of the phone it came in on. After a move the new phone has the old one's too. */
  system: 'ios' | 'android';
  /** The app that showed the notification: its name on iOS, its package on Android. */
  app: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
  /** The longer text that Android shows once a notification is expanded. Null on iOS. */
  longText: string | null;
}

/** The recorded payments, the newest first (LEDGER-699.1). */
export const listRecordedPayments = (
  executor: SqlExecutor,
): Promise<RecordedPayment[]> =>
  executor.all(
    `SELECT id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, title, subtitle, body,
       longText
     FROM recorded_payments ORDER BY arrivedAt DESC, id`,
  );

/**
 * Stores a payment that came in on an iPhone, `row` being its values in the order of these columns.
 * Only one that is there already is passed over: a row that is refused for any other reason fails,
 * or its file would go without it. XXX is ISO 4217's code for "no currency", which iOS gives for
 * some regions without one.
 */
export const storeRecordedPayment = (executor: SqlExecutor, row: SqlValue[]) =>
  executor.run(
    `INSERT INTO recorded_payments
       (id, arrivedAt, utcOffsetMinutes, regionCurrency, app, title, subtitle, body, system)
     VALUES (?, ?, ?, NULLIF(?, 'XXX'), ?, ?, ?, ?, 'ios') ON CONFLICT (id) DO NOTHING`,
    row,
  );

const listeners = new WeakMap<Database, Set<() => void>>();

/**
 * Calls `listener` each time recorded payments have been stored (LEDGER-699.1). Returns the
 * function that ends it.
 */
export function subscribeToRecordedPayments(
  database: Database,
  listener: () => void,
): () => void {
  let subscribers = listeners.get(database);
  if (!subscribers) {
    subscribers = new Set();
    listeners.set(database, subscribers);
  }
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

/** Called once recorded payments have been stored. */
export function notifyPaymentsRecorded(database: Database) {
  for (const listener of listeners.get(database) ?? []) listener();
}
