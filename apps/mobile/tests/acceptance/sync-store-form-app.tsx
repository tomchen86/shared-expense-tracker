import { act, fireEvent } from '@testing-library/react-native';
import { menuField, storedExpenses } from './ledger-expense-app';
import { DIN_TAI_FUNG, TAIPEI_101_ADDRESS } from './ledger-store-app';
import { settle } from './shell-appearance-app';
import {
  LATER,
  MINUTE,
  at,
  changed,
  created,
  expenseTitled,
  groupId,
  receive,
  refused,
  startShared,
} from './sync-app';
import { addDinner } from './sync-conflict-app';
import { LUNCH, TAXI, lunchUnits } from './sync-unapplied-app';

// The stores another phone sends while an expense form is open (SYNC-390.4, LEDGER-590.1,
// LEDGER-591.1). Each test starts the app as the other sync tests do (sync-app): Brisbane is
// a shared ledger and the clock stands at T+60000. Dinner has the store Starbucks Taipei 101
// and Snack, changed after it, Night market stall, both from phone-b.
//
// On iOS the Store menu is a system menu, and only its native views say what it shows while
// it is open. So the tests read those, not what the form gives its ui/ MenuField, and open
// the menu and press in it as a finger does, with what iOS tells the app of it.

type HostView = ReturnType<typeof menuField>['view'];

const SECOND = 1_000;
const T120 = LATER + MINUTE;

export const STARBUCKS = {
  name: 'Starbucks Taipei 101',
  address: TAIPEI_101_ADDRESS,
  latitude: 25.033964,
  longitude: 121.564468,
};
/** Starbucks once phone-b has corrected its address. */
export const STARBUCKS_MOVED = {
  ...STARBUCKS,
  address: 'No. 45, City Hall Road, Xinyi District, Taipei City, Taiwan 110',
};
/** A store with only a store name. */
const named = (name: string) => ({
  name,
  address: null,
  latitude: null,
  longitude: null,
});
export const STALL = named('Night market stall');
export const CORNER_DELI = named('Corner Deli');

const SNACK = 'b0000000-0000-4000-8000-000000000003';

/** phone-b's first event of another expense in Brisbane, with its store. */
const addedAt = async (
  id: string,
  title: string,
  store: typeof STARBUCKS | typeof STALL,
  ms: number,
) =>
  created('expense', id, at(ms), { ...(await lunchUnits({ title })), store });

/** Starts the app with Dinner at Starbucks and Snack at Night market stall, last changed in that order. */
export async function startWithStores(
  groups: Record<string, readonly string[]> = { Brisbane: ['Casey', 'Blake'] },
) {
  await startShared(groups);
  const brisbane = await groupId('Brisbane');
  await addDinner();
  const dinner = (await expenseTitled('Dinner')).id;
  await receive(
    brisbane,
    changed('expense', dinner, at(T120), { store: STARBUCKS }),
    await addedAt(SNACK, 'Snack', STALL, T120 + SECOND),
  );
  expect(await refused()).toEqual([]);
  return { brisbane, dinner };
}

/** phone-b adds Lunch at Din Tai Fung, whose address and location the map gave. */
export async function lunchArrives(brisbane: string) {
  await receive(
    brisbane,
    await addedAt(
      LUNCH,
      'Lunch',
      DIN_TAI_FUNG as typeof STARBUCKS,
      T120 + 2 * SECOND,
    ),
  );
}

/** phone-b adds Taxi at Corner Deli, after Lunch. */
export async function taxiArrives(brisbane: string) {
  await receive(
    brisbane,
    await addedAt(TAXI, 'Taxi', CORNER_DELI, T120 + 3 * SECOND),
  );
}

/** phone-b corrects the address of Dinner's store, after Lunch and Taxi. */
export async function starbucksMoves(brisbane: string, dinner: string) {
  await receive(
    brisbane,
    changed(
      'expense',
      dinner,
      at(T120 + 4 * SECOND),
      { store: STARBUCKS_MOVED },
      { store: at(T120) },
    ),
  );
}

/** The store of the stored expense titled `title`, or undefined when it has none. */
export const storeOf = async (title: string) =>
  (await storedExpenses()).find((expense) => expense.title === title)?.store;

/**
 * A finger comes down on `view` and lifts again. React Native tells the view and every view
 * around it, those around the sheet a view is in too.
 */
