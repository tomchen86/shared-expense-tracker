import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { setGroupArchived } from '../../src/groups';
import { listRepayments } from '../../src/ledger';
import {
  contentButton,
  openArchivedGroup,
  openArchivedGroups,
} from './group-archive-app';
import {
  alertsShown,
  goBackFrom,
  isOpen,
  openGroup,
  pressAlertButton,
  textsOn,
} from './group-details-app';
import {
  balanceButtons,
  closeBalances,
  openBalances,
  showGroup,
} from './group-balances-app';
import { addExpense } from './ledger-expense-app';
import {
  addGroupExpense,
  archiveGroup,
  groupLines,
} from './ledger-group-expense-app';
import {
  ARCHIVED_GROUP,
  EDIT_READ_ONLY_COPY,
  READ_ONLY_COPY,
  REPAYMENT,
  deleteRepayment,
  expectRepaymentForm,
  expectRepaymentFormClosed,
  fillRepayment,
  isRepaymentFormOpen,
  openDeletedRepayment,
  openRepayment,
  orderOf,
  pressInRepayment,
  pressRestoreRepayment,
  pushEditRepayment,
  pushNewRepayment,
  recordRepaymentButton,
  repaymentBars,
  repaymentEdit,
  repaymentLines,
  repaymentMenuItems,
  repaymentRestore,
  repaymentRowTitles,
} from './ledger-repayment-app';
import {
  deleteByAction,
  expectCards,
  expectDeleted,
  noticeShown,
  openDeletedExpenses,
  pressAgainBeforeRender,
  pressUndo,
  undoButton,
} from './ledger-trash-app';
import { mistakes, removeWorld, resetWorld } from './sharing-app';
import { startDecisionApi, syncs } from './sharing-decision-app';
import {
  NO_MEMBER_BANNER,
  startRemovalApi,
  thisPhoneIsRemoved,
} from './sharing-removal-app';
import { holdReads } from './ledger-expense-list-app';
import { failWrites, holdWrites, settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { appDatabase, eachTestGetsAPhone, groupId, unsent } from './sync-app';
import {
  lunchCreated,
  otherPhoneUploads,
  startEventApi,
  startSynced,
} from './sync-screens-app';

// Runs on iOS, as sync-read-only-copy.test.tsx does: each test starts the whole app with
// Taylor saved as your name and Brisbane's members Taylor, Casey and Blake, a shared
// ledger that syncs (sync-screens-app), and Tokyo with Casey, which is not shared. Then
// the API stops counting the phone among Brisbane's member devices, which leaves a
// read-only copy on the phone (ADR-0041). The tests look at the copy's repayments.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('sync-read-only-copy-repayment-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const GROUPS = { Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] };

/** The stored repayments of the group named `group`. */
const repaymentsOf = async (group: string) =>
  listRepayments(appDatabase(), await groupId(group));

/** Records in the group, by New Repayment's URL, that Taylor paid Casey 20.00 USD. */
async function taylorRepaysCaseyIn(group: string) {
  await tapTab('Groups');
  await pushNewRepayment(await groupId(group));
  await expectRepaymentForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  await pressInRepayment('Add');
  await expectRepaymentFormClosed();
}

/** Brisbane is a read-only copy because the phone was removed, and its screen is open on the Groups tab. */
async function copyIsOpen() {
  await thisPhoneIsRemoved('Brisbane');
  await tapTab('Groups');
  if (!isOpen('Brisbane')) await openGroup('Brisbane');
  await waitFor(() => expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER));
}

/** The phone has Lunch, which another phone added to Brisbane: you owe half of it, so Brisbane's screen shows your net balance. */
async function withLunch() {
  otherPhoneUploads(await groupId('Brisbane'), await lunchCreated());
  await syncs();
}

test('[GROUPS-178.1] shows no Record Repayment in the Balances of a read-only copy', async () => {
  await startSynced(GROUPS);
  await withLunch();
  await showGroup('Brisbane');
  await openBalances('Brisbane');
  expect(recordRepaymentButton()).toBeDefined();
  await closeBalances();

  await copyIsOpen();
  await fireEvent.press(balanceButtons('Brisbane')[0]);
  await waitFor(() => expect(isOpen('Balances')).toBe(true));
  await settle();

  expect(recordRepaymentButton()).toBeUndefined();
});

test('[LEDGER-349.1] refuses to save a repayment in a read-only copy and says why', async () => {
  await startSynced(GROUPS);
  await copyIsOpen();
  await pushNewRepayment(await groupId('Brisbane'));
  await expectRepaymentForm();
  await fillRepayment({ to: 'Casey', amount: '20' });

  await pressInRepayment('Add');

  expect(alertsShown().at(-1)).toEqual(READ_ONLY_COPY);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(await repaymentsOf('Brisbane')).toEqual([]);
});

