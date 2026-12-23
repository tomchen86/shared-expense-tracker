import { act, waitFor } from '@testing-library/react-native';
import { alertsShown, isOpen } from './group-details-app';
import {
  restart,
  setAppLanguage,
  setPhoneLanguage,
  setPhoneRegion,
  startExpenses,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { chooseLanguage } from './language-row-app';
import {
  T,
  apiAnswersNext,
  apiLosesNextAnswer,
  failSecureStoreWrites,
  fetchCalls,
  goOffline,
  goOnline,
  registeredKeyOf,
  removeSecureStoreEntry,
  secureStoreEntries,
  secureStoreWorks,
  verifies,
} from './sharing-app';
import {
  keepAnswersBack,
  revokedByAnotherPhone,
  secondsPass,
} from './sharing-invite-app';
import {
  BRISBANE_ID,
  BRISBANE_LINK,
  CANCEL,
  CANNOT_USE,
  CODE_A,
  CODE_B,
  NEW_MEMBER,
  NOT_SENT,
  TITLE,
  TOKYO_LINK,
  WAITING,
  WAITING_TEXT,
  brisbaneInvites,
  eachTestGetsAJoiningPhone,
  hasSignedFields,
  isSending,
  joinLines,
  openLink,
  pressInJoin,
  reads,
  requestCard,
  requested,
  rowsWith,
  send,
  startAs,
  tokyoInvites,
  typeName,
} from './sharing-join-app';
import {
  DECLINED,
  NOT_SENT_CARD,
  WAITING_CARD,
  asked,
  closeJoin,
  comesBack,
  memberApproves,
  memberRejects,
  phoneDevice,
} from './sharing-outcome-app';
import {
  DANA_TOKEN,
  apiTakesPushTokens,
  handOverOf,
  handOvers,
  handingTheToken,
  promptIsShowing,
  promptsShown,
  pushArrives,
  expectReports,
  handOversAtRest,
  resetPush,
  systemPromptsAgain,
  systemSays,
  tapsNotification,
  tokenBecomes,
  tokenCannotBeRead,
  tokenReads,
  tokensHanded,
  userAnswers,
  userWillAnswer,
} from './sharing-push-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tabs,
  tapTab,
} from './shell-tabs-app';
import { setClock } from './sync-app';

// Runs on iOS. Each test starts the whole app on Dana's phone, as sharing-join.test.tsx
// and sharing-outcome.test.tsx do: no group, no device identity, and Brisbane another
// phone's shared ledger whose invite is on the API behind `fetch`. The system's
// notifications are the stand-in of sharing-push-app: it has not asked the user yet, the
// user answers "Allow", and the installation's push token is Dana's. The API answers
// `PUT /push-token` with 200 and `{}`, as it answers every request no test scripted.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// As in interface-screens, Expo can report a locale change without an AppState event.
const mockLocaleListeners = new Set<() => void>();

jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales() {
      const react = jest.requireActual<typeof import('react')>('react');
      const [, refresh] = react.useReducer((n: number) => n + 1, 0);
      react.useEffect(() => {
        mockLocaleListeners.add(refresh);
        return () => {
          mockLocaleListeners.delete(refresh);
        };
      }, [refresh]);
      return phone().phoneLocales();
    },
    useCalendars: () => phone().phoneCalendars(),
  };
});

// The language selected for the app is the phone's, as in interface-language-choice.test.tsx.
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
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

eachTestGetsAJoiningPhone('sharing-push-request-');

beforeEach(() => {
  resetPush();
  apiTakesPushTokens();
});

const WAITING_FOR_BRISBANE = [WAITING, 'Brisbane', WAITING_TEXT, CANCEL];
const DANA_TOKEN_2 = 'ExponentPushToken[Dana2Dana2Dana2Dana2Da]';

const APPROVED_TAP = { kind: 'join-approved', code: CODE_A };
const DECLINED_TAP = { kind: 'join-declined', code: CODE_A };

/** Waits until the API has received `count` requests that hand the push token. */
const expectHandOvers = (count: number) =>
  waitFor(() => expect(handOvers()).toHaveLength(count));

