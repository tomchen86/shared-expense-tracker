import { DatabaseSync } from 'node:sqlite';
import { act } from '@testing-library/react-native';
import type { RecordedPayment } from '../../src/ledger/recorded-payments';
import type {
  NotificationAccess,
  NotificationRecord,
  RecordingSwitch,
  WaitingRecord,
} from '../../src/ledger/recorded-notifications';
import type { Database, SqlExecutor, SqlValue } from '../../src/storage';
import { settle } from './shell-appearance-app';

// Stands in for src/ledger/recorded-notifications on the phone the app runs on (ADR-0097,
// ADR-0100): the folder in which the action, or on Android the listener, writes a file for each
// payment, the word it gives an app that runs, and the recording switch, which it asks first. The
// action is Swift and the listener Kotlin, which no test runs. A test writes the file that they
// would, with the texts as they were handed over: what the app makes of a text that was not cut, or
// that has no amount, is then the app's own doing. A phone with Android also has the access to
// notifications, the page of its settings where the user gives it, and the listed apps.
//
// It is no kinder than the phone: an answer holds the files that were there when the app asked,
// a word that nobody listens for is lost, and files come in no useful order.

type System = 'ios' | 'android';

interface Phone {
  system: System;
  files: Map<string, string | null>;
  listeners: Set<() => void>;
  cannotBeListed: boolean;
  cannotBeDeleted: boolean;
  /** Null on an iPhone without the action, and on an Android phone that cannot give the access. */
  recording: RecordingSwitch | null;
  /** Whether the user has given the app the access to notifications. Null on an iPhone. */
  access: boolean | null;
  /** Whether Android connects the listener when the app asks for it. */
  listenerConnects: boolean;
  /**
   * Whether Android has it connected. It never is at first, as after the app has let it go: Android
   * then does not connect it by itself, also when the access is given again.
   */
  listenerConnected: boolean;
  accessCannotBeOpened: boolean;
  /** How many times the app has opened the page of Android's settings for the access. */
  accessOpened: number;
  /** The names of the apps on the list that are on the phone, as it gives them. */
  listedApps: string[];
  switchCannotBeSaved: boolean;
  databaseCannotBeOpened: boolean;
  held: Partial<Record<Step, Promise<void>>>;
  nextStatement: Promise<void> | undefined;
  recorded: number;
}

/** What the app asks of the phone, one after the other. */
export type Step =
  | 'listing'
  | 'deleting'
  | 'asking for the switch'
  | 'asking for the access'
  | 'asking for the listed apps';

const newPhone = (system: System): Phone => ({
  system,
  files: new Map(),
  listeners: new Set(),
  cannotBeListed: false,
  cannotBeDeleted: false,
  recording: system === 'android' ? 'untouched' : 'on',
  access: system === 'android' ? false : null,
  listenerConnects: true,
  listenerConnected: false,
  accessCannotBeOpened: false,
  accessOpened: 0,
  listedApps: [],
  switchCannotBeSaved: false,
  databaseCannotBeOpened: false,
  held: {},
  nextStatement: undefined,
  recorded: 0,
});

let phone = newPhone('ios');

/**
 * Call from beforeEach: a phone that has recorded nothing. An iPhone's switch is on. On Android it was
 * never turned on, the access is not given, and no app on the list is there. A file that runs on
 * Android says so here.
 */
export function resetNotifications(system: System = 'ios') {
  phone = newPhone(system);
  connection = undefined;
}

/** The app asks Android for the listener, or lets it go while the switch is off. */
function askForListener() {
  const { access, listenerConnects, recording } = phone;
  phone.listenerConnected =
    recording === 'on' && access === true && listenerConnects;
}

export const notificationFiles = {
  async listWaitingRecords(): Promise<WaitingRecord[]> {
    const { cannotBeListed } = phone;
    const found = [...phone.files]
      .map(([name, text]) => ({ name, text }))
      .reverse();
    await phone.held.listing;
    if (cannotBeListed) throw new Error('The files cannot be listed');
    return found;
  },
  async removeWaitingRecord(name: string) {
    await phone.held.deleting;
    if (phone.cannotBeDeleted) throw new Error('The file cannot be deleted');
    phone.files.delete(name);
  },
  onNotificationRecorded(listener: () => void) {
    phone.listeners.add(listener);
    return () => {
      phone.listeners.delete(listener);
    };
  },
  async readRecordingSwitch() {
    const { recording } = phone;
    await phone.held['asking for the switch'];
    return recording;
  },
  async turnRecordingSwitch(on: boolean) {
    // Saving takes the phone a moment, in which the switch is still as it was.
    for (let turn = 0; turn < 10; turn++) await Promise.resolve();
    if (phone.switchCannotBeSaved)
      throw new Error('The switch cannot be saved');
    phone.recording = on ? 'on' : 'off';
    askForListener();
  },
  async readNotificationAccess(): Promise<NotificationAccess | null> {
    const { access, recording } = phone;
    askForListener();
    const { listenerConnected } = phone;
    await phone.held['asking for the access'];
    if (access === null) return null;
    if (!access) return 'missing';
    return recording === 'on' && !listenerConnected ? 'notConnected' : 'given';
  },
  async openNotificationAccess() {
    if (phone.accessCannotBeOpened)
      throw new Error('The phone has no such page');
    phone.accessOpened += 1;
  },
  async readListedApps() {
    const { listedApps } = phone;
    await phone.held['asking for the listed apps'];
    return [...listedApps];
  },
} satisfies typeof import('../../src/ledger/recorded-notifications');

