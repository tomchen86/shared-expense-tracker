import { Linking, StyleSheet } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import type { MapCenter, MapPlace } from '../../src/ledger/map-search';
import {
  expectFormClosed,
  fillForm,
  formScreen,
  menuField,
  menuOptions,
  nameOf,
  openNewExpense,
  presentedScreen,
  press,
  pressInMenu,
  type ExpenseInput,
} from './ledger-expense-app';
import { detailScreen } from './ledger-expense-list-app';
import {
  barAction,
  barTitled,
  pressOnBar,
  swipeDown,
} from './group-details-app';
import { settle } from './shell-appearance-app';

// The store of an expense (LEDGER-252.2 to LEDGER-265.1). The Store row is a system
// menu on iOS, as the form's other lists are (LEDGER-100.3): the tests read what the
// form gives its ui/ MenuField and choose as the menu does (ledger-expense-app). The
// Store sheet's search field is a text field in the sheet's content, not a system
// search bar. The tests stand in for Apple Maps through ledger/map-search, the one
// module the app searches the map with: each search is recorded, with the text and the
// center it was given, and answered with the places set for its text, none unless set,
// or held until the test answers it. They stand in for the Maps app through React
// Native's Linking.openURL, whose URLs they record.

type HostView = ReturnType<typeof formScreen>;

// The map

interface Search {
  text: string;
  center: MapCenter | undefined;
  resolve: (places: MapPlace[]) => void;
  reject: (error: Error) => void;
}

type Answer = MapPlace[] | Error | 'held';

const map = {
  searches: [] as Search[],
  answers: new Map<string, Answer>(),
  otherwise: [] as Answer,
};

export function resetMap() {
  map.searches = [];
  map.answers = new Map();
  map.otherwise = [];
}

/** Has the map answer a search for `text` with `answer`: places, a failure, or nothing until `answerSearch`. */
export function mapFinds(text: string, answer: Answer) {
  map.answers.set(text, answer);
}

/** A failed search, as the map reports one with no network. */
export const NO_NETWORK = new Error(
  'The Internet connection appears to be offline.',
);

/** The searches the app sent, in order: the text and the center. */
export const mapSearches = () =>
  map.searches.map(({ text, center }) => ({ text, center }));

/** Answers the held search number `index` (from 0) with `answer`. */
export async function answerSearch(index: number, answer: MapPlace[] | Error) {
  const search = map.searches[index];
  await act(async () => {
    if (answer instanceof Error) search.reject(answer);
    else search.resolve(answer);
  });
  await settle();
}

/** What ledger/map-search's searchMapPlaces does in the tests. */
export function searchMapPlacesForTests(
  text: string,
  center?: MapCenter,
): Promise<MapPlace[]> {
  return new Promise((resolve, reject) => {
    map.searches.push({ text, center, resolve, reject });
    const answer = map.answers.get(text) ?? map.otherwise;
    if (answer === 'held') return;
    if (answer instanceof Error) reject(answer);
    else resolve(answer);
  });
}

// Places

export const TAIPEI_101_ADDRESS =
  'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110';

export const STARBUCKS_101: MapPlace = {
  name: 'Starbucks Taipei 101',
  address: TAIPEI_101_ADDRESS,
  latitude: 25.033964,
  longitude: 121.564468,
};

export const STARBUCKS_A11: MapPlace = {
  name: 'Starbucks Xinyi A11',
  address: 'No. 11, Songshou Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.036041,
  longitude: 121.567027,
};

/** The Starbucks on Xinyi Road. */
export const STARBUCKS_XINYI: MapPlace = {
  name: 'Starbucks',
  address:
    'No. 68, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.032726,
  longitude: 121.568524,
};

/** The Starbucks on Nanjing East Road. */
export const STARBUCKS_NANJING: MapPlace = {
  name: 'Starbucks',
  address:
    'No. 133, Section 3, Nanjing East Road, Zhongshan District, Taipei City, Taiwan 104',
  latitude: 25.052118,
  longitude: 121.544213,
};

export const DIN_TAI_FUNG: MapPlace = {
  name: 'Din Tai Fung',
  address:
    "No. 194, Section 2, Xinyi Road, Da'an District, Taipei City, Taiwan 106",
  latitude: 25.033493,
  longitude: 121.529961,
};

