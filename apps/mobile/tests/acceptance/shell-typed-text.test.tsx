import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { ActionSheetIOS } from 'react-native';
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import type { MapPlace } from '../../src/ledger/map-search';
import type { Database } from '../../src/storage';
import {
  barAction,
  expectClosed,
  expectOpen,
  groupNameField,
  memberField,
  memberNameField,
  membersShown,
  openGroup,
  openMemberField,
  openRenameGroup,
  openRenameMember,
  openWithMembers,
  pressOnBar,
  pressReturn as pressReturnIn,
  storedMemberNames,
} from './group-details-app';
import {
  createGroup,
  expectNewGroupClosed,
  expectNewGroupOpen,
  nameField as newGroupNameField,
  press as pressInNewGroup,
  pressAddGroup,
  saveName,
  storedGroups,
  typeName as typeGroupName,
} from './groups-app';
import {
  amountField,
  expectFormClosed,
  fillForm,
  formButton,
  noteField,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  startExpenses,
  storedExpenses,
  titleField,
  watchAlerts,
} from './ledger-expense-app';
import {
  addItem,
  chooseGroup,
  chooseWay,
  fillItem,
  itemNameField,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  expectStoreSheetClosed,
  mapFinds,
  openStoreSheet,
  pressDone,
  pressStoreChoice,
  resetMap,
  storeChoices,
  storeRowValue,
  storeSearchField,
  typeInSearch,
} from './ledger-store-app';
import { allowWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';

// What the app does with a control character or an unpaired surrogate that is typed or
// pasted into a text field whose text it saves as a name, a title or a note (issue #372):
// it takes the character out of the field at once, so that what the field shows, what the
// form judges and what is saved never hold one. A note keeps a line feed and a tab. No
// phone applies an event whose text holds such a character (SYNC-468.1), and on iOS a text
// is stored only up to its first NUL.
//
// Runs on iOS, as ledger-store.test.tsx does: on a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, with a map that finds only
// what a test says. A paste reaches a field as one change of its whole text, which is
// what `fireEvent.changeText` reports. The join form's name field is in
// sharing-typed-text.test.tsx.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('./map-stand-in'),
);

// Not virtual, as in ledger-expense-form.test.tsx.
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

jest.mock('expo-haptics', () => ({
  ImpactFeedbackStyle: {
    Light: 'light',
    Medium: 'medium',
    Heavy: 'heavy',
    Soft: 'soft',
    Rigid: 'rigid',
  },
  NotificationFeedbackType: {
    Success: 'success',
    Warning: 'warning',
    Error: 'error',
  },
  impactAsync: jest.fn(async () => undefined),
  notificationAsync: jest.fn(async () => undefined),
  selectionAsync: jest.fn(async () => undefined),
}));

let directory: string;
let file: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'typed-text-'));
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetMap();
  watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const NUL = '\u0000';
const TAB = '\t';
const LINE_FEED = '\n';
const CARRIAGE_RETURN = '\r';
const ESCAPE = '\u001b';
const DEL = '\u007f';
const NEXT_LINE = '\u0085';
const LINE_SEPARATOR = '\u2028';
/** The first half of an emoji with no second half after it. */
const UNPAIRED = '\ud83d';
/** The second half of a pair with no first half before it. */
const UNPAIRED_LOW = '\udc00';
const NOODLES = '\u{1F35C}';
/** Three people joined with U+200D into one emoji. */
const FAMILY = '\u{1F468}\u200d\u{1F469}\u200d\u{1F467}';

/** The rows a query finds in the phone database file, read without the app. */
function rowsOf(sql: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all();
  } finally {
    database.close();
  }
}

/** What a text field shows: its text as the app gave it, every character of it. */
const shownIn = (field: { props: { value?: string } }) => field.props.value;

/** Starts the app with Taylor saved as your name, on the Groups root. */
async function startOnGroups() {
  const app = await startExpenses();
  await saveName('Taylor');
  return app;
}

/** Starts the app with Brisbane, and opens Brisbane's Members with `members` added in order. */
async function startInMembers(members: string[] = []) {
  await startOnGroups();
  await createGroup('Brisbane');
  await openWithMembers('Brisbane', members);
}

// The expense form