// What the action and the listener do

type Texts = Partial<
  Pick<NotificationRecord, 'app' | 'title' | 'subtitle' | 'body' | 'longText'>
>;

/** The ID of the `count`th record of a test. */
const recordId = (count: number) =>
  `5b2f3c8e-1d47-4a60-9c3b-${String(count).padStart(12, '0')}`;

/** When the action runs or the notification is posted, and where the phone is then. */
interface Moment {
  at?: number;
  id?: string;
  utcOffsetMinutes?: number;
  regionCurrency?: string | null;
}

/**
 * The action, or the listener, writes a file for a notification with these texts, and has not told
 * the app yet. The file is there whatever the switch says: with it off, one from before it was turned.
 * Unless told otherwise the phone is in Sydney in summer then. When the app reads the file it is
 * in Los Angeles, in the United States (jest.config.cjs, ledger-expense-app's `resetPhone`).
 */
export function writeRecord(
  texts: Texts,
  {
    at = Date.now(),
    id = recordId(++phone.recorded),
    utcOffsetMinutes = 660,
    regionCurrency = 'AUD',
  }: Moment = {},
): NotificationRecord {
  const record: NotificationRecord = {
    version: 1,
    id,
    arrivedAt: at,
    utcOffsetMinutes,
    regionCurrency,
    app: null,
    title: null,
    subtitle: null,
    body: null,
    // Only the listener writes this one.
    ...(phone.system === 'android' && { longText: null }),
    ...texts,
  };
  phone.files.set(`${id}.json`, JSON.stringify(record));
  return record;
}

/** The phone gives an app that runs its word that a file was written. */
export async function tellTheApp() {
  await act(async () => {
    for (const hear of [...phone.listeners]) hear();
  });
  await settle();
}

/** The action runs for a notification with these texts: it writes the file and tells the app. */
export async function actionRecords(texts: Texts, moment?: Moment) {
  const record = writeRecord(texts, moment);
  await tellTheApp();
  return record;
}

/** The same on Android, by the listener. */
export const listenerRecords = actionRecords;

/** The recorded payment that `record` becomes when nothing in its texts is changed. */
export const paymentOf = ({
  id,
  arrivedAt,
  utcOffsetMinutes,
  regionCurrency,
  app,
  title,
  subtitle,
  body,
  longText = null,
}: NotificationRecord): RecordedPayment => ({
  id,
  arrivedAt,
  utcOffsetMinutes,
  regionCurrency,
  system: phone.system,
  app,
  title,
  subtitle,
  body,
  longText,
});

// The files

/** A file that waits with this content, or one that cannot be read. */
export function leaveFile(name: string, text: string | null) {
  phone.files.set(name, text);
}

/** The files that still wait, with what they hold. */
export const stillWaiting = () => Object.fromEntries(phone.files);

/** Whether the phone can say which files wait. */
export function filesCanBeListed(can: boolean) {
  phone.cannotBeListed = !can;
}

export function filesCanBeDeleted(can: boolean) {
  phone.cannotBeDeleted = !can;
}

/** The phone keeps its answers to this step back until the returned function is called. */
export function hold(step: Step) {
  let release = () => undefined as void;
  phone.held[step] = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    phone.held[step] = undefined;
    await act(async () => release());
    await settle();
  };
}

// The recording switch

/**
 * The phone's switch, or null for a phone that can record nothing. Only while the app is closed:
 * nobody but the app turns it, so an app that runs need not ask again.
 */
export function recordingSwitchIs(recording: RecordingSwitch | null) {
  phone.recording = recording;
}

/** What the action or the listener would find. */
export const recordingSwitch = () => phone.recording;

export function switchCanBeSaved(can: boolean) {
  phone.switchCannotBeSaved = !can;
}

// Android's settings

/**
 * The user gives the app the access to notifications in Android's settings, or takes it away. The app
 * does not hear of it: a test goes to the background and comes back around this.
 */
export function accessIs(given: boolean) {
  phone.access = given;
  if (!given) phone.listenerConnected = false;
}

/** Whether Android connects the listener when the app asks for it, while the access is given. */
export function listenerConnects(does: boolean) {
  phone.listenerConnects = does;
}

/** Whether Android has connected the listener, so that a payment would be recorded. */
export const listenerIsConnected = () => phone.listenerConnected;

/** Whether the phone has a page of its settings for the access. */
export function accessCanBeOpened(can: boolean) {
  phone.accessCannotBeOpened = !can;
}

/** How many times the app has opened that page. */
export const accessOpened = () => phone.accessOpened;

/** The apps on the list (LEDGER-751.1) that are on the phone, by their names, in no useful order. */
export function listedAppsAre(...names: string[]) {
  phone.listedApps = names;
}

