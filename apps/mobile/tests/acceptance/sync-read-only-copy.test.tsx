import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { readOnlyCopyOf } from '../../src/sync';
import {
  NO_ARCHIVED,
  READ_ONLY,
  contentButton,
  contentButtons,
  openArchivedGroup,
  openArchivedGroups,
} from './group-archive-app';
import {
  NO_EXPENSES,
  addMember,
  alertsShown,
  barItems,
  dismissLastAlert,
  expectMembers,
  goBackFrom,
  isOpen,
  largeTitle,
  lastAlertButtonStyles,
  lastAlertCancelable,
  longPressLargeTitle,
  openGroup,
  openMembers,
  pressAlertButton,
  screenOf,
  textsOn,
} from './group-details-app';
import { balanceButtons } from './group-balances-app';
import {
  expectForm,
  fillForm,
  formTitle,
  inTreeOrder,
  openEditExpense,
  openNewExpense,
  press,
  restart,
  titleField,
} from './ledger-expense-app';
import {
  card,
  detailLines,
  drawnTexts,
  holdReads,
  linesIn,
  openDetails,
  shownInOrder,
} from './ledger-expense-list-app';
import {
  SHARED_HISTORY,
  addGroupExpense,
  archiveGroup,
  deleteFromGroup,
  editOn,
  groupAddButton,
  groupCard,
  isDisabled,
  isSplitOn,
  listOptions,
  openRow,
  restoreGroup,
  setSplit,
} from './ledger-group-expense-app';
import {
  goOffline,
  goOnline,
  mistakes,
  received,
  removeSecureStoreEntry,
  removeWorld,
  resetWorld,
  secureStoreEntries,
} from './sharing-app';
import { startDecisionApi, syncs } from './sharing-decision-app';
import {
  expectInviteClosed,
  pressInInvite,
  pressInvite,
  shownLink,
} from './sharing-invite-app';
import {
  LAPSED_BANNER,
  NO_MEMBER_BANNER,
  READ_ONLY_COPY,
  TAKEN_OVER_BANNER,
  TRANSFERRED_BANNER,
  neverSent,
  startRemovalApi,
  thisPhoneIsRemoved,
  thisPhoneIsTakenOver,
} from './sharing-removal-app';
import {
  actionLabels,
  deleteByAction,
  expectDeleted,
  expenseScreen,
  noticeShown,
  openDeletedExpense,
  openDeletedExpenses,
  pressAgainBeforeRender,
  pressUndo,
  undoButton,
} from './ledger-trash-app';
import {
  allowWrites,
  failWrites,
  holdWrites,
  settle,
} from './shell-appearance-app';
import { push, tapTab } from './shell-tabs-app';
import {
  ACCOUNTS,
  LATER,
  YOU,
  appDatabase,
  categoriesLines,
  created,
  eachTestGetsAPhone,
  everything,
  expenseTitled,
  groupId,
  lastEventIsOfAnAccount,
  leaveMembers,
  members,
  openGroupCategories,
  receiveEvents,
  relayed,
  showMembers,
  unsent,
} from './sync-app';
import {
  deviceId,
  eventRequests,
  lunchCreated,
  mark,
  otherPhoneUploads,
  otherStamp,
  startEventApi,
  startSynced,
} from './sync-screens-app';
import { HOUR, notAppliedCount, unapplied } from './sync-unapplied-app';

// Runs on iOS. Each test starts the whole app with Taylor saved as your name and Brisbane's
// members Taylor, Casey and Blake, a shared ledger that syncs (sync-screens-app). Then the
// phone loses its access: the API stops counting it among Brisbane's member devices, or
// its seed is gone. The tests look at what is left on the phone: a read-only copy
// (ADR-0041).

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

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('sync-read-only-copy-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  startRemovalApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const GROUPS = { Brisbane: ['Casey', 'Blake'], Tokyo: [] };
const NO_CHANGE =
  "This group is a read-only copy. Its expenses can't be changed.";
const HISTORY_OF_A_COPY =
  'Payments and shares are preserved as read-only history.';
const CATEGORIES_OF_A_COPY = 'Read-only copy. Categories are read-only.';
const DELETE_COPY = 'Delete Copy';
const DELETE_THIS_COPY = 'Delete This Copy?';
const deleteMessage = (unsentChanges = 0) =>
  unsentChanges === 0
    ? "This copy and its expenses will be deleted from this phone. This can't be undone."
    : `This copy and its expenses will be deleted from this phone, including ${
        unsentChanges === 1
          ? '1 change that was'
          : `${unsentChanges} changes that were`
      } never sent to the group. This can't be undone.`;
const DELETE_FAILED = [
  'Unable to Delete Copy',
  'The copy could not be deleted. Please try again.',
];

/** The lines of a group's card on the Groups root. */
const cardLines = (group: string) =>
  linesIn(screen.getByRole('button', { name: `Open ${group}` }));

/** What the sync capability says of the group: a read-only copy, or nothing. */
const copyOf = async (group: string) =>
  readOnlyCopyOf(appDatabase(), await groupId(group));

/** The requests the event API got for the group since `from`. */
const requestsFor = (group: string, from: number) =>
  eventRequests(from).filter((line) => line.includes(group));

/** The phone has Lunch, which another phone added to Brisbane: you owe half of it. */
async function withLunch() {
  const brisbane = await groupId('Brisbane');
  otherPhoneUploads(brisbane, await lunchCreated());
  await syncs();
  return brisbane;
}

/**
 * The phone's own tables hold By amount for Lunch, each sharer's share as their amount,
 * while its money carries no split: a way never sent (SYNC-437.3), as the app that did not
 * sync splits left it. Lunch has no pending event.
 */
async function lunchWayOnlyHere(lunch?: { id: string; shares: Share[] }) {
  const { id, shares } = lunch ?? (await expenseTitled('Lunch'));
  const database = appDatabase();
  await database.run(
    "INSERT INTO expense_splits_by_amount (expenseId, leftOver, way) VALUES (?, 'equally', 'amount')",
    [id],
  );
  for (const share of shares)
    await database.run(
      'INSERT INTO expense_split_amounts (expenseId, participant, amountMinor) VALUES (?, ?, ?)',
      [id, share.participant, share.amountMinor],
    );
}

type Share = { participant: string; amountMinor: number };

/**
 * Brisbane, before the phone loses its access, has three things the count of changes never
 * sent could take in: one pending event, as the phone added Dana while offline; Lunch, in the
 * trash, with a way never sent (lunchWayOnlyHere), its move to the trash sent; and Snacks,
 * which you added By percentage and the phone sent with its way. Two were never sent.
 */
async function twoUnsentAndOneSent() {
  await startSynced(GROUPS);
  await withLunch();
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Snacks',
    payer: YOU,
    sharers: [YOU, 'Casey'],
    percentages: ['70', '30'],
  });
  await syncs();
  const snacks = await expenseTitled('Snacks');
  expect(
    await appDatabase().all(
      'SELECT way FROM expense_splits WHERE expenseId = ?',
      [snacks.id],
    ),
  ).toEqual([{ way: 'percentage' }]);
  expect(await unsent()).toEqual([]);
  const lunch = await expenseTitled('Lunch');
  await tapTab('Groups');
  await openGroup('Brisbane');
  await deleteFromGroup('Brisbane', 'Lunch');
  await syncs();
  await goBackFrom('Brisbane');
  await lunchWayOnlyHere(lunch);
  goOffline();
  await showMembers('Brisbane');
  await addMember('Dana');
  await leaveMembers('Brisbane');
  goOnline();
  expect(await unsent()).toHaveLength(1);
}

