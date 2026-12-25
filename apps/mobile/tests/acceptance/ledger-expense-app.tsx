import {
  Alert,
  DeviceEventEmitter,
  Text,
  type AlertButton,
} from 'react-native';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  componentsIn,
  nativeViews,
  navigationBars,
  push,
  startApp,
  tab,
  tapTab,
} from './shell-tabs-app';
import { router } from 'expo-router';
import { settle, testDatabase } from './shell-appearance-app';
import { tapAddButton } from './swift-menu-app';
import { listCategories } from '../../src/categories';
import { listExpenses, type Expense } from '../../src/ledger';
import { useLocalIdentity, type LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import type { DateFieldProps } from '../../src/ui/date-field';
import type { MenuFieldProps } from '../../src/ui/menu-field';

// The expense form tests start the whole app on a phone database file each test
// chooses (ADR-0006), and read what the app stores through the ledger's
// listExpenses, on a connection of their own. They stand in for the phone around
// the app: its region's currency and date format, from the first locale
// expo-localization's getLocales reports; its time zone, the one JavaScript reports
// through Intl (expo-localization's getCalendars reports the same); and how iOS
// reports a swipe on a sheet. The form's buttons may be native bar items or views,
// and the category list a screen of its own or a view in the form; the helpers find
// them either way. The date field is a ui/ component, DateField, whose props the
// tests read and call; on Android, where it draws the date itself, they also read
// what it shows.

type HostView = ReturnType<typeof nativeViews>[number];

// The phone

const REGIONS: Partial<Record<string, string>> = {
  USD: 'US',
  TWD: 'TW',
  JPY: 'JP',
};
const phone = {
  currency: 'USD' as string | null,
  language: null as string | null,
  appLanguage: null as string | null,
  later: [] as string[],
  region: null as string | null,
  timeZone: 'Asia/Taipei',
};

export function resetPhone() {
  phone.currency = 'USD';
  phone.language = null;
  phone.appLanguage = null;
  phone.later = [];
  phone.region = null;
  phone.timeZone = 'Asia/Taipei';
}

/** The currency of the phone's region; null when the phone reports none. */
export function setRegionCurrency(currency: string | null) {
  phone.currency = currency;
}

/**
 * The phone's first preferred language and region, as a BCP 47 tag such as
 * `ja-JP`; unless set, English in the region of the currency.
 */
export function setPhoneLanguage(tag: string, ...later: string[]) {
  phone.language = tag;
  phone.later = later;
}

/** The effective per-app preference precedes the phone's own languages. */
export function setAppLanguage(tag: string | null) {
  phone.appLanguage = tag;
}

/** The language selected for the app on the phone, in the app or in the phone's settings; null while none is. */
export const appLanguage = () => phone.appLanguage;

/** The region the phone is set to; unless set, the one in its language. */
export function setPhoneRegion(region: string) {
  phone.region = region;
}

/** What expo-localization's getLocales reports. */
export function phoneLocales() {
  const currencyRegion =
    phone.currency === null ? null : (REGIONS[phone.currency] ?? null);
  const first =
    phone.language ?? (currencyRegion === null ? 'en' : `en-${currencyRegion}`);
  const regionOf = (tag: string) =>
    tag
      .split('-')
      .slice(1)
      .find((part) => /^[A-Z]{2}$/.test(part)) ?? null;
  const preferences = [first, ...phone.later];
  if (phone.appLanguage) preferences.unshift(phone.appLanguage);
  return preferences.map((languageTag) => ({
    languageCode: languageTag.split('-')[0],
    languageTag,
    languageScriptCode: null,
    regionCode: phone.region ?? regionOf(first),
    languageRegionCode: regionOf(languageTag),
    currencyCode: phone.currency,
    currencySymbol: phone.currency,
    languageCurrencyCode: phone.currency,
    languageCurrencySymbol: phone.currency,
    decimalSeparator: '.',
    digitGroupingSeparator: ',',
    textDirection: 'ltr',
    measurementSystem: 'metric',
    temperatureUnit: 'celsius',
  }));
}

/** What expo-localization's getCalendars reports. */
export const phoneCalendars = () => [
  {
    calendar: 'gregory',
    timeZone: phone.timeZone,
    uses24hourClock: true,
    firstWeekday: 1,
  },
];

const realResolvedOptions = Intl.DateTimeFormat.prototype.resolvedOptions;
const hostTimeZone = realResolvedOptions.call(
  new Intl.DateTimeFormat(),
).timeZone;

/**
 * Puts the phone in `timeZone` at the instant `now`. renderRouter fakes the clock
 * when the app starts and keeps the time it starts at, so a call before startApp
 * needs jest.useFakeTimers() first, and one after it needs nothing.
 */
export function setPhoneClock(timeZone: string, now: string) {
  phone.timeZone = timeZone;
  jest
    .spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions')
    .mockImplementation(function (this: Intl.DateTimeFormat) {
      const options = realResolvedOptions.call(this);
      // A format made with a time zone of its own keeps it.
      return options.timeZone === hostTimeZone
        ? { ...options, timeZone }
        : options;
    });
  jest.setSystemTime(new Date(now));
}

// The phone database

let databaseFile = '';

/** The phone database in `file`, its writes behind shell-appearance-app's gate. */
export function phoneDatabase(file: string): Database {
  databaseFile = file;
  return testDatabase(file);
}

async function readDatabase<T>(query: (database: Database) => Promise<T>) {
  const database = openNodeDatabase(databaseFile, { readOnly: true });
  try {
    return await query(database);
  } finally {
    await database.close();
  }
}

/** The stored expenses, as the ledger lists them for other screens. */
export const storedExpenses = () => readDatabase(listExpenses);

/** A stored category as an expense stores it: its ID, name and color. */
export async function categoryNamed(name: string) {
  const categories = await readDatabase(listCategories);
  const category = categories.find((candidate) => candidate.name === name);
  if (category === undefined) throw new Error(`No category named ${name}`);
  return { id: category.id, name: category.name, color: category.color };
}

/** The expense a personal expense of `amountMinor` is stored as, with `fields`. */
export function personalExpense(
  identity: LocalIdentity,
  fields: Omit<Expense, 'id' | 'spaceId' | 'payments' | 'shares'>,
) {
  const allocation = [
    {
      participant: identity.personalParticipantId,
      amountMinor: fields.amountMinor,
    },
  ];
  return {
    id: expect.any(String),
    spaceId: identity.personalSpaceId,
    payments: allocation,
    shares: allocation,
    ...fields,
  };
}

// Starting the app

function IdentityProbe() {
  return (
    <Text testID="identity-probe">{JSON.stringify(useLocalIdentity())}</Text>
  );
}

const TEST_ROUTES = {
  './(tabs)/(expenses)/identity-probe.tsx': IdentityProbe,
};

/**
 * Starts the app on the Expenses tab, in Taipei on 2026-10-30 unless given another time zone
 * and instant. The clock is set before the app starts as well as after: what the app reads as
 * it starts, such as the month the expense list opens on (LEDGER-107.3), is then the test's
 * today, and renderRouter keeps the time it starts at.
 */
export async function startExpenses(
  timeZone = 'Asia/Taipei',
  now = '2026-10-30T04:00:00Z',
) {
  jest.useFakeTimers();
  setPhoneClock(timeZone, now);
  const app = await startApp('/', TEST_ROUTES);
  setPhoneClock(timeZone, now);
  await settle();
  return app;
}

/** Closes the app and starts it again on the same data, at `now` when one is given. */
export async function restart(
  app: { unmount: () => Promise<void> },
  now?: string,
) {
  await app.unmount();
  await settle();
  return startExpenses(undefined, now);
}

/** The local identity, read on a test screen pushed onto the Expenses tab. */
export async function readIdentity(): Promise<LocalIdentity> {
  await push('/identity-probe');
  const probe = await screen.findByTestId('identity-probe');
  const identity = JSON.parse(String(probe.props.children)) as LocalIdentity;
  await act(async () => router.back());
  await waitFor(() =>
    expect(screen.queryByTestId('identity-probe')).toBeNull(),
  );
  return identity;
}

// Names and states

const textOf = (node: HostView | string): string =>
  typeof node === 'string' ? node : node.children.map(textOf).join('');

/** A view's accessible name: its label, else its text. */
export const nameOf = (view: HostView): string =>
  view.props.accessibilityLabel ?? view.props['aria-label'] ?? textOf(view);

const isSelected = (view: HostView) =>
  view.props.accessibilityState?.selected === true ||
  view.props['aria-selected'] === true;

const isDisabled = (view: HostView) =>
  view.props.accessibilityState?.disabled === true ||
  view.props['aria-disabled'] === true;

const SCREEN = /^RNS(Modal)?Screen$/;

/** The nearest native screen around `view`. */
function screenAround(view: HostView): HostView | undefined {
  for (let outer = view.parent; outer; outer = outer.parent)
    if (SCREEN.test(String(outer.type))) return outer;
  return undefined;
}

/**
 * The native screen `view` is presented in. On iOS a modal or sheet is an
 * RNSModalScreen holding a stack of its own, whose screen holds the header;
 * the presentation, the gestures and their events belong to the modal.
 */
export function presentedScreen(view: HostView): HostView | undefined {
  for (let outer = view.parent; outer; outer = outer.parent)
    if (String(outer.type) === 'RNSModalScreen') return outer;
  return screenAround(view);
}

/** Whether the views come in this order in the rendered tree. */
export function inTreeOrder(...views: HostView[]) {
  const all = screen.container.queryAll(() => true);
  const indexes = views.map((view) => all.indexOf(view));
  return indexes.every(
    (index, position) =>
      index >= 0 && (position === 0 || index > indexes[position - 1]),
  );
}

// Buttons in navigation bars

export interface Control {
  disabled: boolean;
  press: () => Promise<void>;
}

interface BarItem {
  type: string;
  buttonId?: string;
  accessibilityLabel?: string;
  title?: string;
  disabled?: boolean;
}

const itemName = (item: BarItem) => item.accessibilityLabel || item.title;

/** A button in `bar`: an iOS bar item, or a view as on Android. */
export function barControl(bar: HostView, name: string): Control | undefined {
  const item = [
    ...((bar.props.headerLeftBarButtonItems as BarItem[] | undefined) ?? []),
    ...((bar.props.headerRightBarButtonItems as BarItem[] | undefined) ?? []),
  ].find(
    (candidate) => candidate.type === 'button' && itemName(candidate) === name,
  );
  if (item !== undefined) {
    const disabled = item.disabled === true;
    return {
      disabled,
      // The native bar sends no press for a disabled item.
      press: async () => {
        if (!disabled)
          await fireEvent(bar, 'pressHeaderBarButtonItem', {
            nativeEvent: { buttonId: item.buttonId },
          });
      },
    };
  }
  const button = within(bar).queryByRole('button', { name });
  if (button === null) return undefined;
  return { disabled: isDisabled(button), press: () => fireEvent.press(button) };
}

/** A button in any navigation bar on screen, else a button view on screen. */
export function anyButton(name: string): Control {
  for (const bar of navigationBars().reverse()) {
    const control = barControl(bar, name);
    if (control !== undefined) return control;
  }
  const button = screen.getByRole('button', { name });
  return { disabled: isDisabled(button), press: () => fireEvent.press(button) };
}

// The expense form

const FORM_TITLES = ['New Expense', 'Edit Expense'];
const SHEETS = ['formSheet', 'pageSheet', 'modal'];

const formBars = () =>
  navigationBars().filter((bar) => FORM_TITLES.includes(bar.props.title));

/** The title of the open expense form, if one is open. */
export const formTitle = (): string | undefined =>
  formBars().at(-1)?.props.title;

function formBar() {
  const bar = formBars().at(-1);
  if (bar === undefined) throw new Error('No expense form is open');
  return bar;
}

/** The native screen the open expense form is presented in. */
export function formScreen(): HostView {
  const form = presentedScreen(formBar());
  if (form === undefined) throw new Error('The expense form is not a screen');
  return form;
}

/** Whether the form is a sheet presented over the tabs. */
export const isSheet = () =>
  SHEETS.includes(formScreen().props.stackPresentation);

/** How many expense forms are open, one above another. */
export const formCount = () => formBars().length;

/** Whether the open form sits inside a tab, above the tab bar rather than over it. */
export function formIsInATab() {
  for (let outer = formScreen().parent; outer; outer = outer.parent)
    if (/^RNSTabsScreen/.test(String(outer.type))) return true;
  return false;
}

export async function expectForm(title: 'New Expense' | 'Edit Expense') {
  await waitFor(() => expect(formTitle()).toBe(title));
  await waitFor(() =>
    expect(
      within(formScreen()).queryByLabelText('Expense title'),
    ).not.toBeNull(),
  );
  await settle();
}

export async function expectFormClosed() {
  await waitFor(() => expect(formTitle()).toBeUndefined());
  expect(screen.queryByLabelText('Expense title')).toBeNull();
}

/** What the buttons at the left and the right of the form's navigation bar can be called. */
type FormButton = 'Cancel' | 'Dismiss Payment' | 'Add' | 'Save';

/** A button in the form's navigation bar. */
export function formButton(name: FormButton): Control {
  const control = barControl(formBar(), name);
  if (control === undefined)
    throw new Error(`No ${name} in the expense form's navigation bar`);
  return control;
}

/** Presses a button in the form's navigation bar and lets the save, if any, finish. */
export async function press(name: FormButton) {
  await formButton(name).press();
  await settle();
}

/** The names of the form's navigation bar buttons on each side. */
export function formBarSides() {
  const bar = formBar();
  const items = (side: 'Left' | 'Right') =>
    ((bar.props[`header${side}BarButtonItems`] as BarItem[] | undefined) ?? [])
      .filter((item) => item.type === 'button')
      .map(itemName);
  const sides = { left: items('Left'), right: items('Right') };
  for (const subview of nativeViews(/^RNSScreenStackHeaderSubview$/, bar)) {
    const side: unknown = subview.props.type;
    if (side === 'left' || side === 'right')
      sides[side].push(...within(subview).queryAllByRole('button').map(nameOf));
  }
  return sides;
}

const inForm = () => within(formScreen());

export const amountField = () => inForm().getByLabelText(/^Amount in /);
/** The form's currency, as the amount field's name gives it. */
export const formCurrency = () =>
  nameOf(amountField()).replace(/^Amount in /, '');
export const titleField = () => inForm().getByLabelText('Expense title');
export const noteField = () => inForm().getByLabelText('Expense note');

// The form's lists are system menus on iOS (LEDGER-100.3) and sheets on Android
// (LEDGER-101.3). Only the E2E flows can open a system menu, so on iOS the tests read
// what the form gives its ui/ MenuField and choose as the menu does; on Android they
// press the row and the list's buttons.

/** The form's rows that open a system menu, top to bottom, on iOS. */
export const menuFields = () =>
  componentsIn(
    formScreen(),
    (type) => typeof type === 'function' && type.name === 'MenuField',
  ).map(({ props, view }) => ({ props: props as MenuFieldProps, view }));

/** Whether the form's lists are system menus: on iOS, where the test file's name has no -android, once the form draws its rows with MenuField. */
export const listsAreMenus = () =>
  !/-android\.test\./.test(expect.getState().testPath ?? '') &&
  menuFields().length > 0;

/** The form's row labelled `label` that opens a system menu, on iOS. */
export function menuField(label: string) {
  const found = menuFields().filter((field) => field.props.label === label);
  if (found.length !== 1)
    throw new Error(`Expected one ${label} menu, found ${found.length}`);
  return found[0];
}

/** What the menu of the row labelled `label` lists, top to bottom, as [name, selected]. */
export function menuOptions(label: string) {
  const { props } = menuField(label);
  return props.options.map(
    (option) => [option.name, props.selected.includes(option.id)] as const,
  );
}

/** Presses the option named `name` in the menu of the row labelled `label`. */
export async function pressInMenu(label: string, name: string) {
  const { props } = menuField(label);
  if (props.disabled) throw new Error(`The ${label} menu is disabled`);
  const option = props.options.find((candidate) => candidate.name === name);
  if (option === undefined) throw new Error(`${label} has no ${name}`);
  await act(async () => props.onSelect(option.id));
  await settle();
}

/** The form's category row: the view it draws on iOS, its button on Android. */
export const categoryButton = () =>
  listsAreMenus()
    ? menuField('Category').view
    : inForm().getByRole('button', { name: /^Category, / });
/** The category the form shows. */
export const formCategory = () =>
  listsAreMenus()
    ? menuField('Category').props.value
    : nameOf(categoryButton()).replace(/^Category, /, '');
/** Whether the category row can't be pressed. */
export const isCategoryDisabled = () =>
  listsAreMenus()
    ? menuField('Category').props.disabled === true
    : isDisabled(categoryButton());

/** The form's date field, the ui/ DateField. */
function formDateField() {
  const fields = componentsIn(
    formScreen(),
    (type) => typeof type === 'function' && type.name === 'DateField',
  );
  expect(fields).toHaveLength(1);
  return fields[0];
}

/** The native view the form's date field draws. */
export const dateFieldView = (): HostView => formDateField().view;

/** What the form tells its date field. */
export const dateField = () => formDateField().props as DateFieldProps;

/** Chooses `date` in the date field's picker. */
export async function chooseDate(date: string) {
  await act(() => dateField().onChange(date));
}

/**
 * What a screen reader finds in a date field the app draws itself, as on Android:
 * the element named exactly `Date`, and the value it reads with that name.
 */
export function dateFieldForScreenReaders() {
  const named = within(dateFieldView()).getByLabelText('Date', {
    exact: true,
  });
  return {
    name: nameOf(named),
    value:
      named.props.accessibilityValue?.text ?? named.props['aria-valuetext'],
  };
}

export const addExpenseButton = () =>
  within(tab('Expenses')).getByRole('button', { name: 'Add expense' });

export async function openNewExpense() {
  await tapAddButton(addExpenseButton());
  await expectForm('New Expense');
}

/** Opens the expense's Edit Expense, as a link in the app would. */
export async function openEditExpense(id: string) {
  await push(`/expenses/${id}/edit`);
  await expectForm('Edit Expense');
}

export interface ExpenseInput {
  amount?: string;
  title?: string;
  note?: string;
  category?: string;
  date?: string;
}

export async function fillForm({
  amount,
  title,
  note,
  category,
  date,
}: ExpenseInput) {
  if (amount !== undefined) await fireEvent.changeText(amountField(), amount);
  if (title !== undefined) await fireEvent.changeText(titleField(), title);
  if (note !== undefined) await fireEvent.changeText(noteField(), note);
  if (category !== undefined) await chooseCategory(category);
  if (date !== undefined) await chooseDate(date);
}

/** Adds an expense through New Expense: Coffee run for 8.75 unless `input` says otherwise. */
export async function addExpense(input: ExpenseInput = {}) {
  await openNewExpense();
  await fillForm({ amount: '8.75', title: 'Coffee run', ...input });
  await press('Add');
  await expectFormClosed();
}

/** Changes an expense through its Edit Expense. */
export async function editExpense(id: string, input: ExpenseInput) {
  await openEditExpense(id);
  await fillForm(input);
  await press('Save');
  await expectFormClosed();
}

// Leaving the form

/**
 * Swipes the form down, as iOS reports it: a sheet the app lets go is dismissed;
 * one the app asked iOS to hold (preventNativeDismiss) stays and reports the
 * cancelled dismissal; one whose gesture is off reports only the cancelled gesture.
 */
export async function swipeFormDown() {
  const form = formScreen();
  if (form.props.preventNativeDismiss === true)
    await fireEvent(form, 'nativeDismissCancelled', {
      nativeEvent: { dismissCount: 1 },
    });
  else if (form.props.gestureEnabled === false)
    await fireEvent(form, 'gestureCancel', { nativeEvent: {} });
  else await fireEvent(form, 'dismissed', { nativeEvent: { dismissCount: 1 } });
  await settle();
}

/** Presses the Android back button, delivered the way React Native delivers it. */
export async function pressBack() {
  await act(async () => {
    DeviceEventEmitter.emit('hardwareBackPress');
  });
  await settle();
}

// Alerts

export const DISCARD_CHANGES = [
  'Discard Changes?',
  'Your changes will not be saved.',
];
export const SAVE_FAILED = [
  'Unable to Save Expense',
  'Your expense could not be saved. Please try again.',
];

export function watchAlerts() {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  const lastButtons = (): AlertButton[] => alert.mock.calls.at(-1)?.[2] ?? [];
  return {
    /** The alerts shown so far, as [title, message]. */
    shown: () => alert.mock.calls.map((call) => call.slice(0, 2)),
    /** The last alert's buttons, as [text, style]. */
    buttons: () => lastButtons().map(({ text, style }) => [text, style]),
    /** Presses a button of the last alert and lets what it starts finish. */
    choose: async (text: string) => {
      const button = lastButtons().find((candidate) => candidate.text === text);
      if (button === undefined)
        throw new Error(`The last alert has no ${text}`);
      await act(async () => button.onPress?.());
      await settle();
    },
  };
}

// The category list

/** The open category list, a sheet on Android: a screen titled Category, or the Modal or screen around a Category header. */
function categoryList(): { root: HostView; bar?: HostView } | undefined {
  const bar = navigationBars()
    .filter((candidate) => candidate.props.title === 'Category')
    .at(-1);
  if (bar !== undefined) return { root: screenAround(bar) ?? bar, bar };
  const header = screen.queryAllByRole('header', { name: 'Category' }).at(-1);
  if (header === undefined) return undefined;
  for (let outer = header.parent; outer; outer = outer.parent)
    if (String(outer.type) === 'Modal') return { root: outer };
  return { root: screenAround(header) ?? screen.container };
}

function listRoot() {
  const list = categoryList();
  if (list === undefined) throw new Error('The category list is not open');
  return list.root;
}

/** Whether the category list is open as a sheet, on Android. */
export const isCategoryListOpen = () => categoryList() !== undefined;

/** The view that holds the open category list. */
export const categoryListView = () => listRoot();

/** Opens the category list: on iOS only checks that the row can open its menu. */
export async function openCategoryList() {
  if (listsAreMenus()) {
    expect(isCategoryDisabled()).toBe(false);
    return;
  }
  await fireEvent.press(categoryButton());
  await waitFor(() => expect(isCategoryListOpen()).toBe(true));
  await settle();
}

/** The list's buttons named after `names`, in screen order, as [name, selected]. */
export function categoryOptions(names: readonly string[]) {
  if (listsAreMenus()) {
    const { action } = menuField('Category').props;
    return [
      ...menuOptions('Category'),
      ...(action ? [[action.label, false] as const] : []),
    ].filter(([name]) => names.includes(name));
  }
  return within(listRoot())
    .getAllByRole('button')
    .map((button) => [nameOf(button), isSelected(button)] as const)
    .filter(([name]) => names.includes(name));
}

export async function chooseCategory(name: string) {
  if (listsAreMenus()) return pressInMenu('Category', name);
  await openCategoryList();
  await fireEvent.press(within(listRoot()).getByRole('button', { name }));
  await waitFor(() => expect(isCategoryListOpen()).toBe(false));
}

/**
 * Closes the category list. On iOS the form hears nothing when its menu closes, so
 * this does nothing there; on Android it presses the list's Cancel.
 */
export async function cancelCategoryList() {
  if (listsAreMenus()) return;
  const list = categoryList();
  if (list === undefined) throw new Error('The category list is not open');
  const control =
    (list.bar && barControl(list.bar, 'Cancel')) ??
    barControl(list.root, 'Cancel');
  if (control === undefined) throw new Error('The category list has no Cancel');
  await control.press();
  await waitFor(() => expect(isCategoryListOpen()).toBe(false));
}

// Manage Categories and Group Categories, where categories are added and renamed

/** Opens Manage Categories from the Settings root, or a group's Group Categories by its URL. */
async function openManageCategories(groupId?: string) {
  await tapTab('Settings');
  if (groupId === undefined)
    await fireEvent.press(screen.getByText('Manage Categories'));
  else
    await push(
      `/settings/manage-categories?scopeKind=group&spaceId=${groupId}`,
    );
  await waitFor(() =>
    expect(navigationBars(tab('Settings')).at(-1)?.props.title).toBe(
      groupId === undefined ? 'Manage Categories' : 'Group Categories',
    ),
  );
  await settle();
}

async function saveCategoryForm(name: 'Add' | 'Save') {
  await anyButton(name).press();
  await settle();
  await waitFor(() =>
    expect(screen.queryByLabelText('Category name')).toBeNull(),
  );
}

async function backToExpenses() {
  await act(async () => router.back());
  await waitFor(() =>
    expect(navigationBars(tab('Settings')).at(-1)?.props.title).toBe(
      'Settings',
    ),
  );
  await tapTab('Expenses');
  await settle();
}

/**
 * Renames a category in Manage Categories, or in the group's Group Categories when
 * `groupId` is given, recoloring it when `color` is given.
 */
export async function editCategory(
  name: string,
  newName: string,
  color?: string,
  groupId?: string,
) {
  await openManageCategories(groupId);
  await fireEvent.press(within(tab('Settings')).getByText(name));
  await fireEvent.changeText(
    await screen.findByLabelText('Category name'),
    newName,
  );
  if (color !== undefined)
    await fireEvent.press(
      screen.getByRole('button', { name: `Select color ${color}` }),
    );
  await saveCategoryForm('Save');
  await backToExpenses();
}

/** Adds a category in Manage Categories, or in the group's Group Categories when `groupId` is given. */
export async function addCategory(name: string, groupId?: string) {
  await openManageCategories(groupId);
  await anyButton('Add category').press();
  await fireEvent.changeText(
    await screen.findByLabelText('Category name'),
    name,
  );
  await saveCategoryForm('Add');
  await backToExpenses();
}

// Screen reader actions, such as Remove on a row of Manage Categories

interface ScreenReaderAction {
  name: string;
  label?: string;
}

const actionsOf = (view: HostView): ScreenReaderAction[] =>
  view.props.accessibilityActions ?? [];

/** A view's screen reader action, by what the screen reader says for it. */
const actionLabelled = (view: HostView, label: string) =>
  actionsOf(view).find((action) => (action.label ?? action.name) === label);

const viewsWithAction = (root: HostView, label: string) =>
  root.queryAll(
    (view) =>
      typeof view.type === 'string' &&
      actionLabelled(view, label) !== undefined,
  );

/** The accessible names of the views inside `root` that offer the screen reader action `label`, in screen order. */
export const namesWithAction = (root: HostView, label: string) =>
  viewsWithAction(root, label).map(nameOf);

/** Does the screen reader action `label` of the view named `name` inside `root`, and lets what it starts finish. */
export async function doAction(root: HostView, name: string, label: string) {
  const view = viewsWithAction(root, label).find(
    (candidate) => nameOf(candidate) === name,
  );
  if (view === undefined) throw new Error(`${name} offers no ${label}`);
  await fireEvent(view, 'accessibilityAction', {
    nativeEvent: { actionName: actionLabelled(view, label)!.name },
  });
  await settle();
}

/** Archives a category that expenses use: Remove on its row in Manage Categories, then Archive in the alert. */
export async function archiveCategory(name: string) {
  await openManageCategories();
  await doAction(tab('Settings'), name, 'Remove');
  const buttons: AlertButton[] =
    jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  const archive = buttons.find((button) => button.text === 'Archive');
  if (archive === undefined)
    throw new Error(`Removing ${name} offered no Archive`);
  await act(async () => archive.onPress?.());
  await settle();
  await backToExpenses();
}

/** Deletes a category that no expense uses: Remove on its row in Manage Categories, then Delete in the alert. */
export async function deleteCategory(name: string) {
  await openManageCategories();
  await doAction(tab('Settings'), name, 'Remove');
  const buttons: AlertButton[] =
    jest.mocked(Alert.alert).mock.calls.at(-1)?.[2] ?? [];
  const remove = buttons.find((button) => button.text === 'Delete');
  if (remove === undefined)
    throw new Error(`Removing ${name} offered no Delete`);
  await act(async () => remove.onPress?.());
  await settle();
  await backToExpenses();
}

/** Restores an archived category: presses its Restore row in Manage Categories. */
export async function restoreCategory(name: string) {
  await openManageCategories();
  await fireEvent.press(
    within(tab('Settings')).getByRole('button', { name: `Restore ${name}` }),
  );
  await settle();
  await backToExpenses();
}
