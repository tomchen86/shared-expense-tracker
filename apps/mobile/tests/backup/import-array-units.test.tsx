import { Alert } from 'react-native';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  dataIn,
  newPhone,
  nextAlert,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from '../acceptance/backup-app';
import { rewriteStored } from '../acceptance/backup-stored-json-app';
import {
  T,
  UNSENT_EVENT,
  taylorsFile,
} from '../acceptance/backup-stored-json-file-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { mistakes, removeWorld, resetWorld } from '../acceptance/sharing-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';

// An event waiting to upload whose content writes its units as a JSON array: the phone reads
// the array's elements as units, so the import checks the versions they are based on as it
// does those of units written as an object.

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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
  { virtual: true },
);

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  const wrong = mistakes();
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const YEAR = 365 * 24 * 60 * 60_000;
const BRUNCHS_BASE = { ms: T, counter: 14, device: 'phone-a' };

/** `file` with the event's units written as an array, the money unit based on `base`. */
function arrayUnits(file: string, base: unknown) {
  rewriteStored(file, UNSENT_EVENT, [], (text) => {
    const event = JSON.parse(text) as {
      units: Record<string, { base?: unknown }>;
    };
    expect(event.units.money.base).toEqual(BRUNCHS_BASE);
    event.units.money.base = base;
    return JSON.stringify({ ...event, units: Object.values(event.units) });
  });
  return file;
}

async function pick(file: string) {
  await writeData(phone, { name: 'Sam' }, async () => undefined);
  await startOn(phone, { now: new Date(T).toISOString() });
  jest.spyOn(Date, 'now').mockReturnValue(T);
  const before = dataIn(phone.database);
  await chooseFile(file);
  return before;
}

test.each<[string, unknown]>([
  ['the text soon', 'soon'],
  ['a stamp a year ahead', { ...BRUNCHS_BASE, ms: T + YEAR }],
])(
  'says the file cannot be used when a unit of the array is based on %s',
  async (_what, base) => {
    const before = await pick(arrayUnits(await taylorsFile(), base));
    expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
    await settle();
    expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
    expect(dataIn(phone.database)).toEqual(before);
  },
);

test('asks to replace when the array’s units are based on the version the app wrote', async () => {
  await pick(arrayUnits(await taylorsFile(), BRUNCHS_BASE));
  expect((await nextAlert(1))[0]).toBe(REPLACE);
});
