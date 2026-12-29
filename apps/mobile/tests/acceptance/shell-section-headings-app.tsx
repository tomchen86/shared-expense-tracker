import { screen, waitFor } from '@testing-library/react-native';
import { openBalances, showGroup } from './group-balances-app';
import { openRenameGroup, screenOf } from './group-details-app';
import { newGroupScreen, pressAddGroup } from './groups-app';
import {
  expectInsights,
  insightsScreen,
  openGroupInsights,
  openInsights,
} from './insights-app';
import { categoryScreen, openCategory } from './insights-category-app';
import {
  addExpense,
  archiveCategory,
  expectForm,
  formScreen,
  setRegionCurrency,
  startExpenses,
} from './ledger-expense-app';
import {
  detailScreen,
  expensesRoot,
  openDetails,
  pressEdit,
} from './ledger-expense-list-app';
import {
  addGroupExpense,
  deleteFromGroup,
  startWithGroups,
} from './ledger-group-expense-app';
import { choose, savedFilterNames } from './ledger-list-filter-app';
import { filtersRoot, openFilters, pressTotal } from './ledger-list-period-app';
import {
  deleteByAction,
  expenseScreen,
  openDeletedExpense,
  openTrash,
  openTrashed,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  openCategories,
  openEditCategory,
  openNewCategory,
} from './categories-icon-app';
import { nativeViews, tapTab } from './shell-tabs-app';
import {
  START,
  YOU,
  appDatabase,
  changed,
  groupId,
  openGroupCategories,
  receive,
  receiveEvents,
  startShared,
} from './sync-app';
import { PAYBACK, paid, repaid, repaymentEvent } from './sync-repayment-app';
import {
  LUNCH,
  SHEET,
  aheadStamp,
  haveLunch,
  lunchUnits,
  openSheet,
  uploadedHere,
} from './sync-unapplied-app';

import type { Heading } from './heading-look';

// The screens with section headings (SHELL-160.1) and the lists with dates above their cards
// (SHELL-163.1): how each is opened, and the headings it has. What needs another phone, a scan or
// a recorded payment is in the tests of those: Requests and Notifications in sharing-decision,
// the Items of a scan in ledger-personal-items, Notification in ledger-enter-payment, and
// Records Payments From in shell-recording-setting-android.
//
// The phone is in Taipei on 2026-10-30, in a region whose currency is USD, and its user is Taylor.

type HostView = ReturnType<typeof nativeViews>[number];

// The screens

const FOOD = 'Food & Dining';
const BRISBANE = { Brisbane: ['Casey', 'Blake'] };

/** Brisbane's Dinner: 100.00 that Casey pays, split by item, with a note. */
async function addDinner() {
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '100',
    payer: 'Casey',
    sharers: [YOU, 'Casey'],
    items: [
      { name: 'Soup', amount: '60', for: [YOU] },
      { name: 'Bread', amount: '40', for: ['Casey'] },
    ],
    note: 'Window seat',
  });
}

/** Brisbane with an expense in JPY and one in USD. */
async function startWithTwoCurrencies() {
  await startWithGroups(BRISBANE);
  for (const [currency, title, date] of [
    ['JPY', 'Ramen', '2026-10-29'],
    ['USD', 'Lunch', '2026-10-30'],
  ]) {
    setRegionCurrency(currency);
    await addGroupExpense({
      group: 'Brisbane',
      title,
      amount: '900',
      date,
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
    });
  }
}

/** Tea of 2026-10-30 and Milk of 2026-10-29, personal ones, both of Food & Dining. */
async function addTeaAndMilk() {
  await addExpense({ title: 'Tea', amount: '3', note: 'Oolong' });
  await addExpense({ title: 'Milk', amount: '1', date: '2026-10-29' });
}
const DATES = ['Oct 30, 2026', 'Oct 29, 2026'];

