import { StyleSheet } from 'react-native';
import { waitFor } from '@testing-library/react-native';
import { leaveAndComeBack } from '../acceptance/ledger-list-period-app';
import {
  expectClosed,
  pressAlertButton,
} from '../acceptance/group-details-app';
import { goOffline, goOnline } from '../acceptance/sharing-app';
import { requestsOnApi } from '../acceptance/sharing-invite-app';
import {
  BLAKE_ID,
  BRISBANE_CARD,
  BRISBANE_LINK,
  CANCEL,
  CODE_A,
  type CardMember,
  brisbaneInvites,
  NOT_SENT,
  SAME_NAME,
  TITLE,
  canSend,
  cancellations,
  cardOf,
  chosen,
  eachTestGetsAJoiningPhone,
  joinLines,
  joinSettles,
  joined,
  lastRequest,
  nameField,
  openLink,
  openRequest,
  pressInJoin,
  requestCard,
  rowsWith,
  send,
  sendings,
  startAs,
  typeName,
} from '../acceptance/sharing-join-app';
import {
  CHOOSE_AGAIN,
  cardBecomes,
  closeJoin,
  comesBack,
} from '../acceptance/sharing-outcome-app';
import {
  resetTextSize,
  setTextSize,
  settle,
} from '../acceptance/shell-appearance-app';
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

afterEach(resetTextSize);

const [TAYLOR, CASEY, BLAKE] = BRISBANE_CARD.members;
const CASEY_HAS_A_PHONE = { ...CASEY, hasDevice: true };

/**
 * The form for choosing again, open: the phone of `name` asked to be Casey, who has a phone by
 * now, under that name or the one that was typed.
 */
async function choosesAgain(name = 'Dana', typed?: string) {
  brisbaneInvites();
  await startAs(name);
  await openLink(BRISBANE_LINK);
  if (typed) await typeName(typed);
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

test('a member who was picked without a phone and has one now is picked no longer, so no takeover goes out', async () => {
  await choosesAgain();
  await pressInJoin('Blake');

  await cardIsReadAgain(
    [TAYLOR, CASEY_HAS_A_PHONE, { ...BLAKE, hasDevice: true }, JORDAN],
    'Jordan',
  );

  expect(chosen()).toEqual(['New Member']);
  await send();
  expect(lastRequest()).toMatchObject({ memberId: null, name: 'Dana' });
  expect(lastRequest()).not.toHaveProperty('takeover');
});

test('a member picked by default who has a phone now is picked no longer, and the name is taken', async () => {
  await choosesAgain('blake');
  expect(chosen()).toEqual(['Blake']);

  await cardIsReadAgain(
    [TAYLOR, CASEY_HAS_A_PHONE, { ...BLAKE, hasDevice: true }, JORDAN],
    'Jordan',
  );

  expect(chosen()).toEqual(['New Member']);
  const before = sendings().length;
  await send();
  expect(joinLines()).toContain(SAME_NAME);
  expect(sendings()).toHaveLength(before);
});

test('a member with a phone whose row was tapped stays picked when the card is read again', async () => {
  await choosesAgain();
  await pressInJoin(joined('Taylor'));

  await cardIsReadAgain([TAYLOR, CASEY_HAS_A_PHONE, JORDAN], 'Jordan');

  expect(chosen()).toEqual([joined('Taylor')]);
  await send();
  expect(lastRequest()).toMatchObject({ memberId: TAYLOR.id, takeover: true });
});

test('cancelling after a new choice that was not sent takes the request off the API and off the phone', async () => {
  await choosesAgain();
  await pressInJoin('Blake');
  goOffline();
  await send();
  await waitFor(() => expect(joinLines()[0]).toBe(NOT_SENT));
  goOnline();

  await pressInJoin(CANCEL);
  await pressAlertButton(CANCEL);

  await expectClosed(TITLE);
  expect(cancellations().map(({ path }) => path)).toEqual([
    `/invites/${CODE_A}/request`,
  ]);
  expect(requestsOnApi(CODE_A)).toEqual([]);
  expect(rowsWith(CODE_A)).toEqual([]);
  expect(requestCard('Brisbane')).toBeUndefined();
});

test('the form starts anew when Join Group was closed and the same link is opened again', async () => {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  await typeName('Robin');
  await pressInJoin(joined('Taylor'));
  await closeJoin();

  await openLink(BRISBANE_LINK);

  expect(chosen()).toEqual(['New Member']);
  expect(nameField().props.value).toBe('Dana');
});

test('choosing again starts with the name of the request, not with the name of the phone', async () => {
  await choosesAgain('Dana', 'Robin');

  expect(nameField().props.value).toBe('Robin');
  await send();
  expect(lastRequest()).toMatchObject({ memberId: null, name: 'Robin' });
});

test('the name goes under its label at a large text size, and back beside it', async () => {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  const direction = () =>
    StyleSheet.flatten(nameField().parent!.props.style).flexDirection;

  await setTextSize(2);
  expect(direction()).toBe('column');

  await setTextSize(1);
  expect(direction()).toBe('row');
});

test('the sentence about a taken name goes when the member with that name leaves the card', async () => {
  await choosesAgain();
  await typeName('Blake');
  await send();
  expect(joinLines()).toContain(SAME_NAME);

  await cardIsReadAgain([TAYLOR, CASEY_HAS_A_PHONE, JORDAN], 'Jordan');

  expect(joinLines()).not.toContain(SAME_NAME);
  await send();
  expect(lastRequest()).toMatchObject({ memberId: null, name: 'Blake' });
});
