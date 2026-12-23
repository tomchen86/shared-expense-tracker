import { fireEvent, waitFor } from '@testing-library/react-native';
import { alertsShown, membersButton } from './group-details-app';
import { setAppLanguage } from './ledger-expense-app';
import { goOffline, goOnline, registeredKeyOf, verifies } from './sharing-app';
import {
  CREATING,
  OFFLINE,
  closeInvite,
  eachTestGetsAnInvitingPhone,
  expectInviteOpen,
  holdTheApi,
  invite,
  invited,
  inviteLines,
  inviteRequests,
  keepAnswersBack,
  pressInvite,
  shownLink,
  startAt,
  tryAgain,
  until,
} from './sharing-invite-app';
import { hasSignedFields } from './sharing-join-app';
import {
  TAYLOR_TOKEN,
  apiTakesPushTokens,
  expectReports,
  handingTheToken,
  handOverOf,
  handOvers,
  promptIsShowing,
  promptsShown,
  handOversAtRest,
  reportsHanded,
  resetPush,
  tokenBecomes,
  tokenReads,
  tokensHanded,
  userAnswers,
  userWillAnswer,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import { showMembers } from './sync-app';

// Runs on iOS. Each test starts the whole app on Taylor's phone as sharing-invite.test.tsx
// does: Brisbane is a group that is no shared ledger yet, on a phone with no device
// identity. The system's notifications are the stand-in of sharing-push-app: it has not
// asked the user yet, the user answers "Allow", and the push token is Taylor's.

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

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('./sharing-push-app')>(
      './sharing-push-app',
    ).pushStandIn,
);

eachTestGetsAnInvitingPhone('sharing-push-invite-');

beforeEach(() => {
  resetPush({ token: TAYLOR_TOKEN });
  apiTakesPushTokens();
});

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };

/** Waits until the API has received `count` requests that hand the push token. */
const expectHandOvers = (count: number) =>
  waitFor(() => expect(handOvers()).toHaveLength(count));

describe('SHARING-410.2', () => {
  test('[SHARING-410.2] shows no prompt when Members opens or Invite with Link is tapped, and asks once when Invite shows the link', async () => {
    userWillAnswer('later');
    await startAt(BRISBANE);
    await showMembers('Brisbane');
    const inMembers = promptsShown();
    const release = holdTheApi();
    await fireEvent.press(membersButton('Invite with Link'));
    await expectInviteOpen();
    await settle();
    const creating = inviteLines();
    const whileCreating = promptsShown();

    release();
    await until(() => shownLink() !== undefined, 'Invite to show the link');
    await settle();

    expect(inMembers).toBe(0);
    expect(creating).toContain(CREATING);
    expect(whileCreating).toBe(0);
    expect(promptsShown()).toBe(1);
    expect(promptIsShowing()).toBe(true);
    // Invite shows the invite while the prompt is unanswered.
    expect(shownLink()).toBeDefined();
  });

  test('[SHARING-410.2] does not ask when the invite cannot be prepared, and asks when Try Again shows it', async () => {
    await startAt(BRISBANE);
    goOffline();
    await invite('Brisbane');

    expect(inviteLines()).toContain(OFFLINE);
    const before = promptsShown();
    goOnline();
    await tryAgain();

    expect(before).toBe(0);
    expect(shownLink()).toBeDefined();
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] does not ask a second time when Invite shows the stored invite again, whatever the answer was', async () => {
    userWillAnswer("Don't Allow");
    await startAt(BRISBANE);
    await invited('Brisbane');
    expect(promptsShown()).toBe(1);
    await closeInvite();

    await pressInvite();

    expect(shownLink()).toBeDefined();
    expect(promptsShown()).toBe(1);
    expect(handOvers()).toEqual([]);
    expect(tokenReads()).toBe(0);
    expect(alertsShown()).toEqual([]);
  });
});

describe('SHARING-411.3', () => {
  test('[SHARING-411.3] [SHARING-423.1] the first invite reports the language in use when the link becomes available', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startAt(BRISBANE);
    await showMembers('Brisbane');
    const release = holdTheApi();
    await fireEvent.press(membersButton('Invite with Link'));
    await expectInviteOpen();
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    // Until group creation succeeds, there is no shared ledger (SHARING-92.1).
    await handOversAtRest();
    expect(tokenReads()).toBe(0);
    release();

    await expectHandOvers(1);
    expect(await handOversAtRest()).toBe(1);
    expect(tokenReads()).toBeGreaterThan(0);
    expect(promptsShown()).toBe(0);
    expect(reportsHanded()).toEqual([
      { token: TAYLOR_TOKEN, language: 'zh-Hant' },
    ]);
  });

  test("[SHARING-411.3] hands the push token once the user allows at the first invite: a signed PUT /push-token with this phone's device identity", async () => {
    userWillAnswer('later');
    await startAt(BRISBANE);
    await invited('Brisbane');
    await settle();
    const before = handOvers().length;
    expect(promptIsShowing()).toBe(true);

    await userAnswers('Allow');

    await expectHandOvers(1);
    const [handed] = handOvers();
    const device = inviteRequests()[0].deviceId!;
    expect(before).toBe(0);
    expect(tokensHanded()).toEqual([handOverOf(TAYLOR_TOKEN)]);
    expect(handed.deviceId).toBe(device);
    expect(hasSignedFields(handed)).toBe(true);
    expect(await verifies(handed, registeredKeyOf(device)!)).toBe(true);
  });

  test('[SHARING-411.3] [SHARING-413.2] the next invite shows immediately but its hand-over waits for the first answer', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startAt(BRISBANE);
    let held = false;
    const answer = keepAnswersBack((request) => {
      if (!handingTheToken(request)) return false;
      held = true;
      return true;
    });
    await invited('Brisbane');
    await waitFor(() => expect(held).toBe(true));
    await closeInvite();
    await pressInvite();
    expect(shownLink()).toBeDefined();
    const beforeAnswer = await handOversAtRest();
    await answer();
    await expectReports({ token: TAYLOR_TOKEN }, { token: TAYLOR_TOKEN });
    expect(beforeAnswer).toBe(1);
  });

  test('[SHARING-411.3] hands the token each time Invite shows an invite while notifications are allowed, with no prompt', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startAt(BRISBANE);
    await invited('Brisbane');
    await expectHandOvers(1);
    await closeInvite();

    await pressInvite();

    await expectHandOvers(2);
    expect(tokensHanded()).toEqual([
      handOverOf(TAYLOR_TOKEN),
      handOverOf(TAYLOR_TOKEN),
    ]);
    expect(promptsShown()).toBe(0);
  });
});

describe('SHARING-412.2', () => {
  test('[SHARING-412.2] a phone whose groups are no shared ledgers reads no push token when the app opens, and one that has invited hands a changed token', async () => {
    resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
    await startAt(BRISBANE);

    await goesToBackground();
    await comesToForeground();
    await settle();

    expect(tokenReads()).toBe(0);
    expect(handOvers()).toEqual([]);
    // A positive control: once Brisbane is a shared ledger, an opening hands a new token.
    await invited('Brisbane');
    await expectHandOvers(1);
    await closeInvite();
    tokenBecomes('ExponentPushToken[Taylor2Taylor2Taylor2T]');
    await goesToBackground();
    await comesToForeground();
    await expectHandOvers(2);
  });
});
