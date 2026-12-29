import { Alert } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  close,
  lastAlertButtons,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import {
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
} from './ledger-expense-app';
import { screenOf } from './group-details-app';
import { androidLook, headingsDrawn, inLook } from './heading-look';
import { linesIn } from './ledger-expense-list-app';
import { shortcutOn } from './ledger-list-period-app';
import {
  accessCanBeOpened,
  accessIs,
  accessOpened,
  bodiesIn,
  hold,
  listedAppsAre,
  listenerConnects,
  listenerIsConnected,
  listenerRecords,
  recordingSwitch,
  recordingSwitchIs,
  resetNotifications,
  switchCanBeSaved,
  writeRecord,
} from './payment-notifications-app';
import {
  HIDDEN,
  TITLE,
  checkmarks,
  hasLabel,
  hasRecordingRow,
  hasText,
  leaveRecording,
  openRecording,
  plain,
  recordingRow,
  said,
  steps,
  tapStep,
  turnRecording,
} from './recording-setting-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tab } from './shell-tabs-app';

// Runs on Android only (apps/mobile/jest.config.cjs). The setting for recording payments on an
// Android phone, with the phone's switch, the access to notifications and the listed apps as
// stand-ins (payment-notifications-app), in a build that names no shortcuts, which Android does not
// need. The iPhone's setting: shell-recording-setting.test.tsx. The page of Android's settings that
// opens is checked by hand (SHELL-134.1). Every bank here is made up.

jest.mock('../../src/ledger/recording-shortcuts', () => ({
  RECORDING_SHORTCUTS: null,
}));

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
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

// As in backup-store-android.test.tsx: Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const NOTE =
  'Adds a payment to your expenses as pending when its notification arrives, such as one from Google Wallet. The notification itself is not shared with anyone.';
const ACCESS = 'Notification Access';
const ALLOWED = `${ACCESS}, Allowed`;
const NOT_ALLOWED = `${ACCESS}, Not Allowed`;
const NOTHING_YET = 'Nothing is recorded until you allow it.';
const NOT_CONNECTED =
  'Nothing is being recorded, although access is allowed. Restart your phone, then open this app again.';
/** The row for the first payment, with what is below it until one has come in. */
const PAY = 'Make a Payment';
const PAY_DONE = 'Make a Payment, Done';
const WAITING = [
  PAY,
  'Not finished yet. The next time you pay, the payment shows up in Expenses once its notification arrives.',
  'If it does not, turn on payment notifications in your bank or wallet app.',
];
const FROM = 'Records Payments From';
const NOT_HERE =
  "If your bank's app is not here, its payments are not recorded.";
const NO_APP =
  'No supported bank or wallet app is on this phone, so there is nothing to record.';
const ASKS = [
  'Read Payment Notifications?',
  "This app reads the notifications of supported bank and wallet apps only, to add your payments to your expenses, even when this app is closed. The notifications themselves are not shared with anyone. Android's description of this access covers more than this app uses.",
];
const CANNOT_SAVE = [
  'Unable to Save Settings',
  'Your settings could not be saved. Please try again.',
];
const CANNOT_OPEN = [
  'Unable to Open Settings',
  "In your phone's Settings, search for “notification access” and choose this app.",
];

const CHINESE = '自動記帳';
const CHINESE_NO_APP =
  '這部手機上沒有支援的銀行或錢包 App，所以沒有付款可以記錄。';
const CHINESE_NOTE =
  '收到付款通知時，例如「Google 錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。';

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  // No amount can be scanned in yen, so this row stands right behind the periods.
  setRegionCurrency('JPY');
  resetNotifications('android');
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** What Settings says between the periods and the data, without the row's chevron. */
function beforeTheData() {
  const lines = linesIn(tab('Settings')).filter((line) => line !== '›');
  return lines.slice(lines.indexOf('Quarter') + 1, lines.indexOf('Data'));
}

