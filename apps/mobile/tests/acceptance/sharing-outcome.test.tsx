import { openCategories, closeCategories } from './categories-icon-app';
import { inTreeOrder, setAppLanguage } from './ledger-expense-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { act, fireEvent, waitFor, within } from '@testing-library/react-native';
import { listExpenses, listRepayments } from '../../src/ledger';
import { makeReadOnlyCopy, readOnlyCopyOf } from '../../src/sync';
import { snapshotRecords } from '../../src/sync/records';
import { showGroup } from './group-balances-app';
import { balanceLines } from './group-balances-app';
import {
  deleteRepayment,
  expectRepaymentForm,
  expectRepaymentFormClosed,
  fillRepayment,
  orderOf,
  pressInRepayment,
  pushNewRepayment,
  repaymentRowTitles,
  restoreRepayment,
} from './ledger-repayment-app';
import {
  addMember,
  alertsShown,
  expectMembers,
  expectOpen,
  goBackFrom,
  isOpen,
  pressAlertButton,
  screenOf,
} from './group-details-app';
import { cardNames, createGroup } from './groups-app';
import { drawn, headingNames, textsDrawn, themeColors } from './heading-look';
import {
  addExpense,
  expectForm,
  expectFormClosed,
  fillForm,
  openNewExpense,
  press,
  restart,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  archiveGroup,
  chooseGroup,
  deleteFromGroup,
  groupLines,
  groupCardTitles,
  listOptions,
  openRow,
  rowValue,
} from './ledger-group-expense-app';
import { duplicatesOn } from './sync-duplicate-app';
import {
  T,
  apiAnswersNext,
  apiLosesNextAnswer,
  failSecureStoreWrites,
  goOffline,
  goOnline,
  removeSecureStoreEntry,
  requestsReceived,
  secureStoreEntries,
  secureStoreWorks,
  toHex,
} from './sharing-app';
import {
  afterTheAnswerTo,
  keepAnswersBack,
  requestsOnApi,
  revokedByAnotherPhone,
  closeInvite,
  invited,
  secondsPass,
} from './sharing-invite-app';
import {
  ALREADY_JOINED,
  APPROVAL,
  BLAKE_ID,
  BRISBANE_CARD,
  BRISBANE_ID,
  BRISBANE_LINK,
  CANCEL,
  CASEY_ID,
  CODE_A,
  CODE_B,
  JOIN_AS,
  NAME,
  NEW_MEMBER,
  NOT_SENT,
  NOT_SENT_OFFLINE,
  OFFLINE,
  ONLY_MEMBERS,
  REPLACE_THIS_COPY,
  REPLACE_YOUR_COPY,
  S,
  S2,
  SEND,
  TAYLOR_ID,
  TAYLORS_PHONE,
  TITLE,
  TOKYO_LINK,
  TWO_PHONES_CARD,
  WAITING,
  WENT_WRONG,
  brisbaneInvites,
  brisbaneInvitesWithTwoPhones,
  cancellations,
  canSend,
  cardOf,
  chosen,
  eachTestGetsAJoiningPhone,
  expectWaiting,
  hasSignedFields,
  invites,
  isSending,
  joinButton,
  joinContent,
  joined,
  joinHeader,
  joinLines,
  joinSettles,
  lastRequest,
  nameField,
  openLink,
  openRequest,
  pressInJoin,
  reads,
  replaceThisCopy,
  replaceYourCopy,
  requestCard,
  requested,
  rowsWith,
  send,
  sendings,
  startAs,
  tokyoInvites,
  waitingLines,
} from './sharing-join-app';
import {
  ALREADY_IN,
  APPROVED,
  APPROVED_CARD,
  CHOOSE_AGAIN,
  CHOOSE_CARD,
  DECLINED,
  DECLINED_CARD,
  FINISH_FAILED,
  FINISH_OFFLINE,
  FINISH_UPDATE,
  FINISHING,
  GROUP_KEY,
  INVALID,
  INVALID_CARD,
  NOT_SENT_CARD,
  UNCATEGORIZED,
  WAITING_CARD,
  asked,
  cardBecomes,
  closeJoin,
  comesBack,
  expectUnfinished,
  memberApproves,
  memberRejects,
  memberRemovesThePhone,
  memberUploadsSnapshot,
  phoneDevice,
  readBesidesTheLines,
  symbolsShown,
} from './sharing-outcome-app';
import {
  DELETED_EXPENSES,
  announcements,
  deletedCounts,
  groupMenuBadged,
  groupMenuName,
  groupMenuTitles,
  deleteByAction,
  expectDeleted,
  noticeShown,
  openDeletedExpenses,
  restoreFromTrash,
} from './ledger-trash-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import {
  allowWrites,
  changeReduceMotion,
  failWrites,
  fakeReduceMotion,
  settle,
} from './shell-appearance-app';
import { navigationBarTitles, push, tab, tabs, tapTab } from './shell-tabs-app';
import {
  appDatabase,
  everything,
  groupId,
  leaveMembers,
  members,
  setClock,
  showMembers,
  unsent as unsentEvents,
} from './sync-app';

// Runs on iOS. Each test starts the whole app on Dana's phone, which has sent a request to
// join Brisbane, another phone's shared ledger (sharing-join-app). A member's phone answers
// on the API behind `fetch` (sharing-outcome-app); the tests open the app again or the
// request, and read Join Group, the request's card and the phone's local data.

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

eachTestGetsAJoiningPhone('sharing-outcome-');

type Sent = { method: string; path: string };
const isAsking = ({ method, path }: Sent) =>
  method === 'GET' && /^\/invites\/[^/?]+\/request$/.test(path);
const isRead = ({ method, path }: Sent) =>
  method === 'GET' && /^\/invites\/[^/?]+$/.test(path);
const isChunk = ({ method, path }: Sent) =>
  method === 'GET' && /\/snapshots\/[^/]+\/chunks\/\d+$/.test(path);

const UNSENT = [NOT_SENT, 'Try Again', CANCEL];
const json = (body: unknown) => JSON.stringify(body);

const isSnapshotQuestion = ({ method, path }: Sent) =>
  method === 'GET' && /^\/groups\/[^/]+\/snapshot$/.test(path);

/** The lines of the request's card on the Groups root as they are now, with no waiting. */
async function shownCard(group = 'Brisbane') {
  await tapTab('Groups');
  await settle();
  const card = requestCard(group);
  return card ? linesIn(card) : undefined;
}

/** Waits until Join Group says that the phone was approved and is finishing. */
const expectFinishing = () =>
  waitFor(() => expect(joinLines()).toEqual([APPROVED, FINISHING]));

/** Waits until Join Group shows exactly these lines. */
const expectJoinLines = (lines: string[]) =>
  waitFor(() => expect(joinLines()).toEqual(lines));

/** Waits until the request's card on the Groups root reads so: no card at all for undefined. */
async function expectCard(lines: string[] | undefined, group = 'Brisbane') {
  await tapTab('Groups');
  await waitFor(() => {
    const card = requestCard(group);
    expect(card ? linesIn(card) : undefined).toEqual(lines);
  });
}

/** Waits until the phone has asked about its requests `count` times in all. */
const expectAsked = (count: number) =>
  waitFor(() => expect(asked()).toHaveLength(count));

/** Lets a few seconds pass with the app open: what it was going to do with an answer, it has done. */
const aMomentPasses = () => secondsPass(5);

/** Dana's phone has sent its request for Brisbane, and Join Group is closed. */
async function waiting(choose?: string) {
  brisbaneInvites();
  const app = await startAs();
  await openLink(BRISBANE_LINK);
  if (choose) await pressInJoin(choose);
  await send();
  await closeJoin();
  return app;
}

/** The phone holds a request the API never got, and has a network again. */
async function unsent() {
  brisbaneInvites();
  const app = await startAs();
  await openLink(BRISBANE_LINK);
  goOffline();
  await send();
  await closeJoin();
  goOnline();
  return app;
}

const hasBrisbane = () => rowsWith(BRISBANE_ID).length > 0;
const groupKeys = () =>
  secureStoreEntries().filter(({ key }) => key.startsWith('group-key.'));

describe('SHARING-210.2', () => {
  test('[SHARING-210.2] asks what became of its request when the app starts, and neither sends nor cancels it', async () => {
    const app = await waiting();
    const sent = sendings().length;

    await restart(app);
    setClock(T);
    await settle();

    await expectAsked(1);
    expect(asked().map(({ path }) => path)).toEqual([
      `/invites/${CODE_A}/request`,
    ]);
    expect(hasSignedFields(asked()[0])).toBe(true);
    expect(asked()[0].deviceId).toBe(phoneDevice());
    expect(asked()[0].body).toHaveLength(0);
    expect(sendings()).toHaveLength(sent);
    expect(cancellations()).toEqual([]);
  });

  test('[SHARING-210.2] asks again when the app comes back from the background', async () => {
    await waiting();

    await comesBack();
    await expectAsked(1);
    await comesBack();

    await expectAsked(2);
  });

  test('[SHARING-210.2] asks when the request is opened from its card and from its link, and shows it as it was meanwhile', async () => {
    await waiting();
    const answer = keepAnswersBack(isAsking);

    await tapTab('Groups');
    await openRequest('Brisbane');
    await waitFor(() => expectWaiting());
    await answer();
    await closeJoin();
    await openLink(BRISBANE_LINK);

    await expectAsked(2);
    await waitFor(() => expectWaiting());
  });

  test('[SHARING-210.2] asks about each request it holds', async () => {
    brisbaneInvites();
    tokyoInvites();
    await startAs();
    await requested();
    await closeJoin();
    await requested(TOKYO_LINK);
    await closeJoin();

    await comesBack();

    await waitFor(() =>
      expect(
        asked()
          .map(({ path }) => path)
          .sort(),
      ).toEqual([`/invites/${CODE_A}/request`, `/invites/${CODE_B}/request`]),
    );
  });

  test('[SHARING-210.2] asks about a request it holds as not sent, without sending it', async () => {
    await unsent();
    const sent = sendings().length;

    await comesBack();

    await expectAsked(1);
    await aMomentPasses();
    expect(sendings()).toHaveLength(sent);
  });

  test('[SHARING-210.2] does not ask once the phone has lost its authorization', async () => {
    await waiting();
    for (const { key } of secureStoreEntries()) removeSecureStoreEntry(key);

    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');
    await aMomentPasses();

    expect(asked()).toEqual([]);
  });

  test('[SHARING-210.2] does not ask while the request is on its way, or ask twice at once', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    const sending = keepAnswersBack(isSending);
    await pressInJoin(SEND);
    await closeJoin();

    await comesBack();
    await aMomentPasses();

    expect(asked()).toEqual([]);
    await sending();
    const asking = keepAnswersBack(isAsking);
    await tapTab('Groups');
    await openRequest('Brisbane');
    await closeJoin();
    await openRequest('Brisbane');
    await expectAsked(1);
    await aMomentPasses();
    expect(asked()).toHaveLength(1);
    await asking();
  });
});

describe('SHARING-211.1', () => {
  test('[SHARING-211.1] reads the invite again when the API says the request waits, and shows it as waiting', async () => {
    await waiting();
    const readBefore = reads().length;

    await tapTab('Groups');
    await openRequest('Brisbane');

    await expectAsked(1);
    await waitFor(() => expect(reads()).toHaveLength(readBefore + 1));
    expect(hasSignedFields(reads().at(-1)!)).toBe(false);
    await waitFor(() => expectWaiting());
    await closeJoin();
    await expectCard(['Brisbane', WAITING_CARD]);
  });

  test('[SHARING-211.1] learns that the API took a request the phone holds as not sent', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    apiLosesNextAnswer(isSending);
    await send();
    await closeJoin();
    await expectCard(['Brisbane', NOT_SENT_CARD]);
    const sent = sendings().length;

    await comesBack();

    await expectCard(['Brisbane', WAITING_CARD]);
    expect(sendings()).toHaveLength(sent);
  });

  test('[SHARING-211.1] leaves a request the API never got as not sent', async () => {
    await unsent();
    const sent = sendings().length;

    await comesBack();
    await expectAsked(1);
    await aMomentPasses();

    expect(await shownCard()).toEqual(['Brisbane', NOT_SENT_CARD]);
    expect(sendings()).toHaveLength(sent);
    await openRequest('Brisbane');
    await expectJoinLines(UNSENT);
  });

  test.each([
    ['is answered with an error', () => apiAnswersNext(isRead, 500, '')],
    ['gets no answer', () => apiLosesNextAnswer(isRead)],
    [
      'is refused because the invite is gone',
      () => apiAnswersNext(isRead, 404, json({ error: 'no-invite' })),
    ],
  ])(
    '[SHARING-211.1] leaves the request waiting when reading the invite again %s',
    async (_case, fail) => {
      await waiting();
      const readBefore = reads().length;
      fail();

      await comesBack();
      await waitFor(() => expect(reads()).toHaveLength(readBefore + 1));
      await aMomentPasses();

      expect(await shownCard()).toEqual(['Brisbane', WAITING_CARD]);
      expect(rowsWith(S).length).toBeGreaterThan(0);
      expect(alertsShown()).toEqual([]);
    },
  );

  test('[SHARING-211.1] keeps a request that a member approved, and whose invite was revoked, between its two questions: it joins the next time it asks', async () => {
    const app = await waiting();
    // The API has just said that the request waits when a member approves it and turns the link off.
    afterTheAnswerTo(isAsking, () => {
      memberApproves();
      revokedByAnotherPhone(CODE_A);
    });
    const readBefore = reads().length;

    await comesBack();
    await waitFor(() => expect(reads()).toHaveLength(readBefore + 1));
    await aMomentPasses();

    expect(await shownCard()).toEqual(['Brisbane', WAITING_CARD]);
    expect(rowsWith(S).length).toBeGreaterThan(0);

    // At T from its first moment: the snapshot's stamps are not ahead of it (SYNC-477.1).
    await restart(app, new Date(T).toISOString());

    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await expectCard(undefined);
  });
});

