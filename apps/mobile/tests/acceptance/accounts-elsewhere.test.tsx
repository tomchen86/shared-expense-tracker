import { screen } from '@testing-library/react-native';
import {
  accountRequests,
  openPage,
  pageShows,
  rests,
  startAccounts,
  tapApple,
} from './accounts-app';
import { APPLES_BUTTON, sheets } from './accounts-apple-app';
import { accessibleName, pressOnBar } from './group-details-app';
import { addExpense } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { registrationsReceived } from './sharing-app';
import { closeInvite, invited, startAt } from './sharing-invite-app';
import {
  BRISBANE_LINK,
  TITLE as JOIN_GROUP,
  brisbaneInvites,
  eachTestGetsAJoiningPhone,
  openLink,
  pressInJoin,
  send,
  sendings,
} from './sharing-join-app';
import { selectedTab, tab, tapTab } from './shell-tabs-app';
import { leaveMembers } from './sync-app';

// Runs on iOS. Everywhere but on the account page, the app says nothing of signing in and
// sends nothing of it (ACCOUNTS-38.1): a phone that has never run the app, on which the user
// records an expense, shares a group and asks to join another one (sharing-join-app).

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

// Apple's button and sheet (accounts-apple-app).
jest.mock(
  '../../src/accounts/apple',
  () =>
    jest.requireActual<typeof import('./accounts-apple-app')>(
      './accounts-apple-app',
    ).appleStandIn,
);

eachTestGetsAJoiningPhone('accounts-elsewhere-');
beforeEach(startAccounts);

const ABOUT_IT = /sign(ed)? in|sign-in|\baccount\b/i;
/** What `root` says of signing in, or of an account, in words or in a button's name. */
const saysOfIt = (root: typeof screen.container) =>
  [
    ...linesIn(root),
    ...root
      .queryAll((view) => view.props.accessibilityRole === 'button')
      .map(accessibleName),
  ].filter((words) => ABOUT_IT.test(words));
/** The row in Settings, which stays mounted behind the other tabs once it was open. */
const ROW = ['Account', 'Not Signed In', 'Account, Not Signed In'];
const nothingOfIt = () => {
  expect(saysOfIt(tab('Settings'))).toEqual(ROW);
  expect(saysOfIt(screen.container)).toEqual(ROW);
  expect(accountRequests()).toEqual([]);
  expect(sheets()).toEqual([]);
};

test('[ACCOUNTS-38.1] asks nobody to sign in at the first launch, for an expense, for sharing or for joining, only on the account page', async () => {
  await startAt({ Paris: [] });
  await tapTab('Expenses');
  await rests();
  nothingOfIt();

  await addExpense();
  await rests();
  nothingOfIt();

  await invited('Paris');
  await rests();
  expect(registrationsReceived()).toHaveLength(1);
  nothingOfIt();
  await closeInvite();
  await leaveMembers('Paris');

  brisbaneInvites();
  await tapTab('Expenses');
  await openLink(BRISBANE_LINK);
  nothingOfIt();
  // This phone's name is Taylor, and the card has a Taylor: it asks as Casey (SHARING-128.1).
  await pressInJoin('Casey');
  await send();
  await rests();
  expect(sendings()).toHaveLength(1);
  nothingOfIt();
  await pressOnBar(JOIN_GROUP, 'Close');
  await rests();

  await openPage();

  expect(selectedTab()).toBe('Settings');
  expect(
    screen
      .queryAllByRole('button')
      .map(accessibleName)
      .filter((name) => name === APPLES_BUTTON),
  ).toHaveLength(1);
  expect(pageShows()).toBe('out');
  expect(accountRequests()).toEqual([]);

  await tapApple();

  expect(accountRequests().map(({ method }) => method)).toEqual(['GET', 'PUT']);
  expect(sheets()).toHaveLength(1);
  expect(pageShows()).toBe('in');
});