/** Starts the app on a phone like this and opens the recording screen from Settings. */
async function startOnPage(
  recording: 'untouched' | 'on' | 'off',
  access: boolean,
) {
  recordingSwitchIs(recording);
  accessIs(access);
  const app = await startOn(phone);
  await openRecording(
    recording !== 'on' ? 'Off' : access ? 'On' : 'Not Allowed',
  );
  return app;
}

/** Turns the switch, as the system reports it, whatever comes of it. */
async function tryToTurn(on: boolean, title = TITLE) {
  await fireEvent(screen.getByRole('switch', { name: title }), 'change', {
    nativeEvent: { value: on },
  });
  await settle();
}

const expectSaid = (texts: string[], title?: string) =>
  waitFor(() => expect(said(title)).toBe(plain(texts)));

/** The user goes to Android's settings, does something there, and comes back to the app. */
async function awayAndBack(there: () => void) {
  await goesToBackground();
  there();
  await comesToForeground();
}

/** Closes the last alert with Android's back button, which it has to allow. */
async function goBackFromAlert() {
  const options = jest.mocked(Alert.alert).mock.calls.at(-1)?.[3];
  expect(options?.cancelable).toBe(true);
  await act(async () => options?.onDismiss?.());
  await settle();
}

describe('SHELL-120.3', () => {
  test('[SHELL-120.3] shows the row on a phone that can give the access, once it has said how the switch and the access are', async () => {
    recordingSwitchIs('on');
    const answers = [
      hold('asking for the switch'),
      hold('asking for the access'),
    ];
    await startOn(phone);
    for (const answer of answers) {
      expect(beforeTheData()).toEqual([]);
      await answer();
    }

    await waitFor(() =>
      expect(beforeTheData()).toEqual([TITLE, 'Not Allowed']),
    );
    expect(recordingRow('Not Allowed')).toBeTruthy();
  });

  test.each([
    ['untouched', false, 'Off'],
    ['untouched', true, 'Off'],
    ['off', false, 'Off'],
    ['off', true, 'Off'],
    ['on', true, 'On'],
  ] as const)(
    '[SHELL-120.3] [SHELL-152.1] with the switch %s and the access %s the row has %s',
    async (recording, access, value) => {
      recordingSwitchIs(recording);
      accessIs(access);
      await startOn(phone);

      await waitFor(() => expect(beforeTheData()).toEqual([TITLE, value]));
      expect(recordingRow(value)).toBeTruthy();
    },
  );

  test.each([
    ['en', TITLE, 'Not Recording', ', '],
    ['zh-Hant', CHINESE, '未記錄', '，'],
  ] as const)(
    '[SHELL-120.3] does not say On while Android does not connect the listener (%s)',
    async (language, title, value, comma) => {
      setAppLanguage(language);
      recordingSwitchIs('on');
      accessIs(true);
      listenerConnects(false);
      await startOn(phone);

      await waitFor(() =>
        expect(recordingRow(value, title, comma)).toBeTruthy(),
      );
    },
  );

  test('[SHELL-120.3] shows nothing of it on a phone that cannot give the access', async () => {
    recordingSwitchIs(null);
    await startOn(phone);

    expect(beforeTheData()).toEqual([]);
    expect(hasRecordingRow()).toBe(false);
  });
});

