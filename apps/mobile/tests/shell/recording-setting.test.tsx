import { Alert, Linking } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { listRecordedPayments } from '../../src/ledger';
import {
  alertsShown,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeTaylorsData,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  appConnection,
  bodiesIn,
  holdNextStatement,
  notificationFiles,
  recordingSwitchIs,
  resetNotifications,
  switchCanBeSaved,
  writeRecord,
} from '../acceptance/payment-notifications-app';
import {
  ADD_BANK,
  GET,
  HIDDEN,
  NOT_OPENED,
  NOT_RUN,
  RUN,
  RUN_DONE,
  TITLE,
  comesBackWith,
  hasRecordingRow,
  hasText,
  openRecording,
  shortcutsCanBeOpened,
  steps,
  tapStep,
  turnRecording,
} from '../acceptance/recording-setting-app';
import {
  forgetLinks,
  receiveLink,
} from '../acceptance/sharing-invite-link-app';
import { screenOf } from '../acceptance/group-details-app';
import { iconNames } from '../acceptance/shell-actions-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { setShortcut, shortcutOn } from '../acceptance/ledger-list-period-app';

// The setting for recording payments where its acceptance tests do not look
// (shell-recording-setting.test.tsx, ledger-recording-switch.test.tsx): a phone that cannot say
// how the switch is, a read that the switch is turned off under and one that fails, the checkmark
// itself and a second run while it shows, what ends the wait for a run and what does not, two quick turns of the switch,
// and a link to the screen on a phone without the setting.

jest.mock('../../src/ledger/recording-shortcuts', () =>
  jest.requireActual('../acceptance/recording-shortcuts-stand-in'),
);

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
      .requireActual<typeof import('../acceptance/payment-notifications-app')>(
        '../acceptance/payment-notifications-app',
      )
      .openDatabaseWith(
        jest.requireActual<typeof import('../acceptance/backup-app')>(
          '../acceptance/backup-app',
        ).openPhoneDatabase,
      ),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('../acceptance/backup-app')>(
      '../acceptance/backup-app',
    ).phoneFiles,
);

let phone: Phone;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  forgetLinks();
  shortcutsCanBeOpened();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  await writeTaylorsData(phone);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

async function startOnSteps() {
  await startOn(phone);
  await openRecording('On');
}

test('gives the payments, and has no setting, where the phone fails to say how the switch is', async () => {
  jest
    .spyOn(notificationFiles, 'readRecordingSwitch')
    .mockRejectedValue(new Error('The module does not answer'));
  writeRecord({ body: '$4.50' });
  await startOn(phone);
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));

  const payments = await listRecordedPayments(appConnection());
  expect(payments.map(({ body }) => body)).toEqual(['$4.50']);
  expect(hasRecordingRow()).toBe(false);
});

test('gives no payment to a read that began before the switch was turned off', async () => {
  writeRecord({ body: '$4.50' });
  await startOnSteps();
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
  const bodies = async () =>
    (await listRecordedPayments(appConnection())).map(({ body }) => body);
  expect(await bodies()).toEqual(['$4.50']);

  const goOn = holdNextStatement();
  const early = bodies();
  await settle();
  await turnRecording(false);
  expect(await bodies()).toEqual([]);
  await goOn();
  expect(await early).toEqual([]);
});

test('gives no payment to a read that fails while the switch is off, and rejects while it is on', async () => {
  writeRecord({ body: '$4.50' });
  await startOnSteps();
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
  const failingRead = async () => {
    const goOn = holdNextStatement();
    const read = listRecordedPayments(appConnection()).then(
      (payments) => payments.map(({ body }) => body),
      () => 'rejected',
    );
    await goOn('cannotBeRead');
    return read;
  };
  expect(await failingRead()).toBe('rejected');

  await turnRecording(false);
  expect(await failingRead()).toEqual([]);
});

