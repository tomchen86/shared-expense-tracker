import { Alert } from 'react-native';
import { fireEvent, screen } from '@testing-library/react-native';
import {
  alertsShown,
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import {
  openNewExpense,
  resetPhone,
  setAppLanguage,
  setRegionCurrency,
  titleField,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { leaveAndComeBack, shortcutOn } from './ledger-list-period-app';
import {
  hold,
  recordingSwitch,
  recordingSwitchIs,
  resetNotifications,
  switchCanBeSaved,
} from './payment-notifications-app';
import { resetScanner } from './receipt-scanner-stand-in';
import {
  ADD_BANK,
  GET,
  HIDDEN,
  NOTE,
  NOT_OPENED,
  NOT_RUN,
  RUN,
  RUN_DONE,
  STEPS,
  STILL_THERE,
  TITLE,
  comesBackWith,
  hasRecordingRow,
  hasText,
  isOpen,
  leaveRecording,
  linkBack,
  openRecording,
  opened,
  plain,
  readLink,
  recordingRow,
  recordingScreens,
  said,
  shortcutsCanBeOpened,
  shortcutsCannotBeOpened,
  steps,
  tapStep,
  turnRecording,
} from './recording-setting-app';
import { RECORDING_SHORTCUTS } from './recording-shortcuts-stand-in';
import {
  forgetLinks,
  receiveLink,
  startAppFromLink,
} from './sharing-invite-link-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { selectedTab, tab, tapTab } from './shell-tabs-app';

// The setting for recording payments on an iPhone, with the phone's switch and Shortcuts as
// stand-ins (payment-notifications-app, recording-setting-app), in a build that names both
// shortcuts. A build that names none: ledger-recording-not-built-in.test.tsx. What the switch does
// to the payments: ledger-recording-switch.test.tsx. The action itself is checked by hand
// (LEDGER-700.1).

jest.mock('../../src/ledger/recording-shortcuts', () =>
  jest.requireActual('./recording-shortcuts-stand-in'),
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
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

const SCAN_NOTE =
  'Adds a scan button to New Expense. Scans can be wrong, so check what was filled in. Receipts are read on this phone and are not uploaded.';
const CHINESE = '自動記帳';
const CHINESE_NOTE =
  '收到付款通知時，例如「錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。';
const CHINESE_STEPS = [
  '1. 取得捷徑',
  '在「捷徑」中點一下「設定捷徑」，打開「自動化操作」，再點一下「加入捷徑」。',
  '2. 執行一次',
  '等幾秒鐘。如果螢幕上方出現詢問，請點一下「允許」。',
  '加入銀行 App',
  '「錢包」可能漏掉一些付款，例如沒有用 Apple Pay，或走 eftpos 這類國內刷卡網路的付款。如要一併記錄，請先在銀行 App 打開付款通知，再到捷徑點一下「編輯」，點一下「錢包」旁邊的 ＋，選擇銀行 App。',
];
const CHINESE_HIDDEN = '之前記下的付款只是隱藏，沒有刪除。';
const CHINESE_STILL_THERE =
  '如果加入過捷徑，它還在「捷徑」App 中，但不會記錄任何付款。如要刪除，請在那裡長按它，再點一下「刪除」。';
const CANNOT_SAVE = [
  'Unable to Save Settings',
  'Your settings could not be saved. Please try again.',
];

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  recordingSwitchIs('untouched');
  resetScanner();
  forgetLinks();
  shortcutsCanBeOpened();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** What Settings says between two of its lines, without the row's chevron. */
function between(from: string, to: string, settings = 'Settings') {
  const lines = linesIn(tab(settings)).filter((line) => line !== '›');
  return lines.slice(lines.indexOf(from) + 1, lines.indexOf(to));
}

/** Turns the switch, as the system reports it, whatever comes of it. */
async function tryToTurn(on: boolean) {
  await fireEvent(screen.getByRole('switch', { name: TITLE }), 'change', {
    nativeEvent: { value: on },
  });
  await settle();
}

/** The recording screen on a phone whose switch is on, with nothing opened yet. */
async function startOnSteps() {
  recordingSwitchIs('on');
  const app = await startOn(phone);
  await openRecording('On');
  return app;
}

describe('SHELL-120.2', () => {
  test('[SHELL-120.2] shows the row, off at first, right before the data, in both languages', async () => {
    await startOn(phone);

    expect(between(SCAN_NOTE, 'DATA')).toEqual([TITLE, 'Off']);
    expect(recordingRow('Off')).toBeTruthy();

    await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
    expect(between('掃描收據', '資料', '設定').slice(-2)).toEqual([
      CHINESE,
      '關閉',
    ]);
    expect(recordingRow('關閉', CHINESE, '，')).toBeTruthy();
  });

  test('[SHELL-120.2] shows it where receipts cannot be scanned, and opens a screen by its name', async () => {
    setRegionCurrency('JPY');
    await startOn(phone);
    expect(between('Quarter', 'DATA')).toEqual([TITLE, 'Off']);

    await openRecording('Off');
    expect(recordingScreens()).toBe(1);
    expect(selectedTab()).toBe('Settings');

    await leaveRecording();
    expect(isOpen(TITLE)).toBe(false);
    expect(recordingRow('Off')).toBeTruthy();
  });

  test('[SHELL-120.2] shows nothing of it on a phone without the action, nor before the phone has answered', async () => {
    recordingSwitchIs(null);
    const app = await startOn(phone);
    expect(between(SCAN_NOTE, 'DATA')).toEqual([]);
    expect(hasRecordingRow()).toBe(false);
    await close(app);

    recordingSwitchIs('on');
    const answer = hold('asking for the switch');
    await startOn(phone);
    expect(between(SCAN_NOTE, 'DATA')).toEqual([]);

    await answer();
    expect(between(SCAN_NOTE, 'DATA')).toEqual([TITLE, 'On']);
  });
});

describe('SHELL-121.2 and SHELL-122.2', () => {
  test('[SHELL-121.2] [SHELL-122.2] has the switch, off, with what it does, and nothing below it while it was never on', async () => {
    await startOn(phone);
    await openRecording('Off');

    expect(shortcutOn(TITLE)).toBe(false);
    expect(said()).toBe(plain([TITLE, NOTE]));
    expect(steps()).toEqual([]);
  });

  test('[SHELL-122.2] shows the three steps while it is on, each time', async () => {
    const app = await startOn(phone);
    await openRecording('Off');
    await turnRecording(true);
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));
    expect(steps()).toEqual([GET, RUN, ADD_BANK]);
    await close(app);

    await startOn(phone);
    await openRecording('On');
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));
  });

  test('[SHELL-122.2] says that the payments are hidden and the shortcut is still there once it was turned off, also after a relaunch, and not once it is on again', async () => {
    recordingSwitchIs('on');
    const app = await startOn(phone);
    await openRecording('On');
    await turnRecording(false);
    expect(said()).toBe(plain([TITLE, NOTE, HIDDEN, STILL_THERE]));
    expect(hasText(HIDDEN)).toBe(true);
    expect(steps()).toEqual([]);
    await close(app);

    await startOn(phone);
    await openRecording('Off');
    expect(said()).toBe(plain([TITLE, NOTE, HIDDEN, STILL_THERE]));

    await turnRecording(true);
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));
  });

  test('[SHELL-121.2] [SHELL-122.2] says all of it in Traditional Chinese', async () => {
    setAppLanguage('zh-Hant');
    recordingSwitchIs('on');
    const app = await startOn(phone);
    await openRecording('開啟', CHINESE, '，');
    expect(screen.getByRole('switch', { name: CHINESE })).toBeTruthy();
    expect(said(CHINESE)).toBe(
      plain([CHINESE, CHINESE_NOTE, ...CHINESE_STEPS]),
    );
    expect(steps(CHINESE)).toEqual([
      '1. 取得捷徑',
      '2. 執行一次',
      '加入銀行 App',
    ]);
    await close(app);

    recordingSwitchIs('off');
    await startOn(phone);
    await openRecording('關閉', CHINESE, '，');
    expect(said(CHINESE)).toBe(
      plain([CHINESE, CHINESE_NOTE, CHINESE_HIDDEN, CHINESE_STILL_THERE]),
    );
  });
});

