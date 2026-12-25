import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { act } from '@testing-library/react-native';
import { deleteCategory } from '../../src/categories/repository';
import { addGroupMember } from '../../src/groups';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { textsOn } from '../acceptance/group-details-app';
import {
  addExpense,
  amountField,
  dateField,
  expectFormClosed,
  fillForm,
  formButton,
  menuField,
  noteField,
  openEditExpense,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  startExpenses,
  storedExpenses,
  titleField,
  watchAlerts,
} from '../acceptance/ledger-expense-app';
import {
  allowReads,
  holdReads,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  addNewCategoryFromForm,
  categoryIn,
  chooseGroup,
  choosePayer,
  chooseWay,
  closeCategorySheet,
  isSplitOn,
  memberIds,
  openCategorySheet,
  rowValue,
  setSplit,
  splitRows,
  startWithGroups,
  storedGroup,
} from '../acceptance/ledger-group-expense-app';
import {
  DELI,
  DELI_FILLED,
  GROCER,
  GROCER_FILLED,
  doScan,
  formShows,
  openNewExpenseAtRest,
  receipt,
  setScanning,
} from '../acceptance/ledger-scan-app';
import {
  QUAY_ST,
  groupHasCategory,
  phoneHas,
} from '../acceptance/ledger-scan-store-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';

// On the expense form what the user did last counts, also when the answer to something they did
// before arrives after it: the read of a group they chose, or a key that they pressed in a field
// whose text a scan has replaced since. A read can take long on a slow phone, and a key can arrive
// late on a busy one. The receipts are made up.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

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

const READ_ERROR = [
  'Unable to Load Local Data',
  'Your data was not changed.',
  'Try Again',
];
const DINNER = { title: 'Dinner', amount: '100.01' };

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;
const held: ReturnType<typeof holdReads>[] = [];

/** Holds the reads that start from now on; those held before wait for their own release. */
function hold() {
  const reads = holdReads();
  held.push(reads);
  return reads;
}

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'form-late-answers-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  phoneDatabase(file);
  allowReads();
  allowWrites();
  resetPhone();
  resetScanner();
  alerts = watchAlerts();
});

