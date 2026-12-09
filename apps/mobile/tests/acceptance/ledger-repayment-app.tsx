import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { componentsIn, navigationBars, push } from './shell-tabs-app';
import { settle } from './shell-appearance-app';
import {
  nameOf,
  presentedScreen,
  pressBack,
  setRegionCurrency,
} from './ledger-expense-app';
import { addGroupExpense, startWithGroups } from './ledger-group-expense-app';
import { iconsIn } from './shell-actions-app';
import { linesIn } from './ledger-expense-list-app';
import {
  barActionOn,
  barItems,
  barTitled,
  expectOpen,
  goBackFrom,
  headerButtons,
  screenOf,
} from './group-details-app';
import {
  RECORD_REPAYMENT,
  closeBalances,
  openBalances,
  showGroup,
} from './group-balances-app';
import {
  DELETED_EXPENSES,
  type ExpenseTab,
  deletedCards,
  deletedTitles,
  detailsTitled,
  showDeletedExpenses,
} from './ledger-trash-app';
import { listRepayments } from '../../src/ledger';
import { openNodeDatabase } from '../../src/storage/node';
import type { DateFieldProps } from '../../src/ui/date-field';
import type { MenuFieldProps } from '../../src/ui/menu-field';

// The repayment tests start the app as the group expense tests do
// (ledger-group-expense-app), add group expenses through New Expense, and record
// repayments as a person would: the group's screen, your net balance, Balances,
// Record Repayment (GROUPS-178.1), then New Repayment (LEDGER-340.1 to LEDGER-349.1).
// They read what the app stores through the ledger's listRepayments, on a connection
// of their own, and what it shows on the group's screen and in Balances. New
// Repayment's lists (From, To, Currency) are system menus on iOS, which the helpers
// read and press through the ui/ MenuField of each row, as the expense form's helpers
// do; on Android they are sheets, found by their titles. The date field is the ui/
// DateField. Edit Repayment (LEDGER-372.1) is the same form under another title, so the
// form's helpers act on whichever of the two is open, the upper one when both are. A
// repayment's details and read-only details are found by the navigation bars titled
// Repayment, as an expense's are by those titled Expense (ledger-trash-app).

type HostView = ReturnType<typeof screenOf>;

export const NEW_REPAYMENT = 'New Repayment';
export const EDIT_REPAYMENT = 'Edit Repayment';
export const REPAYMENT = 'Repayment';
export const REPAYMENT_NOT_FOUND = 'Repayment not found.';
export const REPAYMENT_IN_DELETED = 'This repayment is in Deleted Expenses.';
/** What the screen reader says when a repayment of the group named `group` moves to the trash. */
export const repaymentDeletedAnnouncement = (group: string) =>
  `Repayment deleted from ${group}. Undo available.`;
export const EDIT_ARCHIVED_GROUP = [
  'Archived Group',
  'Restore this group before editing this repayment.',
];
export const EDIT_READ_ONLY_COPY = [
  'Read-only Copy',
  "This group is a read-only copy. Repayments can't be changed.",
];
export { RECORD_REPAYMENT };
export const SAVE_FAILED = [
  'Unable to Save Repayment',
  'Your repayment could not be saved. Please try again.',
];
export const ARCHIVED_GROUP = [
  'Archived Group',
  'Restore this group before recording a repayment.',
];
export const READ_ONLY_COPY = [
  'Read-only Copy',
  "This group is a read-only copy. Repayments can't be recorded.",
];

export type RepaymentRow = 'From' | 'To' | 'Currency';

const ROWS = /^(From|To|Currency), /;

const onAndroid = () =>
  /-android\.test\./.test(expect.getState().testPath ?? '');

// What the phone stores

/** The stored repayments, read through listRepayments, oldest date first, then by amount. */
export async function storedRepayments(file: string) {
  const database = openNodeDatabase(file, { readOnly: true });
  try {
    return (await listRepayments(database)).sort(
      (one, other) =>
        one.date.localeCompare(other.date) ||
        one.amountMinor - other.amountMinor,
    );
  } finally {
    await database.close();
  }
}

/**
 * A stored repayment's ID, group, date, amount, currency, payer and receiver: what an
 * edit changes or must keep, without anything the phone notes about when it wrote it.
 */