const taken = (id: string) =>
  BRISBANE_CARD.members.map((member) =>
    member.id === id ? { ...member, hasDevice: true } : member,
  );

describe('SHARING-132.2', () => {
  test('[SHARING-132.2] [SHARING-211.1] leaves a request waiting when the card read again has a group name that holds a control character, though the member they picked has a phone by now', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID), 'Bris\u0000bane');
    const stored = rowsWith(S);
    const readBefore = reads().length;

    await comesBack();
    await waitFor(() => expect(reads()).toHaveLength(readBefore + 1));
    await aMomentPasses();

    expect(await shownCard()).toEqual(['Brisbane', WAITING_CARD]);
    expect(stored).toHaveLength(1);
    expect(rowsWith(S)).toEqual(stored);
  });

  test('[SHARING-132.2] [SHARING-212.3] asks the person to choose again from a card with a field it does not know', async () => {
    await waiting('Casey');
    // The app's own fields for a card it could not read.
    cardBecomes(taken(CASEY_ID), BRISBANE_CARD.name, {
      kind: 'notice',
      message: 'Hello',
    });

    await comesBack();

    await expectCard(['Brisbane', CHOOSE_CARD]);
  });

  test('[SHARING-132.2] [SHARING-212.3] draws no form to choose again from a card whose group name holds an unpaired surrogate, and draws it once the card is right', async () => {
    const app = await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    cardBecomes(taken(CASEY_ID), 'Brisbane\ud800');
    await restart(app);
    setClock(T);
    await expectCard(['Brisbane', CHOOSE_CARD]);

    await openRequest('Brisbane');

    // As JSON, so that a failure prints no such character.
    await waitFor(() =>
      expect(json(joinLines())).toBe(json([WENT_WRONG, 'Try Again'])),
    );
    cardBecomes(taken(CASEY_ID));
    await pressInJoin('Try Again');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(joinLines()[1]).toBe('Brisbane');
  });
});

describe('SHARING-212.3', () => {
  test('[SHARING-212.3] asks the person to choose again when the member they picked has a phone by now', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));

    await comesBack();

    await expectCard(['Brisbane', CHOOSE_CARD]);
    await openRequest('Brisbane');
    await expectJoinLines([
      CHOOSE_AGAIN,
      'Brisbane',
      JOIN_AS,
      NEW_MEMBER,
      NAME,
      'Taylor',
      ALREADY_JOINED,
      'Casey',
      ALREADY_JOINED,
      'Blake',
      APPROVAL,
      CANCEL,
    ]);
    expect(joinHeader()).toEqual(['Close', SEND]);
    expect(canSend()).toBe(true);
    expect(nameField().props.value).toBe('Dana');
    expect(chosen()).toEqual([NEW_MEMBER]);
  });

  test('[SHARING-212.3] sends the request again with the new choice, under the same path, and waits', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');
    const first = sendings()[0].path;
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));

    await pressInJoin('Blake');
    await send();

    expect(sendings()).toHaveLength(2);
    expect(sendings()[1].path).toBe(first);
    expect(lastRequest().memberId).toBe(BLAKE_ID);
    await waitFor(() => expectWaiting());
    expect(requestsOnApi(CODE_A)).toHaveLength(1);
  });

  test("[SHARING-212.3] asks a new member to choose again when the name is a member's by now, and picks that member", async () => {
    await waiting();
    cardBecomes([
      ...BRISBANE_CARD.members,
      {
        id: '4c9d1e2f-3a4b-4c5d-8e6f-7a8b9c0d1e2f',
        name: 'dana',
        hasDevice: false,
      },
    ]);

    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');

    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(chosen()).toEqual(['dana']);
  });

  test('[SHARING-212.3] asks a new member to choose again when the group has its 20 members by now, and offers only its members', async () => {
    await waiting();
    cardBecomes(cardOf(20, 18).members);

    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    await openRequest('Brisbane');

    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(joinLines()).not.toContain(NEW_MEMBER);
    expect(joinLines()).not.toContain(NAME);
    expect(joinLines()).toContain(ONLY_MEMBERS);
    expect(joinLines()).toContain('Member 20');
  });

  test('[SHARING-212.3] has no card to draw the form with after a restart without a network, and shows the form once Try Again reaches the API', async () => {
    const app = await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    goOffline();
    await restart(app);
    setClock(T);
    await expectCard(['Brisbane', CHOOSE_CARD]);

    await openRequest('Brisbane');

    await expectJoinLines([OFFLINE, 'Try Again']);
    goOnline();
    await pressInJoin('Try Again');

    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(nameField().props.value).toBe('Dana');
    expect(chosen()).toEqual([NEW_MEMBER]);
    await closeJoin();
    await expectCard(['Brisbane', CHOOSE_CARD]);
  });

  test('[SHARING-212.3] says something went wrong, with Try Again, when the question about a request to choose again is answered with what the phone cannot read, and shows the form once it can', async () => {
    const app = await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    // The question the app asks as it starts, and the one it asks as the request opens.
    apiAnswersNext(isAsking, 500, '');
    apiAnswersNext(isAsking, 500, '');
    const before = asked().length;
    await restart(app);
    setClock(T);
    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await expectCard(['Brisbane', CHOOSE_CARD]);

    await openRequest('Brisbane');

    await expectJoinLines([WENT_WRONG, 'Try Again']);
    expect(alertsShown()).toEqual([]);
    await pressInJoin('Try Again');

    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(nameField().props.value).toBe('Dana');
    await closeJoin();
    await expectCard(['Brisbane', CHOOSE_CARD]);
  });

  test('[SHARING-212.3] asks for a connection, with Try Again, when the question is answered and reading the invite for its card gets no answer', async () => {
    const app = await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    // The read that follows the question as the app starts, and as the request opens.
    apiLosesNextAnswer(isRead);
    apiLosesNextAnswer(isRead);
    const before = asked().length;
    await restart(app);
    setClock(T);
    await waitFor(() => expect(asked()).toHaveLength(before + 1));
    await expectCard(['Brisbane', CHOOSE_CARD]);

    await openRequest('Brisbane');

    await expectJoinLines([OFFLINE, 'Try Again']);
    await pressInJoin('Try Again');

    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    await closeJoin();
    await expectCard(['Brisbane', CHOOSE_CARD]);
  });

  test('[SHARING-212.3] keeps the request as it was when the new choice cannot be sent, and sends that choice on Try Again', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    await pressInJoin('Blake');
    goOffline();

    await send();

    await expectJoinLines([NOT_SENT, NOT_SENT_OFFLINE, 'Try Again', CANCEL]);
    // The phone still holds the request it sent: the API may hold nothing newer.
    expect(rowsWith(CODE_A, CASEY_ID)).toHaveLength(1);
    expect(rowsWith(CODE_A, BLAKE_ID)).toEqual([]);
    goOnline();
    const sent = sendings().length;

    await send('Try Again');

    await waitFor(() => expectWaiting());
    expect(sendings()).toHaveLength(sent + 1);
    expect(lastRequest().memberId).toBe(BLAKE_ID);
    expect(rowsWith(CODE_A, BLAKE_ID)).toHaveLength(1);
    await closeJoin();
    await expectCard(['Brisbane', WAITING_CARD]);
  });

  test('[SHARING-212.3] shows the form again, under the card that still says Choose again, when a new choice that was not sent is closed and opened', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    await pressInJoin('Blake');
    goOffline();
    await send();
    await expectJoinLines([NOT_SENT, NOT_SENT_OFFLINE, 'Try Again', CANCEL]);

    await closeJoin();

    await expectCard(['Brisbane', CHOOSE_CARD]);
    goOnline();
    await openRequest('Brisbane');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(canSend()).toBe(true);
  });

  test('[SHARING-212.3] goes back to waiting when the request fits the card again', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    cardBecomes(BRISBANE_CARD.members);

    await comesBack();

    await expectCard(['Brisbane', WAITING_CARD]);
  });

  /** Dana's phone has sent a request to take Taylor over, while Casey has a phone too, and Join Group is closed. */
  async function waitingToTakeOverTaylor() {
    brisbaneInvitesWithTwoPhones();
    const app = await startAs();
    await openLink(BRISBANE_LINK);
    await pressInJoin(joined('Taylor'));
    await send();
    await closeJoin();
    expect(lastRequest()).toMatchObject({ memberId: TAYLOR_ID });
    return app;
  }

  test('[SHARING-212.3] leaves a request that takes a member over waiting while that member has a phone and another member has one too', async () => {
    await waitingToTakeOverTaylor();
    expect(lastRequest().takeover).toBe(true);

    await comesBack();

    await expectCard(['Brisbane', WAITING_CARD]);
  });

  test('[SHARING-212.3] asks the person to choose again when the member they wanted to take over has no phone any more', async () => {
    await waitingToTakeOverTaylor();
    expect(lastRequest().takeover).toBe(true);
    cardBecomes(
      TWO_PHONES_CARD.members.map((member) =>
        member.id === TAYLOR_ID ? { ...member, hasDevice: false } : member,
      ),
    );

    await comesBack();

    await expectCard(['Brisbane', CHOOSE_CARD]);
  });

  test('[SHARING-212.3] asks the person to choose again when no other member has a phone any more, and lets nobody send a takeover then', async () => {
    await waitingToTakeOverTaylor();
    expect(lastRequest().takeover).toBe(true);
    cardBecomes(BRISBANE_CARD.members);

    await comesBack();

    await expectCard(['Brisbane', CHOOSE_CARD]);
    await openRequest('Brisbane');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    await pressInJoin(joined('Taylor'));
    expect(canSend()).toBe(false);
  });

  test('[SHARING-212.3] sends a takeover when the person chooses again a member who has a phone by now', async () => {
    await waiting('Casey');
    cardBecomes(TWO_PHONES_CARD.members);
    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');
    const first = sendings()[0].path;
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));

    await pressInJoin(joined('Casey'));
    await send();

    expect(sendings()).toHaveLength(2);
    expect(sendings()[1].path).toBe(first);
    expect(lastRequest()).toMatchObject({
      memberId: CASEY_ID,
      takeover: true,
    });
    await waitFor(() => expectWaiting());
    // It waits, and is not asked to choose again for a member who has a phone.
    await closeJoin();
    await comesBack();
    await expectCard(['Brisbane', WAITING_CARD]);
  });

  test('[SHARING-212.3] [SHARING-226.5] does not ask about the read-only copy again when the new choice of a request to choose again is sent', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // A change the copy never sent: Evan is added while the phone has no network. Then a
    // member removes the phone, and the ledger is a read-only copy.
    goOffline();
    await showMembers('Brisbane');
    await addMember('Evan');
    await leaveMembers('Brisbane');
    goOnline();
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await pressInJoin('Casey');
    const asking = alertsShown().length;
    await pressInJoin(SEND);
    expect(alertsShown().slice(asking)).toEqual([
      [REPLACE_THIS_COPY, replaceThisCopy(1)],
    ]);
    await pressAlertButton(SEND);
    await waitFor(() => expect(joinLines()).toContain(WAITING));
    await closeJoin();
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    await openRequest('Brisbane');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    const sent = sendings().length;
    const shown = alertsShown().length;

    await pressInJoin('Blake');
    await send();

    expect(alertsShown()).toHaveLength(shown);
    expect(sendings()).toHaveLength(sent + 1);
    expect(lastRequest().memberId).toBe(BLAKE_ID);
    await waitFor(() => expectWaiting());
  });
});

describe('SHARING-213.2', () => {
  test("[SHARING-213.2] marks a request a member rejected, and keeps none of the invite's secret or code", async () => {
    await waiting();
    memberRejects();

    await comesBack();

    await expectCard(['Brisbane', DECLINED_CARD]);
    expect(rowsWith(S)).toEqual([]);
    expect(rowsWith(CODE_A)).toEqual([]);
    expect(hasBrisbane()).toBe(false);
    expect(groupKeys()).toEqual([]);
  });

  test('[SHARING-213.2] says it was declined, and forgets it on OK without asking the API', async () => {
    await waiting();
    memberRejects();
    await comesBack();
    await tapTab('Groups');

    await openRequest('Brisbane');

    await expectJoinLines(DECLINED);
    const before = asked().length;
    await pressInJoin('OK');
    await waitFor(() => expect(isOpen(TITLE)).toBe(false));
    await expectCard(undefined);
    expect(rowsWith('Brisbane')).toEqual([]);
    expect(asked()).toHaveLength(before);
    expect(cancellations()).toEqual([]);
  });

  test('[SHARING-213.2] opens the form again when the link is opened after a rejection', async () => {
    await waiting();
    memberRejects();
    await comesBack();

    await openLink(BRISBANE_LINK);

    await waitFor(() => expect(canSend()).toBe(true));
    expect(joinLines()).not.toContain(DECLINED[0]);
  });
});