/** Brisbane's Lunch of 2026-10-30 and Taxi of 2026-10-29. */
async function startWithLunchAndTaxi() {
  await startWithGroups(BRISBANE);
  for (const [title, date] of [
    ['Lunch', '2026-10-30'],
    ['Taxi', '2026-10-29'],
  ])
    await addGroupExpense({
      group: 'Brisbane',
      title,
      amount: '9',
      date,
      payer: 'Casey',
      sharers: [YOU, 'Casey'],
    });
}

/** Saves the filter that the expense list has, as Filters does, before it is opened. */
const saveCurrentFilter = () =>
  appDatabase().run(
    `UPDATE expense_list_orders
     SET savedFilters = json_array(json_object('name', 'Shops', 'filter', json(currentFilter)))
     WHERE currentFilter IS NOT NULL`,
  );

/** The open category form: the sheet or the screen around its name field. */
function categoryForm(): HostView {
  const field = screen.getByLabelText('Category name');
  for (let outer = field.parent; outer; outer = outer.parent)
    if (/^(Modal|RNS(Modal)?Screen)$/.test(String(outer.type))) return outer;
  throw new Error('The category form is not a sheet or a screen');
}

type Case = [
  screen: string,
  headings: readonly Heading[],
  open: () => Promise<HostView>,
];

/** Each screen with section headings, all of them of the phone alone, with no other phone. */
export const SCREENS: readonly Case[] = [
  [
    'Settings',
    ['Profile', 'Appearance', 'App', 'Period Menu', 'Data'],
    async () => {
      await startExpenses();
      await tapTab('Settings');
      return screenOf('Settings');
    },
  ],
  [
    'New Category',
    ['Name', 'Color', 'Icon'],
    async () => {
      await startExpenses();
      await openCategories();
      await openNewCategory();
      return categoryForm();
    },
  ],
  [
    'Edit Category',
    ['Name', 'Color', 'Icon'],
    async () => {
      await startExpenses();
      await openCategories();
      await openEditCategory('Shopping');
      return categoryForm();
    },
  ],
  [
    'Manage Categories',
    ['Categories', 'Archived'],
    async () => {
      await startExpenses();
      await addExpense({ title: 'Tea', amount: '3', category: FOOD });
      await archiveCategory(FOOD);
      await openCategories();
      return screenOf('Manage Categories');
    },
  ],
  [
    'Group Categories',
    ['Categories'],
    async () => {
      await startWithGroups(BRISBANE);
      await openGroupCategories(await groupId('Brisbane'));
      return screenOf('Group Categories');
    },
  ],
  [
    'New Group',
    ['Group Details'],
    async () => {
      await startWithGroups();
      await tapTab('Groups');
      await pressAddGroup();
      return newGroupScreen();
    },
  ],
  [
    'Rename Group',
    ['Group Details'],
    async () => {
      await startWithGroups(BRISBANE);
      await showGroup('Brisbane');
      await openRenameGroup('Brisbane');
      return screenOf('Rename Group');
    },
  ],
  [
    'Filters',
    ['Saved Filters'],
    async () => {
      await startExpenses();
      await addExpense({ category: 'Shopping' });
      await choose('Expenses', 'Category', 'Shopping');
      await saveCurrentFilter();
      await tapTab('Groups');
      await tapTab('Expenses');
      await openFilters('Expenses');
      await waitFor(() => expect(savedFilterNames()).toEqual(['Shops']));
      return filtersRoot();
    },
  ],
  [
    'Edit Expense of an expense split by item',
    ['Items', 'Result'],
    async () => {
      await startWithGroups(BRISBANE);
      await addDinner();
      await openDetails('Dinner');
      await pressEdit();
      await expectForm('Edit Expense');
      return formScreen();
    },
  ],
  [
    "a group expense's details",
    ['Your Position', 'Paid By', 'Split', 'How It Was Split', 'Note'],
    async () => {
      await startWithGroups(BRISBANE);
      await addDinner();
      await openDetails('Dinner');
      return detailScreen();
    },
  ],
  [
    "a group expense's read-only details",
    ['Your Position', 'Paid By', 'Split', 'How It Was Split', 'Note'],
    async () => {
      await startWithGroups(BRISBANE);
      await addDinner();
      await showGroup('Brisbane');
      await deleteFromGroup('Brisbane', 'Dinner');
      await showDeletedExpenses('Brisbane');
      await openDeletedExpense('Dinner');
      return expenseScreen('Groups');
    },
  ],
  [
    "a personal expense's read-only details",
    ['Note'],
    async () => {
      await startExpenses();
      await addTeaAndMilk();
      await deleteByAction('Tea');
      await openTrash();
      await openTrashed('Tea');
      return expenseScreen('Settings');
    },
  ],
  [
    'Balances in two currencies',
    ['JPY', 'USD'],
    async () => {
      await startWithTwoCurrencies();
      await showGroup('Brisbane');
      await openBalances('Brisbane');
      return screenOf('Balances');
    },
  ],
  [
    'Insights in two currencies',
    [
      ['JPY categories', 'JPY'],
      ['USD categories', 'USD'],
    ],
    async () => {
      await startWithTwoCurrencies();
      await openGroupInsights(await groupId('Brisbane'));
      return insightsScreen('Groups');
    },
  ],
];