/** While the phone was a member, it uploaded a change that no phone applied: its stamp is an hour ahead of when the API got it (SYNC-350.2). */
async function aChangeWasNotApplied(brisbane: string) {
  const device = await deviceId();
  await receiveEvents(
    brisbane,
    relayed(
      created(
        'invite',
        'A'.repeat(22),
        { ms: LATER + HOUR, counter: 0, device },
        {
          link: { secret: 'A'.repeat(43), expiresAtMs: LATER + 7 * 24 * HOUR },
        },
      ),
      { device, receivedAtMs: LATER },
    ),
  );
  expect(await unapplied()).toHaveLength(1);
}

/** Brisbane is a read-only copy because the phone was removed, and its screen is open on the Groups tab. */
async function copyIsOpen(group = 'Brisbane') {
  await thisPhoneIsRemoved(group);
  await tapTab('Groups');
  await openGroup(group);
  await waitFor(() => expect(textsOn(group)).toContain(NO_MEMBER_BANNER));
}

async function pressDeleteCopy(group = 'Brisbane') {
  await fireEvent.press(contentButton(group, DELETE_COPY));
  await settle();
}

/** Presses Delete Copy and then Delete in the alert that asks. */
async function deleteCopy(group = 'Brisbane') {
  const shown = alertsShown().length;
  await pressDeleteCopy(group);
  expect(alertsShown().slice(shown)).toHaveLength(1);
  await pressAlertButton('Delete');
}

/** The names of the group cards on the Groups root. */
const groupCards = () =>
  screen
    .getAllByRole('button')
    .map((button) => button.props.accessibilityLabel as string)
    .filter((name) => /^Open /.test(name ?? ''));

const secondsPass = (seconds: number) =>
  act(async () => {
    await jest.advanceTimersByTimeAsync(seconds * 1_000);
  });

describe('SYNC-300.1', () => {
  test('[SYNC-300.1] makes a shared ledger a read-only copy once the API refuses its sync because the phone is no member', async () => {
    await startSynced(GROUPS);
    expect(await copyOf('Brisbane')).toBeUndefined();

    await thisPhoneIsRemoved();

    expect(await copyOf('Brisbane')).toEqual({
      reason: 'not-a-member',
      unsent: 0,
    });
  });

  test('[SYNC-300.1] leaves a ledger as it is when a sync of it gets no answer', async () => {
    await startSynced(GROUPS);
    goOffline();

    await syncs();
    goOnline();

    expect(await copyOf('Brisbane')).toBeUndefined();
    await showMembers('Brisbane');
    await expectMembers([YOU, 'Casey', 'Blake', 'Add Member']);
  });

  test('[SYNC-300.1] leaves every other shared ledger syncing', async () => {
    await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    const tokyo = await groupId('Tokyo');

    await thisPhoneIsRemoved('Brisbane');
    const from = mark();
    await syncs();

    expect(await copyOf('Tokyo')).toBeUndefined();
    expect(requestsFor(tokyo, from).length).toBeGreaterThan(0);
  });
});

describe('SYNC-301.1', () => {
  test('[SYNC-301.1] makes every shared ledger a read-only copy on a phone whose seed is gone, with no request sent', async () => {
    await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    const seed = secureStoreEntries().find(
      ({ key }) => !key.startsWith('group-key.'),
    )!;
    removeSecureStoreEntry(seed.key);
    const from = mark();

    await syncs();

    expect(await copyOf('Brisbane')).toMatchObject({ reason: 'lapsed' });
    expect(await copyOf('Tokyo')).toMatchObject({ reason: 'lapsed' });
    expect(eventRequests(from)).toEqual([]);
    await tapTab('Groups');
    await openGroup('Brisbane');
    await waitFor(() => expect(textsOn('Brisbane')).toContain(LAPSED_BANNER));
  });
});

describe('SYNC-302.1', () => {
  test('[SYNC-302.1] sends no more requests for a read-only copy, when the app opens or its screens do', async () => {
    await startSynced(GROUPS);
    const brisbane = await groupId('Brisbane');
    await thisPhoneIsRemoved();
    const from = mark();

    await syncs();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await openMembers('Brisbane');
    await secondsPass(5);

    expect(requestsFor(brisbane, from)).toEqual([]);
  });

  test('[SYNC-302.1] keeps the events the phone never uploaded, and uploads none of them', async () => {
    await startSynced(GROUPS);
    goOffline();
    await showMembers('Brisbane');
    await addMember('Dana');
    await addMember('Evan');
    await leaveMembers('Brisbane');
    const waiting = await unsent();
    expect(waiting).toHaveLength(2);
    goOnline();

    await thisPhoneIsRemoved();

    expect(await copyOf('Brisbane')).toEqual({
      reason: 'not-a-member',
      unsent: 2,
    });
    expect(await unsent()).toEqual(waiting);
  });

  test('[SYNC-302.1] deletes the keys of a group that became a read-only copy, and no other entry', async () => {
    await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    const brisbane = await groupId('Brisbane');
    const before = secureStoreEntries().map(({ key }) => key);
    expect(before).toContain(`group-key.${brisbane}.1`);

    await thisPhoneIsRemoved('Brisbane');

    expect(
      secureStoreEntries()
        .map(({ key }) => key)
        .sort(),
    ).toEqual(before.filter((key) => key !== `group-key.${brisbane}.1`).sort());
  });
});