/** Dana's phone opens Brisbane's link and sends the request the form starts with. */
async function sent() {
  brisbaneInvites();
  const app = await startAs();
  await requested();
  return app;
}

/** The same, with the hand-over answered and Join Group closed. */
async function waiting() {
  const app = await sent();
  await expectHandOvers(1);
  await closeJoin();
  return app;
}

/** The app is closed and launched again, with the phone's clock at T. */
async function relaunch(app: { unmount: () => Promise<void> }) {
  const again = await restart(app);
  setClock(T);
  await settle();
  return again;
}

/**
 * The secure store loses this phone's seed, and nothing else it holds: its authorization
 * has lapsed (SHARING-29.1).
 */
function loseTheSeed() {
  removeSecureStoreEntry(`device-seed.${phoneDevice()}`);
}

/** Waits until Groups shows Brisbane's request with `line` under its name. */
async function expectBrisbanesCard(line: string) {
  await tapTab('Groups');
  await waitFor(() =>
    expect(linesIn(requestCard('Brisbane')!)).toEqual(['Brisbane', line]),
  );
}

describe('SHARING-410.2', () => {
  test('[SHARING-410.2] shows no prompt when the app launches, an invite link is opened and the form is filled in', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    await typeName('Dee');
    await pressInJoin(NEW_MEMBER);
    await goesToBackground();
    await comesToForeground();

    expect(promptsShown()).toBe(0);
    // A positive control: the same phone is asked once its request is sent.
    await send();
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] asks once when the API answers that the first request is sent, and Join Group shows waiting for approval while the prompt is unanswered', async () => {
    userWillAnswer('later');

    await sent();

    expect(promptsShown()).toBe(1);
    expect(promptIsShowing()).toBe(true);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
  });

  test('[SHARING-410.2] does not ask when a request has no result, and asks when Try Again gets it sent', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    goOffline();
    await send();

    expect(joinLines()).toContain(NOT_SENT);
    const before = promptsShown();
    goOnline();
    await send('Try Again');

    expect(before).toBe(0);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] does not ask when the request is refused', async () => {
    brisbaneInvites();
    tokyoInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    // The invite was revoked meanwhile: the API refuses with the reason no invite.
    revokedByAnotherPhone(CODE_A);
    await send();
    expect(joinLines()).toEqual([CANNOT_USE]);
    const afterRefusal = promptsShown();
    await closeJoin();
    // A positive control: a request that is sent asks.
    await openLink(TOKYO_LINK);
    await send();

    expect(afterRefusal).toBe(0);
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] does not ask when an opening finds that the API took a request the phone holds as not sent, and asks when the next request is sent', async () => {
    brisbaneInvites();
    tokyoInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    apiLosesNextAnswer(isSending);
    await send();
    await closeJoin();
    const whenNotSent = promptsShown();
    await expectBrisbanesCard(NOT_SENT_CARD);

    await comesBack();

    await expectBrisbanesCard(WAITING_CARD);
    expect(await handOversAtRest()).toBe(0);
    expect(whenNotSent).toBe(0);
    expect(promptsShown()).toBe(0);
    // A positive control: a request the API answers as sent asks.
    await openLink(TOKYO_LINK);
    await send();
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] never asks again once the user has answered: not for a second request, and not after a relaunch', async () => {
    userWillAnswer("Don't Allow");
    tokyoInvites();
    const app = await sent();
    expect(promptsShown()).toBe(1);
    await closeJoin();

    await relaunch(app);
    await openLink(TOKYO_LINK);
    await send();

    expect(joinLines()).toEqual([WAITING, 'Tokyo', WAITING_TEXT, CANCEL]);
    expect(promptsShown()).toBe(1);
  });

  test("[SHARING-410.2] never asks again after Don't Allow where the system would show its prompt again, as Android does after one refusal: not for a second request after a relaunch", async () => {
    systemPromptsAgain();
    userWillAnswer("Don't Allow");
    tokyoInvites();
    const app = await sent();
    expect(promptsShown()).toBe(1);
    await closeJoin();

    await relaunch(app);
    await openLink(TOKYO_LINK);
    await send();

    expect(joinLines()).toEqual([WAITING, 'Tokyo', WAITING_TEXT, CANCEL]);
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-410.2] [SHARING-411.3] shows no prompt when the system already allows notifications, as Android before 13 does, and hands the token', async () => {
    resetPush({ permission: 'allowed' });

    await sent();

    await expectHandOvers(1);
    expect(promptsShown()).toBe(0);
  });

  test('[SHARING-410.2] a second request sent while the prompt is showing does not ask again', async () => {
    userWillAnswer('later');
    tokyoInvites();
    await sent();
    await closeJoin();

    await openLink(TOKYO_LINK);
    await send();

    expect(promptIsShowing()).toBe(true);
    expect(promptsShown()).toBe(1);
  });
});

