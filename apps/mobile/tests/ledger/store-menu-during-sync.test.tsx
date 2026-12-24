import { act } from '@testing-library/react-native';
import {
  fillForm,
  menuField,
  openNewExpense,
} from '../acceptance/ledger-expense-app';
import {
  DIN_TAI_FUNG,
  NO_STORE,
  SEARCH_STORES,
  chooseStoreOption,
  formText,
  resetMap,
  storeMenuNames,
  storeRowValue,
} from '../acceptance/ledger-store-app';
import { settle } from '../acceptance/shell-appearance-app';
import { eachTestGetsAPhone } from '../acceptance/sync-app';
import {
  CORNER_DELI,
  STALL,
  STARBUCKS,
  lunchArrives,
  openStoreSystemMenu,
  pressStoreSystemMenuRow,
  starbucksMoves,
  startWithStores,
  taxiArrives,
} from '../acceptance/sync-store-form-app';
import { menuCloses } from './menu-closes';

// The Store menu on iOS while another phone's stores arrive, beyond what the acceptance
// tests of docs/specs/ledger/spec.md do: a screen reader opens the menu without a touch, so
// the app does not hear of it, and the rows go on following a sync. The tests start as
// sync-store-form.test.tsx does.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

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

jest.mock('../../src/ledger/map-search', () =>
  jest.requireActual('../acceptance/map-stand-in'),
);

eachTestGetsAPhone('store-menu-during-sync-');

beforeEach(resetMap);

test('a choice in the menu lets go of the stores it was opened with, so that an opening without a touch lists them as they are', async () => {
  const { brisbane } = await startWithStores();
  await openNewExpense();
  await openStoreSystemMenu();
  await lunchArrives(brisbane);
  expect(storeMenuNames()).toEqual([STALL.name, STARBUCKS.name, SEARCH_STORES]);

  await pressStoreSystemMenuRow(0);
  await taxiArrives(brisbane);

  expect(storeMenuNames()).toEqual([
    CORNER_DELI.name,
    DIN_TAI_FUNG.name,
    STALL.name,
    STARBUCKS.name,
    NO_STORE,
    SEARCH_STORES,
  ]);
});

test('a press on a store that a sync has just taken off the list leaves the form’s store as it is', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await fillForm({ title: 'Mocha', amount: '6.00' });
  await chooseStoreOption(0);
  expect(storeRowValue()).toBe(STALL.name);
  const [, starbucks] = menuField('Store').props.options;
  expect(starbucks.name).toBe(STARBUCKS.name);

  await starbucksMoves(brisbane, dinner);
  const { options, onSelect } = menuField('Store').props;
  expect(options.map(({ id }) => id)).not.toContain(starbucks.id);
  await act(async () => onSelect(starbucks.id));
  await settle();

  expect(storeRowValue()).toBe(STALL.name);
});

test('the menu lets go of the stores it was opened with as it closes, so that an opening without a touch lists them as they are', async () => {
  const { brisbane } = await startWithStores();
  await openNewExpense();
  await openStoreSystemMenu();
  await lunchArrives(brisbane);
  expect(storeMenuNames()).toEqual([STALL.name, STARBUCKS.name, SEARCH_STORES]);

  await menuCloses(menuField('Store').view);

  expect(storeMenuNames()).toEqual([
    DIN_TAI_FUNG.name,
    STALL.name,
    STARBUCKS.name,
    SEARCH_STORES,
  ]);
  await taxiArrives(brisbane);
  expect(storeMenuNames()).toEqual([
    CORNER_DELI.name,
    DIN_TAI_FUNG.name,
    STALL.name,
    STARBUCKS.name,
    SEARCH_STORES,
  ]);
});

test('a choice that iOS tells of after the closing is the store it was for, though a sync has taken that off the list', async () => {
  const { brisbane, dinner } = await startWithStores();
  await openNewExpense();
  await openStoreSystemMenu();
  const [, starbucks] = menuField('Store').props.options;
  await starbucksMoves(brisbane, dinner);

  await menuCloses(menuField('Store').view);
  const { options, onSelect } = menuField('Store').props;
  expect(options.map(({ id }) => id)).not.toContain(starbucks.id);
  await act(async () => onSelect(starbucks.id));
  await settle();

  expect(storeRowValue()).toBe(STARBUCKS.name);
  expect(formText(STARBUCKS.address)).not.toBeNull();
});