describe('GROUPS-153.1', () => {
  test('[GROUPS-153.1] [GROUPS-72.4] keeps the card of a read-only copy where it was, and says Read-only copy in place of its members', async () => {
    await startSynced(GROUPS);
    await tapTab('Groups');
    expect(cardLines('Brisbane')).toContain('3 members');

    await thisPhoneIsRemoved();
    await tapTab('Groups');

    await waitFor(() =>
      expect(cardLines('Brisbane')).toContain(READ_ONLY_COPY),
    );
    expect(cardLines('Brisbane')).not.toContain('3 members');
    expect(cardLines('Tokyo')).toContain('1 member');
    expect(
      screen
        .getAllByRole('button')
        .map((button) => button.props.accessibilityLabel as string)
        .filter((name) => /^Open /.test(name ?? '')),
    ).toEqual(['Open Brisbane', 'Open Tokyo']);
  });

  test('[GROUPS-153.1] stays a read-only copy through being archived and restored', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();

    await archiveGroup('Brisbane');
    await restoreGroup('Brisbane');
    await tapTab('Groups');

    await waitFor(() =>
      expect(cardLines('Brisbane')).toContain(READ_ONLY_COPY),
    );
    await openGroup('Brisbane');
    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
  });
});

describe('GROUPS-155.7', () => {
  test('[GROUPS-155.7] says under the title why the group is a read-only copy, with no Restore Group', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await tapTab('Groups');

    await openGroup('Brisbane');

    await waitFor(() =>
      expect(textsOn('Brisbane')).toEqual([
        NO_MEMBER_BANNER,
        DELETE_COPY,
        NO_EXPENSES,
      ]),
    );
    expect(textsOn('Brisbane')).not.toContain(READ_ONLY);
  });

  test('[GROUPS-155.7] [GROUPS-177.2] says why a copy with an expense is read-only under your net balance, above its cards', async () => {
    await startSynced(GROUPS);
    await withLunch();

    await copyIsOpen();

    const [period] = drawnTexts(screenOf('Brisbane'), 'Group Total');
    const [banner] = drawnTexts(screenOf('Brisbane'), NO_MEMBER_BANNER);
    expect(
      inTreeOrder(
        largeTitle('Brisbane')!,
        period,
        balanceButtons('Brisbane')[0],
        banner,
        contentButton('Brisbane', DELETE_COPY),
        groupCard('Brisbane', 'Lunch'),
      ),
    ).toBe(true);
  });

  test('[GROUPS-155.7] [SYNC-330.2] says that another phone took the place of this one, when the API said so as it refused the phone', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsTakenOver();
    await tapTab('Groups');

    await openGroup('Brisbane');

    await waitFor(() =>
      expect(textsOn('Brisbane')).toEqual([
        TAKEN_OVER_BANNER,
        DELETE_COPY,
        NO_EXPENSES,
      ]),
    );
    expect(textsOn('Brisbane')).not.toContain(NO_MEMBER_BANNER);
  });

  test('[GROUPS-155.7] [SYNC-330.2] says that you moved the group to another phone, above the change that was never sent, when the API said so as it refused the phone', async () => {
    await startSynced(GROUPS);
    goOffline();
    await showMembers('Brisbane');
    await addMember('Dana');
    await leaveMembers('Brisbane');
    goOnline();
    await thisPhoneIsTakenOver('Brisbane', 'transfer');
    await tapTab('Groups');

    await openGroup('Brisbane');

    await waitFor(() =>
      expect(textsOn('Brisbane')).toEqual([
        TRANSFERRED_BANNER,
        neverSent(1),
        DELETE_COPY,
        NO_EXPENSES,
      ]),
    );
    expect(await copyOf('Brisbane')).toMatchObject({
      reason: 'not-a-member',
      transferred: true,
    });
    expect((await copyOf('Brisbane'))?.takenOver ?? false).toBe(false);
  });

  test('[GROUPS-155.7] [SYNC-330.2] keeps the banner of a removed phone when the header says anything else, and still says after a restart which phone was taken over and which was moved', async () => {
    const groups = { ...GROUPS, Osaka: [] };
    let app = await startSynced(groups, ['Brisbane', 'Tokyo', 'Osaka']);
    await thisPhoneIsTakenOver('Brisbane', 'other');
    await thisPhoneIsTakenOver('Tokyo');
    await thisPhoneIsTakenOver('Osaka', 'transfer');
    await tapTab('Groups');

    await openGroup('Brisbane');
    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
    expect(textsOn('Brisbane')).not.toContain(TAKEN_OVER_BANNER);
    expect(textsOn('Brisbane')).not.toContain(TRANSFERRED_BANNER);

    app = await restart(app);
    expect(app).toBeDefined();
    await tapTab('Groups');
    await openGroup('Tokyo');
    await waitFor(() => expect(textsOn('Tokyo')).toContain(TAKEN_OVER_BANNER));
    expect(textsOn('Tokyo')).not.toContain(TRANSFERRED_BANNER);
    await goBackFrom('Tokyo');
    await openGroup('Osaka');
    await waitFor(() => expect(textsOn('Osaka')).toContain(TRANSFERRED_BANNER));
    expect(textsOn('Osaka')).not.toContain(TAKEN_OVER_BANNER);
  });

  test('[GROUPS-155.7] shows no button for the changes that were not applied, which the copy keeps', async () => {
    await startSynced(GROUPS);
    await aChangeWasNotApplied(await groupId('Brisbane'));
    await tapTab('Groups');
    await openGroup('Brisbane');
    await waitFor(() =>
      expect(notAppliedCount('Brisbane')).toBe("1 change wasn't applied"),
    );
    await goBackFrom('Brisbane');

    await copyIsOpen();

    expect(textsOn('Brisbane')).toEqual([
      NO_MEMBER_BANNER,
      DELETE_COPY,
      NO_EXPENSES,
    ]);
    expect(notAppliedCount('Brisbane')).toBeUndefined();
    expect(await unapplied()).toHaveLength(1);
  });

  test.each([
    [1, ['Dana']],
    [3, ['Dana', 'Evan', 'Finn']],
  ])(
    '[GROUPS-155.7] says how many changes were never sent: %s',
    async (count, added) => {
      await startSynced(GROUPS);
      goOffline();
      await showMembers('Brisbane');
      for (const name of added) await addMember(name);
      await leaveMembers('Brisbane');
      goOnline();
      await thisPhoneIsRemoved();
      await tapTab('Groups');

      await openGroup('Brisbane');

      await waitFor(() =>
        expect(textsOn('Brisbane')).toEqual([
          NO_MEMBER_BANNER,
          neverSent(count),
          DELETE_COPY,
          NO_EXPENSES,
        ]),
      );
    },
  );

  test.each(
    Object.entries(ACCOUNTS).flatMap(([of, account]) => [
      { of, account, name: 'when nothing else waits', others: [], count: 0 },
      {
        of,
        account,
        name: 'beside a member who was added',
        others: ['Dana'],
        count: 1,
      },
    ]),
  )(
    '[GROUPS-155.7] [GROUPS-157.2] does not count the event of $of among the changes never sent, $name',
    async ({ account, others, count }) => {
      await startSynced(GROUPS);
      goOffline();
      await showMembers('Brisbane');
      for (const name of [...others, 'Evan']) await addMember(name);
      await leaveMembers('Brisbane');
      await lastEventIsOfAnAccount(account);
      goOnline();

      await copyIsOpen();

      await waitFor(() =>
        expect(textsOn('Brisbane')).toEqual([
          NO_MEMBER_BANNER,
          ...(count > 0 ? [neverSent(count)] : []),
          DELETE_COPY,
          NO_EXPENSES,
        ]),
      );
      const shown = alertsShown().length;
      await pressDeleteCopy();
      expect(alertsShown().slice(shown)).toEqual([
        [DELETE_THIS_COPY, deleteMessage(count)],
      ]);
    },
  );

  test('[GROUPS-155.7] [SYNC-437.3] counts an expense whose way was never sent among the changes never sent', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await lunchWayOnlyHere();
    expect(await unsent()).toEqual([]);

    await copyIsOpen();

    // The banner comes under your net balance when the copy has an expense (GROUPS-177.2).
    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
    const texts = textsOn('Brisbane');
    const banner = texts.indexOf(NO_MEMBER_BANNER);
    expect(texts.slice(banner, banner + 3)).toEqual([
      NO_MEMBER_BANNER,
      neverSent(1),
      DELETE_COPY,
    ]);
  });

  test('[GROUPS-155.7] [SYNC-437.3] adds the pending events and the expenses whose way was never sent, those in the trash too, and leaves out a way already sent', async () => {
    await twoUnsentAndOneSent();

    await copyIsOpen();

    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
    const texts = textsOn('Brisbane');
    const banner = texts.indexOf(NO_MEMBER_BANNER);
    expect(texts.slice(banner, banner + 3)).toEqual([
      NO_MEMBER_BANNER,
      neverSent(2),
      DELETE_COPY,
    ]);
  });

  test('[GROUPS-155.7] [SYNC-437.3] does not count an expense split Equally that was sent, whose money carries no split', async () => {
    await startSynced(GROUPS);
    await addGroupExpense({
      group: 'Brisbane',
      title: 'Dinner',
      payer: YOU,
      sharers: [YOU, 'Casey'],
    });
    await syncs();
    const { id } = await expenseTitled('Dinner');
    expect(
      await appDatabase().all(
        'SELECT way FROM expense_splits WHERE expenseId = ?',
        [id],
      ),
    ).toEqual([{ way: 'equally' }]);
    expect(await unsent()).toEqual([]);

    await copyIsOpen();

    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
    const texts = textsOn('Brisbane');
    const banner = texts.indexOf(NO_MEMBER_BANNER);
    expect(texts.slice(banner, banner + 2)).toEqual([
      NO_MEMBER_BANNER,
      DELETE_COPY,
    ]);
  });

  test('[GROUPS-155.7] shows the banner of the copy, not the notice of an archived group, on an archived read-only copy', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');

    await openArchivedGroups();
    await openArchivedGroup('Brisbane');

    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );
    expect(textsOn('Brisbane')).not.toContain(READ_ONLY);
    expect(textsOn('Brisbane')).not.toContain('Restore Group');
  });
});

