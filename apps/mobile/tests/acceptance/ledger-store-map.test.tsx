import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { waitFor, within } from '@testing-library/react-native';
import type { MapPlace } from '../../src/ledger/map-search';
import type { Database } from '../../src/storage';
import {
  expectFormClosed,
  formTitle,
  inTreeOrder,
  openNewExpense,
  phoneDatabase,
  press,
  resetPhone,
  startExpenses,
  watchAlerts,
} from './ledger-expense-app';
import {
  detailLines,
  detailScreen,
  goBackFromDetails,
  openDetails,
  pressEdit,
  shownInOrder,
} from './ledger-expense-list-app';
import { fillGroupExpense, startWithGroups } from './ledger-group-expense-app';
import {
  deleteByAction,
  expenseScreen,
  openTrash,
  openTrashed,
} from './ledger-trash-app';
import {
  allowWrites,
  fakePhoneAppearance,
  settle,
  switchPhoneTo,
} from './shell-appearance-app';
import {
  CARD_WIDTH,
  ELEPHANT_MOUNTAIN,
  NO_NETWORK,
  STARBUCKS_101,
  TAIPEI_101_ADDRESS,
  addExpenseAt,
  answerDrawing,
  answerNetworkCheck,
  answerSearch,
  answerShowing,
  chooseStore,
  detailMap,
  detailMapAsRead,
  detailStore,
  detailStoreAsRead,
  detailStoreLook,
  detailTextLook,
  layOutMap,
  mapDrawings,
  mapHeight,
  mapDraws,
  mapFinds,
  mapPictureShown,
  mapSearches,
  mapShows,
  networkAnswers,
  networkChecks,
  openDetailsWithMap,
  openedUrls,
  phoneHasNetwork,
  phoneHasNoNetwork,
  phoneShowsNoPlaceCards,
  placeCards,
  pressDetailMap,
  tapDetailMap,
  removeStore,
  resetMap,
  startPressDetailMap,
  startTapDetailStore,
  startTapDetailText,
  tapDetailStore,
  viewsOfHeight,
  wait,
  watchOpenedUrls,
} from './ledger-store-app';
import { pictureUri } from './map-stand-in';

// The small map of an expense's store on its details, and Apple Maps' card of the store
// (LEDGER-264.5, LEDGER-267.1 to LEDGER-271.1, LEDGER-418.1, LEDGER-419.1). Runs on iOS, as
// ledger-store.test.tsx does. The phone has a network and can show the cards of places, its
// map draws its pictures, and the map finds a place picked from it again where it was picked,
// unless a test says otherwise (ledger-store-app). The store's card is laid out 361 points
// wide, as on an iPhone 16. Time is Jest's faked clock: a test that counts the milliseconds
// after a press moves it with `at`, and uses no waitFor in between, which would move it too.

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

let directory: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'store-map-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  resetMap();
  alerts = watchAlerts();
  watchOpenedUrls();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const YOU = 'Taylor (You)';
const AT_101 = `https://maps.apple.com/?q=Starbucks%20Taipei%20101&ll=25.033964,121.564468`;

/** Adds Brisbane's Dinner, paid by you and shared with Casey, at `store`. */
async function addDinnerAt(store: MapPlace) {
  await openNewExpense();
  await fillGroupExpense({
    group: 'Brisbane',
    payer: YOU,
    sharers: [YOU, 'Casey'],
  });
  await chooseStore(store);
  await press('Add');
  await expectFormClosed();
}

/** Adds Coffee at Starbucks Taipei 101, from the map's results. */
const addCoffee = () => addExpenseAt(STARBUCKS_101, { title: 'Coffee' });

/** A place of Starbucks Taipei 101's name, `meters` north of it on the ground. */
const northOf101 = (meters: number): MapPlace => ({
  ...STARBUCKS_101,
  latitude: STARBUCKS_101.latitude + meters / 111195,
});

/** An address Starbucks Taipei 101 does not have. */
const ANOTHER_ADDRESS = 'No. 45, City Hall Rd, Xinyi District, Taipei';

/** A place of Starbucks Taipei 101's name, `meters` due east of it on the ground. */
const eastOf101 = (meters: number): MapPlace => ({
  ...STARBUCKS_101,
  longitude:
    STARBUCKS_101.longitude +
    meters / (111195 * Math.cos((STARBUCKS_101.latitude * Math.PI) / 180)),
});

/** The index of the last picture of the map the app asked for at `place`'s location. */
const drawingAt = ({ latitude, longitude }: MapPlace) =>
  mapDrawings().findLastIndex(
    (picture) =>
      picture.latitude === latitude && picture.longitude === longitude,
  );

/** Opens Edit Expense from the open details, chooses `store` and saves. */
async function editStoreTo(store: Parameters<typeof chooseStore>[0]) {
  await openEdit();
  await chooseStore(store);
  await press('Save');
  await expectFormClosed();
}

/** The place in a card the app asked to show, as the tests compare it. */
const placeAt = ({ name, latitude, longitude }: MapPlace) =>
  expect.objectContaining({ name, latitude, longitude });

