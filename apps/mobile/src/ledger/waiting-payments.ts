import { AppState } from 'react-native';
import {
  NOTIFICATION_TEXT_LIMIT,
  hasNotificationAmount,
  isSyncUuid,
} from '@shared-expense/domain';
import type { Database, SqlValue } from '../storage';
import { isBeingReplaced } from '../sync/replacements';
import {
  listWaitingRecords,
  onNotificationRecorded,
  removeWaitingRecord,
  type NotificationRecord,
} from './recorded-notifications';
import { notifyPaymentsRecorded } from './recorded-payments';

// How the records that the action leaves in files become recorded payments. A file goes only
// once its payment is there for good, and the payment's key is the record's ID. So the app can
// end between any two steps, and two rounds can run at once: a file that is found again adds
// nothing. What the action has done to a text, and looked for in it, is done here once more:
// tests run this, and not the Swift (ADR-0097).

const TEXTS = ['app', 'title', 'subtitle', 'body'] as const;

/** What a file says, or null when that cannot be read. */
function parsed(text: string | null): NotificationRecord | null {
  try {
    return JSON.parse(text ?? '') as NotificationRecord | null;
  } catch {
    return null;
  }
}

/**
 * Whether this version of the app writes such a record (LEDGER-698.1). One that the table
 * would refuse does not pass: the payments are stored together, and a single damaged file
 * would keep all the others back.
 */
const isRecord = (
  record: NotificationRecord | null,
): record is NotificationRecord =>
  record?.version === 1 &&
  isSyncUuid(record.id) &&
  // A whole number of milliseconds, and a moment that a date can have.
  new Date(record.arrivedAt).getTime() === record.arrivedAt &&
  Number.isInteger(record.utcOffsetMinutes) &&
  Math.abs(record.utcOffsetMinutes) < 24 * 60 &&
  (record.regionCurrency === null ||
    (typeof record.regionCurrency === 'string' &&
      /^[A-Z]{3}$/.test(record.regionCurrency))) &&
  TEXTS.every(
    (name) => record[name] === null || typeof record[name] === 'string',
  );

/** What is kept of a text (LEDGER-695.1). */
const kept = (text: string | null) =>
  text &&
  [...text.replaceAll('\u0000', '')].slice(0, NOTIFICATION_TEXT_LIMIT).join('');

/** Deletes a file that is done with. One that stays is found again, which does no harm. */
const forget = (name: string) =>
  removeWaitingRecord(name).catch(() => undefined);

/**
 * Stores every record that waits as a recorded payment, and deletes one without an amount
 * (LEDGER-691.1, LEDGER-697.1). Rejects when it cannot find out which there are, or cannot
 * store them, as while the data is being replaced (BACKUP-122.1): then they still wait.
 */
export async function storeWaitingPayments(database: Database): Promise<void> {
  const payments: { file: string; row: SqlValue[] }[] = [];
  for (const { name, text } of await listWaitingRecords()) {
    const record = parsed(text);
    if (!isRecord(record)) continue;
    const [app, ...shown] = TEXTS.map((each) => kept(record[each]));
    if (shown.some((each) => each && hasNotificationAmount(each)))
      payments.push({
        file: name,
        row: [
          record.id,
          record.arrivedAt,
          record.utcOffsetMinutes,
          record.regionCurrency,
          app,
          ...shown,
        ],
      });
    else await forget(name);
  }
  if (payments.length === 0) return;
  await database.transaction(async (tx) => {
    if (isBeingReplaced(database))
      throw new Error('The local data is being replaced');
    for (const { row } of payments)
      // Only a payment that is there already is passed over. A row that is refused for any
      // other reason fails, or its file would go without it. XXX is ISO 4217's code for "no
      // currency", which iOS gives for some regions without one.
      await tx.run(
        `INSERT INTO recorded_payments
           (id, arrivedAt, utcOffsetMinutes, regionCurrency, app, title, subtitle, body, system)
         VALUES (?, ?, ?, NULLIF(?, 'XXX'), ?, ?, ?, ?, 'ios') ON CONFLICT (id) DO NOTHING`,
        row,
      );
  });
  notifyPaymentsRecorded(database);
  for (const { file } of payments) {
    // Once "Replace" is tapped, what was just stored goes with the replaced data. The files
    // that are still there bring it into the new data.
    if (isBeingReplaced(database)) return;
    await forget(file);
  }
}

/**
 * The same where the app does it by itself: without an alert, because what fails now is
 * stored the next time (LEDGER-697.1).
 */
export const storeWaitingPaymentsQuietly = (database: Database) =>
  void storeWaitingPayments(database).catch(() => undefined);

/**
 * Stores what waits now, each time the user comes back to the app, and each time the action
 * has recorded a notification (LEDGER-696.1). Returns the function that ends it.
 */
export function watchWaitingPayments(database: Database): () => void {
  const store = () => storeWaitingPaymentsQuietly(database);
  // Listens before it looks, or it would miss what is recorded while it looks.
  const stopListening = onNotificationRecorded(store);
  store();
  const appState = AppState.addEventListener('change', (state) => {
    if (state === 'active') store();
  });
  return () => {
    stopListening();
    appState.remove();
  };
}
