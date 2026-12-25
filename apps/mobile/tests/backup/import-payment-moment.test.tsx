import { Alert } from 'react-native';
import {
  CANNOT_USE_FILE,
  alertsShown,
  chooseFile,
  dataIn,
  edited,
  importFile,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  taylorsExport,
  writeSamsData,
  type Phone,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { A_PAYMENT, paymentsIn } from '../acceptance/payment-notifications-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';

// The moment of a recorded payment in an export file that was edited by hand. A payment's day
// is worked out from it, and one past every date would be in the data for good: nothing in the
// app could show or delete it.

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

jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

const FIRST = -8640000000000000;
const LAST = 8640000000000000;

let sams: Phone;

beforeEach(async () => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  sams = newPhone();
  await writeSamsData(sams);
});

afterEach(async () => {
  jest.restoreAllMocks();
  await removePhones();
});

/** Taylor's export file with one recorded payment, which came in at `moment`. */
const exportWithPaymentAt = async (moment: number) =>
  edited(
    (await taylorsExport()).file,
    `${A_PAYMENT}; UPDATE recorded_payments SET arrivedAt = ${moment}`,
  );

test.each([
  ['just before the first date', FIRST - 1],
  ['just after the last date', LAST + 1],
])(
  'refuses a file with a payment %s, and changes nothing',
  async (_, moment) => {
    const file = await exportWithPaymentAt(moment);
    await startOn(sams);
    const before = dataIn(sams.database);

    await chooseFile(file);

    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    expect(dataIn(sams.database)).toEqual(before);
    expect(alertsShown()).toHaveLength(1);
  },
);

test.each([
  ['first', FIRST],
  ['last', LAST],
])(
  'imports a payment at the %s moment that a date can have',
  async (_, moment) => {
    const file = await exportWithPaymentAt(moment);
    await startOn(sams);

    await importFile(file);

    expect(paymentsIn(sams.database).map(({ arrivedAt }) => arrivedAt)).toEqual(
      [moment],
    );
  },
);