export const repaymentFields = ({
  id,
  spaceId,
  date,
  amountMinor,
  currency,
  payer,
  receiver,
}: Awaited<ReturnType<typeof storedRepayments>>[number]) => ({
  id,
  spaceId,
  date,
  amountMinor,
  currency,
  payer,
  receiver,
});

/** The stored repayments without their IDs. */
export const storedRepaymentValues = async (file: string) =>
  (await storedRepayments(file)).map(({ id, ...values }) => {
    void id;
    return values;
  });

// The form

const FORM_TITLES = [NEW_REPAYMENT, EDIT_REPAYMENT];

const formBar = () =>
  navigationBars()
    .filter((bar) => FORM_TITLES.includes(bar.props.title))
    .at(-1);

/** How many New Repayment forms are open, one above another, or how many forms titled `title`. */
export const repaymentFormCount = (title = NEW_REPAYMENT) =>
  navigationBars().filter((bar) => bar.props.title === title).length;

/** The title of the repayment form that is open: New Repayment or Edit Repayment. */
export const repaymentFormTitle = (): string | undefined =>
  formBar()?.props.title;

export const isRepaymentFormOpen = () => formBar() !== undefined;

/** The native screen New Repayment is presented in. */
export function repaymentForm(): HostView {
  const bar = formBar();
  const form = bar && presentedScreen(bar);
  if (form === undefined) throw new Error('New Repayment is not open');
  return form;
}

const inForm = () => within(repaymentForm());

/** Whether New Repayment is a sheet, as iOS presents one. */
export const isRepaymentSheet = () =>
  ['formSheet', 'pageSheet', 'modal'].includes(
    repaymentForm().props.stackPresentation,
  );

/** Whether New Repayment sits inside a tab, above the tab bar rather than over it. */
export function repaymentFormIsInATab() {
  for (let outer = repaymentForm().parent; outer; outer = outer.parent)
    if (/^RNSTabsScreen/.test(String(outer.type))) return true;
  return false;
}

/** Swipes New Repayment down, as iOS reports it (swipeFormDown in ledger-expense-app). */
export async function swipeRepaymentDown() {
  const form = repaymentForm();
  if (form.props.preventNativeDismiss === true)
    await fireEvent(form, 'nativeDismissCancelled', {
      nativeEvent: { dismissCount: 1 },
    });
  else if (form.props.gestureEnabled === false)
    await fireEvent(form, 'gestureCancel', { nativeEvent: {} });
  else await fireEvent(form, 'dismissed', { nativeEvent: { dismissCount: 1 } });
  await settle();
}

/** Waits until New Repayment or Edit Repayment is open and shows its rows. */
export async function expectRepaymentForm() {
  await waitFor(() => expect(isRepaymentFormOpen()).toBe(true));
  await waitFor(() =>
    expect(inForm().queryByLabelText(/^Amount in /)).not.toBeNull(),
  );
  await settle();
}

export async function expectRepaymentFormClosed() {
  await waitFor(() => expect(isRepaymentFormOpen()).toBe(false));
}

/** A button of New Repayment's navigation bar. */
export function repaymentButton(name: 'Cancel' | 'Add' | 'Save') {
  const bar = formBar();
  if (bar === undefined) throw new Error('New Repayment is not open');
  return barActionOn(bar, name);
}

/** Presses a button of New Repayment's navigation bar and lets the save, if any, finish. */
export async function pressInRepayment(name: 'Cancel' | 'Add' | 'Save') {
  await repaymentButton(name).press();
  await settle();
}

/** The names of the buttons on each side of the navigation bar of New Repayment, or of the form titled `title`. */
export const repaymentBarSides = (title = NEW_REPAYMENT) =>
  onAndroid()
    ? headerButtons(title)
    : (() => {
        const { left, right } = barItems(title);
        const names = (items: unknown[]) =>
          items.map((item) => String(item).replace(/ \(.*\)$/, ''));
        return { left: names(left), right: names(right) };
      })();

export const repaymentAmountField = () =>
  inForm().getByLabelText(/^Amount in /);

/** The form's currency, as the amount field's name gives it. */
export const repaymentCurrency = () =>
  nameOf(repaymentAmountField()).replace(/^Amount in /, '');

function dateField() {
  const fields = componentsIn(
    repaymentForm(),
    (type) => typeof type === 'function' && type.name === 'DateField',
  );
  expect(fields).toHaveLength(1);
  return fields[0];
}

/** The form's date field, the ui/ DateField. */
export const repaymentDateField = () => dateField().props as DateFieldProps;