describe('SHELL-121.2 and SHELL-130.2', () => {
  test('[SHELL-121.2] [SHELL-130.2] has the switch, off, with what it does, and nothing below it while it was never on', async () => {
    listedAppsAre('Example Bank');
    await startOnPage('untouched', false);

    expect(shortcutOn(TITLE)).toBe(false);
    await expectSaid([TITLE, NOTE]);
    expect(hasText(NOTE)).toBe(true);
    expect(steps()).toEqual([]);
  });

  test('[SHELL-130.2] shows the access where it was given and the switch was never on', async () => {
    listedAppsAre('Example Bank');
    await startOnPage('untouched', true);

    await expectSaid([TITLE, NOTE, ACCESS, 'Allowed']);
    expect(steps()).toEqual([ALLOWED]);
  });

  test('[SHELL-130.2] shows how the access is while the switch is on, and that nothing is recorded without it', async () => {
    const app = await startOnPage('on', true);
    await expectSaid([TITLE, NOTE, ACCESS, 'Allowed', NO_APP]);
    expect(steps()).toEqual([ALLOWED]);
    await close(app);

    await startOnPage('on', false);
    await expectSaid([TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET, NO_APP]);
    expect(steps()).toEqual([NOT_ALLOWED]);
  });

  test('[SHELL-130.2] says that nothing is recorded while Android does not connect the listener, and no longer once the switch is off', async () => {
    recordingSwitchIs('on');
    accessIs(true);
    listenerConnects(false);
    listedAppsAre('Example Bank');
    await startOn(phone);
    await openRecording('Not Recording');

    await expectSaid([
      ...[TITLE, NOTE, ACCESS, 'Allowed', NOT_CONNECTED],
      ...[FROM, 'Example Bank', NOT_HERE],
    ]);
    expect(hasText(NOT_CONNECTED)).toBe(true);
    expect(steps()).toEqual([ALLOWED]);

    await turnRecording(false);
    await expectSaid([TITLE, NOTE, HIDDEN, ACCESS, 'Allowed']);
  });

  test('[SHELL-130.2] says so in Traditional Chinese', async () => {
    setAppLanguage('zh-Hant');
    recordingSwitchIs('on');
    accessIs(true);
    listenerConnects(false);
    await startOn(phone);
    await openRecording('未記錄', CHINESE, '，');

    await expectSaid(
      [
        CHINESE,
        CHINESE_NOTE,
        '通知存取權',
        '已允許',
        '已經允許，但目前沒有在記錄。請將手機重新開機，再打開這個 App。',
        CHINESE_NO_APP,
      ],
      CHINESE,
    );
  });

  test('[SHELL-130.2] says that the payments are hidden once it was turned off, and keeps the way to take the access away', async () => {
    listedAppsAre('Example Bank');
    let app = await startOnPage('on', true);
    await turnRecording(false);
    const withAccess = [TITLE, NOTE, HIDDEN, ACCESS, 'Allowed'];
    await expectSaid(withAccess);
    expect(hasText(HIDDEN)).toBe(true);
    await close(app);

    app = await startOnPage('off', true);
    await expectSaid(withAccess);
    expect(steps()).toEqual([ALLOWED]);
    await close(app);

    await startOnPage('off', false);
    await expectSaid([TITLE, NOTE, HIDDEN]);
    expect(steps()).toEqual([]);
  });

  test('[SHELL-120.3] [SHELL-121.2] [SHELL-130.2] [SHELL-135.2] [SHELL-151.1] says all of it in Traditional Chinese', async () => {
    setAppLanguage('zh-Hant');
    recordingSwitchIs('on');
    const app = await startOn(phone);
    await openRecording('未允許', CHINESE, '，');
    const above = [CHINESE, CHINESE_NOTE, '通知存取權'];
    await expectSaid(
      [...above, '未允許', '允許後才會開始記錄。', CHINESE_NO_APP],
      CHINESE,
    );
    expect(steps(CHINESE)).toEqual(['通知存取權，未允許']);
    await close(app);

    accessIs(true);
    listedAppsAre('範例銀行');
    await startOn(phone);
    await openRecording('開啟', CHINESE, '，');
    const listed = [
      '會記錄這些 App 的付款',
      '範例銀行',
      '如果這裡沒有你的銀行 App，它的付款不會記錄。',
    ];
    await expectSaid(
      [
        ...[...above, '已允許', '付款一次'],
        '還沒設定完。下次付款時，只要收到付款通知，這筆付款就會出現在「支出」中。',
        '如果沒有出現，請在銀行或錢包 App 中打開付款通知。',
        ...listed,
      ],
      CHINESE,
    );

    await listenerRecords({ body: '$4.50' });
    await expectSaid([...above, '已允許', '付款一次', ...listed], CHINESE);
    expect(hasLabel('付款一次，已完成', CHINESE)).toBe(true);
  });
});