/** The searches the app sent from now on, as a function to call later. */
function searchesFromNow() {
  const before = mapSearches().length;
  return () => mapSearches().slice(before);
}

const SEARCH_FOR_101 = {
  text: 'Starbucks Taipei 101',
  center: { latitude: 25.033964, longitude: 121.564468 },
  meters: 500,
};

const NOT_FADED = {
  link: { faded: false, disabled: false },
  map: { faded: false, disabled: false },
};
const FADED = {
  link: { faded: true, disabled: true },
  map: { faded: true, disabled: true },
};

// The small map

describe('LEDGER-267.1', () => {
  test('[LEDGER-267.1] shows a light map of the store, 160 points high across the card, centred on its location, above the Store row', async () => {
    await startExpenses();
    await addCoffee();

    await openDetailsWithMap('Coffee');

    expect(mapDrawings()).toEqual([
      {
        latitude: 25.033964,
        longitude: 121.564468,
        meters: 300,
        width: CARD_WIDTH,
        height: 160,
        dark: false,
      },
    ]);
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
    expect(mapHeight()).toBe(160);
    const details = within(detailScreen());
    const label = details.getByText('Store');
    const category = details.getByText('Food & Dining');
    // The Store row is the link, with Store in it (LEDGER-263.2): the map is above both.
    expect(inTreeOrder(category, detailMap()!, label)).toBe(true);
    expect(inTreeOrder(category, detailMap()!, detailStore()!)).toBe(true);
    const card = around(detailMap()!, label);
    expect(within(card).queryByText('Food & Dining')).toBeNull();
    expect(within(card).getByText(TAIPEI_101_ADDRESS)).toBeTruthy();
  });

  test('[LEDGER-267.1] shows a dark map in the dark appearance, and the other map when the appearance changes', async () => {
    fakePhoneAppearance('dark');
    await startExpenses();
    await addCoffee();
    await openDetailsWithMap('Coffee');
    expect(mapDrawings().map(({ dark }) => dark)).toEqual([true]);
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
    mapDraws('held');

    await switchPhoneTo('light');

    await waitFor(() =>
      expect(mapDrawings().map(({ dark }) => dark)).toEqual([true, false]),
    );
    expect(mapPictureShown()).toBeNull();
    expect(mapHeight()).toBe(160);
    await answerDrawing(1, 'drawn');
    await waitFor(() =>
      expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[1])),
    );
  });

  test.each([
    ['drawn', 'drawn' as const],
    ['not drawn', NO_NETWORK],
  ])(
    '[LEDGER-267.1] keeps the light map when the dark one asked for before the change answers later, %s',
    async (_, late) => {
      fakePhoneAppearance('dark');
      await startExpenses();
      await addCoffee();
      mapDraws('held');
      await openDetailsWithMap('Coffee');
      await switchPhoneTo('light');
      await waitFor(() =>
        expect(mapDrawings().map(({ dark }) => dark)).toEqual([true, false]),
      );

      await answerDrawing(1, 'drawn');
      await answerDrawing(0, late);

      expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[1]));
    },
  );

  test('[LEDGER-267.1] draws the map again where the store moved on Edit Expense, never shows the old one, and shows none once the store has no location', async () => {
    await startExpenses();
    await addCoffee();
    mapDraws('held');
    await openDetailsWithMap('Coffee');

    await editStoreTo(ELEPHANT_MOUNTAIN);
    await layOutMap();
    const there = drawingAt(ELEPHANT_MOUNTAIN);
    expect(there).toBeGreaterThan(0);
    await answerDrawing(there, 'drawn');
    await answerDrawing(0, 'drawn');
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[there]));
    expect(detailMapAsRead().name).toBe('Map of Elephant Mountain');

    await editStoreTo('Night market stall');

    expect(detailMap()).toBeNull();
    expect(viewsOfHeight(160)).toEqual([]);
  });

  test('[LEDGER-267.1] shows the map drawn for the old location no more once the store moved on Edit Expense: blank until the new one is drawn', async () => {
    await startExpenses();
    await addCoffee();
    await openDetailsWithMap('Coffee');
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
    mapDraws('held');

    await editStoreTo(ELEPHANT_MOUNTAIN);
    await layOutMap();

    const there = drawingAt(ELEPHANT_MOUNTAIN);
    expect(there).toBeGreaterThan(0);
    expect(mapPictureShown()).toBeNull();
    expect(mapHeight()).toBe(160);
    await answerDrawing(there, 'drawn');
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[there]));
  });

  test('[LEDGER-267.1] draws the map as wide as the card on a phone whose card is not 361 points wide', async () => {
    await startExpenses();
    await addCoffee();
    await openDetails('Coffee');

    await layOutMap(343);

    expect(mapDrawings()).toEqual([
      {
        latitude: 25.033964,
        longitude: 121.564468,
        meters: 300,
        width: 343,
        height: 160,
        dark: false,
      },
    ]);
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
  });

  test('[LEDGER-267.1] keeps the map blank, 160 points high, until it is drawn', async () => {
    await startExpenses();
    await addCoffee();
    mapDraws('held');

    await openDetailsWithMap('Coffee');

    expect(mapDrawings()).toHaveLength(1);
    expect(detailMap()).not.toBeNull();
    expect(mapPictureShown()).toBeNull();
    expect(mapHeight()).toBe(160);
    await answerDrawing(0, 'drawn');
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
    expect(mapHeight()).toBe(160);
  });

  test('[LEDGER-267.1] draws the map again each time the details open, keeping none from before', async () => {
    await startExpenses();
    await addCoffee();
    await openDetailsWithMap('Coffee');
    expect(mapPictureShown()).not.toBeNull();
    await goBackFromDetails();
    mapDraws('held');

    await openDetailsWithMap('Coffee');

    expect(mapDrawings()).toHaveLength(2);
    expect(mapPictureShown()).toBeNull();
    await answerDrawing(1, NO_NETWORK);
    expect(detailMap()).toBeNull();
  });

  test('[LEDGER-267.1] shows the map on the details of a group expense and on the read-only details on Trash', async () => {
    await startWithGroups(BRISBANE);
    await addDinnerAt(STARBUCKS_101);
    await addCoffee();
    await openDetailsWithMap('Dinner');
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
    await goBackFromDetails();
    await deleteByAction('Coffee');

    await openTrash();
    await openTrashed('Coffee');
    const trashed = expenseScreen('Settings');
    await layOutMap(CARD_WIDTH, trashed);

    expect(mapDrawings()).toHaveLength(2);
    expect(mapDrawings()[1]).toMatchObject({
      latitude: 25.033964,
      longitude: 121.564468,
    });
    expect(mapPictureShown(trashed)).toBe(pictureUri(mapDrawings()[1]));
  });

  test('[LEDGER-267.1] shows and draws no map for a store with no location', async () => {
    await startExpenses();
    await addExpenseAt('Night market stall', { title: 'Snack' });

    await openDetails('Snack');

    expect(detailMap()).toBeNull();
    expect(mapDrawings()).toEqual([]);
  });
});