// What the app has made of them

/**
 * The SQL that gives a database a recorded payment with a text in every column that can have
 * one: a payment that a notification on Android told of.
 */
export const A_PAYMENT = `
  INSERT INTO recorded_payments (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app,
      title, subtitle, body, longText)
    VALUES ('5b2f3c8e-1d47-4a60-9c3b-000000000001', 1795329120250, 660, 'AUD', 'android',
      'Example Bank', 'Everyday Card', 'Bean Bar', '$4.50', 'You paid $4.50 at Bean Bar')`;

/**
 * The SQL that gives a database that has `A_PAYMENT` a row of each kind about what became of it, with
 * a text in every column: it was dismissed (LEDGER-742.1), and entered by an expense that has left the
 * phone with its group (LEDGER-740.1).
 */
export const WHAT_BECAME_OF_IT = `
  INSERT INTO dismissed_payments (recordedPaymentId)
    VALUES ('5b2f3c8e-1d47-4a60-9c3b-000000000001');
  INSERT INTO entered_payments (recordedPaymentId, expenseId, leftWithGroup)
    VALUES ('5b2f3c8e-1d47-4a60-9c3b-000000000001', 'd1a2b3c4-5e6f-4a7b-8c9d-0e1f2a3b4c5d',
      'a9b8c7d6-5e4f-4d3c-8b2a-1f0e9d8c7b6a')`;

/** The recorded payments in the database file at `file`, the oldest first. */
export function paymentsIn(file: string): RecordedPayment[] {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database
      .prepare('SELECT * FROM recorded_payments ORDER BY arrivedAt, id')
      .all()
      .map((row) => ({ ...row }) as unknown as RecordedPayment);
  } finally {
    database.close();
  }
}

/** The bodies of the recorded payments in the database file at `file`, the oldest first. */
export const bodiesIn = (file: string) =>
  paymentsIn(file).map(({ body }) => body);

/** Whether the phone can write such a change to the database file at `file`, as on a full disk. */
function allow(file: string, change: string, can: boolean) {
  const database = new DatabaseSync(file);
  try {
    database.exec(
      can
        ? 'DROP TRIGGER disk_full'
        : `CREATE TRIGGER disk_full BEFORE ${change} BEGIN SELECT RAISE(ABORT, 'disk full'); END`,
    );
  } finally {
    database.close();
  }
}

/** Whether a recorded payment can be written to the database file at `file`. */
export const paymentsCanBeStored = (file: string, can: boolean) =>
  allow(file, 'INSERT ON recorded_payments', can);

/** Whether the data in the database file at `file`, which has an expense, can be replaced. */
export const dataCanBeReplaced = (file: string, can: boolean) =>
  allow(file, 'DELETE ON expenses', can);

// The phone database

let connection: Database | undefined;

/**
 * Stands in for src/storage/expo's `openPhoneDatabase` around `open`, which opens the database
 * of the phone the app runs on, and keeps the connection for `appConnection`.
 */
export async function openDatabaseWith(
  open: () => Promise<Database>,
): Promise<Database> {
  if (phone.databaseCannotBeOpened)
    throw new Error('The database cannot be opened');
  const database = await open();
  const inTurn = <R>(statement: () => Promise<R>) => {
    const { nextStatement } = phone;
    phone.nextStatement = undefined;
    return nextStatement ? nextStatement.then(statement) : statement();
  };
  connection = {
    ...database,
    exec: (sql: string) => inTurn(() => database.exec(sql)),
    run: (sql: string, parameters?: readonly SqlValue[]) =>
      inTurn(() => database.run(sql, parameters)),
    all: <R>(sql: string, parameters?: readonly SqlValue[]) =>
      inTurn(() => database.all<R>(sql, parameters)),
    transaction: <R>(work: (transaction: SqlExecutor) => Promise<R>) =>
      inTurn(() => database.transaction(work)),
  };
  return connection;
}

/**
 * The next thing that the app asks of the phone database waits until the returned function is
 * called, and what it asks after that does not. Given `cannotBeRead`, it then fails.
 */
export function holdNextStatement() {
  let end: (error?: Error) => void = () => undefined;
  phone.nextStatement = new Promise<void>((resolve, reject) => {
    end = (error) => (error ? reject(error) : resolve());
  });
  return async (outcome?: 'cannotBeRead') => {
    if (phone.nextStatement) throw new Error('The app asked for nothing');
    await act(async () =>
      end(outcome && new Error('The database cannot be read')),
    );
    await settle();
  };
}

export function databaseCanBeOpened(can: boolean) {
  phone.databaseCannotBeOpened = !can;
}

/** Forgets the connection of an app that has been closed. */
export function forgetConnection() {
  connection = undefined;
}

/** Whether the app has opened the phone database since the test began or `forgetConnection`. */
export const databaseWasOpened = () => connection !== undefined;

/** The app's own connection to the phone database, as its other parts have it. */
export function appConnection(): Database {
  if (!connection) throw new Error('The app has not opened its database');
  return connection;
}
