import {
  androidDateLook,
  androidLook,
  headingsDrawn,
  inLook,
  textsDrawn,
  themeColors,
} from './heading-look';
import { screenOf } from './group-details-app';
import { startExpenses } from './ledger-expense-app';
import { fakePhoneAppearance } from './shell-appearance-app';
import {
  DATED,
  SCREENS,
  openRefusedChanges,
} from './shell-section-headings-app';
import { tapTab } from './shell-tabs-app';
import { eachTestGetsAPhone } from './sync-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as shell-section-headings.test.tsx does on
// iOS: the look of the section headings and of the dates above the cards, screen by screen
// (shell-section-headings-app).

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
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

eachTestGetsAPhone('shell-section-headings-android-');

test.each(SCREENS)(
  '[SHELL-160.1] [SHELL-162.1] draws the section headings of %s as written, whole, of the medium weight, at 14 sp and in the accent color',
  async (_, headings, open) => {
    const android = await androidLook();

    const root = await open();

    expect(headingsDrawn(root, headings, android)).toEqual(
      inLook(headings, android),
    );
  },
);

test.each(DATED)(
  '[SHELL-163.1] draws the dates above the cards of %s as headings, whole, small, of the regular weight and in the secondary text color on Android',
  async (_, dates, open) => {
    const android = await androidDateLook();

    const root = await open();

    expect(headingsDrawn(root, dates, android)).toEqual(inLook(dates, android));
  },
);

test('[SHELL-162.1] draws section headings in the accent color of the dark appearance while the phone is dark', async () => {
  const light = await androidLook();
  fakePhoneAppearance('dark');
  const dark = await androidLook();
  expect(dark.color).not.toEqual(light.color);
  const [[, headings]] = SCREENS;

  await startExpenses();
  await tapTab('Settings');

  expect(headingsDrawn(screenOf('Settings'), headings, dark)).toEqual(
    inLook(headings, dark),
  );
});

test('[LEDGER-790.1] draws Expense, Repayment and You Entered on Changes Not Applied small and in the secondary text color, and the lines below them larger and in the text color', async () => {
  const { text, textMuted } = await themeColors();
  const colors = { text, secondary: textMuted };

  const sheet = await openRefusedChanges();

  const label = { size: 13, weight: '400', color: 'secondary' };
  expect(
    ['Expense', 'You Entered', 'Repayment'].map((words) =>
      textsDrawn(sheet, words, colors),
    ),
  ).toEqual([
    [{ words: 'Expense', ...label }],
    [
      { words: 'You Entered', ...label },
      { words: 'You Entered', ...label },
    ],
    [{ words: 'Repayment', ...label }],
  ]);
  for (const line of ['Lunch', '$45.00', '$60.00', 'You paid Casey']) {
    const shown = textsDrawn(sheet, line, colors);
    expect(shown.length).toBeGreaterThan(0);
    for (const { size, color } of shown) {
      expect(size).toBeGreaterThan(13);
      expect(color).toBe('text');
    }
  }
});
