import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { BackHandler } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import {
  addExpense,
  expectForm,
  inTreeOrder,
  nameOf,
  phoneDatabase,
  pressBack,
  resetPhone,
  startExpenses,
  titleField,
} from './ledger-expense-app';
import {
  card,
  cardTitles,
  colorDots,
  detailHeaderButtons,
  dotColors,
  DEFAULT_CATEGORY_EMOJI,
  drawnFontSizeOnAndroid14,
  drawnTexts,
  emojiIn,
  emojiTexts,
  fillsAround,
  isRound,
  openDetails,
  pressEdit,
  readOut,
  sideOf,
} from './ledger-expense-list-app';
import { iconNames, ripplesOn, touchSize } from './shell-actions-app';
import {
  allowWrites,
  resetTextSize,
  setTextSize,
} from './shell-appearance-app';
import { navigationBarTitles, selectedTab, tab } from './shell-tabs-app';
import { GAME, addCategoryWithIcon, select } from './categories-icon-app';
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs). Both platforms share the
// expense list and the details, so ledger-expense-list.test.tsx checks their rules
// on iOS; this file checks what Android shows differently and its back button.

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

let directory: string;
// React Native leaves the app through exitApp when nothing handles a back press.
let exitApp: jest.SpyInstance;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'expense-list-android-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  exitApp = jest.spyOn(BackHandler, 'exitApp');
});

afterEach(() => {
  jest.restoreAllMocks();
  resetTextSize();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** The details' Edit among the header buttons, which may hold others too. */
function detailEditButton() {
  const edit = detailHeaderButtons().find(
    (button) => nameOf(button) === 'Edit',
  );
  if (edit === undefined) throw new Error('No Edit in the details header');
  return edit;
}

test('[SHELL-52.1] puts Edit at the right of the details header as an edit icon button of at least 48 dp on Android', async () => {
  await startExpenses();
  await addExpense();

  await openDetails('Coffee run');

  await waitFor(() =>
    expect(detailHeaderButtons().map(nameOf)).toContain('Edit'),
  );
  const edit = detailEditButton();
  await waitFor(() => expect(iconNames(edit, 'android')).toEqual(['edit']));
  expect(touchSize(edit).width).toBeGreaterThanOrEqual(48);
  expect(touchSize(edit).height).toBeGreaterThanOrEqual(48);
});

test('[SHELL-50.1] shows a round ripple of radius 24 on the details Edit button', async () => {
  await startExpenses();
  await addExpense();

  await openDetails('Coffee run');

  await waitFor(() =>
    expect(detailHeaderButtons().map(nameOf)).toContain('Edit'),
  );
  expect(ripplesOn(detailEditButton())).toContainEqual(
    expect.objectContaining({ round24: true }),
  );
});

test('[LEDGER-38.1] opens Edit Expense from Edit on the details on Android', async () => {
  await startExpenses();
  await addExpense();
  await openDetails('Coffee run');

  await pressEdit();

  await expectForm('Edit Expense');
  expect(titleField()).toHaveDisplayValue('Coffee run');
});

test('[LEDGER-36.1] goes back from the details to the expense list with Back', async () => {
  await startExpenses();
  await addExpense();
  await openDetails('Coffee run');

  await pressBack();

  expect(selectedTab()).toBe('Expenses');
  expect(navigationBarTitles(tab('Expenses'))).toEqual(['Expenses']);
  expect(cardTitles()).toEqual(['Coffee run']);
  expect(exitApp).not.toHaveBeenCalled();
});

// The category's emoji and dot on a card

test("[LEDGER-33.5] draws the category's emoji before the title with no fill and its color as a round 12-pt dot on Android, without reading the emoji out", async () => {
  await startExpenses();

  await addExpense();

  const shown = card('Coffee run');
  expect(emojiIn(shown)).toEqual(['🍽️']);
  const [emoji] = emojiTexts(shown);
  expect(inTreeOrder(emoji, drawnTexts(shown, 'Coffee run')[0])).toBe(true);
  expect(fillsAround(emoji, shown)).toEqual([]);
  expect(readOut(shown)).not.toContain('🍽');
  expect(dotColors(shown)).toEqual(['#D81B60']);
  const [dot] = colorDots(shown);
  expect(sideOf(dot)).toBe(12);
  expect(isRound(dot)).toBe(true);
});

// Jest draws nothing, so these model Android 14's non-linear scaling (drawnFontSizeOnAndroid14):
// an emoji the app sizes itself as 24 × the text size, without the system's scaling, comes out
// at 36 and 48 dp instead.
test.each([
  [1, 24],
  [1.5, 28],
  [2, 36],
])(
  "[LEDGER-33.5] draws the emoji as 24-sp text that Android scales as it scales the card's other text, at most 48 dp, and keeps the dot at 12 dp: on Android 14 at %s, %s dp",
  async (textSize, emojiSize) => {
    await startExpenses();
    await addExpense();

    await setTextSize(textSize);

    const shown = card('Coffee run');
    expect(
      emojiTexts(shown).map((emoji) =>
        drawnFontSizeOnAndroid14(emoji, textSize),
      ),
    ).toEqual([emojiSize]);
    expect(
      emojiTexts(shown).map((emoji) => emoji.props.maxFontSizeMultiplier),
    ).toEqual([2]);
    const [dot] = colorDots(shown);
    expect(sideOf(dot)).toBe(12);
  },
);

test('[CATEGORIES-64.1] draws a category’s chosen icon on its card on Android as on iOS', async () => {
  await startExpenses();
  await addCategoryWithIcon('Gym', select(GAME));

  await addExpense({ title: 'Squat rack', category: 'Gym' });

  expect(emojiIn(card('Squat rack'))).toEqual([GAME]);
});

test('[CATEGORIES-63.4] draws the same emoji of each default category on its card on Android as on iOS', async () => {
  await startExpenses();

  for (const [name] of DEFAULT_CATEGORY_EMOJI)
    await addExpense({ title: name, category: name });

  expect(
    DEFAULT_CATEGORY_EMOJI.map(([name]) => [name, ...emojiIn(card(name))]),
  ).toEqual(DEFAULT_CATEGORY_EMOJI);
});
