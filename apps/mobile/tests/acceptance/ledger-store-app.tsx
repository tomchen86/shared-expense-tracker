import { Linking, StyleSheet } from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import type { MapPlace } from '../../src/ledger/map-search';
import { map, pictureUri, resetMapStandIn } from './map-stand-in';
import {
  expectFormClosed,
  fillForm,
  formScreen,
  inTreeOrder,
  menuField,
  menuOptions,
  nameOf,
  openNewExpense,
  presentedScreen,
  press,
  pressInMenu,
  type ExpenseInput,
} from './ledger-expense-app';
import { detailScreen, linesIn, openDetails } from './ledger-expense-list-app';
import {
  barAction,
  barTitled,
  pressOnBar,
  swipeDown,
} from './group-details-app';
import { iconsIn } from './shell-actions-app';
import { settle } from './shell-appearance-app';

// The store of an expense (LEDGER-252.3 to LEDGER-265.2). The Store row is a system
// menu on iOS, as the form's other lists are (LEDGER-100.3): the tests read what the
// form gives its ui/ MenuField and choose as the menu does (ledger-expense-app). The
// Store sheet's search field is a text field in the sheet's content, not a system
// search bar. The tests stand in for Apple Maps through ledger/map-search, the one
// file the app reaches the map through (map-stand-in): its searches, the pictures of
// the map on the details, the cards of places, and whether the phone has a network.
// They stand in for the Maps app through React Native's Linking.openURL, whose URLs
// they record.

type HostView = ReturnType<typeof formScreen>;

// The map

/** What ledger/map-search's searchMapPlaces does in the tests. */
export { searchMapPlaces as searchMapPlacesForTests } from './map-stand-in';

/** The map answers as at the start: no places, pictures drawn, cards shown. */
export const resetMap = resetMapStandIn;

/** Has the map answer a search for `text` with `answer`: places, a failure, or nothing until `answerSearch`. */
export function mapFinds(text: string, answer: MapPlace[] | Error | 'held') {
  map.answers.set(text, answer);
}

/** A failed search, as the map reports one with no network. */
export const NO_NETWORK = new Error(
  'The Internet connection appears to be offline.',
);

/** The searches the app sent, in order: the text, the center and, when given, the area's size in metres. */
export const mapSearches = () =>
  map.searches.map(({ text, center, meters }) => ({ text, center, meters }));

/** Answers the held search number `index` (from 0) with `answer`. */
export async function answerSearch(index: number, answer: MapPlace[] | Error) {
  const search = map.searches[index];
  await act(async () => {
    if (answer instanceof Error) search.reject(answer);
    else search.resolve(answer);
  });
  await settle();
}

/** Has the map draw its pictures from now on, fail to, or hold them until `answerDrawing`. */
export function mapDraws(answer: 'drawn' | Error | 'held') {
  map.draws = answer;
}

/** The pictures of the map the app asked for, in order. */
export const mapDrawings = () => map.drawings.map(({ picture }) => picture);

/** Answers the held drawing number `index` (from 0): drawn, or failed with `answer`. */
export async function answerDrawing(index: number, answer: 'drawn' | Error) {
  const drawing = map.drawings[index];
  await act(async () => {
    if (answer instanceof Error) drawing.reject(answer);
    else drawing.resolve(pictureUri(drawing.picture));
  });
  await settle();
}

/** The phone has no network from now on, as in airplane mode with Wi-Fi off (LEDGER-418.1). */
export function phoneHasNoNetwork() {
  map.online = false;
}

/** The phone has a network again. */
export function phoneHasNetwork() {
  map.online = true;
}

/** Has the phone answer whether it has a network at once, as at the start, fail to, or not until `answerNetworkCheck`. */
export function networkAnswers(answer: 'answered' | Error | 'held') {
  map.checks = answer;
}

/** Answers the held check for a network number `index` (from 0): the phone has one, or none. */
export async function answerNetworkCheck(index: number, online: boolean) {
  const check = map.heldChecks[index];
  await act(async () => check.resolve(online));
  await settle();
}