// A map that cannot be drawn

describe('LEDGER-268.1', () => {
  test('[LEDGER-268.1] shows the Store row and the address with no map and no alert when the map cannot be drawn, and the link still works', async () => {
    await startExpenses();
    await addCoffee();
    mapDraws(NO_NETWORK);

    await openDetailsWithMap('Coffee');

    expect(detailMap()).toBeNull();
    const expected = [
      'Food & Dining',
      'Store',
      'Starbucks Taipei 101',
      TAIPEI_101_ADDRESS,
    ];
    expect(shownInOrder(detailLines(), expected)).toEqual(expected);
    expect(viewsOfHeight(160)).toEqual([]);
    expect(alerts.shown()).toEqual([]);
    await tapDetailStore();
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
  });

  test('[LEDGER-268.1] lets the link show the card while the map is still being drawn', async () => {
    await startExpenses();
    await addCoffee();
    mapDraws('held');
    await openDetailsWithMap('Coffee');

    await tapDetailStore();

    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
  });

  test.each([
    ['still being drawn', 'held' as const],
    ['not drawn', NO_NETWORK],
  ])(
    '[LEDGER-268.1] opens Edit Expense from the details while the map is %s',
    async (_, drawing) => {
      await startExpenses();
      await addCoffee();
      mapDraws(drawing);
      await openDetailsWithMap('Coffee');

      await pressEdit();

      await waitFor(() => expect(formTitle()).toBe('Edit Expense'));
    },
  );
});

// The card of the place