describe('SHELL-131.1 to SHELL-133.1', () => {
  test('[SHELL-131.1] asks before the switch is on or anything opens, when it is turned on without the access', async () => {
    await startOnPage('untouched', false);

    await tryToTurn(true);

    expect(alertsShown()).toEqual([ASKS]);
    expect(lastAlertButtons().map(([text]) => text)).toEqual([
      'Cancel',
      'Agree',
    ]);
    expect(shortcutOn(TITLE)).toBe(false);
    expect(recordingSwitch()).toBe('untouched');
    expect(accessOpened()).toBe(0);
  });

  test('[SHELL-131.1] asks again when it is turned on again without the access', async () => {
    await startOnPage('off', false);

    await tryToTurn(true);

    expect(alertsShown()).toEqual([ASKS]);
    expect(shortcutOn(TITLE)).toBe(false);
    expect(recordingSwitch()).toBe('off');
    expect(accessOpened()).toBe(0);
  });

  test('[SHELL-131.1] [SHELL-132.1] asks from the row too while the access is missing, and then opens the page', async () => {
    await startOnPage('on', false);

    await tapStep(NOT_ALLOWED);
    expect(alertsShown()).toEqual([ASKS]);
    expect(accessOpened()).toBe(0);

    await pressAlertButton('Agree');
    expect(accessOpened()).toBe(1);
    expect(recordingSwitch()).toBe('on');
    expect(alertsShown()).toHaveLength(1);
  });

  test('[SHELL-123.2] [SHELL-131.1] asks nothing and opens nothing when it is turned off, and on again with the access there, and keeps both', async () => {
    let app = await startOnPage('on', true);
    await turnRecording(false);
    expect(recordingSwitch()).toBe('off');
    await leaveRecording();
    expect(recordingRow('Off')).toBeTruthy();
    await close(app);

    app = await startOnPage('off', true);
    await turnRecording(true);
    expect(recordingSwitch()).toBe('on');
    await leaveRecording();
    expect(recordingRow('On')).toBeTruthy();
    await close(app);

    await startOn(phone);
    await waitFor(() => expect(recordingRow('On')).toBeTruthy());
    expect(alertsShown()).toEqual([]);
    expect(accessOpened()).toBe(0);
  });

  test('[SHELL-132.1] turns the switch on and opens the page once the user agrees, and keeps it on', async () => {
    const app = await startOnPage('untouched', false);
    await tryToTurn(true);

    await pressAlertButton('Agree');

    await waitFor(() => expect(accessOpened()).toBe(1));
    expect(recordingSwitch()).toBe('on');
    await waitFor(() => expect(shortcutOn(TITLE)).toBe(true));
    await expectSaid([TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET, NO_APP]);
    await close(app);

    await startOn(phone);
    await waitFor(() => expect(recordingRow('Not Allowed')).toBeTruthy());
    expect(alertsShown()).toEqual([ASKS]);
  });

  test('[SHELL-131.1] [SHELL-132.1] asks the first time also where the access was given beforehand, and then opens no page', async () => {
    await startOnPage('untouched', true);

    await tryToTurn(true);
    expect(alertsShown()).toEqual([ASKS]);
    expect(recordingSwitch()).toBe('untouched');

    await pressAlertButton('Agree');
    await waitFor(() => expect(shortcutOn(TITLE)).toBe(true));
    expect(recordingSwitch()).toBe('on');
    expect(accessOpened()).toBe(0);
  });

  test('[SHELL-132.1] opens no page when the switch could not be saved', async () => {
    await startOnPage('untouched', false);
    switchCanBeSaved(false);
    await tryToTurn(true);

    await pressAlertButton('Agree');

    await waitFor(() => expect(alertsShown()).toEqual([ASKS, CANNOT_SAVE]));
    expect(shortcutOn(TITLE)).toBe(false);
    expect(accessOpened()).toBe(0);
  });

  const waysOut = [
    ['Cancel', () => pressAlertButton('Cancel')],
    ['the back button', goBackFromAlert],
  ] as const;

  test.each(waysOut)(
    '[SHELL-133.1] leaves the switch on after %s when the row had asked',
    async (_, closeAlert) => {
      await startOnPage('on', false);
      await tapStep(NOT_ALLOWED);
      expect(alertsShown()).toEqual([ASKS]);

      await closeAlert();
      await settle();

      expect(shortcutOn(TITLE)).toBe(true);
      expect(recordingSwitch()).toBe('on');
      expect(accessOpened()).toBe(0);
      expect(steps()).toEqual([NOT_ALLOWED]);
    },
  );

  test.each(waysOut)(
    '[SHELL-133.1] leaves everything as it was after %s',
    async (_, closeAlert) => {
      listedAppsAre('Example Bank');
      const app = await startOnPage('untouched', false);
      await tryToTurn(true);
      expect(alertsShown()).toEqual([ASKS]);

      await closeAlert();

      expect(shortcutOn(TITLE)).toBe(false);
      expect(recordingSwitch()).toBe('untouched');
      expect(accessOpened()).toBe(0);
      await expectSaid([TITLE, NOTE]);
      await close(app);
      await startOn(phone);
      await waitFor(() => expect(recordingRow('Off')).toBeTruthy());
      expect(alertsShown()).toHaveLength(1);
    },
  );
});