describe('SHARING-411.3', () => {
  test("[SHARING-411.3] hands the push token once the user allows: a signed PUT /push-token with this phone's device identity, and none before the answer", async () => {
    userWillAnswer('later');
    await sent();
    const before = await handOversAtRest();
    expect(promptIsShowing()).toBe(true);

    await userAnswers('Allow');

    await expectHandOvers(1);
    const [handed] = handOvers();
    expect(before).toBe(0);
    expect(tokensHanded()).toEqual([handOverOf(DANA_TOKEN)]);
    expect(handed.deviceId).toBe(phoneDevice());
    expect(hasSignedFields(handed)).toBe(true);
    expect(await verifies(handed, registeredKeyOf(phoneDevice())!)).toBe(true);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
  });

  test("[SHARING-411.3] hands nothing and does not read the push token when the user answers Don't Allow", async () => {
    userWillAnswer('later');
    await sent();
    expect(promptIsShowing()).toBe(true);

    await userAnswers("Don't Allow");

    expect(promptsShown()).toBe(1);
    expect(await handOversAtRest()).toBe(0);
    expect(tokenReads()).toBe(0);
  });

  test('[SHARING-411.3] hands the token at each request sent, also the one it handed before', async () => {
    tokyoInvites();
    await waiting();

    await openLink(TOKYO_LINK);
    await send();

    await expectHandOvers(2);
    expect(tokensHanded()).toEqual([
      handOverOf(DANA_TOKEN),
      handOverOf(DANA_TOKEN),
    ]);
    expect(promptsShown()).toBe(1);
  });
});

