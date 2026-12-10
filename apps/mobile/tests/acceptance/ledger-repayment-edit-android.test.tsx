import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { fireEvent, waitFor } from '@testing-library/react-native';
import {
  listDialogButtons,
  listDialogTitle,
  pressInListDialog,
} from './android-dialog-app';
import {
  DISCARD_CHANGES,
  nameOf,
  phoneDatabase,
  pressBack,
  resetPhone,
  watchAlerts,
} from './ledger-expense-app';
import { iconNames } from './shell-actions-app';
import {
  allowWrites,
  holdWrites,
  resetTextSize,
  settle,
} from './shell-appearance-app';
import { navigationBarTitles, tab } from './shell-tabs-app';
import { goBackFrom, isOpen } from './group-details-app';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import { archiveGroup, memberIds } from './ledger-group-expense-app';
import { balanceLines, showGroup } from './group-balances-app';
import {
  DELETED_EXPENSES,
  fakeScreenReader,
  noticeShown,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  EDIT_REPAYMENT,
  REPAYMENT,
  REPAYMENT_IN_DELETED,
  YOU,
  chooseRepaymentAction,
  deleteRepayment,
  expectRepaymentFormClosed,
  fillRepayment,
  isRepaymentFormOpen,
  openDeletedRepayment,
  openRepayment,
  openRepaymentList,
  pressEditRepayment,
  pressInRepayment,
  repaymentAmountField,
  repaymentBarSides,
  repaymentBars,
  repaymentEdit,
  repaymentFields,
  repaymentForm,
  repaymentFormIsInATab,
  repaymentFormTitle,
  repaymentHeaderButtons,
  repaymentLines,
  repaymentListOptions,
  repaymentRowTitles,
  repaymentRows,
  repaymentRowsOn,
  startWithCaseysRepayment,
  storedRepayments,
} from './ledger-repayment-app';
import type { Database } from '../../src/storage';

// Runs on Android only (apps/mobile/jest.config.cjs), as ledger-repayment-edit.test.tsx
// and ledger-repayment-trash.test.tsx do on iOS: a phone database file of its own, in
// Taipei on 2026-10-30, in a region whose currency is USD, with Taylor saved as your
// name, Brisbane's Dinner and the repayment Casey paid you. It checks what differs on
// Android: the header of the details and its Repayment actions dialog, how Edit
// Repayment is presented, its lists as sheets, and the back button.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

// Not virtual, as in the iOS file.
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

/** The ways Android shows a screen rising from the bottom. */
const FROM_THE_BOTTOM = ['slide_from_bottom', 'fade_from_bottom'];
const ROW = 'Casey paid you';

let directory: string;
let file: string;
let alerts: ReturnType<typeof watchAlerts>;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'ledger-repayment-edit-android-'),
  );
  file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabase(file);
  allowWrites();
  resetPhone();
  fakeScreenReader(false);
  alerts = watchAlerts();
});

afterEach(() => {
  jest.restoreAllMocks();
  resetTextSize();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Starts with Dinner and Casey's repayment, and opens the repayment's details from Brisbane's screen. */
async function startOnDetails() {
  await startWithCaseysRepayment();
  await openRepayment('Brisbane', ROW);
}

/** Starts on the details and opens Edit Repayment from their Edit. */
async function startOnEdit() {
  await startOnDetails();
  await pressEditRepayment();
}

// The details

test('[LEDGER-371.1] [SHELL-48.3] puts Edit and Repayment actions in the header of the details on Android, with Delete and Cancel in its list dialog', async () => {
  await startOnDetails();

  await waitFor(() =>
    expect(repaymentHeaderButtons('Groups').map(nameOf)).toEqual([
      'Edit',
      'Repayment actions',
    ]),
  );
  const [edit, menu] = repaymentHeaderButtons('Groups');
  await waitFor(() => expect(iconNames(edit, 'android')).toEqual(['edit']));
  await waitFor(() =>
    expect(iconNames(menu, 'android')).toEqual(['more_vert']),
  );
  await fireEvent.press(menu);
  await settle();

  expect(listDialogTitle()).toBe('Repayment actions');
  expect(listDialogButtons()).toEqual(['Delete', 'Cancel']);
});

test("[LEDGER-370.1] goes back from the details to the group's screen with Back on Android", async () => {
  await startOnDetails();

  await pressBack();

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  expect(isOpen('Brisbane')).toBe(true);
  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']);
});

test('[LEDGER-377.1] moves the repayment to the trash from the dialog of the details on Android', async () => {
  await startOnDetails();

  await chooseRepaymentAction('Groups', 'Delete');

  await waitFor(() =>
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']),
  );
  await waitFor(() => expect(repaymentRowsOn('Brisbane')).toHaveLength(0));
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $40.00"]);
  expect(noticeShown()).toBe(true);
});

test('[LEDGER-377.1] [SHELL-48.3] leaves the repayment alone when the dialog is cancelled on Android', async () => {
  await startOnDetails();
  const [, menu] = repaymentHeaderButtons('Groups');
  await fireEvent.press(menu);
  await settle();

  await pressInListDialog('Cancel');
  await settle();

  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(repaymentLines('Groups')).toContain(ROW);
  expect(noticeShown()).toBe(false);
  await pressBack();
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
});

test("[LEDGER-376.1] disables the header's Edit and Repayment actions on an archived group's repayment on Android", async () => {
  await startWithCaseysRepayment();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await openRepayment('Brisbane', ROW, 'Settings');

  expect(repaymentEdit('Settings')?.disabled).toBe(true);
  expect(repaymentHeaderButtons('Settings').map(nameOf)).toEqual([
    'Edit',
    'Repayment actions',
  ]);
  const [, actions] = repaymentHeaderButtons('Settings');
  expect(actions).toBeDisabled();
  expect(repaymentLines('Settings').slice(-2)).toEqual([
    'Status',
    'Archived · Read-only',
  ]);
});

test('[LEDGER-380.1] puts neither Edit nor Repayment actions on the read-only details on Android, and goes back to Deleted Expenses with Back', async () => {
  await startWithCaseysRepayment();
  await deleteRepayment('Brisbane', ROW);
  await showDeletedExpenses('Brisbane');

  await openDeletedRepayment(ROW);

  expect(repaymentLines('Groups')).toContain(REPAYMENT_IN_DELETED);
  expect(repaymentHeaderButtons('Groups')).toHaveLength(0);
  await pressBack();
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(0));
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    DELETED_EXPENSES,
  ]);
});