export async function touch(view: HostView) {
  const around: HostView[] = [];
  for (let next: HostView | null = view; next; next = next.parent)
    around.push(next);
  const event = { nativeEvent: { touches: [], changedTouches: [] } };
  for (const heard of ['onTouchStart', 'onTouchEnd'])
    await act(async () => {
      for (const { props } of around) props[heard]?.(event);
    });
  await settle();
}

// The system menu of the Store row on iOS

type Modifier = { $type: string; tag?: string };

const modifierOf = (view: HostView, type: string) =>
  (view.props.modifiers as Modifier[] | undefined)?.find(
    (modifier) => modifier.$type === type,
  );

/** The system menu that lies over the form's Store row. */
function storeSystemMenu() {
  const [menu] = menuField('Store').view.queryAll(
    (view) => 'hasPrimaryAction' in view.props,
  );
  if (menu === undefined)
    throw new Error('No system menu lies over the Store row');
  return menu;
}

/** The menus a test has opened: iOS tells the options of a menu that they appear only once. */
const openedBefore = new WeakSet<HostView>();
/** The menu the test opened last. */
let opened: HostView | undefined;

/**
 * Opens the Store menu as a finger on its row does. This is all the app hears of its opening,
 * as iOS 27.2 does it: React Native tells the row of the finger, which comes before the menu
 * opens, and the menu's options hear that they appear, the first time this menu opens and
 * never again. Of its closing, by a press outside it or by one on an option, the tests that
 * use this tell the app nothing.
 */
export async function openStoreSystemMenu() {
  await touch(storeSystemMenu());
  const menu = storeSystemMenu();
  opened = menu;
  if (openedBefore.has(menu)) return;
  openedBefore.add(menu);
  await act(async () => {
    for (const view of menu.queryAll(
      (option) => modifierOf(option, 'onAppear') !== undefined,
    ))
      view.props.onGlobalEvent({ nativeEvent: { onAppear: {} } });
  });
  await settle();
}

const textsIn = (view: HostView) =>
  view
    .queryAll((inner) => typeof inner.props.text === 'string', {
      includeSelf: true,
    })
    .map((inner) => inner.props.text as string);

/** A row of the open menu: its name, the text under it or null, whether it is marked, and a press on it. */
interface MenuRow {
  shows: readonly [name: string, detail: string | null, marked: boolean];
  press: () => Promise<unknown>;
}

/**
 * The rows of the open Store menu's native views, top to bottom: toggles, a picker's options,
 * and its button. It fails when the app has drawn another menu in place of the open one, which
 * would close.
 */
function systemMenuRows(): MenuRow[] {
  const menu = storeSystemMenu();
  expect({ stillOpen: menu === opened }).toEqual({ stillOpen: true });
  return menu
    .queryAll(() => true)
    .flatMap((view): MenuRow[] => {
      const { isOn, label, onButtonPress, onSelectionChange, selection } =
        view.props;
      if (typeof isOn === 'boolean') {
        const [name = label, detail = null] = textsIn(view);
        return [
          {
            shows: [name, detail, isOn],
            press: () =>
              fireEvent(view, 'isOnChange', { nativeEvent: { isOn: !isOn } }),
          },
        ];
      }
      if (onSelectionChange)
        return view
          .queryAll((option) => modifierOf(option, 'tag') !== undefined)
          .map((option) => {
            const { tag } = modifierOf(option, 'tag')!;
            return {
              shows: [textsIn(option)[0], null, selection === tag],
              press: () =>
                fireEvent(view, 'selectionChange', {
                  nativeEvent: { selection: tag },
                }),
            };
          });
      if (onButtonPress)
        return [
          {
            shows: [label, null, false],
            press: () => fireEvent(view, 'buttonPress'),
          },
        ];
      return [];
    });
}

/** What the Store menu shows while it is open, top to bottom, as [name, the text under it or null, marked]. */
export const storeSystemMenuRows = () =>
  systemMenuRows().map(({ shows }) => shows);

/** Presses the row number `index` (from 0) of the open Store menu, which closes. */
export async function pressStoreSystemMenuRow(index: number) {
  const row = systemMenuRows()[index];
  if (row === undefined)
    throw new Error(`The Store menu has no row ${index + 1}`);
  await row.press();
  await settle();
}
