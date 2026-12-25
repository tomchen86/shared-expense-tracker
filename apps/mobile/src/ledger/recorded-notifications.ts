import { requireOptionalNativeModule } from 'expo';

/**
 * What the action of LEDGER-685.1 writes in a file of its own for each notification with an
 * amount, as JSON in UTF-8 (ADR-0097).
 */
export interface NotificationRecord {
  /** Goes up when a later version of the app writes something else. */
  version: 1;
  /** A version 4 UUID in lowercase, which the file is named by. */
  id: string;
  /** When the action ran, in whole milliseconds since 1970. */
  arrivedAt: number;
  /**
   * How far the phone's time zone was from UTC then, in whole minutes, more than zero east of
   * it: 660 in Sydney in summer, -300 in New York in winter. LEDGER-698.1 says which the app
   * takes.
   */
  utcOffsetMinutes: number;
  /**
   * The ISO 4217 code of the currency of the phone's region then. Null when the region has none
   * or the system names none. LEDGER-698.1 says which the app takes.
   */
  regionCurrency: string | null;
  /** The four texts, as LEDGER-695.1 leaves them. One that the shortcut left out is null. */
  app: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
}

/** A record's file that is still on the phone. */
export interface WaitingRecord {
  /** What `removeWaitingRecord` takes. */
  name: string;
  /** What the file holds: a `NotificationRecord`, or whatever else. Null when it cannot be read. */
  text: string | null;
}

/** Every file that waits, in no order. One that cannot be read keeps none of the others back. */
export const listWaitingRecords = async (): Promise<WaitingRecord[]> =>
  native ? native.list() : [];

/** Deletes one waiting file. Rejects when it is still there afterwards. */
export const removeWaitingRecord = async (name: string): Promise<void> =>
  native?.remove(name);

/**
 * Calls `listener` after the action has written a file while the app runs, in the foreground or
 * not. Returns the function that ends it.
 */
export function onNotificationRecorded(listener: () => void): () => void {
  const subscription = native?.addListener('onRecorded', listener);
  return () => subscription?.remove();
}

/** How the recording switch of this phone is (SHELL-121.1). `untouched`: never turned, so off. */
export type RecordingSwitch = 'untouched' | 'on' | 'off';

/**
 * How the recording switch is, or null on a phone without the action: before iOS 27, on Android and
 * in Jest. Never rejects: one that cannot be read is `off`, as the action takes it (LEDGER-700.1).
 */
export const readRecordingSwitch = async (): Promise<RecordingSwitch | null> =>
  native ? native.recording() : null;

/**
 * Turns the recording switch, which nothing but the app does. Once it resolves, the action goes by
 * it, also after the phone was switched off and on. Rejects when it could not be saved: the switch is
 * then as it was before.
 */
export const turnRecordingSwitch = async (on: boolean): Promise<void> =>
  native?.setRecording(on);

/**
 * The app's own module, modules/payment-notifications, which holds the action, the folder of its
 * files and, in the same folder, the recording switch (ADR-0098). The switch is not among the files
 * that wait. Null where the module is not built in: on Android and in Jest. Nothing waits there. The
 * acceptance tests stand in for this file (payment-notifications-app).
 */
const native = requireOptionalNativeModule<{
  list(): Promise<WaitingRecord[]>;
  remove(name: string): Promise<void>;
  recording(): Promise<RecordingSwitch | null>;
  setRecording(on: boolean): Promise<void>;
  addListener(event: 'onRecorded', listener: () => void): { remove(): void };
}>('PaymentNotifications');