describe('SHARING-214.2', () => {
  test('[SHARING-214.2] says the invite is no longer valid once it was revoked, and forgets the request on OK', async () => {
    await waiting();
    revokedByAnotherPhone(CODE_A);

    await comesBack();

    await expectCard(['Brisbane', INVALID_CARD]);
    expect(rowsWith(S)).toEqual([]);
    await openRequest('Brisbane');
    await expectJoinLines(INVALID);
    await pressInJoin('OK');
    await waitFor(() => expect(isOpen(TITLE)).toBe(false));
    await expectCard(undefined);
  });

  test('[SHARING-214.2] says the same of a request that was never sent', async () => {
    await unsent();
    revokedByAnotherPhone(CODE_A);

    await tapTab('Groups');
    await openRequest('Brisbane');

    await expectJoinLines(INVALID);
  });
});

describe('SHARING-215.1', () => {
  test.each<[string, () => void]>([
    ['there is no network', () => goOffline()],
    ['the API answers with an error', () => apiAnswersNext(isAsking, 500, '')],
    [
      'the API answers "not found" with no reason',
      () => apiAnswersNext(isAsking, 404, '404 Not Found'),
    ],
    [
      'the API names a state the app does not know',
      () => apiAnswersNext(isAsking, 200, json({ state: 'maybe' })),
    ],
  ])(
    '[SHARING-215.1] leaves the request as it was, and says nothing, when %s',
    async (_case, fail) => {
      await waiting();
      const before = everything();
      fail();

      await comesBack();
      await aMomentPasses();
      await tapTab('Groups');
      await openRequest('Brisbane');
      await aMomentPasses();

      await waitFor(() => expectWaiting());
      expect(alertsShown()).toEqual([]);
      goOnline();
      await closeJoin();
      expect(everything()).toEqual(before);
    },
  );
});

test.each([
  { seeded: true, matchingTitle: false, marks: [] },
  { seeded: true, matchingTitle: true, marks: [] },
  { seeded: false, matchingTitle: false, marks: [] },
  { seeded: false, matchingTitle: true, marks: ['Supper'] },
])(
  '[SYNC-202.2] [SYNC-483.1] accepts both expenses on joining and checks the creation device against the snapshot (both initial $seeded, title matches $matchingTitle)',
  async ({ seeded, matchingTitle, marks }) => {
    await waiting();
    const units = {
      date: '2026-11-17',
      note: null,
      trashed: false,
      category: { id: UNCATEGORIZED, name: 'Uncategorized', color: '#757575' },
      money: {
        amountMinor: 3000,
        currency: 'USD',
        payments: [{ participant: CASEY_ID, amountMinor: 3000 }],
        shares: [
          { participant: TAYLOR_ID, amountMinor: 1500 },
          { participant: CASEY_ID, amountMinor: 1500 },
        ],
      },
    };
    // Both originally carry Taylor's device on every stamp. The joining phone
    // has only this snapshot, including the changed device on Supper.
    memberApproves({
      expenses: [
        {
          id: 'c0000000-0000-4000-8000-000000000001',
          seeded,
          units: { ...units, title: 'Dinner' },
        },
        {
          id: 'c0000000-0000-4000-8000-000000000002',
          seeded,
          units: { ...units, title: 'Supper' },
          createdBy: phoneDevice(),
          ...(matchingTitle ? { titleBy: phoneDevice() } : {}),
        },
      ],
    });
    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);
    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );
    await waitFor(() =>
      expect([...groupCardTitles('Brisbane')].sort()).toEqual([
        'Dinner',
        'Supper',
      ]),
    );
    expect(duplicatesOn('Brisbane')).toEqual(marks);
  },
);

describe('GROUPS-175.3', () => {
  test('[GROUPS-175.3] counts none of the expenses the snapshot the phone joins with holds in the trash, and lists them on Deleted Expenses', async () => {
    await waiting();
    // Dinner, which Taylor's phone moved to the trash before this phone joined.
    memberApproves({
      expenses: [
        {
          id: 'c0000000-0000-4000-8000-000000000001',
          units: {
            title: 'Dinner',
            date: '2026-11-17',
            note: null,
            category: {
              id: UNCATEGORIZED,
              name: 'Uncategorized',
              color: '#757575',
            },
            money: {
              amountMinor: 3000,
              currency: 'USD',
              payments: [{ participant: CASEY_ID, amountMinor: 3000 }],
              shares: [
                { participant: TAYLOR_ID, amountMinor: 1500 },
                { participant: CASEY_ID, amountMinor: 1500 },
              ],
            },
            trashed: true,
          },
        },
      ],
    });

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);
    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );

    await waitFor(() =>
      expect(groupMenuTitles('Brisbane')).toContain(DELETED_EXPENSES),
    );
    expect(deletedCounts('Brisbane')).toEqual([]);
    expect(groupMenuBadged('Brisbane')).toBe(false);
    expect(groupMenuName('Brisbane')).toBe('Group actions');
    await openDeletedExpenses('Brisbane');
    await expectDeleted(['Dinner']);
  });
});

describe('LEDGER-50.6', () => {
  test('[LEDGER-50.6] makes you the payer in a group you joined, where another member comes first', async () => {
    await waiting('Casey');
    memberApproves();
    await comesBack();
    await tapTab('Groups');
    await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));
    await tapTab('Expenses');
    await openNewExpense();

    await chooseGroup('Brisbane');

    expect(rowValue('Paid by')).toBe('Casey (You)');
    await openRow('Paid by');
    expect(listOptions('Who Paid?')).toEqual([
      ['Taylor', false],
      ['Casey (You)', true],
      ['Blake', false],
    ]);
  });
});

describe('LEDGER-52.3', () => {
  test('[LEDGER-52.3] makes you the payer for the URL of a group you joined, where another member comes first', async () => {
    await waiting('Casey');
    memberApproves();
    await comesBack();
    await tapTab('Groups');
    await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));

    await push(`/expenses/new?groupId=${BRISBANE_ID}`);
    await expectForm('New Expense');

    expect(rowValue('Group')).toBe('Brisbane');
    expect(rowValue('Paid by')).toBe('Casey (You)');
  });
});

describe('SHARING-220.1', () => {
  test('[SHARING-220.1] closes Join Group and opens the group once the phone has joined', async () => {
    await waiting();
    memberApproves();

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);
    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );

    expect(isOpen(TITLE)).toBe(false);
    expect(hasBrisbane()).toBe(true);
  });

  test('[SHARING-220.1] opens nothing when the phone joins with Join Group closed: the card becomes the group', async () => {
    await waiting();
    await tapTab('Expenses');
    memberApproves();

    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await aMomentPasses();

    expect(isOpen(TITLE)).toBe(false);
    expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups']);
    await expectCard(undefined);
    expect(cardNames()).toEqual(['Open Brisbane']);
  });
});

describe('SHARING-219.2', () => {
  test('[SHARING-219.2] is the new member in the group it joined, and sees who else has a phone', async () => {
    await waiting();
    memberApproves();
    await comesBack();

    await tapTab('Groups');
    await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));
    await showMembers('Brisbane');

    await expectMembers([
      'Taylor, Joined',
      'Casey',
      'Blake',
      'Dana (You)',
      'Add Member',
    ]);
    expect(rowsWith(CODE_A, S)).toEqual([]);
    expect(groupKeys().map(({ key }) => key)).toEqual([
      `group-key.${BRISBANE_ID}.1`,
    ]);
  });

  test("[SHARING-219.2] is the member it picked, under that member's name", async () => {
    await waiting('Casey');
    memberApproves();
    await comesBack();

    await tapTab('Groups');
    await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));
    await showMembers('Brisbane');

    await expectMembers([
      'Taylor, Joined',
      'Casey (You)',
      'Blake',
      'Add Member',
    ]);
  });
});

describe('SHARING-219.2', () => {
  test('[SHARING-219.2] keeps the request and no group when the snapshot cannot be written, and joins on Try Again once it can', async () => {
    await waiting();
    memberApproves();
    afterTheAnswerTo(isChunk, failWrites);

    await tapTab('Groups');
    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    allowWrites();
    expect(hasBrisbane()).toBe(false);
    expect(rowsWith(CODE_A).length).toBeGreaterThan(0);

    await pressInJoin('Try Again');

    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
  });
});

describe('SHARING-221.2', () => {
  test('[SHARING-221.2] says it is finishing while the snapshot is on its way', async () => {
    await waiting();
    memberApproves();
    const chunk = keepAnswersBack(isChunk);

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);
    await expectOpen(TITLE);
    await expectFinishing();

    expect(joinButton(CANCEL)).toBeUndefined();
    await chunk();
    await waitFor(() => expect(isOpen(TITLE)).toBe(false));
  });

  test('[SHARING-221.2] keeps the request as approved when the snapshot does not arrive, also after a restart, and joins when it is opened again', async () => {
    const app = await waiting();
    memberApproves();
    apiLosesNextAnswer(isChunk);

    await tapTab('Groups');
    await openRequest('Brisbane');

    await expectJoinLines([APPROVED, FINISH_OFFLINE, 'Try Again']);
    expect(hasBrisbane()).toBe(false);
    await closeJoin();
    await expectCard(['Brisbane', APPROVED_CARD]);
    goOffline();
    await restart(app);
    setClock(T);
    await expectCard(['Brisbane', APPROVED_CARD]);
    goOnline();

    // Opening it asks again and joins: Join Group may open and close within the press.
    await fireEvent.press(requestCard('Brisbane')!);
    await waitFor(() => expect(hasBrisbane()).toBe(true));
  });

  test('[SHARING-221.2] asks again and joins when Try Again is pressed', async () => {
    await waiting();
    memberApproves();
    apiLosesNextAnswer(isChunk);
    await tapTab('Groups');
    await openRequest('Brisbane');
    await expectJoinLines([APPROVED, FINISH_OFFLINE, 'Try Again']);
    const before = asked().length;

    await pressInJoin('Try Again');

    await waitFor(() => expect(hasBrisbane()).toBe(true));
    expect(asked()).toHaveLength(before + 1);
  });

  test('[SHARING-221.2] says it was unable to finish when the API has no snapshot for it', async () => {
    await waiting();
    memberApproves({ snapshot: false });

    await tapTab('Groups');
    await openRequest('Brisbane');

    await expectJoinLines([APPROVED, FINISH_FAILED, 'Try Again']);
    expect(hasBrisbane()).toBe(false);
  });

  test.each<[string, Parameters<typeof memberApproves>[0]]>([
    ['the snapshot', { snapshotVersion: '02' }],
    ['the box', { boxVersion: '02' }],
  ])(
    '[SHARING-221.2] asks for an update when %s is in a version it does not know',
    async (_case, changes) => {
      await waiting();
      memberApproves(changes);

      await tapTab('Groups');
      await openRequest('Brisbane');

      await expectJoinLines([APPROVED, FINISH_UPDATE]);
      expect(hasBrisbane()).toBe(false);
    },
  );
});

describe('SHARING-216.1', () => {
  test.each<[string, Parameters<typeof memberApproves>[0]]>([
    ["a box salted from another link's secret", { boxSecret: S2 }],
    [
      'another sender key than the box was sealed with',
      { handover: { senderKey: 'ab'.repeat(32) } },
    ],
    [
      'another group than the box was sealed for',
      { handover: { groupId: '5e6f7a8b-9c0d-4e1f-8a2b-3c4d5e6f7a8b' } },
    ],
    [
      'another key epoch than the box was sealed for',
      { handover: { epoch: 2 } },
    ],
    ['a box with no key', { boxContent: { keys: [] } }],
    ['a box that holds an object with no keys', { boxContent: {} }],
    [
      'a box whose keys go down in epoch',
      {
        boxContent: {
          keys: [
            { epoch: 2, key: toHex(GROUP_KEY) },
            { epoch: 1, key: toHex(GROUP_KEY) },
          ],
        },
      },
    ],
    ['a box with one bit changed', { boxChanged: true }],
  ])(
    '[SHARING-216.1] does not join, and saves no key, when the API hands it %s',
    async (_case, changes) => {
      await waiting();
      memberApproves(changes);

      await tapTab('Groups');
      await openRequest('Brisbane');

      await waitFor(expectUnfinished);
      expect(groupKeys()).toEqual([]);
      expect(hasBrisbane()).toBe(false);
    },
  );
});

