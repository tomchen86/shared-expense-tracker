import { inspect } from 'node:util';
import { Alert } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { NOTIFICATION_TEXT_LIMIT } from '@shared-expense/domain';
import {
  listRecordedPayments,
  subscribeToRecordedPayments,
} from '../../src/ledger';
import {
  alertsShown,
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { expectRows, row } from './ledger-pending-payments-app';
import {
  actionRecords,
  appConnection,
  bodiesIn,
  databaseCanBeOpened,
  filesCanBeDeleted,
  filesCanBeListed,
  hold,
  leaveFile,
  paymentOf,
  paymentsCanBeStored,
  paymentsIn,
  resetNotifications,
  stillWaiting,
  tellTheApp,
  writeRecord,
} from './payment-notifications-app';
import {
  becomesInactive,
  comesToForeground,
  goesToBackground,
} from './sharing-refresh-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { selectedTab } from './shell-tabs-app';

// Runs on iOS. Each test starts the whole app on a phone of its own (backup-app), on which the
// action of LEDGER-685.1 has written files (payment-notifications-app), and reads what the
// phone database then holds. Every notification, card and shop here is made up.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./payment-notifications-app')>(
        './payment-notifications-app',
      )
      .openDatabaseWith(
        jest.requireActual<typeof import('./backup-app')>('./backup-app')
          .openPhoneDatabase,
      ),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

// Not virtual, as in the expense form tests.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

const OPENED = '2026-11-18T08:00:00Z';
const ARRIVED = Date.parse('2026-11-18T06:32:00.250Z');

let phone: Phone;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  await writeTaylorsData(phone);
});

afterEach(async () => {
  // Leaves the app's state as Jest has it.
  await comesToForeground();
  jest.restoreAllMocks();
  await removePhones();
});

/** The user opens the app, which is closed, on Expenses. */
const opens = (now = OPENED) => startOn(phone, { url: '/', now });

/** Waits until the phone database has recorded payments with these bodies, the oldest first. */
const expectBodies = (bodies: (string | null)[]) =>
  waitFor(() => expect(bodiesIn(phone.database)).toEqual(bodies));

const expectNothingWaits = () =>
  waitFor(() => expect(stillWaiting()).toEqual({}));

describe('LEDGER-694.3', () => {
  test('[LEDGER-694.3] keeps the four texts, the moment and place the action ran in and the system, however late the app opens', async () => {
    const record = writeRecord(
      {
        app: 'Wallet',
        title: 'Everyday Card',
        subtitle: 'Bean Bar, Newtown',
        body: '$4.50',
      },
      { at: ARRIVED, utcOffsetMinutes: 660, regionCurrency: 'AUD' },
    );

    await opens();

    await expectBodies(['$4.50']);
    expect(paymentsIn(phone.database)).toEqual([
      {
        id: record.id,
        arrivedAt: ARRIVED,
        utcOffsetMinutes: 660,
        regionCurrency: 'AUD',
        system: 'ios',
        app: 'Wallet',
        title: 'Everyday Card',
        subtitle: 'Bean Bar, Newtown',
        body: '$4.50',
        longText: null,
      },
    ]);
  });

  test('[LEDGER-694.3] keeps the offset from UTC and the currency of the region that the phone had when the action ran', async () => {
    const places: [number, string | null][] = [
      [-300, 'USD'],
      [330, 'INR'],
      [-210, 'CAD'],
      // A region without a currency, on UTC itself.
      [0, null],
      // The app's own table does not have this one.
      [-240, 'ANG'],
      [840, 'AUD'],
    ];
    places.forEach(([utcOffsetMinutes, regionCurrency], index) =>
      writeRecord(
        { body: '$4.50' },
        { at: ARRIVED + index, utcOffsetMinutes, regionCurrency },
      ),
    );

    // By now the phone is in Los Angeles, and its region is the United States.
    await opens();

    await waitFor(() =>
      expect(
        paymentsIn(phone.database).map((payment) => [
          payment.utcOffsetMinutes,
          payment.regionCurrency,
        ]),
      ).toEqual(places),
    );
  });

  test('[LEDGER-694.3] keeps the texts as they came', async () => {
    const body = '  You paid $4.50 ☕️ 👩‍👩‍👧\n\nThank you! ありがとう ';
    const texts = {
      app: ' Example Bank ',
      title: 'Card\tpayment\r\n',
      subtitle: '\n<b>Bean</b> & "Bar" \\ \u200F',
      body,
    };
    writeRecord(texts, { at: ARRIVED });

    await opens();

    await expectBodies([body]);
    expect(paymentsIn(phone.database)).toMatchObject([texts]);
  });

  test('[LEDGER-694.3] keeps a missing text apart from an empty one', async () => {
    writeRecord({ title: '', body: '$4.50' }, { at: ARRIVED });

    await opens();

    await expectBodies(['$4.50']);
    expect(paymentsIn(phone.database)).toMatchObject([
      { app: null, title: '', subtitle: null, body: '$4.50' },
    ]);
  });

  test('[LEDGER-694.3] keeps two payments with the same texts as two', async () => {
    const texts = { title: 'Everyday Card', body: '$4.50' };
    const records = [
      writeRecord(texts, { at: ARRIVED }),
      writeRecord(texts, { at: ARRIVED }),
    ];

    await opens();

    await expectBodies(['$4.50', '$4.50']);
    expect(paymentsIn(phone.database)).toEqual(records.map(paymentOf));
  });
});