describe('SHELL-123.2 and SHELL-124.1', () => {
  test.each([
    [true, 'untouched', 'Off', 'On'],
    [false, 'on', 'On', 'Off'],
  ] as const)(
    '[SHELL-123.2] applies the switch turned to %s at once, keeps it where the action looks, and opens nothing',
    async (on, before, valueBefore, value) => {
      recordingSwitchIs(before);
      const app = await startOn(phone);
      await openRecording(valueBefore);

      await turnRecording(on);
      expect(recordingSwitch()).toBe(on ? 'on' : 'off');
      await leaveRecording();
      expect(recordingRow(value)).toBeTruthy();
      await close(app);

      await startOn(phone);
      await openRecording(value);
      expect(shortcutOn(TITLE)).toBe(on);
      expect(opened()).toEqual([]);
      expect(alertsShown()).toEqual([]);
    },
  );

  test.each([
    [true, 'untouched', 'Off', [TITLE, NOTE]],
    [false, 'on', 'On', [TITLE, NOTE, ...STEPS]],
  ] as const)(
    '[SHELL-124.1] says that the switch turned to %s could not be saved, leaves all as it was, and lets the user try again',
    async (on, before, value, texts) => {
      recordingSwitchIs(before);
      await startOn(phone);
      await openRecording(value);

      switchCanBeSaved(false);
      await tryToTurn(on);
      expect(alertsShown()).toEqual([CANNOT_SAVE]);
      expect(shortcutOn(TITLE)).toBe(!on);
      expect(said()).toBe(plain(texts));
      await leaveRecording();
      expect(recordingRow(value)).toBeTruthy();

      // It fails once more, and is then turned without the page having been left.
      await openRecording(value);
      await tryToTurn(on);
      expect(alertsShown()).toEqual([CANNOT_SAVE, CANNOT_SAVE]);
      switchCanBeSaved(true);
      await turnRecording(on);
      expect(recordingSwitch()).toBe(on ? 'on' : 'off');
      expect(alertsShown()).toHaveLength(2);
    },
  );
});

