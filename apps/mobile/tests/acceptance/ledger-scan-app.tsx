import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import {
  listDialog,
  listDialogRows,
  pressInListDialog,
} from './android-dialog-app';
import {
  amountField,
  dateField,
  expectForm,
  inTreeOrder,
  namesWithAction,
  openNewExpense,
  presentedScreen,
  titleField,
} from './ledger-expense-app';
import { groupAddButton } from './ledger-group-expense-app';
import { barTitled, openGroup } from './group-details-app';
import { setShortcut } from './ledger-list-period-app';
import {
  scanner,
  userChooses,
  type StandInPage,
} from './receipt-scanner-stand-in';
import { iconsIn } from './shell-actions-app';
import { settle } from './shell-appearance-app';
import { nativeViews, navigationBars, tapTab } from './shell-tabs-app';
import { announcements } from './ledger-trash-app';

// Scanning a receipt on New Expense (LEDGER-575.1 to LEDGER-587.1). The tests go through the
// screens: they turn the setting on in Settings, press or hold the button in the form's header,
// and read the form. Under them stands receipt-scanner-stand-in, so ledger/scan-receipt and the
// domain package's readReceipt run as they do on a phone.
//
// On iOS only a device can hold the button, so the tests read the menu that the app gives the
// system. They find the button whether it is a bar item with an action and a menu, or a SwiftUI
// menu with a primary action inside the bar; a test never asks which of the two it is.

type HostView = ReturnType<typeof nativeViews>[number];

export const SCAN = 'Scan Receipt';
export const PHOTO = 'Choose Photo';
export const FILE = 'Choose File';

// Receipts, all of them made up

/** A row of a receipt: a line at the left, and beside it an amount or nothing. */
type Row = readonly [string, string?];

const lineAt = (text: string, x: number, top: number) => {
  const width = text.length * 0.014;
  return {
    text,
    topLeft: { x, y: top },
    topRight: { x: x + width, y: top },
    bottomRight: { x: x + width, y: top - 0.02 },
    bottomLeft: { x, y: top - 0.02 },
  };
};

/** A photo or a scanned page with these rows printed on it, from the top down. */
export const page = (...rows: Row[]): StandInPage => ({
  print: rows.flatMap(([text, amount], index) => {
    const top = 0.93 - index * 0.05;
    return [
      lineAt(text, 0.1, top),
      ...(amount === undefined ? [] : [lineAt(amount, 0.75, top)]),
    ];
  }),
});

/** The rows of a receipt that says what is given, and nothing of what is not. */
export function receipt({
  store,
  date,
  items = [
    ['Soup', '6.50'],
    ['Rye Bread', '4.00'],
  ],
  total,
}: {
  store?: string;
  /** As printed, the day first. */
  date?: string;
  items?: Row[];
  total?: string;
}) {
  return page(
    ...(store === undefined ? [] : [[store] as const]),
    ['12 Quay St, Northcote VIC 3070'],
    ...(date === undefined ? [] : [[`${date} 12:31`] as const]),
    ...items,
    ...(total === undefined ? [] : [['Total', total] as const]),
    ['Come back soon'],
    ...(store === undefined ? [] : [[store] as const]),
  );
}