/** The view of the form's date field. */
export const repaymentDateView = (): HostView => dateField().view;

/** Chooses `date` in the date field's picker. */
export async function chooseRepaymentDate(date: string) {
  await act(async () => repaymentDateField().onChange(date));
  await settle();
}

// The rows that open a list

const menuFields = () =>
  componentsIn(
    repaymentForm(),
    (type) => typeof type === 'function' && type.name === 'MenuField',
  ).map(({ props, view }) => ({ props: props as MenuFieldProps, view }));

function menuField(row: RepaymentRow) {
  const found = menuFields().filter((field) => field.props.label === row);
  if (found.length !== 1)
    throw new Error(`Expected one ${row} menu, found ${found.length}`);
  return found[0];
}

function rowButton(row: RepaymentRow) {
  const found = inForm()
    .queryAllByRole('button')
    .find((button) => nameOf(button).startsWith(`${row}, `));
  if (found === undefined) throw new Error(`No ${row} on New Repayment`);
  return found;
}

/** The view of the row, to compare where it sits. */
export const repaymentRowView = (row: RepaymentRow): HostView =>
  onAndroid() ? rowButton(row) : menuField(row).view;

/** The form's From, To and Currency rows, top to bottom, by their names. */
export const repaymentRows = () =>
  (onAndroid()
    ? inForm().queryAllByRole('button').map(nameOf)
    : menuFields().map(({ props }) => `${props.label}, ${props.value}`)
  ).filter((name) => ROWS.test(name));

const isDisabled = (view: HostView) =>
  view.props.accessibilityState?.disabled === true ||
  view.props['aria-disabled'] === true ||
  view.props.disabled === true ||
  view.props.editable === false;

const isSelected = (view: HostView) =>
  view.props.accessibilityState?.selected === true ||
  view.props['aria-selected'] === true;

/** Whether the row can't be pressed. */
export const isRepaymentRowDisabled = (row: RepaymentRow) =>
  onAndroid()
    ? isDisabled(rowButton(row))
    : menuField(row).props.disabled === true;

const SCREEN = /^RNS(Modal)?Screen$/;

/**
 * The open list titled `row`, a sheet on Android: a screen with that title; else the
 * React Native Modal around a header with that title; else the nearest view around
 * that header that holds the list's Cancel.
 */
function listSheet(row: RepaymentRow): HostView | undefined {
  const bar = navigationBars()
    .filter((candidate) => candidate.props.title === row)
    .at(-1);
  if (bar !== undefined) {
    for (let outer = bar.parent; outer; outer = outer.parent)
      if (SCREEN.test(String(outer.type))) return outer;
    return bar;
  }
  const header = screen.queryAllByRole('header', { name: row }).at(-1);
  // The sheet's header row holds Cancel and the title, and its options are in a
  // view beside it: climb until the view holds Cancel and another button, as the
  // expense form's lists do (ledger-group-expense-app).
  let withCancel: HostView | undefined;
  for (let outer = header?.parent; outer; outer = outer.parent) {
    if (String(outer.type) === 'Modal') return outer;
    if (SCREEN.test(String(outer.type))) break;
    const names = within(outer).queryAllByRole('button').map(nameOf);
    if (!names.includes('Cancel')) continue;
    if (names.some((name) => name !== 'Cancel')) return outer;
    withCancel ??= outer;
  }
  return withCancel;
}

/**
 * Presses Android's back button while the row's list is open. A sheet drawn in a
 * Modal hears it as a request to close, which Jest's hardwareBackPress never sends.
 */
export async function pressBackOnRepaymentList(row: RepaymentRow) {
  const header = screen.queryAllByRole('header', { name: row }).at(-1);
  let modal: HostView | undefined;
  for (let outer = header?.parent; outer && !modal; outer = outer.parent)
    if (typeof outer.props.onRequestClose === 'function') modal = outer;
  if (modal !== undefined)
    await act(async () => {
      await fireEvent(modal, 'requestClose');
    });
  else await pressBack();
  await settle();
}

/** Whether the list of the row is open as a sheet, on Android. */
export const isRepaymentListOpen = (row: RepaymentRow) =>
  listSheet(row) !== undefined;

/** Opens the list of the row: presses the row on Android; on iOS only checks that its menu can open. */
export async function openRepaymentList(row: RepaymentRow) {
  if (!onAndroid()) {
    expect(menuField(row).props.disabled === true).toBe(false);
    return;
  }
  await fireEvent.press(rowButton(row));
  await waitFor(() => expect(isRepaymentListOpen(row)).toBe(true));
  await settle();
}