describe('SYNC-330.2', () => {
  test('[SYNC-330.2] records with the copy that a transfer moved the phone’s place, through two restarts, and asks the API nothing more about it', async () => {
    let app = await startSynced(GROUPS);
    const brisbane = await groupId('Brisbane');
    const from = mark();

    await thisPhoneIsTakenOver('Brisbane', 'transfer');

    expect(requestsFor(brisbane, from)).toEqual([
      `GET /groups/${brisbane}/events?after=0`,
    ]);
    expect(await copyOf('Brisbane')).toMatchObject({
      reason: 'not-a-member',
      transferred: true,
    });
    expect((await copyOf('Brisbane'))?.takenOver ?? false).toBe(false);
    const later = mark();
    app = await restart(app);
    app = await restart(app);
    expect(app).toBeDefined();
    await settle();
    expect(requestsFor(brisbane, later)).toEqual([]);
    expect(await copyOf('Brisbane')).toMatchObject({ transferred: true });
  });
});

describe('GROUPS-156.2', () => {
  test('[GROUPS-156.2] offers only Members, Categories and Deleted Expenses in Group actions, no Add expense and no renaming', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await tapTab('Groups');

    await openGroup('Brisbane');

    await waitFor(() =>
      expect(barItems('Brisbane').right).toContainEqual({
        menu: 'Group actions',
        icon: 'ellipsis.circle',
        items: ['Members', 'Categories', 'Deleted Expenses'],
      }),
    );
    expect(groupAddButton('Brisbane')).toBeUndefined();
    await longPressLargeTitle('Brisbane');
    expect(isOpen('Rename Group')).toBe(false);
  });

  test('[GROUPS-156.2] lists the members of a read-only copy, none of them a button, with no Invite with Link and no Add Member', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await tapTab('Groups');
    await openGroup('Brisbane');

    await openMembers('Brisbane');

    await waitFor(() =>
      expect(textsOn('Members')).toEqual(['Taylor (You)', 'Casey', 'Blake']),
    );
    expect(contentButtons('Members')).toEqual([]);
  });
});