test('[SHELL-76.1] takes NUL, a line feed, a tab, a carriage return, DEL and U+0085 out of a pasted title, and saves the title without them', async () => {
  await startExpenses();
  await openNewExpense();

  await fireEvent.changeText(
    titleField(),
    `Din${NUL}ner${LINE_FEED}${TAB}${CARRIAGE_RETURN}${DEL}${NEXT_LINE}`,
  );

  expect(shownIn(titleField())).toBe('Dinner');
  await fillForm({ amount: '8.75' });
  await press('Add');
  await expectFormClosed();
  expect((await storedExpenses()).map(({ title }) => title)).toEqual([
    'Dinner',
  ]);
});

test('[SHELL-76.1] [LEDGER-20.1] leaves the title empty and Add disabled when only a NUL and a tab are pasted', async () => {
  await startExpenses();
  await openNewExpense();
  await fireEvent.changeText(amountField(), '8.75');

  await fireEvent.changeText(titleField(), `${NUL}${TAB}`);

  expect({
    title: shownIn(titleField()),
    addDisabled: formButton('Add').disabled,
  }).toEqual({ title: '', addDisabled: true });
});

test('[SHELL-76.1] keeps the line feeds and tabs of a pasted note, takes a carriage return, NUL and U+001B out of it, and saves the note so', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Flight' });

  await fireEvent.changeText(
    noteField(),
    `Window seat${CARRIAGE_RETURN}${LINE_FEED}Row 12${TAB}A${NUL}${ESCAPE}`,
  );

  const note = `Window seat${LINE_FEED}Row 12${TAB}A`;
  expect(shownIn(noteField())).toBe(note);
  await press('Add');
  await expectFormClosed();
  expect((await storedExpenses()).map((expense) => expense.note)).toEqual([
    note,
  ]);
});

test('[SHELL-76.1] leaves a note of two lines and a tab as it was typed', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Flight' });
  const note = `Window seat${LINE_FEED}Row 12${TAB}A`;

  await fireEvent.changeText(noteField(), note);

  expect(shownIn(noteField())).toBe(note);
  await press('Add');
  await expectFormClosed();
  expect((await storedExpenses()).map((expense) => expense.note)).toEqual([
    note,
  ]);
});

test('[SHELL-76.1] takes only the unpaired surrogate out of a title of letters outside ASCII, emoji, a joined emoji and a line separator', async () => {
  await startExpenses();
  await openNewExpense();

  await fireEvent.changeText(
    titleField(),
    `晚餐 ${NOODLES}${UNPAIRED}${FAMILY}${LINE_SEPARATOR}x`,
  );

  expect(shownIn(titleField())).toBe(
    `晚餐 ${NOODLES}${FAMILY}${LINE_SEPARATOR}x`,
  );
});

test('[SHELL-76.1] takes an unpaired second half of a surrogate pair out of the start of a pasted title', async () => {
  await startExpenses();
  await openNewExpense();

  await fireEvent.changeText(titleField(), `${UNPAIRED_LOW}Dinner`);

  expect(shownIn(titleField())).toBe('Dinner');
});

test('[SHELL-76.1] takes NUL out of a title as each character is typed', async () => {
  await startExpenses();
  await openNewExpense();
  const shown: (string | undefined)[] = [];

  // Each change reports the field's whole text so far.
  for (const typed of ['D', `D${NUL}`, `D${NUL}i`]) {
    await fireEvent.changeText(titleField(), typed);
    shown.push(shownIn(titleField()));
  }

  expect(shown).toEqual(['D', 'D', 'Di']);
});

test("[SHELL-76.1] takes a line feed and NUL out of a pasted item name, and saves the item's name without them", async () => {
  await startWithGroups({ Brisbane: ['Casey', 'Blake'] });
  await openNewExpense();
  await fillForm({ amount: '100.01', title: 'Dinner' });
  await chooseGroup('Brisbane');
  await chooseWay('By item');
  await addItem();

  await fireEvent.changeText(itemNameField(1), `Wi${LINE_FEED}ne${NUL}`);
  await settle();

  expect(shownIn(itemNameField(1))).toBe('Wine');
  await fillItem(1, { amount: '20' });
  await press('Add');
  await expectFormClosed();
  expect(rowsOf('SELECT name FROM expense_split_items')).toEqual([
    { name: 'Wine' },
  ]);
});

// The Store sheet

const STORE_COLUMNS =
  'SELECT storeName, storeAddress, storeLatitude, storeLongitude FROM expenses';

