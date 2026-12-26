import type { Database, SqlExecutor, SqlValue } from '../storage';
import { phoneSystem } from '../ui/phone-system';
import type { RecordingSwitch } from './recorded-notifications';
import { RECORDING_SHORTCUTS } from './recording-shortcuts';

/** A payment, as the notification that told of it came in (LEDGER-694.3). */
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
  /** The app that showed the notification, by its name on that phone, never its package. */
  app: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
  /** The longer text that Android shows once a notification is expanded. Null on iOS. */
  longText: string | null;
}

/**
 * How the recording switch is, or null where there is no setting for it (SHELL-120.2): on an iPhone
 * in a build that names no shortcuts, which Android does not need, and on a phone that can record
 * no payment or cannot say. Never rejects.
 */
export async function readRecordingSetting(): Promise<RecordingSwitch | null> {
  if (phoneSystem !== 'android' && !RECORDING_SHORTCUTS) return null;
  try {
    // Loaded only here, since it loads `expo`, which puts its own `fetch` in place: whatever loads the
    // ledger, sharing and sync too, loads this file. Not with `import()`, which in a development
    // build may fetch a bundle first; `require` finds it in the app's own bundle in every build.
    const { readRecordingSwitch } =
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      require('./recorded-notifications') as typeof import('./recorded-notifications');
    return await readRecordingSwitch();
  } catch {
    return null;
  }
}

/**
 * The recorded payments, the newest first (LEDGER-699.3). None while the user has recording off,
 * which hides them; where there is no setting nobody could show them again (LEDGER-701.2).
 */
export async function listRecordedPayments(
  executor: SqlExecutor,
): Promise<RecordedPayment[]> {
  const payments = executor.all<RecordedPayment>(
    `SELECT id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, title, subtitle, body,
       longText
     FROM recorded_payments ORDER BY arrivedAt DESC, id`,
  );
  // Asked last, also after a read that failed: one that the switch is turned off under gives none.
  const recording = await payments.then(
    readRecordingSetting,
    readRecordingSetting,
  );
  return recording && recording !== 'on' ? [] : payments;
}

/**
 * Stores a payment that came in on this phone, `row` being its values in the order of these columns.
 * Only one that is there already is passed over: a row that is refused for any other reason fails,
 * or its file would go without it. XXX is ISO 4217's code for "no currency", which iOS gives for
 * some regions without one.
 */
export const storeRecordedPayment = (executor: SqlExecutor, row: SqlValue[]) =>
  executor.run(
    `INSERT INTO recorded_payments
       (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app, title, subtitle, body, longText)
     VALUES (?, ?, ?, NULLIF(?, 'XXX'), ?, ?, ?, ?, ?, ?) ON CONFLICT (id) DO NOTHING`,
    row,
  );

const listeners = new WeakMap<Database, Set<() => void>>();

/**
 * Calls `listener` each time recorded payments have been stored (LEDGER-699.3), and each time the
 * recording switch was turned (LEDGER-702.1). Returns the function that ends it.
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

/** Called once recorded payments have been stored, or the recording switch was turned. */
export function notifyPaymentsRecorded(database: Database) {
  for (const listener of listeners.get(database) ?? []) listener();
}
