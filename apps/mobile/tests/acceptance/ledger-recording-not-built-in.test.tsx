import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { listRecordedPayments } from '../../src/ledger';
import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import { rows } from './ledger-pending-payments-app';
import {
  appConnection,
  bodiesIn,
  recordingSwitchIs,
  resetNotifications,
  writeRecord,
} from './payment-notifications-app';
import { hasRecordingRow } from './recording-setting-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// Runs on iOS, in a build that names no shortcuts for recording payments (SHELL-120.1): it has no
// setting, whatever the phone says, and hides no payment that came by an import or a move
// (LEDGER-701.1). A file of its own, since an app may read once which shortcuts its build names.

jest.mock('../../src/ledger/recording-shortcuts', () => ({
  RECORDING_SHORTCUTS: null,
}));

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
  jest.restoreAllMocks();
  await removePhones();
});

test('[LEDGER-701.1] [SHELL-120.1] a build without the shortcuts has no setting and shows its payments, as a phone without the action does', async () => {
  writeRecord({ body: '$4.50' }, { at: Date.parse('2026-11-18T06:30:00Z') });
  const app = await startOn(phone);
  await waitFor(() => expect(bodiesIn(phone.database)).toEqual(['$4.50']));
  await close(app);

  for (const recording of ['untouched', 'off', 'on', null] as const) {
    recordingSwitchIs(recording);
    const again = await startOn(phone);
    const payments = await listRecordedPayments(appConnection());
    expect(payments.map(({ body }) => body)).toEqual(['$4.50']);
    expect(hasRecordingRow()).toBe(false);
    await tapTab('Expenses');
    await waitFor(() => expect(rows()).toHaveLength(1));
    await close(again);
  }
});