test('[SHELL-76.1] takes a tab and NUL out of a store name pasted into Search stores, and chooses the name without them on Done', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Snack', amount: '2.00' });
  await openStoreSheet();

  await typeInSearch(`Night${TAB} market${NUL}`);

  expect(shownIn(storeSearchField()!)).toBe('Night market');
  expect(storeChoices().at(-1)).toBe('Use “Night market”');
  await pressDone();
  expect(storeRowValue()).toBe('Night market');
  await press('Add');
  await expectFormClosed();
  expect(rowsOf(STORE_COLUMNS)).toEqual([
    {
      storeName: 'Night market',
      storeAddress: null,
      storeLatitude: null,
      storeLongitude: null,
    },
  ]);
});

test('[SHELL-76.1] chooses the store name without the tab and NUL that the Return came with', async () => {
  await startExpenses();
  await openNewExpense();
  await fillForm({ title: 'Snack', amount: '2.00' });
  await openStoreSheet();
  await typeInSearch('Night');

  // On a busy phone a Return comes with text the field has not shown yet (LEDGER-254.1).
  await fireEvent(storeSearchField()!, 'submitEditing', {
    nativeEvent: { text: `Night${TAB} market${NUL}` },
  });
  await expectStoreSheetClosed();

  expect(storeRowValue()).toBe('Night market');
});

test.each<
  [
    string,
    MapPlace,
    string[],
    { storeName: string; storeAddress: string | null },
  ]
>([
  [
    'NUL from its name and the line feed from its address',
    {
      name: `Star${NUL}bucks`,
      address: `No. 7${LINE_FEED}Xinyi Road`,
      latitude: 25.033964,
      longitude: 121.564468,
    },
    ['Starbucks, No. 7Xinyi Road', 'Use “star”'],
    { storeName: 'Starbucks', storeAddress: 'No. 7Xinyi Road' },
  ],
  [
    'the tab from its name, and its address when that is only a line feed',
    {
      name: `Starbucks${TAB}`,
      address: LINE_FEED,
      latitude: 25.033964,
      longitude: 121.564468,
    },
    ['Starbucks', 'Use “star”'],
    { storeName: 'Starbucks', storeAddress: null },
  ],
  [
    'its name when that is only NUL and a tab, so that it is named the text searched for',
    {
      name: `${NUL}${TAB}`,
      address: 'Xinyi Road',
      latitude: 25.033964,
      longitude: 121.564468,
    },
    ['star, Xinyi Road'],
    { storeName: 'star', storeAddress: 'Xinyi Road' },
  ],
])(
  '[LEDGER-255.2] [SHELL-76.1] lists and chooses a place the map found without %s',
  async (_case, place, listed, stored) => {
    await startExpenses();
    await openNewExpense();
    await fillForm({ title: 'Coffee', amount: '5.00' });
    mapFinds('star', [place]);
    await openStoreSheet();
    await typeInSearch('star');
    expect(storeChoices()).toEqual(listed);

    await pressStoreChoice(listed[0]);

    expect(storeRowValue()).toBe(stored.storeName);
    await press('Add');
    await expectFormClosed();
    expect(rowsOf(STORE_COLUMNS)).toEqual([
      { ...stored, storeLatitude: 25.033964, storeLongitude: 121.564468 },
    ]);
  },
);

// Groups and members

test('[SHELL-76.1] takes NUL out of a name pasted into New Group, and creates the group under the name without it', async () => {
  await startOnGroups();
  await pressAddGroup();
  await expectNewGroupOpen();

  await typeGroupName(`Bris${NUL}bane`);

  expect(shownIn(newGroupNameField())).toBe('Brisbane');
  await pressInNewGroup('Create');
  await expectNewGroupClosed();
  expect((await storedGroups(file)).map(({ name }) => name)).toEqual([
    'Brisbane',
  ]);
});

test("[SHELL-76.1] takes a line feed out of a name pasted into Members' name field, and adds the member under the name without it", async () => {
  await startInMembers();
  await openMemberField();

  await fireEvent.changeText(memberField()!, `Ca${LINE_FEED}sey`);

  expect(shownIn(memberField()!)).toBe('Casey');
  await pressReturnIn(memberField()!);
  await waitFor(() =>
    expect(membersShown()).toEqual(['Taylor (You)', 'Casey']),
  );
  expect(await storedMemberNames(file, 'Brisbane')).toEqual([
    'Taylor',
    'Casey',
  ]);
});