describe('SHELL-135.2 and SHELL-136.1', () => {
  const ON = [TITLE, NOTE, ACCESS, 'Allowed'];

  test('[SHELL-135.2] names the listed apps on the phone by their names, each once, and says what a missing one means', async () => {
    listedAppsAre('Wallet', 'Example Pay', 'Example Bank', 'Example Pay');
    await startOnPage('on', true);

    await expectSaid([
      ...ON,
      ...WAITING,
      FROM,
      'Example Bank',
      'Example Pay',
      'Wallet',
      NOT_HERE,
    ]);
    expect(hasText(NOT_HERE)).toBe(true);
  });

  test.each([
    ['untouched', [TITLE, NOTE]],
    ['off', [TITLE, NOTE, HIDDEN]],
  ] as const)(
    '[SHELL-135.2] says that there is no such app also with the switch %s, before anybody gives the access',
    async (recording, above) => {
      await startOnPage(recording, false);

      await expectSaid([...above, NO_APP]);
      expect(hasText(NO_APP)).toBe(true);
    },
  );

  test('[SHELL-135.2] says so in Traditional Chinese with the switch off', async () => {
    setAppLanguage('zh-Hant');
    await startOn(phone);
    await openRecording('關閉', CHINESE, '，');

    await expectSaid([CHINESE, CHINESE_NOTE, CHINESE_NO_APP], CHINESE);
  });

  test('[SHELL-135.2] says nothing of the apps before the phone has named them', async () => {
    const answer = hold('asking for the listed apps');
    await startOnPage('on', true);
    await expectSaid(ON);

    await answer();
    await expectSaid([...ON, NO_APP]);
  });

  test('[SHELL-135.2] [SHELL-151.1] looks again which there are when the user comes back', async () => {
    await startOnPage('on', true);
    await expectSaid([...ON, NO_APP]);

    await awayAndBack(() => listedAppsAre('Example Bank'));

    await expectSaid([...ON, ...WAITING, FROM, 'Example Bank', NOT_HERE]);
  });

  test.each(['/', '/settings', '/settings/recording'])(
    '[SHELL-136.1] has Android connect the listener when the app is opened at %s',
    async (url) => {
      recordingSwitchIs('on');
      accessIs(true);
      expect(listenerIsConnected()).toBe(false);

      await startOn(phone, { url });

      await waitFor(() => expect(listenerIsConnected()).toBe(true));
    },
  );

  test('[SHELL-136.1] has Android connect it when the user comes back to Expenses with the access', async () => {
    recordingSwitchIs('on');
    await startOn(phone, { url: '/' });
    expect(listenerIsConnected()).toBe(false);

    await awayAndBack(() => accessIs(true));

    await waitFor(() => expect(listenerIsConnected()).toBe(true));
    expect(alertsShown()).toEqual([]);
  });

  test('[SHELL-136.1] shows how the access is when the app is opened on the page', async () => {
    recordingSwitchIs('on');
    await startOn(phone, { url: '/settings/recording' });

    await expectSaid([TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET, NO_APP]);
  });

  test('[SHELL-136.1] shows that the access was given when the user comes back from Android’s settings, and says nothing', async () => {
    await startOnPage('untouched', false);
    await tryToTurn(true);
    await pressAlertButton('Agree');
    await waitFor(() => expect(accessOpened()).toBe(1));

    // Back without it first, and then with it.
    await awayAndBack(() => undefined);
    await expectSaid([TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET, NO_APP]);
    expect(shortcutOn(TITLE)).toBe(true);

    await awayAndBack(() => accessIs(true));
    await expectSaid([...ON, NO_APP]);
    expect(alertsShown()).toEqual([ASKS]);
    await leaveRecording();
    expect(recordingRow('On')).toBeTruthy();
  });

  test('[SHELL-136.1] shows on Settings and on the page that the access was taken away', async () => {
    await startOnPage('on', true);
    await expectSaid([...ON, NO_APP]);

    await awayAndBack(() => accessIs(false));

    await expectSaid([TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET, NO_APP]);
    await leaveRecording();
    await waitFor(() => expect(recordingRow('Not Allowed')).toBeTruthy());

    await awayAndBack(() => accessIs(true));
    await waitFor(() => expect(recordingRow('On')).toBeTruthy());
  });

  test('[SHELL-136.1] says that nothing is recorded when the access was given and Android does not connect the listener, until it does', async () => {
    await startOnPage('untouched', false);
    await tryToTurn(true);
    await pressAlertButton('Agree');
    await waitFor(() => expect(accessOpened()).toBe(1));

    await awayAndBack(() => {
      accessIs(true);
      listenerConnects(false);
    });
    await expectSaid([...ON, NOT_CONNECTED, NO_APP]);
    await leaveRecording();
    await waitFor(() => expect(recordingRow('Not Recording')).toBeTruthy());

    await awayAndBack(() => listenerConnects(true));
    await waitFor(() => expect(recordingRow('On')).toBeTruthy());
    await openRecording('On');
    await expectSaid([...ON, NO_APP]);
    expect(alertsShown()).toEqual([ASKS]);
  });

  test('[SHELL-136.1] asks again once the switch was turned on', async () => {
    await startOnPage('off', true);
    listenerConnects(false);

    await turnRecording(true);

    await expectSaid([...ON, NOT_CONNECTED, NO_APP]);
    expect(alertsShown()).toEqual([]);
    await leaveRecording();
    expect(recordingRow('Not Recording')).toBeTruthy();
  });

  test('[SHELL-136.1] asks again when the page is opened', async () => {
    recordingSwitchIs('on');
    await startOn(phone);
    await waitFor(() => expect(recordingRow('Not Allowed')).toBeTruthy());
    // As with the two apps side by side, where this one never goes to the background.
    accessIs(true);

    await openRecording('Not Allowed');

    await expectSaid([...ON, NO_APP]);
  });
});

