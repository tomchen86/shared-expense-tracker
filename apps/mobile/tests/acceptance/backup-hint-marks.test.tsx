import { Alert } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  close,
  exportFrom,
  importFile,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  writeData,
  type Phone,
} from './backup-app';
import {
  ALL_HINTS,
  BY_ITSELF,
  DEVICE,
  HOLD_HINTS_ONLY,
  NOTHING,
  NO_HINTS,
  asOf,
  becomes,
  contentFrom,
  groupsExportedBy,
  hintsThatShow,
  othersThan,
  phoneThatSaw,
  phoneWithARowInEachTable,
  type OlderVersion,
  type StillShow,
} from './hint-marks-app';
import { resetPhone } from './ledger-expense-app';
import {
  NO_DELETED,
  deleteByAction,
  openTrash,
  pressEmptyTrash,
  trashLines,
} from './ledger-trash-app';
import { letAllGo, resetScanner } from './receipt-scanner-stand-in';
import {
  FIRST_EXPENSE_HINT,
  FIRST_SCAN_HINT,
  INVITE_HINT,
  PLUS_HINT,
  SCAN_HINT,
  comesToRest,
  hints,
} from './scan-hint-app';
import { addSecureStoreEntry, removeWorld, resetWorld } from './sharing-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { resetTips } from './tip-stand-in';

// Runs on iOS. Which of the hints have shown (LEDGER-672.2), and everything else in the data, when the
// app opens the data of an older version or imports its file (BACKUP-132.1), and after an import of a
// file of this version. A move does the same: see sharing-transfer-hint-marks.test.tsx. That it is
// saved as soon as a hint shows is tested in ledger-first-hints.test.tsx.

// Each of these tests starts the app up to eight times. Alone one takes about two seconds, but on a busy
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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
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
  await removeWorld();
});

/**
 * Every state that data of an older version can have, and which hints show there from then on. Who has
 * seen that the scan button can be held is not told what scanning does (LEDGER-772.1).
 */
const OLDER: [OlderVersion, string[], StillShow][] = [
  [
    HOLD_HINTS_ONLY,
    [],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
  [
    HOLD_HINTS_ONLY,
    [PLUS_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
  [
    HOLD_HINTS_ONLY,
    [SCAN_HINT],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [],
    },
  ],
  [
    HOLD_HINTS_ONLY,
    [PLUS_HINT, SCAN_HINT],
    { expenses: [FIRST_EXPENSE_HINT], osaka: [INVITE_HINT], newExpense: [] },
  ],
  [
    NO_HINTS,
    [],
    {
      expenses: [FIRST_EXPENSE_HINT, PLUS_HINT],
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    },
  ],
];

/** Closes the app, opens it again, and expects no hint anywhere. */
async function expectNoneAfterARelaunch(
  app: { unmount: () => Promise<void> },
  phone: Phone,
) {
  await close(app);
  await startOn(phone, { url: '/' });
  expect(await hintsThatShow()).toEqual(NOTHING);
}

// The app is updated

test.each(OLDER)(
  '[BACKUP-132.1] [LEDGER-672.2] after an update from a version with %s, of which %j had shown, shows each other hint once',
  async (version, seen, still) => {
    const phone = await phoneThatSaw();
    await becomes(phone, version, seen);

    const app = await startOn(phone, { url: '/' });
    expect(await hintsThatShow()).toEqual(still);

    await expectNoneAfterARelaunch(app, phone);
  },
);

test.each<[OlderVersion, string[], string[]]>([
  [HOLD_HINTS_ONLY, [PLUS_HINT], []],
  [NO_HINTS, [], [PLUS_HINT]],
])(
  '[BACKUP-132.1] an update from a version with %s leaves everything else in the data as it is',
  async (version, seen, expenses) => {
    const phone = await phoneWithARowInEachTable();
    await becomes(phone, version, seen);
    const before = contentFrom(version, phone.database);
    const empty = Object.keys(before).filter((name) => !before[name].length);
    expect(empty).toEqual([]);

    const app = await startOn(phone, { url: '/' });
    await close(app);
    expect(contentFrom(version, phone.database)).toEqual(before);

    await startOn(phone, { url: '/' });
    expect(await hintsThatShow()).toEqual({
      expenses,
      osaka: [INVITE_HINT],
      newExpense: [FIRST_SCAN_HINT, SCAN_HINT],
    });
  },
);

test('[BACKUP-132.1] [LEDGER-770.1] an update of data with an expense leaves the hint to add the first one for when the user has deleted it for good', async () => {
  const phone = newPhone();
  await writeData(phone, {
    expenses: [{ title: 'Coffee run', amount: '8.75', date: '2026-11-18' }],
    firstHints: true,
  });
  await becomes(phone, NO_HINTS);
  await startOn(phone, { url: '/' });
  await comesToRest();
  expect(hints()).toEqual([]);

  await deleteByAction('Coffee run');
  await openTrash();
  await pressEmptyTrash();
  await pressAlertButton('Empty Trash');
  await waitFor(() => expect(trashLines()).toEqual([NO_DELETED]));
  await tapTab('Expenses');
  await comesToRest();

  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
});

// A file of an older version

test.each(
  OLDER.flatMap(([version, seen, still]) =>
    [ALL_HINTS, []].map(
      (shown) => [version, seen, shown.length, shown, still] as const,
    ),
  ),
)(
  '[BACKUP-132.1] [LEDGER-672.2] after an import of a file from a version with %s, of which %j had shown, on a phone that has shown %i, shows each other hint once',
  async (version, seen, _, shown, still) => {
    const file = await groupsExportedBy(version, seen);
    const phone = await phoneThatSaw(...shown);
    const app = await startOn(phone);

    await importFile(file);
    expect(await hintsThatShow()).toEqual(still);

    await expectNoneAfterARelaunch(app, phone);
  },
);

test.each<[OlderVersion, string[]]>([
  [HOLD_HINTS_ONLY, [PLUS_HINT]],
  [NO_HINTS, []],
])(
  '[BACKUP-132.1] an import of a file from a version with %s leaves everything else in it as it is',
  async (version, seen) => {
    const { file } = await exportFrom(await phoneWithARowInEachTable());
    const older = await asOf(version, file, seen);
    const phone = await phoneThatSaw(...ALL_HINTS);
    // The phone that the file is from: it can still sync Brisbane (BACKUP-29.2).
    addSecureStoreEntry(`device-seed.${DEVICE}`, '1f'.repeat(32));
    await startOn(phone);

    await importFile(older);

    expect(contentFrom(version, phone.database)).toEqual(
      contentFrom(version, older),
    );
  },
);

// This version's file

test.each(BY_ITSELF)(
  '[LEDGER-672.2] a file in which only %j has shown decides on a phone that has shown all the others',
  async (seen, still) => {
    const { file } = await exportFrom(await phoneThatSaw(...seen));
    const phone = await phoneThatSaw(...othersThan(seen));
    const app = await startOn(phone);

    await importFile(file);
    expect(await hintsThatShow()).toEqual(still);

    await expectNoneAfterARelaunch(app, phone);
  },
);
