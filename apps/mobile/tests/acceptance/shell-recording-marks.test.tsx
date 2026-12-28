import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  close,
  exportFrom,
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  bodiesIn,
  recordingSwitchIs,
  resetNotifications,
  writeRecord,
} from './payment-notifications-app';
import {
  ALL_DONE,
  GET_DONE,
  PAY_DONE,
  RUN,
  RUN_DONE,
  TURNED_ON,
  comesBackWith,
  leaveRecording,
  openRecording,
  recordingRow,
  shortcutsCanBeOpened,
  tapStep,
  turnRecording,
  whatIsDone,
} from './recording-setting-app';
import { forgetLinks } from './sharing-invite-link-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS. That what is done of the setup for recording payments belongs to the phone and not to its
// data, with the app's own file for it on phones of backup-app: every other test has
// recording-marks-stand-in in its place, which could not tell. A move: sharing-transfer-payments.test.tsx.

jest.mock('../../src/ledger/recording-marks', () =>
  jest.requireActual('../../src/ledger/recording-marks'),
);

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

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetNotifications();
  forgetLinks();
  shortcutsCanBeOpened();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** A phone on which the app has taken in a payment of $4.50, and so everything is done. */
async function phoneWhereAllIsDone() {
  const phone = newPhone();
  writeRecord({ body: '$4.50' });
  const app = await startOn(phone);
  await waitFor(() => expect(recordingRow('On')).toBeTruthy());
  await close(app);
  return phone;
}

/** Opens the app on `phone` and looks at the row on Settings and at the steps. */
async function expectOn(phone: Phone, value: string, done: string[]) {
  const app = await startOn(phone);
  await openRecording(value);
  expect(whatIsDone()).toEqual(done);
  await close(app);
}

test('[SHELL-154.1] keeps what a run and a payment have done over a relaunch, and while the switch is off', async () => {
  const phone = newPhone();
  let app = await startOn(phone);
  await openRecording(TURNED_ON);
  await tapStep(RUN);
  await comesBackWith('x-success');
  await close(app);
  await expectOn(phone, 'Not Finished', [GET_DONE, RUN_DONE]);

  writeRecord({ body: '$4.50' });
  await expectOn(phone, 'On', ALL_DONE);

  app = await startOn(phone);
  await openRecording('On');
  await turnRecording(false);
  await close(app);
  await startOn(phone);
  await openRecording('Off');
  await turnRecording(true);
  await waitFor(() => expect(whatIsDone()).toEqual(ALL_DONE));
  await leaveRecording();
  expect(recordingRow('On')).toBeTruthy();
});

test('[SHELL-127.2] [SHELL-154.1] keeps over a relaunch that a run which failed took the first two steps back, and never the third', async () => {
  const phone = await phoneWhereAllIsDone();
  const app = await startOn(phone);
  await openRecording('On');
  await tapStep(RUN_DONE);
  await comesBackWith('x-error');
  await waitFor(() => expect(whatIsDone()).toEqual([PAY_DONE]));
  await close(app);

  await expectOn(phone, 'On', [PAY_DONE]);
});

test('[SHELL-154.1] [LEDGER-780.1] an import brings the payments of a phone where all is done, and nothing of what is done', async () => {
  const { file } = await exportFrom(await phoneWhereAllIsDone());
  const other = newPhone();

  const app = await startOn(other);
  await importFile(file);
  await waitFor(() => expect(bodiesIn(other.database)).toEqual(['$4.50']));
  await tapTab('Settings');
  await openRecording('Not Finished');
  expect(whatIsDone()).toEqual([]);
  await close(app);
  await expectOn(other, 'Not Finished', []);
});

test('[SHELL-154.1] an import from a phone where nothing is done takes nothing of it away', async () => {
  const phone = await phoneWhereAllIsDone();
  recordingSwitchIs('on');
  const { file } = await exportFrom(newPhone());

  const app = await startOn(phone);
  await importFile(file);
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual([]));
  await tapTab('Settings');
  await openRecording('On');
  expect(whatIsDone()).toEqual(ALL_DONE);
  await close(app);
  await expectOn(phone, 'On', ALL_DONE);
});
