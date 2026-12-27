import { Alert } from 'react-native';
import {
  close,
  exportFrom,
  importFile,
  removePhones,
  resetPhones,
  startOn,
} from './backup-app';
import {
  BY_ITSELF,
  NOTHING,
  deletesExpenses,
  hintsThatShow,
  othersThan,
  phoneThatSaw,
} from './hint-marks-app';
import { resetPhone } from './ledger-expense-app';
import { letAllGo, resetScanner } from './receipt-scanner-stand-in';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { resetTips } from './tip-stand-in';

// Runs on iOS. Which of the hints have shown after an import (LEDGER-672.3). A move does the same: see
// sharing-transfer-hint-marks.test.tsx. That it is saved as soon as a hint shows is tested in
// ledger-first-hints.test.tsx, and a file from before the hints in ledger-scan-hints.test.tsx.

// Each of these tests starts the app up to nine times. Alone one takes about two seconds, but on a busy
// machine one has passed the usual limit of 15, and the tests after it then fail too.
jest.setTimeout(60_000);

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('./tip-stand-in'),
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

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetScanner();
  resetTips();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

test.each(BY_ITSELF)(
  '[LEDGER-672.3] a file in which only %j has shown decides on a phone that has shown all the others',
  async (seen, still) => {
    const { file } = await exportFrom(await phoneThatSaw(...seen));
    const phone = await phoneThatSaw(...othersThan(seen));
    const app = await startOn(phone);

    await importFile(file);
    expect(await hintsThatShow()).toEqual(still);

    await close(app);
    await deletesExpenses(phone);
    await startOn(phone, { url: '/' });
    expect(await hintsThatShow()).toEqual(NOTHING);
  },
);