describe('SHARING-217.2', () => {
  test('[SHARING-217.2] [SYNC-506.1] only the case of the template is wrong and the retry supplies a literal name', async () => {
    await waiting();
    memberApproves({ shopping: { template: 'shopping' } });
    await tapTab('Groups');
    await openRequest('Brisbane');
    await waitFor(expectUnfinished);
    expect(hasBrisbane()).toBe(false);
    memberApproves({ shopping: 'Shopping' });
    await pressInJoin('Try Again');
    await aMomentPasses();
    expect(hasBrisbane()).toBe(true);
  });

  test('[SHARING-217.2] does not take in a snapshot the key of its box does not open', async () => {
    await waiting();
    memberApproves({ snapshotKey: new Uint8Array(32).fill(3) });

    await tapTab('Groups');
    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    expect(hasBrisbane()).toBe(false);
  });
});

describe('SHARING-217.2', () => {
  test('[SHARING-217.2] does not ask for the snapshot when the key cannot be saved, and joins on Try Again once it can', async () => {
    await waiting();
    memberApproves();
    failSecureStoreWrites();

    await tapTab('Groups');
    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    expect(requestsReceived().filter(isSnapshotQuestion)).toEqual([]);
    expect(groupKeys()).toEqual([]);
    expect(hasBrisbane()).toBe(false);
    secureStoreWorks();

    await pressInJoin('Try Again');

    await waitFor(() => expect(hasBrisbane()).toBe(true));
    expect(groupKeys().map(({ key }) => key)).toEqual([
      `group-key.${BRISBANE_ID}.1`,
    ]);
  });
});

/**
 * The phone has its own Brisbane with Casey: a group that is no shared ledger, with the ID
 * and the Casey of the invite's group. It has answered Replace Your Copy? with Send Request,
 * so its request records that copy, and Join Group is closed.
 */
async function ownCopyAsks(first?: (own: string) => Promise<void>) {
  await startAs();
  await tapTab('Groups');
  await createGroup('Brisbane');
  await showMembers('Brisbane');
  await addMember('Casey');
  await leaveMembers('Brisbane');
  const own = await groupId('Brisbane');
  await first?.(own);
  const ids = await members('Brisbane');
  invites(
    CODE_A,
    S,
    {
      name: 'Brisbane',
      members: [
        { id: TAYLOR_ID, name: 'Taylor', hasDevice: true },
        { id: ids.Casey, name: 'Casey', hasDevice: false },
      ],
    },
    own,
  );
  await tapTab('Settings');
  await openLink(BRISBANE_LINK);
  await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
  const shown = alertsShown().length;
  await pressInJoin(SEND);
  expect(alertsShown().slice(shown)).toEqual([
    [REPLACE_YOUR_COPY, replaceYourCopy('Brisbane')],
  ]);
  await pressAlertButton(SEND);
  await waitFor(() => expect(joinLines()).toContain(WAITING));
  await closeJoin();
  return { own, ids };
}

describe('SHARING-217.2', () => {
  test('[SHARING-217.2] saves no key when the request records one copy and the approval names another group of the phone', async () => {
    const { ids } = await ownCopyAsks();
    // Tokyo is another group of this phone; the request records its own Brisbane.
    await tapTab('Groups');
    await createGroup('Tokyo');
    const tokyo = await groupId('Tokyo');
    const before = rowsWith(tokyo);
    memberApproves({ groupId: tokyo });

    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    expect(groupKeys()).toEqual([]);
    expect(requestsReceived().filter(isSnapshotQuestion)).toEqual([]);
    expect(rowsWith(tokyo)).toEqual(before);
    expect(await members('Brisbane')).toEqual(ids);
  });

  test('[SHARING-217.2] [SHARING-289.6] saves no key and asks for no snapshot when the approval names a group of the phone that the request was not sent for', async () => {
    await waiting();
    // Tokyo is this phone's own group; the request is for Brisbane and records no copy.
    await tapTab('Groups');
    await createGroup('Tokyo');
    const tokyo = await groupId('Tokyo');
    const before = rowsWith(tokyo);
    memberApproves({ groupId: tokyo });

    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    expect(groupKeys()).toEqual([]);
    expect(requestsReceived().filter(isSnapshotQuestion)).toEqual([]);
    expect(rowsWith(tokyo)).toEqual(before);
  });

  test('[SHARING-217.2] keeps the key of a shared ledger the phone is in when the approval names that ledger, and asks for no snapshot', async () => {
    await waiting();
    // Tokyo is a shared ledger of this phone: its first invite made it one, with a key.
    await tapTab('Groups');
    await createGroup('Tokyo');
    await invited('Tokyo');
    await closeInvite();
    await leaveMembers('Tokyo');
    const tokyo = await groupId('Tokyo');
    const keys = groupKeys();
    expect(keys.map(({ key }) => key)).toEqual([`group-key.${tokyo}.1`]);
    const from = requestsReceived().length;
    memberApproves({
      groupId: tokyo,
      boxContent: { keys: [{ epoch: 1, key: 'ab'.repeat(32) }] },
    });

    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    expect(groupKeys()).toEqual(keys);
    expect(requestsReceived().slice(from).filter(isSnapshotQuestion)).toEqual(
      [],
    );
  });
});

describe('SYNC-477.1', () => {
  test('[SYNC-477.1] says that something went wrong when the snapshot holds a stamp a year ahead, and joins on Try Again once the snapshot is one it can use', async () => {
    await waiting();
    memberApproves({ nameStampedAt: T + 365 * 86_400_000 });

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);

    await waitFor(expectUnfinished);
    expect(hasBrisbane()).toBe(false);
    memberApproves();

    await pressInJoin('Try Again');

    await waitFor(() => expect(hasBrisbane()).toBe(true));
  });
});

describe('SHARING-218.2', () => {
  test.each<[string, Parameters<typeof memberApproves>[0]]>([
    [
      'no entry for the phone that approved',
      { without: [`device ${TAYLORS_PHONE}`] },
    ],
    [
      "another box key in the phone's own entry",
      { ownEntry: { boxKey: 'cd'.repeat(32) } },
    ],
    [
      'an entry of its own for a member the snapshot does not hold',
      { ownEntry: { memberId: '00000000-0000-4000-8000-000000000002' } },
    ],
    [
      'another box key for the phone that approved than the box was opened with',
      { approverEntry: { boxKey: 'cd'.repeat(32) } },
    ],
    [
      'an entry of its own for a member that was removed from the group',
      { memberRemoved: true },
    ],
  ])(
    '[SHARING-218.2] does not take in a snapshot whose roster has %s',
    async (_case, changes) => {
      await waiting();
      memberApproves(changes);

      await tapTab('Groups');
      await openRequest('Brisbane');

      await waitFor(expectUnfinished);
      expect(hasBrisbane()).toBe(false);
    },
  );

  test("[SHARING-218.2] joins when the phone's own entry has the user ID it had before a move replaced its data", async () => {
    await waiting();
    memberApproves({
      ownEntry: { userId: '00000000-0000-4000-8000-000000000001' },
    });

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);

    await waitFor(() => expect(hasBrisbane()).toBe(true));
  });
});

describe('SHARING-143.2', () => {
  test('[SHARING-143.2] asks what became of a request the API will not cancel because the phone is a member by now, and joins', async () => {
    await waiting();
    await tapTab('Groups');
    await openRequest('Brisbane');
    await expectAsked(1);
    await waitFor(() => expectWaiting());
    // A member approves it while the person looks at Join Group, which has asked already.
    memberApproves();

    await pressInJoin(CANCEL);
    await pressAlertButton(CANCEL);

    await waitFor(() =>
      expect(navigationBarTitles(tab('Groups'))).toEqual([
        'Groups',
        'Brisbane',
      ]),
    );
    expect(cancellations()).toHaveLength(1);
    expect(asked()).toHaveLength(2);
    expect(isOpen(TITLE)).toBe(false);
    expect(hasBrisbane()).toBe(true);
    // The only alert is the one that asked whether to cancel.
    expect(alertsShown()).toHaveLength(1);
  });
});

describe('SHARING-204.1', () => {
  test('[SHARING-204.1] gives a question about its request up after 60 seconds without an answer: opening the request asks again, and says nothing', async () => {
    await waiting();
    const answer = keepAnswersBack(isAsking);
    await tapTab('Groups');
    await openRequest('Brisbane');
    await expectAsked(1);

    await secondsPass(65);
    await closeJoin();
    await openRequest('Brisbane');

    await expectAsked(2);
    expect(alertsShown()).toEqual([]);
    await waitFor(() => expectWaiting());
    await answer();
  });
});

describe('SHARING-222.1', () => {
  test('[SHARING-222.1] says the phone is in the group already, and forgets the request, when the API says so', async () => {
    await waiting();
    apiAnswersNext(isAsking, 409, json({ error: 'already-a-member' }));

    await tapTab('Groups');
    await openRequest('Brisbane');

    await expectJoinLines([ALREADY_IN]);
    await waitFor(() => expect(rowsWith(CODE_A)).toEqual([]));
    await closeJoin();
    await expectCard(undefined);
  });
});

describe('SHARING-225.2', () => {
  test('[SHARING-225.2] changes what Join Group shows when the answer comes while it is open', async () => {
    await waiting();
    await tapTab('Groups');
    await openRequest('Brisbane');
    await expectJoinLines(waitingLines('Brisbane'));
    memberRejects();

    await comesBack();

    await expectJoinLines(DECLINED);
    expect(isOpen(TITLE)).toBe(true);
    expect(joinHeader()).toEqual(['Close']);
  });

  test('[SHARING-225.2] [SHARING-536.1] has Send Request in the header while the request has to choose again, and not once it is declined', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await tapTab('Groups');
    await openRequest('Brisbane');
    await waitFor(() => expect(joinLines()[0]).toBe(CHOOSE_AGAIN));
    expect(joinHeader()).toEqual(['Close', SEND]);
    memberRejects();

    await comesBack();

    await expectJoinLines(DECLINED);
    expect(joinHeader()).toEqual(['Close']);
  });

  test('[SHARING-225.2] shows a request that was not sent as waiting once the API says it has it', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    apiLosesNextAnswer(isSending);
    await send();
    await waitFor(() => expect(joinLines()[0]).toBe(NOT_SENT));

    await comesBack();

    await expectJoinLines(waitingLines('Brisbane'));
  });
});

// Every state that is no form: how the phone gets there, and what its content is then.
const STATES: [string, string, string[], () => Promise<unknown>][] = [
  [
    'waits for approval',
    'hourglass',
    waitingLines('Brisbane'),
    () => waiting(),
  ],
  [
    'is approved and has not finished',
    'checkmark.circle',
    [APPROVED, FINISH_FAILED, 'Try Again'],
    async () => {
      await waiting();
      memberApproves({ snapshot: false });
    },
  ],
  [
    'is declined',
    'xmark.circle',
    DECLINED,
    async () => {
      await waiting();
      memberRejects();
    },
  ],
  [
    'has an invite that is no longer valid',
    'xmark.circle',
    INVALID,
    async () => {
      await waiting();
      revokedByAnotherPhone(CODE_A);
    },
  ],
];

/** Opens the request from its card and waits until Join Group shows `lines`. */
async function opensTo(lines: string[]) {
  await comesBack();
  await tapTab('Groups');
  await openRequest('Brisbane');
  await expectJoinLines(lines);
}

describe('SHARING-537.1', () => {
  test.each(STATES)(
    '[SHARING-537.1] shows, when the request %s, its symbol, the title as a heading and the sentence, the symbol and the sentence in the secondary text color',
    async (_state, symbol, lines, arrive) => {
      const { text, textMuted } = await themeColors();
      await arrive();

      await opensTo(lines);

      const [shown, ...others] = symbolsShown('ios', textMuted);
      expect(others).toEqual([]);
      expect(shown).toMatchObject({ name: symbol, isSecondary: true });
      const screenOfIt = screenOf(TITLE);
      expect(
        inTreeOrder(shown.view, within(screenOfIt).getByText(lines[0])),
      ).toBe(true);
      expect(headingNames(joinContent()[0])).toEqual([lines[0]]);
      expect(
        textsDrawn(screenOfIt, lines[1], { text, secondary: textMuted }),
      ).toMatchObject([{ words: lines[1], color: 'secondary' }]);
      expect(readBesidesTheLines()).toEqual([]);
    },
  );

  test('[SHARING-537.1] [SHARING-221.2] shows the check while the phone is joining', async () => {
    const { textMuted } = await themeColors();
    await waiting();
    memberApproves();
    const chunk = keepAnswersBack(isChunk);

    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);
    await expectOpen(TITLE);
    await expectFinishing();

    expect(symbolsShown('ios', textMuted)).toMatchObject([
      { name: 'checkmark.circle', isSecondary: true },
    ]);
    await chunk();
    await waitFor(() => expect(isOpen(TITLE)).toBe(false));
  });

  test('[SHARING-537.1] has a long group name with quotation marks whole in its sentence', async () => {
    const { textMuted } = await themeColors();
    const name =
      'The “Great Ocean Road” trip with everyone from work, "2026" & the year after';
    invites(CODE_A, S, { ...BRISBANE_CARD, name });
    await startAs();
    await openLink(BRISBANE_LINK);

    await send();

    const lines = waitingLines(name);
    await expectJoinLines(lines);
    expect(
      drawn(within(screenOf(TITLE)).getByText(lines[1]), textMuted),
    ).toMatchObject({ color: 'as it should be', cut: [] });
  });

  test.each([false, true])(
    '[SHARING-537.1] keeps the hourglass and its lines when Reduce Motion, first %s, is switched while the request waits',
    async (first) => {
      const { textMuted } = await themeColors();
      fakeReduceMotion(first);
      await waiting();
      await opensTo(waitingLines('Brisbane'));
      const hourglass = [{ name: 'hourglass', isSecondary: true }];
      expect(symbolsShown('ios', textMuted)).toMatchObject(hourglass);

      await changeReduceMotion(!first);

      expect(symbolsShown('ios', textMuted)).toMatchObject(hourglass);
      expect(joinLines()).toEqual(waitingLines('Brisbane'));
      await changeReduceMotion(first);
      expect(symbolsShown('ios', textMuted)).toMatchObject(hourglass);
    },
  );
});