/** The deli's receipt of LEDGER-580.1. */
export const DELI = receipt({
  store: 'Harbour Deli',
  date: '14/10/2026',
  total: '10.50',
});
export const GROCER_ITEMS: Row[] = [
  ['Olive Oil', '17.00'],
  ['Pears', '6.00'],
];
/** The grocer's receipt of LEDGER-580.1. */
export const GROCER = receipt({
  store: 'Elm Grocer',
  date: '20/10/2026',
  items: GROCER_ITEMS,
  total: '23.00',
});
/** The deli's receipt, but its total was not read (LEDGER-500.1). */
export const NO_TOTAL = receipt({
  store: 'Harbour Deli',
  date: '14/10/2026',
  items: [
    ['Soup', '6.50'],
    ['Rye Bread', '4.00'],
    ['Subtotal', '10.50'],
    ['Total'],
  ],
});
/** What LEDGER-501.1 reads as nothing. */
export const IN_EUROS = receipt({
  store: 'Harbour Deli',
  date: '14/10/2026',
  total: 'EUR 10.50',
});
export const REFUND = page(
  ['Harbour Deli'],
  ['14/10/2026 12:31'],
  ['Refund'],
  ['Mug', '12.00'],
  ['Total', '12.00'],
  ['Harbour Deli'],
);
export const SIGN = page(
  ['Harbour Deli'],
  ['Open every day'],
  ['14/10/2026'],
  ['www.harbourdeli.example'],
);

// Settings and the form

/** Turns the setting on or off in Settings, and goes back to the Expenses tab. */
export async function setScanning(on: boolean) {
  await tapTab('Settings');
  await setShortcut('Scan Receipts', on);
  await tapTab('Expenses');
  await settle();
}

/** Opens New Expense with the + button of the group's screen, which stays open under the form. */
export async function openNewExpenseIn(group: string) {
  await tapTab('Groups');
  if (barTitled(group) === undefined) await openGroup(group);
  await fireEvent.press(groupAddButton(group)!);
  await expectForm('New Expense');
  await formComesToRest();
}

/**
 * The form has finished opening. The system says so to each screen that came with it, from the
 * form's own to the sheet, and no test's navigation does it by itself.
 */
export async function formComesToRest() {
  const sheet = presentedScreen(formBar())!;
  for (let view = formBar().parent; view; view = view.parent) {
    if (/^RNS(Modal)?Screen$/.test(String(view.type)))
      await fireEvent(view, 'appear');
    if (view === sheet) break;
  }
  await settle();
}

/** Opens New Expense from the Expenses tab and waits until it has finished opening. */
export async function openNewExpenseAtRest() {
  await openNewExpense();
  await formComesToRest();
}

/** The title, the amount and the date that the form shows. */
export const formShows = () => ({
  title: String(titleField().props.value),
  amount: String(amountField().props.value),
  date: dateField().value,
});

/** What New Expense shows as it opens on 2026-10-30. */
export const EMPTY = { title: '', amount: '', date: '2026-10-30' };
/** What the deli's receipt fills in, and the grocer's. */
export const DELI_FILLED = {
  title: 'Harbour Deli',
  amount: '10.50',
  date: '2026-10-14',
};
export const GROCER_FILLED = {
  title: 'Elm Grocer',
  amount: '23.00',
  date: '2026-10-20',
};

// The header

interface Modifier {
  $type?: string;
  label?: string;
  disabled?: boolean;
}
interface MenuEntry {
  title?: string;
  menuId?: string;
  disabled?: boolean;
}
interface BarItem {
  type: string;
  index?: number;
  title?: string;
  accessibilityLabel?: string;
  variant?: string;
  disabled?: boolean;
  buttonId?: string;
  icon?: { type?: string; name?: string };
  menu?: { items: MenuEntry[] };
}

const modifiersOf = (view: HostView) =>
  (view.props.modifiers ?? []) as Modifier[];
/** Jest names every SwiftUI view alike, so what it is given tells which one it is. */
const swiftViews = (prop: string, root: HostView) =>
  nativeViews(/ExpoUI/, root).filter(({ props }) => props[prop] !== undefined);
const swiftMenus = (root: HostView) => swiftViews('hasPrimaryAction', root);
const swiftButtons = (root: HostView) => swiftViews('onButtonPress', root);
const swiftLabel = (view: HostView) =>
  modifiersOf(view).find(({ $type }) => $type === 'accessibilityLabel')
    ?.label ?? (view.props.label as string | undefined);
