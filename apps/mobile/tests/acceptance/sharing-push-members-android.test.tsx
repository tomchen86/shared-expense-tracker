import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { pressInListDialog } from './android-dialog-app';
import {
  GROUP_ACTIONS,
  alertsShown,
  memberField,
  membersShown,
  openMemberField,
  screenForBar,
} from './group-details-app';
import {
  fillForm,
  openNewExpense,
  pressBack,
  titleField,
} from './ledger-expense-app';
import { expensesRoot } from './ledger-expense-list-app';
import { addGroupExpense } from './ledger-group-expense-app';
import { typeSearch } from './ledger-list-find-app';
import { mistakes, removeWorld, resetWorld } from './sharing-app';
import {
  NEW_MEMBER,
  asks,
  startDecisionApi,
  startWithInvite,
} from './sharing-decision-app';
import {
  apiTakesPushTokens,
  resetPush,
  tapsNotification,
} from './sharing-push-app';
import { settle } from './shell-appearance-app';
import {
  navigationBarTitles,
  navigationBars,
  selectedTab,
  tab,
  tapTab,
  titleOfBar,
} from './shell-tabs-app';
import { eachTestGetsAPhone, showMembers } from './sync-app';
import { startEventApi } from './sync-screens-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sharing-push-members.test.tsx does
// on iOS: a tap on a notification while Members is open on the Groups tab and the user is on
// another one, or in a form over the tabs, which only Android's tab bar lets a user do.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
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

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('./sharing-push-app')>(
      './sharing-push-app',
    ).pushStandIn,
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('sharing-push-members-android-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  resetPush({ permission: 'denied' });
  apiTakesPushTokens();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const DANA_ROW = `Dana, ${NEW_MEMBER}`;

const titles = (name = 'Groups') => navigationBarTitles(tab(name));

/** The user taps the notification with this data; a second passes, in which every screen has opened or closed. */
async function taps(data: { kind: string; groupId: string }) {
  await tapsNotification(data);
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });
  await settle();
}

const tapsJoinRequest = (groupId: string) =>
  taps({ kind: 'join-request', groupId });

describe('SHARING-510.1', () => {
  test.each(['Expenses', 'Settings'])(
    "[SHARING-510.1] [SHARING-416.3] with the group's Members open on the Groups tab, a tap while %s is selected shows that Members, with the request that came since: Back closes it, and Back again shows the Groups root",
    async (selected) => {
      const { brisbane } = await startWithInvite();
      await showMembers('Brisbane');
      await tapTab(selected);
      await asks();

      await tapsJoinRequest(brisbane);

      expect(selectedTab()).toBe('Groups');
      expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
      await waitFor(() => expect(membersShown()[0]).toBe(DANA_ROW));
      await pressBack();
      expect(titles()).toEqual(['Groups', 'Brisbane']);
      await pressBack();
      expect(titles()).toEqual(['Groups']);
      expect(selectedTab()).toBe('Groups');
    },
  );
});

describe('SHARING-511.1', () => {
  test("[SHARING-511.1] [SHARING-510.1] with the group's Members open on the Groups tab and over the screen that a search on Expenses opened, a tap shows the one on the Groups tab and closes the other", async () => {
    const { brisbane } = await startWithInvite();
    await addGroupExpense({
      group: 'Brisbane',
      payer: 'Casey',
      sharers: ['Casey'],
      title: 'Taxi',
      amount: '9',
    });
    await showMembers('Brisbane');
    await tapTab('Expenses');
    await typeSearch('Expenses', 'taxi');
    await fireEvent.press(
      within(expensesRoot()).getByRole('button', {
        name: 'Brisbane, 1 expense',
      }),
    );
    await settle();
    // Both tabs have a screen of Brisbane now: this is the one that shows.
    await fireEvent.press(
      within(navigationBars(tab('Expenses')).at(-1)!).getByRole('button', {
        name: GROUP_ACTIONS,
      }),
    );
    await settle();
    await pressInListDialog('Members');
    await settle();
    expect(titles('Expenses')).toEqual(['Expenses', 'Brisbane', 'Members']);

    await tapsJoinRequest(brisbane);

    expect(selectedTab()).toBe('Groups');
    expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
    expect(titles('Expenses')).toEqual(['Expenses', 'Brisbane']);
  });

  describe('with New Expense over the tabs', () => {
    /** The titles of the screens over the form, when it is open. */
    const overTheForm = () => {
      const all = navigationBarTitles();
      expect(all).toContain('New Expense');
      return all.slice(all.indexOf('New Expense') + 1);
    };

    /** The names typed in every open Members, also in one under the form, which counts as hidden. */
    const namesTyped = () =>
      screen
        .queryAllByLabelText('Member name', { includeHiddenElements: true })
        .map((field) => field.props.value as string);

    /** Starts to add a member in the Members over the form. */
    async function typesOverTheForm(name: string) {
      const bars = navigationBars().filter(
        (bar) => titleOfBar(bar) === 'Members',
      );
      const members = within(screenForBar(bars.at(-1)!));
      await fireEvent.press(
        members.getByRole('button', { name: 'Add Member' }),
      );
      await settle();
      await fireEvent.changeText(members.getByLabelText('Member name'), name);
    }

    /** Brisbane's Members is open on the Groups tab, with a name typed in it, and New Expense over the tabs, with a title. */
    async function typesInMembersAndNewExpense() {
      const { brisbane } = await startWithInvite();
      await showMembers('Brisbane');
      await openMemberField();
      await fireEvent.changeText(memberField()!, 'Evan');
      await tapTab('Expenses');
      await openNewExpense();
      await fillForm({ title: 'Taxi' });
      return brisbane;
    }

    /** The form shows, and the Members under it is open: both have what was typed in them. */
    function expectBothAsTheyWere() {
      expect(overTheForm()).toEqual([]);
      expect(titleField().props.value).toBe('Taxi');
      expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
      expect(namesTyped()).toEqual(['Evan']);
      expect(alertsShown()).toEqual([]);
    }

    test("[SHARING-511.1] [SHARING-510.1] a tap opens the group's screen and Members over the form, a second one opens nothing more and leaves the name typed there, and going back shows the form with what was typed, over the Members that was open", async () => {
      const brisbane = await typesInMembersAndNewExpense();

      await tapsJoinRequest(brisbane);

      const opened = overTheForm();
      expect(opened.join(' > ')).toContain('Brisbane > Members');
      expect(opened.filter((title) => title === 'Members')).toHaveLength(1);
      expect(alertsShown()).toEqual([]);
      await typesOverTheForm('Fran');
      await tapsJoinRequest(brisbane);
      expect(overTheForm()).toEqual(opened);
      expect(namesTyped()).toEqual(['Evan', 'Fran']);
      await pressBack();
      expect(overTheForm()).toContain('Brisbane');
      expect(overTheForm()).not.toContain('Members');
      await pressBack();
      expectBothAsTheyWere();
    });

    test("[SHARING-511.1] [SHARING-467.4] a tap for a new expense opens the group's screen over the form, and going back shows the form with what was typed, over the Members that was open", async () => {
      const brisbane = await typesInMembersAndNewExpense();

      await taps({ kind: 'new-expense', groupId: brisbane });

      expect(overTheForm()).toContain('Brisbane');
      expect(overTheForm()).not.toContain('Members');
      expect(alertsShown()).toEqual([]);
      await pressBack();
      expectBothAsTheyWere();
    });
  });
});
