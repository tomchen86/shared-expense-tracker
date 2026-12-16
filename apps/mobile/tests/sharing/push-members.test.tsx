import { waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  expectClosed,
  openGroup,
  pressOnBar,
} from '../acceptance/group-details-app';
import { startExpenses } from '../acceptance/ledger-expense-app';
import { mistakes, removeWorld, resetWorld } from '../acceptance/sharing-app';
import {
  startDecisionApi,
  startWithInvite,
} from '../acceptance/sharing-decision-app';
import {
  apiTakesPushTokens,
  resetPush,
  tapsNotification,
} from '../acceptance/sharing-push-app';
import {
  comesToForeground,
  goesToBackground,
} from '../acceptance/sharing-refresh-app';
import { settle } from '../acceptance/shell-appearance-app';
import { navigationBarTitles, tab, tapTab } from '../acceptance/shell-tabs-app';
import { eachTestGetsAPhone } from '../acceptance/sync-app';
import { startEventApi } from '../acceptance/sync-screens-app';

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
  { virtual: true },
);

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-push-app')>(
      '../acceptance/sharing-push-app',
    ).pushStandIn,
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('../acceptance/sync-screens-app')>(
        '../acceptance/sync-screens-app',
      )
      .builtApiUrl(),
}));

eachTestGetsAPhone('push-group-screen-');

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

test.each(['background', 'launch'])(
  'a notification from %s shows the group title under Members and after closing it',
  async (source) => {
    const { app, brisbane } = await startWithInvite();
    if (source === 'launch') {
      await app.unmount();
      await settle();
    } else {
      await tapTab('Expenses');
      await goesToBackground();
    }
    await tapsNotification({ kind: 'join-request', groupId: brisbane });
    if (source === 'launch') await startExpenses();
    else await comesToForeground();

    const titles = () => navigationBarTitles(tab('Groups'));
    await waitFor(() =>
      expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']),
    );
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
  },
);

test('an interrupted tap cannot open Members on a later visit', async () => {
  const { brisbane } = await startWithInvite();
  await tapTab('Expenses');
  const navigate = jest
    .spyOn(router, 'navigate')
    .mockImplementationOnce(() => {});
  try {
    await tapsNotification({ kind: 'join-request', groupId: brisbane });
    await waitFor(() => expect(navigate).toHaveBeenCalled());
  } finally {
    navigate.mockRestore();
  }
  await tapTab('Groups');
  await openGroup('Brisbane');
  await settle();
  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']);
});