describe('the first payment', () => {
  const ON = [TITLE, NOTE, ACCESS, 'Allowed'];
  const APPS = [FROM, 'Example Bank', NOT_HERE];

  beforeEach(() => listedAppsAre('Example Bank'));

  test('[SHELL-151.1] says that a payment is missing, in a row that is no button, while one can come in', async () => {
    await startOnPage('on', true);

    await expectSaid([...ON, ...WAITING, ...APPS]);
    for (const text of WAITING) expect(hasText(text)).toBe(true);
    expect(hasLabel(PAY_DONE)).toBe(false);
    expect(steps()).toEqual([ALLOWED]);
  });

  test('[SHELL-151.1] [SHELL-156.1] is done at once by the first payment, and still is when the access was taken away and given again', async () => {
    await startOnPage('on', true);
    await expectSaid([...ON, ...WAITING, ...APPS]);

    await listenerRecords({ body: '$4.50' });
    await expectSaid([...ON, PAY, ...APPS]);
    expect(hasLabel(PAY_DONE)).toBe(true);
    expect(checkmarks('android')).toBe(1);

    await awayAndBack(() => accessIs(false));
    await expectSaid([
      ...[TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET],
      ...APPS,
    ]);
    await awayAndBack(() => accessIs(true));
    await expectSaid([...ON, PAY, ...APPS]);
    expect(hasLabel(PAY_DONE)).toBe(true);
    expect(alertsShown()).toEqual([]);
  });

  const REFUND = { body: 'Refund of $12.00 from Bean Bar' };

  test('[LEDGER-780.1] [SHELL-151.1] counts a refund that came while the app was closed, which is no payment', async () => {
    recordingSwitchIs('on');
    writeRecord(REFUND);
    await startOnPage('on', true);

    await expectSaid([...ON, PAY, ...APPS]);
    expect(hasLabel(PAY_DONE)).toBe(true);
    expect(bodiesIn(phone.database)).toEqual([]);
  });

  test('[LEDGER-780.1] [SHELL-156.1] counts a refund at once while the page is open', async () => {
    await startOnPage('on', true);
    await expectSaid([...ON, ...WAITING, ...APPS]);

    await listenerRecords(REFUND);
    await expectSaid([...ON, PAY, ...APPS]);
    expect(hasLabel(PAY_DONE)).toBe(true);
    expect(bodiesIn(phone.database)).toEqual([]);
  });
});