describe('the states of a request in Traditional Chinese', () => {
  /** The phone's language changes to Traditional Chinese while the app is in the background. */
  async function expectInChinese(lines: string[]) {
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await waitFor(() => expect(joinLines('加入群組')).toEqual(lines));
  }

  const CHINESE: [string, string, string[], string[], () => unknown][] = [
    [
      'SHARING-138.2',
      'a request that waits',
      waitingLines('Brisbane'),
      [
        '等待核准',
        '你已申請加入「Brisbane」。成員核准後就會加入，等待期間可繼續使用應用程式。',
        '取消申請',
      ],
      () => undefined,
    ],
    [
      'SHARING-213.2',
      'a declined request',
      DECLINED,
      ['申請遭拒', '「Brisbane」的成員拒絕了你的申請。', '好'],
      () => memberRejects(),
    ],
    [
      'SHARING-214.2',
      'an invite that is no longer valid',
      INVALID,
      [
        '邀請已失效',
        '「Brisbane」的邀請已過期或已停用。請向群組成員索取新連結。',
        '好',
      ],
      () => revokedByAnotherPhone(CODE_A),
    ],
    [
      'SHARING-221.2',
      'an approval that needs an update',
      [APPROVED, FINISH_UPDATE],
      ['已核准', '請更新應用程式以完成加入「Brisbane」。'],
      () => memberApproves({ snapshotVersion: '02' }),
    ],
    [
      'SHARING-221.2',
      'an approval that could not be finished',
      [APPROVED, FINISH_FAILED, 'Try Again'],
      ['已核准', '無法完成加入「Brisbane」，請稍後再試。', '再試一次'],
      () => memberApproves({ snapshot: false }),
    ],
  ];

  test.each(CHINESE)(
    '[%s] [SHARING-537.1] [SHELL-79.2] says so for %s',
    async (_id, _state, english, chinese, answer) => {
      await waiting();
      answer();
      await opensTo(english);

      await expectInChinese(chinese);
    },
  );

  test('[SHARING-221.2] [SHARING-537.1] [SHELL-79.2] says so while the phone is joining', async () => {
    await waiting();
    memberApproves();
    const chunk = keepAnswersBack(isChunk);
    await tapTab('Groups');
    await fireEvent.press(requestCard('Brisbane')!);
    await expectOpen(TITLE);
    await expectFinishing();

    await expectInChinese(['已核准', '正在加入「Brisbane」…']);

    await chunk();
  });

  test('[SHARING-221.2] [SHARING-537.1] [SHELL-79.2] says so for an approval that needs a connection', async () => {
    await waiting();
    memberApproves();
    apiLosesNextAnswer(isChunk);
    await tapTab('Groups');
    await openRequest('Brisbane');
    await expectJoinLines([APPROVED, FINISH_OFFLINE, 'Try Again']);
    goOffline();

    await expectInChinese([
      '已核准',
      '請連上網路以完成加入「Brisbane」。',
      '再試一次',
    ]);
  });
});

describe('GROUPS-108.2', () => {
  test('[GROUPS-108.2] says on the card what became of the request, under the same name for a screen reader', async () => {
    await waiting('Casey');
    cardBecomes(taken(CASEY_ID));
    await comesBack();
    await expectCard(['Brisbane', CHOOSE_CARD]);
    expect(requestCard('Brisbane')).toBeDefined();

    memberRejects();
    await comesBack();

    await expectCard(['Brisbane', DECLINED_CARD]);
    expect(requestCard('Brisbane')).toBeDefined();
  });

  test('[GROUPS-108.2] shows the group in place of the request once the phone has joined', async () => {
    await waiting();
    memberApproves();

    await comesBack();

    await expectCard(undefined);
    await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));
  });
});

describe('SHARING-140.2', () => {
  test('[SHARING-140.2] asks what became of the request, and joins, when sending it again finds the phone a member', async () => {
    brisbaneInvites();
    await startAs();
    await openLink(BRISBANE_LINK);
    apiLosesNextAnswer(isSending);
    await send();
    await waitFor(() => expect(joinLines()[0]).toBe(NOT_SENT));
    memberApproves();
    const sent = sendings().length;
    const before = asked().length;

    await pressInJoin('Try Again');
    await joinSettles();
    await waitFor(() => expect(hasBrisbane()).toBe(true));

    // Sending found the phone a member, and the question that followed found the approval.
    expect(sendings()).toHaveLength(sent + 1);
    expect(asked().length).toBeGreaterThan(before);
    expect(rowsWith(CODE_A, S)).toEqual([]);
    await waitFor(() => expect(isOpen(TITLE)).toBe(false));
  });
});

const DINNER_ID = 'c0000000-0000-4000-8000-000000000002';
const LUNCH_ID = 'c0000000-0000-4000-8000-000000000003';

interface StoreValue {
  name: string;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  shortAddress?: string;
}

const STARBUCKS: StoreValue = {
  name: 'Starbucks Taipei 101',
  address:
    'No. 7, Section 5, Xinyi Road, Xinyi District, Taipei City, Taiwan 110',
  latitude: 25.033964,
  longitude: 121.564468,
};
const STALL: StoreValue = {
  name: 'Night market stall',
  address: null,
  latitude: null,
  longitude: null,
};
const NO_STORE = { name: null, address: null, latitude: null, longitude: null };

/** An expense of Brisbane as a snapshot holds it: 30.00 that Casey paid, with this store when one is given. */
const storeDinner = (title: string, id = DINNER_ID, store?: StoreValue) => ({
  id,
  units: {
    title,
    date: '2026-11-17',
    note: null,
    category: { id: UNCATEGORIZED, name: 'Uncategorized', color: '#757575' },
    money: {
      amountMinor: 3000,
      currency: 'USD',
      payments: [{ participant: CASEY_ID, amountMinor: 3000 }],
      shares: [
        { participant: TAYLOR_ID, amountMinor: 1500 },
        { participant: CASEY_ID, amountMinor: 1500 },
      ],
    },
    trashed: false,
    ...(store && { store }),
  },
});

/** The title and the store of the stored expense with this ID, as its row holds them. */
async function storedStore(id: string) {
  const [row] = await appDatabase().all(
    'SELECT title, storeName AS name, storeAddress AS address, storeLatitude AS latitude, storeLongitude AS longitude FROM expenses WHERE id = ?',
    [id],
  );
  return row;
}

/** The events the phone has not uploaded that change the store of the expense with this ID. */
async function unsentStores(id: string) {
  const events = (await unsentEvents()).map(
    (event) =>
      event.content as unknown as {
        id: string;
        stamp: unknown;
        units?: Record<string, unknown>;
      },
  );
  return events.filter((event) => event.id === id && event.units?.store);
}

/** The store unit of the expense with this ID in the snapshot the phone would make of the group now. */
async function storeUnit(id: string, group = BRISBANE_ID) {
  const records = await snapshotRecords(appDatabase(), group);
  const units = records.find((each) => each.id === id)?.units as
    Record<string, { value: unknown; stamp: unknown }> | undefined;
  return units?.store;
}

describe('SHARING-480.1', () => {
  const STARBUCKS_SHORT: StoreValue = {
    ...STARBUCKS,
    shortAddress: 'No. 7 Xinyi Rd Sec 5, Xinyi District',
  };

  /** Dinner's title and store as the phone stores them. */
  async function dinnerHere() {
    const found = (await listExpenses(appDatabase(), BRISBANE_ID)).find(
      ({ id }) => id === DINNER_ID,
    );
    return { title: found?.title, store: found?.store };
  }

  /**
   * A phone removed from Brisbane holds `held` for Dinner in its read-only copy, which no
   * event carried, with the stamp `kept`. It joins again, with a snapshot whose Dinner,
   * titled Supper, has the store `brought`, or no store unit.
   */
  async function joinsAgain(
    held: StoreValue,
    kept: { ms: number; counter: number; device: string },
    brought?: StoreValue,
  ) {
    await waiting();
    memberApproves({ expenses: [storeDinner('Dinner')] });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    const columns = await appDatabase().all<{ name: string }>(
      "SELECT name FROM pragma_table_info('expenses')",
    );
    expect(columns.map(({ name }) => name)).toContain('storeShortAddress');
    await act(async () => {
      await appDatabase().run(
        'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?, storeShortAddress = ?, storeStamp = ? WHERE id = ?',
        [
          held.name,
          held.address,
          held.latitude,
          held.longitude,
          held.shortAddress ?? null,
          JSON.stringify(kept),
          DINNER_ID,
        ],
      );
    });
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();
    memberApproves({ expenses: [storeDinner('Supper', DINNER_ID, brought)] });
    await comesBack();
    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
  }

  test('[SHARING-480.1] keeps the short address of a store only the copy holds, and writes it into its event in the sync after joining', async () => {
    const kept = { ms: T - 60_000, counter: 3, device: 'phone-c' };

    await joinsAgain(STARBUCKS_SHORT, kept);

    const dinner = { title: 'Supper', store: STARBUCKS_SHORT };
    expect(await dinnerHere()).toEqual(dinner);
    await waitFor(async () =>
      expect(await unsentStores(DINNER_ID)).toEqual([
        expect.objectContaining({
          stamp: { ...kept, device: phoneDevice() },
          units: { store: { value: STARBUCKS_SHORT } },
        }),
      ]),
    );
    expect(await dinnerHere()).toEqual(dinner);
  });

  test('[SHARING-480.1] keeps a store only the copy holds with no short address, though the store the snapshot brings has one', async () => {
    // Later than the snapshot's stamps, which are at T with smaller counters.
    const kept = { ms: T, counter: 500, device: 'phone-c' };

    await joinsAgain(STALL, kept, STARBUCKS_SHORT);

    const dinner = { title: 'Supper', store: STALL };
    expect(await dinnerHere()).toEqual(dinner);
    await waitFor(async () =>
      expect(await unsentStores(DINNER_ID)).toEqual([
        expect.objectContaining({
          stamp: { ...kept, device: phoneDevice() },
          units: { store: { value: STALL } },
        }),
      ]),
    );
    expect(await dinnerHere()).toEqual(dinner);
  });
});

