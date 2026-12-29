import { Alert } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import {
  alertsShown,
  close,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { linesIn } from '../acceptance/ledger-expense-list-app';
import { shortcutOn } from '../acceptance/ledger-list-period-app';
import {
  accessIs,
  accessOpened,
  hold,
  listedAppsAre,
  listenerConnects,
  notificationFiles,
  recordingSwitch,
  recordingSwitchIs,
  resetNotifications,
  switchCanBeSaved,
  writeRecord,
} from '../acceptance/payment-notifications-app';
import {
  TITLE,
  hasLabel,
  hasText,
  leaveRecording,
  openRecording,
  recordingRow,
  steps,
  tapStep,
} from '../acceptance/recording-setting-app';
import { holdMarks, resetMarks } from '../acceptance/recording-marks-stand-in';
import { receiveLink } from '../acceptance/sharing-invite-link-app';
import {
  comesToForeground,
  goesToBackground,
} from '../acceptance/sharing-refresh-app';
import { screenOf } from '../acceptance/group-details-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';

// Runs on Android. The setting for recording payments where its acceptance tests do not look
// (shell-recording-setting-android.test.tsx): answers on the access that overtake each other, or
// come late after the switch was turned off and on, the first payment's row until such an answer, a
// question that stays open while the access changes, a switch that cannot be turned off, the order of
// the apps' names, and a refund that came in, after a relaunch and for a link to the screen before the
// phone has said what is done.

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<
      typeof import('../acceptance/payment-notifications-app')
    >('../acceptance/payment-notifications-app').notificationFiles,
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/backup-app')>(
        '../acceptance/backup-app',
      )
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

// Android draws its icons from a font.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const ALLOWED = 'Notification Access, Allowed';
const NOT_ALLOWED = 'Notification Access, Not Allowed';
const NOT_CONNECTED =
  'Nothing is being recorded, although access is allowed. Restart your phone, then open this app again.';

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications('android');
  resetMarks();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

async function tryToTurn(on: boolean) {
  await fireEvent(screen.getByRole('switch', { name: TITLE }), 'change', {
    nativeEvent: { value: on },
  });
  await settle();
}

async function awayAndBack(there: () => void) {
  await goesToBackground();
  there();
  await comesToForeground();
}

test('keeps the latest answer on the access when an earlier one comes after it', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  await startOn(phone);
  await openRecording('On');

  listenerConnects(false);
  accessIs(false);
  accessIs(true);
  // As where Android takes the 5 seconds.
  const answerEarlier = hold('asking for the access');
  await awayAndBack(() => undefined);
  // The next question is answered at once.
  const { readNotificationAccess } = notificationFiles;
  jest
    .spyOn(notificationFiles, 'readNotificationAccess')
    .mockResolvedValueOnce('missing')
    .mockImplementation(readNotificationAccess);
  await awayAndBack(() => undefined);
  await waitFor(() => expect(steps()).toEqual([NOT_ALLOWED]));

  await answerEarlier();
  expect(steps()).toEqual([NOT_ALLOWED]);
});

test('says that nothing is recorded only once Android has had its time again, after off and on', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  listenerConnects(false);
  await startOn(phone);
  await openRecording('Not Recording');
  expect(hasText(NOT_CONNECTED)).toBe(true);

  await tryToTurn(false);
  const answer = hold('asking for the access');
  await tryToTurn(true);
  expect(hasText(NOT_CONNECTED)).toBe(false);
  // The page is there all the while, and so is its row on Settings.
  expect(shortcutOn(TITLE)).toBe(true);
  expect(steps()).toEqual([ALLOWED]);
  await leaveRecording();
  expect(recordingRow('On')).toBeTruthy();

  await answer();
  await openRecording('Not Recording');
  expect(hasText(NOT_CONNECTED)).toBe(true);
});

test('has the row for the first payment while Android has its time, and not after it', async () => {
  recordingSwitchIs('off');
  accessIs(true);
  listenerConnects(false);
  listedAppsAre('Example Bank');
  await startOn(phone);
  await openRecording('Off');
  const answer = hold('asking for the access');
  await tryToTurn(true);
  await settle();
  expect(hasText('Make a Payment')).toBe(true);
  await answer();
  await settle();
  expect(hasText('Make a Payment')).toBe(false);
});

test('says so when the switch cannot be turned off, and leaves it on', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  await startOn(phone);
  await openRecording('On');
  switchCanBeSaved(false);

  await tryToTurn(false);
  await waitFor(() =>
    expect(alertsShown()).toEqual([
      [
        'Unable to Save Settings',
        'Your settings could not be saved. Please try again.',
      ],
    ]),
  );
  expect(shortcutOn(TITLE)).toBe(true);
  expect(recordingSwitch()).toBe('on');
  expect(steps()).toEqual([ALLOWED]);

  switchCanBeSaved(true);
  await tryToTurn(false);
  expect(shortcutOn(TITLE)).toBe(false);
  expect(recordingSwitch()).toBe('off');
  expect(alertsShown()).toHaveLength(1);
});