describe('LEDGER-695.1', () => {
  test('[LEDGER-695.1] cuts each text off after 5,120 characters, an emoji being one', async () => {
    expect(NOTIFICATION_TEXT_LIMIT).toBe(5120);
    const longest = '🍜'.repeat(5120);
    writeRecord({ title: '$4.50', body: longest }, { at: ARRIVED });
    writeRecord({ title: '$4.50', body: `${longest}🍜` }, { at: ARRIVED + 1 });
    const amount = `$4.50${'a'.repeat(5115)}`;
    writeRecord(
      { app: `${longest}b`, title: `${amount}b`, subtitle: `${amount}b` },
      { at: ARRIVED + 2 },
    );

    await opens();

    await waitFor(() => expect(paymentsIn(phone.database)).toHaveLength(3));
    const [asLong, longer, others] = paymentsIn(phone.database);
    // Not toBe on the whole texts: a difference of 10,240 units is not readable.
    expect(asLong.body === longest).toBe(true);
    expect(longer.body === longest).toBe(true);
    expect(others.app === longest).toBe(true);
    expect(others.title === amount).toBe(true);
    expect(others.subtitle === amount).toBe(true);
  });

  test('[LEDGER-695.1] looks for an amount in what is left of a text that is cut', async () => {
    writeRecord({ body: `${'a'.repeat(5120)}$4.50` }, { at: ARRIVED });
    writeRecord({ body: `${'a'.repeat(5115)}$4.50b` }, { at: ARRIVED + 1 });

    await opens();

    await waitFor(() => expect(paymentsIn(phone.database)).toHaveLength(1));
    expect(paymentsIn(phone.database)[0].body?.slice(-6)).toBe('a$4.50');
    await expectNothingWaits();
  });

  test('[LEDGER-695.1] takes every NUL out, and looks for an amount without them', async () => {
    writeRecord(
      {
        app: '\u0000Wallet',
        title: 'Bean\u0000Bar',
        subtitle: 'New\u0000\u0000town\u0000',
        body: '$\u00004.50',
      },
      { at: ARRIVED },
    );

    await opens();

    await expectBodies(['$4.50']);
    expect(paymentsIn(phone.database)).toMatchObject([
      { app: 'Wallet', title: 'BeanBar', subtitle: 'Newtown' },
    ]);
  });

  test('[LEDGER-695.1] takes the NULs out before it cuts', async () => {
    writeRecord(
      { title: '$4.50', body: `\u0000${'a'.repeat(5120)}b` },
      { at: ARRIVED },
    );

    await opens();

    await waitFor(() => expect(paymentsIn(phone.database)).toHaveLength(1));
    const { body } = paymentsIn(phone.database)[0];
    expect(body?.length).toBe(5120);
    expect(body === 'a'.repeat(5120)).toBe(true);
  });
});

describe('LEDGER-691.2', () => {
  test('[LEDGER-691.2] deletes a record without an amount and stores nothing of it', async () => {
    writeRecord({ title: 'Example Bank', body: 'Your code is 482915' });
    writeRecord({ title: 'Bean Bar Rewards', body: 'Card used' });
    // Without any text, as when a shortcut hands over nothing.
    writeRecord({});
    // The app is not where an amount is looked for.
    writeRecord({ app: '$4.50', title: 'Bean Bar', body: 'Thank you' });
    writeRecord({ title: 'Everyday Card', body: '$12.00' });

    await opens();

    await expectBodies(['$12.00']);
    await expectNothingWaits();
  });

  test('[LEDGER-691.2] keeps an amount in the title, in the subtitle or in the body', async () => {
    const other = 'Bean Bar';
    const texts = [
      { title: '$4.50', subtitle: other, body: other },
      { title: other, subtitle: '$4.50', body: other },
      { title: other, subtitle: other, body: '$4.50' },
      // Also where the two others are missing.
      { subtitle: '$4.50' },
    ];
    texts.forEach((one, index) => writeRecord(one, { at: ARRIVED + index }));

    await opens();

    await waitFor(() =>
      expect(paymentsIn(phone.database)).toMatchObject(texts),
    );
  });

  test('[LEDGER-760.1] keeps a refund on iOS, as every other amount', async () => {
    writeRecord({ body: 'Refund of $12.00 from Bean Bar' }, { at: ARRIVED });

    await opens();

    await expectBodies(['Refund of $12.00 from Bean Bar']);
  });
});