afterEach(async () => {
  allowReads();
  for (const reads of held.splice(0)) await reads.release();
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Adds a member to the group in the phone's database, as a sync does. */
async function joins(group: string, name: string) {
  const { id } = await storedGroup(file, group);
  const database = openNodeDatabase(file);
  try {
    await addGroupMember(database, id, name);
  } finally {
    await database.close();
  }
}

/** Takes the group's category out of the phone's database, as a sync does. */
async function groupLosesCategory(group: string, name: string) {
  const { id: spaceId } = await storedGroup(file, group);
  const { id } = await categoryIn(file, spaceId, name);
  const database = openNodeDatabase(file);
  try {
    await deleteCategory(database, id, spaceId);
  } finally {
    await database.close();
  }
}

/** Takes you out of the group in the phone's database, as a sync does. */
async function youLeave(group: string) {
  const { id } = await storedGroup(file, group);
  const database = openNodeDatabase(file);
  try {
    await database.transaction((transaction) =>
      transaction.run(
        'UPDATE group_members SET removed = 1 WHERE groupId = ? AND userId IS NOT NULL',
        [id],
      ),
    );
  } finally {
    await database.close();
  }
}

async function onlyExpense() {
  const expenses = await storedExpenses();
  expect(expenses).toHaveLength(1);
  return expenses[0];
}

// A group that is still being read

test('saves into the group chosen just before Add, with the payer, the people and the category it has by then', async () => {
  await startWithGroups({ Brisbane: ['Casey'], Tokyo: ['Blake'] });
  await groupHasCategory(file, 'Brisbane', 'Flights');
  await openNewExpense();
  await chooseGroup('Brisbane');
  await choosePayer('Casey');
  await fillForm({ ...DINNER, category: 'Flights' });
  // Since the form read Tokyo.
  await groupHasCategory(file, 'Tokyo', 'Flights');
  await joins('Tokyo', 'Dana');

  const reads = hold();
  await chooseGroup('Tokyo');
  const add = formButton('Add');
  const { onSelect, selected } = menuField('Group').props;
  await add.press();
  await add.press();
  // Brisbane, chosen in a list that was still open.
  await act(async () => onSelect(selected[0]));
  await settle();

  // As while it saves.
  expect(formButton('Add').disabled).toBe(true);
  expect(titleField().props.editable).toBe(false);
  expect(await storedExpenses()).toEqual([]);

  await reads.release();
  await expectFormClosed();
  const { id: spaceId } = await storedGroup(file, 'Tokyo');
  const ids = await memberIds(file, 'Tokyo');
  expect(await onlyExpense()).toMatchObject({
    title: 'Dinner',
    spaceId,
    category: await categoryIn(file, spaceId, 'Flights'),
    payments: [{ participant: ids.Taylor, amountMinor: 10001 }],
    shares: [
      { participant: ids.Taylor, amountMinor: 3334 },
      { participant: ids.Blake, amountMinor: 3334 },
      { participant: ids.Dana, amountMinor: 3333 },
    ],
  });
  expect(alerts.shown()).toEqual([]);
});

test('lets only the title and the amount hold Add back while the first group is read', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await openNewExpense();
  await setSplit(true);
  await fillForm({ title: 'Dinner' });

  const reads = hold();
  await chooseGroup('Brisbane');
  expect(formButton('Add').disabled).toBe(true);
  await fillForm({ amount: '100.01' });
  expect(formButton('Add').disabled).toBe(false);
  await press('Add');
  await reads.release();

  await expectFormClosed();
  const ids = await memberIds(file, 'Brisbane');
  expect((await onlyExpense()).shares).toEqual([
    { participant: ids.Taylor, amountMinor: 5001 },
    { participant: ids.Casey, amountMinor: 5000 },
  ]);
});

test('saves nothing and shows the read error when the chosen group cannot be read', async () => {
  await startWithGroups({ Brisbane: ['Casey'], Tokyo: ['Blake'] });
  await openNewExpense();
  await chooseGroup('Brisbane');
  // Nobody has a percentage yet, which Tokyo's split does not wait for.
  await chooseWay('By percentage');
  await fillForm(DINNER);
  expect(formButton('Add').disabled).toBe(true);

  const reads = hold();
  await chooseGroup('Tokyo');
  expect(formButton('Add').disabled).toBe(false);
  await press('Add');
  await reads.fail();
  await settle();

  expect(textsOn('New Expense')).toEqual(READ_ERROR);
  expect(await storedExpenses()).toEqual([]);
  expect(alerts.shown()).toEqual([]);
});

test('saves nothing, and says nothing, when the group that Add waited for no longer has you', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await openNewExpense();
  await fillForm(DINNER);
  await youLeave('Brisbane');

  const reads = hold();
  await chooseGroup('Brisbane');
  expect(formButton('Add').disabled).toBe(false);
  await press('Add');
  await reads.release();
  await settle();

  expect(rowValue('Group')).toBe('Brisbane');
  expect(formButton('Add').disabled).toBe(true);
  expect(await storedExpenses()).toEqual([]);
  expect(alerts.shown()).toEqual([]);
});

// A link can open a screen over the form, which reads again as it is covered and as it comes back.
test('saves into the chosen group when its read fails after later ones have begun', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await openNewExpense();
  await fillForm(DINNER);

  const first = hold();
  await chooseGroup('Brisbane');
  await press('Add');
  const later = hold();
  await openCategorySheet();
  await closeCategorySheet();
  await first.fail();
  await settle();
  expect(await storedExpenses()).toEqual([]);
  await later.release();

  await expectFormClosed();
  expect((await onlyExpense()).spaceId).toBe(
    (await storedGroup(file, 'Brisbane')).id,
  );
});

test('saves when the read that Add waits for fails after later ones have begun', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm(DINNER);
  await openCategorySheet();

  const first = hold();
  await closeCategorySheet();
  await press('Add');
  const later = hold();
  await openCategorySheet();
  await closeCategorySheet();
  await first.fail();
  await later.release();

  await expectFormClosed();
  expect((await onlyExpense()).title).toBe('Dinner');
});

test.each([[[]], [['Brisbane']]])(
  'leaves no group behind the switch that was turned off while one was read, after %j',
  async (before: string[]) => {
    await startWithGroups({ Brisbane: ['Casey'], Tokyo: ['Blake'] });
    await openNewExpense();
    for (const group of before) await chooseGroup(group);
    await fillForm(DINNER);

    const reads = hold();
    await chooseGroup('Tokyo');
    await setSplit(false);
    await reads.release();
    await settle();

    expect(isSplitOn()).toBe(false);
    await setSplit(true);
    expect(splitRows()).toEqual(['Group, not selected']);
    expect(formButton('Add').disabled).toBe(true);
  },
);

