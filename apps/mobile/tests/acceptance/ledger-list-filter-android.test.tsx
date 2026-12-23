import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { fireEvent, renderHook } from '@testing-library/react-native';
import {
  BasicAlertDialog,
  Text,
  TextButton,
  TextField,
  type TextFieldProps,
} from '@expo/ui/jetpack-compose';
import {
  addExpense,
  phoneDatabase,
  resetPhone,
  restart,
  setRegionCurrency,
  startExpenses,
} from './ledger-expense-app';
import { cardTitles, expensesRoot, linesIn } from './ledger-expense-list-app';
import {
  NO_MATCHES_HINT,
  NO_MATCHES_TITLE,
  REMOVE_FILTERS,
  SAVE_FILTER,
  amountTexts,
  applySaved,
  clearFiltersButton,
  closeList,
  conditionRow,
  deletableFilters,
  deleteSaved,
  filtersAction,
  filtersButton,
  filtersButtonEnabled,
  filtersIcon,
  hasSavedSection,
  listButtons,
  listOpen,
  noMatchesTitle,
  openList,
  pressClearFilters,
  pressInFilters,
  pressInList,
  rowOptions,
  savedFilters,
  setAmounts,
  turnPaidByMe,
  typeAmount,
} from './ledger-list-filter-app';
import {
  closeFilters,
  filtersOpen,
  filtersRoot,
  openFilters,
} from './ledger-list-period-app';
import {
  addGroupExpense,
  groupCardTitles,
  startWithGroups,
} from './ledger-group-expense-app';
import { drawnIn, showGroup } from './group-balances-app';
import { iconsIn } from './shell-actions-app';
import { allowWrites, settle } from './shell-appearance-app';
import { componentsIn } from './shell-tabs-app';
import { useThemeColors } from '../../src/ui/theme';
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs). Both platforms share the rules of the
// filters, so ledger-list-filter.test.tsx and ledger-list-filter-saved.test.tsx check them on
// iOS. Here the lists are sheets, the Filters action is a header icon and Save Filter uses a
// Material dialog. The capsules and their Material menus (LEDGER-136.2), the
// sheet of the Amount capsule (LEDGER-150.1) and the keyboard of the dialog that names a filter
// (LEDGER-143.6) are checked by E2E flows tagged android. Here we can edit its Compose field.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

const FOOD = 'Food & Dining';

let directory: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'list-filter-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Adds a personal expense titled `title`: 8.75 of Food & Dining today unless told otherwise. */
const spend = (title: string, { amount = '8.75', category = FOOD } = {}) =>
  addExpense({ title, date: '2026-10-30', amount, category });

/** Coffee run of Food & Dining, and Shoes and Train of Shopping and Travel, 20.00 and 30.00. */
async function startWithThree() {
  await startExpenses();
  await spend('Coffee run');
  await spend('Shoes', { amount: '20.00', category: 'Shopping' });
  await spend('Train', { amount: '30.00', category: 'Travel' });
}

// The lists of Filters

test('[LEDGER-131.2] opens the categories in a sheet titled Category with Done on Android, keeps it open at a press, and marks what is chosen', async () => {
  await startWithThree();
  await openFilters('Expenses');
  expect(conditionRow('Category')).toBe('Category, Any');

  await openList('Category');
  expect(listButtons('Category').filter((name) => name !== 'Done')).toEqual([
    FOOD,
    'Shopping',
    'Travel',
  ]);
  expect(listButtons('Category')).toContain('Done');
  expect(listButtons('Category')).not.toContain('Cancel');

  await pressInList('Category', 'Shopping');
  expect(listOpen('Category')).toBe(true);
  await pressInList('Category', 'Travel');
  expect(listOpen('Category')).toBe(true);

  await closeList('Category');
  expect(filtersOpen()).toBe(true);
  expect(conditionRow('Category')).toBe('Category, 2 Categories');
  expect(await rowOptions('Category')).toEqual([
    [FOOD, false],
    ['Shopping', true],
    ['Travel', true],
  ]);

  await closeFilters();
  expect(cardTitles()).toEqual(['Train', 'Shoes']);
});