/** What the list of the row holds, top to bottom, as [name, selected]; on Android the list must be open. */
export function repaymentListOptions(row: RepaymentRow) {
  if (!onAndroid()) {
    const { props } = menuField(row);
    return props.options.map(
      (option) => [option.name, props.selected.includes(option.id)] as const,
    );
  }
  const sheet = listSheet(row);
  if (sheet === undefined) throw new Error(`${row} is not open`);
  return within(sheet)
    .queryAllByRole('button')
    .filter((button) => nameOf(button) !== 'Cancel')
    .map((button) => [nameOf(button), isSelected(button)] as const);
}

/** Closes the open list with its Cancel, on Android; on iOS the form hears nothing when a menu closes. */
export async function cancelRepaymentList(row: RepaymentRow) {
  if (!onAndroid()) return;
  const bar = barTitled(row);
  if (bar !== undefined) await barActionOn(bar, 'Cancel').press();
  else {
    const sheet = listSheet(row);
    if (sheet === undefined) throw new Error(`${row} is not open`);
    await fireEvent.press(
      within(sheet).getByRole('button', { name: 'Cancel' }),
    );
  }
  await settle();
  await waitFor(() => expect(isRepaymentListOpen(row)).toBe(false));
}

/** Chooses `name` in the list of the row, as the list shows it, such as Taylor (You). */
export async function chooseInRepayment(row: RepaymentRow, name: string) {
  if (!onAndroid()) {
    const { props } = menuField(row);
    if (props.disabled) throw new Error(`The ${row} menu is disabled`);
    const option = props.options.find((candidate) => candidate.name === name);
    if (option === undefined) throw new Error(`${row} has no ${name}`);
    await act(async () => props.onSelect(option.id));
    await settle();
    return;
  }
  await openRepaymentList(row);
  const sheet = listSheet(row)!;
  const button = within(sheet)
    .queryAllByRole('button')
    .find((candidate) => nameOf(candidate) === name);
  if (button === undefined) throw new Error(`${row} has no ${name}`);
  await fireEvent.press(button);
  await settle();
  await waitFor(() => expect(isRepaymentListOpen(row)).toBe(false));
}

// Recording a repayment

export interface RepaymentInput {
  /** Who paid, as the From list shows them, such as Taylor (You); left as the form opens when undefined. */
  from?: string;
  /** Who received, as the To list shows them. */
  to?: string;
  currency?: string;
  amount?: string;
  /** YYYY-MM-DD */
  date?: string;
}

/** Fills the open New Repayment: From, To, the currency, the amount, then the date. */
export async function fillRepayment({
  from,
  to,
  currency,
  amount,
  date,
}: RepaymentInput) {
  if (from !== undefined) await chooseInRepayment('From', from);
  if (to !== undefined) await chooseInRepayment('To', to);
  if (currency !== undefined) await chooseInRepayment('Currency', currency);
  if (amount !== undefined)
    await fireEvent.changeText(repaymentAmountField(), amount);
  if (date !== undefined) await chooseRepaymentDate(date);
  await settle();
}

/** The Record Repayment row of the open Balances, if it shows one. */
export const recordRepaymentButton = () =>
  within(screenOf('Balances'))
    .queryAllByRole('button')
    .find((button) => nameOf(button) === RECORD_REPAYMENT);

/** Presses Record Repayment in the open Balances and waits for New Repayment. */
export async function pressRecordRepayment() {
  const button = recordRepaymentButton();
  if (button === undefined)
    throw new Error('Balances shows no Record Repayment');
  await fireEvent.press(button);
  await settle();
  await expectRepaymentForm();
}

/** Shows the group's screen, opens its Balances and, from there, New Repayment. */
export async function openNewRepayment(group: string) {
  await showGroup(group);
  await openBalances(group);
  await pressRecordRepayment();
}

/** Opens New Repayment by its URL, for the group with the ID `groupId`. */
export async function pushNewRepayment(groupId: string) {
  await push(`/repayments/new?groupId=${groupId}`);
  await expectOpen(NEW_REPAYMENT);
  await settle();
}

/**
 * Records a repayment in the group as a person would, from its screen: Balances,
 * Record Repayment, the form, Add, then Close on Balances. Ends on the group's screen.
 */
