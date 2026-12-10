import { waitFor } from '@testing-library/react-native';
import { detailLines, expectDetails } from './ledger-expense-list-app';
import { push } from './shell-tabs-app';
import {
  LATER,
  MINUTE,
  at,
  changed,
  eachTestGetsAPhone,
  expenseTitled,
  groupId,
  members,
  receive,
  refused,
  stamped,
  startShared,
} from './sync-app';
import { addDinner, moneyOf } from './sync-conflict-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sync-split-events.test.tsx does
// on iOS: Brisbane is a shared ledger with phone-a as this phone's device ID, Dinner is
// added at LATER/0 and split evenly, and the tests hand the app phone-b's events. How an
// expense is split syncs on Android as on iOS (SYNC-438.1): the way an expense has is the
// one its money gives (SYNC-391.2), on the same details.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in the iOS files.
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

eachTestGetsAPhone('sync-split-android-');

/** T+120000 and T+180000 of the sync spec's scenarios: LATER is T+60000. */
const T120 = LATER + MINUTE;
const T180 = LATER + 2 * MINUTE;

test('[SYNC-438.1] [SYNC-391.2] on Android the items another phone wrote show on details that are open, and the expense is split Equally again once a later event sets its money with no split', async () => {
  await startShared();
  const brisbane = await groupId('Brisbane');
  const ids = await members('Brisbane');
  await addDinner();
  const dinner = await expenseTitled('Dinner');
  await push(`/expenses/${dinner.id}`);
  await expectDetails('Dinner');
  expect(detailLines()).not.toContain('Pizza');

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T120),
      {
        money: {
          ...(await moneyOf(10001)),
          split: {
            way: 'item',
            participants: [ids.Blake, ids.Taylor, ids.Casey],
            rows: [
              { amountMinor: 4001, participants: [], name: 'Pizza' },
              { amountMinor: 6000, participants: [], name: 'Drinks' },
            ],
            rest: { kind: 'equally', participants: [] },
          },
        },
      },
      { money: stamped(0) },
    ),
  );

  expect(await refused()).toEqual([]);
  await waitFor(() =>
    expect(detailLines()).toEqual(
      expect.arrayContaining([
        'HOW IT WAS SPLIT',
        'By item',
        'Pizza',
        'Everyone',
        '$40.01',
        'Drinks',
        '$60.00',
      ]),
    ),
  );

  await receive(
    brisbane,
    changed(
      'expense',
      dinner.id,
      at(T180),
      { money: await moneyOf(9000) },
      { money: at(T120) },
    ),
  );

  await waitFor(() => expect(detailLines()).not.toContain('Pizza'));
  expect(detailLines()).toEqual(
    expect.arrayContaining(['HOW IT WAS SPLIT', 'Equally']),
  );
});