test('[LEDGER-131.2] opens the currencies in a sheet titled Currency with Cancel on Android, which closes once a currency is chosen', async () => {
  await startExpenses();
  await spend('Coffee run');
  setRegionCurrency('JPY');
  await addExpense({ title: 'Ramen', amount: '500' });
  setRegionCurrency('USD');
  await openFilters('Expenses');

  await openList('Currency');
  expect(listButtons('Currency')).toContain('Cancel');
  expect(listButtons('Currency')).not.toContain('Done');
  await closeList('Currency');
  expect(conditionRow('Currency')).toBe('Currency, All');

  await openList('Currency');
  await pressInList('Currency', 'JPY');
  expect(listOpen('Currency')).toBe(false);
  expect(conditionRow('Currency')).toBe('Currency, JPY');

  await closeFilters();
  expect(cardTitles()).toEqual(['Ramen']);
});

test("[LEDGER-131.2] [GROUPS-61.7] opens the payers in a sheet titled Paid by on Android, and lists what the ones chosen paid on the group's screen", async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Taylor (You)',
    sharers: ['Taylor (You)', 'Casey'],
    title: 'Dinner',
  });
  await addGroupExpense({
    group: 'Brisbane',
    payer: 'Casey',
    sharers: ['Taylor (You)', 'Casey'],
    title: 'Taxi',
  });
  await showGroup('Brisbane');
  await openFilters('Brisbane');
  expect(conditionRow('Paid by')).toBe('Paid by, Anyone');

  await openList('Paid by');
  expect(listButtons('Paid by')).toContain('Done');
  await pressInList('Paid by', 'Casey');
  await closeList('Paid by');
  expect(conditionRow('Paid by')).toBe('Paid by, Casey');
  await closeFilters();

  expect(groupCardTitles('Brisbane')).toEqual(['Taxi']);
});

// The Save Filter dialog. Compose updates the field before it reports the edit,
// so a tap can see a newer value than the last valueChange event.
const nameField = () =>
  componentsIn(filtersRoot(), (type) => type === TextField)[0];

function nameValue() {
  return (nameField().props as TextFieldProps).value!;
}

async function enterName(text: string) {
  nameValue().set(text);
  await fireEvent(nameField().view!, 'valueChange', { nativeEvent: { text } });
}

// The Material buttons are Cancel and Save in that order. Read the native
// enabled flag even when the button's text is hidden from accessibility.
function saveEnabled() {
  return componentsIn(filtersRoot(), (type) => type === TextButton)[1].view!
    .props.enabled;
}

async function tapSave() {
  expect(saveEnabled()).toBe(true);
  const save = componentsIn(filtersRoot(), (type) => type === Text).find(
    ({ props }) => props.children === 'Save',
  );
  await fireEvent(save!.view!, 'buttonPressed');
  await settle();
}

test('[LEDGER-426.1] [LEDGER-428.1] opens the Android dialog with an empty field and Save disabled when the suggestion is all controls', async () => {
  const app = await startExpenses();
  await setAmounts('Expenses', '7');
  await app.unmount();
  await settle();
  // Give this phone's only list a stored Currency that could come from an
  // import. The Android dialog can then be observed from its first render.
  const db = new DatabaseSync(path.join(directory, 'app.db'));
  try {
    db.prepare(
      "UPDATE expense_list_orders SET currentFilter = json_set(currentFilter, '$.min', '', '$.currency', ?)",
    ).run('\u0001');
  } finally {
    db.close();
  }

  await startExpenses();
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  expect(nameValue().get()).toBe('');
  expect(saveEnabled()).toBe(false);
  await enterName('Mine');
  expect(saveEnabled()).toBe(true);
  await tapSave();
  expect(savedFilters()).toEqual([['Mine', true]]);
});

