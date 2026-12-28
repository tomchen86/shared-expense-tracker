import { newPhone, removePhones, resetPhones } from './backup-app';
import { resetPhone } from './ledger-expense-app';
import {
  recordingSwitchIs,
  resetNotifications,
} from './payment-notifications-app';
import { resetScanner } from './receipt-scanner-stand-in';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';
import { launch, onThePage, pageWith, resetWelcome } from './shell-welcome-app';

// Runs on iOS, on an iPhone with iOS 27, in a build that names no shortcuts for recording payments, and
// so has no row for them in Settings (SHELL-120.2). A file of its own, since an app may read once which
// shortcuts its build names. The rest of the welcome page is in shell-welcome.test.tsx.

jest.mock('../../src/ledger/recording-shortcuts', () => ({
  RECORDING_SHORTCUTS: null,
}));

jest.mock(
  '../../src/shell/welcome-mark',
  () =>
    jest.requireActual<typeof import('./shell-welcome-app')>(
      './shell-welcome-app',
    ).welcomeMark,
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./shell-welcome-app')>(
        './shell-welcome-app',
      )
      .openPhoneDatabase(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

beforeEach(() => {
  resetPhones();
  resetPhone();
  resetScanner();
  resetNotifications();
  recordingSwitchIs('untouched');
  resetWelcome();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

test('[SHELL-142.1] leaves out recording payments in a build that names no shortcuts, though the iPhone can record them', async () => {
  await launch(newPhone());
  expect(onThePage()).toEqual(pageWith(['add', 'share', 'scan']));
});