describe('SYNC-376.1', () => {
  const CODE = 'AAECAwQFBgcICQoLDA0ODw';
  const SECRET = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
  const revokes = () =>
    received().filter(
      ({ method, path }) => method === 'DELETE' && path.includes('/invites/'),
    );

  /** Brisbane holds an invite another phone created, and its Invite shows it over Members. */
  async function inviteOpen() {
    await startSynced(GROUPS);
    const brisbane = await groupId('Brisbane');
    otherPhoneUploads(
      brisbane,
      created('invite', CODE, otherStamp(LATER + 1_000), {
        link: { secret: SECRET, expiresAtMs: Date.now() + 7 * 24 * HOUR },
      }),
    );
    await syncs();
    await showMembers('Brisbane');
    await pressInvite();
    expect(shownLink()).toContain(`/i/${CODE}#`);
  }

  test.each<[string, () => Promise<void>]>([
    ['the API says the phone is no member', () => thisPhoneIsRemoved()],
    [
      'another phone took over its place',
      () => thisPhoneIsTakenOver('Brisbane'),
    ],
  ])(
    '[SYNC-376.1] closes Invite, with no alert and no request, when a sync makes the ledger a read-only copy while it is open: %s',
    async (_, becomesACopy) => {
      await inviteOpen();
      const shown = alertsShown().length;

      await becomesACopy();

      await expectInviteClosed();
      expect(isOpen('Members')).toBe(true);
      await waitFor(() => expect(contentButtons('Members')).toEqual([]));
      expect(alertsShown()).toHaveLength(shown);
      expect(revokes()).toEqual([]);
    },
  );

  test('[SYNC-376.1] sends no revocation and says nothing when Revoke is pressed in a Revoke Link? shown before the ledger became a read-only copy', async () => {
    await inviteOpen();
    await pressInInvite('Revoke Link');
    expect(alertsShown().at(-1)?.[0]).toBe('Revoke Link?');
    const shown = alertsShown().length;
    const events = (await unsent()).length;

    await thisPhoneIsRemoved();
    expect(alertsShown()).toHaveLength(shown);
    await pressAlertButton('Revoke');
    await settle();
    await secondsPass(70);

    expect(revokes()).toEqual([]);
    expect(alertsShown()).toHaveLength(shown);
    expect(await unsent()).toHaveLength(events);
  });
});

describe('GROUPS-157.2', () => {
  test('[GROUPS-157.2] asks before it deletes a read-only copy, and changes nothing until then', async () => {
    await startSynced(GROUPS);
    await copyIsOpen();
    const before = everything();
    const shown = alertsShown().length;

    await pressDeleteCopy();

    expect(alertsShown().slice(shown)).toEqual([
      [DELETE_THIS_COPY, deleteMessage()],
    ]);
    expect(lastAlertButtonStyles()).toEqual([
      ['Cancel', 'cancel'],
      ['Delete', 'destructive'],
    ]);
    expect(everything()).toEqual(before);
  });

  test.each([
    [1, ['Dana']],
    [3, ['Dana', 'Evan', 'Finn']],
  ])(
    '[GROUPS-157.2] says in the alert how many changes were never sent: %s',
    async (count, added) => {
      await startSynced(GROUPS);
      goOffline();
      await showMembers('Brisbane');
      for (const name of added) await addMember(name);
      await leaveMembers('Brisbane');
      goOnline();
      await copyIsOpen();
      const shown = alertsShown().length;

      await pressDeleteCopy();

      expect(alertsShown().slice(shown)).toEqual([
        [DELETE_THIS_COPY, deleteMessage(count)],
      ]);
    },
  );

  test('[GROUPS-157.2] [SYNC-437.3] counts an expense whose way was never sent among the changes the alert says were never sent', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await lunchWayOnlyHere();
    await copyIsOpen();
    const shown = alertsShown().length;

    await pressDeleteCopy();

    expect(alertsShown().slice(shown)).toEqual([
      [DELETE_THIS_COPY, deleteMessage(1)],
    ]);
  });

  test('[GROUPS-157.2] [SYNC-437.3] adds in the alert the pending events and the expenses whose way was never sent, those in the trash too, and leaves out a way already sent', async () => {
    await twoUnsentAndOneSent();
    await copyIsOpen();
    const shown = alertsShown().length;

    await pressDeleteCopy();

    expect(alertsShown().slice(shown)).toEqual([
      [DELETE_THIS_COPY, deleteMessage(2)],
    ]);
  });

  test('[GROUPS-157.2] keeps the copy, and everything the phone holds, when Cancel is pressed', async () => {
    await startSynced(GROUPS);
    await copyIsOpen();
    const before = everything();
    await pressDeleteCopy();

    await pressAlertButton('Cancel');

    expect(textsOn('Brisbane')).toEqual([
      NO_MEMBER_BANNER,
      DELETE_COPY,
      NO_EXPENSES,
    ]);
    expect(await copyOf('Brisbane')).toMatchObject({ reason: 'not-a-member' });
    expect(everything()).toEqual(before);
  });

  test('[GROUPS-157.2] has Delete Copy on an archived read-only copy too', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');

    await openArchivedGroups();
    await openArchivedGroup('Brisbane');

    await waitFor(() =>
      expect(textsOn('Brisbane')).toEqual([
        NO_MEMBER_BANNER,
        DELETE_COPY,
        NO_EXPENSES,
      ]),
    );
  });

  test('[GROUPS-157.2] has no Delete Copy on a group that is no read-only copy', async () => {
    await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    await copyIsOpen('Brisbane');
    expect(textsOn('Brisbane')).toContain(DELETE_COPY);
    await goBackFrom('Brisbane');

    await openGroup('Tokyo');

    expect(textsOn('Tokyo')).not.toContain(DELETE_COPY);
  });

  test('[GROUPS-157.2] has no Delete Copy on an archived group that is no read-only copy', async () => {
    await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');
    await archiveGroup('Tokyo');
    await openArchivedGroups();
    await openArchivedGroup('Brisbane');
    await waitFor(() => expect(textsOn('Brisbane')).toContain(DELETE_COPY));
    await goBackFrom('Brisbane');

    await openArchivedGroup('Tokyo');

    await waitFor(() => expect(textsOn('Tokyo')).toContain(NO_EXPENSES));
    expect(textsOn('Tokyo')).not.toContain(DELETE_COPY);
  });

  test('[GROUPS-157.2] keeps the copy, and everything the phone holds, when Back or a tap outside closes the alert on Android', async () => {
    await startSynced(GROUPS);
    await copyIsOpen();
    const before = everything();
    await pressDeleteCopy();
    expect(alertsShown().at(-1)?.[0]).toBe(DELETE_THIS_COPY);

    expect(lastAlertCancelable()).toBe(true);
    await dismissLastAlert();

    expect(textsOn('Brisbane')).toEqual([
      NO_MEMBER_BANNER,
      DELETE_COPY,
      NO_EXPENSES,
    ]);
    expect(await copyOf('Brisbane')).toMatchObject({ reason: 'not-a-member' });
    expect(everything()).toEqual(before);
  });
});