test.each([
  ['NUL', '\u0000'],
  ['spaces surrounded by controls', '\u001f  \u007f'],
  ['C1 controls and unpaired surrogates', '\udc00\u0080\u009f\ud800'],
])(
  '[LEDGER-428.1] disables Save on Android for %s and enables it again for a letter',
  async (_what, text) => {
    await startExpenses();
    await setAmounts('Expenses', '7');
    await openFilters('Expenses');
    await pressInFilters(SAVE_FILTER);
    expect(nameValue().get()).toBe('7 or more');
    expect(saveEnabled()).toBe(true);

    await enterName(text);
    expect(saveEnabled()).toBe(false);
    await enterName('A');
    expect(saveEnabled()).toBe(true);
    await tapSave();
    expect(savedFilters()).toEqual([['A', true]]);
  },
);

test('[LEDGER-427.1] Android checks the latest name when Save is pressed on a group before the final edit is reported', async () => {
  await startWithGroups({ Brisbane: ['Casey'] });
  await showGroup('Brisbane');
  await setAmounts('Brisbane', '7');
  await openFilters('Brisbane');
  await pressInFilters(SAVE_FILTER);
  await enterName('New');
  expect(saveEnabled()).toBe(true);

  nameValue().set(' \u0000 ');
  await tapSave();

  expect(savedFilters()).toEqual([]);
  expect(amountTexts()).toEqual(['7', '']);
});

test.each(['reported', 'pending'])(
  '[LEDGER-429.1] Android saves both sides of NUL and keeps the clean prefix with the last edit %s at the tap',
  async (timing) => {
    const app = await startExpenses();
    await setAmounts('Expenses', '11');
    await openFilters('Expenses');
    await pressInFilters(SAVE_FILTER);
    await enterName('Pine');
    await tapSave();
    await closeFilters();
    await setAmounts('Expenses', '7');
    await openFilters('Expenses');
    await pressInFilters(SAVE_FILTER);
    const text = ' Pine\u0000Oak ';
    if (timing === 'reported') {
      await enterName(text);
      expect(saveEnabled()).toBe(true);
    } else {
      await enterName('Earlier');
      nameValue().set(text);
    }
    await tapSave();
    expect(savedFilters()).toEqual([
      ['Pine', false],
      ['PineOak', true],
    ]);

    await closeFilters();
    await restart(app);
    await openFilters('Expenses');
    await applySaved('Pine');
    await openFilters('Expenses');
    expect(amountTexts()).toEqual(['11', '']);
    await applySaved('PineOak');
    await openFilters('Expenses');
    expect(amountTexts()).toEqual(['7', '']);
  },
);

test.each(['reported', 'pending'])(
  '[LEDGER-429.1] [LEDGER-143.6] [LEDGER-144.2] Android replaces only the exact match without confirmation on a group with the last edit %s',
  async (timing) => {
    const app = await startWithGroups({ Brisbane: ['Casey'] });
    await showGroup('Brisbane');
    await openFilters('Brisbane');
    for (const [min, name] of [
      ['55', 'PineOak'],
      ['11', 'Pine'],
      ['40', 'pineOak'],
    ]) {
      await typeAmount('Lowest amount', min);
      await pressInFilters(SAVE_FILTER);
      await enterName(name);
      await tapSave();
    }
    await typeAmount('Lowest amount', '7');
    expect(savedFilters()).toEqual([
      ['PineOak', false],
      ['Pine', false],
      ['pineOak', false],
    ]);

    const dialogs = () =>
      componentsIn(filtersRoot(), (type) => type === BasicAlertDialog);
    jest.mocked(Alert.alert).mockClear();
    await pressInFilters(SAVE_FILTER);
    expect(dialogs()).toHaveLength(1);
    await enterName('Pine');
    if (timing === 'reported') await enterName('Pine\u0000Oak');
    else nameValue().set('Pine\u0000Oak');
    await tapSave();
    expect(Alert.alert).not.toHaveBeenCalled();
    expect(dialogs()).toHaveLength(0);
    const rows = [
      ['Pine', false],
      ['pineOak', false],
      ['PineOak', true],
    ];
    expect(savedFilters()).toEqual(rows);
    await closeFilters();

    await restart(app);
    await showGroup('Brisbane');
    await openFilters('Brisbane');
    expect(savedFilters()).toEqual(rows);
    for (const [name, min] of [
      ['Pine', '11'],
      ['pineOak', '40'],
      ['PineOak', '7'],
    ]) {
      await applySaved(name);
      await openFilters('Brisbane');
      expect(amountTexts()).toEqual([min, '']);
    }
  },
);

