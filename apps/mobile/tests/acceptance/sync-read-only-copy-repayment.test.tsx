import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { setGroupArchived } from '../../src/groups';
import { listRepayments } from '../../src/ledger';
import { contentButton } from './group-archive-app';
import {
  alertsShown,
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
import {
  ARCHIVED_GROUP,
  READ_ONLY_COPY,
  expectRepaymentForm,
  expectRepaymentFormClosed,
  fillRepayment,
  isRepaymentFormOpen,
  pressInRepayment,
  pushNewRepayment,
  recordRepaymentButton,
  repaymentRowTitles,
} from './ledger-repayment-app';
import { mistakes, removeWorld, resetWorld } from './sharing-app';
import { startDecisionApi, syncs } from './sharing-decision-app';
import {
  NO_MEMBER_BANNER,
  startRemovalApi,
  thisPhoneIsRemoved,
} from './sharing-removal-app';
import { settle } from './shell-appearance-app';
import { tapTab } from './shell-tabs-app';
import { appDatabase, eachTestGetsAPhone, groupId } from './sync-app';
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

test('[LEDGER-350.1] lists the repayments on the screen of a read-only copy', async () => {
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
