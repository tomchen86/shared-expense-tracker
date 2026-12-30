import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { ActionSheetIOS } from 'react-native';
import { fireEvent, within } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  closeBalances,
  groupTotalButtons,
  openBalances,
  showGroup,
} from '../acceptance/group-balances-app';
import { goBackFrom, screenOf } from '../acceptance/group-details-app';
import { groupsRoot } from '../acceptance/groups-app';
import { expectInsights, goBackFromInsights } from '../acceptance/insights-app';
import { resetPhone, watchAlerts } from '../acceptance/ledger-expense-app';
import {
  allowReads,
  expensesRoot,
  holdReads,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import {
  addGroupExpense,
  groupCardTitles,
  startWithGroups,
} from '../acceptance/ledger-group-expense-app';
import { choose } from '../acceptance/ledger-list-filter-app';
import { endSearch, typeSearch } from '../acceptance/ledger-list-find-app';
import { allowWrites, settle } from '../acceptance/shell-appearance-app';
import { nativeViews, selectedTab, tapTab } from '../acceptance/shell-tabs-app';

let mockOpen: () => Promise<Database>;
jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

let directory: string;
beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'matched-group-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => phoneDatabaseWithReads(file);
  allowWrites();
  allowReads();
  resetPhone();
  watchAlerts();
  jest
    .spyOn(ActionSheetIOS, 'showActionSheetWithOptions')
    .mockImplementation(() => undefined);
});
afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

/** Opens Brisbane, where only Casey has spent, from a search on Expenses. */
async function openFromSearch(before?: () => Promise<void>) {
  const app = await startWithGroups({ Brisbane: ['Casey'] });
  for (const title of ['Taxi out', 'Dinner'])
    await addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: ['Casey'],
      title,
      amount: '9',
    });
  await before?.();
  await typeSearch('Expenses', 'taxi');
  const [hit] = within(expensesRoot()).getAllByRole('button', {
    name: 'Brisbane, 1 expense',
  });
  // Two presses open one screen.
  await fireEvent.press(hit);
  await fireEvent.press(hit);
  await settle();
  return app;
}

test('a group keeps the same empty scroll view from the push until its content arrives', async () => {
  await startWithGroups({ Brisbane: [] });
  await tapTab('Groups');
  const reads = holdReads();
  await fireEvent.press(
    within(groupsRoot()).getByRole('button', { name: 'Open Brisbane' }),
  );
  await settle();

  const scroll = (title: string) =>
    nativeViews(/^RCTScrollView$/, screenOf(title))[0];
  const list = scroll('Group Details');
  expect(list).toBeDefined();
  expect(within(list).queryAllByText(/./)).toHaveLength(0);
  expect(within(list).queryAllByLabelText(/./)).toHaveLength(0);

  await reads.release();
  expect(scroll('Brisbane')).toBe(list);
  expect(within(list).getByLabelText('Brisbane')).toBeOnTheScreen();
});

test('what a group found by a search opens stays on the Expenses tab', async () => {
  const app = await openFromSearch();
  expect(groupCardTitles('Brisbane')).toEqual(['Taxi out']);
  await endSearch('Brisbane');
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner', 'Taxi out']);

  await openBalances('Brisbane');
  expect(app.getPathname()).toBe('/matched-group/balances');
  expect(selectedTab()).toBe('Expenses');
  await closeBalances();

  await fireEvent.press(groupTotalButtons('Brisbane')[0]);
  await expectInsights();
  expect(app.getPathname()).toBe('/matched-group/insights');
  await goBackFromInsights();
  await goBackFrom('Brisbane');
  expect(app.getPathname()).toBe('/');
});

test('the search goes past the filter while it is edited, until the text is gone', async () => {
  await openFromSearch(async () => {
    await addGroupExpense({
      group: 'Brisbane',
      payer: 'Taylor (You)',
      sharers: ['Casey'],
      title: 'Lunch',
      amount: '3',
    });
    await showGroup('Brisbane');
    await choose('Brisbane', 'Paid by', 'You');
    expect(groupCardTitles('Brisbane')).toEqual(['Lunch']);
    await goBackFrom('Brisbane');
    await tapTab('Expenses');
  });
  await typeSearch('Brisbane', 'dinner');
  expect(groupCardTitles('Brisbane')).toEqual(['Dinner']);
  await typeSearch('Brisbane', ' ');
  expect(groupCardTitles('Brisbane')).toEqual(['Lunch']);
  await typeSearch('Brisbane', 'dinner');
  expect(groupCardTitles('Brisbane')).toEqual([]);
});