describe('SHARING-289.6', () => {
  const JOINED = [
    'Taylor, Joined',
    'Casey',
    'Blake',
    'Dana (You)',
    'Add Member',
  ];

  test.each([
    [true, false],
    [false, true],
    [false, false],
  ])(
    '[SYNC-510.1] [SYNC-124.2] [SHARING-289.6] a rejoin replaces the name for the same ID (template in copy: %s, in approval: %s)',
    async (templateFirst, templateAfter) => {
      await waiting();
      memberApproves({
        shopping: templateFirst ? { template: 'Shopping' } : 'Shopping',
      });
      await comesBack();
      await aMomentPasses();
      expect(hasBrisbane()).toBe(true);
      memberRemovesThePhone();
      await act(async () => {
        await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
      });
      await settle();
      await openCategories(BRISBANE_ID);
      await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
      const before = linesIn(tabs()[2]);
      await leaveAndComeBack(() => setAppLanguage('en'));
      await closeCategories();
      await tapTab('Settings');
      await openLink(BRISBANE_LINK);
      await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
      await send();
      await closeJoin();
      memberApproves({
        shopping: templateAfter ? { template: 'Shopping' } : 'Shopping',
      });
      await comesBack();
      await aMomentPasses();
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
      await openCategories(BRISBANE_ID);
      await leaveAndComeBack(() => setAppLanguage('zh-Hant'));
      const after = linesIn(tabs()[2]);
      expect([before, after]).toEqual([
        expect.arrayContaining([templateFirst ? '購物' : 'Shopping']),
        expect.arrayContaining([templateAfter ? '購物' : 'Shopping']),
      ]);
      expect(before).not.toContain(templateFirst ? 'Shopping' : '購物');
      expect(after).not.toContain(templateAfter ? 'Shopping' : '購物');
    },
  );

  test('[SHARING-289.6] [SHARING-226.5] replaces a read-only copy with the snapshot once the phone is approved again, without the change the copy never sent', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // Evan is added while the phone has no network, and then a member removes the phone:
    // the API counts it as a member device no more, and the ledger is a read-only copy.
    goOffline();
    await showMembers('Brisbane');
    await addMember('Evan');
    await leaveMembers('Brisbane');
    goOnline();
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');

    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    const shown = alertsShown().length;
    await pressInJoin(SEND);
    expect(alertsShown().slice(shown)).toEqual([
      [REPLACE_THIS_COPY, replaceThisCopy(1)],
    ]);
    await pressAlertButton(SEND);
    await waitFor(() => expect(joinLines()).toContain(WAITING));
    // Until a member approves, the copy is as it was.
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toEqual({
      reason: 'not-a-member',
      unsent: 1,
    });
    await closeJoin();
    memberApproves();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    expect(await unsentEvents()).toEqual([]);
    await tapTab('Groups');
    await showMembers('Brisbane');
    await expectMembers(JOINED);
  });

  test('[SHARING-289.6] [SHARING-226.5] replaces a read-only copy that has nothing unsent once the phone is approved again, though sending the request asked nothing', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // A member has removed the phone: the API takes a new request from it.
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    const shown = alertsShown().length;

    await send();

    // Nothing of the copy would be lost, so no alert asked; the request records the copy
    // all the same.
    expect(alertsShown()).toHaveLength(shown);
    await closeJoin();
    memberApproves();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    await tapTab('Groups');
    await showMembers('Brisbane');
    await expectMembers(JOINED);
  });

  /**
   * Dana joined Brisbane and recorded on this phone that she paid Taylor 20.00; a member
   * removed the phone, and it has asked to join again. Gives the stored repayment.
   */
  async function askedAgainWithRepayment() {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await tapTab('Groups');
    await pushNewRepayment(BRISBANE_ID);
    await expectRepaymentForm();
    await fillRepayment({ to: 'Taylor', amount: '20' });
    await pressInRepayment('Add');
    await expectRepaymentFormClosed();
    const [recorded] = await listRepayments(appDatabase(), BRISBANE_ID);
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();
    return recorded;
  }

  test('[SHARING-289.6] [LEDGER-354.4] makes a repayment of the copy what the snapshot holds under the same ID: its amount, once', async () => {
    const { id, payer, receiver, date } = await askedAgainWithRepayment();

    memberApproves({
      repayments: [
        {
          id,
          units: {
            date,
            money: { amountMinor: 3000, currency: 'USD', payer, receiver },
            trashed: false,
          },
        },
      ],
    });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    expect(await listRepayments(appDatabase(), BRISBANE_ID)).toEqual([
      expect.objectContaining({ id, amountMinor: 3000, payer, receiver }),
    ]);
    await tapTab('Groups');
    await showGroup('Brisbane');
    await waitFor(() =>
      expect(repaymentRowTitles('Brisbane')).toEqual(['You paid Taylor']),
    );
    expect(balanceLines('Brisbane')).toEqual(["You're owed $30.00"]);
  });

  test('[SHARING-289.6] [LEDGER-354.4] [GROUPS-175.3] moves a repayment of the copy to the trash when the snapshot holds it there, with no dot on Group actions', async () => {
    const { id, payer, receiver, date } = await askedAgainWithRepayment();

    memberApproves({
      repayments: [
        {
          id,
          units: {
            date,
            money: { amountMinor: 2000, currency: 'USD', payer, receiver },
            trashed: true,
          },
        },
      ],
    });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    await settle();
    expect(repaymentRowTitles('Brisbane')).toEqual([]);
    expect(balanceLines('Brisbane')).not.toEqual(["You're owed $20.00"]);
    expect(groupMenuBadged('Brisbane')).toBe(false);
    await openDeletedExpenses('Brisbane');
    await expectDeleted(['You paid Taylor']);
  });

  test('[SHARING-289.6] [LEDGER-354.4] [SHARING-226.5] keeps the repayment this phone recorded in the copy and never sent when the snapshot replaces it, asks nothing for it, and writes its first event once the sync after the rejoin has downloaded', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // Dana records on this phone that she paid Taylor 20.00: no other phone has it.
    await tapTab('Groups');
    await pushNewRepayment(BRISBANE_ID);
    await expectRepaymentForm();
    await fillRepayment({ to: 'Taylor', amount: '20' });
    await pressInRepayment('Add');
    await expectRepaymentFormClosed();
    const recorded = await listRepayments(appDatabase(), BRISBANE_ID);
    expect(recorded).toHaveLength(1);
    // A member has removed the phone: the API takes a new request from it.
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    const shown = alertsShown().length;

    await send();

    // The repayment stays, so it is nothing the copy would lose: no alert asks.
    expect(alertsShown()).toHaveLength(shown);
    await closeJoin();
    memberApproves();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    expect(await listRepayments(appDatabase(), BRISBANE_ID)).toEqual(recorded);
    await tapTab('Groups');
    await showGroup('Brisbane');
    await waitFor(() =>
      expect(repaymentRowTitles('Brisbane')).toEqual(['You paid Taylor']),
    );
    // The snapshot did not hold it, and the event the copy never sent went with the copy's
    // other events: it is a repayment only this phone holds. The API answers this member's
    // download with an empty page, so the sync after the rejoin writes its first event
    // (SYNC-427.3): its own values, three units, no base. The API takes no upload here.
    const [{ id, date, amountMinor, currency, payer, receiver }] = recorded;
    const first = {
      version: 1,
      stamp: expect.anything(),
      type: 'repayment',
      id,
      units: {
        date: { value: date },
        money: { value: { amountMinor, currency, payer, receiver } },
        trashed: { value: false },
      },
    };
    await comesBack();
    await waitFor(async () =>
      expect((await unsentEvents()).map(({ content }) => content)).toEqual([
        first,
      ]),
    );
    const [{ content }] = await unsentEvents();
    const { stamp } = content as { stamp: unknown };
    expect(
      (await snapshotRecords(appDatabase(), BRISBANE_ID)).filter(
        ({ type }) => type === 'repayment',
      ),
    ).toEqual([
      expect.objectContaining({
        id,
        units: {
          date: { value: date, stamp },
          money: {
            value: { amountMinor, currency, payer, receiver },
            stamp,
          },
          trashed: { value: false, stamp },
        },
      }),
    ]);
    // Written once: the next sync writes nothing more, and the repayment is as it was.
    await comesBack();
    await settle();
    expect((await unsentEvents()).map((event) => event.content)).toEqual([
      first,
    ]);
    expect(await listRepayments(appDatabase(), BRISBANE_ID)).toEqual(recorded);
  });

  test('[SHARING-289.6] [LEDGER-354.4] [SHARING-226.5] keeps a repayment of the copy in the trash, outside your net, when the snapshot replaces the copy, and asks nothing for it or its delete', async () => {
    const PAID = 'You paid Taylor';
    const COUNTED = ["You're owed $20.00"];
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // Dana records on this phone that she paid Taylor 20.00, then deletes it.
    await tapTab('Groups');
    await pushNewRepayment(BRISBANE_ID);
    await expectRepaymentForm();
    await fillRepayment({ to: 'Taylor', amount: '20' });
    await pressInRepayment('Add');
    await expectRepaymentFormClosed();
    await showGroup('Brisbane');
    await waitFor(() => expect(balanceLines('Brisbane')).toEqual(COUNTED));
    await deleteRepayment('Brisbane', PAID);
    await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
    const without = balanceLines('Brisbane');
    expect(without).not.toEqual(COUNTED);
    // A member has removed the phone: the API takes a new request from it.
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    const shown = alertsShown().length;

    await send();

    expect(alertsShown()).toHaveLength(shown);
    await closeJoin();
    memberApproves();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    await tapTab('Groups');
    await showGroup('Brisbane');
    await settle();
    expect(repaymentRowTitles('Brisbane')).toEqual([]);
    expect(balanceLines('Brisbane')).toEqual(without);
    // Still in the trash: restoring it from Deleted Expenses counts it again.
    await restoreRepayment('Brisbane', PAID);
    await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([PAID]));
    expect(balanceLines('Brisbane')).toEqual(COUNTED);
  });

  test("[LEDGER-379.1] [LEDGER-354.4] lists an expense the snapshot holds in the trash above a repayment the copy kept in the trash: its place counts on from the repayment's, not from the last expense in a trash", async () => {
    const PAID = 'You paid Taylor';
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // Two personal expenses go to the Trash, then Dana's repayment to Brisbane's trash, and
    // the second personal expense comes back: the repayment was moved in last, two places
    // after the only expense left in a trash.
    await tapTab('Expenses');
    await addExpense({ title: 'Coffee' });
    await addExpense({ title: 'Tea' });
    await deleteByAction('Coffee');
    await deleteByAction('Tea');
    await tapTab('Groups');
    await pushNewRepayment(BRISBANE_ID);
    await expectRepaymentForm();
    await fillRepayment({ to: 'Taylor', amount: '20' });
    await pressInRepayment('Add');
    await expectRepaymentFormClosed();
    await showGroup('Brisbane');
    await deleteRepayment('Brisbane', PAID);
    await restoreFromTrash('Tea');
    // A member has removed the phone: the API takes a new request from it.
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();
    const dinner = storeDinner('Dinner');

    memberApproves({
      expenses: [{ ...dinner, units: { ...dinner.units, trashed: true } }],
    });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    await openDeletedExpenses('Brisbane');
    // Dinner reached this phone's trash after the repayment did.
    await expectDeleted(['Dinner', PAID]);
  });

  test('[SHARING-289.6] [SYNC-411.4] keeps a store only this phone holds, and a removal it never sent, on the expenses the snapshot brings back, asks nothing for them, and writes each as an unsent event at its kept stamp in the sync after joining', async () => {
    // The stamp the app that did not sync stores kept for the save that recorded the store.
    const kept = { ms: T - 60_000, counter: 3, device: 'phone-c' };
    await waiting();
    memberApproves({
      expenses: [storeDinner('Dinner'), storeDinner('Lunch', LUNCH_ID)],
    });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    // The copy holds Dinner's store, which no event carried, with its kept stamp; Lunch's
    // store was removed, so only the stamp of that save is kept.
    const removed = { ...kept, counter: 4 };
    await act(async () => {
      await appDatabase().run(
        'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ?, storeStamp = ? WHERE id = ?',
        [
          STARBUCKS.name,
          STARBUCKS.address,
          STARBUCKS.latitude,
          STARBUCKS.longitude,
          JSON.stringify(kept),
          DINNER_ID,
        ],
      );
      await appDatabase().run(
        'UPDATE expenses SET storeStamp = ? WHERE id = ?',
        [JSON.stringify(removed), LUNCH_ID],
      );
    });
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    const shown = alertsShown().length;

    await send();
    expect(alertsShown()).toHaveLength(shown);
    await closeJoin();
    memberApproves({
      expenses: [storeDinner('Supper'), storeDinner('Lunch', LUNCH_ID)],
    });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    expect(await storedStore(DINNER_ID)).toEqual({
      title: 'Supper',
      ...STARBUCKS,
    });
    expect(await storedStore(LUNCH_ID)).toEqual({
      title: 'Lunch',
      ...NO_STORE,
    });
    // The sync that follows joining (SHARING-219.2) writes Dinner's store and Lunch's
    // removal at their kept stamps, as this phone's device in Brisbane: each is in the
    // record, and in an event that waits to be uploaded.
    const dinner = { ...kept, device: phoneDevice() };
    const lunch = { ...removed, device: phoneDevice() };
    await waitFor(async () =>
      expect(await storeUnit(DINNER_ID)).toEqual({
        value: STARBUCKS,
        stamp: dinner,
      }),
    );
    expect(await storeUnit(LUNCH_ID)).toEqual({ value: null, stamp: lunch });
    expect(await unsentStores(DINNER_ID)).toEqual([
      expect.objectContaining({
        stamp: dinner,
        units: { store: { value: STARBUCKS } },
      }),
    ]);
    expect(await unsentStores(LUNCH_ID)).toEqual([
      expect.objectContaining({
        stamp: lunch,
        units: { store: { value: null } },
      }),
    ]);
    expect(await storedStore(DINNER_ID)).toEqual({
      title: 'Supper',
      ...STARBUCKS,
    });
    expect(await storedStore(LUNCH_ID)).toEqual({
      title: 'Lunch',
      ...NO_STORE,
    });
  });

  test('[SHARING-289.6] [SYNC-125.4] gives an expense of a read-only copy the store of the snapshot, whole, when its own store had been synced', async () => {
    await waiting();
    memberApproves({ expenses: [storeDinner('Dinner', DINNER_ID, STARBUCKS)] });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await waitFor(async () =>
      expect(await storedStore(DINNER_ID)).toEqual({
        title: 'Dinner',
        ...STARBUCKS,
      }),
    );
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();

    // Another phone has chosen a store with a name only since.
    memberApproves({ expenses: [storeDinner('Dinner', DINNER_ID, STALL)] });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    expect(await storedStore(DINNER_ID)).toEqual({ title: 'Dinner', ...STALL });
    expect((await storeUnit(DINNER_ID))?.value).toEqual(STALL);
  });

  /** The phone's own Brisbane, whose request waits, holds Dinner at Starbucks; resolves with the copy's group ID and Dinner's ID. */
  async function ownCopyWithStore() {
    const { own } = await ownCopyAsks();
    await push(`/expenses/new?groupId=${own}`);
    await expectForm('New Expense');
    await fillForm({ amount: '30', title: 'Dinner' });
    await press('Add');
    await expectFormClosed();
    const [{ id }] = await appDatabase().all<{ id: string }>(
      "SELECT id FROM expenses WHERE title = 'Dinner'",
    );
    await act(async () => {
      await appDatabase().run(
        'UPDATE expenses SET storeName = ?, storeAddress = ?, storeLatitude = ?, storeLongitude = ? WHERE id = ?',
        [
          STARBUCKS.name,
          STARBUCKS.address,
          STARBUCKS.latitude,
          STARBUCKS.longitude,
          id,
        ],
      );
    });
    return { own, id };
  }

  test("[SHARING-289.6] [SYNC-411.4] keeps the store of an expense of the phone's own copy when the snapshot has that expense without a store, and writes it as an unsent event in the sync after joining", async () => {
    const { own, id } = await ownCopyWithStore();

    memberApproves({ groupId: own, expenses: [storeDinner('Dinner', id)] });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await storedStore(id)).toEqual({ title: 'Dinner', ...STARBUCKS });
    await waitFor(async () =>
      expect(await storeUnit(id, own)).toMatchObject({
        value: STARBUCKS,
        stamp: { device: phoneDevice() },
      }),
    );
    expect(await unsentStores(id)).toEqual([
      expect.objectContaining({
        stamp: (await storeUnit(id, own))!.stamp,
        units: { store: { value: STARBUCKS } },
      }),
    ]);
    expect(await storedStore(id)).toEqual({ title: 'Dinner', ...STARBUCKS });
  });

  test("[SHARING-289.6] [SYNC-411.4] the store of an expense of the phone's own copy gives way to the store the snapshot has for it, with no event", async () => {
    const { own, id } = await ownCopyWithStore();

    memberApproves({
      groupId: own,
      expenses: [storeDinner('Dinner', id, STALL)],
    });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    await waitFor(async () =>
      expect(await storedStore(id)).toEqual({ title: 'Dinner', ...STALL }),
    );
    await settle();
    expect(await storedStore(id)).toEqual({ title: 'Dinner', ...STALL });
    expect((await storeUnit(id, own))?.value).toEqual(STALL);
    expect(await unsentStores(id)).toEqual([]);
  });

  test('[SHARING-289.6] replaces an archived read-only copy too, and the group it joins is not archived', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await archiveGroup('Brisbane');
    const archived = () =>
      (everything().groups as string[])
        .map((row) => JSON.parse(row) as { id: string; archived: number })
        .find(({ id }) => id === BRISBANE_ID)?.archived;
    expect(archived()).toBe(1);
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();
    expect(archived()).toBe(1);

    memberApproves();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined();
    expect(archived()).toBe(0);
    await tapTab('Groups');
    await showMembers('Brisbane');
    await expectMembers(JOINED);
  });

  test('[SHARING-289.6] puts the group that replaces an archived read-only copy last on the Groups root, after a group made since the copy', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await archiveGroup('Brisbane');
    await tapTab('Groups');
    await createGroup('Osaka');
    await waitFor(() => expect(cardNames()).toEqual(['Open Osaka']));
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();

    memberApproves();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    await tapTab('Groups');
    await waitFor(() =>
      expect(cardNames()).toEqual(['Open Osaka', 'Open Brisbane']),
    );
    expect(
      (everything().groups as string[])
        .map((row) => JSON.parse(row) as { id: string; archived: number })
        .find(({ id }) => id === BRISBANE_ID)?.archived,
    ).toBe(0);
  });

  test("[SHARING-289.6] [SHARING-226.5] replaces the phone's own copy of the group with the snapshot once it is approved, and keeps it until then", async () => {
    const { own, ids } = await ownCopyAsks();
    expect(await members('Brisbane')).toEqual(ids);

    memberApproves({ groupId: own });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    await tapTab('Groups');
    await waitFor(() => expect(cardNames()).toEqual(['Open Brisbane']));
    await showMembers('Brisbane');
    await expectMembers(JOINED);
    expect(everything().groups).toHaveLength(1);
    expect(JSON.stringify(everything())).not.toContain(ids.Casey);
  });

  test("[SHARING-289.6] [LEDGER-354.4] does not keep the repayments of the phone's own copy when the snapshot replaces it: the group's repayments are the snapshot's, and none of the copy's is sent", async () => {
    const SNAPSHOTS = 'b0000000-0000-4000-8000-0000000000b7';
    // The copy holds a repayment from you to Casey in its trash, and another on its screen.
    const record = async (id: string, amount: string) => {
      await pushNewRepayment(id);
      await expectRepaymentForm();
      await fillRepayment({ to: 'Casey', amount });
      await pressInRepayment('Add');
      await expectRepaymentFormClosed();
    };
    const { own } = await ownCopyAsks(async (id) => {
      await record(id, '5');
      await showGroup('Brisbane');
      await deleteRepayment('Brisbane', 'You paid Casey');
      await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
      await record(id, '20');
    });
    // Both are stored: the one in the trash too.
    expect(await listRepayments(appDatabase(), own)).toHaveLength(2);

    memberApproves({
      groupId: own,
      repayments: [
        {
          id: SNAPSHOTS,
          units: {
            date: '2026-10-30',
            money: {
              amountMinor: 1000,
              currency: 'USD',
              payer: CASEY_ID,
              receiver: TAYLOR_ID,
            },
            trashed: false,
          },
        },
      ],
    });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await listRepayments(appDatabase(), own)).toEqual([
      expect.objectContaining({ id: SNAPSHOTS, amountMinor: 1000 }),
    ]);
    await tapTab('Groups');
    await showGroup('Brisbane');
    await waitFor(() =>
      expect(repaymentRowTitles('Brisbane')).toEqual(['Casey paid Taylor']),
    );
    await openDeletedExpenses('Brisbane');
    await expectDeleted([]);
    expect(await unsentEvents()).toEqual([]);
  });

  test('[SHARING-289.6] keeps the copy and the request when the snapshot cannot be written, and replaces the copy on Try Again once it can', async () => {
    const { own, ids } = await ownCopyAsks();
    memberApproves({ groupId: own });
    afterTheAnswerTo(isChunk, failWrites);

    await tapTab('Groups');
    await openRequest('Brisbane');

    await waitFor(expectUnfinished);
    allowWrites();
    expect(await members('Brisbane')).toEqual(ids);
    expect(rowsWith(CODE_A).length).toBeGreaterThan(0);

    await pressInJoin('Try Again');

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(JSON.stringify(everything())).not.toContain(ids.Casey);
  });

  test('[SHARING-289.6] keeps a read-only copy as it was when the request is declined', async () => {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // A member has removed the phone: the API takes a new request from it.
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    const groups = everything().groups;
    const groupMembers = everything().group_members;
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    await closeJoin();

    memberRejects();
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toMatchObject({
      reason: 'not-a-member',
    });
    expect(everything().groups).toEqual(groups);
    expect(everything().group_members).toEqual(groupMembers);
  });

  /** Brisbane is a read-only copy a member removed the phone from, and Join Group shows the request the phone sent to join it again. */
  async function copyAsksAgain() {
    await waiting();
    memberApproves();
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    const { groups, group_members: groupMembers, expenses } = everything();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await send();
    /** Checks that the copy is as it was before the request was sent. */
    return async () => {
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toMatchObject({
        reason: 'not-a-member',
      });
      expect(everything().groups).toEqual(groups);
      expect(everything().group_members).toEqual(groupMembers);
      expect(everything().expenses).toEqual(expenses);
    };
  }

  test('[SHARING-289.6] [SHARING-214.2] keeps a read-only copy as it was when the invite of its request is no longer valid', async () => {
    const expectCopyAsItWas = await copyAsksAgain();
    await closeJoin();

    revokedByAnotherPhone(CODE_A);
    await comesBack();

    await expectCard(['Brisbane', INVALID_CARD]);
    expect(rowsWith(S)).toEqual([]);
    await expectCopyAsItWas();
  });

  test('[SHARING-289.6] [SHARING-142.1] keeps a read-only copy as it was when its request is cancelled', async () => {
    const expectCopyAsItWas = await copyAsksAgain();

    await pressInJoin(CANCEL);
    await pressAlertButton(CANCEL);

    await waitFor(() => expect(rowsWith(CODE_A)).toEqual([]));
    await expectCopyAsItWas();
  });
});