describe('GROUPS-158.2', () => {
  test('[GROUPS-158.2] deletes the copy and everything the phone holds for it, with no request, and goes back to the Groups root', async () => {
    await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    const brisbane = await withLunch();
    const ids = await members('Brisbane');
    const lunch = await expenseTitled('Lunch');
    await aChangeWasNotApplied(brisbane);
    await copyIsOpen();
    const before = everything();
    const from = mark();

    await deleteCopy();

    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    expect(groupCards()).toEqual(['Open Tokyo']);
    expect(await unapplied()).toEqual([]);
    const after = everything();
    const held = JSON.stringify(after);
    for (const id of [brisbane, lunch.id, ...Object.values(ids)]) {
      expect(held).not.toContain(id);
    }
    expect(after.sync_clock).toEqual(before.sync_clock);
    expect(after.groups).toEqual(
      before.groups.filter((row) => !row.includes(brisbane)),
    );
    expect(after.local_identity).toEqual(before.local_identity);
    expect(requestsFor(brisbane, from)).toEqual([]);
    await tapTab('Expenses');
    expect(screen.queryByText('Lunch')).toBeNull();
  });

  test('[GROUPS-158.2] deletes the changes that were never sent with the copy', async () => {
    await startSynced(GROUPS);
    goOffline();
    await showMembers('Brisbane');
    await addMember('Dana');
    await addMember('Evan');
    await leaveMembers('Brisbane');
    goOnline();
    await copyIsOpen();
    expect(await unsent()).toHaveLength(2);

    await deleteCopy();

    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    expect(await unsent()).toEqual([]);
  });

  test("[GROUPS-158.2] deletes the copy's expenses in the Trash", async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    await syncs();
    await goBackFrom('Brisbane');
    await copyIsOpen();

    await deleteCopy();

    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    expect(everything().expenses).toEqual([]);
  });

  test('[GROUPS-158.2] goes back to Archived Groups after deleting an archived copy', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');
    await openArchivedGroups();
    await openArchivedGroup('Brisbane');
    await waitFor(() =>
      expect(textsOn('Brisbane')).toContain(NO_MEMBER_BANNER),
    );

    await deleteCopy();

    await waitFor(() =>
      expect(textsOn('Archived Groups')).toEqual([NO_ARCHIVED]),
    );
  });

  test('[GROUPS-158.2] has no copy, and asks the API nothing about it, after a restart', async () => {
    const app = await startSynced(GROUPS, ['Brisbane', 'Tokyo']);
    const brisbane = await groupId('Brisbane');
    await copyIsOpen();
    await deleteCopy();
    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    const from = mark();

    await restart(app);
    await tapTab('Groups');

    expect(groupCards()).toEqual(['Open Tokyo']);
    expect(requestsFor(brisbane, from)).toEqual([]);
  });

  test("[GROUPS-158.2] shows an open detail of the copy's expense as not found once the copy is deleted", async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Expenses');
    await openDetails('Lunch');
    await copyIsOpen();

    await deleteCopy();
    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    await tapTab('Expenses');

    await waitFor(() => expect(detailLines()).toEqual(['Expense not found.']));
  });
});

describe('GROUPS-159.1', () => {
  test('[GROUPS-159.1] says the copy could not be deleted, and keeps it, when the write fails', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await copyIsOpen();
    const before = everything();
    failWrites();
    const shown = alertsShown().length;

    await deleteCopy();

    expect(alertsShown().slice(shown + 1)).toEqual([DELETE_FAILED]);
    expect(textsOn('Brisbane')).toEqual(
      expect.arrayContaining([NO_MEMBER_BANNER, DELETE_COPY]),
    );
    expect(isDisabled(contentButton('Brisbane', DELETE_COPY))).toBe(false);
    expect(everything()).toEqual(before);
  });

  test('[GROUPS-159.1] deletes the copy when Delete is pressed again after writes recover', async () => {
    await startSynced(GROUPS);
    await copyIsOpen();
    failWrites();
    await deleteCopy();
    allowWrites();

    await deleteCopy();

    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    expect(groupCards()).toEqual(['Open Tokyo']);
  });

  test('[GROUPS-159.1] disables Delete Copy while the copy is being deleted', async () => {
    await startSynced(GROUPS);
    await copyIsOpen();
    const writes = holdWrites();

    await deleteCopy();

    expect(isDisabled(contentButton('Brisbane', DELETE_COPY))).toBe(true);
    await writes.release();
    await settle();
    await waitFor(() => expect(isOpen('Brisbane')).toBe(false));
    expect(alertsShown().at(-1)).toEqual([DELETE_THIS_COPY, deleteMessage()]);
  });
});