// Deleting a saved filter

test('[LEDGER-446.1] [LEDGER-144.2] deletes a saved filter at once with the Delete action of its row on Android, with no question', async () => {
  const asked = jest.mocked(Alert.alert);
  await startExpenses();
  await setAmounts('Expenses', '7');
  await openFilters('Expenses');
  await pressInFilters(SAVE_FILTER);
  await enterName('Mine');
  await tapSave();
  expect(savedFilters()).toEqual([['Mine', true]]);
  expect(deletableFilters()).toEqual(['Mine']);

  await deleteSaved('Mine');

  expect(asked).not.toHaveBeenCalled();
  expect(hasSavedSection()).toBe(false);
  expect(filtersOpen()).toBe(true);
  expect(amountTexts()).toEqual(['7', '']);
  expect(filtersButtonEnabled(SAVE_FILTER)).toBe(true);
});

// Remove Filters

test('[LEDGER-139.2] draws Remove Filters with do_not_disturb_on on Android, gray and disabled while the list has no filter', async () => {
  const { accent, textMuted } = (await renderHook(() => useThemeColors()))
    .result.current;
  await startWithThree();
  await openFilters('Expenses');
  const shown = () => {
    const button = filtersButton(REMOVE_FILTERS)!;
    const icons = iconsIn(button, 'android');
    return {
      icons: icons.map(({ name }) => name),
      colors: [
        ...icons.map(({ color }) => color),
        ...drawnIn(button, REMOVE_FILTERS).map(({ color }) => color),
      ],
    };
  };

  expect(filtersButton(REMOVE_FILTERS)).toBeDefined();
  expect(filtersButtonEnabled(REMOVE_FILTERS)).toBe(false);
  expect(shown()).toEqual({
    icons: ['do_not_disturb_on'],
    colors: [textMuted, textMuted],
  });

  await typeAmount('Lowest amount', '10');
  expect(filtersButtonEnabled(REMOVE_FILTERS)).toBe(true);
  expect(shown()).toEqual({
    icons: ['do_not_disturb_on'],
    colors: [accent, accent],
  });

  await pressInFilters(REMOVE_FILTERS);
  expect(amountTexts()).toEqual(['', '']);
  expect(filtersButtonEnabled(REMOVE_FILTERS)).toBe(false);
});

// The Filters action in the header

test('[LEDGER-132.2] [SHELL-72.3] draws the Filters icon in the accent color and reads it as Filters, on while the list has a filter on Android', async () => {
  const { accent } = (await renderHook(() => useThemeColors())).result.current;
  await startWithThree();
  expect(filtersAction('Expenses').name).toBe('Filters');
  expect(filtersIcon('Expenses', accent)).toBe('off');

  await turnPaidByMe(true);
  expect(filtersAction('Expenses').name).toBe('Filters, on');
  expect(filtersIcon('Expenses', accent)).toBe('on');

  await turnPaidByMe(false);
  expect(filtersAction('Expenses').name).toBe('Filters');
  expect(filtersIcon('Expenses', accent)).toBe('off');
});

// A filter that leaves no expense

test('[LEDGER-138.1] says the expenses are still there, with Clear Filters, on Android', async () => {
  await startWithThree();

  await setAmounts('Expenses', '100');

  expect(cardTitles()).toEqual([]);
  expect(noMatchesTitle(expensesRoot())).toBe(NO_MATCHES_TITLE);
  expect(linesIn(expensesRoot())).toContain(NO_MATCHES_HINT);
  expect(clearFiltersButton(expensesRoot())).toBeDefined();

  await pressClearFilters(expensesRoot());
  expect(cardTitles()).toEqual(['Train', 'Shoes', 'Coffee run']);
});