/** A link's query of which each value holds nothing that is not percent-encoded. */
const ENCODED =
  /^[\w-]+=([\w.!~*'()-]|%[\dA-F]{2})*(&[\w-]+=([\w.!~*'()-]|%[\dA-F]{2})*)*$/i;

describe('SHELL-125.1', () => {
  test.each([
    ['en', TITLE, 'On', ', ', [GET, RUN, ADD_BANK]],
    [
      'zh-Hant',
      CHINESE,
      '開啟',
      '，',
      ['1. 取得捷徑', '2. 執行一次', '加入銀行 App'],
    ],
  ] as const)(
    '[SHELL-125.1] opens the shortcut of the interface’s language, %s, in Shortcuts',
    async (language, title, value, comma, [get, run, addBank]) => {
      const { link, name } = RECORDING_SHORTCUTS[language];
      setAppLanguage(language);
      recordingSwitchIs('on');
      await startOn(phone);
      await openRecording(value, title, comma);

      await tapStep(get, title);
      expect(opened()).toEqual([link]);

      await tapStep(run, title);
      expect(opened()).toHaveLength(2);
      const { address, values } = readLink(opened()[1]);
      expect(address).toBe('shortcuts://x-callback-url/run-shortcut');
      const back = expect.stringMatching(/^shared-expense-tracker:\/\//);
      expect(values).toEqual({
        name,
        'x-success': back,
        'x-cancel': back,
        'x-error': back,
      });
      expect(opened()[1].split('?').slice(1).join('?')).toMatch(ENCODED);

      await tapStep(addBank, title);
      expect(opened()).toHaveLength(3);
      expect(readLink(opened()[2])).toEqual({
        address: 'shortcuts://open-shortcut',
        values: { name },
      });
      expect(opened()[2].split('?').slice(1).join('?')).toMatch(ENCODED);
      expect(alertsShown()).toEqual([]);
    },
  );
});

describe('SHELL-126.1 and SHELL-127.1', () => {
  test('[SHELL-126.1] marks the step as done after a run that ended well, until the screen is left', async () => {
    await startOnSteps();
    await tapStep(RUN);
    expect(steps()).toEqual([GET, RUN, ADD_BANK]);
    // Another tab does not leave the screen (SHELL-128.1).
    await tapTab('Expenses');
    await tapTab('Settings');

    await comesBackWith('x-success');
    expect(steps()).toEqual([GET, RUN_DONE, ADD_BANK]);
    expect(recordingScreens()).toBe(1);
    expect(alertsShown()).toEqual([]);

    await leaveRecording();
    await openRecording('On');
    expect(steps()).toEqual([GET, RUN, ADD_BANK]);
  });

  test('[SHELL-127.1] says what to do after a run that found no shortcut or was not allowed', async () => {
    await startOnSteps();
    await tapStep(RUN);
    expect(alertsShown()).toEqual([]);

    await comesBackWith('x-error');
    expect(alertsShown()).toEqual([NOT_RUN]);
    expect(steps()).toEqual([GET, RUN, ADD_BANK]);
    expect(recordingScreens()).toBe(1);
  });

  test('[SHELL-126.1] [SHELL-127.1] says the same after a run that was stopped, and marks the next one that ends well until one fails', async () => {
    await startOnSteps();
    await tapStep(RUN);
    await comesBackWith('x-cancel');
    expect(alertsShown()).toEqual([NOT_RUN]);

    await tapStep(RUN);
    await comesBackWith('x-success');
    expect(steps()).toEqual([GET, RUN_DONE, ADD_BANK]);
    expect(alertsShown()).toHaveLength(1);

    await tapStep(RUN_DONE);
    await comesBackWith('x-error');
    expect(steps()).toEqual([GET, RUN, ADD_BANK]);
    expect(alertsShown()).toEqual([NOT_RUN, NOT_RUN]);
  });

  test('[SHELL-127.1] says it in Traditional Chinese', async () => {
    setAppLanguage('zh-Hant');
    recordingSwitchIs('on');
    await startOn(phone);
    await openRecording('開啟', CHINESE, '，');
    await tapStep('2. 執行一次', CHINESE);

    await comesBackWith('x-error');
    expect(alertsShown()).toEqual([
      [
        '無法執行捷徑',
        '如果剛才出現詢問，請再執行一次，點一下「允許」。如果沒有，請先取得捷徑。',
      ],
    ]);

    await tapStep('2. 執行一次', CHINESE);
    await comesBackWith('x-success');
    expect(steps(CHINESE)).toContain('2. 執行一次，已完成');
  });
});

describe('SHELL-128.1', () => {
  /** The links that a run gives Shortcuts, from a run on this phone that is over; ends on Settings. */
  async function knownLinks() {
    await startOnSteps();
    await tapStep(RUN);
    const links = [linkBack('x-error'), linkBack('x-success')];
    await comesBackWith('x-success');
    await leaveRecording();
    return links;
  }

  test('[SHELL-128.1] does nothing for a link that a website opens, on the recording screen', async () => {
    const links = await knownLinks();
    await openRecording('On');

    for (const link of links) {
      await receiveLink(link);
      expect(steps()).toEqual([GET, RUN, ADD_BANK]);
      expect(recordingScreens()).toBe(1);
    }
    expect(alertsShown()).toEqual([]);
  });

  test('[SHELL-128.1] [SHARING-74.2] does nothing for one while an expense is being typed', async () => {
    const links = await knownLinks();
    await tapTab('Expenses');
    await openNewExpense();
    await fireEvent.changeText(titleField(), 'Bean Bar');

    for (const link of links) {
      await receiveLink(link);
      expect(titleField().props.value).toBe('Bean Bar');
      expect(isOpen('New Expense')).toBe(true);
      expect(isOpen('Join Group')).toBe(false);
    }
    expect(alertsShown()).toEqual([]);
  });

  test('[SHELL-128.1] takes one answer for a run', async () => {
    await startOnSteps();
    await tapStep(RUN);
    await comesBackWith('x-success');

    await comesBackWith('x-error');
    expect(steps()).toEqual([GET, RUN_DONE, ADD_BANK]);
    expect(alertsShown()).toEqual([]);
  });

  test('[SHELL-128.1] takes none once the switch was turned off or the screen was left', async () => {
    await startOnSteps();
    await tapStep(RUN);
    await turnRecording(false);
    await comesBackWith('x-error');
    expect(alertsShown()).toEqual([]);

    await turnRecording(true);
    await tapStep(RUN);
    await leaveRecording();

    await comesBackWith('x-error');
    expect(recordingRow('On')).toBeTruthy();
    expect(recordingScreens()).toBe(0);
    expect(alertsShown()).toEqual([]);
  });

  test.each(['x-success', 'x-error'] as const)(
    '[SHELL-128.1] [SHARING-74.2] opens as usual when the link of %s starts the app',
    async (way) => {
      const app = await startOnSteps();
      await tapStep(RUN);
      const link = linkBack(way);
      await close(app);

      await startAppFromLink(link);
      expect(selectedTab()).toBe('Expenses');
      expect(isOpen('Expenses')).toBe(true);
      expect(alertsShown()).toEqual([]);
    },
  );
});

test('[SHELL-129.1] [SHELL-128.1] says so when Shortcuts is not there, but not for the link that the browser opens, and waits for no run', async () => {
  await startOnSteps();
  shortcutsCannotBeOpened();

  await tapStep(GET);
  expect(opened()).toEqual([RECORDING_SHORTCUTS.en.link]);
  expect(alertsShown()).toEqual([]);

  await tapStep(RUN);
  expect(alertsShown()).toEqual([NOT_OPENED]);
  // Nothing runs, so a link back is a stranger's.
  await comesBackWith('x-error');
  expect(alertsShown()).toEqual([NOT_OPENED]);

  await tapStep(ADD_BANK);
  expect(alertsShown()).toEqual([NOT_OPENED, NOT_OPENED]);
  expect(steps()).toEqual([GET, RUN, ADD_BANK]);
});

test('[SHELL-129.1] says it in Traditional Chinese', async () => {
  setAppLanguage('zh-Hant');
  recordingSwitchIs('on');
  await startOn(phone);
  await openRecording('開啟', CHINESE, '，');
  shortcutsCannotBeOpened();

  await tapStep('2. 執行一次', CHINESE);
  expect(alertsShown()).toEqual([
    [
      '無法打開「捷徑」',
      '這部手機可能沒有「捷徑」App。你可以從 App Store 下載。',
    ],
  ]);
});