describe('SHARING-423.1', () => {
  const english = { token: DANA_TOKEN };
  const chinese = { token: DANA_TOKEN, language: 'zh-Hant' };

  test.each(['on return', 'while active'])(
    '[SHARING-411.3] [SHARING-423.1] signs the token and current app language together after a switch %s at the prompt',
    async (when) => {
      setPhoneLanguage('en-AU');
      userWillAnswer('later');
      await sent();
      expect(promptIsShowing()).toBe(true);
      if (when === 'on return') {
        await goesToBackground();
        setAppLanguage('zh-Hant');
        await comesToForeground();
      } else {
        await act(() => {
          setAppLanguage('zh-Hant');
          for (const listener of mockLocaleListeners) listener();
        });
      }
      await waitFor(() =>
        expect(tabs().map((item) => item.props.title)).toContain('支出'),
      );
      expect(await handOversAtRest()).toBe(0);
      await userAnswers('Allow');

      await expectHandOvers(1);
      const [handed] = handOvers();
      expect(handed.deviceId).toBe(phoneDevice());
      expect(await verifies(handed, registeredKeyOf(phoneDevice())!)).toBe(
        true,
      );
      await expectReports(chinese);
    },
  );

  test('[SHARING-423.1] reports English for Japanese and Simplified Chinese even in Taiwan', async () => {
    setPhoneLanguage('ja-JP', 'zh-Hans-CN');
    setPhoneRegion('TW');
    await sent();
    await expectReports(english);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
  });

  test('[SHARING-412.2] [SHARING-423.1] [SHARING-414.1] a relaunch reports just the app language change once for a waiting applicant', async () => {
    setPhoneLanguage('en-AU');
    const app = await waiting();
    await expectReports(english);
    const device = phoneDevice();
    setAppLanguage('zh-Hant');
    const again = await relaunch(app);
    expect(selectedTab()).toBe('支出');
    await expectReports(english, chinese);
    await goesToBackground();
    setPhoneRegion('TW');
    await comesToForeground();
    await expectReports(english, chinese);
    await relaunch(again);
    await expectReports(english, chinese);
    expect(handOvers().map((each) => each.deviceId)).toEqual([device, device]);
    expect(promptsShown()).toBe(1);
    expect(rowsWith('zh-Hant')).toEqual([]);
    expect(rowsWith(DANA_TOKEN)).toEqual([]);
  });

  test('[SHARING-436.1] [SHARING-423.1] hands the token once right after a waiting applicant with no group chooses a language', async () => {
    setPhoneLanguage('en-AU');
    await waiting();
    await expectReports(english);
    await tapTab('Settings');

    await chooseLanguage('繁體中文');

    expect(selectedTab()).toBe('設定');
    await expectReports(english, chinese);
    expect(handOvers()[1].deviceId).toBe(handOvers()[0].deviceId);
    await goesToBackground();
    await comesToForeground();
    await expectReports(english, chinese);
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-412.2] [SHARING-423.1] on return reports the first supported preference, then the English fallback, once each', async () => {
    await waiting();
    await expectReports(english);
    await goesToBackground();
    setPhoneLanguage('fr-FR', 'zh-HK', 'en');
    await comesToForeground();
    expect(selectedTab()).toBe('支出');
    await expectReports(english, chinese);
    await goesToBackground();
    setPhoneLanguage('fr-FR', 'zh-Hans-TW');
    await comesToForeground();
    expect(selectedTab()).toBe('Expenses');
    await expectReports(english, chinese, english);
    await goesToBackground();
    setAppLanguage('en');
    await comesToForeground();
    await expectReports(english, chinese, english);
  });

  test('[SHARING-412.2] [SHARING-413.3] [SHARING-423.1] a failed language change waits for the next opening and a confirmed one is not repeated', async () => {
    const app = await waiting();
    await expectReports(english);
    apiAnswersNext(handingTheToken, 500, 'Internal Server Error');
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await expectReports(english, chinese);
    await secondsPass(60);
    expect(alertsShown()).toEqual([]);
    await expectReports(english, chinese);
    await relaunch(app);
    await expectReports(english, chinese, chinese);
    await goesToBackground();
    await comesToForeground();
    await expectReports(english, chinese, chinese);
    expect(promptsShown()).toBe(1);
  });

  test.each([
    ['the Chinese report', chinese, english],
    [
      'a token change',
      { token: DANA_TOKEN_2 },
      { token: 'ExponentPushToken[Dana3]' },
    ],
  ] as const)(
    '[SHARING-412.2] relaunch in English after the app stops with %s received but unanswered',
    async (_, interrupted, next) => {
      const app = await waiting();
      const device = phoneDevice();
      await comesBack();
      await expectReports(english);
      expect(tokenReads()).toBeGreaterThan(1);

      let atStop: ReturnType<typeof secureStoreEntries> | undefined;
      keepAnswersBack((request) => {
        if (atStop || !handingTheToken(request)) return false;
        // The API has handled the report. Freeze the entire secure store here,
        // before fetch can return, fail or time out. No key or format assumed.
        atStop = secureStoreEntries();
        failSecureStoreWrites();
        return true;
      });
      await goesToBackground();
      if (interrupted === chinese) setAppLanguage('zh-Hant');
      else tokenBecomes(DANA_TOKEN_2);
      await comesToForeground();
      await expectReports(english, interrupted);
      await waitFor(() => expect(atStop).toBeDefined());
      expect(await verifies(handOvers()[1], registeredKeyOf(device)!)).toBe(
        true,
      );

      await app.unmount();
      // Unmounting in Jest leaves modules alive. Drain the old request's
      // 60-second deadline with writes AND deletes still disabled, so even
      // a module-wide queue can start fresh without changing the launch data.
      await secondsPass(60);
      expect(secureStoreEntries()).toEqual(atStop);
      secureStoreWorks();
      setAppLanguage('en');
      if (interrupted !== chinese) tokenBecomes('ExponentPushToken[Dana3]');
      await startExpenses();
      setClock(T);
      await expectReports(english, interrupted, next);
      expect(handOvers().map((each) => each.deviceId)).toEqual([
        device,
        device,
        device,
      ]);
    },
  );

  test('[SHARING-412.2] [SHARING-413.3] a return in English waits for the Chinese report and still reports the switch back', async () => {
    await waiting();
    await expectReports(english);
    let held = false;
    const answer = keepAnswersBack((request) => {
      if (!handingTheToken(request)) return false;
      held = true;
      return true;
    });
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await expectReports(english, chinese);
    await waitFor(() => expect(held).toBe(true));
    await goesToBackground();
    setAppLanguage('en');
    await comesToForeground();
    expect(selectedTab()).toBe('Expenses');
    await expectReports(english, chinese);
    await answer();
    await expectReports(english, chinese, english);
    await comesBack();
    await expectReports(english, chinese, english);
  });

  test('[SHARING-412.2] [SHARING-423.1] a language change waits while notifications are off and is reported once allowed', async () => {
    await waiting();
    await expectReports(english);
    const read = tokenReads();
    await goesToBackground();
    systemSays('denied');
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await expectReports(english);
    expect(tokenReads()).toBe(read);
    await goesToBackground();
    systemSays('allowed');
    await comesToForeground();
    await expectReports(english, chinese);
    expect(promptsShown()).toBe(1);
  });
});

