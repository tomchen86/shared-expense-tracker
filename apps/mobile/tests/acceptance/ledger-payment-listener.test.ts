import {
  NOTIFICATION_AMOUNT_PATTERN,
  NOTIFICATION_TEXT_LIMIT,
  hasNotificationAmount,
} from '@shared-expense/domain';
import {
  LIST,
  listedApps,
  moduleOfTheListener,
  offeredListeners,
  seenApps,
} from './kotlin-listener-app';

// The listener that Android hands the notifications, in the Kotlin and the manifest of the app's
// own module (kotlin-listener-app): Jest runs no Kotlin, and before a merge nothing else does.
// What the listener does on a phone is checked by hand (LEDGER-752.1 to LEDGER-758.1,
// LEDGER-761.1, LEDGER-762.1, LEDGER-764.1). What the app makes of the files that it writes is in
// ledger-payment-notifications-android.test.tsx.

const LISTENER =
  'expo.modules.paymentnotifications.PaymentNotificationListener';

test('[LEDGER-750.1] offers Android one listener, for the system alone, which declines what is never a payment', () => {
  expect(offeredListeners()).toEqual([
    {
      name: LISTENER,
      permission: 'android.permission.BIND_NOTIFICATION_LISTENER_SERVICE',
      saysWhetherExported: true,
      kinds: ['alerting', 'silent'],
      declined: ['conversations', 'ongoing'],
    },
  ]);
  expect(moduleOfTheListener().classes).toContainEqual({
    name: LISTENER,
    parent: 'NotificationListenerService',
  });
});

test('[LEDGER-750.1] [LEDGER-696.3] has the listener in a module that is built into the Android app and that the app asks for its files', () => {
  const { config, classes, literals } = moduleOfTheListener();

  expect(config?.platforms ?? []).toContain('android');
  // Expo makes the modules whose classes this list names, and no other.
  const listed = config?.android?.modules ?? [];
  expect(listed).not.toEqual([]);
  expect(classes.map(({ name }) => name)).toEqual(
    expect.arrayContaining(listed),
  );
  // By this name and these the app finds the module (src/ledger/recorded-notifications.ts).
  expect(literals).toEqual(
    expect.arrayContaining([
      'PaymentNotifications',
      'list',
      'remove',
      'onRecorded',
      'recording',
      'setRecording',
      'access',
      'openAccess',
      'listedApps',
    ]),
  );
});

test('[LEDGER-751.1] has a list of packages, each once and in alphabetical order', () => {
  const apps = listedApps();

  expect(apps).toContain('com.google.android.apps.walletnfcrel');
  for (const app of apps) expect(app).toMatch(/^[A-Za-z]\w*(\.[A-Za-z]\w*)+$/);
  expect(new Set(apps).size).toBe(apps.length);
  const letters = (app: string) => app.toLowerCase();
  expect(apps.map(letters)).toEqual(apps.map(letters).sort());
});

test('[LEDGER-751.1] goes by that list, and asks to see the apps on it and no others', () => {
  const { code, literals } = moduleOfTheListener();

  expect([code, ...literals].join('\n')).toMatch(new RegExp(`\\b${LIST}\\b`));
  expect(seenApps().sort()).toEqual(listedApps().sort());
});

test('[LEDGER-691.2] the listener holds the domain package’s rule for an amount, as the same text', () => {
  // A rule that finds nothing would be the same on both sides.
  expect(hasNotificationAmount('$4.50')).toBe(true);

  expect(moduleOfTheListener().literals).toContain(NOTIFICATION_AMOUNT_PATTERN);
});

test('[LEDGER-695.2] the listener holds the same limit for a text', () => {
  const numbers = moduleOfTheListener().code.match(/\b\d[\d_]*/g) ?? [];

  expect(numbers.map((number) => Number(number.replaceAll('_', '')))).toContain(
    NOTIFICATION_TEXT_LIMIT,
  );
});

test('[LEDGER-694.3] the listener writes what the app reads, by the same names', () => {
  const { code, literals } = moduleOfTheListener();
  // As the key of a text, or as a property of what is written as one.
  const properties = [...code.matchAll(/\bva[lr]\s+(\w+)/g)].map(
    ([, name]) => name,
  );

  expect([...literals, ...properties]).toEqual(
    expect.arrayContaining([
      'version',
      'id',
      'arrivedAt',
      'utcOffsetMinutes',
      'regionCurrency',
      'app',
      'title',
      'subtitle',
      'body',
      'longText',
    ]),
  );
});
