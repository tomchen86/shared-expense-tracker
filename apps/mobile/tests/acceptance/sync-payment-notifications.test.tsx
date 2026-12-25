import { Buffer } from 'node:buffer';
import { AppState, type AppStateStatus } from 'react-native';
import { screen, waitFor } from '@testing-library/react-native';
import { listRecordedPayments } from '../../src/ledger';
import { alertsShown, isOpen } from './group-details-app';
import { restart, startExpenses } from './ledger-expense-app';
import { addGroupExpense } from './ledger-group-expense-app';
import {
  actionRecords,
  databaseWasOpened,
  forgetConnection,
  paymentOf,
  resetNotifications,
  stillWaiting,
  writeRecord,
} from './payment-notifications-app';
import {
  mistakes,
  received,
  removeWorld,
  resetWorld,
  type Received,
} from './sharing-app';
import {
  TITLE as JOIN_GROUP,
  WHOLE_LINK,
  forgetLinks,
  receiveLink,
} from './sharing-invite-link-app';
import {
  TAYLOR_TOKEN,
  apiTakesPushTokens,
  handOvers,
  promptsShown,
  resetPush,
  systemSays,
  tapsNotification,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import { openApp, selectedTab } from './shell-tabs-app';
import {
  YOU,
  appDatabase,
  eachTestGetsAPhone,
  groupId,
  unsent,
} from './sync-app';
import {
  attemptsSoFar,
  comesToRest,
  msPass,
  roomsConnected,
  startRooms,
} from './sync-doorbell-app';
import {
  apiEvent,
  apiEventIds,
  download,
  eventRequests,
  mark,
  plaintextByThisPhone,
  startEventApi,
  startSynced,
  upload,
} from './sync-screens-app';

// Runs on iOS. What the API gets while the action of LEDGER-685.1 records payments
// (payment-notifications-app) on Taylor's phone, which has shared ledgers and an API with rooms
// (sync-screens-app, sync-doorbell-app): nothing of a payment, and nothing at all while iOS has
// started the app only to run the action. The snapshot is looked into in
// sync-payment-notifications-api.test.ts. Every notification, card and shop here is made up.

// What an earlier export, and an earlier scan of a receipt, left on the phone.
const mockLeftBehind = new Set<string>();

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./payment-notifications-app')>(
        './payment-notifications-app',
      )
      .openDatabaseWith(async () =>
        jest
          .requireActual<typeof import('./sync-app')>('./sync-app')
          .openPhone(),
      ),
}));

jest.mock('../../src/storage/expo-files', () => ({
  ...jest.requireActual<object>('../../src/storage/expo-files'),
  removeTemporaryFiles: async () => {
    mockLeftBehind.delete('export');
  },
}));

jest.mock('../../src/ledger/receipt-scanner', () => ({
  ...jest.requireActual<object>('../../src/ledger/receipt-scanner'),
  giveBack: async () => {
    mockLeftBehind.delete('scan');
  },
}));

jest.mock(
  '../../src/ledger/recorded-notifications',
  () =>
    jest.requireActual<typeof import('./payment-notifications-app')>(
      './payment-notifications-app',
    ).notificationFiles,
);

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

eachTestGetsAPhone('sync-payments-');

beforeEach(() => {
  resetNotifications();
  resetWorld();
  startEventApi();
  startRooms();
  apiTakesPushTokens();
  resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
  forgetLinks();
});

afterEach(async () => {
  const wrong = mistakes();
  phoneSays('active');
  await removeWorld();
  expect(wrong).toEqual([]);
});

const HOUR = 3_600_000;

const COFFEE = {
  app: 'Wallet',
  title: 'Everyday Card',
  subtitle: 'Bean Bar, Newtown',
  body: '$4.50',
};

/** What the system says of an app that has heard of no change yet. */
function phoneSays(state: AppStateStatus) {
  (AppState as { currentState: AppStateStatus }).currentState = state;
}

const payments = () => listRecordedPayments(appDatabase());

/** Waits until the phone has `count` recorded payments, and returns them. */
async function storedPayments(count: number) {
  for (let turn = 0; turn < 50 && (await payments()).length < count; turn += 1)
    await settle();
  return payments();
}

/** Taylor's phone with the shared ledgers Brisbane and Tokyo and the app closed, at rest. */
async function closedWithTwoLedgers() {
  const app = await startSynced({ Brisbane: ['Casey', 'Blake'], Tokyo: [] }, [
    'Brisbane',
    'Tokyo',
  ]);
  await comesToRest();
  const ledgers = [await groupId('Brisbane'), await groupId('Tokyo')];
  await app.unmount();
  await settle();
  forgetConnection();
  mockLeftBehind.add('export').add('scan');
  return { ledgers, from: mark(), attempts: attemptsSoFar() };
}

/** iOS starts the app without showing it, and the action of LEDGER-685.1 runs. */
async function startedForAPayment() {
  phoneSays('background');
  await openApp('/');
  await settle();
  return actionRecords(COFFEE);
}