test('[SHELL-76.1] adds the member under the name without the line feed that the Return came with', async () => {
  await startInMembers();
  await openMemberField();
  const field = memberField()!;
  await fireEvent.changeText(field, 'Ca');

  // On a busy phone a Return comes with text the field has not shown yet (GROUPS-31.3).
  await act(async () => {
    await fireEvent(field, 'submitEditing', {
      nativeEvent: { text: `Ca${LINE_FEED}sey` },
    });
  });
  await settle();

  await waitFor(() => expect(membersShown()).toHaveLength(2));
  expect(await storedMemberNames(file, 'Brisbane')).toEqual([
    'Taylor',
    'Casey',
  ]);
});

test("[SHELL-76.1] takes a tab out of a name pasted into Rename Member, and saves the member's name without it", async () => {
  await startInMembers(['Casey']);
  await openRenameMember('Casey');

  await fireEvent.changeText(memberNameField(), `Casey${TAB} K.`);

  expect(shownIn(memberNameField())).toBe('Casey K.');
  await pressOnBar('Rename Member', 'Save');
  await expectClosed('Rename Member');
  expect(await storedMemberNames(file, 'Brisbane')).toEqual([
    'Taylor',
    'Casey K.',
  ]);
});

test("[SHELL-76.1] takes DEL out of a name pasted into Rename Group, and saves the group's name without it", async () => {
  await startOnGroups();
  await createGroup('Brisbane');
  await openGroup('Brisbane');
  await openRenameGroup('Brisbane');

  await fireEvent.changeText(groupNameField(), `Brissie${DEL}`);

  expect(shownIn(groupNameField())).toBe('Brissie');
  await pressOnBar('Rename Group', 'Save');
  await expectClosed('Rename Group');
  expect((await storedGroups(file)).map(({ name }) => name)).toEqual([
    'Brissie',
  ]);
});

test('[SHELL-76.1] [GROUPS-37.1] keeps Save disabled in Rename Group when only a NUL is pasted after the name', async () => {
  await startOnGroups();
  await createGroup('Brisbane');
  await openGroup('Brisbane');
  await openRenameGroup('Brisbane');

  await fireEvent.changeText(groupNameField(), `Brisbane${NUL}`);

  expect({
    name: shownIn(groupNameField()),
    saveDisabled: barAction('Rename Group', 'Save').disabled,
  }).toEqual({ name: 'Brisbane', saveDisabled: true });
});

// Categories

test('[SHELL-76.1] takes NUL and a line feed out of a pasted category name, and adds the category under the name without them', async () => {
  await startExpenses();
  await tapTab('Settings');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Manage Categories' }),
  );
  await expectOpen('Manage Categories');
  await settle();
  await pressOnBar('Manage Categories', 'Add category');
  await expectOpen('New Category');
  const field = () => screen.getByLabelText('Category name');

  await fireEvent.changeText(field(), `Fu${NUL}el${LINE_FEED}`);

  expect(shownIn(field())).toBe('Fuel');
  await fireEvent.press(
    screen.getByRole('button', { name: 'Select color #C62828' }),
  );
  await pressOnBar('New Category', 'Add');
  await expectClosed('New Category');
  expect(rowsOf("SELECT name FROM categories WHERE color = '#C62828'")).toEqual(
    [{ name: 'Fuel' }],
  );
});

// Your name

test('[SHELL-76.1] [SHELL-18.1] takes NUL and a line feed out of a name pasted into Your name, and saves the name without them on Return', async () => {
  await startExpenses();
  await tapTab('Settings');
  const field = () => screen.getByLabelText('Your name');

  await fireEvent.changeText(field(), `Tay${NUL}lor${LINE_FEED}`);

  expect(shownIn(field())).toBe('Taylor');
  // Return also takes the focus from the field (SHELL-18.1).
  await act(async () => {
    await fireEvent(field(), 'submitEditing', { nativeEvent: {} });
    await fireEvent(field(), 'endEditing', { nativeEvent: {} });
    await fireEvent(field(), 'blur', { nativeEvent: {} });
  });
  await settle();
  expect(shownIn(field())).toBe('Taylor');
  expect(rowsOf('SELECT name FROM local_identity')).toEqual([
    { name: 'Taylor' },
  ]);
});