test('saves a personal expense when the switch was turned off while a group was read', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await openNewExpense();
  await fillForm({ ...DINNER, category: 'Travel' });

  const reads = hold();
  await chooseGroup('Brisbane');
  await setSplit(false);
  await reads.release();
  await settle();
  await press('Add');

  await expectFormClosed();
  const { spaceId, category } = await onlyExpense();
  expect(spaceId).not.toBe((await storedGroup(file, 'Brisbane')).id);
  expect(category).toEqual(await categoryIn(file, spaceId, 'Travel'));
});

test.each([
  ['first', [0, 1]],
  ['last', [1, 0]],
])(
  'takes the group chosen last when the read of the one before ends %s',
  async (_, order) => {
    await startWithGroups({ Brisbane: ['Casey'], Tokyo: ['Blake'] });
    await openNewExpense();
    await fillForm(DINNER);

    const brisbane = hold();
    await chooseGroup('Brisbane');
    const tokyo = hold();
    await chooseGroup('Tokyo');
    const shown: string[] = [];
    for (const index of order) {
      await [brisbane, tokyo][index].release();
      await settle();
      shown.push(rowValue('Group'));
    }

    expect(shown).not.toContain('Brisbane');
    expect(shown.at(-1)).toBe('Tokyo');
    await press('Add');
    await expectFormClosed();
    expect((await onlyExpense()).spaceId).toBe(
      (await storedGroup(file, 'Tokyo')).id,
    );
  },
);

test('keeps the group that is on the form, and its payer, when it is chosen again while another is read', async () => {
  await startWithGroups({ Brisbane: ['Casey'], Tokyo: ['Blake'] });
  await openNewExpense();
  await chooseGroup('Brisbane');
  await choosePayer('Casey');
  await chooseWay('By percentage');
  await fillForm(DINNER);

  const tokyo = hold();
  await chooseGroup('Tokyo');
  const brisbane = hold();
  await chooseGroup('Brisbane');
  // Brisbane's own split holds Add back again: nobody has a percentage yet.
  expect(formButton('Add').disabled).toBe(true);
  await brisbane.release();
  await tokyo.release();
  await settle();

  expect(rowValue('Group')).toBe('Brisbane');
  expect(rowValue('Paid by')).toBe('Casey');
  expect(rowValue('Split')).toBe('By percentage');
  await chooseWay('Equally');
  await press('Add');
  await expectFormClosed();
  expect((await onlyExpense()).payments).toEqual([
    {
      participant: (await memberIds(file, 'Brisbane')).Casey,
      amountMinor: 10001,
    },
  ]);
});

test('Edit Expense saves a personal expense into the group chosen just before Save', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addExpense();
  const { id } = await onlyExpense();
  await openEditExpense(id);
  await setSplit(true);
  expect(formButton('Save').disabled).toBe(true);

  const reads = hold();
  await chooseGroup('Brisbane');
  await press('Save');
  await reads.release();

  await expectFormClosed();
  const ids = await memberIds(file, 'Brisbane');
  expect(await onlyExpense()).toMatchObject({
    id,
    spaceId: (await storedGroup(file, 'Brisbane')).id,
    shares: [
      { participant: ids.Taylor, amountMinor: 438 },
      { participant: ids.Casey, amountMinor: 437 },
    ],
  });
});

test('saves the category that the scanned store has in the group chosen just before Add', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await setScanning(true);
  await phoneHas(
    file,
    { store: QUAY_ST, category: 'Travel', group: 'Brisbane' },
    { store: QUAY_ST, category: 'Shopping' },
  );
  await openNewExpenseAtRest();
  await doScan([DELI]);

  const reads = hold();
  await chooseGroup('Brisbane');
  await press('Add');
  await reads.release();

  await expectFormClosed();
  const saved = (await storedExpenses()).find(
    ({ title }) => title === 'Harbour Deli',
  );
  const { id } = await storedGroup(file, 'Brisbane');
  expect(saved?.category).toEqual(await categoryIn(file, id, 'Travel'));
});