describe('LEDGER-696.2', () => {
  test('[LEDGER-696.2] stores what waits when the app is launched', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    writeRecord({ body: '$12.00' }, { at: ARRIVED + 60_000 });

    await opens();

    await expectBodies(['$4.50', '$12.00']);
    await expectNothingWaits();
    expect(alertsShown()).toEqual([]);
    expect(selectedTab()).toBe('Expenses');
  });

  test('[LEDGER-696.2] stores what waits when the user comes back to the app', async () => {
    await opens();
    await goesToBackground();
    // Nothing of the app runs while it is suspended: the action's word is lost.
    writeRecord({ body: '$4.50' });

    await comesToForeground();

    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });

  test('[LEDGER-696.2] stores one recorded while the app is in the foreground, and shows nothing but its row', async () => {
    await opens();
    const before = linesIn(screen.root!);

    await actionRecords({
      app: 'Wallet',
      title: 'Everyday Card',
      subtitle: 'Bean Bar',
      body: '$4.50',
    });

    await expectBodies(['$4.50']);
    await expectNothingWaits();
    await expectRows(['Bean Bar']);
    const known = [...before, 'Nov 18, 2026', ...linesIn(row('Bean Bar'))];
    expect(
      linesIn(screen.root!).filter((line) => !known.includes(line)),
    ).toEqual([]);
    expect(alertsShown()).toEqual([]);
    expect(selectedTab()).toBe('Expenses');
  });

  test('[LEDGER-696.2] stores one recorded while Control Center covers the app', async () => {
    await opens();
    await becomesInactive();

    await actionRecords({ body: '$4.50' });

    await expectBodies(['$4.50']);
  });

  test('[LEDGER-696.2] stores one recorded just after the app has looked for the first time', async () => {
    const answer = hold('listing');
    await opens();
    // The app is waiting for the answer to its first look, in which this one is not.
    await actionRecords({ body: '$4.50' });
    await answer();

    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });
});

describe('LEDGER-697.1', () => {
  test('[LEDGER-697.1] deletes no record while the payment cannot be stored, and shows no alert', async () => {
    paymentsCanBeStored(phone.database, false);
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    const waiting = stillWaiting();

    const app = await opens();
    // Another word from the action, and a return to the app: it tries again each time.
    await tellTheApp();
    await goesToBackground();
    await comesToForeground();
    expect(stillWaiting()).toEqual(waiting);
    expect(paymentsIn(phone.database)).toEqual([]);
    expect(alertsShown()).toEqual([]);
    expect(selectedTab()).toBe('Expenses');
    await close(app);
    expect(stillWaiting()).toEqual(waiting);

    paymentsCanBeStored(phone.database, true);
    await opens();
    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });

  test('[LEDGER-697.1] stores it on the return after a write failed', async () => {
    paymentsCanBeStored(phone.database, false);
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    await opens();
    paymentsCanBeStored(phone.database, true);

    await goesToBackground();
    await comesToForeground();

    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });

  test('[LEDGER-697.1] keeps the records while the local data cannot be opened', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    const waiting = stillWaiting();
    databaseCanBeOpened(false);

    const app = await opens();
    expect(screen.getByText('Unable to Load Local Data')).toBeOnTheScreen();
    await tellTheApp();
    await goesToBackground();
    await comesToForeground();
    expect(stillWaiting()).toEqual(waiting);
    expect(alertsShown()).toEqual([]);
    await close(app);

    databaseCanBeOpened(true);
    await opens();
    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });

  test('[LEDGER-697.1] keeps the records while the phone cannot say which there are', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    filesCanBeListed(false);

    await opens();
    expect(alertsShown()).toEqual([]);
    expect(selectedTab()).toBe('Expenses');

    filesCanBeListed(true);
    await goesToBackground();
    await comesToForeground();
    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });

  test('[LEDGER-697.1] stores a record once that could not be deleted', async () => {
    const record = writeRecord({ body: '$4.50' }, { at: ARRIVED });
    filesCanBeDeleted(false);

    await close(await opens());
    expect(paymentsIn(phone.database)).toEqual([paymentOf(record)]);
    expect(Object.keys(stillWaiting())).toHaveLength(1);

    // A payment that comes next to it is stored as if it were not there.
    writeRecord({ body: '$12.00' }, { at: ARRIVED + 60_000 });
    await close(await opens());
    expect(bodiesIn(phone.database)).toEqual(['$4.50', '$12.00']);
    expect(Object.keys(stillWaiting())).toHaveLength(2);
    expect(alertsShown()).toEqual([]);

    filesCanBeDeleted(true);
    await opens();
    await expectNothingWaits();
    expect(bodiesIn(phone.database)).toEqual(['$4.50', '$12.00']);
  });

  test('[LEDGER-697.1] deletes no record before its payment is stored', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    const go = hold('deleting');

    await opens();
    // The app has asked the phone to delete the record: by now the payment is there for good.
    await expectBodies(['$4.50']);
    expect(Object.keys(stillWaiting())).toHaveLength(1);

    await go();
    await expectNothingWaits();
  });

  for (const step of ['listing', 'deleting'] as const)
    test(`[LEDGER-697.1] stores a second payment that comes during the ${step} of the first`, async () => {
      await opens();
      const go = hold(step);
      await actionRecords({ body: '$4.50' }, { at: ARRIVED });

      await actionRecords({ body: '$12.00' }, { at: ARRIVED + 1 });
      await go();

      await expectBodies(['$4.50', '$12.00']);
      await expectNothingWaits();
    });

  test('[LEDGER-697.1] stores a record when the app ended before it got to it', async () => {
    writeRecord({ body: '$4.50' }, { at: ARRIVED });
    const waiting = stillWaiting();
    const answer = hold('listing');
    await close(await opens());
    await answer();
    expect(stillWaiting()).toEqual(waiting);

    await opens();
    await expectBodies(['$4.50']);
    await expectNothingWaits();
  });
});

