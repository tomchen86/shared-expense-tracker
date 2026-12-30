import { Alert, Linking, StyleSheet } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { screenOf } from '../acceptance/group-details-app';
import { nativeViews } from '../acceptance/shell-tabs-app';
import { listRecordedPayments } from '../../src/ledger';
import {
  alertsShown,
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeTaylorsData,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  actionRecords,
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
  ALL_DONE,
  GET,
  GET_DONE,
  HIDDEN,
  NOT_OPENED,
  NOT_RUN,
  PAY,
  PAY_DONE,
  RUN,
  RUN_DONE,
  TITLE,
  TURNED_ON,
  checkmarks,
  comesBackWith,
  hasRecordingRow,
  hasText,
  openRecording,
  recordingRow,
  shortcutsCanBeOpened,
  steps,
  tapStep,
  turnRecording,
  whatIsDone,
} from '../acceptance/recording-setting-app';
import {
  holdMarks,
  marksCanBeSaved,
  recordingMarks,
  resetMarks,
} from '../acceptance/recording-marks-stand-in';
import {
  forgetLinks,
  receiveLink,
} from '../acceptance/sharing-invite-link-app';
import {
  IOS_TEXT_SIZE,
  fakePhoneAppearance,
  fakeReduceTransparency,
  resetTextSize,
  setTextSize,
  settle,
} from '../acceptance/shell-appearance-app';
import { setShortcut, shortcutOn } from '../acceptance/ledger-list-period-app';
import { markCannotBeRead } from '../ledger/slow-marks';

// The setting for recording payments where its acceptance tests do not look
// (shell-recording-setting.test.tsx, ledger-recording-switch.test.tsx): a phone that cannot say
// how the switch is, a read that the switch is turned off under and one that fails, the checkmarks
// themselves and a second run while it shows, a run that failed and cannot be saved, a payment that
// comes in before the phone has said what is done, or of which it keeps or reads only a part, the row
// while the switch is off, the switch off and on again, how the step that is no button looks, the
// checkmark's size, what ends the wait for a run and what does not, two quick turns of the switch, and
// a link to the screen on a phone without the setting.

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
  resetMarks();
  forgetLinks();
  shortcutsCanBeOpened();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  await writeTaylorsData(phone);
});

afterEach(async () => {
  jest.restoreAllMocks();
  resetTextSize();
  await removePhones();
});