export async function recordRepayment(group: string, input: RepaymentInput) {
  await openNewRepayment(group);
  await fillRepayment(input);
  await pressInRepayment('Add');
  await expectRepaymentFormClosed();
  await closeBalances();
  await settle();
}

// Repayment rows on the group's screen

/** The repayment rows on the group's screen, top to bottom: the elements a screen reader reads as <who paid whom>, <amount>, Repayment, <date>. */
export const repaymentRowsOn = (group: string) =>
  within(screenOf(group)).queryAllByLabelText(/, Repayment, /);

/** What a screen reader reads for each repayment row on the group's screen, top to bottom. */
export const repaymentRowNames = (group: string) =>
  repaymentRowsOn(group).map(nameOf);

/** The first lines of the repayment rows on the group's screen, top to bottom, such as Casey paid you. */
export const repaymentRowTitles = (group: string) =>
  repaymentRowsOn(group).map((row) => linesIn(row)[0]);

/** The repayment row on the group's screen whose first line is `title`. */
export function repaymentRowOn(group: string, title: string) {
  const found = repaymentRowsOn(group).find((row) => linesIn(row)[0] === title);
  if (found === undefined) throw new Error(`No row for ${title} on ${group}`);
  return found;
}

/** The names of the symbols a repayment row draws, on this platform. */
export const repaymentRowIcons = (row: HostView) =>
  iconsIn(row, onAndroid() ? 'android' : 'ios').map((icon) => icon.name);

/**
 * The lines among `lines` that are a card's title in `titles` or a repayment row's
 * first line, in the order the screen shows them: how cards and repayment rows
 * are ordered among each other.
 */
export const orderOf = (lines: string[], titles: string[]) =>
  lines.filter((line) => titles.includes(line) || / paid /.test(line));

// A repayment's details, and its read-only details in Deleted Expenses

const details = detailsTitled(REPAYMENT, 'Repayment actions');

/** The navigation bars titled Repayment on the tab, bottom first. */
export const repaymentBars = details.bars;

/** The native screen of the repayment's details open on the tab. */
export const repaymentScreen = details.screen;

/** The lines of text on the repayment's details open on the tab, top to bottom. */
export const repaymentLines = details.lines;

/** The iOS bar items at the right of the details' bar on the tab, from the trailing edge. */
export const repaymentBarItems = details.barItems;

/** The items of the Repayment actions menu on the details' bar on the tab, as iOS shows them. */
export const repaymentMenuItems = details.menuItems;

/** The Android header buttons at the right of the details' bar on the tab, left to right. */
export const repaymentHeaderButtons = details.headerButtons;

/** Whether the details' bar on the tab offers the Repayment actions menu. */
export const hasRepaymentActions = details.hasActions;

/** Chooses `action` in the Repayment actions menu of the details open on the tab. */
export const chooseRepaymentAction = details.chooseAction;

/** The details' Edit on the tab, if its bar has one: whether it is disabled, and a press. */
export function repaymentEdit(on: ExpenseTab = 'Groups') {
  try {
    return barActionOn(details.bar(on), 'Edit');
  } catch {
    return undefined;
  }
}

/**
 * Opens the details of the repayment whose row on the group's screen starts with
 * `title`, such as Casey paid you; the group's screen is open on the tab `on`.
 */
export async function openRepayment(
  group: string,
  title: string,
  on: ExpenseTab = 'Groups',
) {
  await waitFor(() => expect(repaymentRowTitles(group)).toContain(title));
  const before = repaymentBars(on).length;
  await fireEvent.press(repaymentRowOn(group, title));
  await waitFor(() => expect(repaymentBars(on)).toHaveLength(before + 1));
  await waitFor(() => expect(repaymentLines(on)).toContain(title));
  await settle();
}

/** Presses Edit on the details open on the tab and waits for Edit Repayment. */
export async function pressEditRepayment(on: ExpenseTab = 'Groups') {
  const edit = repaymentEdit(on);
  if (edit === undefined) throw new Error('The details have no Edit');
  await edit.press();
  await waitFor(() => expect(repaymentFormTitle()).toBe(EDIT_REPAYMENT));
  await expectRepaymentForm();
}

/** Opens Edit Repayment by its URL, for the repayment with the ID `id`. */
export async function pushEditRepayment(id: string) {
  await push(`/repayments/${id}/edit`);
  await expectOpen(EDIT_REPAYMENT);
  await settle();
}