describe('LEDGER-698.1', () => {
  test('[LEDGER-698.1] leaves what it cannot read, stores the others and shows nothing', async () => {
    const good = [
      writeRecord({ body: '$4.50' }, { at: ARRIVED }),
      // As far from UTC as an offset may be, here and in the last one.
      writeRecord(
        { body: '$12.00' },
        { at: ARRIVED + 1, utcOffsetMinutes: 1439 },
      ),
    ];
    const id = '9f8b7c6d-5e4f-4a3b-8c2d-1e0f9a8b7c6d';
    const one = { ...good[0], id };
    const unreadable = {
      'later version': JSON.stringify({ ...one, version: 2, amount: 450 }),
      'broken off': JSON.stringify(one).slice(0, 60),
      'cannot be read': null,
      empty: '',
      'no object': 'null',
      'a list': '[]',
      'no ID': JSON.stringify({ ...one, id: undefined }),
      'an ID in capitals': JSON.stringify({ ...one, id: id.toUpperCase() }),
      // What only a damaged file has. The table takes neither: one of them must not stop the rest.
      'an ID of another version': JSON.stringify({
        ...one,
        id: '9f8b7c6d-5e4f-7a3b-8c2d-1e0f9a8b7c6d',
      }),
      'a moment past every date': JSON.stringify({ ...one, arrivedAt: 1e20 }),
      'no moment': JSON.stringify({ ...one, arrivedAt: 'now' }),
      'half a millisecond': JSON.stringify({ ...one, arrivedAt: 1.5 }),
      'a number as text': JSON.stringify({ ...one, title: 7 }),
      'no offset': JSON.stringify({ ...one, utcOffsetMinutes: undefined }),
      'an offset of null': JSON.stringify({ ...one, utcOffsetMinutes: null }),
      'an offset as text': JSON.stringify({ ...one, utcOffsetMinutes: '660' }),
      'half a minute': JSON.stringify({ ...one, utcOffsetMinutes: 330.5 }),
      'a day east of UTC': JSON.stringify({ ...one, utcOffsetMinutes: 1440 }),
      'a day west of UTC': JSON.stringify({ ...one, utcOffsetMinutes: -1440 }),
      'an offset in seconds': JSON.stringify({
        ...one,
        utcOffsetMinutes: 39_600,
      }),
      'no word of a currency': JSON.stringify({
        ...one,
        regionCurrency: undefined,
      }),
      'an empty currency': JSON.stringify({ ...one, regionCurrency: '' }),
      'a currency in small letters': JSON.stringify({
        ...one,
        regionCurrency: 'aud',
      }),
      'a sign for a currency': JSON.stringify({ ...one, regionCurrency: 'A$' }),
      'a longer currency': JSON.stringify({ ...one, regionCurrency: 'AUDX' }),
      'a line break behind a currency': JSON.stringify({
        ...one,
        regionCurrency: 'AUD\n',
      }),
      'a currency as a number': JSON.stringify({ ...one, regionCurrency: 36 }),
    };
    // Some before the good ones and some behind them.
    for (const [name, text] of Object.entries(unreadable))
      leaveFile(name, text);
    good.push(
      writeRecord(
        { body: '$30.00' },
        { at: ARRIVED + 2, utcOffsetMinutes: -1439, regionCurrency: null },
      ),
    );

    await opens();

    await waitFor(() =>
      expect(paymentsIn(phone.database)).toEqual(good.map(paymentOf)),
    );
    await waitFor(() => expect(stillWaiting()).toEqual(unreadable));
    expect(alertsShown()).toEqual([]);
    expect(selectedTab()).toBe('Expenses');
  });
});

