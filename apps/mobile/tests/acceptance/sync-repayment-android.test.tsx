import { waitFor } from '@testing-library/react-native';
import { showGroup } from './group-balances-app';
import { goBackFrom } from './group-details-app';
import { addGroupExpense } from './ledger-group-expense-app';
import {
  REPAYMENT,
  editRepayment,
  openRepayment,
  recordRepayment,
  repaymentRowIcons,
  repaymentRowOn,
  repaymentScreen,
} from './ledger-repayment-app';
import {
  goOffline,
  goOnline,
  mistakes,
  removeWorld,
  resetWorld,
} from './sharing-app';
import { syncs } from './sharing-decision-app';
import { iconNames } from './shell-actions-app';
import { LATER, YOU, eachTestGetsAPhone, groupId, unsent } from './sync-app';
import { MARK, MARK_ICON } from './sync-conflict-app';
import {
  ROW,
  markedRepayments,
  paid,
  repaymentBlock,
  repaymentEvent,
  repaymentReviewButton,
} from './sync-repayment-app';
import {
  otherPhoneUploads,
  otherStamp,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import { CLOCK_ICON, startHolding } from './sync-status-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sync-repayment-loop.test.tsx and
// sync-repayment-conflict.test.tsx do on iOS: Brisbane is a shared ledger of a phone with a
// device identity and an API (sync-screens-app). The phone has no network when you record
// that you paid Casey and change the amount, and another phone has changed the amount
// meanwhile.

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

eachTestGetsAPhone('sync-repayment-android-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startHolding();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

test('[LEDGER-388.1] [LEDGER-384.1] [GROUPS-197.1] draws the clock with the Material schedule symbol and the mark with the Material warning symbol on Android: on the row, on the number to review and on the details', async () => {
  await startSynced();
  const brisbane = await groupId('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    payer: 'Casey',
    sharers: ['Blake', YOU, 'Casey'],
  });
  await waitFor(async () => expect(await unsent()).toEqual([]));
  goOffline();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '50.00' });
  const [recorded] = await unsent();
  expect(recorded?.content).toMatchObject({ type: 'repayment' });

  await waitFor(() =>
    expect(repaymentRowIcons(repaymentRowOn('Brisbane', ROW))).toContain(
      CLOCK_ICON.android,
    ),
  );
  expect(CLOCK_ICON.android).toBe('schedule');

  await editRepayment('Brisbane', ROW, { amount: '60.00' });
  await goBackFrom(REPAYMENT);
  // Another phone made it 90.00 on top of what was recorded, without having seen the 60.00.
  otherPhoneUploads(
    brisbane,
    repaymentEvent(
      recorded.content.id,
      otherStamp(LATER + 1000),
      { money: await paid({ amountMinor: 9000 }) },
      { money: recorded.content.stamp },
    ),
  );
  goOnline();
  await syncs();

  await showGroup('Brisbane');
  await waitFor(() => expect(markedRepayments('Brisbane')).toEqual([ROW]));
  expect(repaymentRowIcons(repaymentRowOn('Brisbane', ROW))).toContain(
    MARK_ICON.android,
  );
  expect(MARK_ICON.android).toBe('warning');
  expect(iconNames(repaymentReviewButton('Brisbane')!, 'android')).toEqual([
    MARK_ICON.android,
  ]);
  await openRepayment('Brisbane', ROW);
  await waitFor(() => expect(repaymentBlock()).toContain(MARK));
  expect(iconNames(repaymentScreen('Groups'), 'android')).toContain(
    MARK_ICON.android,
  );
});