/**
 * Changes the repayment whose row on the group's screen starts with `title`, as a person
 * would: its details, Edit, the form, Save. Ends on the details, on the Groups tab.
 */
export async function editRepayment(
  group: string,
  title: string,
  input: RepaymentInput,
) {
  await showGroup(group);
  await openRepayment(group, title);
  await pressEditRepayment();
  await fillRepayment(input);
  await pressInRepayment('Save');
  await expectRepaymentFormClosed();
  await settle();
}

/**
 * Deletes the repayment whose row on the group's screen starts with `title`, as a person
 * would: its details, Repayment actions, Delete. Ends on the group's screen, on Groups.
 */
export async function deleteRepayment(group: string, title: string) {
  await showGroup(group);
  await openRepayment(group, title);
  await chooseRepaymentAction('Groups', 'Delete');
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  await settle();
}

/** The repayment rows on Deleted Expenses, top to bottom. */
export const deletedRepaymentRows = () =>
  deletedCards().filter((row) => /, Repayment, /.test(nameOf(row)));

/** What a screen reader reads for each repayment row on Deleted Expenses, top to bottom. */
export const deletedRepaymentNames = () => deletedRepaymentRows().map(nameOf);

/** Opens the read-only details of the repayment whose row on Deleted Expenses, open on the tab `on`, starts with `title`. */
export async function openDeletedRepayment(
  title: string,
  on: ExpenseTab = 'Groups',
) {
  await waitFor(() => expect(deletedTitles()).toContain(title));
  const row = deletedRepaymentRows().find(
    (candidate) => linesIn(candidate)[0] === title,
  );
  if (row === undefined)
    throw new Error(`No row for ${title} on ${DELETED_EXPENSES}`);
  const before = repaymentBars(on).length;
  await fireEvent.press(row);
  await waitFor(() => expect(repaymentBars(on)).toHaveLength(before + 1));
  await waitFor(() => expect(repaymentLines(on)).toContain(title));
  await settle();
}

/** The Restore button of the read-only details open on the tab. */
export const repaymentRestore = (on: ExpenseTab = 'Groups') =>
  within(repaymentScreen(on)).getByRole('button', { name: 'Restore' });

/** Presses Restore on the read-only details open on the tab, and lets the save, if any, finish. */
export async function pressRestoreRepayment(on: ExpenseTab = 'Groups') {
  await fireEvent.press(repaymentRestore(on));
  await settle();
}

/**
 * Opens the group's Deleted Expenses on the Groups tab, restores the repayment whose row
 * starts with `title` from its read-only details, and goes back to the group's screen.
 */
export async function restoreRepayment(group: string, title: string) {
  await showDeletedExpenses(group);
  await openDeletedRepayment(title);
  await pressRestoreRepayment();
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  await goBackFrom(DELETED_EXPENSES);
  await expectOpen(group);
  await settle();
}

// Brisbane, for the tests of what happens to a repayment after it is recorded

/** Brisbane, with Casey and Blake added after you. */
export const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
export const YOU = 'Taylor (You)';
export const EVERYONE = [YOU, 'Casey', 'Blake'];

/** Adds a Brisbane expense through New Expense: 60.00 USD today, split between all three, unless told otherwise. */
export async function spend(
  title: string,
  payer: string,
  {
    amount = '60.00',
    sharers = EVERYONE,
    date,
    currency = 'USD',
  }: {
    amount?: string;
    sharers?: string[];
    date?: string;
    currency?: string;
  } = {},
) {
  setRegionCurrency(currency);
  await addGroupExpense({
    group: 'Brisbane',
    title,
    amount,
    payer,
    sharers,
    date,
  });
  setRegionCurrency('USD');
}

/** Records a repayment in Brisbane; ends on Brisbane's screen. */
export const repay = (input: RepaymentInput) =>
  recordRepayment('Brisbane', input);

/** Starts with Brisbane and Dinner, 60.00 USD today that `payer` pays, split between all three. */
export async function startWithDinner(payer = YOU) {
  const app = await startWithGroups(BRISBANE);
  await spend('Dinner', payer);
  return app;
}

/** Starts with Dinner, which Taylor pays, and the repayment the tests change: today Casey pays Taylor 20.00 USD. Ends on Brisbane's screen. */
export async function startWithCaseysRepayment() {
  const app = await startWithDinner();
  await repay({ from: 'Casey', to: YOU, amount: '20' });
  return app;
}