describe('LEDGER-699.2', () => {
  test('[LEDGER-699.2] gives all that is kept of each, the newest first, and at the same moment by ID', async () => {
    const at = (time: string) => ({ at: Date.parse(time) });
    const first = writeRecord({ body: '$4.50' }, at('2026-11-18T06:32:00Z'));
    const latest = writeRecord(
      { body: '$12.00' },
      {
        ...at('2026-11-18T06:40:00Z'),
        utcOffsetMinutes: -210,
        regionCurrency: 'CAD',
      },
    );
    const oldest = writeRecord(
      { body: '$30.00' },
      {
        ...at('2026-11-17T22:05:00Z'),
        utcOffsetMinutes: 0,
        regionCurrency: null,
      },
    );
    const same = ['b', 'a', 'c'].map((letter) =>
      writeRecord(
        { body: '$1.00' },
        {
          ...at('2026-11-18T06:32:00Z'),
          id: `${letter}b2f3c8e-1d47-4a60-9c3b-0000000000ff`,
        },
      ),
    );

    await opens();
    await waitFor(() => expect(paymentsIn(phone.database)).toHaveLength(6));

    // first's ID starts with a 5.
    expect(await listRecordedPayments(appConnection())).toEqual(
      [latest, first, same[1], same[0], same[2], oldest].map(paymentOf),
    );
  });

  test('[LEDGER-699.2] tells the app’s other parts each time it has stored some', async () => {
    await opens();
    let found: (string | null)[] = [];
    const end = subscribeToRecordedPayments(appConnection(), () => {
      void listRecordedPayments(appConnection()).then((payments) => {
        found = payments.map(({ body }) => body);
      });
    });

    await actionRecords({ body: '$4.50' }, { at: ARRIVED });
    await waitFor(() => expect(found).toEqual(['$4.50']));
    await actionRecords({ body: '$12.00' }, { at: ARRIVED + 1 });
    await waitFor(() => expect(found).toEqual(['$12.00', '$4.50']));

    end();
    await actionRecords({ body: '$30.00' }, { at: ARRIVED + 2 });
    await expectBodies(['$4.50', '$12.00', '$30.00']);
    expect(found).toEqual(['$12.00', '$4.50']);
  });
});

describe('SYNC-576.1', () => {
  test('[SYNC-576.1] writes nothing of a notification to the log, whatever becomes of it', async () => {
    const levels = ['debug', 'info', 'log', 'warn', 'error'] as const;
    const log = levels.map((level) =>
      jest.spyOn(console, level).mockImplementation(() => undefined),
    );
    writeRecord({
      app: 'Wallet',
      title: 'Everyday Card',
      subtitle: 'Bean Bar, Newtown',
      body: '$4.50',
    });
    const code = { title: 'Example Bank', body: 'Your code is 482915' };
    writeRecord(code);
    leaveFile(
      'broken off',
      JSON.stringify({ ...code, version: 1 }).slice(0, -2),
    );
    paymentsCanBeStored(phone.database, false);
    await close(await opens());
    expect(paymentsIn(phone.database)).toEqual([]);

    paymentsCanBeStored(phone.database, true);
    await opens();
    await expectBodies(['$4.50']);
    await waitFor(() =>
      expect(Object.keys(stillWaiting())).toEqual(['broken off']),
    );

    const logged = inspect(
      log.flatMap(({ mock }) => mock.calls),
      { depth: Infinity, maxStringLength: Infinity, maxArrayLength: Infinity },
    );
    const words = ['Wallet', 'Everyday', 'Bean Bar', '4.50', 'Bank', '482915'];
    expect(words.filter((word) => logged.includes(word))).toEqual([]);
  });
});
