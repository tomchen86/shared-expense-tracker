import {
  headingNames,
  textsDrawn,
  themeColors,
} from '../acceptance/heading-look';
import { showGroup } from '../acceptance/group-balances-app';
import { screenOf } from '../acceptance/group-details-app';
import { SCREENS } from '../acceptance/shell-section-headings-app';
import {
  START,
  changed,
  eachTestGetsAPhone,
  groupId,
  receiveEvents,
  startShared,
} from '../acceptance/sync-app';
import {
  LUNCH,
  SHEET,
  aheadStamp,
  haveLunch,
  openSheet,
  uploadedHere,
} from '../acceptance/sync-unapplied-app';

// What the acceptance tests of the section headings and of the labels on Changes Not Applied leave open.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

// Not virtual, as in the expense form tests.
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

eachTestGetsAPhone('section-headings-');

test('an expense whose name is that of a label is drawn as a name on Changes Not Applied', async () => {
  const { text, textMuted } = await themeColors();
  await startShared();
  const brisbane = await groupId('Brisbane');
  await haveLunch(brisbane, { title: 'Expense' });
  await receiveEvents(
    brisbane,
    uploadedHere(
      changed('expense', LUNCH, aheadStamp(), { title: 'You Entered' }),
      START,
    ),
  );
  await showGroup('Brisbane');
  await openSheet('Brisbane');

  const drawn = (words: string) =>
    textsDrawn(screenOf(SHEET), words, { text, secondary: textMuted }).map(
      ({ size, color }) => ({ size, color }),
    );

  const label = { size: 13, color: 'secondary' };
  const line = { size: 16, color: 'text' };
  expect(drawn('Expense')).toEqual([label, line]);
  expect(drawn('You Entered')).toEqual([label, line]);
});

test("the currency's code on Insights is no heading of its own within the heading of its section", async () => {
  const [, , open] = SCREENS.find(([name]) => name.startsWith('Insights'))!;

  const names = headingNames(await open());

  expect(names).toContain('JPY categories');
  expect(names).toContain('USD categories');
  expect(names).not.toContain('JPY');
  expect(names).not.toContain('USD');
});
