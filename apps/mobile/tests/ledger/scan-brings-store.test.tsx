import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act } from '@testing-library/react-native';
import type { MapCenter } from '../../src/ledger/map-search';
import {
  addCategory,
  chooseCategory,
  chooseDate,
  fillForm,
  formCategory,
  menuField,
  phoneDatabase,
  press,
  resetPhone,
  startExpenses,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  allowReads,
  holdStoreLookups,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  chooseGroup,
  startWithGroups,
} from '../acceptance/ledger-group-expense-app';
import {
  DELI,
  DELI_FILLED,
  GROCER,
  GROCER_FILLED,
  doScan,
  formShows,
  openNewExpenseAtRest,
  scanButton,
  scanEnds,
  setScanning,
} from '../acceptance/ledger-scan-app';
import {
  MILL_RD,
  QUAY_ST,
  groupHasCategory,
  named,
  phoneHas,
  storeShown,
  type Seeded,
} from '../acceptance/ledger-scan-store-app';
import {
  cancelStoreSheet,
  chooseStore,
  isStoreSheetOpen,
  mapSearches,
  openStoreSheet,
  resetMap,
  storeRow,
  storeRowValue,
  storeSearchField,
  storeSheet,
  typeInSearch,
  wait,
} from '../acceptance/ledger-store-app';
import {
  letAllGo,
  resetScanner,
  userChooses,
  type StandInPage,
} from '../acceptance/receipt-scanner-stand-in';
import { announcements } from '../acceptance/ledger-trash-app';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import type { Database } from '../../src/storage';

// What the user does while the category of a scanned store is looked up, and what they did before
// the scan filled in the form but reaches the app after it: cases that the acceptance tests leave
// open. On a phone that is busy a key or a tap can arrive late, from the form as it was drawn. The
// receipts are made up.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

jest.mock('../../src/ledger/map-search', () => ({
  searchMapPlaces: (text: string, center?: MapCenter) =>
    jest
      .requireActual<typeof import('../acceptance/ledger-store-app')>(
        '../acceptance/ledger-store-app',
      )
      .searchMapPlacesForTests(text, center),
}));

// Not virtual, as in the expense form's acceptance tests.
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

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'scan-brings-store-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  phoneDatabase(file);
  allowReads();
  allowWrites();
  resetPhone();
  resetScanner();
  resetMap();
  watchAlerts();
});