describe('LEDGER-269.3', () => {
  test('[LEDGER-269.3] searches 500 metres around the store for its name once and shows the card of the place found there', async () => {
    await startExpenses();
    await addCoffee();
    await openDetails('Coffee');
    const searches = searchesFromNow();

    await tapDetailStore();

    expect(searches()).toEqual([SEARCH_FOR_101]);
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    expect(openedUrls()).toEqual([]);
  });

  test('[LEDGER-269.3] shows the card of the place nearest the store', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, [
      northOf101(120),
      northOf101(40),
      northOf101(300),
    ]);
    await openDetails('Coffee');

    await tapDetailStore();

    expect(placeCards()).toEqual([placeAt(northOf101(40))]);
  });

  test('[LEDGER-269.3] shows the card of the place at the store whatever its name', async () => {
    await startExpenses();
    await addCoffee();
    const renamed = { ...STARBUCKS_101, name: '星巴克 台北101' };
    mapFinds(STARBUCKS_101.name, [renamed]);
    await openDetails('Coffee');

    await tapDetailStore();

    expect(placeCards()).toEqual([placeAt(renamed)]);
    expect(openedUrls()).toEqual([]);
  });

  test('[LEDGER-269.3] shows the card of a place 145 metres due east of the store', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, [eastOf101(145)]);
    await openDetails('Coffee');

    await tapDetailStore();

    expect(placeCards()).toEqual([placeAt(eastOf101(145))]);
    expect(openedUrls()).toEqual([]);
  });

  test('[LEDGER-269.3] [LEDGER-264.5] opens Maps instead of the card of a place 155 metres due east of the store', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, [eastOf101(155)]);
    await openDetails('Coffee');

    await tapDetailStore();

    expect(placeCards()).toEqual([]);
    await waitFor(() => expect(openedUrls()).toEqual([AT_101]));
  });

  test('[LEDGER-269.3] [LEDGER-271.1] shows the card from a press on the map once its picture is drawn, as from the link', async () => {
    await startExpenses();
    await addCoffee();
    await openDetailsWithMap('Coffee');
    expect(mapPictureShown()).toBe(pictureUri(mapDrawings()[0]));
    const searches = searchesFromNow();

    await tapDetailMap();

    expect(searches()).toEqual([SEARCH_FOR_101]);
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    expect(openedUrls()).toEqual([]);
  });

  test('[LEDGER-269.3] shows the card from a press on the map, as from the link', async () => {
    await startExpenses();
    await addCoffee();
    await openDetails('Coffee');
    const searches = searchesFromNow();

    await pressDetailMap();

    expect(searches()).toEqual([SEARCH_FOR_101]);
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
  });

  test('[LEDGER-269.3] shows the card from the details of a group expense and from the read-only details on Trash', async () => {
    await startWithGroups(BRISBANE);
    await addDinnerAt(STARBUCKS_101);
    await addCoffee();
    await openDetails('Dinner');
    await tapDetailStore();
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    await goBackFromDetails();
    await deleteByAction('Coffee');

    await openTrash();
    await openTrashed('Coffee');
    await tapDetailStore(expenseScreen('Settings'));

    expect(placeCards()).toEqual([
      placeAt(STARBUCKS_101),
      placeAt(STARBUCKS_101),
    ]);
    expect(openedUrls()).toEqual([]);
  });

  test.each([
    [
      'goes back to the list',
      'the place is found',
      goBackFromDetails,
      [STARBUCKS_101],
    ],
    [
      'goes back to the list',
      'the search fails',
      goBackFromDetails,
      NO_NETWORK,
    ],
    ['opens Edit Expense', 'the place is found', openEdit, [STARBUCKS_101]],
    ['opens Edit Expense', 'the search fails', openEdit, NO_NETWORK],
  ] as const)(
    '[LEDGER-269.3] [LEDGER-264.5] shows no card and opens no Maps when the user %s before the search answers and %s',
    async (_, __, leave, answer) => {
      await startExpenses();
      await addCoffee();
      mapFinds(STARBUCKS_101.name, 'held');
      await openDetails('Coffee');
      const pressing = await startTapDetailStore();

      await leave();
      await answerSearch(
        mapSearches().length - 1,
        answer as MapPlace[] | Error,
      );
      await pressing.done;
      await settle();

      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([]);
    },
  );

  test.each([
    ['finds the place at the old store', [STARBUCKS_101]],
    ['finds no place within 150 metres of it', [eastOf101(155)]],
    ['fails', NO_NETWORK],
  ] as const)(
    '[LEDGER-269.3] [LEDGER-264.5] shows no card and opens no Maps when the store was changed on Edit Expense before the search answers, back on the details, and the search %s',
    async (_, answer) => {
      await startExpenses();
      await addCoffee();
      mapFinds(STARBUCKS_101.name, 'held');
      await openDetails('Coffee');
      const pressing = await startTapDetailStore();
      const search = mapSearches().length - 1;

      await editStoreTo(ELEPHANT_MOUNTAIN);
      expect(detailStoreAsRead().name).toBe('Open Elephant Mountain in Maps');
      await answerSearch(search, answer as MapPlace[] | Error);
      await pressing.done;
      await settle();

      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([]);
    },
  );

  test.each([
    ['finds the place at the old location', [STARBUCKS_101]],
    ['fails', NO_NETWORK],
  ] as const)(
    '[LEDGER-269.3] [LEDGER-264.5] shows no card and opens no Maps when the store was changed to one of the same name and address at another location before the search answers, and the search %s',
    async (_, answer) => {
      await startExpenses();
      await addCoffee();
      mapFinds(STARBUCKS_101.name, 'held');
      await openDetails('Coffee');
      const pressing = await startTapDetailStore();
      const search = mapSearches().length - 1;

      // Only the location differs: the name on the details is the same as when it was pressed.
      await editStoreTo(northOf101(300));
      expect(detailStoreAsRead().name).toBe(
        'Open Starbucks Taipei 101 in Maps',
      );
      await answerSearch(search, answer as MapPlace[] | Error);
      await pressing.done;
      await settle();

      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([]);
    },
  );

  test.each([
    ['finds the place at the store', [STARBUCKS_101]],
    ['finds no place within 150 metres of it', [eastOf101(155)]],
    ['fails', NO_NETWORK],
  ] as const)(
    '[LEDGER-269.3] [LEDGER-264.5] shows no card and opens no Maps when the store was changed to one of the same name and location with another address before the search answers, and the search %s',
    async (_, answer) => {
      await startExpenses();
      await addCoffee();
      mapFinds(STARBUCKS_101.name, 'held');
      await openDetails('Coffee');
      const pressing = await startTapDetailStore();
      const search = mapSearches().length - 1;

      // Only the address differs: the name on the details and the place on the map are the same as when it was pressed.
      await editStoreTo({ ...STARBUCKS_101, address: ANOTHER_ADDRESS });
      expect(detailStoreAsRead().name).toBe(
        'Open Starbucks Taipei 101 in Maps',
      );
      expect(within(detailScreen()).getByText(ANOTHER_ADDRESS)).toBeTruthy();
      await answerSearch(search, answer as MapPlace[] | Error);
      await pressing.done;
      await settle();

      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([]);
    },
  );

  test('[LEDGER-269.3] shows the card when the user opened Edit Expense and cancelled it, back on the details with the same store before the search answers', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    await openDetails('Coffee');
    const pressing = await startTapDetailStore();
    const search = mapSearches().length - 1;

    // The details left the top and came back: only where they are when the search answers counts.
    await openEdit();
    await press('Cancel');
    await expectFormClosed();
    await answerSearch(search, [STARBUCKS_101]);
    await pressing.done;
    await settle();

    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    expect(openedUrls()).toEqual([]);
  });

  test.each([
    ['finds the place at the old store', [STARBUCKS_101]],
    ['fails', NO_NETWORK],
  ] as const)(
    '[LEDGER-269.3] [LEDGER-264.5] shows no card and opens no Maps when the store was taken off on Edit Expense before the search answers, and the search %s',
    async (_, answer) => {
      await startExpenses();
      await addCoffee();
      mapFinds(STARBUCKS_101.name, 'held');
      await openDetails('Coffee');
      const pressing = await startTapDetailStore();
      const search = mapSearches().length - 1;

      await openEdit();
      await removeStore();
      await press('Save');
      await expectFormClosed();
      expect(detailStore()).toBeNull();
      await answerSearch(search, answer as MapPlace[] | Error);
      await pressing.done;
      await settle();

      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([]);
    },
  );
});