describe('SHARING-412.2', () => {
  test('[SHARING-412.2] hands nothing when the app opens with the token, language and device identity the API confirmed', async () => {
    const app = await waiting();

    await relaunch(app);
    const afterRelaunch = await handOversAtRest();
    await comesBack();

    expect(afterRelaunch).toBe(1);
    expect(await handOversAtRest()).toBe(1);
    // It read the token to compare it.
    expect(tokenReads()).toBeGreaterThan(1);
  });

  test('[SHARING-412.2] hands a new token at the next opening of the app, and only then', async () => {
    const app = await waiting();
    tokenBecomes(DANA_TOKEN_2);

    const again = await relaunch(app);
    await expectHandOvers(2);
    await relaunch(again);

    expect(await handOversAtRest()).toBe(2);
    expect(tokensHanded()[1]).toBe(handOverOf(DANA_TOKEN_2));
    expect(handOvers()[1].deviceId).toBe(phoneDevice());
  });

  test('[SHARING-412.2] hands a new token when the app comes back from the background', async () => {
    await waiting();
    tokenBecomes(DANA_TOKEN_2);

    await comesBack();

    await expectHandOvers(2);
    expect(tokensHanded()[1]).toBe(handOverOf(DANA_TOKEN_2));
  });

  test('[SHARING-412.2] hands the token again at the next opening when the hand-over had no answer, and not at the one after', async () => {
    apiLosesNextAnswer(handingTheToken);
    const app = await sent();
    await expectHandOvers(1);
    await closeJoin();

    const again = await relaunch(app);
    await expectHandOvers(2);
    await relaunch(again);

    expect(await handOversAtRest()).toBe(2);
  });

  test('[SHARING-412.2] hands the token at the next opening once the user allows notifications in the system’s settings, with no prompt', async () => {
    userWillAnswer("Don't Allow");
    await sent();
    await closeJoin();
    expect(await handOversAtRest()).toBe(0);

    systemSays('allowed');
    await comesBack();

    await expectHandOvers(1);
    expect(tokensHanded()).toEqual([handOverOf(DANA_TOKEN)]);
    expect(promptsShown()).toBe(1);
  });

  test('[SHARING-412.2] a phone that shares nothing reads no push token and sends nothing when the app opens', async () => {
    resetPush({ permission: 'allowed' });
    const app = await startAs();

    await relaunch(app);
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    expect(selectedTab()).toBe('支出');
    await goesToBackground();
    setAppLanguage(null);
    await comesToForeground();

    expect(tokenReads()).toBe(0);
    expect(fetchCalls()).toBe(0);
    // A positive control: with a request, the same phone hands its token.
    brisbaneInvites();
    await requested();
    await expectHandOvers(1);
  });

  test('[SHARING-412.2] a phone whose only request is not sent reads no push token when the app opens, and hands a changed token once it has a request that waits', async () => {
    resetPush({ permission: 'allowed', token: DANA_TOKEN });
    brisbaneInvites();
    tokyoInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    goOffline();
    await send();
    expect(joinLines()).toContain(NOT_SENT);
    await closeJoin();
    const read = tokenReads();
    goOnline();

    await comesBack();

    expect(await handOversAtRest()).toBe(0);
    expect(tokenReads()).toBe(read);
    // A positive control: with a request that waits, an opening hands a new token.
    await openLink(TOKYO_LINK);
    await send();
    await expectHandOvers(1);
    await closeJoin();
    tokenBecomes(DANA_TOKEN_2);
    await comesBack();
    await expectHandOvers(2);
  });

  test('[SHARING-412.2] reads no push token when the app opens while notifications are not allowed', async () => {
    userWillAnswer("Don't Allow");
    const app = await sent();
    await closeJoin();

    await relaunch(app);
    await comesBack();

    expect(await handOversAtRest()).toBe(0);
    expect(tokenReads()).toBe(0);
    // The request is still asked about, as on any opening (SHARING-210.2).
    expect(asked().length).toBeGreaterThan(0);
    // A positive control: once allowed, the next opening reads and hands the token.
    systemSays('allowed');
    await comesBack();
    await expectHandOvers(1);
  });

  test('[SHARING-412.2] hands the token it handed before when the app opens with a new device identity, under that identity, and only once', async () => {
    tokyoInvites();
    await waiting();
    const first = phoneDevice();
    // No hand-over when the request under the new identity is sent: not allowed then.
    systemSays('denied');
    loseTheSeed();
    await openLink(TOKYO_LINK);
    await send();
    expect(joinLines()).toEqual([WAITING, 'Tokyo', WAITING_TEXT, CANCEL]);
    await closeJoin();
    expect(await handOversAtRest()).toBe(1);

    systemSays('allowed');
    await comesBack();

    await expectHandOvers(2);
    expect(phoneDevice()).not.toBe(first);
    expect(handOvers()[1].deviceId).toBe(phoneDevice());
    expect(tokensHanded()[1]).toBe(handOverOf(DANA_TOKEN));
    await comesBack();
    expect(await handOversAtRest()).toBe(2);
  });

  test('[SHARING-412.2] reads no push token when the app opens after its authorization has lapsed, though the token changed', async () => {
    const app = await waiting();
    tokenBecomes(DANA_TOKEN_2);
    loseTheSeed();
    const read = tokenReads();

    await relaunch(app);
    await comesBack();

    expect(await handOversAtRest()).toBe(1);
    expect(tokenReads()).toBe(read);
  });
});