afterEach(async () => {
  allowReads();
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const DELI_ON_QUAY_ST = [QUAY_ST.name, QUAY_ST.address];
const AT_THE_DELI: Seeded = { store: QUAY_ST, category: 'Shopping' };
const AT_THE_GROCER: Seeded = { store: named('Elm Grocer') };
const STALL = 'Night market stall';

async function openFormAfter(...expenses: Seeded[]) {
  await startExpenses();
  await setScanning(true);
  await phoneHas(file, ...expenses);
  await openNewExpenseAtRest();
}

/** Scans the receipt, and does something while the category of its store is looked up. */
async function scanMeanwhile(
  scanned: StandInPage,
  meanwhile: () => Promise<unknown>,
) {
  const lookUps = holdStoreLookups();
  userChooses([scanned]);
  await scanButton().tap();
  await settle();
  await settle();
  expect(lookUps.held()).toBe(1);
  await meanwhile();
  await lookUps.release();
  await scanEnds();
}

/** What the form does with a tap or a key that it gets only now. */
async function arrives(late: () => void) {
  await act(async () => late());
  await settle();
}

const searchText = () => String(storeSearchField()!.props.value);
const searched = () => mapSearches().map(({ text }) => text);

// While the category is looked up

test('keeps the store and the date that the user chose while the category was looked up', async () => {
  await openFormAfter(AT_THE_DELI);

  await scanMeanwhile(DELI, async () => {
    await chooseStore(STALL);
    await chooseDate('2026-10-28');
  });

  expect(storeShown()).toEqual([STALL]);
  expect(formShows()).toEqual({ ...DELI_FILLED, date: '2026-10-28' });
  expect(formCategory()).toBe('Shopping');
});

test('leaves the Store sheet, and what is typed there, to the user when the scan ends', async () => {
  await openFormAfter(AT_THE_DELI);

  let late: (text: string) => void = () => undefined;
  await scanMeanwhile(DELI, async () => {
    await openStoreSheet();
    await typeInSearch('E');
    late = storeSearchField()!.props.onChangeText;
  });
  expect(searchText()).toBe('E');
  await arrives(() => late('El'));
  await wait(60_000);

  expect(searchText()).toBe('El');
  expect(searched()).toEqual(['El']);
  expect(formShows()).toEqual(DELI_FILLED);
  await cancelStoreSheet();
  expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
  await openStoreSheet();
  expect(searchText()).toBe('Harbour Deli');
});

// As the scan fills in the form

test('opens the search without the name, and searches for nothing, when it was chosen before the scan gave the name', async () => {
  await openFormAfter(AT_THE_DELI);
  // The menu of the form that was drawn before the scan ended.
  const { onPress } = storeRow()!.props.action!;

  await doScan([DELI]);
  await arrives(onPress);
  await wait(60_000);

  expect(isStoreSheetOpen()).toBe(true);
  expect(searchText()).toBe('');
  expect(searched()).toEqual([]);
});

test('opens the search without the name when it is chosen in the moment in which the scan ends', async () => {
  await openFormAfter(AT_THE_DELI);

  const lookUps = holdStoreLookups();
  userChooses([DELI]);
  await scanButton().tap();
  await settle();
  await settle();
  const { onPress } = storeRow()!.props.action!;
  await act(async () => {
    onPress();
    await lookUps.release();
  });
  await scanEnds();
  await wait(60_000);

  expect(formShows()).toEqual(DELI_FILLED);
  expect(searchText()).toBe('');
  expect(searched()).toEqual([]);
});

test('takes a row of the Store sheet that was tapped as the next receipt came, and keeps it', async () => {
  await openFormAfter(AT_THE_GROCER, AT_THE_DELI, { store: MILL_RD });
  await doScan([DELI]);
  let late: () => void = () => undefined;
  await scanMeanwhile(GROCER, async () => {
    await openStoreSheet();
    // Its rows are drawn once more as the scan ends, but list the same.
    const field = storeSearchField()!;
    expect(field.props.value).toBe('Harbour Deli');
    const pick = storeSheet().queryAll(
      ({ props }) =>
        props.accessibilityLabel === `Harbour Deli, ${MILL_RD.address}`,
    )[0];
    late = () => pick.props.onClick();
  });
  // Without the addresses, as the open sheet lists some.
  expect(storeRowValue()).toBe('Elm Grocer');

  await arrives(late);
  expect(isStoreSheetOpen()).toBe(false);
  expect(storeShown()).toEqual(['Harbour Deli', MILL_RD.address]);
  expect(formShows()).toEqual(GROCER_FILLED);

  await doScan([DELI]);
  expect(storeShown()).toEqual(['Harbour Deli', MILL_RD.address]);
});

test('leaves the next receipt’s store when the marked one of the first was tapped as it came', async () => {
  await openFormAfter(AT_THE_GROCER, AT_THE_DELI);
  await doScan([DELI]);
  const { onSelect, selected } = storeRow()!.props;

  await doScan([GROCER]);
  await arrives(() => onSelect(selected[0]));
  expect(storeShown()).toEqual(['Elm Grocer']);

  // Nor is it the user's now.
  await doScan([DELI]);
  expect(storeShown()).toEqual(DELI_ON_QUAY_ST);
});

test('takes another store, or none, that was tapped in the menu as the next receipt came', async () => {
  await openFormAfter(AT_THE_GROCER, { store: MILL_RD }, AT_THE_DELI);
  await doScan([DELI]);
  const { onSelect, options } = storeRow()!.props;
  const mill = options.find(({ detail }) => detail === MILL_RD.address)!.id;
  const none = options.find(({ name }) => name === 'No Store')!.id;

  await doScan([GROCER]);
  await arrives(() => onSelect(mill));
  expect(storeShown()).toEqual(['Harbour Deli', MILL_RD.address]);
  await arrives(() => onSelect(none));
  expect(storeShown()).toEqual(['None']);

  await doScan([GROCER]);
  expect(storeShown()).toEqual(['None']);
});

test('takes a category that was chosen as the scan ended, and keeps it', async () => {
  await openFormAfter(AT_THE_DELI);
  const { onSelect, options } = menuField('Category').props;
  const travel = options.find(({ name }) => name === 'Travel')!.id;

  await doScan([DELI]);
  expect(formCategory()).toBe('Shopping');
  await arrives(() => onSelect(travel));
  expect(formCategory()).toBe('Travel');

  await doScan([DELI]);
  expect(formCategory()).toBe('Travel');
});

// Other spaces and receipts

test('gives a second receipt its own category when the first one’s is still looked up in another space', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await phoneHas(
    file,
    { ...AT_THE_DELI, category: 'Travel', group: 'Brisbane' },
    { ...AT_THE_GROCER, category: 'Shopping', group: 'Brisbane' },
  );
  await openNewExpenseAtRest();
  await doScan([DELI]);

  const first = holdStoreLookups();
  await chooseGroup('Brisbane');
  await settle();
  expect(first.held()).toBe(1);
  const second = holdStoreLookups();
  userChooses([GROCER]);
  await scanButton().tap();
  await settle();
  await settle();
  expect(second.held()).toBe(1);
  await second.release();
  await scanEnds();
  await first.release();
  await settle();

  expect(formShows()).toEqual(GROCER_FILLED);
  expect(formCategory()).toBe('Shopping');
});

test('keeps the category that the user chose while the store’s was looked up in another space', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await phoneHas(file, { ...AT_THE_DELI, group: 'Brisbane' });
  await openNewExpenseAtRest();
  await doScan([DELI]);

  const lookUps = holdStoreLookups();
  await chooseGroup('Brisbane');
  await settle();
  expect(lookUps.held()).toBe(1);
  await chooseCategory('Travel');
  await lookUps.release();
  await settle();

  expect(formCategory()).toBe('Travel');
});

