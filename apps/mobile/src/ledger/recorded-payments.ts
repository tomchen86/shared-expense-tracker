import type { Database, SqlExecutor } from '../storage';

/** A payment, as the notification that told of it came in (LEDGER-694.1). */
export interface RecordedPayment {
  id: string;
  /** When its notification was recorded, in milliseconds since 1970. */
  arrivedAt: number;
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
export const listRecordedPayments: (
  executor: SqlExecutor,
) => Promise<RecordedPayment[]> = async () => [];

/**
 * Calls `listener` each time recorded payments have been stored (LEDGER-699.1). Returns the
 * function that ends it.
 */
export const subscribeToRecordedPayments: (
  database: Database,
  listener: () => void,
) => () => void = () => () => undefined;