describe('SHARING-413.3', () => {
  test('[SHARING-413.3] an answer 50 seconds after the hand-over counts: the next opening hands nothing', async () => {
    const answer = keepAnswersBack(handingTheToken);
    const app = await sent();
    await expectHandOvers(1);

    await secondsPass(50);
    await answer();
    await settle();
    await closeJoin();
    await relaunch(app);

    expect(await handOversAtRest()).toBe(1);
  });

  test('[SHARING-413.3] gives the hand-over up after 60 seconds with no answer, shows nothing, and hands again at the next opening', async () => {
    const answer = keepAnswersBack(handingTheToken);
    const app = await sent();
    await expectHandOvers(1);
    const alerts = alertsShown().length;

    await secondsPass(59);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
    await secondsPass(6);
    // The answer comes after the phone gave the request up: it counts for nothing.
    await answer();
    await settle();

    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
    expect(alertsShown()).toHaveLength(alerts);
    expect(await handOversAtRest()).toBe(1);
    await closeJoin();
    await relaunch(app);
    await expectHandOvers(2);
  });

  test.each([
    ['400 and the reason malformed request', 400, '{"error":"request"}'],
    ['500', 500, 'Internal Server Error'],
    ['200 with a body it cannot read', 200, 'ok'],
  ])(
    '[SHARING-413.3] shows nothing when the API answers the hand-over with %s, and the request stays sent',
    async (_, status, body) => {
      apiAnswersNext(handingTheToken, status, body);

      await sent();
      await expectHandOvers(1);

      expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
      expect(alertsShown()).toEqual([]);
      expect(await handOversAtRest()).toBe(1);
      await closeJoin();
      await tapTab('Groups');
      expect(linesIn(requestCard('Brisbane')!)).toEqual([
        'Brisbane',
        WAITING_CARD,
      ]);
    },
  );

  test.each([
    ['400 and the reason malformed request', 400, '{"error":"request"}'],
    ['500', 500, 'Internal Server Error'],
  ])(
    '[SHARING-412.2] [SHARING-413.3] a hand-over the API answered with %s is not confirmed: the next opening hands the token again, and the one after does not',
    async (_, status, body) => {
      apiAnswersNext(handingTheToken, status, body);
      const app = await sent();
      await expectHandOvers(1);
      await closeJoin();

      const again = await relaunch(app);
      await expectHandOvers(2);
      await relaunch(again);

      expect(await handOversAtRest()).toBe(2);
    },
  );

  test('[SHARING-413.3] sends nothing and shows nothing when the push token cannot be read, and hands it at the next opening', async () => {
    tokenCannotBeRead();

    const app = await sent();

    expect(promptsShown()).toBe(1);
    expect(tokenReads()).toBeGreaterThan(0);
    expect(await handOversAtRest()).toBe(0);
    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
    expect(alertsShown()).toEqual([]);
    tokenCannotBeRead(false);
    await closeJoin();
    await relaunch(app);
    await expectHandOvers(1);
  });
});