describe('LEDGER-393.1', () => {
  const BREAKFAST_ID = 'c0000000-0000-4000-8000-000000000001';
  const TAXI_ID = 'c0000000-0000-4000-8000-000000000004';
  const PAID = 'You paid Taylor';
  /** The date of the expenses a snapshot holds here (storeDinner): the repayment and Lunch get the same one. */
  const DAY = '2026-11-17';

  /** Dana records on this phone, on the Groups tab, that she paid Taylor 20.00 on that day. */
  async function danaRepaysTaylor() {
    await tapTab('Groups');
    await pushNewRepayment(BRISBANE_ID);
    await expectRepaymentForm();
    await fillRepayment({ to: 'Taylor', amount: '20', date: DAY });
    await pressInRepayment('Add');
    await expectRepaymentFormClosed();
  }

  /** A member removes the phone, the ledger becomes a read-only copy, and the phone opens Brisbane's invite again. */
  async function removedAndAsksAgain() {
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
  }

  /** Brisbane's expenses and repayment rows of that day, top to bottom, on its screen. */
  const order = () =>
    orderOf(groupLines('Brisbane'), [
      'Breakfast',
      'Dinner',
      'Lunch',
      'Supper',
      'Taxi',
    ]);

  test('[LEDGER-393.1] [LEDGER-354.4] keeps a kept repayment right after the expense it was saved after, which the snapshot holds too, and before an expense the snapshot adds that was created later', async () => {
    const before = [
      storeDinner('Breakfast', BREAKFAST_ID),
      storeDinner('Dinner'),
    ];
    await waiting();
    memberApproves({ expenses: before });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await danaRepaysTaylor();
    await removedAndAsksAgain();
    await send();
    await closeJoin();

    memberApproves({ expenses: [...before, storeDinner('Taxi', TAXI_ID)] });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    await waitFor(() =>
      expect(order()).toEqual(['Taxi', PAID, 'Dinner', 'Breakfast']),
    );
  });

  test('[LEDGER-393.1] places a kept repayment after the last expense saved before it that the snapshot holds, when the expense it was saved after was only in the copy', async () => {
    await waiting();
    memberApproves({ expenses: [storeDinner('Dinner')] });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // With no network: Lunch, which the group never gets, and then the repayment.
    goOffline();
    await push(`/expenses/new?groupId=${BRISBANE_ID}`);
    await expectForm('New Expense');
    await fillForm({ amount: '12', title: 'Lunch', date: DAY });
    await press('Add');
    await expectFormClosed();
    await danaRepaysTaylor();
    await showGroup('Brisbane');
    await waitFor(() => expect(order()).toEqual([PAID, 'Lunch', 'Dinner']));
    await goBackFrom('Brisbane');
    goOnline();
    await removedAndAsksAgain();
    const shown = alertsShown().length;
    await pressInJoin(SEND);
    // Lunch was never sent and goes with the copy; the repayment stays (SHARING-226.5).
    expect(alertsShown().slice(shown)).toEqual([
      [REPLACE_THIS_COPY, replaceThisCopy(1)],
    ]);
    await pressAlertButton(SEND);
    await waitFor(() => expect(joinLines()).toContain(WAITING));
    await closeJoin();

    memberApproves({
      expenses: [storeDinner('Dinner'), storeDinner('Taxi', TAXI_ID)],
    });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    // Not below Dinner, as a repayment saved before every expense would be.
    await waitFor(() => expect(order()).toEqual(['Taxi', PAID, 'Dinner']));
  });

  test("[LEDGER-393.1] looks for that expense only in the group: a personal expense saved between the group's last expense and the repayment does not take the repayment below the group's expenses", async () => {
    await waiting();
    memberApproves({ expenses: [storeDinner('Dinner')] });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // A personal expense, then the repayment: the expense saved last before it is not Brisbane's.
    await push('/expenses/new');
    await expectForm('New Expense');
    await fillForm({ amount: '4', title: 'Coffee', date: DAY });
    await press('Add');
    await expectFormClosed();
    await danaRepaysTaylor();
    await showGroup('Brisbane');
    await waitFor(() => expect(order()).toEqual([PAID, 'Dinner']));
    await goBackFrom('Brisbane');
    await removedAndAsksAgain();
    await send();
    await closeJoin();

    memberApproves({
      expenses: [storeDinner('Dinner'), storeDinner('Taxi', TAXI_ID)],
    });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    await waitFor(() => expect(order()).toEqual(['Taxi', PAID, 'Dinner']));
  });

  test("[LEDGER-393.1] counts an expense that was in the copy's trash when the repayment was saved: the repayment stays right after it when the snapshot holds it out of the trash", async () => {
    const before = [
      storeDinner('Breakfast', BREAKFAST_ID),
      storeDinner('Dinner'),
    ];
    await waiting();
    memberApproves({ expenses: before });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // With no network: Dinner goes to the trash, which the group never hears of, and then the repayment.
    goOffline();
    await tapTab('Groups');
    await showGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Dinner');
    await danaRepaysTaylor();
    await showGroup('Brisbane');
    await waitFor(() => expect(order()).toEqual([PAID, 'Breakfast']));
    await goBackFrom('Brisbane');
    goOnline();
    await removedAndAsksAgain();
    const shown = alertsShown().length;
    await pressInJoin(SEND);
    // The delete was never sent and goes with the copy; the repayment stays (SHARING-226.5).
    expect(alertsShown().slice(shown)).toEqual([
      [REPLACE_THIS_COPY, replaceThisCopy(1)],
    ]);
    await pressAlertButton(SEND);
    await waitFor(() => expect(joinLines()).toContain(WAITING));
    await closeJoin();

    memberApproves({ expenses: [...before, storeDinner('Taxi', TAXI_ID)] });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    // Not below Dinner, right after Breakfast, as with only the expenses out of the trash.
    await waitFor(() =>
      expect(order()).toEqual(['Taxi', PAID, 'Dinner', 'Breakfast']),
    );
  });

  test("[LEDGER-354.4] gives a repayment the snapshot's place within its day when the phone's own copy held one with the same ID, saved before every expense", async () => {
    const SNAPSHOTS = 'b0000000-0000-4000-8000-0000000000b7';
    const { own } = await ownCopyAsks(async (id) => {
      // The copy has no expense: its repayment is saved before all of them, under the snapshot's ID.
      await pushNewRepayment(id);
      await expectRepaymentForm();
      await fillRepayment({ to: 'Casey', amount: '20', date: DAY });
      await pressInRepayment('Add');
      await expectRepaymentFormClosed();
      await appDatabase().run('UPDATE repayments SET id = ?', [SNAPSHOTS]);
    });

    memberApproves({
      groupId: own,
      expenses: [storeDinner('Dinner'), storeDinner('Taxi', TAXI_ID)],
      // Its record is created after both expenses' (sharing-outcome-app).
      repayments: [
        {
          id: SNAPSHOTS,
          units: {
            date: DAY,
            money: {
              amountMinor: 1000,
              currency: 'USD',
              payer: CASEY_ID,
              receiver: TAYLOR_ID,
            },
            trashed: false,
          },
        },
      ],
    });
    await comesBack();

    await waitFor(() => expect(rowsWith(CODE_A, S)).toEqual([]));
    expect(await listRepayments(appDatabase(), own)).toEqual([
      expect.objectContaining({ id: SNAPSHOTS, amountMinor: 1000 }),
    ]);
    await tapTab('Groups');
    await showGroup('Brisbane');
    // Not below the expenses, where the copy's repayment was saved.
    await waitFor(() =>
      expect(orderOf(groupLines('Brisbane'), ['Dinner', 'Taxi'])).toEqual([
        'Casey paid Taylor',
        'Taxi',
        'Dinner',
      ]),
    );
  });

  test('[LEDGER-393.1] keeps an expense of the copy that was saved after a kept repayment, and that the snapshot holds too, above the repayment', async () => {
    await waiting();
    memberApproves({ expenses: [storeDinner('Dinner')] });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await danaRepaysTaylor();
    // Supper is saved after the repayment. Its upload gets no answer, and the group has it.
    goOffline();
    await push(`/expenses/new?groupId=${BRISBANE_ID}`);
    await expectForm('New Expense');
    await fillForm({ amount: '12', title: 'Supper', date: DAY });
    await press('Add');
    await expectFormClosed();
    const [{ id: supperId }] = await appDatabase().all<{ id: string }>(
      "SELECT id FROM expenses WHERE title = 'Supper'",
    );
    await showGroup('Brisbane');
    await waitFor(() => expect(order()).toEqual(['Supper', PAID, 'Dinner']));
    await goBackFrom('Brisbane');
    goOnline();
    await removedAndAsksAgain();
    await pressInJoin(SEND);
    await pressAlertButton(SEND);
    await waitFor(() => expect(joinLines()).toContain(WAITING));
    await closeJoin();

    memberApproves({
      expenses: [storeDinner('Dinner'), storeDinner('Supper', supperId)],
    });
    await comesBack();

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    await tapTab('Groups');
    await showGroup('Brisbane');
    // Not above Supper, as a repayment placed after the copy's last expense the snapshot holds would be.
    await waitFor(() => expect(order()).toEqual(['Supper', PAID, 'Dinner']));
  });
});