/** A place the map knows with no address. */
export const ELEPHANT_MOUNTAIN: MapPlace = {
  name: 'Elephant Mountain',
  address: null,
  latitude: 25.027222,
  longitude: 121.576944,
};

/** A place's row in the Store sheet: `<name>, <address>`, or the name alone. */
export const placeName = (place: Pick<MapPlace, 'name' | 'address'>) =>
  place.address === null ? place.name : `${place.name}, ${place.address}`;

/** A store as the tests choose it: a place on the map, or a name typed in. */
export type StoreChoice = MapPlace | string;

// The Store row of the form

const inForm = () => within(formScreen());

export const SEARCH_STORES = 'Search Stores…';
export const NO_STORE = 'No Store';

/** The form's Store row, the ui/ MenuField it draws on iOS, if the form has one. */
export function storeRow() {
  try {
    return menuField('Store');
  } catch {
    return undefined;
  }
}

function storeRowOrThrow() {
  const row = storeRow();
  if (row === undefined) throw new Error('The form has no Store row');
  return row;
}

/** What the Store row shows on its right: the store's name, or None. */
export const storeRowValue = () => storeRowOrThrow().props.value;

/** Whether the Store row is disabled. */
export const isStoreRowDisabled = () =>
  storeRowOrThrow().props.disabled === true;

/** The text `shown` in the form, if the form shows it, such as the store's address. */
export const formText = (shown: string): HostView | null =>
  inForm().queryByText(shown);

/** The color the text `shown` is drawn in, in the form. */
export function colorInForm(shown: string) {
  const text = inForm().getByText(shown);
  return StyleSheet.flatten(text.props.style)?.color;
}

/** The Store menu, top to bottom, as [name, selected]; its last row is the action. */
export function storeMenu() {
  const { action } = storeRowOrThrow().props;
  return [
    ...menuOptions('Store'),
    ...(action ? [[action.label, false] as const] : []),
  ];
}

/** The names in the Store menu, top to bottom. */
export const storeMenuNames = () => storeMenu().map(([name]) => name);

/** Chooses `name` in the Store menu: a store, No Store, or Search Stores…. */
export async function chooseInStoreMenu(name: string) {
  const { props } = storeRowOrThrow();
  if (props.disabled) throw new Error('The Store menu is disabled');
  if (props.action?.label === name) {
    await act(async () => props.action!.onPress());
    await settle();
    return;
  }
  await pressInMenu('Store', name);
}

export const removeStore = () => chooseInStoreMenu(NO_STORE);

// The Store sheet

export const SEARCH_FIELD = 'Search stores';

/** The Store sheet's search field, if the sheet is open. */
export const storeSearchField = () => screen.queryByLabelText(SEARCH_FIELD);

export const isStoreSheetOpen = () => storeSearchField() !== null;

export const isStoreBarOpen = () => barTitled('Store') !== undefined;

/** The native screen the Store sheet is presented in. */
export function storeSheet(): HostView {
  const field = storeSearchField();
  const sheet = field && presentedScreen(field);
  if (!sheet) throw new Error('The Store sheet is not open');
  return sheet;
}

/** Chooses Search Stores… in the Store menu and waits for the Store sheet. */
export async function openStoreSheet() {
  await chooseInStoreMenu(SEARCH_STORES);
  await waitFor(() => expect(isStoreSheetOpen()).toBe(true));
  await settle();
}

export async function expectStoreSheetClosed() {
  await waitFor(() => expect(isStoreSheetOpen()).toBe(false));
  await settle();
}

/** Moves the faked clock on by `ms` milliseconds and lets the app answer. */
export async function wait(ms: number) {
  await act(async () => {
    jest.advanceTimersByTime(ms);
  });
  await settle();
}

/** Types `text` into the search field, then waits `ms`, 0.35 seconds unless said otherwise. */
export async function typeInSearch(text: string, ms = 350) {
  const field = storeSearchField();
  if (field === null) throw new Error('The Store sheet is not open');
  await fireEvent.changeText(field, text);
  if (ms > 0) await wait(ms);
  else await settle();
}