/** Archives the group in the phone's data, as Archive does, whatever screen is open. */
async function archive(group: string) {
  const id = await groupId(group);
  await act(async () => {
    await setGroupArchived(appDatabase(), id, true);
  });
  await settle();
}

test('[LEDGER-349.1] answers Read-only Copy, not Archived Group, in a read-only copy that is archived', async () => {
  await startSynced(GROUPS);
  await copyIsOpen();
  await archive('Brisbane');
  const shown = alertsShown().length;
  await pushNewRepayment(await groupId('Brisbane'));
  await expectRepaymentForm();
  await fillRepayment({ to: 'Casey', amount: '20' });

  await pressInRepayment('Add');

  expect(alertsShown().slice(shown)).toEqual([READ_ONLY_COPY]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(await repaymentsOf('Brisbane')).toEqual([]);
});

test('[LEDGER-349.1] refuses to save when the ledger became a read-only copy after the form opened', async () => {
  await startSynced(GROUPS);
  await tapTab('Groups');
  await pushNewRepayment(await groupId('Brisbane'));
  await expectRepaymentForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  const shown = alertsShown().length;
  // The form opened on a shared ledger; only now does the phone learn it was removed.
  await thisPhoneIsRemoved('Brisbane');

  await pressInRepayment('Add');

  expect(alertsShown().slice(shown)).toEqual([READ_ONLY_COPY]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(await repaymentsOf('Brisbane')).toEqual([]);
});

test('[LEDGER-349.1] refuses to save when the group was archived after the form opened', async () => {
  await startSynced(GROUPS);
  await tapTab('Groups');
  await pushNewRepayment(await groupId('Tokyo'));
  await expectRepaymentForm();
  await fillRepayment({ to: 'Casey', amount: '20' });
  const shown = alertsShown().length;
  await archive('Tokyo');

  await pressInRepayment('Add');

  expect(alertsShown().slice(shown)).toEqual([ARCHIVED_GROUP]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(await repaymentsOf('Tokyo')).toEqual([]);
});

test('[LEDGER-350.3] lists the repayments on the screen of a read-only copy', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');

  await copyIsOpen();

  await waitFor(() =>
    expect(repaymentRowTitles('Brisbane')).toEqual(['You paid Casey']),
  );
});

test('[GROUPS-180.1] deletes the repayments of a read-only copy with the copy, and no other group’s', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await taylorRepaysCaseyIn('Tokyo');
  const brisbane = await groupId('Brisbane');
  expect(await listRepayments(appDatabase(), brisbane)).toHaveLength(1);
  const tokyo = await repaymentsOf('Tokyo');
  expect(tokyo).toHaveLength(1);
  await copyIsOpen();

  await fireEvent.press(contentButton('Brisbane', 'Delete Copy'));
  await settle();
  await pressAlertButton('Delete');

  await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
  expect(await listRepayments(appDatabase(), brisbane)).toEqual([]);
  expect(await listRepayments(appDatabase())).toEqual(tokyo);
});

test("[LEDGER-350.3] keeps another group's repayment after the nearest of that group's expenses saved before it, once Delete Copy deletes the copy's expense it was saved right after", async () => {
  await startSynced(GROUPS);
  const spend = (group: string, title: string) =>
    addGroupExpense({
      group,
      title,
      payer: 'Casey',
      sharers: ['Taylor (You)', 'Casey'],
    });
  await spend('Tokyo', 'Dinner');
  await spend('Tokyo', 'Lunch');
  // Brisbane's expense, the last one saved before Tokyo's repayment.
  await spend('Brisbane', 'Coffee');
  await taylorRepaysCaseyIn('Tokyo');
  await spend('Tokyo', 'Taxi');
  await showGroup('Tokyo');
  const order = () => orderOf(groupLines('Tokyo'), ['Dinner', 'Lunch', 'Taxi']);
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', 'You paid Casey', 'Lunch', 'Dinner']),
  );
  await goBackFrom('Tokyo');
  await copyIsOpen();

  await fireEvent.press(contentButton('Brisbane', 'Delete Copy'));
  await settle();
  await pressAlertButton('Delete');

  await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
  await showGroup('Tokyo');
  // Not below every expense, as a repayment that follows none is, and not right above
  // Dinner, the earliest of Tokyo's two that were saved before Coffee.
  await waitFor(() =>
    expect(order()).toEqual(['Taxi', 'You paid Casey', 'Lunch', 'Dinner']),
  );
});