describe('SHARING-414.1', () => {
  test('[SHARING-414.1] the local data holds nothing of the push token it handed', async () => {
    await waiting();

    expect(tokensHanded()).toEqual([handOverOf(DANA_TOKEN)]);
    expect(rowsWith('DanaDanaDanaDanaDanaDa')).toEqual([]);
    expect(rowsWith('ExponentPushToken')).toEqual([]);
  });
});

describe('SHARING-415.1', () => {
  test.each([
    ['a request to join', { kind: 'join-request', groupId: BRISBANE_ID }],
    ['an approval', { kind: 'join-approved', code: CODE_A }],
    ['a rejection', { kind: 'join-declined', code: CODE_A }],
    ['a new expense', { kind: 'new-expense', groupId: BRISBANE_ID }],
    ['a new repayment', { kind: 'new-repayment', groupId: BRISBANE_ID }],
    ['a kind it does not know', { kind: 'something-newer' }],
    ['no data', undefined],
  ])(
    '[SHARING-415.1] has the system show nothing for a push of %s that arrives while the app is open, and sends no request',
    async (_, data) => {
      await waiting();
      const before = fetchCalls();

      const shown = pushArrives(data);
      await settle();

      expect(shown).toBe('hidden');
      expect(fetchCalls()).toBe(before);
    },
  );
});