describe('SYNC-575.1', () => {
  test('[SYNC-575.1] leaves everything as it is while nobody opens the app that iOS started in the background', async () => {
    const { from, attempts } = await closedWithTwoLedgers();
    // The system would show its prompt if the app asked for notifications.
    systemSays('undetermined');

    const record = await startedForAPayment();
    await msPass(2 * HOUR);
    await settle();

    expect(received().slice(from)).toEqual([]);
    expect(attemptsSoFar()).toBe(attempts);
    expect(databaseWasOpened()).toBe(false);
    expect([...mockLeftBehind]).toEqual(['export', 'scan']);
    expect(Object.keys(stillWaiting())).toEqual([`${record.id}.json`]);
    expect(promptsShown()).toBe(0);
    expect(alertsShown()).toEqual([]);
  });

  test('[SYNC-575.1] launches the app once when the user opens it afterwards', async () => {
    const { ledgers, from, attempts } = await closedWithTwoLedgers();
    const record = await startedForAPayment();
    await msPass(2 * HOUR);

    await comesToForeground();

    await waitFor(() =>
      expect(screen.queryByLabelText('Restoring local data')).toBeNull(),
    );
    expect(selectedTab()).toBe('Expenses');
    expect(await storedPayments(1)).toEqual([paymentOf(record)]);
    await comesToRest();
    expect(eventRequests(from).sort()).toEqual(
      ledgers.map((ledger) => download(ledger)).sort(),
    );
    expect(roomsConnected(attempts)).toEqual([...ledgers].sort());
    expect([...mockLeftBehind]).toEqual([]);
  });

  test('[SYNC-575.1] opens Join Group when the user opens the waiting app with an invite link', async () => {
    await closedWithTwoLedgers();
    await startedForAPayment();
    expect(databaseWasOpened()).toBe(false);

    // The system hands the link over a moment before it calls the app active.
    await receiveLink(WHOLE_LINK);
    await comesToForeground();

    await waitFor(() => expect(isOpen(JOIN_GROUP)).toBe(true));
    await msPass(1_000);
    await comesToRest();
    expect(isOpen(JOIN_GROUP)).toBe(true);
  });

  test("[SYNC-575.1] opens a group's Members when the user opens the waiting app with the notification of a request", async () => {
    const { ledgers } = await closedWithTwoLedgers();
    await startedForAPayment();
    expect(databaseWasOpened()).toBe(false);

    await tapsNotification({ kind: 'join-request', groupId: ledgers[0] });
    await comesToForeground();

    await waitFor(() => expect(isOpen('Members')).toBe(true));
    await msPass(1_000);
    await comesToRest();
    expect(isOpen('Members')).toBe(true);
    expect(selectedTab()).toBe('Groups');
  });

  test.each(['inactive', 'unknown'] as const)(
    '[SYNC-575.1] launches at once when the user opens the app and the system says %s',
    async (state) => {
      const { ledgers, from } = await closedWithTwoLedgers();
      phoneSays(state);

      // Waits for the local data, with no word that the app has become active.
      await startExpenses();

      expect(selectedTab()).toBe('Expenses');
      expect(databaseWasOpened()).toBe(true);
      await comesToRest();
      expect(eventRequests(from).sort()).toEqual(
        ledgers.map((ledger) => download(ledger)).sort(),
      );
    },
  );
});

describe('SYNC-576.1', () => {
  /** What a request holds, as text. */
  const textOf = ({ body, ...request }: Received) =>
    `${JSON.stringify(request)}\n${Buffer.from(body).toString('utf8')}`;

  /** The words of `COFFEE` that nothing else on the phone has. */
  const WORDS = ['Wallet', 'Everyday', 'Card', 'Bean Bar', 'Newtown', '4.50'];

  test('[SYNC-576.1] sends nothing of a recorded payment when a shared ledger syncs and the push token is handed over', async () => {
    const first = await startSynced();
    const brisbane = await groupId('Brisbane');
    const record = writeRecord(COFFEE);
    await restart(first);
    expect(await storedPayments(1)).toEqual([paymentOf(record)]);

    await addGroupExpense({
      group: 'Brisbane',
      title: 'Dinner',
      payer: 'Casey',
      sharers: ['Blake', YOU, 'Casey'],
    });
    await waitFor(() => expect(eventRequests()).toContain(upload(brisbane)));
    await waitFor(() => expect(handOvers().length).toBeGreaterThan(0));
    await goesToBackground();
    await comesToForeground();
    await comesToRest();
    expect(await unsent()).toEqual([]);

    const events = await Promise.all(
      apiEventIds(brisbane).map((id) =>
        plaintextByThisPhone(brisbane, 1, apiEvent(brisbane, id)!),
      ),
    );
    // Every event opens, and the texts are looked for where the expense is found.
    expect(events).not.toContain(undefined);
    expect(events.join('\n')).toContain('Dinner');
    const everything = [...received().map(textOf), ...events].join('\n');
    expect(WORDS.filter((word) => everything.includes(word))).toEqual([]);
  });

  test('[SYNC-576.1] sends nothing and leaves nothing to upload when it stores a recorded payment', async () => {
    const app = await startSynced();
    await restart(app);
    await comesToRest();
    const from = mark();

    await actionRecords(COFFEE);
    expect(await storedPayments(1)).toHaveLength(1);
    await msPass(30_000);
    await comesToRest();

    expect(received().slice(from)).toEqual([]);
    expect(await unsent()).toEqual([]);
  });
});
