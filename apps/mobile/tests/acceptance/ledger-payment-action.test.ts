import {
  NOTIFICATION_AMOUNT_PATTERN,
  NOTIFICATION_TEXT_LIMIT,
  hasNotificationAmount,
} from '@shared-expense/domain';
import {
  actionsIn,
  localized,
  moduleOfTheAction,
  swiftOfModules,
} from './swift-actions-app';

// The action that the app offers Shortcuts, in the Swift of the app's own modules
// (swift-actions-app): Jest runs no Swift, and before a merge nothing else does. What the
// action does on a phone is checked by hand (LEDGER-687.1, LEDGER-688.1, LEDGER-692.1,
// LEDGER-693.1, LEDGER-700.1). What the app makes of the files that it writes is in
// ledger-payment-notifications.test.tsx.

const NAMES = ['app', 'title', 'subtitle', 'body'] as const;

test('[LEDGER-685.1] offers Shortcuts one action, by the names that shortcuts know it by', () => {
  // What the action and its parameters are called on the screen is LEDGER-686.1's.
  const text = { type: 'String?', title: expect.anything() };

  expect(actionsIn(swiftOfModules())).toEqual([
    {
      identifier: 'RecordPaymentNotificationIntent',
      conformsTo: 'AppIntent',
      // From iOS 27 on, and in every build of the app.
      availability: ['iOS 27.0, *'],
      conditions: [],
      title: expect.anything(),
      parameters: { app: text, title: text, subtitle: text, body: text },
      // In the background, without a question, and with nothing for the shortcut.
      modes: '.background',
      otherwise: [],
      result: 'some IntentResult',
    },
  ]);
});

test('[LEDGER-685.1] [LEDGER-696.2] has the action in a module that is built into the iOS app and that the app asks for its files', () => {
  const found = moduleOfTheAction();

  expect(found?.config?.platforms).toEqual(
    expect.arrayContaining([expect.stringMatching(/^(apple|ios)$/)]),
  );
  expect(found?.hasPodspec).toBe(true);
  // Expo makes the modules whose classes this list names, and no other.
  const listed = (found?.config?.apple ?? found?.config?.ios)?.modules ?? [];
  expect(listed).not.toEqual([]);
  const classes = found?.swift.flatMap(({ code }) =>
    [...code.matchAll(/\bclass\s+(\w+)\s*:/g)].map(([, name]) => name),
  );
  expect(classes).toEqual(expect.arrayContaining(listed));
  // By this name and these the app finds the module (src/ledger/recorded-notifications.ts).
  const texts = found?.swift.flatMap(({ literals }) => literals);
  expect(texts).toEqual(
    expect.arrayContaining([
      'PaymentNotifications',
      'list',
      'remove',
      'onRecorded',
    ]),
  );
});

test('[SHELL-123.1] has the recording switch in the module that has the action, by the names that the app asks for it', () => {
  // How the action asks it, and that it does so first, is checked by hand (LEDGER-700.1).
  const texts =
    moduleOfTheAction()?.swift.flatMap(({ literals }) => literals) ?? [];

  expect(texts).toEqual(expect.arrayContaining(['recording', 'setRecording']));
});

test('[LEDGER-686.1] names the action and its parameters in English and in Traditional Chinese', () => {
  const [action] = actionsIn(swiftOfModules());
  const keys = [
    action?.title,
    ...NAMES.map((name) => action?.parameters[name]?.title),
  ];

  expect(keys.map((key) => key && localized('en', key))).toEqual([
    'Record Payment Notification',
    'App',
    'Title',
    'Subtitle',
    'Body',
  ]);
  expect(keys.map((key) => key && localized('zh-Hant', key))).toEqual([
    '記錄付款通知',
    'App',
    '標題',
    '副標題',
    '內文',
  ]);
});

test('[LEDGER-691.2] the action holds the domain package’s rule for an amount, as the same text', () => {
  // A rule that finds nothing would be the same on both sides.
  expect(hasNotificationAmount('$4.50')).toBe(true);
  const texts =
    moduleOfTheAction()?.swift.flatMap(({ literals }) => literals) ?? [];

  expect(
    texts.filter((text) => text === NOTIFICATION_AMOUNT_PATTERN),
  ).toHaveLength(1);
});

test('[LEDGER-695.1] the action holds the same limit for a text', () => {
  const numbers =
    moduleOfTheAction()?.swift.flatMap(({ code }) =>
      [...code.matchAll(/\b\d[\d_]*\b/g)].map(([number]) =>
        Number(number.replaceAll('_', '')),
      ),
    ) ?? [];

  expect(numbers).toContain(NOTIFICATION_TEXT_LIMIT);
});
