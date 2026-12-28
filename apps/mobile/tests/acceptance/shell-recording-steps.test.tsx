import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import { resetPhone, setAppLanguage } from './ledger-expense-app';
import {
  actionRecords,
  bodiesIn,
  filesCanBeDeleted,
  hold,
  leaveFile,
  paymentsCanBeStored,
  recordingSwitch,
  recordingSwitchIs,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from './payment-notifications-app';
import {
  marksCanBeRead,
  marksCanBeSaved,
  resetMarks,
} from './recording-marks-stand-in';
import {
  ADD_BANK,
  ALL_DONE,
  GET,
  GET_DONE,
  LOOK_AT,
  NOTE,
  NOT_YET,
  PAY_DONE,
  RUN,
  RUN_DONE,
  STEPS,
  STEPS_DONE,
  STEPS_RUN,
  TITLE,
  TURNED_ON,
  checkmarks,
  comesBackWith,
  hasLabel,
  hasText,
  leaveRecording,
  openRecording,
  plain,
  recordingRow,
  recordingScreens,
  said,
  shortcutsCanBeOpened,
  steps,
  tapStep,
  turnRecording,
  whatIsDone,
} from './recording-setting-app';
import { forgetLinks } from './sharing-invite-link-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';

// Runs on iOS. What is done of the setup for recording payments on an iPhone, and what counts as the
// first payment: the third step on the recording screen, the first two after a payment, and the row on
// Settings. What each phone keeps of it is recording-marks-stand-in's, which can fail; the app's own
// file for it: shell-recording-marks.test.tsx. Android: shell-recording-setting-android.test.tsx. An
// export, an import and a move: backup-payment-notifications.test.tsx and
// sharing-transfer-payments.test.tsx. Every notification here is made up.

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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  resetMarks();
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

const expectRow = (value: string) =>
  waitFor(() => expect(recordingRow(value)).toBeTruthy());

const expectDone = (names: string[]) =>
  waitFor(() => expect(whatIsDone()).toEqual(names));

const expectStored = (...bodies: string[]) =>
  waitFor(() => expect(bodiesIn(phone.database)).toEqual(bodies));

/** The recording screen on a phone whose switch is on. */
async function startOnSteps() {
  const app = await startOn(phone);
  await openRecording(TURNED_ON);
  return app;
}

/** Shortcuts runs the shortcut and opens the app again. */
async function run(way: 'x-success' | 'x-error') {
  await tapStep(steps().includes(RUN_DONE) ? RUN_DONE : RUN);
  await comesBackWith(way);
}

describe('the steps', () => {
  test('[SHELL-150.1] has the first payment as the third step, which is no button, and says that it is missing, also once the screen was left', async () => {
    recordingSwitchIs('untouched');
    await startOn(phone);
    await openRecording('Off');
    await turnRecording(true);

    for (const again of [false, true]) {
      if (again) {
        await leaveRecording();
        await openRecording(TURNED_ON);
      }
      expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));
      expect(steps()).toEqual([GET, RUN, ADD_BANK]);
      expect(hasLabel(PAY_DONE)).toBe(false);
    }
  });

  test('[SHELL-150.1] [SHELL-157.1] is not finished by a run, and says what to look at only while a run ended well and no payment came', async () => {
    const app = await startOnSteps();
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));

    await run('x-success');
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS_RUN]));
    expect(hasText(NOT_YET)).toBe(true);
    expect(hasText(LOOK_AT)).toBe(true);
    expect(whatIsDone()).toEqual([GET_DONE, RUN_DONE]);

    // Who has paid and finds nothing comes back to it later.
    await leaveRecording();
    await openRecording('Not Finished');
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS_RUN]));
    await close(app);
    await startOnSteps();
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS_RUN]));

    await run('x-error');
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));
    expect(whatIsDone()).toEqual([]);
  });

  test('[SHELL-150.1] [SHELL-153.1] are all done by a payment without a run; a run that fails takes back the first two, until the next payment', async () => {
    writeRecord({ body: '$4.50' });
    await startOn(phone);
    await openRecording('On');
    expect(whatIsDone()).toEqual(ALL_DONE);
    expect(checkmarks()).toBe(3);
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS_DONE]));

    await run('x-error');
    expect(whatIsDone()).toEqual([PAY_DONE]);
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS_DONE]));
    await leaveRecording();
    await openRecording('On');
    expect(whatIsDone()).toEqual([PAY_DONE]);

    await actionRecords({ body: '$12.00' });
    await expectDone(ALL_DONE);
  });

  test('[SHELL-150.1] [SHELL-152.1] [SHELL-157.1] say so in Traditional Chinese', async () => {
    const chinese = '自動記帳';
    setAppLanguage('zh-Hant');
    await startOn(phone);
    await openRecording('未完成', chinese, '，');
    const notYet =
      '還沒設定完。做完前兩步後，下次用 Apple Pay 付款時，這筆付款會出現在「支出」中。';
    const lookAt =
      '如果沒有出現：請在「捷徑」App 打開你加入的捷徑，點一下「編輯」，再點一下「錢包」那一句最後面的箭頭，確認「自動化操作」已打開。也請到 iPhone 的「設定」，依序點一下「App」、「錢包」、「通知」，確認「允許通知」已打開。';
    expect(said(chinese)).toContain(plain(['3. 付款一次', notYet]));
    expect(hasText(lookAt, chinese)).toBe(false);

    await tapStep('2. 執行一次', chinese);
    await comesBackWith('x-success');
    expect(said(chinese)).toContain(plain([notYet, lookAt]));

    await actionRecords({ body: '$4.50' });
    await waitFor(() =>
      expect(hasLabel('3. 付款一次，已完成', chinese)).toBe(true),
    );
    expect(hasText(notYet, chinese)).toBe(false);
    expect(hasText(lookAt, chinese)).toBe(false);
    await leaveRecording(chinese);
    expect(recordingRow('開啟', chinese, '，')).toBeTruthy();
  });

  test('[SHELL-156.1] [SHELL-157.1] are done at once by a payment that comes in while the screen is open', async () => {
    await startOnSteps();
    await run('x-success');
    expect(hasText(LOOK_AT)).toBe(true);

    await actionRecords({ body: '$4.50' });
    await expectDone(ALL_DONE);
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS_DONE]));
    expect(recordingScreens()).toBe(1);
    expect(alertsShown()).toEqual([]);
  });
});

