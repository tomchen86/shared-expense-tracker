import {
  dateLook,
  headingNames,
  headingsDrawn,
  inLook,
  iosLook,
  textsDrawn,
  themeColors,
} from './heading-look';
import {
  DATED,
  SCREENS,
  openRefusedChanges,
} from './shell-section-headings-app';
import { eachTestGetsAPhone } from './sync-app';

// The look of the section headings and of the dates above the cards on iOS, screen by screen
// (shell-section-headings-app). Android's: shell-section-headings-android.test.tsx.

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

eachTestGetsAPhone('shell-section-headings-');

test.each(SCREENS)(
  '[SHELL-160.2] [SHELL-161.1] draws the section headings of %s as written, whole, semibold, at 17 pt and in the secondary text color',
  async (_, headings, open) => {
    const ios = await iosLook();

    const root = await open();

    expect(headingsDrawn(root, headings, ios)).toEqual(inLook(headings, ios));
  },
);

test('[SHELL-160.2] has no heading of the label Total Spent on Insights', async () => {
  const [, , open] = SCREENS.find(([name]) => name.startsWith('Insights'))!;

  const names = headingNames(await open());

  expect(names).toContain('USD categories');
  expect(names).not.toContain('Total Spent');
});

test.each(DATED)(
  '[SHELL-163.1] draws the dates above the cards of %s as headings, whole, at 13 pt, of the regular weight and in the secondary text color on iOS',
  async (_, dates, open) => {
    const look = await dateLook();

    const root = await open();

    expect(headingsDrawn(root, dates, look)).toEqual(inLook(dates, look));
  },
);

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