// A repayment of a read-only copy can only be looked at

const ROW = 'You paid Casey';

test('[LEDGER-376.1] shows Status as Read-only copy and disables Edit and Delete on the details of a repayment of a read-only copy', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await copyIsOpen();

  await openRepayment('Brisbane', ROW);

  expect(repaymentLines('Groups').slice(-4)).toEqual([
    'Group',
    'Brisbane',
    'Status',
    'Read-only copy',
  ]);
  expect(repaymentEdit('Groups')?.disabled).toBe(true);
  expect(repaymentMenuItems('Groups')).toEqual([
    { title: 'Delete', disabled: true },
  ]);
});

test('[LEDGER-376.1] still says Read-only copy on the details of a repayment of an archived read-only copy', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await thisPhoneIsRemoved('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');

  await openRepayment('Brisbane', ROW, 'Settings');

  expect(repaymentLines('Settings').slice(-2)).toEqual([
    'Status',
    'Read-only copy',
  ]);
  expect(repaymentEdit('Settings')?.disabled).toBe(true);
});

test.each([
  ['a read-only copy', false],
  ['a read-only copy that is archived, without saying Archived Group', true],
])(
  '[LEDGER-376.1] refuses to save a change to a repayment of %s and says why',
  async (_name, archived) => {
    await startSynced(GROUPS);
    await taylorRepaysCaseyIn('Brisbane');
    const before = await repaymentsOf('Brisbane');
    expect(before).toHaveLength(1);
    await copyIsOpen();
    if (archived) await archive('Brisbane');
    const shown = alertsShown().length;
    await pushEditRepayment(before[0].id);
    await fillRepayment({ amount: '15' });

    await pressInRepayment('Save');

    expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
    expect(isRepaymentFormOpen()).toBe(true);
    expect(await repaymentsOf('Brisbane')).toEqual(before);
  },
);

test('[LEDGER-376.1] refuses to save a change when the ledger became a read-only copy after Edit Repayment opened', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  const before = await repaymentsOf('Brisbane');
  expect(before).toHaveLength(1);
  await pushEditRepayment(before[0].id);
  await fillRepayment({ amount: '15' });
  const shown = alertsShown().length;
  // The form opened on a shared ledger; only now does the phone learn it was removed.
  await thisPhoneIsRemoved('Brisbane');

  await pressInRepayment('Save');

  expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
  expect(isRepaymentFormOpen()).toBe(true);
  expect(await repaymentsOf('Brisbane')).toEqual(before);
});

test("[LEDGER-381.1] [LEDGER-379.1] lists a deleted repayment on a read-only copy's Deleted Expenses, and cannot restore it", async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  await copyIsOpen();

  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
  await openDeletedRepayment(ROW);

  expect(repaymentRestore()).toBeDisabled();
  await pressRestoreRepayment();
  expect(repaymentBars('Groups')).toHaveLength(1);
  await goBackFrom(REPAYMENT);
  await expectDeleted([ROW]);
});

test('[LEDGER-391.3] does not restore a repayment when Undo is pressed after the ledger became a read-only copy: it says why, the notice goes, and no event is written', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  // The notice came up on a shared ledger; only now does the phone learn it was removed.
  await thisPhoneIsRemoved('Brisbane');
  expect(noticeShown()).toBe(true);
  const events = await unsent();
  const shown = alertsShown().length;

  await pressUndo('repayment');

  expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
  expect(noticeShown()).toBe(false);
  expect(await unsent()).toEqual(events);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
  await openDeletedExpenses('Brisbane');
  await expectDeleted([ROW]);
});

test('[LEDGER-391.3] [LEDGER-382.2] says only Read-only Copy, not Unable to Update Trash, when the local data cannot be written either', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  await thisPhoneIsRemoved('Brisbane');
  expect(noticeShown()).toBe(true);
  const shown = alertsShown().length;
  failWrites();

  await pressUndo('repayment');

  // The copy is the reason; trying again would not help.
  expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
  expect(noticeShown()).toBe(false);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
});

test('[LEDGER-391.3] says so once when Undo is pressed twice before the first press is done', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  await thisPhoneIsRemoved('Brisbane');
  expect(noticeShown()).toBe(true);
  const shown = alertsShown().length;
  const undo = undoButton('repayment')!;

  // The second press arrives while the first one's write has not finished.
  const writes = holdWrites();
  await fireEvent.press(undo);
  await fireEvent.press(undo);
  await writes.release();
  await settle();

  expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
  expect(noticeShown()).toBe(false);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
});