describe('the row on Settings', () => {
  test('[SHELL-152.1] says that the setup is not finished until a payment came, whatever was run, but Off while the switch is off', async () => {
    recordingSwitchIs('untouched');
    await startOn(phone);
    await openRecording('Off');
    await turnRecording(true);
    await leaveRecording();
    expect(recordingRow('Not Finished')).toBeTruthy();

    await openRecording('Not Finished');
    await run('x-success');
    await leaveRecording();
    expect(recordingRow('Not Finished')).toBeTruthy();

    await openRecording('Not Finished');
    await turnRecording(false);
    await leaveRecording();
    expect(recordingRow('Off')).toBeTruthy();

    await openRecording('Off');
    await turnRecording(true);
    await leaveRecording();
    await actionRecords({ body: '$4.50' });
    await expectRow('On');
  });

  test('[SHELL-156.1] says On as soon as the user comes back after a payment', async () => {
    await startOn(phone);
    await expectRow('Not Finished');

    await goesToBackground();
    writeRecord({ body: '$4.50' });
    await comesToForeground();
    await expectRow('On');
    expect(alertsShown()).toEqual([]);
  });
});

describe('a phone that fails', () => {
  test('[SHELL-155.1] has the row, the steps and the switch as always while it cannot read what is done, and takes nothing as done', async () => {
    writeRecord({ body: '$4.50' });
    const app = await startOn(phone);
    await expectRow('On');
    await close(app);

    marksCanBeRead(false);
    await startOn(phone);
    await openRecording('Not Finished');
    expect(said()).toBe(plain([TITLE, NOTE, ...STEPS]));
    expect(whatIsDone()).toEqual([]);

    await turnRecording(false);
    expect(recordingSwitch()).toBe('off');
    expect(alertsShown()).toEqual([]);
  });

  test('[SHELL-155.1] takes a run that it cannot save as not done, says nothing, and saves the next one', async () => {
    await startOnSteps();
    marksCanBeSaved(false);
    await run('x-success');
    expect(steps()).toEqual([GET, RUN, ADD_BANK]);
    expect(alertsShown()).toEqual([]);

    marksCanBeSaved(true);
    await run('x-success');
    expect(steps()).toEqual([GET_DONE, RUN_DONE, ADD_BANK]);
  });

  test('[LEDGER-782.1] stores a payment and deletes its record also when it cannot keep that one came in, and keeps it with the next', async () => {
    await startOn(phone);
    marksCanBeSaved(false);
    await actionRecords({ body: '$4.50' });
    await expectStored('$4.50');
    await waitFor(() => expect(stillWaiting()).toEqual({}));
    expect(recordingRow('Not Finished')).toBeTruthy();

    marksCanBeSaved(true);
    await actionRecords({ body: '$12.00' });
    await expectStored('$4.50', '$12.00');
    await expectRow('On');
    expect(alertsShown()).toEqual([]);
  });
});