describe('LEDGER-220.1', () => {
  test('[LEDGER-220.1] shows an expense of a read-only copy as shared history, with its status and no Edit', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await thisPhoneIsRemoved();
    await tapTab('Expenses');

    await openDetails('Lunch');

    const expected = [
      'Lunch',
      SHARED_HISTORY,
      HISTORY_OF_A_COPY,
      'Group',
      'Brisbane',
      'Status',
      READ_ONLY_COPY,
    ];
    await waitFor(() =>
      expect(shownInOrder(detailLines(), expected)).toEqual(expected),
    );
    expect(editOn('Expenses')?.disabled).toBe(true);
  });

  test('[LEDGER-220.1] shows an expense of an archived read-only copy as that of a copy, and does not say to restore the group', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');
    await tapTab('Expenses');

    await openDetails('Lunch');

    const expected = [
      'Lunch',
      SHARED_HISTORY,
      HISTORY_OF_A_COPY,
      'Group',
      'Brisbane',
      'Status',
      READ_ONLY_COPY,
    ];
    await waitFor(() =>
      expect(shownInOrder(detailLines(), expected)).toEqual(expected),
    );
    expect(detailLines().join('\n')).not.toContain('Restore this group');
    expect(detailLines()).not.toContain('Archived');
    expect(editOn('Expenses')?.disabled).toBe(true);
  });

  test('[LEDGER-220.1] keeps the card of an expense of a read-only copy on the expense list and on the group, with no Delete expense action', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Expenses');
    await waitFor(() =>
      expect(actionLabels(card('Lunch'))).toContain('Delete expense'),
    );

    await thisPhoneIsRemoved();

    await waitFor(() =>
      expect(actionLabels(card('Lunch'))).not.toContain('Delete expense'),
    );
    await tapTab('Groups');
    await openGroup('Brisbane');
    await waitFor(() => expect(textsOn('Brisbane')).toContain('Lunch'));
    expect(actionLabels(groupCard('Brisbane', 'Lunch'))).not.toContain(
      'Delete expense',
    );
  });
});

describe('LEDGER-221.1', () => {
  test('[LEDGER-221.1] refuses to save when the group became a read-only copy while Edit Expense was open', async () => {
    await startSynced(GROUPS);
    await withLunch();
    const lunch = await expenseTitled('Lunch');
    await openEditExpense(lunch.id);
    await thisPhoneIsRemoved();
    expect(await copyOf('Brisbane')).toBeDefined();
    const before = alertsShown().length;
    await fillForm({ title: 'Supper' });

    await press('Save');

    expect(alertsShown().slice(before)).toEqual([
      ['Read-only Copy', NO_CHANGE],
    ]);
    expect(formTitle()).toBe('Edit Expense');
    expect(titleField().props.value).toBe('Supper');
    expect(await expenseTitled('Lunch')).toEqual(lunch);
    expect(await unsent()).toEqual([]);
  });

  test('[LEDGER-221.1] says that it is a read-only copy, not that the group is archived, when the copy is archived too', async () => {
    await startSynced(GROUPS);
    await withLunch();
    const lunch = await expenseTitled('Lunch');
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');
    const before = alertsShown().length;
    await openEditExpense(lunch.id);
    await fillForm({ title: 'Supper' });

    await press('Save');

    expect(alertsShown().slice(before)).toEqual([
      ['Read-only Copy', NO_CHANGE],
    ]);
    expect(formTitle()).toBe('Edit Expense');
    expect(await expenseTitled('Lunch')).toEqual(lunch);
  });

  test('[LEDGER-221.1] refuses to save an expense of a read-only copy, and keeps the form open', async () => {
    await startSynced(GROUPS);
    await withLunch();
    const lunch = await expenseTitled('Lunch');
    await thisPhoneIsRemoved();
    const before = alertsShown().length;
    await openEditExpense(lunch.id);
    await fillForm({ title: 'Supper' });

    await press('Save');

    expect(alertsShown().slice(before)).toEqual([
      ['Read-only Copy', NO_CHANGE],
    ]);
    expect(formTitle()).toBe('Edit Expense');
    expect(titleField().props.value).toBe('Supper');
    expect((await expenseTitled('Lunch')).id).toBe(lunch.id);
    expect(await unsent()).toEqual([]);
  });
});

describe('LEDGER-222.2', () => {
  test('[LEDGER-222.2] leaves a read-only copy out of Select Group', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await tapTab('Expenses');
    await openNewExpense();
    await setSplit(true);

    await openRow('Group');

    expect(listOptions('Select Group')).toEqual([['Tokyo', false]]);
  });

  test('[LEDGER-222.2] opens New Expense as usual, with no group chosen, for the URL of a read-only copy', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await tapTab('Expenses');

    await push(`/expenses/new?groupId=${await groupId('Brisbane')}`);
    await expectForm('New Expense');

    expect(isSplitOn()).toBe(false);
    await setSplit(true);
    expect(listOptions('Select Group')).toEqual([['Tokyo', false]]);
  });

  test('[LEDGER-222.2] [GROUPS-174.2] cannot restore a trashed expense of a read-only copy, which its Deleted Expenses still lists', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    // The move to the trash is uploaded before the phone loses its access.
    await syncs();
    await thisPhoneIsRemoved();

    await openDeletedExpenses('Brisbane');
    await expectDeleted(['Lunch']);
    await openDeletedExpense('Lunch');

    expect(
      isDisabled(
        within(expenseScreen('Groups')).getByRole('button', {
          name: 'Restore',
        }),
      ),
    ).toBe(true);
    expect(await unsent()).toEqual([]);
  });
});