test("[LEDGER-391.3] says so once when Undo is pressed again after the first press's write, while the first press still reads the group", async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  await thisPhoneIsRemoved('Brisbane');
  expect(noticeShown()).toBe(true);
  const shown = alertsShown().length;
  const undo = undoButton('repayment')!;

  // The first press's write finishes and its read of the group waits; the notice is still up.
  const reads = holdReads();
  const writes = holdWrites();
  await fireEvent.press(undo);
  await writes.release();
  await settle();
  expect(noticeShown()).toBe(true);
  await fireEvent.press(undo);
  await settle();
  await reads.release();
  await settle();

  expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
  expect(noticeShown()).toBe(false);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
});

test("[LEDGER-391.3] says so once when Undo is pressed again after the first press's alert, while the notice is still on the screen", async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  await thisPhoneIsRemoved('Brisbane');
  expect(noticeShown()).toBe(true);
  const shown = alertsShown().length;
  const undo = undoButton('repayment')!;
  const reads = holdReads();
  await fireEvent.press(undo);
  await settle();

  await pressAgainBeforeRender(undo, reads.release, () => {
    // The first press is done and its alert is up; the notice has not gone yet.
    expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
    expect(noticeShown()).toBe(true);
  });

  expect(alertsShown().slice(shown)).toEqual([EDIT_READ_ONLY_COPY]);
  expect(noticeShown()).toBe(false);
  expect(repaymentRowTitles('Brisbane')).toEqual([]);
});

// An Undo notice outlives nothing that Delete Copy deletes (LEDGER-413.1)

/** On Brisbane's open screen, a read-only copy's: Delete Copy, then Delete; waits until the screen has closed. */
async function deleteTheCopy() {
  await fireEvent.press(contentButton('Brisbane', 'Delete Copy'));
  await settle();
  await pressAlertButton('Delete');
  await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
}

test('[LEDGER-413.1] [GROUPS-180.1] takes the Undo notice of a repayment away at once when Delete Copy deletes the repayment with the copy', async () => {
  await startSynced(GROUPS);
  await taylorRepaysCaseyIn('Brisbane');
  await deleteRepayment('Brisbane', ROW);
  await copyIsOpen();
  // The notice came up on a shared ledger, and its 5 seconds have not passed.
  expect(undoButton('repayment')).not.toBeNull();

  await deleteTheCopy();

  expect(noticeShown()).toBe(false);
});

test('[LEDGER-413.1] [GROUPS-158.1] takes the Undo notice of an expense away at once when Delete Copy deletes the expense with the copy', async () => {
  await startSynced(GROUPS);
  await withLunch();
  await tapTab('Expenses');
  await deleteByAction('Lunch');
  await copyIsOpen();
  expect(undoButton('Lunch')).not.toBeNull();

  await deleteTheCopy();

  expect(noticeShown()).toBe(false);
});

test('[LEDGER-413.1] keeps the Undo notice of a personal expense when Delete Copy deletes a group, and its Undo still restores the expense', async () => {
  await startSynced(GROUPS);
  await copyIsOpen();
  await tapTab('Expenses');
  await addExpense();
  await deleteByAction('Coffee run');
  await tapTab('Groups');

  await deleteTheCopy();

  expect(undoButton('Coffee run')).not.toBeNull();
  await pressUndo('Coffee run');
  await tapTab('Expenses');
  await expectCards(['Coffee run']);
});

test.each([
  [
    'an expense',
    'Dinner',
    async () => {
      await addGroupExpense({
        group: 'Tokyo',
        title: 'Dinner',
        payer: 'Casey',
        sharers: ['Taylor (You)', 'Casey'],
      });
      await tapTab('Expenses');
      await deleteByAction('Dinner');
    },
    async () => {
      await tapTab('Expenses');
      await expectCards(['Dinner']);
    },
  ],
  [
    'a repayment',
    'repayment',
    async () => {
      await taylorRepaysCaseyIn('Tokyo');
      await deleteRepayment('Tokyo', ROW);
      await goBackFrom('Tokyo');
    },
    async () => {
      await showGroup('Tokyo');
      await waitFor(() => expect(repaymentRowTitles('Tokyo')).toEqual([ROW]));
    },
  ],
])(
  '[LEDGER-413.1] keeps the Undo notice of %s of another group when Delete Copy deletes Brisbane, and its Undo still restores it',
  async (_, label, deleteInTokyo, expectRestored) => {
    await startSynced(GROUPS);
    await deleteInTokyo();
    await copyIsOpen();
    expect(undoButton(label)).not.toBeNull();

    await deleteTheCopy();

    expect(undoButton(label)).not.toBeNull();
    await pressUndo(label);
    await expectRestored();
  },
);