describe('LEDGER-413.2', () => {
  const { holdTransactions } = jest.requireActual<
    typeof import('./ledger-expense-list-app')
  >('./ledger-expense-list-app');
  const { pressUndo, undoButton } =
    jest.requireActual<typeof import('./ledger-trash-app')>(
      './ledger-trash-app',
    );
  const lunch = storeDinner('Lunch', LUNCH_ID);
  const dinner = storeDinner('Dinner');
  const trashed = (expense: typeof dinner) => ({
    ...expense,
    units: { ...expense.units, trashed: true },
  });
  // An Undo that restores the first trashed expense by ID would pick Breakfast.
  const BREAKFAST_ID = 'c0000000-0000-4000-8000-000000000001';
  const breakfast = trashed(storeDinner('Breakfast', BREAKFAST_ID));
  const REPAYMENT_ID = 'c0000000-0000-4000-8000-000000000006';
  const PAID = 'Casey paid Taylor';
  /** Casey paid Taylor 20.00, as a snapshot holds it. */
  const casey = {
    id: REPAYMENT_ID,
    units: {
      date: '2026-11-17',
      money: {
        amountMinor: 2000,
        currency: 'USD',
        payer: CASEY_ID,
        receiver: TAYLOR_ID,
      },
      trashed: false,
    },
  };

  // The first join already downloaded a snapshot. Wait for a new chunk and let the
  // phone finish reading its trash while the answer is still on its way.
  async function expectDownloading(from: number) {
    await waitFor(() =>
      expect(requestsReceived().slice(from).some(isChunk)).toBe(true),
    );
    await settle();
  }

  // Check while the chunk is in flight and again after the phone processes it,
  // before the transaction can change the trash.
  async function expectUndoUntilImport(
    download: (from: number) => Promise<void>,
    expectPending: () => Promise<void>,
  ) {
    const from = requestsReceived().length;
    const chunk = keepAnswersBack(isChunk);
    let transactions: ReturnType<typeof holdTransactions> | undefined;
    try {
      try {
        await download(from);
        await expectPending();
        transactions = holdTransactions();
      } finally {
        await chunk();
      }
      await settle();
      await expectPending();
    } finally {
      await transactions?.release();
    }
  }

  const expenseTrashOrder = (id: string) =>
    appDatabase().all('SELECT trashOrder FROM expenses WHERE id = ?', [id]);

  async function expectExpenseInTrash(id: string) {
    expect(await expenseTrashOrder(id)).toEqual([
      { trashOrder: expect.any(Number) },
    ]);
  }

  async function expectExpenseUndo(title: 'Lunch' | 'Dinner') {
    expect(noticeShown()).toBe(true);
    expect(undoButton(title)).not.toBeNull();
    await expectExpenseInTrash(title === 'Lunch' ? LUNCH_ID : DINNER_ID);
  }

  async function undoDinner() {
    await expectExpenseUndo('Dinner');
    await expectExpenseInTrash(BREAKFAST_ID);
    await pressUndo('Dinner');
    await expectExpenseInTrash(BREAKFAST_ID);
    expect(await expenseTrashOrder(DINNER_ID)).toEqual([{ trashOrder: null }]);
    expect(noticeShown()).toBe(false);
    await showGroup('Brisbane');
    await waitFor(() =>
      expect(groupCardTitles('Brisbane')).toContain('Dinner'),
    );
  }

  async function expectSyncPending(title: 'repayment' | 'Dinner') {
    if (title === 'repayment') {
      expect(noticeShown()).toBe(true);
      expect(undoButton('repayment')).not.toBeNull();
    } else {
      await expectExpenseUndo('Dinner');
    }
    expect(
      await appDatabase().all(
        'SELECT trashOrder FROM repayments WHERE id = ?',
        [REPAYMENT_ID],
      ),
    ).toEqual([{ trashOrder: expect.any(Number) }]);
  }

  async function syncWithUndoFor(title: 'repayment' | 'Dinner') {
    const expenses = title === 'Dinner' ? [breakfast, dinner] : [];
    await waiting();
    memberApproves({ repayments: [casey], expenses });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    await tapTab('Groups');
    await showGroup('Brisbane');
    await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([PAID]));
    // Another phone moved it to the trash and deleted it for good, and the API has cleared
    // the events of that: it holds a later snapshot, which this phone needs.
    memberUploadsSnapshot(5, {
      expenses,
      tombstones: [`repayment ${REPAYMENT_ID}`],
    });

    // The delete's own sync is told it needs a snapshot and takes this one in.
    const beforeDelete = Date.now();
    await expectUndoUntilImport(
      async (from) => {
        await deleteRepayment('Brisbane', PAID);
        // The notice came up (LEDGER-378.1).
        expect(announcements()).toContain(
          'Repayment deleted from Brisbane. Undo available.',
        );
        await expectDownloading(from);
        if (title === 'Dinner') {
          await expectSyncPending('repayment');
          // Dinner's later move to the trash survives the merge.
          await deleteFromGroup('Brisbane', 'Dinner');
        }
      },
      () => expectSyncPending(title),
    );
    await waitFor(async () =>
      expect(
        await appDatabase().all('SELECT id FROM repayments WHERE id = ?', [
          REPAYMENT_ID,
        ]),
      ).toEqual([]),
    );
    expect(Date.now() - beforeDelete).toBeLessThan(5_000);
  }

  test('[LEDGER-413.2] [SYNC-164.2] takes the Undo notice of a repayment away at once when the snapshot the delete’s sync takes in holds it as deleted for good', async () => {
    await syncWithUndoFor('repayment');
    expect(noticeShown()).toBe(false);
    expect(undoButton('repayment')).toBeNull();
  });

  test('[LEDGER-413.2] keeps Undo for Dinner in Brisbane when the snapshot permanently deletes the repayment, and Undo restores Dinner', async () => {
    await syncWithUndoFor('Dinner');
    await undoDinner();
  });

  async function rejoinWithUndoFor(title: 'Lunch' | 'Dinner') {
    await waiting();
    memberApproves({
      expenses: title === 'Dinner' ? [breakfast, lunch, dinner] : [lunch],
    });
    await comesBack();
    await waitFor(() => expect(hasBrisbane()).toBe(true));
    // With no network, Lunch goes to the trash: the group never hears of it.
    goOffline();
    await tapTab('Groups');
    await showGroup('Brisbane');
    const beforeDelete = Date.now();
    await deleteFromGroup('Brisbane', 'Lunch');
    expect(noticeShown()).toBe(true);
    if (title === 'Dinner') await deleteFromGroup('Brisbane', 'Dinner');
    await goBackFrom('Brisbane');
    goOnline();
    // A member removes the phone, and the phone asks to join again.
    memberRemovesThePhone();
    await act(async () => {
      await makeReadOnlyCopy(appDatabase(), BRISBANE_ID, 'not-a-member');
    });
    await settle();
    await tapTab('Settings');
    await openLink(BRISBANE_LINK);
    await waitFor(() => expect(joinLines()).toContain(JOIN_AS));
    await pressInJoin(SEND);
    await pressAlertButton(SEND);
    await waitFor(() => expect(joinLines()).toContain(WAITING));
    await expectExpenseUndo(title);
    await closeJoin();

    // The new copy brings Lunch back but keeps Breakfast and Dinner in the trash.
    memberApproves({
      expenses:
        title === 'Dinner' ? [breakfast, lunch, trashed(dinner)] : [lunch],
    });
    await expectUndoUntilImport(
      async (from) => {
        await comesBack();
        await expectDownloading(from);
      },
      async () => {
        expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeDefined();
        if (title === 'Dinner') await expectExpenseInTrash(LUNCH_ID);
        await expectExpenseUndo(title);
      },
    );

    await waitFor(async () =>
      expect(await readOnlyCopyOf(appDatabase(), BRISBANE_ID)).toBeUndefined(),
    );
    expect(await expenseTrashOrder(LUNCH_ID)).toEqual([{ trashOrder: null }]);
    expect(Date.now() - beforeDelete).toBeLessThan(5_000);
  }

  test('[LEDGER-413.2] [SHARING-289.6] takes the Undo notice of an expense of a read-only copy away at once when the snapshot that replaces the copy holds it out of the trash', async () => {
    await rejoinWithUndoFor('Lunch');
    expect(noticeShown()).toBe(false);
    expect(undoButton('Lunch')).toBeNull();
  });

  test('[LEDGER-413.2] keeps Undo for Dinner in Brisbane when the replacement copy brings Lunch back out of the trash, and Undo restores Dinner', async () => {
    await rejoinWithUndoFor('Dinner');
    await undoDinner();
  });
});
