import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { scanReceipt } from '../../src/ledger/scan-receipt';
import {
  alertsShown,
  dataIn,
  goOffline,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  temporaryFiles,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  failAt,
  holdsACopy,
  leaveACopy,
  resetScanner,
  scanner,
  userChooses,
} from './receipt-scanner-stand-in';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { selectedTab } from './shell-tabs-app';

// What a scan leaves on the phone around it: the whole app runs on a phone of its own
// (backup-app), whose data, files and network the tests can read.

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

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

test('[LEDGER-552.3] sends nothing, and leaves the phone with the data and the files it had', async () => {
  await writeTaylorsData(phone);
  await startOn(phone);
  const requests = goOffline();
  const data = dataIn(phone.database);
  const files = temporaryFiles(phone);
  userChooses([
    {
      print: [
        {
          text: 'Soup 6.50',
          topLeft: { x: 0.1, y: 0.9 },
          topRight: { x: 0.4, y: 0.9 },
          bottomRight: { x: 0.4, y: 0.87 },
          bottomLeft: { x: 0.1, y: 0.87 },
        },
      ],
    },
  ]);

  expect((await scanReceipt('photos')).outcome).toBe('text');

  expect(requests()).toBe(0);
  expect(dataIn(phone.database)).toEqual(data);
  expect(temporaryFiles(phone)).toEqual(files);
  expect(holdsACopy()).toBe(false);
});

test('[LEDGER-553.2] deletes at launch what an earlier scan left', async () => {
  leaveACopy();

  await startOn(phone);

  await waitFor(() => expect(holdsACopy()).toBe(false));
});

test('[LEDGER-553.2] opens as usual when what a scan left cannot be deleted', async () => {
  const log = (['debug', 'info', 'log', 'warn', 'error'] as const).map(
    (level) => jest.spyOn(console, level),
  );
  leaveACopy();
  failAt('give back', 'Could not delete Soup 6.50.pdf');

  await startOn(phone, { url: '/' });

  await waitFor(() => expect(scanner.calls).toContain('give back'));
  expect(selectedTab()).toBe('Expenses');
  expect(alertsShown()).toEqual([]);
  // Nor does it say in the log what it could not delete (LEDGER-552.3).
  const logged = log.flatMap((level) => level.mock.calls).map(String);
  expect(logged.filter((line) => line.includes('Soup'))).toEqual([]);
});