// When no card shows

describe('LEDGER-264.5', () => {
  test('[LEDGER-264.5] opens Maps from the link and the map without searching on an iOS that cannot show cards', async () => {
    phoneShowsNoPlaceCards();
    await startExpenses();
    await addCoffee();
    await openDetails('Coffee');
    const searches = searchesFromNow();

    await tapDetailStore();
    await waitFor(() => expect(openedUrls()).toEqual([AT_101]));
    await pressDetailMap();

    await waitFor(() => expect(openedUrls()).toEqual([AT_101, AT_101]));
    expect(searches()).toEqual([]);
    expect(placeCards()).toEqual([]);
  });

  test('[LEDGER-264.5] opens Maps, with no alert, when the search for the card fails, and brings the link and the map back', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, NO_NETWORK);
    await openDetails('Coffee');

    await tapDetailStore();

    await waitFor(() => expect(openedUrls()).toEqual([AT_101]));
    expect(placeCards()).toEqual([]);
    expect(alerts.shown()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-264.5] opens Maps once when the system does not show the card of the place found, and brings the link and the map back', async () => {
    await startExpenses();
    await addCoffee();
    mapShows(new Error('The place could not be shown'));
    await openDetails('Coffee');

    await tapDetailStore();

    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    await waitFor(() => expect(openedUrls()).toEqual([AT_101]));
    expect(alerts.shown()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-264.5] opens Maps for a store with no location when the phone has no network, searching nothing', async () => {
    await startExpenses();
    await addExpenseAt('Night market stall', { title: 'Snack' });
    phoneHasNoNetwork();
    await openDetails('Snack');
    const searches = searchesFromNow();

    await tapDetailStore();

    expect(openedUrls()).toEqual([
      'https://maps.apple.com/?q=Night%20market%20stall',
    ]);
    expect(searches()).toEqual([]);
  });
});

// While the card is on its way

