import { requireOptionalNativeModule } from 'expo';

/**
 * What the action of LEDGER-685.1 on iOS, and the listener of LEDGER-750.1 on Android, write in a
 * file of its own for each notification with an amount, as JSON in UTF-8 (ADR-0097, ADR-0100). A
 * file never moves to the other system, so it does not say which one wrote it.
 */
export interface NotificationRecord {
  /** Goes up when a later version of the app writes something else. */
  version: 1;
  /** A version 4 UUID in lowercase, which the file is named by. */
  id: string;
  /**
   * When the action ran or, on Android, when the system says that the notification was posted, in
   * whole milliseconds since 1970.
   */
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
  /**
   * The texts, as LEDGER-695.2 leaves them. One that the shortcut left out, or that the notification
   * does not have, is null. LEDGER-754.1 says which text is which on Android, and that `app` is the
   * name that the phone shows, never the package.
   */
  app: string | null;
  title: string | null;
  subtitle: string | null;
  body: string | null;
  /** Only the listener writes it: the text that Android shows once a notification is expanded. */
  longText?: string | null;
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
 * Calls `listener` after the action, or on Android the listener, has written a file while the app
 * runs, in the foreground or not. Returns the function that ends it.
 */
export function onNotificationRecorded(listener: () => void): () => void {
  const subscription = native?.addListener('onRecorded', listener);
  return () => subscription?.remove();
}

/** How the recording switch of this phone is (SHELL-121.2). `untouched`: never turned, so off. */
export type RecordingSwitch = 'untouched' | 'on' | 'off';

/**
 * How the recording switch is, or null on a phone that can record no payment: an iPhone before
 * iOS 27, an Android phone that cannot give an app the access to notifications (LEDGER-750.1), and
 * in Jest. Never rejects: one that cannot be read is `off`, as the action and the listener take it
 * (LEDGER-700.1, LEDGER-755.1).
 */
export const readRecordingSwitch = async (): Promise<RecordingSwitch | null> =>
  native ? native.recording() : null;

/**
 * Turns the recording switch, which nothing but the app does. Once it resolves, the action or the
 * listener goes by it, also after the phone was switched off and on. On Android, `on` also asks the
 * system for the listener and `off` lets it go, and the module keeps when it was turned on, because
 * nothing that was posted before is recorded (LEDGER-755.1); neither asks the user anything. Rejects
 * when it could not be saved: the switch is then as it was before.
 */
export const turnRecordingSwitch = async (on: boolean): Promise<void> =>
  native?.setRecording(on);

/**
 * The access to notifications that the user gives this app in Android's settings: `missing` without
 * it, `given` with it, and `notConnected` when it is there and the recording switch is on, but Android
 * has not connected the listener, so nothing is recorded. With the switch off it is never that.
 */
export type NotificationAccess = 'missing' | 'given' | 'notConnected';

/**
 * How the access is now. Null where the module knows no such access: on an iPhone and in Jest. Rejects
 * only when Android itself fails to say it, and what the app shows then stays as it was. When the
 * access is there, the recording switch is on and the listener is not connected, this also has Android
 * connect it, because Android does not do that by itself once the app has let it go (LEDGER-762.1),
 * and answers as soon as it is connected, or with `notConnected` after 5 seconds (LEDGER-764.1). So
 * the app asks each time it is opened or comes to the foreground, and once it has turned the switch on
 * (SHELL-136.1), and nothing that stores or gives a payment waits for the answer.
 */
export const readNotificationAccess =
  async (): Promise<NotificationAccess | null> =>
    native?.access ? native.access() : null;

/**
 * Opens the page of Android's settings on which the user gives this app the access, or takes it
 * away (SHELL-134.1). Resolves once the page was asked for, not when the user comes back. Rejects
 * when the phone has no such page to open.
 */
export const openNotificationAccess = async (): Promise<void> =>
  native?.openAccess?.();

/**
 * The names of the apps on the list (LEDGER-751.1) that are on this phone now, as the phone shows
 * them, in no order; one for which the phone gives no name is left out. Empty on an iPhone and in
 * Jest. Rejects only when Android itself fails to say it.
 */
export const readListedApps = async (): Promise<string[]> =>
  native?.listedApps ? native.listedApps() : [];

/**
 * The app's own module, modules/payment-notifications, which holds the action on iOS and the listener
 * on Android, the folder of their files and, in the same folder, the recording switch (ADR-0098,
 * ADR-0100). The switch is not among the files that wait. Only Android's has the last three
 * functions. Null where the module is not built in, as in Jest: nothing waits there. The acceptance
 * tests stand in for this file (payment-notifications-app).
 */
const native = requireOptionalNativeModule<{
  list(): Promise<WaitingRecord[]>;
  remove(name: string): Promise<void>;
  recording(): Promise<RecordingSwitch | null>;
  setRecording(on: boolean): Promise<void>;
  access?(): Promise<NotificationAccess>;
  openAccess?(): Promise<void>;
  listedApps?(): Promise<string[]>;
  addListener(event: 'onRecorded', listener: () => void): { remove(): void };
}>('PaymentNotifications');