// Edit Repayment

test("[LEDGER-372.1] opens Edit Repayment as a full screen with its own header, rising from the bottom over the tab bar, with the repayment's values, on Android", async () => {
  await startOnEdit();

  expect(repaymentFormTitle()).toBe(EDIT_REPAYMENT);
  expect(FROM_THE_BOTTOM).toContain(repaymentForm().props.stackAnimation);
  // Android draws no title bar on a form sheet (react-native-screens), which would
  // leave the form without its Cancel and Save.
  expect(repaymentForm().props.stackPresentation).not.toBe('formSheet');
  expect(repaymentFormIsInATab()).toBe(false);
  expect(repaymentBarSides(EDIT_REPAYMENT)).toEqual({
    left: ['Cancel'],
    right: ['Save'],
  });
  expect(repaymentRows()).toEqual(['From, Casey', 'To, Taylor (You)']);
  expect(repaymentAmountField()).toHaveDisplayValue('20.00');
});

test('[LEDGER-372.1] opens From of Edit Repayment as a sheet with who paid selected, on Android', async () => {
  await startOnEdit();

  await openRepaymentList('From');

  expect(repaymentListOptions('From')).toEqual([
    [YOU, false],
    ['Casey', true],
    ['Blake', false],
  ]);
  expect(isRepaymentFormOpen()).toBe(true);
});

test('[LEDGER-374.2] saves the payer chosen in the sheet and the typed amount on Android, back on the details', async () => {
  await startOnEdit();
  const [before] = await storedRepayments(file);
  const ids = await memberIds(file, 'Brisbane');

  await fillRepayment({ from: 'Blake', amount: '15' });
  await pressInRepayment('Save');

  await expectRepaymentFormClosed();
  await waitFor(() =>
    expect(repaymentLines('Groups').slice(0, 2)).toEqual([
      'Blake paid you',
      '$15.00',
    ]),
  );
  expect(await storedRepayments(file)).toMatchObject([
    { ...repaymentFields(before), payer: ids.Blake, amountMinor: 1500 },
  ]);
});

test('[LEDGER-375.1] closes Edit Repayment with Back when nothing changed, back on the details', async () => {
  await startOnEdit();

  await pressBack();

  await expectRepaymentFormClosed();
  expect(alerts.shown()).toEqual([]);
  expect(repaymentBars('Groups')).toHaveLength(1);
  expect(navigationBarTitles(tab('Groups'))).toEqual([
    'Groups',
    'Brisbane',
    REPAYMENT,
  ]);
});

test('[LEDGER-375.1] asks before Back discards a change in Edit Repayment, and Discard closes it without saving', async () => {
  await startOnEdit();
  await fillRepayment({ amount: '15' });

  await pressBack();
  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([DISCARD_CHANGES]);
  await alerts.choose('Discard');

  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toMatchObject([{ amountMinor: 2000 }]);
});

test('[LEDGER-375.1] keeps Edit Repayment open when Back is pressed while the change is being saved', async () => {
  await startOnEdit();
  await fillRepayment({ amount: '15' });
  const writes = holdWrites();
  await pressInRepayment('Save');

  await pressBack();

  expect(isRepaymentFormOpen()).toBe(true);
  expect(alerts.shown()).toEqual([]);
  await writes.release();
  await settle();
  await expectRepaymentFormClosed();
  expect(await storedRepayments(file)).toMatchObject([{ amountMinor: 1500 }]);
  await goBackFrom(REPAYMENT);
  await showGroup('Brisbane');
  expect(balanceLines('Brisbane')).toEqual(["You're owed: $25.00"]);
});