test('opens no page after "Agree" when the access was given while the question stood', async () => {
  recordingSwitchIs('untouched');
  await startOn(phone);
  await openRecording('Off');
  await tryToTurn(true);
  expect(alertsShown()).toHaveLength(1);
  await awayAndBack(() => accessIs(true));

  await pressAlertButton('Agree');
  await waitFor(() => expect(shortcutOn(TITLE)).toBe(true));
  expect(accessOpened()).toBe(0);
  expect(steps()).toEqual([ALLOWED]);
});

test('opens the page after "Agree" when the access was taken away while the question stood', async () => {
  recordingSwitchIs('untouched');
  accessIs(true);
  await startOn(phone);
  await openRecording('Off');
  await tryToTurn(true);
  await awayAndBack(() => accessIs(false));

  await pressAlertButton('Agree');
  await waitFor(() => expect(accessOpened()).toBe(1));
  expect(recordingSwitch()).toBe('on');
});

test('does not save the switch again after "Agree" from the row', async () => {
  recordingSwitchIs('on');
  await startOn(phone);
  await openRecording('Not Allowed');
  const save = jest.spyOn(notificationFiles, 'turnRecordingSwitch');

  await tapStep(NOT_ALLOWED);
  await pressAlertButton('Agree');
  await waitFor(() => expect(accessOpened()).toBe(1));
  expect(save).not.toHaveBeenCalled();
});

test('asks nothing when the switch is turned off without the access', async () => {
  recordingSwitchIs('on');
  await startOn(phone);
  await openRecording('Not Allowed');

  await tryToTurn(false);
  expect(alertsShown()).toEqual([]);
  expect(recordingSwitch()).toBe('off');
  expect(steps()).toEqual([]);
});

test('looks for the apps only while the page is open, and for the access only while the app is', async () => {
  const forApps = jest.spyOn(notificationFiles, 'readListedApps');
  const forAccess = jest.spyOn(notificationFiles, 'readNotificationAccess');
  recordingSwitchIs('on');
  const app = await startOn(phone);
  await openRecording('Not Allowed');
  expect(forApps).toHaveBeenCalled();
  await leaveRecording();
  forApps.mockClear();
  forAccess.mockClear();

  await awayAndBack(() => undefined);
  expect(forApps).not.toHaveBeenCalled();
  expect(forAccess).toHaveBeenCalledTimes(1);

  await close(app);
  await awayAndBack(() => undefined);
  expect(forAccess).toHaveBeenCalledTimes(1);
});

test('names the apps in the order of the alphabet, capitals or not', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  listedAppsAre('Birch Wallet', 'acorn', 'Cedar Card', 'Éclair Pay', 'Fjord');
  await startOn(phone);
  await openRecording('On');

  const names = () => {
    const lines = linesIn(screenOf(TITLE));
    return lines.slice(lines.indexOf('Records Payments From') + 1, -1);
  };
  await waitFor(() =>
    expect(names()).toEqual([
      'acorn',
      'Birch Wallet',
      'Cedar Card',
      'Éclair Pay',
      'Fjord',
    ]),
  );
});

test('has no row and no page while the access is not known, also once the switch is', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  const answer = hold('asking for the access');
  await startOn(phone, { url: '/settings/recording' });
  await settle();
  expect(screen.queryByRole('switch', { name: TITLE })).toBeNull();

  await answer();
  await waitFor(() => expect(shortcutOn(TITLE)).toBe(true));
});

test('has a refund that came in as the first payment over a relaunch, and shows a link nothing until the phone has said so', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  listedAppsAre('Example Bank');
  writeRecord({ body: 'Refund of $12.00 from Bean Bar' });
  const app = await startOn(phone);
  await openRecording('On');
  await waitFor(() => expect(hasLabel('Make a Payment, Done')).toBe(true));
  await close(app);

  const say = holdMarks();
  await startOn(phone);
  await receiveLink('shared-expense-tracker://settings/recording');
  expect(screen.queryByRole('switch', { name: TITLE })).toBeNull();
  expect(screen.queryByText('Make a Payment')).toBeNull();

  await act(async () => say());
  await settle();
  expect(hasLabel('Make a Payment, Done')).toBe(true);
});

test('leaves the checkmark room to grow with the text, as Android scales it like a letter', async () => {
  recordingSwitchIs('on');
  accessIs(true);
  listedAppsAre('Example Bank');
  writeRecord({ body: 'Refund of $12.00 from Bean Bar' });
  await startOn(phone);
  await openRecording('On');

  const [, checkmark] = (await screen.findByLabelText('Make a Payment, Done'))
    .children;
  if (!checkmark || typeof checkmark === 'string')
    throw new Error('no checkmark behind the name');
  // A fixed frame cut it off at the largest text.
  expect(checkmark).toHaveStyle({ width: 'auto', height: 'auto' });
});