/** How many times the app has asked whether the phone has a network. */
export const networkChecks = () => map.networkChecks;

/** The phone runs an iOS before 18, which cannot show the card of a place. */
export function phoneShowsNoPlaceCards() {
  map.showsPlaces = false;
}

/** Has the system show the cards of places from now on, fail to, or hold them until `answerShowing`. */
export function mapShows(answer: 'shown' | Error | 'held') {
  map.shows = answer;
}

/** The places whose cards the app asked the system to show, in order. */
export const placeCards = () => map.showings.map(({ place }) => place);

/** Answers the held card number `index` (from 0): shown, or failed with `answer`. */
export async function answerShowing(index: number, answer: 'shown' | Error) {
  const showing = map.showings[index];
  await act(async () => {
    if (answer instanceof Error) showing.reject(answer);
    else showing.resolve();
  });
  await settle();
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

/** The short addresses Apple Maps gives for those places on iOS 26 (LEDGER-483.1). */
export const XINYI_SHORT = 'No. 68 Xinyi Rd Sec 5, Xinyi District';
export const NANJING_SHORT = 'No. 133 Nanjing E Rd Sec 3, Zhongshan District';
export const DIN_TAI_FUNG_SHORT = "No. 194 Xinyi Rd Sec 2, Da'an District";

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

/**
 * The Store menu, top to bottom, as [name, the address under the name or null, selected];
 * its last row is the action. The address under an option's name is the `detail` the form
 * gives the ui/ MenuField for it.
 */
export function storeMenuRows() {
  const { options, selected, action } = storeRowOrThrow().props;
  return [
    ...options.map(
      (option) =>
        [
          option.name,
          option.detail ? option.detail : null,
          selected.includes(option.id),
        ] as const,
    ),
    ...(action ? [[action.label, null, false] as const] : []),
  ];
}

/** Chooses the option number `index` (from 0) of the Store menu, as the menu does. */
export async function chooseStoreOption(index: number) {
  const { props } = storeRowOrThrow();
  if (props.disabled) throw new Error('The Store menu is disabled');
  const option = props.options[index];
  if (option === undefined)
    throw new Error(`The Store menu has no option ${index + 1}`);
  await act(async () => props.onSelect(option.id));
  await settle();
}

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

/** The texts the store's link on the details draws, in order: what a press on the link covers. */
export const detailStoreTexts = (on?: HostView) =>
  linesIn(detailStoreOrThrow(on));

/** The icons the store's link on the details draws on iOS, each with its color. */
export const detailStoreIcons = (on?: HostView) =>
  iconsIn(detailStoreOrThrow(on), 'ios').map(({ name, color }) => ({
    name,
    color,
  }));

/** Whether the store's link on the details draws the text `shown` and then, after it, its one icon. */
export function detailStoreIconFollows(shown: string, on?: HostView) {
  const link = detailStoreOrThrow(on);
  const [icon] = iconsIn(link, 'ios');
  return (
    icon !== undefined && inTreeOrder(within(link).getByText(shown), icon.view)
  );
}

/** The color the text `shown` is drawn in on the open details, or on `on`. */
export function colorOnDetails(shown: string, on: HostView = detailScreen()) {
  const text = within(on).getByText(shown);
  return StyleSheet.flatten(text.props.style)?.color;
}

/**
 * Presses the text `shown` on the open details, or on `on`, as a finger on that text does:
 * the press goes to what around the text takes presses, and nowhere when nothing does.
 */
export async function tapDetailText(
  shown: string,
  on: HostView = detailScreen(),
) {
  await fireEvent.press(within(on).getByText(shown));
  await settle();
}

/** Presses the store's link on the open details, or on `on`, whatever it then opens. */
export async function tapDetailStore(on?: HostView) {
  await fireEvent.press(detailStoreOrThrow(on));
  await settle();
}

/** The width of the store's card on an iPhone 16 (393 points), between the screen's margins. */
export const CARD_WIDTH = 361;

const MAP = /^Map of /;

/** The small map on the open details, or on `on`; null if it shows none. */
export const detailMap = (on: HostView = detailScreen()): HostView | null =>
  within(on).queryByLabelText(MAP);

function detailMapOrThrow(on?: HostView) {
  const shown = detailMap(on);
  if (shown === null) throw new Error('The details show no map');
  return shown;
}

/** How the map on the details is read: its name and role. */
export function detailMapAsRead(on?: HostView) {
  const shown = detailMapOrThrow(on);
  return {
    name: nameOf(shown),
    role: shown.props.accessibilityRole ?? shown.props.role,
  };
}

/** The map on the details is laid out `width` points wide, as the phone lays out its card. */
export async function layOutMap(width = CARD_WIDTH, on?: HostView) {
  await act(async () => {
    await fireEvent(detailMapOrThrow(on), 'layout', {
      nativeEvent: { layout: { x: 0, y: 0, width, height: 160 } },
    });
  });
  await settle();
}

/** Opens the details of `title`, whose store has a location, with its map laid out. */
export async function openDetailsWithMap(title: string) {
  await openDetails(title);
  await layOutMap();
}

/** The URI of the picture the map on the details shows; null while it shows none. */
export function mapPictureShown(on?: HostView): string | null {
  const uris = detailMapOrThrow(on)
    .queryAll((view) => !!view.props.source, { includeSelf: true })
    .map(
      (view) =>
        ([view.props.source].flat()[0] as { uri?: unknown } | undefined)?.uri,
    )
    .filter((uri): uri is string => typeof uri === 'string');
  return uris[0] ?? null;
}

export async function pressDetailMap(on?: HostView) {
  await fireEvent.press(detailMapOrThrow(on));
  await settle();
}

/**
 * Presses the map on the details as a finger does: the touch goes to the map's own view,
 * whose responder calls what the map itself was given. fireEvent.press would also find the
 * onPress of the component around it, which the view may never call (as tap in
 * sharing-invite-app).
 */
export async function tapDetailMap(on?: HostView) {
  const view = detailMapOrThrow(on);
  const touch = (registrationName: string) => ({
    persist: () => {},
    currentTarget: { measure: () => {} },
    dispatchConfig: { registrationName },
    nativeEvent: { timestamp: Date.now(), touches: [], changedTouches: [] },
  });
  expect(view.props.onStartShouldSetResponder?.()).toBe(true);
  await fireEvent(view, 'responderGrant', touch('onResponderGrant'));
  await fireEvent(view, 'responderRelease', touch('onResponderRelease'));
  await settle();
}

/**
 * Presses `view` and waits until the app has handled the press as far as it goes without an
 * answer from the map, but not for the rest: `done` settles once the press's handler has
 * finished, which for a held search or card is only after the test answers it.
 */
// renderRouter fakes the global timers; Node's own module keeps the real ones.
const { setImmediate: nextTurn } =
  jest.requireActual<typeof import('node:timers')>('node:timers');

async function startPress(view: HostView) {
  const done = fireEvent.press(view);
  // The press's own act() scope ends a few microtasks on, and React's last flush for it runs
  // one turn later; the next act() may start only after both, two turns on.
  await new Promise((resolve) => nextTurn(resolve));
  await new Promise((resolve) => nextTurn(resolve));
  await settle();
  return { done };
}

/** Presses the store's link on the open details, or on `on`, without waiting for what it then waits on (startPress). */
export const startTapDetailStore = (on?: HostView) =>
  startPress(detailStoreOrThrow(on));

/** Presses the text `shown` on the open details, or on `on`, without waiting for what the press then waits on (startPress). */
export const startTapDetailText = (
  shown: string,
  on: HostView = detailScreen(),
) => startPress(within(on).getByText(shown));

/** Presses the map on the open details, or on `on`, without waiting for what it then waits on (startPress). */
export const startPressDetailMap = (on?: HostView) =>
  startPress(detailMapOrThrow(on));

const heightIn = (view: HostView) =>
  (StyleSheet.flatten(view.props.style) as { height?: unknown } | null)?.height;

const pointsHigh = (view: HostView) => {
  const height = typeof view.type === 'string' ? heightIn(view) : undefined;
  return typeof height === 'number' ? height : undefined;
};

/**
 * The height in points the map on the details is laid out at: the number of points set as a
 * height on it; with none, the first set on a view inside it, then on a view it is in.
 */
export function mapHeight(on?: HostView) {
  const shown = detailMapOrThrow(on);
  const own = pointsHigh(shown);
  if (own !== undefined) return own;
  const inside = shown.queryAll((view) => pointsHigh(view) !== undefined)[0];
  if (inside !== undefined) return pointsHigh(inside);
  for (let node = shown.parent; node; node = node.parent) {
    const height = pointsHigh(node);
    if (height !== undefined) return height;
  }
  return undefined;
}

/** The views on the open details, or on `on`, laid out `height` points high. */
export const viewsOfHeight = (height: number, on: HostView = detailScreen()) =>
  on.queryAll(
    (view) => typeof view.type === 'string' && heightIn(view) === height,
    { includeSelf: true },
  );

/** How opaque `view` is drawn: its opacity times that of every view it is in. */
function opacityOf(view: HostView) {
  let opacity = 1;
  for (let node: HostView | null = view; node; node = node.parent)
    if (typeof node.type === 'string')
      opacity *=
        (StyleSheet.flatten(node.props.style) as { opacity?: number } | null)
          ?.opacity ?? 1;
  return opacity;
}

const isDisabled = (view: HostView) =>
  view.props.accessibilityState?.disabled === true ||
  view.props['aria-disabled'] === true ||
  view.props.disabled === true;

/** Whether the store's link and the map on the details are drawn faded and are disabled. */
export function detailStoreLook(on?: HostView) {
  const link = detailStoreOrThrow(on);
  const shown = detailMap(on);
  return {
    link: { faded: opacityOf(link) < 1, disabled: isDisabled(link) },
    map: shown && { faded: opacityOf(shown) < 1, disabled: isDisabled(shown) },
  };
}

/** Whether the text `shown` on the open details, or on `on`, is drawn faded, and whether it or a view it is in is disabled. */
export function detailTextLook(shown: string, on: HostView = detailScreen()) {
  const text = within(on).getByText(shown);
  let disabled = false;
  for (let node: HostView | null = text; node; node = node.parent)
    disabled ||= isDisabled(node);
  return { faded: opacityOf(text) < 1, disabled };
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

/** The button number `index` (from 0) under the bar of the Store menu on Android. */
function androidStoreMenuRow(index: number) {
  const menu = sheetOrThrow(androidStoreMenu(), 'Store menu');
  const row = within(menu)
    .queryAllByRole('button')
    .filter((button) => !BAR_BUTTONS.includes(nameOf(button)))[index];
  if (row === undefined)
    throw new Error(`The Store menu has no row ${index + 1}`);
  return row;
}

/** The views of the texts the row number `index` (from 0) of the Store menu on Android draws, top to bottom. */
export const androidStoreMenuRowTextViews = (index: number) =>
  androidStoreMenuRow(index).queryAll((view) => String(view.type) === 'Text');

/** The texts the row number `index` (from 0) of the Store menu on Android draws, top to bottom, each with its color. */
export const androidStoreMenuRowTexts = (index: number) =>
  androidStoreMenuRowTextViews(index).map((text) => ({
    text: nameOf(text),
    color: StyleSheet.flatten(text.props.style)?.color,
  }));

/** Presses the row number `index` (from 0) of the Store menu on Android, and waits for the menu to close. */
export async function pressAndroidStoreMenuRow(index: number) {
  await fireEvent.press(androidStoreMenuRow(index));
  await waitFor(() => expect(androidStoreMenu()).toBeUndefined());
  await settle();
}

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

/** Presses the button named `name` in the Store sheet on Android, and waits for it to close. */
export async function pressAndroidStoreChoice(name: string) {
  const sheet = sheetOrThrow(androidStoreSearch(), 'Store sheet');
  await fireEvent.press(within(sheet).getByRole('button', { name }));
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