describe('LEDGER-270.3', () => {
  test('[LEDGER-270.3] fades and disables the link and the map until the search answers and Maps opens', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    await openDetails('Coffee');
    expect(detailStoreLook()).toEqual(NOT_FADED);
    const searches = searchesFromNow();

    const first = await startTapDetailStore();
    expect(detailStoreLook()).toEqual(FADED);
    const again = [
      await startTapDetailStore(),
      await startTapDetailText('Store'),
      await startPressDetailMap(),
    ];
    expect(searches()).toHaveLength(1);
    await answerSearch(mapSearches().length - 1, []);
    await Promise.all([first, ...again].map(({ done }) => done));

    await waitFor(() => expect(openedUrls()).toEqual([AT_101]));
    expect(detailStoreLook()).toEqual(NOT_FADED);
    expect(searches()).toHaveLength(1);
  });

  test('[LEDGER-270.3] keeps the link and the map faded and disabled until the card shows', async () => {
    await startExpenses();
    await addCoffee();
    mapShows('held');
    await openDetails('Coffee');
    const searches = searchesFromNow();

    const first = await startPressDetailMap();
    expect(placeCards()).toHaveLength(1);
    expect(detailStoreLook()).toEqual(FADED);
    const again = await startTapDetailStore();
    expect(searches()).toHaveLength(1);
    expect(placeCards()).toHaveLength(1);

    await answerShowing(0, 'shown');
    await Promise.all([first.done, again.done]);

    expect(detailStoreLook()).toEqual(NOT_FADED);
    expect(openedUrls()).toEqual([]);
  });

  test('[LEDGER-270.3] brings the link and the map back when the search answered while Edit Expense was open', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    await openDetails('Coffee');
    const pressing = await startTapDetailStore();
    await openEdit();
    await answerSearch(mapSearches().length - 1, [STARBUCKS_101]);
    await pressing.done;
    await press('Cancel');
    await expectFormClosed();
    expect(placeCards()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-270.3] fades and disables the whole Store row, Store with the name, and the map while the card is on its way, not the address', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    await openDetailsWithMap('Coffee');

    const pressing = await startTapDetailStore();

    expect(detailStoreLook()).toEqual(FADED);
    const faded = { faded: true, disabled: true };
    expect(detailTextLook('Store')).toEqual(faded);
    expect(detailTextLook('Starbucks Taipei 101')).toEqual(faded);
    expect(detailTextLook(TAIPEI_101_ADDRESS)).toEqual({
      faded: false,
      disabled: false,
    });
    await answerSearch(mapSearches().length - 1, [STARBUCKS_101]);
    await pressing.done;
    expect(detailTextLook('Store')).toEqual({ faded: false, disabled: false });
  });

  test('[LEDGER-270.3] [LEDGER-269.3] brings back the link and the map of the store now shown once the search for the store pressed before the change answers, and a press then shows its card', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    await openDetails('Coffee');
    const pressing = await startTapDetailStore();
    const search = mapSearches().length - 1;
    await editStoreTo(ELEPHANT_MOUNTAIN);

    await answerSearch(search, [STARBUCKS_101]);
    await pressing.done;
    await settle();

    expect(detailMapAsRead().name).toBe('Map of Elephant Mountain');
    expect(detailStoreLook()).toEqual(NOT_FADED);
    const searches = searchesFromNow();
    await tapDetailStore();
    expect(searches()).toEqual([
      {
        text: 'Elephant Mountain',
        center: { latitude: 25.027222, longitude: 121.576944 },
        meters: 500,
      },
    ]);
    expect(placeCards()).toEqual([placeAt(ELEPHANT_MOUNTAIN)]);
    expect(openedUrls()).toEqual([]);
  });
});

// With no network

describe('LEDGER-418.1', () => {
  test("[LEDGER-418.1] opens Maps at once from the store's row, without searching the map, when the phone has no network", async () => {
    await startExpenses();
    await addCoffee();
    // A search would never answer: only an app that does not search opens Maps.
    mapFinds(STARBUCKS_101.name, 'held');
    phoneHasNoNetwork();
    await openDetails('Coffee');
    const searches = searchesFromNow();
    const pressed = Date.now();

    await tapDetailStore();

    expect(openedUrls()).toEqual([AT_101]);
    expect(Date.now() - pressed).toBe(0);
    expect(searches()).toEqual([]);
    expect(placeCards()).toEqual([]);
    expect(alerts.shown()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
    await wait(10_000);
    expect(openedUrls()).toEqual([AT_101]);
  });

  test('[LEDGER-418.1] opens Maps at once from the map, still blank, without searching, when the phone has no network', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    mapDraws('held');
    phoneHasNoNetwork();
    await openDetailsWithMap('Coffee');
    const searches = searchesFromNow();

    await pressDetailMap();

    expect(openedUrls()).toEqual([AT_101]);
    expect(searches()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-418.1] [LEDGER-269.3] goes by the network at each press: Maps with none, then the card of the place once it is back', async () => {
    await startExpenses();
    await addCoffee();
    phoneHasNoNetwork();
    await openDetails('Coffee');
    const searches = searchesFromNow();
    const asked = networkChecks();
    await tapDetailStore();
    expect(openedUrls()).toEqual([AT_101]);
    expect(searches()).toEqual([]);
    expect(networkChecks()).toBeGreaterThan(asked);
    const askedAgain = networkChecks();

    phoneHasNetwork();
    await tapDetailStore();

    // The second press asked anew: it did not go by the first press's answer.
    expect(networkChecks()).toBeGreaterThan(askedAgain);
    expect(searches()).toEqual([SEARCH_FOR_101]);
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    expect(openedUrls()).toEqual([AT_101]);
  });

  test('[LEDGER-418.1] opens Maps at once from the read-only details on Trash when the phone has no network', async () => {
    await startExpenses();
    await addCoffee();
    await deleteByAction('Coffee');
    await openTrash();
    await openTrashed('Coffee');
    const trashed = expenseScreen('Settings');
    mapFinds(STARBUCKS_101.name, 'held');
    phoneHasNoNetwork();
    const searches = searchesFromNow();

    await tapDetailStore(trashed);

    expect(openedUrls()).toEqual([AT_101]);
    expect(searches()).toEqual([]);
  });
});

// At most 3 seconds for the search