describe('SHELL-137.1 and SHELL-138.1', () => {
  test.each(['on', 'off'] as const)(
    '[SHELL-137.1] opens the page from the row without a question while the access is there and the switch %s',
    async (recording) => {
      await startOnPage(recording, true);

      await tapStep(ALLOWED);

      await waitFor(() => expect(accessOpened()).toBe(1));
      expect(alertsShown()).toEqual([]);
      expect(recordingSwitch()).toBe(recording);
    },
  );

  test('[SHELL-138.1] says where to find it on a phone that cannot open the page', async () => {
    accessCanBeOpened(false);
    await startOnPage('untouched', false);
    await tryToTurn(true);
    await pressAlertButton('Agree');

    await waitFor(() => expect(alertsShown()).toEqual([ASKS, CANNOT_OPEN]));
    expect(shortcutOn(TITLE)).toBe(true);
    await expectSaid([TITLE, NOTE, ACCESS, 'Not Allowed', NOTHING_YET, NO_APP]);
  });

  test('[SHELL-138.1] says so too to a user who came to take the access away', async () => {
    accessCanBeOpened(false);
    await startOnPage('off', true);

    await tapStep(ALLOWED);

    await waitFor(() => expect(alertsShown()).toEqual([CANNOT_OPEN]));
    expect(recordingSwitch()).toBe('off');
  });

  test('[SHELL-131.1] [SHELL-138.1] asks and says so in Traditional Chinese', async () => {
    accessCanBeOpened(false);
    setAppLanguage('zh-Hant');
    await startOn(phone);
    await openRecording('關閉', CHINESE, '，');
    await tryToTurn(true, CHINESE);

    expect(alertsShown()).toEqual([
      [
        '讀取付款通知？',
        '這個 App 只讀取支援的銀行和錢包 App 的通知，把付款加入你的支出，沒有打開這個 App 時也會讀取。通知本身不會分享給任何人。Android 對這項權限的說明，比這個 App 會用到的多。',
      ],
    ]);
    expect(lastAlertButtons().map(([text]) => text)).toEqual(['取消', '同意']);

    await pressAlertButton('同意');
    await waitFor(() => expect(alertsShown()).toHaveLength(2));
    expect(alertsShown()[1]).toEqual([
      '無法打開設定',
      '請在手機的「設定」中搜尋「通知存取權」，再選擇這個 App。',
    ]);
  });
});

test('[SHELL-160.1] [SHELL-162.1] draws Records Payments From as a section heading', async () => {
  const look = await androidLook();
  listedAppsAre('Example Bank');
  await startOnPage('on', true);
  await waitFor(() => expect(hasText('Example Bank')).toBe(true));

  expect(headingsDrawn(screenOf(TITLE), [FROM], look)).toEqual(
    inLook([FROM], look),
  );
});
