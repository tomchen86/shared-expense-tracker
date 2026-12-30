import { waitFor } from '@testing-library/react-native';
import { leaveAndComeBack } from '../acceptance/ledger-list-period-app';
import {
  BLAKE_ID,
  BRISBANE_CARD,
  BRISBANE_LINK,
  type CardMember,
  brisbaneInvites,
  canSend,
  cardOf,
  chosen,
  eachTestGetsAJoiningPhone,
  joinLines,
  joinSettles,
  lastRequest,
  openLink,
  openRequest,
  pressInJoin,
  send,
  startAs,
} from '../acceptance/sharing-join-app';
import {
  CHOOSE_AGAIN,
  cardBecomes,
  closeJoin,
  comesBack,
} from '../acceptance/sharing-outcome-app';
import { settle } from '../acceptance/shell-appearance-app';
import { tapTab } from '../acceptance/shell-tabs-app';

// Runs on iOS. The form for choosing again reads the card once more when the app comes back
// from the background, so its rows can change while a row is picked.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));
jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
);
jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
);

eachTestGetsAJoiningPhone('join-form-');

const [TAYLOR, CASEY, BLAKE] = BRISBANE_CARD.members;
const CASEY_HAS_A_PHONE = { ...CASEY, hasDevice: true };

/** The form for choosing again, open: Dana asked to be Casey, who has a phone by now. */
async function choosesAgain() {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  await pressInJoin('Casey');
  await send();
  await closeJoin();
  cardBecomes([TAYLOR, CASEY_HAS_A_PHONE, BLAKE]);
  await comesBack();
  await tapTab('Groups');
  await openRequest('Brisbane');
  await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
}

/** The app is left and opened again, and the open form shows the card with `members`. */
async function cardIsReadAgain(members: CardMember[], shown: string) {
  cardBecomes(members);
  await leaveAndComeBack();
  await joinSettles();
  await settle();
  await waitFor(() => expect(joinLines()).toContain(shown));
}

const JORDAN = {
  id: '4c9d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f',
  name: 'Jordan',
  hasDevice: false,
};

test.each<[string, CardMember[]]>([
  ['an earlier member is gone', [TAYLOR, BLAKE, JORDAN]],
  ['the order has changed', [BLAKE, JORDAN, CASEY_HAS_A_PHONE, TAYLOR]],
])(
  'the request goes out for the member whose row was picked when %s on the card',
  async (_change, members) => {
    await choosesAgain();
    await pressInJoin('Blake');

    await cardIsReadAgain(members, 'Jordan');

    expect(chosen()).toEqual(['Blake']);
    await send();
    expect(lastRequest()).toMatchObject({ memberId: BLAKE_ID, name: 'Dana' });
  },
);

test('a picked member who is on the card no longer leaves the form as it opens, and nobody else is asked for', async () => {
  await choosesAgain();
  await pressInJoin('Blake');

  await cardIsReadAgain([TAYLOR, CASEY_HAS_A_PHONE, JORDAN], 'Jordan');

  expect(chosen()).toEqual(['New Member']);
  await send();
  expect(lastRequest().memberId).toBeNull();
});

test('New Member, picked before the card had 20 members, is picked no longer', async () => {
  await choosesAgain();
  expect(chosen()).toEqual(['New Member']);

  await cardIsReadAgain(
    [TAYLOR, CASEY_HAS_A_PHONE, ...cardOf(18, 0).members],
    'Member 18',
  );

  expect(chosen()).toEqual([]);
  expect(canSend()).toBe(false);
});