describe('LEDGER-419.1', () => {
  /** Presses the store's row on Coffee's details, the search for its card held; `at(ms)` then moves the clock to `ms` after the press. */
  async function pressWithSearchHeld() {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    await openDetails('Coffee');
    const searches = searchesFromNow();
    const pressing = await startTapDetailStore();
    const pressed = Date.now();
    const search = mapSearches().length - 1;
    return {
      pressing,
      searches,
      search,
      /** Moves the clock to `ms` milliseconds after the press. */
      at: async (ms: number) => {
        const passed = Date.now() - pressed;
        expect(passed).toBeLessThanOrEqual(ms);
        await wait(ms - passed);
      },
    };
  }

  test('[LEDGER-419.1] [LEDGER-269.3] shows the card of a place the search finds 2,900 ms after the press, and opens no Maps at 3 seconds or later', async () => {
    const { pressing, searches, search, at } = await pressWithSearchHeld();
    expect(searches()).toEqual([SEARCH_FOR_101]);

    await at(2_900);
    await answerSearch(search, [STARBUCKS_101]);
    await pressing.done;

    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    await at(10_000);
    expect(openedUrls()).toEqual([]);
    expect(placeCards()).toHaveLength(1);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-419.1] [LEDGER-270.3] keeps the row and the map faded until 3,000 ms after the press, then opens Maps once and brings them back, when the search never answers', async () => {
    const { searches, at } = await pressWithSearchHeld();

    await at(2_999);
    expect(openedUrls()).toEqual([]);
    expect(detailStoreLook()).toEqual(FADED);
    await at(3_000);

    expect(openedUrls()).toEqual([AT_101]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
    expect(placeCards()).toEqual([]);
    expect(alerts.shown()).toEqual([]);
    await at(60_000);
    expect(openedUrls()).toEqual([AT_101]);
    expect(searches()).toHaveLength(1);
  });

  test.each([
    ['finds the place', [STARBUCKS_101]],
    ['fails', NO_NETWORK],
    ['finds no place near', [northOf101(300)]],
  ])(
    '[LEDGER-419.1] shows no card and opens Maps no second time when the search %s 3,100 ms after the press',
    async (_, answer) => {
      const { pressing, search, at } = await pressWithSearchHeld();
      await at(3_000);
      expect(openedUrls()).toEqual([AT_101]);

      await at(3_100);
      await answerSearch(search, answer);
      await pressing.done;
      await at(10_000);

      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([AT_101]);
      expect(detailStoreLook()).toEqual(NOT_FADED);
    },
  );

  test('[LEDGER-419.1] [LEDGER-264.5] opens Maps once, when the search fails 1,000 ms after the press, and not again at 3 seconds', async () => {
    const { pressing, search, at } = await pressWithSearchHeld();

    await at(1_000);
    expect(openedUrls()).toEqual([]);
    await answerSearch(search, NO_NETWORK);
    await pressing.done;
    expect(openedUrls()).toEqual([AT_101]);
    expect(detailStoreLook()).toEqual(NOT_FADED);

    await at(10_000);
    expect(openedUrls()).toEqual([AT_101]);
  });

  test('[LEDGER-419.1] [LEDGER-270.3] waits for a card that takes longer than 3 seconds to show once the search has answered in time', async () => {
    await startExpenses();
    await addCoffee();
    mapFinds(STARBUCKS_101.name, 'held');
    mapShows('held');
    await openDetails('Coffee');
    const pressing = await startPressDetailMap();
    const search = mapSearches().length - 1;
    await wait(1_000);
    await answerSearch(search, [STARBUCKS_101]);
    expect(placeCards()).toHaveLength(1);

    await wait(3_000);

    expect(openedUrls()).toEqual([]);
    expect(detailStoreLook()).toEqual(FADED);
    await answerShowing(0, 'shown');
    await pressing.done;
    expect(detailStoreLook()).toEqual(NOT_FADED);
    expect(openedUrls()).toEqual([]);
  });

  test('[LEDGER-419.1] [LEDGER-270.3] opens nothing when Edit Expense is open 3 seconds after the press, and the row and the map are back once it is cancelled', async () => {
    const { at } = await pressWithSearchHeld();
    await at(1_000);
    await openEdit();

    await at(3_000);
    expect(openedUrls()).toEqual([]);
    await at(4_000);
    await press('Cancel');
    await expectFormClosed();

    expect(openedUrls()).toEqual([]);
    expect(placeCards()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-419.1] [LEDGER-270.3] opens nothing at 3 seconds when the store was changed on Edit Expense and the details are back on top, with the new store not faded, and nothing when the search then answers', async () => {
    const { pressing, search, at } = await pressWithSearchHeld();
    await at(1_000);
    await editStoreTo(ELEPHANT_MOUNTAIN);
    expect(detailStoreAsRead().name).toBe('Open Elephant Mountain in Maps');

    await at(3_000);

    expect(openedUrls()).toEqual([]);
    expect(placeCards()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
    await at(4_000);
    await answerSearch(search, [STARBUCKS_101]);
    await pressing.done;
    await at(10_000);
    expect(openedUrls()).toEqual([]);
    expect(placeCards()).toEqual([]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test.each([
    ['that it has one', true],
    ['that it has none', false],
  ])(
    '[LEDGER-419.1] [LEDGER-270.3] opens Maps once 3,000 ms after the press, without searching, when the phone has not said by then whether it has a network, and nothing when it then says %s',
    async (_said, online) => {
      networkAnswers('held');
      const { pressing, searches, at } = await pressWithSearchHeld();

      await at(2_999);
      expect(openedUrls()).toEqual([]);
      expect(detailStoreLook()).toEqual(FADED);
      await at(3_000);

      expect(openedUrls()).toEqual([AT_101]);
      expect(detailStoreLook()).toEqual(NOT_FADED);
      expect(searches()).toEqual([]);
      expect(alerts.shown()).toEqual([]);
      await at(4_000);
      await answerNetworkCheck(0, online);
      await pressing.done;
      await at(10_000);
      expect(searches()).toEqual([]);
      expect(placeCards()).toEqual([]);
      expect(openedUrls()).toEqual([AT_101]);
      expect(detailStoreLook()).toEqual(NOT_FADED);
    },
  );

  test('[LEDGER-419.1] [LEDGER-270.3] opens Maps once 3,000 ms after the press, not later, when the phone says that it has a network 2,000 ms after the press and the search then never answers', async () => {
    networkAnswers('held');
    const { searches, at } = await pressWithSearchHeld();
    await at(2_000);
    expect(searches()).toEqual([]);
    await answerNetworkCheck(0, true);
    expect(searches()).toEqual([SEARCH_FOR_101]);

    await at(2_999);
    expect(openedUrls()).toEqual([]);
    expect(detailStoreLook()).toEqual(FADED);
    await at(3_000);

    expect(openedUrls()).toEqual([AT_101]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
    expect(placeCards()).toEqual([]);
    expect(alerts.shown()).toEqual([]);
    await at(60_000);
    expect(openedUrls()).toEqual([AT_101]);
    expect(searches()).toHaveLength(1);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });

  test('[LEDGER-419.1] [LEDGER-269.3] searches the map and shows the card of the place when asking whether the phone has a network fails', async () => {
    networkAnswers(new Error('The network could not be read'));
    await startExpenses();
    await addCoffee();
    await openDetails('Coffee');
    const searches = searchesFromNow();
    const asked = networkChecks();

    await tapDetailStore();

    expect(searches()).toEqual([SEARCH_FOR_101]);
    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    expect(openedUrls()).toEqual([]);
    expect(alerts.shown()).toEqual([]);
    // The app did ask, and was told nothing.
    expect(networkChecks()).toBeGreaterThan(asked);
  });

  test('[LEDGER-419.1] [LEDGER-270.3] lets a press after the 3 seconds search again, whose card shows, while the first search answering in between shows none and leaves the row faded', async () => {
    const { pressing, searches, search, at } = await pressWithSearchHeld();
    await at(3_000);
    expect(openedUrls()).toEqual([AT_101]);
    await at(10_000);

    const second = await startTapDetailStore();
    expect(searches()).toHaveLength(2);
    expect(detailStoreLook()).toEqual(FADED);
    await at(11_000);
    await answerSearch(search, [STARBUCKS_101]);
    await pressing.done;
    expect(placeCards()).toEqual([]);
    expect(detailStoreLook()).toEqual(FADED);
    await at(12_000);
    await answerSearch(search + 1, [STARBUCKS_101]);
    await second.done;

    expect(placeCards()).toEqual([placeAt(STARBUCKS_101)]);
    expect(openedUrls()).toEqual([AT_101]);
    expect(detailStoreLook()).toEqual(NOT_FADED);
  });
});

// The map read aloud

describe('LEDGER-271.1', () => {
  test('[LEDGER-271.1] reads the map as a button named Map of <name>, <address>, before and after it is drawn', async () => {
    await startExpenses();
    await addCoffee();

    await openDetails('Coffee');

    expect(mapPictureShown()).toBeNull();
    expect(detailMapAsRead()).toEqual({
      name: `Map of Starbucks Taipei 101, ${TAIPEI_101_ADDRESS}`,
      role: 'button',
    });
    expect(detailMap()!.props.accessible).not.toBe(false);
    await layOutMap();
    expect(mapPictureShown()).not.toBeNull();
    expect(detailMapAsRead()).toEqual({
      name: `Map of Starbucks Taipei 101, ${TAIPEI_101_ADDRESS}`,
      role: 'button',
    });
    expect(detailMap()!.props.accessible).not.toBe(false);
  });

  test('[LEDGER-271.1] reads the map of a store with no address as Map of <name>', async () => {
    await startExpenses();
    await addExpenseAt(ELEPHANT_MOUNTAIN, { title: 'Hike' });

    await openDetails('Hike');

    expect(detailMapAsRead()).toEqual({
      name: 'Map of Elephant Mountain',
      role: 'button',
    });
    expect(detailMap()!.props.accessible).not.toBe(false);
  });
});

type HostView = ReturnType<typeof detailScreen>;

/** Opens Edit Expense from the open details. */
async function openEdit() {
  await pressEdit();
  await waitFor(() => expect(formTitle()).toBe('Edit Expense'));
}

/** The smallest view around both `one` and `other`. */
function around(one: HostView, other: HostView) {
  const outer = new Set<HostView>();
  for (let node: HostView | null = one; node; node = node.parent)
    outer.add(node);
  for (let node: HostView | null = other; node; node = node.parent)
    if (outer.has(node)) return node;
  throw new Error('The two views are not in one tree');
}