describe('what counts as the first payment', () => {
  test('[LEDGER-780.1] is a record that the app takes in, and none without an amount or that it cannot read', async () => {
    writeRecord({ title: 'Example Bank', body: 'Your code is 482915' });
    leaveFile('later version', JSON.stringify({ version: 2 }));
    leaveFile('cannot be read', null);
    const app = await startOn(phone);
    await expectRow('Not Finished');
    await waitFor(() => expect(Object.keys(stillWaiting())).toHaveLength(2));
    await settle();
    expect(recordingRow('Not Finished')).toBeTruthy();
    await close(app);

    writeRecord({ body: '$4.50' });
    const second = await startOn(phone);
    await expectRow('On');
    await close(second);
    await startOn(phone);
    await expectRow('On');
  });

  /** The app was open before, so that the phone has the tables that it then cannot write to. */
  async function openedBefore() {
    const app = await startOn(phone);
    await expectRow('Not Finished');
    await close(app);
  }

  test('[LEDGER-781.1] is one that could be stored, however often the app has tried', async () => {
    await openedBefore();
    paymentsCanBeStored(phone.database, false);
    writeRecord({ body: '$4.50' });
    for (let start = 0; start < 2; start++) {
      const app = await startOn(phone);
      await expectRow('Not Finished');
      await settle();
      expect(recordingRow('Not Finished')).toBeTruthy();
      await close(app);
    }

    paymentsCanBeStored(phone.database, true);
    await startOn(phone);
    await expectRow('On');
  });

  test('[LEDGER-780.1] is also one that waited as the switch was turned off, and was stored while it was off', async () => {
    await openedBefore();
    paymentsCanBeStored(phone.database, false);
    writeRecord({ body: '$4.50' });
    const app = await startOn(phone);
    await openRecording('Not Finished');
    await turnRecording(false);
    await close(app);

    paymentsCanBeStored(phone.database, true);
    await startOn(phone);
    await expectStored('$4.50');
    await openRecording('Off');
    await turnRecording(true);
    await expectDone(ALL_DONE);
    await leaveRecording();
    expect(recordingRow('On')).toBeTruthy();
  });

  test('[LEDGER-781.1] is kept before the record is deleted, so that an app that ends in between has it', async () => {
    await startOn(phone);
    await expectRow('Not Finished');
    const deleted = hold('deleting');
    await actionRecords({ body: '$4.50' });
    await expectStored('$4.50');
    await expectRow('On');
    expect(Object.keys(stillWaiting())).toHaveLength(1);

    await deleted();
    await waitFor(() => expect(stillWaiting()).toEqual({}));
  });

  test('[LEDGER-780.1] [LEDGER-781.1] is found again in a record that could not be deleted, on a phone that kept nothing of it', async () => {
    filesCanBeDeleted(false);
    marksCanBeSaved(false);
    writeRecord({ body: '$4.50' });
    const app = await startOn(phone);
    await expectStored('$4.50');
    await expectRow('Not Finished');
    await close(app);

    filesCanBeDeleted(true);
    marksCanBeSaved(true);
    await startOn(phone);
    await expectRow('On');
    expect(bodiesIn(phone.database)).toEqual(['$4.50']);
  });
});