test('gives the store’s category in a group that a sync brought it to after the form was opened', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await openNewExpenseAtRest();
  await doScan([DELI]);
  // As a sync brings them.
  await groupHasCategory(file, 'Brisbane', 'Flights');
  await phoneHas(file, {
    ...AT_THE_DELI,
    category: 'Flights',
    group: 'Brisbane',
  });

  await chooseGroup('Brisbane');
  await settle();
  expect(formCategory()).toBe('Flights');

  await fillForm({ title: 'Lunch' });
  expect(formCategory()).toBe('Flights');
});

// No scan here: in the test above, the look-up of the store's category would put a wrong one right.
test('keeps the chosen category in a group that a sync gave one of that name after the form was opened', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addCategory('Flights');
  await openNewExpenseAtRest();
  await chooseCategory('Flights');
  // As a sync brings it.
  await groupHasCategory(file, 'Brisbane', 'Flights');

  await chooseGroup('Brisbane');
  await settle();

  expect(formCategory()).toBe('Flights');
});

test('changes nothing, and says nothing, when Add is tapped as the store’s category is found', async () => {
  await openFormAfter(AT_THE_DELI);
  await fillForm({ title: 'Coffee run', amount: '8.75' });

  const lookUps = holdStoreLookups();
  userChooses([DELI]);
  await scanButton().tap();
  await settle();
  await settle();
  const said = announcements().length;
  await act(async () => {
    const adding = press('Add');
    await lookUps.release();
    await adding;
  });
  await settle();

  expect(announcements().slice(said)).not.toContainEqual(
    expect.stringContaining('Category set to'),
  );
});

test('lets the title decide when the store’s category came to the phone after the form was opened', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await openNewExpenseAtRest();
  await chooseGroup('Brisbane');
  await fillForm({ title: 'Netflix' });
  // As a sync brings them.
  await groupHasCategory(file, 'Brisbane', 'Flights');
  await phoneHas(file, {
    ...AT_THE_DELI,
    category: 'Flights',
    group: 'Brisbane',
  });

  await doScan([DELI]);

  expect(formCategory()).toBe('Entertainment');
});