test("saves the title's category in the group chosen last, also when a sync has brought it since", async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await groupLosesCategory('Brisbane', 'Shopping');
  await openNewExpense();
  await fillForm({ title: 'IKEA', amount: '100.01' });
  await setSplit(true);
  await groupHasCategory(file, 'Brisbane', 'Shopping');
  await chooseGroup('Brisbane');
  await press('Add');

  await expectFormClosed();
  const { id } = await storedGroup(file, 'Brisbane');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, id, 'Shopping'),
  );
});

test('keeps the category that was added while the group was read, when the group has it too', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await groupHasCategory(file, 'Brisbane', 'Flights');
  await openNewExpense();
  await fillForm(DINNER);

  const reads = hold();
  await chooseGroup('Brisbane');
  allowReads();
  await addNewCategoryFromForm('Flights');
  await settle();
  await reads.release();
  await settle();
  await press('Add');

  await expectFormClosed();
  const { id } = await storedGroup(file, 'Brisbane');
  expect((await onlyExpense()).category).toEqual(
    await categoryIn(file, id, 'Flights'),
  );
});

// A key that arrives after the next receipt

type Field = ReturnType<typeof titleField>;

/** A key that was pressed in `field` as it was then, and arrives only now, with its text. */
async function typeLate(field: Pick<Field, 'props'>, text: string) {
  await act(async () => field.props.onChangeText(text));
  await settle();
}

async function openToScan() {
  await startExpenses();
  await setScanning(true);
  await openNewExpenseAtRest();
}

test('takes no key that was pressed in the title or the amount before a scan replaced its text', async () => {
  await openToScan();
  const noStore = receipt({ date: '20/10/2026', total: '23.00' });
  for (const [scanned, filled] of [
    [DELI, DELI_FILLED],
    [GROCER, GROCER_FILLED],
    // The title goes back to none.
    [noStore, { ...GROCER_FILLED, title: '' }],
    // Nothing of the late keys is the user's.
    [DELI, DELI_FILLED],
  ] as const) {
    const before = formShows();
    const [title, amount, note] = [titleField(), amountField(), noteField()];

    await doScan([scanned]);
    await typeLate(title, `${before.title}s`);
    await typeLate(amount, `${before.amount}5`);

    expect(formShows()).toEqual(filled);
    // New fields, for the old one would hand its late key to the form as it is now. Compared here:
    // Jest cannot write a field into its report.
    expect(titleField() === title).toBe(false);
    expect(amountField() === amount).toBe(false);
    expect(noteField() === note).toBe(true);
  }
});

test('takes a late key in a field that the scan left alone, and leaves the cursor in it', async () => {
  await openToScan();
  await fillForm({ title: 'Lunc', note: 'with Case' });
  const [title, amount, note] = [titleField(), amountField(), noteField()];
  const [titleThen, noteThen] = [{ ...title.props }, { ...note.props }];

  await doScan([DELI]);
  expect(titleField() === title).toBe(true);
  expect(noteField() === note).toBe(true);
  // The amount, which the scan did replace, has a count of its own.
  expect(amountField() === amount).toBe(false);
  await typeLate({ props: titleThen }, 'Lunch');
  await typeLate({ props: noteThen }, 'with Casey');

  expect(formShows()).toEqual({ ...DELI_FILLED, title: 'Lunch' });
  expect(noteField().props.value).toBe('with Casey');
});

test('keeps what is typed after the second receipt, also the text that it gave', async () => {
  await openToScan();
  await doScan([DELI]);
  await doScan([GROCER]);

  await fillForm({ title: 'Elm Grocer', amount: '23.00' });
  await doScan([DELI]);

  expect(formShows()).toEqual({ ...GROCER_FILLED, date: DELI_FILLED.date });
});

// A date says by itself what was chosen, unlike a key, which brings the whole old text.
test('takes a date that was chosen as the next receipt came, and keeps it', async () => {
  await openToScan();
  await doScan([DELI]);
  const { onChange } = dateField();

  await doScan([GROCER]);
  await act(async () => onChange('2026-10-28'));
  expect(formShows()).toEqual({ ...GROCER_FILLED, date: '2026-10-28' });

  await doScan([DELI]);
  expect(formShows()).toEqual({ ...DELI_FILLED, date: '2026-10-28' });
});