/** Presses return on the keyboard of the search field. */
export async function pressReturn() {
  const field = storeSearchField();
  if (field === null) throw new Error('The Store sheet is not open');
  await fireEvent(field, 'submitEditing', {
    nativeEvent: { text: field.props.value },
  });
  await settle();
}

const BAR_BUTTONS = ['Cancel', 'Done'];

/** The buttons in the Store sheet under the search field, top to bottom, by name. */
export const storeChoices = () =>
  within(storeSheet())
    .queryAllByRole('button')
    .map(nameOf)
    .filter((name) => !BAR_BUTTONS.includes(name));

/** Presses the last button in the Store sheet named `name`, and waits for the sheet to close. */
export async function pressStoreChoice(name: string) {
  const button = within(storeSheet())
    .queryAllByRole('button')
    .filter((candidate) => nameOf(candidate) === name)
    .at(-1);
  if (button === undefined)
    throw new Error(
      `The Store sheet has no ${name}: ${storeChoices().join(' | ')}`,
    );
  await fireEvent.press(button);
  await expectStoreSheetClosed();
}

/** Whether Done on the Store sheet's bar is disabled. */
export const isDoneDisabled = () => barAction('Store', 'Done').disabled;

export async function pressDone() {
  await pressOnBar('Store', 'Done');
  await expectStoreSheetClosed();
}

export async function cancelStoreSheet() {
  await pressOnBar('Store', 'Cancel');
  await expectStoreSheetClosed();
}

export async function swipeStoreSheetDown() {
  await swipeDown('Store');
  await expectStoreSheetClosed();
}

/** Chooses `store` in the open form through the Store sheet: a place the map finds for its name, or a name typed in and Done. */
export async function chooseStore(store: StoreChoice) {
  await openStoreSheet();
  if (typeof store === 'string') {
    await typeInSearch(store);
    await pressDone();
  } else {
    mapFinds(store.name, [store]);
    await typeInSearch(store.name);
    await pressStoreChoice(placeName(store));
  }
}

/** Adds an expense at `store` through New Expense: Coffee run for 8.75 unless `input` says otherwise. */
export async function addExpenseAt(
  store: StoreChoice,
  input: ExpenseInput = {},
) {
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee run', ...input });
  await chooseStore(store);
  await press('Add');
  await expectFormClosed();
}

// The details

const MAPS_LINK = /^Open .+ in Maps$/;

/** The store's link on the open details, or on `on`, a read-only details screen; null if it shows no store. */
export const detailStore = (on: HostView = detailScreen()): HostView | null =>
  within(on).queryByLabelText(MAPS_LINK);

function detailStoreOrThrow(on?: HostView) {
  const store = detailStore(on);
  if (store === null) throw new Error('The details show no store');
  return store;
}

/** How the store's link on the details is read: its name and role. */
export function detailStoreAsRead(on?: HostView) {
  const store = detailStoreOrThrow(on);
  return {
    name: nameOf(store),
    role: store.props.accessibilityRole ?? store.props.role,
  };
}

// The Maps app

/** Watches the URLs the app opens; call before the app starts. */
export function watchOpenedUrls() {
  return jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
}

/** The URLs the app opened, in order. */
export const openedUrls = () =>
  jest.mocked(Linking.openURL).mock.calls.map(([url]) => url);

/** Presses the store's link on the open details, or on `on`, and returns the URL it opened. */
export async function pressDetailStore(on?: HostView) {
  const before = openedUrls().length;
  await fireEvent.press(detailStoreOrThrow(on));
  await waitFor(() => expect(openedUrls().length).toBe(before + 1));
  await settle();
  return openedUrls()[before];
}

// Android: the Store row opens a sheet, and Search Stores… the Store sheet, each a
// Modal under a Store header (LEDGER-273.1 to LEDGER-275.1). The search field and the
// details are found as on iOS.

/** The form's Store row on Android, its button, if the form has one. */
export const androidStoreRow = (): HostView | null =>
  inForm().queryByRole('button', { name: /^Store, / });