describe('LEDGER-392.3', () => {
  test('[LEDGER-392.3] does not restore an expense when Undo is pressed after the ledger became a read-only copy: it says why, the notice goes, and no event is written', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    // The notice came up on a shared ledger; only now does the phone learn it was removed.
    await thisPhoneIsRemoved();
    expect(await copyOf('Brisbane')).toBeDefined();
    expect(noticeShown()).toBe(true);
    const events = await unsent();
    const shown = alertsShown().length;

    await pressUndo('Lunch');

    expect(alertsShown().slice(shown)).toEqual([['Read-only Copy', NO_CHANGE]]);
    expect(noticeShown()).toBe(false);
    expect(await unsent()).toEqual(events);
    expect((await expenseTitled('Lunch')).trashOrder).toBeDefined();
    await openDeletedExpenses('Brisbane');
    await expectDeleted(['Lunch']);
  });

  test('[LEDGER-392.3] [LEDGER-82.2] says only Read-only Copy, not Unable to Update Trash, when the local data cannot be written either', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    await thisPhoneIsRemoved();
    expect(await copyOf('Brisbane')).toBeDefined();
    expect(noticeShown()).toBe(true);
    const shown = alertsShown().length;
    failWrites();

    await pressUndo('Lunch');

    // The copy is the reason; trying again would not help.
    expect(alertsShown().slice(shown)).toEqual([['Read-only Copy', NO_CHANGE]]);
    expect(noticeShown()).toBe(false);
    expect((await expenseTitled('Lunch')).trashOrder).toBeDefined();
  });

  test('[LEDGER-392.3] says the same when the expense was moved to the trash from the expense list', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Expenses');
    await deleteByAction('Lunch');
    await thisPhoneIsRemoved();
    expect(noticeShown()).toBe(true);
    const events = await unsent();
    const shown = alertsShown().length;

    await pressUndo('Lunch');

    expect(alertsShown().slice(shown)).toEqual([['Read-only Copy', NO_CHANGE]]);
    expect(noticeShown()).toBe(false);
    expect(await unsent()).toEqual(events);
    expect((await expenseTitled('Lunch')).trashOrder).toBeDefined();
  });

  test('[LEDGER-392.3] says so once when Undo is pressed twice before the first press is done', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    await thisPhoneIsRemoved();
    expect(noticeShown()).toBe(true);
    const shown = alertsShown().length;
    const undo = undoButton('Lunch')!;

    // The second press arrives while the first one's write has not finished.
    const writes = holdWrites();
    await fireEvent.press(undo);
    await fireEvent.press(undo);
    await writes.release();
    await settle();

    expect(alertsShown().slice(shown)).toEqual([['Read-only Copy', NO_CHANGE]]);
    expect(noticeShown()).toBe(false);
    expect((await expenseTitled('Lunch')).trashOrder).toBeDefined();
  });

  test("[LEDGER-392.3] says so once when Undo is pressed again after the first press's write, while the first press still reads the group", async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    await thisPhoneIsRemoved();
    expect(noticeShown()).toBe(true);
    const shown = alertsShown().length;
    const undo = undoButton('Lunch')!;

    // The first press's write finishes and its read of the group waits; the notice is still up.
    const reads = holdReads();
    const writes = holdWrites();
    await fireEvent.press(undo);
    await writes.release();
    await settle();
    expect(noticeShown()).toBe(true);
    await fireEvent.press(undo);
    await settle();
    await reads.release();
    await settle();

    expect(alertsShown().slice(shown)).toEqual([['Read-only Copy', NO_CHANGE]]);
    expect(noticeShown()).toBe(false);
    expect((await expenseTitled('Lunch')).trashOrder).toBeDefined();
  });

  test("[LEDGER-392.3] says so once when Undo is pressed again after the first press's alert, while the notice is still on the screen", async () => {
    await startSynced(GROUPS);
    await withLunch();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await deleteFromGroup('Brisbane', 'Lunch');
    await thisPhoneIsRemoved();
    expect(noticeShown()).toBe(true);
    const shown = alertsShown().length;
    const undo = undoButton('Lunch')!;
    const reads = holdReads();
    await fireEvent.press(undo);
    await settle();

    await pressAgainBeforeRender(undo, reads.release, () => {
      // The first press is done and its alert is up; the notice has not gone yet.
      expect(alertsShown().slice(shown)).toEqual([
        ['Read-only Copy', NO_CHANGE],
      ]);
      expect(noticeShown()).toBe(true);
    });

    expect(alertsShown().slice(shown)).toEqual([['Read-only Copy', NO_CHANGE]]);
    expect(noticeShown()).toBe(false);
    expect((await expenseTitled('Lunch')).trashOrder).toBeDefined();
  });

  test('[LEDGER-392.3] [LEDGER-75.5] still restores a personal expense with no alert once a ledger of the phone is a read-only copy', async () => {
    await startSynced(GROUPS);
    await withLunch();
    await thisPhoneIsRemoved();
    await tapTab('Expenses');
    await openNewExpense();
    await fillForm({ title: 'Coffee run', amount: '8.75' });
    await press('Add');
    await settle();
    await deleteByAction('Coffee run');
    const shown = alertsShown().length;

    await pressUndo('Coffee run');

    expect(alertsShown()).toHaveLength(shown);
    expect(noticeShown()).toBe(false);
    expect((await expenseTitled('Coffee run')).trashOrder).toBeUndefined();
  });
});

describe('CATEGORIES-60.2', () => {
  test('[CATEGORIES-60.2] says above the categories of a read-only copy that they are read-only', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();

    await openGroupCategories(await groupId('Brisbane'));

    await waitFor(() =>
      expect(categoriesLines()[0]).toBe(CATEGORIES_OF_A_COPY),
    );
    expect(
      screen.queryByRole('button', { name: 'About categories' }),
    ).toBeNull();
  });

  test('[CATEGORIES-60.2] says the same above the categories of an archived read-only copy, not that the group is archived', async () => {
    await startSynced(GROUPS);
    await thisPhoneIsRemoved();
    await archiveGroup('Brisbane');

    await openGroupCategories(await groupId('Brisbane'));

    await waitFor(() =>
      expect(categoriesLines()[0]).toBe(CATEGORIES_OF_A_COPY),
    );
    expect(categoriesLines()).not.toContain(
      'Archived group. Categories are read-only.',
    );
  });
});