test('draws the checkmark after a run that ended well, and takes it away after one that did not', async () => {
  const checkmarks = () =>
    iconNames(screenOf(TITLE), 'ios').filter((name) => name === 'checkmark')
      .length;
  await startOnSteps();
  expect(checkmarks()).toBe(0);

  await tapStep(RUN);
  await comesBackWith('x-success');
  expect(checkmarks()).toBe(1);

  await tapStep(RUN_DONE);
  await comesBackWith('x-error');
  expect(checkmarks()).toBe(0);
});

test('keeps the checkmark while the shortcut runs again', async () => {
  await startOnSteps();
  await tapStep(RUN);
  await comesBackWith('x-success');

  await tapStep(RUN_DONE);
  expect(steps()).toEqual([GET, RUN_DONE, ADD_BANK]);
  await comesBackWith('x-success');
  expect(steps()).toEqual([GET, RUN_DONE, ADD_BANK]);
  expect(alertsShown()).toEqual([]);
});

test.each([GET, ADD_BANK])(
  'still waits for a run after a tap on "%s"',
  async (step) => {
    await startOnSteps();
    await tapStep(RUN);
    await tapStep(step);
    expect(alertsShown()).toEqual([]);

    await comesBackWith('x-error');
    expect(alertsShown()).toEqual([NOT_RUN]);
  },
);

test('waits for no run once any step could not open Shortcuts', async () => {
  await startOnSteps();
  await tapStep(RUN);
  jest.mocked(Linking.openURL).mockRejectedValueOnce(new Error('Not opened'));
  await tapStep(ADD_BANK);
  expect(alertsShown()).toEqual([NOT_OPENED]);

  await comesBackWith('x-error');
  expect(alertsShown()).toEqual([NOT_OPENED]);
});

test('still waits for a run when the switch could not be turned off', async () => {
  await startOnSteps();
  await tapStep(RUN);
  switchCanBeSaved(false);
  // It stays on, which the helper finds as well.
  await expect(setShortcut(TITLE, false)).rejects.toThrow();
  expect(alertsShown()).toHaveLength(1);

  await comesBackWith('x-error');
  expect(alertsShown().at(-1)).toEqual(NOT_RUN);
});

test.each([
  { first: 'is saved', fails: false },
  { first: 'cannot be saved', fails: true },
])(
  'saves two quick turns in the order of the taps and ends on the last one, when the first $first',
  async ({ fails }) => {
    const handed: { on: boolean; answer: () => void }[] = [];
    jest.spyOn(notificationFiles, 'turnRecordingSwitch').mockImplementation(
      (on) =>
        new Promise((resolve, reject) => {
          const failure = new Error('The switch cannot be saved');
          const answer = () =>
            fails && on ? reject(failure) : resolve(undefined);
          handed.push({ on, answer });
        }),
    );
    recordingSwitchIs('untouched');
    await startOn(phone);
    await openRecording('Off');
    const tap = (value: boolean) =>
      fireEvent(screen.getByRole('switch', { name: TITLE }), 'change', {
        nativeEvent: { value },
      });

    await tap(true);
    await tap(false);
    expect(handed.map(({ on }) => on)).toEqual([true, false]);

    // The module saves one after the other, and answers in that order.
    await act(async () => handed[0]!.answer());
    expect(shortcutOn(TITLE)).toBe(!fails);
    expect(alertsShown()).toHaveLength(fails ? 1 : 0);

    await act(async () => handed[1]!.answer());
    expect(shortcutOn(TITLE)).toBe(false);
    expect(hasText(HIDDEN)).toBe(true);
    expect(alertsShown()).toHaveLength(fails ? 1 : 0);
  },
);

test('has no switch for a link to the screen on a phone without the setting', async () => {
  recordingSwitchIs(null);
  await startOn(phone);
  await receiveLink('shared-expense-tracker://settings/recording');

  expect(screen.queryByRole('switch', { name: TITLE })).toBeNull();
  expect(steps()).toEqual([]);
});