/** The open sheets titled Store on Android: the Modal around each Store header. */
function androidStoreSheets(): HostView[] {
  return screen.queryAllByRole('header', { name: 'Store' }).map((header) => {
    for (let outer = header.parent; outer; outer = outer.parent)
      if (String(outer.type) === 'Modal') return outer;
    throw new Error('A Store header outside a sheet');
  });
}

const hasSearchField = (sheet: HostView) =>
  within(sheet).queryByLabelText(SEARCH_FIELD) !== null;

/** The open sheet of the Store row on Android, the Store menu. */
export const androidStoreMenu = () =>
  androidStoreSheets().find((sheet) => !hasSearchField(sheet));

/** The open Store sheet on Android, with its search field. */
export const androidStoreSearch = () =>
  androidStoreSheets().find(hasSearchField);

function sheetOrThrow(sheet: HostView | undefined, what: string) {
  if (sheet === undefined) throw new Error(`The ${what} is not open`);
  return sheet;
}

/** The buttons of `sheet` under its bar, top to bottom, as [name, selected]. */
function rowsOf(sheet: HostView) {
  return within(sheet)
    .queryAllByRole('button')
    .filter((button) => !BAR_BUTTONS.includes(nameOf(button)))
    .map(
      (button) =>
        [
          nameOf(button),
          button.props.accessibilityState?.selected === true,
        ] as const,
    );
}

/** The names of the buttons on the bar of `sheet`. */
export const androidBarButtons = (sheet: HostView) =>
  within(sheet)
    .queryAllByRole('button')
    .map(nameOf)
    .filter((name) => BAR_BUTTONS.includes(name));

/** Presses the Store row on Android and waits for its sheet. */
export async function openAndroidStoreMenu() {
  const row = androidStoreRow();
  if (row === null) throw new Error('The form has no Store row');
  await fireEvent.press(row);
  await waitFor(() => expect(androidStoreMenu()).toBeDefined());
  await settle();
}

/** The Store menu's rows on Android, top to bottom, as [name, selected]. */
export const androidStoreMenuRows = () =>
  rowsOf(sheetOrThrow(androidStoreMenu(), 'Store menu'));

/** Presses the button named `name` in the Store menu on Android, and waits for the menu to close. */
export async function pressInAndroidStoreMenu(name: string) {
  const menu = sheetOrThrow(androidStoreMenu(), 'Store menu');
  await fireEvent.press(within(menu).getByRole('button', { name }));
  await waitFor(() => expect(androidStoreMenu()).toBeUndefined());
  await settle();
}

/** Chooses Search Stores… in the Store menu on Android and waits for the Store sheet. */
export async function openAndroidStoreSearch() {
  await openAndroidStoreMenu();
  await pressInAndroidStoreMenu(SEARCH_STORES);
  await waitFor(() => expect(androidStoreSearch()).toBeDefined());
  await settle();
}

/** The Store sheet's buttons under the search field on Android, top to bottom, by name. */
export const androidStoreChoices = () =>
  rowsOf(sheetOrThrow(androidStoreSearch(), 'Store sheet')).map(
    ([name]) => name,
  );

/** Presses Done on the Store sheet on Android, and waits for it to close. */
export async function pressAndroidDone() {
  const sheet = sheetOrThrow(androidStoreSearch(), 'Store sheet');
  await fireEvent.press(within(sheet).getByRole('button', { name: 'Done' }));
  await waitFor(() => expect(androidStoreSearch()).toBeUndefined());
  await settle();
}

/**
 * Presses Android's back button on `sheet`. A sheet drawn in a Modal hears it as a
 * request to close, which Jest's hardwareBackPress never sends.
 */
export async function pressBackOnSheet(sheet: HostView) {
  await act(async () => {
    await fireEvent(sheet, 'requestClose');
  });
  await settle();
}

/** Chooses a store named `name`, typed in the Store sheet, on Android. */
export async function chooseAndroidStore(name: string) {
  await openAndroidStoreSearch();
  await typeInSearch(name);
  await pressAndroidDone();
}

/** Adds an expense through New Expense on Android at a store named `name`: Coffee run for 8.75 unless `input` says otherwise. */
export async function addAndroidExpenseAt(
  name: string,
  input: ExpenseInput = {},
) {
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee run', ...input });
  await chooseAndroidStore(name);
  await press('Add');
  await expectFormClosed();
}