const swiftDisabled = (view: HostView) =>
  modifiersOf(view).some(
    ({ $type, disabled }) => $type === 'disabled' && disabled !== false,
  );

/** The titles of the two forms in both languages. */
const FORM_TITLES = ['New Expense', 'Edit Expense', '新增支出', '編輯支出'];

/** The header of the open form. */
function formBar() {
  const bar = navigationBars()
    .filter(({ props }) => FORM_TITLES.includes(props.title))
    .at(-1);
  if (bar === undefined) throw new Error('No expense form is open');
  return bar;
}

const rightItems = () =>
  (formBar().props.headerRightBarButtonItems as BarItem[] | undefined) ?? [];
const rightViews = () =>
  nativeViews(/^RNSScreenStackHeaderSubview$/, formBar()).filter(
    ({ props }) => props.type === 'right',
  );

interface Drawn {
  name: string | undefined;
  icon: string | undefined;
  variant: string;
}

/**
 * What stands on the right of the form's header, left to right, on iOS. The native header
 * starts with the views the app draws itself and puts each bar item at its place among them,
 * from the trailing edge (react-native-screens).
 */
export function rightOfHeader(): Drawn[] {
  const drawn = rightViews().map((subview): Drawn => {
    const [menu] = swiftMenus(subview);
    const [image] = swiftViews('systemName', subview);
    return {
      name: menu && swiftLabel(menu),
      icon: menu?.props.systemImage ?? image?.props.systemName,
      variant: 'plain',
    };
  });
  for (const item of rightItems())
    drawn.splice(item.index ?? drawn.length, 0, {
      name: item.accessibilityLabel || item.title,
      icon: item.icon?.name,
      variant: item.variant ?? 'plain',
    });
  return drawn.reverse();
}

export interface ScanButton {
  disabled: boolean;
  /** Taps it, as the system reports a tap; a disabled button reports none. */
  tap: () => Promise<void>;
  /** Holds it, and gives what is then offered, top to bottom: nothing on a disabled button. */
  hold: () => Promise<string[]>;
  /** Holds it and chooses one of what is offered. */
  choose: (entry: string) => Promise<void>;
}

/** The scan button named `name` in the header of the open form, if there is one. */
export function findScanButton(name = SCAN): ScanButton | undefined {
  const bar = formBar();
  const item = rightItems().find(
    (candidate) => (candidate.accessibilityLabel || candidate.title) === name,
  );
  if (item !== undefined) {
    const disabled = item.disabled === true;
    const entries = disabled ? [] : (item.menu?.items ?? []);
    return {
      disabled,
      tap: async () => {
        // Without an action of its own, the system opens a bar item's menu on a tap.
        if (!disabled && item.buttonId !== undefined)
          await fireEvent(bar, 'pressHeaderBarButtonItem', {
            nativeEvent: { buttonId: item.buttonId },
          });
        await settle();
      },
      hold: async () => entries.map(({ title }) => String(title)),
      choose: async (entry) => {
        const chosen = entries.find(({ title }) => title === entry);
        if (chosen === undefined) throw new Error(`${name} offers no ${entry}`);
        await fireEvent(bar, 'pressHeaderBarButtonMenuItem', {
          nativeEvent: { menuId: chosen.menuId },
        });
        await settle();
      },
    };
  }
  const menu = swiftMenus(bar).find((view) => swiftLabel(view) === name);
  if (menu !== undefined) {
    const disabled = swiftDisabled(menu);
    const entries = disabled ? [] : swiftButtons(menu);
    return {
      disabled,
      tap: async () => {
        // Without a primary action, the system opens the menu on a tap.
        if (!disabled && menu.props.hasPrimaryAction)
          await fireEvent(menu, 'primaryAction');
        await settle();
      },
      hold: async () => entries.map((view) => String(swiftLabel(view))),
      choose: async (entry) => {
        const chosen = entries.find((view) => swiftLabel(view) === entry);
        if (chosen === undefined) throw new Error(`${name} offers no ${entry}`);
        await fireEvent(chosen, 'buttonPress');
        await settle();
      },
    };
  }
  const button = within(bar).queryByRole('button', { name });
  if (button === null) return undefined;
  const hold = async () => {
    await fireEvent(button, 'longPress');
    await settle();
    return listDialog() ? listDialogRows() : [];
  };
  return {
    disabled:
      button.props.accessibilityState?.disabled === true ||
      button.props['aria-disabled'] === true,
    tap: async () => {
      await fireEvent.press(button);
      await settle();
    },
    hold,
    choose: async (entry) => {
      await hold();
      await pressInListDialog(entry);
      await settle();
    },
  };
}