describe('SHARING-417.1', () => {
  test('[SHARING-417.1] a tap on an approval opens that request, which asks, joins and opens the group, and a second tap after joining opens nothing', async () => {
    await waiting();
    await tapTab('Expenses');
    memberApproves();
    const before = asked().length;

    await tapsNotification(APPROVED_TAP);

    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );
    expect(asked().length).toBeGreaterThan(before);
    expect(isOpen(TITLE)).toBe(false);
    expect(rowsWith(BRISBANE_ID).length).toBeGreaterThan(0);
    // Joined: the phone has no request with that code any more, and a second tap on
    // the notification opens nothing.
    await tapTab('Expenses');
    await tapsNotification(APPROVED_TAP);
    await settle();
    expect(isOpen(TITLE)).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
  });

  test('[SHARING-417.1] a tap on a rejection opens that request and says it was declined', async () => {
    await waiting();
    await tapTab('Expenses');
    memberRejects();

    await tapsNotification(DECLINED_TAP);

    await waitFor(() => expect(joinLines()).toEqual(DECLINED));
  });

  test('[SHARING-417.1] shows what asking finds, not what the notification says: a request still waiting shows waiting for approval', async () => {
    await waiting();
    await tapTab('Expenses');
    const before = asked().length;

    await tapsNotification(APPROVED_TAP);

    await waitFor(() => expect(joinLines()).toEqual(WAITING_FOR_BRISBANE));
    await waitFor(() => expect(asked().length).toBeGreaterThan(before));
    expect(rowsWith(BRISBANE_ID)).toEqual([]);
  });

  test('[SHARING-417.1] a tap that launches the app opens the request once the app has loaded', async () => {
    const app = await waiting();
    memberRejects();
    await app.unmount();
    await settle();

    await tapsNotification(DECLINED_TAP);
    await startExpenses();
    setClock(T);

    await waitFor(() => expect(joinLines()).toEqual(DECLINED));
  });

  test('[SHARING-417.1] a tap that brings the app back from the background opens the request, and the app asks as on any opening', async () => {
    await waiting();
    await tapTab('Expenses');
    await goesToBackground();
    memberRejects();

    await tapsNotification(DECLINED_TAP);
    await comesToForeground();

    await waitFor(() => expect(joinLines()).toEqual(DECLINED));
  });

  test('[SHARING-417.1] with Join Group open on another request, changes to the request of the notification', async () => {
    tokyoInvites();
    await waiting();
    await openLink(TOKYO_LINK);
    await send();
    expect(joinLines()).toEqual([WAITING, 'Tokyo', WAITING_TEXT, CANCEL]);

    await tapsNotification(APPROVED_TAP);

    await waitFor(() => expect(joinLines()).toEqual(WAITING_FOR_BRISBANE));
  });

  test('[SHARING-417.1] with Join Group open on the request of the notification, does not change it, read the invite again or open a second one', async () => {
    await sent();
    await expectHandOvers(1);
    const read = reads().length;

    await tapsNotification(APPROVED_TAP);
    await settle();

    expect(joinLines()).toEqual(WAITING_FOR_BRISBANE);
    expect(reads()).toHaveLength(read);
    // One Join Group: closing it once goes back to what it covered.
    await closeJoin();
    expect(isOpen(TITLE)).toBe(false);
  });

  test('[SHARING-417.1] opens no screen for a code this phone has no request of, and still opens the request it has', async () => {
    await waiting();
    await tapTab('Expenses');

    await tapsNotification({ kind: 'join-declined', code: CODE_B });
    await settle();

    expect(isOpen(TITLE)).toBe(false);
    expect(selectedTab()).toBe('Expenses');
    expect(alertsShown()).toEqual([]);
    // A positive control: the tap is heard.
    await tapsNotification(APPROVED_TAP);
    await waitFor(() => expect(joinLines()).toEqual(WAITING_FOR_BRISBANE));
  });
});

describe('SHARING-418.2', () => {
  test.each([
    ['another kind', { kind: 'new-comment', groupId: BRISBANE_ID }],
    ['a request to join with no group', { kind: 'join-request' }],
    ['a new expense with no group', { kind: 'new-expense' }],
    [
      'a new repayment whose group ID is none',
      { kind: 'new-repayment', groupId: '../settings' },
    ],
    [
      'a group ID that is none',
      { kind: 'join-request', groupId: '../settings' },
    ],
    ['a code that is none', { kind: 'join-approved', code: 'x/y' }],
    ['a code that is a number', { kind: 'join-declined', code: 7 }],
    ['data that is a string', 'join-request'],
    ['data that is an array', [APPROVED_TAP]],
    ['no data', undefined],
    ['null', null],
  ])(
    '[SHARING-418.2] a tap on a notification with %s opens no screen and shows no alert',
    async (_, data) => {
      await waiting();
      await tapTab('Expenses');
      const before = fetchCalls();

      await tapsNotification(data);
      await settle();

      expect(isOpen(TITLE)).toBe(false);
      expect(selectedTab()).toBe('Expenses');
      expect(alertsShown()).toEqual([]);
      expect(fetchCalls()).toBe(before);
      // A positive control: a tap the app knows is heard.
      await tapsNotification(APPROVED_TAP);
      await waitFor(() => expect(joinLines()).toEqual(WAITING_FOR_BRISBANE));
    },
  );
});