/** Changes Not Applied, with a refused change of Lunch's amount and one of a repayment's (LEDGER-790.1). */
export async function openRefusedChanges() {
  await startShared();
  const brisbane = await groupId('Brisbane');
  await haveLunch(brisbane);
  await receive(brisbane, await repaid());
  const { money } = await lunchUnits();
  await receiveEvents(
    brisbane,
    uploadedHere(
      changed('expense', LUNCH, aheadStamp(), {
        money: {
          ...money,
          amountMinor: 4500,
          payments: [{ ...money.payments[0], amountMinor: 4500 }],
          shares: money.shares.map((share) => ({
            ...share,
            amountMinor: 2250,
          })),
        },
      }),
      START,
    ),
    uploadedHere(
      repaymentEvent(PAYBACK, aheadStamp(1), {
        money: await paid({ amountMinor: 6000 }),
      }),
      START,
    ),
  );
  await showGroup('Brisbane');
  await openSheet('Brisbane');
  return screenOf(SHEET);
}

/** Each list with dates above its cards (LEDGER-102.2, LEDGER-243.2, INSIGHTS-49.2, INSIGHTS-68.1). */
export const DATED: readonly Case[] = [
  [
    'Expenses',
    DATES,
    async () => {
      await startExpenses();
      await addTeaAndMilk();
      return expensesRoot();
    },
  ],
  [
    "a group's screen",
    DATES,
    async () => {
      await startWithLunchAndTaxi();
      await showGroup('Brisbane');
      return screenOf('Brisbane');
    },
  ],
  [
    'Trash',
    DATES,
    async () => {
      await startExpenses();
      await addTeaAndMilk();
      await deleteByAction('Tea');
      await deleteByAction('Milk');
      await openTrash();
      return screenOf('Trash');
    },
  ],
  [
    'Deleted Expenses',
    DATES,
    async () => {
      await startWithLunchAndTaxi();
      await showGroup('Brisbane');
      await deleteFromGroup('Brisbane', 'Lunch');
      await deleteFromGroup('Brisbane', 'Taxi');
      await showDeletedExpenses('Brisbane');
      return screenOf('Deleted Expenses');
    },
  ],
  [
    'the expenses behind a row of Insights',
    DATES,
    async () => {
      await startExpenses();
      await addTeaAndMilk();
      await openInsights();
      await openCategory(FOOD);
      return categoryScreen(FOOD);
    },
  ],
  [
    'Insights with no breakdown left',
    DATES,
    async () => {
      await startExpenses();
      await addTeaAndMilk();
      await choose('Expenses', 'Category', FOOD);
      await choose('Expenses', 'Ledger', 'Personal');
      await choose('Expenses', 'Store', 'No Store');
      await pressTotal(expensesRoot());
      await expectInsights();
      return insightsScreen();
    },
  ],
];
