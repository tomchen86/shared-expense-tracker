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
  nameOf,
  openNewExpense,
  presentedScreen,
  press,
  type ExpenseInput,
} from './ledger-expense-app';
import { detailScreen, linesIn } from './ledger-expense-list-app';
import { barTitled, pressOnBar } from './group-details-app';
import { settle } from './shell-appearance-app';

// The store of an expense (LEDGER-252.1 to LEDGER-264.1). The tests stand in for Apple
// Maps through ledger/map-search, the one module the app searches the map with: each
// search is recorded, with the text and the center it was given, and answered with the
// places set for its text, none unless set, or held until the test answers it. They
// stand in for the Maps app through React Native's Linking.openURL, whose URLs they
// record. Everything else they find by the names and texts the requirements state.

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

/** Has the map answer every search whose text has no answer of its own with `answer`. */
export function mapAnswersOtherwise(answer: Answer) {
  map.otherwise = answer;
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

/** A place's row and the store's name in the Store sheet: `<name>, <address>`, or the name alone. */
export const placeName = (place: Pick<MapPlace, 'name' | 'address'>) =>
  place.address === null ? place.name : `${place.name}, ${place.address}`;

/** A store as the tests choose it: a place on the map, or a name typed in. */
export type StoreChoice = MapPlace | string;

// The Store row of the form

const inForm = () => within(formScreen());

const STORE_ROW = /^Store(, .+)?$/;

/** The Store row of the open form, if it has one. */
export const storeRow = (): HostView | null =>
  inForm().queryByLabelText(STORE_ROW);

function storeRowOrThrow() {
  const row = storeRow();
  if (row === null) throw new Error('The form has no Store row');
  return row;
}

/** The Store row's name, such as `Store` or `Store, Starbucks, <address>`. */
export const storeRowName = () => nameOf(storeRowOrThrow());

/** The lines of text the Store row shows, top to bottom. */
export const storeRowTexts = () => linesIn(storeRowOrThrow());

/** The color the text `shown` is drawn in, in the Store row. */
export function colorInStoreRow(shown: string) {
  const text = within(storeRowOrThrow()).getByText(shown);
  return StyleSheet.flatten(text.props.style)?.color;
}

/** The Remove Store button of the open form, if it has one. */
export const removeStoreButton = () =>
  inForm().queryByRole('button', { name: 'Remove Store' });

export async function removeStore() {
  const button = removeStoreButton();
  if (button === null) throw new Error('The form has no Remove Store');
  await fireEvent.press(button);
  await settle();
}

/** Whether a view can be operated: not disabled, by its state or its props. */
export const isOperable = (view: HostView) =>
  view.props.accessibilityState?.disabled !== true &&
  view.props['aria-disabled'] !== true &&
  view.props.disabled !== true;

// The Store sheet

export const SEARCH_FIELD = 'Search or Enter Store';

/** The Store sheet's search field, if the sheet is open. */
export const storeSearchField = () => screen.queryByLabelText(SEARCH_FIELD);

export const isStoreSheetOpen = () => storeSearchField() !== null;

/** The native screen the Store sheet is presented in. */
export function storeSheet(): HostView {
  const field = storeSearchField();
  const sheet = field && presentedScreen(field);
  if (!sheet) throw new Error('The Store sheet is not open');
  return sheet;
}

/** Presses the Store row and waits for the Store sheet. */
export async function openStoreSheet() {
  await fireEvent.press(storeRowOrThrow());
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

/** Types `text` into the search field, then waits `ms`, 0.3 seconds unless said otherwise. */
export async function typeInSearch(text: string, ms = 300) {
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

/** The buttons in the Store sheet under the search field, top to bottom, by name. */
export const storeChoices = () =>
  within(storeSheet())
    .queryAllByRole('button')
    .map(nameOf)
    .filter((name) => name !== 'Cancel');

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

/** Presses Cancel on the Store sheet. */
export async function cancelStoreSheet() {
  await pressOnBar('Store', 'Cancel');
  await expectStoreSheetClosed();
}

export const isStoreBarOpen = () => barTitled('Store') !== undefined;

/** The row the store is chosen with: Use “<name>” for a name typed in. */
export const choiceFor = (store: StoreChoice) =>
  typeof store === 'string' ? `Use “${store}”` : placeName(store);

/** Chooses `store` in the open form: a place the map finds for its name, or a name typed in. */
export async function chooseStore(store: StoreChoice) {
  await openStoreSheet();
  if (typeof store === 'string') {
    await typeInSearch(store);
  } else {
    mapFinds(store.name, [store]);
    await typeInSearch(store.name);
  }
  await pressStoreChoice(choiceFor(store));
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

/** The store on the open details, if it shows one. */
export const detailStore = (): HostView | null =>
  within(detailScreen()).queryByLabelText(/^Store, /);

function detailStoreOrThrow() {
  const store = detailStore();
  if (store === null) throw new Error('The details show no store');
  return store;
}

/** How the store on the details is read: its name, role and hint. */
export function detailStoreAsRead() {
  const store = detailStoreOrThrow();
  return {
    name: nameOf(store),
    role: store.props.accessibilityRole ?? store.props.role,
    hint: store.props.accessibilityHint,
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

/** Presses the store on the open details and returns the URL it opened. */
export async function pressDetailStore() {
  const before = openedUrls().length;
  await fireEvent.press(detailStoreOrThrow());
  await waitFor(() => expect(openedUrls().length).toBe(before + 1));
  await settle();
  return openedUrls()[before];
}