/** The scan button of the open form; a test that needs one fails here without it. */
export function scanButton(name = SCAN): ScanButton {
  const button = findScanButton(name);
  expect(button).toBeDefined();
  return button!;
}

/** The scan button's view in Android's header. */
export const scanButtonView = () =>
  within(formBar()).getByRole('button', { name: SCAN });

/** The icons of Android's header, left to right. */
export const headerIcons = () => iconsIn(formBar(), 'android');

/** What a screen reader offers for the scan button on Android, as its actions. */
export const screenReaderOffers = () =>
  [PHOTO, FILE].filter((entry) =>
    namesWithAction(formBar(), entry).includes(SCAN),
  );
/** The system reports an action also for a disabled button, which `fireEvent` would not do. */
export async function doScreenReaderAction(entry: string) {
  const { accessibilityActions, onAccessibilityAction } =
    scanButtonView().props;
  const action = (accessibilityActions as { name: string; label?: string }[])
    .filter(({ name, label }) => (label ?? name) === entry)
    .map(({ name }) => ({ nativeEvent: { actionName: name } }));
  expect(action).toHaveLength(1);
  await act(async () => onAccessibilityAction(action[0]));
  await settle();
}

// A scan

/** The camera and the pickers that the app has opened so far, in order. */
export const opened = () =>
  scanner.calls
    .filter((call) => call.startsWith('choose '))
    .map((call) => call.split(' ')[1]);

/** Waits until the last scan of the open form has ended, and its button can be used again. */
export async function scanEnds() {
  await waitFor(() => expect(scanButton().disabled).toBe(false));
  await settle();
}

/** Taps the scan button and scans a receipt with these pages, until the scan has ended. */
export async function doScan(pages: StandInPage[]) {
  userChooses(pages);
  await scanButton().tap();
  await scanEnds();
}

/** How often the screen reader was asked to say that the reading has ended (LEDGER-580.1). */
export const saidFinished = () =>
  announcements().filter((text) => /^(Finished Reading|讀取完成)$/.test(text))
    .length;

const READING = /^(Reading Receipt…|正在讀取收據…)$/;

/** The button of the reading row that ends the scan (LEDGER-587.1). */
export const stopButton = () =>
  within(presentedScreen(formBar())!).queryByRole('button', {
    name: /^(Stop Reading|停止讀取)$/,
  });
export async function stopReading() {
  await fireEvent.press(stopButton()!);
  await settle();
}

/** Whether the form shows that it reads a receipt: the words, the system's indicator and the button to stop, above its title field. */
export function showsReading() {
  const sheet = presentedScreen(formBar())!;
  const words = within(sheet).queryAllByText(READING);
  const [indicator] = nativeViews(/ActivityIndicator|ProgressBar/, sheet);
  const stop = stopButton();
  if (words.length === 0 && indicator === undefined && stop === null)
    return false;
  // One of the three alone, or in another place, is not what LEDGER-579.1 asks for.
  expect(words).toHaveLength(1);
  expect(indicator).toBeDefined();
  expect(stop).not.toBeNull();
  for (const view of [words[0], indicator, stop!])
    expect(inTreeOrder(view, titleField())).toBe(true);
  return true;
}