async function startOnSteps() {
  await startOn(phone);
  await openRecording(TURNED_ON);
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

test('draws two checkmarks after a run that ended well, and takes them away after one that did not', async () => {
  await startOnSteps();
  expect(checkmarks()).toBe(0);

  await tapStep(RUN);
  await comesBackWith('x-success');
  expect(checkmarks()).toBe(2);

  await tapStep(RUN_DONE);
  await comesBackWith('x-error');
  expect(checkmarks()).toBe(0);
});

test('keeps the checkmarks while the shortcut runs again', async () => {
  await startOnSteps();
  await tapStep(RUN);
  await comesBackWith('x-success');

  await tapStep(RUN_DONE);
  expect(steps()).toEqual([GET_DONE, RUN_DONE, ADD_BANK]);
  await comesBackWith('x-success');
  expect(steps()).toEqual([GET_DONE, RUN_DONE, ADD_BANK]);
  expect(alertsShown()).toEqual([]);
});

test('takes the checkmarks away after a run that failed also when the phone cannot save that', async () => {
  await startOnSteps();
  await tapStep(RUN);
  await comesBackWith('x-success');
  expect(steps()).toEqual([GET_DONE, RUN_DONE, ADD_BANK]);

  marksCanBeSaved(false);
  await tapStep(RUN_DONE);
  await comesBackWith('x-error');
  expect(steps()).toEqual([GET, RUN, ADD_BANK]);
  expect(alertsShown()).toEqual([NOT_RUN]);
});

test('goes by a payment that comes in, and not by what the phone says later of the time before it', async () => {
  let answer: (isMarked: boolean) => void = () => undefined;
  const before = new Promise<boolean>((resolve) => {
    answer = resolve;
  });
  jest.spyOn(recordingMarks, 'isMarked').mockReturnValue(before);
  await startOn(phone);
  await actionRecords({ body: '$4.50' });

  await act(async () => answer(false));
  await settle();
  expect(recordingRow('On')).toBeTruthy();
  await openRecording('On');
  expect(whatIsDone()).toEqual(ALL_DONE);
});

test.each(['shortcutRan', 'paymentCameIn'])(
  'does not show the steps before the phone has said of each whether it is done, when it cannot keep "%s"',
  async (notKept) => {
    let answer: (isMarked: boolean) => void = () => undefined;
    const before = new Promise<boolean>((resolve) => {
      answer = resolve;
    });
    jest.spyOn(recordingMarks, 'isMarked').mockReturnValue(before);
    const { keepMark } = recordingMarks;
    jest
      .spyOn(recordingMarks, 'keepMark')
      .mockImplementation(async (database, mark, isSet) => {
        if (mark === notKept) throw new Error('disk full');
        await keepMark(database, mark, isSet);
      });
    await startOn(phone);
    // Of the two things that it shows, the phone can keep only the other one.
    await actionRecords({ body: '$4.50' });
    await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
    await settle();
    expect(hasRecordingRow()).toBe(false);

    await act(async () => answer(true));
    await openRecording('On');
    expect(whatIsDone()).toEqual(ALL_DONE);
  },
);

test.each(['off', 'untouched'] as const)(
  'has no row before the phone has said what is done also while the switch is %s',
  async (how) => {
    recordingSwitchIs(how);
    const say = holdMarks();
    await startOn(phone);
    await settle();
    expect(hasRecordingRow()).toBe(false);

    await act(async () => say());
    await waitFor(() => expect(recordingRow('Off')).toBeTruthy());
  },
);

test.each([
  { unread: 'shortcutRan', row: 'On', done: [PAY_DONE] },
  {
    unread: 'paymentCameIn',
    row: 'Not Finished',
    done: [GET_DONE, RUN_DONE],
  },
])(
  'shows what else is done when the phone cannot read "$unread"',
  async ({ unread, row, done }) => {
    const app = await startOn(phone);
    await actionRecords({ body: '$4.50' });
    await waitFor(() => expect(recordingRow('On')).toBeTruthy());
    await close(app);

    markCannotBeRead(unread);
    await startOn(phone);
    await openRecording(row);
    expect(whatIsDone()).toEqual(done);
  },
);

test('has the checkmarks at once when the switch is turned off and on again', async () => {
  await startOnSteps();
  await tapStep(RUN);
  await comesBackWith('x-success');
  await turnRecording(false);
  expect(steps()).toEqual([]);
  await turnRecording(true);
  expect(steps()).toEqual([GET_DONE, RUN_DONE, ADD_BANK]);
});

test('draws the step that is no button as one element, with its name in the color of plain text', async () => {
  await startOnSteps();
  expect(screen.getByLabelText(PAY).props.accessible).toBe(true);

  const colorsOf = (text: string) =>
    screen
      .getAllByText(text)
      .map(({ props }) => StyleSheet.flatten(props.style).color);
  const [color] = colorsOf(PAY);
  // The switch's name.
  expect(colorsOf(TITLE)).toContain(color);
  expect(colorsOf(RUN)).not.toContain(color);
});

test('draws the checkmark at the size of the text beside it', async () => {
  await setTextSize(IOS_TEXT_SIZE.default);
  await startOnSteps();
  await tapStep(RUN);
  await comesBackWith('x-success');
  const checkmark = () => {
    const [, symbol] = screen.getByLabelText(GET_DONE).children;
    if (!symbol || typeof symbol === 'string')
      throw new Error('no checkmark behind the name');
    return symbol;
  };
  expect(checkmark()).toHaveStyle({ width: 20, height: 20 });

  await setTextSize(2);
  expect(checkmark()).toHaveStyle({ width: 40, height: 40 });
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

test('a direct link keeps its scroll view while reading the recording setting', async () => {
  const release = holdMarks();
  await startOn(phone, { url: '/settings/recording' });
  const scroll = () => nativeViews(/^RCTScrollView$/, screenOf(TITLE))[0];
  const list = scroll();
  expect(list).toBeDefined();
  expect(within(list).queryAllByText(/./)).toHaveLength(0);
  expect(within(list).queryAllByLabelText(/./)).toHaveLength(0);
  await act(async () => release());
  expect(scroll()).toBe(list);
  expect(within(list).getByRole('switch', { name: TITLE })).toBeOnTheScreen();
});

test('has no switch for a link to the screen on a phone without the setting', async () => {
  recordingSwitchIs(null);
  await startOn(phone);
  await receiveLink('shared-expense-tracker://settings/recording');

  expect(screen.queryByRole('switch', { name: TITLE })).toBeNull();
  expect(steps()).toEqual([]);
});
