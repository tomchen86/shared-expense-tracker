import { act, fireEvent, waitFor } from '@testing-library/react-native';
import { makeReadOnlyCopy } from '../../src/sync';
import { openArchivedGroup, openArchivedGroups } from './group-archive-app';
import { balanceButtons, balanceLines, showGroup } from './group-balances-app';
import { goBackFrom, screenOf } from './group-details-app';
import {
  editExpense,
  inTreeOrder,
  nameOf,
  restart,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { chooseSort } from './ledger-list-find-app';
import {
  archiveGroup,
  isDisabled,
  startWithGroups,
} from './ledger-group-expense-app';
import {
  REPAYMENT,
  deleteRepayment,
  editRepayment,
  openDeletedRepayment,
  openRepayment,
  recordRepayment,
  repaymentBars,
  repaymentLines,
  repaymentRowIcons,
  repaymentRowOn,
  repaymentRowTitles,
} from './ledger-repayment-app';
import { deletedLines, showDeletedExpenses } from './ledger-trash-app';
import { iconNames } from './shell-actions-app';
import { holdWrites, settle } from './shell-appearance-app';
import {
  BRISBANE,
  LATER,
  OTHER,
  appDatabase,
  at,
  changed,
  eachTestGetsAPhone,
  expectUnsentAreValid,
  expenseTitled,
  groupId,
  members,
  receive,
  receiveEvents,
  setClock,
  share,
  stamped,
  unsent,
} from './sync-app';
import {
  KEEP_CURRENT,
  MARK,
  MARK_ICON,
  REVIEW_HINT,
  USE_MINE,
  addDinner,
  changedByIn,
  letDetailsRead,
  moneyOf,
  needsReview,
  represents,
  representsNobody,
  reviewButton,
  takeSnapshotWith,
} from './sync-conflict-app';
import {
  BLOCK_90_60,
  REPAYMENT_MARK_TEXT,
  ROW,
  T120,
  T150,
  T180,
  binned,
  changeTo60,
  expectRepaymentsToReview,
  ninety,
  overriddenRepayment,
  paid,
  pressInRepaymentBlock,
  recordTaylors,
  markedRepayments,
  repaymentBlock,
  repaymentBlockButton,
  repaymentEvent,
  repaymentReviewButton,
  repaymentSides,
  repaymentsToReview,
  startWithDinner,
  storedIn,
  unbinned,
} from './sync-repayment-app';
import { notAppliedButton, uploadedHere } from './sync-unapplied-app';

// Runs on iOS. Brisbane is a shared ledger of Taylor, Casey and Blake with Dinner, phone-a
// is this phone and the clock stands at T+60000 (sync-app, sync-repayment-app). The tests
// record a repayment and change it on its screens, hand the app the event of another
// phone, phone-b, that changed its money without having seen that change, and read what
// the app shows of a repayment that needs review and what Keep Current and Use Mine do.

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

eachTestGetsAPhone('sync-repayment-conflict-');

/** Dinner, Taylor's repayment, and its amount changed to 60.00; ends on Brisbane's screen. */
async function changedTo60() {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  await changeTo60();
  await goBackFrom(REPAYMENT);
  return { brisbane, id };
}

/** Opens the details of the repayment that needs review and waits for its block. */
async function openMarked(title = ROW) {
  await showGroup('Brisbane');
  await openRepayment('Brisbane', title);
  await waitFor(() => expect(repaymentBlock()).toContain(MARK));
}

const amounts = async () =>
  (await storedIn('Brisbane')).map(({ amountMinor }) => amountMinor);

// When the phone marks a repayment

test("[SYNC-424.2] [LEDGER-384.1] marks the repayment whose amount another phone replaced without having seen this phone's change: the mark's line on its row, read after the date", async () => {
  await overriddenRepayment();

  await expectRepaymentsToReview('Brisbane', [ROW]);

  expect(await amounts()).toEqual([9000]);
  const row = repaymentRowOn('Brisbane', ROW);
  expect(linesIn(row)).toEqual([ROW, '$90.00', 'Repayment', MARK]);
  expect(nameOf(row)).toMatch(
    /^You paid Casey, \$90\.00, Repayment, Oct 30, 2026(, Not sent yet)?, Your change was replaced$/,
  );
  expect(repaymentRowIcons(row)).toContain(MARK_ICON.ios);
  await openMarked();
  expect(repaymentSides()).toEqual({
    current: ['$90.00', ROW],
    yours: ['$60.00', ROW],
  });
});

test('[SYNC-424.2] marks a repayment this phone only recorded, when the other change has no base', async () => {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();

  await receive(brisbane, await ninety(id, at(T120), null));

  await expectRepaymentsToReview('Brisbane', [ROW]);
  await openMarked();
  expect(repaymentSides()).toEqual({
    current: ['$90.00', ROW],
    yours: ['$50.00', ROW],
  });
});

test.each([
  {
    name: 'a change that had seen this phone’s change',
    event: async (id: string) => ninety(id, at(T120), stamped(2)),
    stored: { amountMinor: 9000, date: '2026-10-30' },
  },
  {
    name: 'an earlier change',
    event: async (id: string) => ninety(id, at(LATER, 1), null),
    stored: { amountMinor: 6000, date: '2026-10-30' },
  },
  {
    name: 'the same money',
    event: async (id: string) =>
      ninety(id, at(T120), stamped(1), { amountMinor: 6000 }),
    stored: { amountMinor: 6000, date: '2026-10-30' },
  },
  {
    name: 'a change of the date alone',
    event: async (id: string) =>
      repaymentEvent(
        id,
        at(T120),
        { date: '2026-10-29' },
        { date: stamped(1) },
      ),
    stored: { amountMinor: 6000, date: '2026-10-29' },
  },
])(
  '[SYNC-424.2] [LEDGER-384.1] does not mark the repayment for $name',
  async ({ event, stored }) => {
    const { brisbane, id } = await changedTo60();

    await receive(brisbane, await event(id));

    await waitFor(async () =>
      expect(await storedIn('Brisbane')).toEqual([
        expect.objectContaining(stored),
      ]),
    );
    await expectRepaymentsToReview('Brisbane', []);
    expect(linesIn(repaymentRowOn('Brisbane', ROW))).not.toContain(MARK);
  },
);

test('[SYNC-424.2] marks it when the other change kept the amount and changed who received it', async () => {
  const { brisbane, id } = await changedTo60();
  const { Blake } = await members('Brisbane');

  await receive(
    brisbane,
    await ninety(id, at(T120), stamped(1), {
      amountMinor: 6000,
      receiver: Blake,
    }),
  );

  await expectRepaymentsToReview('Brisbane', ['You paid Blake']);
  await openMarked('You paid Blake');
  expect(repaymentSides()).toEqual({
    current: ['$60.00', 'You paid Blake'],
    yours: ['$60.00', ROW],
  });
});

test('[SYNC-424.2] [GROUPS-197.1] does not count it while it is in the trash, and marks it again once another phone restores it', async () => {
  const { brisbane, id } = await overriddenRepayment();
  await expectRepaymentsToReview('Brisbane', [ROW]);

  await receive(brisbane, binned(at(T150), stamped(1), id));

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(repaymentReviewButton('Brisbane')).toBeUndefined();

  await receive(brisbane, unbinned(at(T180), at(T150), id));

  await expectRepaymentsToReview('Brisbane', [ROW]);
});

test('[SYNC-424.2] [LEDGER-386.1] still marks it after a restart, with the same two sides', async () => {
  const { app } = await overriddenRepayment();

  await restart(app);

  await expectRepaymentsToReview('Brisbane', [ROW]);
  await openMarked();
  expect(repaymentBlock()).toEqual(BLOCK_90_60);
});

test("[SYNC-424.2] no longer marks it once the amount is changed and saved on Edit Repayment, and keeps that money as the phone's own change", async () => {
  const { brisbane, id } = await overriddenRepayment();
  await expectRepaymentsToReview('Brisbane', [ROW]);

  await editRepayment('Brisbane', ROW, { amount: '70.00' });

  await waitFor(() =>
    expect(repaymentLines('Groups').slice(0, 2)).toEqual([ROW, '$70.00']),
  );
  expect(repaymentBlock()).toEqual([]);
  await goBackFrom(REPAYMENT);
  await expectRepaymentsToReview('Brisbane', []);
  expect(linesIn(repaymentRowOn('Brisbane', ROW))).not.toContain(MARK);
  expect(await amounts()).toEqual([7000]);
  const saved = (await unsent()).at(-1)!.content.stamp;

  // A change that has seen the save replaces it without a mark: the earlier mark is gone,
  // not only hidden while the stored money was the saved one.
  await receive(
    brisbane,
    await ninety(id, at(T150), saved, { amountMinor: 7500 }),
  );

  await waitFor(async () => expect(await amounts()).toEqual([7500]));
  await expectRepaymentsToReview('Brisbane', []);

  // A change that had not seen the save replaces it: the money it saved is yours.
  await receive(
    brisbane,
    await ninety(id, at(T180), at(T120), { amountMinor: 8000 }),
  );

  await expectRepaymentsToReview('Brisbane', [ROW]);
  await openMarked();
  expect(repaymentSides()).toEqual({
    current: ['$80.00', ROW],
    yours: ['$70.00', ROW],
  });
});

test('[SYNC-424.2] does not mark a repayment recorded before the group became a shared ledger', async () => {
  await startWithGroups(BRISBANE);
  await addDinner();
  await recordRepayment('Brisbane', { to: 'Casey', amount: '50.00' });
  await share('Brisbane');
  setClock(LATER);
  const [{ id }] = await storedIn('Brisbane');

  await receive(await groupId('Brisbane'), await ninety(id, at(T120), null));

  await waitFor(async () => expect(await amounts()).toEqual([9000]));
  await expectRepaymentsToReview('Brisbane', []);
});

// The mark's block on the details

test('[LEDGER-385.2] shows the block above the details: the mark, its sentence, the current and your amount, each with who paid whom, and the two buttons', async () => {
  await overriddenRepayment();

  await openMarked();

  expect(repaymentBlock()).toEqual(BLOCK_90_60);
  expect(
    repaymentLines('Groups').slice(BLOCK_90_60.length).slice(0, 2),
  ).toEqual([ROW, '$90.00']);
  for (const name of [KEEP_CURRENT, USE_MINE])
    expect(isDisabled(repaymentBlockButton(name)!)).toBe(false);
});

test('[LEDGER-385.2] names who paid whom on each side when the other phone replaced who paid', async () => {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  const ids = await members('Brisbane');
  await editRepayment('Brisbane', ROW, { from: 'Blake' });
  await goBackFrom(REPAYMENT);

  await receive(
    brisbane,
    await ninety(id, at(T120), stamped(1), {
      amountMinor: 5000,
      payer: ids.Casey,
      receiver: ids.Taylor,
    }),
  );

  await expectRepaymentsToReview('Brisbane', ['Casey paid you']);
  await openMarked('Casey paid you');
  expect(repaymentSides()).toEqual({
    current: ['$50.00', 'Casey paid you'],
    yours: ['$50.00', 'Blake paid Casey'],
  });
});

test('[LEDGER-385.2] [LEDGER-390.1] shows the block on details that are open when the other change arrives', async () => {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  await changeTo60();
  expect(repaymentBlock()).toEqual([]);

  await receive(brisbane, await ninety(id));

  await waitFor(() => expect(repaymentBlock()).toEqual(BLOCK_90_60));
});

// Who changed the current money (LEDGER-415.1)

/** A third phone. */
const THIRD = 'phone-c';

/** The lines of the block on the repayment's open details that say who changed its money. */
const changedBy = () => changedByIn(repaymentBlock());

test('[LEDGER-415.1] names the member whose phone wrote the current money, in a line under it and above YOURS, and names nobody on the row', async () => {
  const { brisbane } = await overriddenRepayment();
  const { Casey } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey));
  await letDetailsRead();
  expect(changedByIn(linesIn(repaymentRowOn('Brisbane', ROW)))).toEqual([]);

  await openMarked();

  await waitFor(() =>
    expect(repaymentBlock()).toEqual([
      MARK,
      REPAYMENT_MARK_TEXT,
      'CURRENT',
      '$90.00',
      ROW,
      'Changed by Casey',
      'YOURS',
      '$60.00',
      ROW,
      KEEP_CURRENT,
      USE_MINE,
    ]),
  );
});

test.each<[string, (casey: string) => unknown[]]>([
  ['the roster has no record of the phone that wrote it', () => []],
  [
    // Rules out naming whoever any record represents, and, as the record of phone-c
    // carries phone-b's stamp, finding the record by the device in the record's own stamp.
    'the roster has no record of the phone that wrote it, only one of a third phone that the writing phone stamped',
    (casey) => [represents(THIRD, casey)],
  ],
  [
    'the record of that phone represents nobody',
    (casey) => [represents(OTHER, casey), representsNobody(OTHER)],
  ],
])(
  '[LEDGER-415.1] shows the block without that line while %s, and names the member once the record represents them',
  async (_, records) => {
    const { brisbane } = await overriddenRepayment();
    const { Casey } = await members('Brisbane');
    await receive(brisbane, ...records(Casey));

    await openMarked();

    await letDetailsRead();
    expect(repaymentBlock()).toEqual(BLOCK_90_60);

    await receive(brisbane, represents(OTHER, Casey, LATER + 5_000));

    await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));
  },
);

test('[LEDGER-415.1] writes "Changed by you" when the phone that wrote the current money represents your member', async () => {
  const { brisbane } = await overriddenRepayment();
  const { Taylor } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Taylor));

  await openMarked();

  await waitFor(() => expect(changedBy()).toEqual(['Changed by you']));
});

test("[LEDGER-415.1] follows the roster and the member's name on details that are open: the record applied, the member renamed, the record representing nobody", async () => {
  const { brisbane } = await overriddenRepayment();
  const { Blake } = await members('Brisbane');
  await openMarked();
  await letDetailsRead();
  expect(repaymentBlock()).toEqual(BLOCK_90_60);

  await receive(brisbane, represents(OTHER, Blake));

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
  expect(repaymentBlock()[repaymentBlock().indexOf('YOURS') - 1]).toBe(
    'Changed by Blake',
  );

  await receive(
    brisbane,
    changed('member', Blake, at(LATER + 2_000), { name: 'Blakey' }),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blakey']));

  await receive(brisbane, representsNobody(OTHER));

  await waitFor(() => expect(repaymentBlock()).toEqual(BLOCK_90_60));
});

test('[LEDGER-415.1] names who wrote the money the repayment has now, when a third phone that had seen your change replaces the money that overrode it', async () => {
  // Rules out the device kept when the mark was set, and whoever any record represents.
  const { brisbane, id } = await overriddenRepayment();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await openMarked();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(
    brisbane,
    await ninety(id, at(T180, 0, THIRD), stamped(2), { amountMinor: 8000 }),
  );

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
  expect(repaymentSides()).toEqual({
    current: ['$80.00', ROW],
    yours: ['$60.00', ROW],
  });
});

test('[LEDGER-415.1] names the third phone on open details when it writes the same money again', async () => {
  // Rules out a line that follows only a reopening, or only a change of the stored repayment.
  const { brisbane, id } = await overriddenRepayment();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  await openMarked();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));

  await receive(brisbane, await ninety(id, at(T180, 0, THIRD), stamped(2)));

  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
  expect(repaymentSides()).toEqual({
    current: ['$90.00', ROW],
    yours: ['$60.00', ROW],
  });
});

test('[LEDGER-415.1] still names who wrote the current money when an older change of it by another phone arrives afterwards', async () => {
  // Rules out the device of the last event applied that carries the money.
  const { brisbane, id } = await changedTo60();
  const { Casey, Blake } = await members('Brisbane');
  await receive(
    brisbane,
    represents(OTHER, Casey),
    represents(THIRD, Blake),
    await ninety(id, at(T180, 0, THIRD), stamped(1), { amountMinor: 8000 }),
  );
  await openMarked();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));

  await receive(brisbane, await ninety(id));

  // Opened again, so that the details read the local data after that event.
  await goBackFrom(REPAYMENT);
  await openMarked();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Blake']));
  expect(repaymentSides()).toEqual({
    current: ['$80.00', ROW],
    yours: ['$60.00', ROW],
  });
});

test('[LEDGER-415.1] still names who wrote the current money when another phone changes the date afterwards', async () => {
  // Rules out the device of the last event applied to the repayment.
  const { brisbane, id } = await overriddenRepayment();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));

  await receive(
    brisbane,
    repaymentEvent(id, at(T180, 0, THIRD), { date: '2026-10-29' }),
  );

  await waitFor(async () =>
    expect(await storedIn('Brisbane')).toEqual([
      expect.objectContaining({ date: '2026-10-29' }),
    ]),
  );
  await openMarked();
  await waitFor(() => expect(changedBy()).toEqual(['Changed by Casey']));
});

test('[LEDGER-415.1] names the member whose phone stamped the money that a snapshot brought and that raised the mark', async () => {
  // Rules out a device kept from the event that raised the mark or brought the money: a
  // snapshot's records name no uploader, and its units keep their writers' stamps.
  const { brisbane, id } = await changedTo60();
  const { Casey, Blake } = await members('Brisbane');
  await receive(brisbane, represents(OTHER, Casey), represents(THIRD, Blake));
  expect(markedRepayments('Brisbane')).toEqual([]);

  await takeSnapshotWith(brisbane, id, {
    value: await paid({ amountMinor: 9000 }),
    stamp: at(T120),
  });

  await openMarked();
  await waitFor(() =>
    expect(repaymentBlock()).toEqual([
      MARK,
      REPAYMENT_MARK_TEXT,
      'CURRENT',
      '$90.00',
      ROW,
      'Changed by Casey',
      'YOURS',
      '$60.00',
      ROW,
      KEEP_CURRENT,
      USE_MINE,
    ]),
  );
});

test('[LEDGER-385.2] [LEDGER-384.1] shows no mark for it in Deleted Expenses: not on its row and not on its read-only details', async () => {
  await overriddenRepayment();
  await deleteRepayment('Brisbane', ROW);

  await showDeletedExpenses('Brisbane');

  await waitFor(() => expect(deletedLines()).toContain(ROW));
  expect(deletedLines()).not.toContain(MARK);
  await openDeletedRepayment(ROW);
  const lines = repaymentLines('Groups');
  expect(lines).toContain('$90.00');
  for (const text of [MARK, KEEP_CURRENT, USE_MINE])
    expect(lines).not.toContain(text);
});

// Keep Current and Use Mine

test('[SYNC-425.1] [LEDGER-386.1] Keep Current writes no event and changes nothing of the repayment; the block and the mark go, and neither a restart nor the same event brings them back', async () => {
  const { app, brisbane, id } = await overriddenRepayment();
  await openMarked();
  const before = await unsent();

  await pressInRepaymentBlock(KEEP_CURRENT);

  await waitFor(() => expect(repaymentBlock()).toEqual([]));
  expect(repaymentLines('Groups').slice(0, 2)).toEqual([ROW, '$90.00']);
  expect(await unsent()).toEqual(before);
  expect(await amounts()).toEqual([9000]);
  await goBackFrom(REPAYMENT);
  await expectRepaymentsToReview('Brisbane', []);

  await receive(brisbane, await ninety(id));
  await expectRepaymentsToReview('Brisbane', []);

  await restart(app);
  await expectRepaymentsToReview('Brisbane', []);
  expect(await amounts()).toEqual([9000]);
});

test('[SYNC-425.1] [LEDGER-386.1] Use Mine writes one event that puts your money on top of the current one, and stores it: the details, the row and your net follow', async () => {
  const { id } = await overriddenRepayment();
  await openMarked();
  const before = await unsent();

  await pressInRepaymentBlock(USE_MINE);

  await waitFor(() => expect(repaymentBlock()).toEqual([]));
  expect(repaymentLines('Groups').slice(0, 2)).toEqual([ROW, '$60.00']);
  const after = await unsent();
  expect(after.slice(0, before.length)).toEqual(before);
  expect(after.slice(before.length).map(({ content }) => content)).toEqual([
    repaymentEvent(
      id,
      stamped(1, T120),
      { money: await paid({ amountMinor: 6000 }) },
      { money: at(T120) },
    ),
  ]);
  await expectUnsentAreValid();
  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, amountMinor: 6000, date: '2026-10-30' }),
  ]);
  await goBackFrom(REPAYMENT);
  await expectRepaymentsToReview('Brisbane', []);
  expect(linesIn(repaymentRowOn('Brisbane', ROW)).slice(0, 2)).toEqual([
    ROW,
    '$60.00',
  ]);
  expect(balanceLines('Brisbane')).toEqual(["You're owed $26.66"]);
});

test('[SYNC-425.1] [SYNC-424.2] marks it again when a change that had not seen Use Mine replaces it, with the amount Use Mine stored as yours', async () => {
  const { brisbane, id } = await overriddenRepayment();
  await openMarked();
  await pressInRepaymentBlock(USE_MINE);
  await waitFor(() => expect(repaymentBlock()).toEqual([]));

  await receive(
    brisbane,
    await ninety(id, at(T180), at(T120), { amountMinor: 7000 }),
  );

  await waitFor(() =>
    expect(repaymentSides()).toEqual({
      current: ['$70.00', ROW],
      yours: ['$60.00', ROW],
    }),
  );
});

test.each([
  [USE_MINE, USE_MINE],
  [USE_MINE, KEEP_CURRENT],
])(
  '[LEDGER-386.1] [SYNC-425.1] saves once when %s and then %s are pressed before the save finishes',
  async (first, second) => {
    await overriddenRepayment();
    await openMarked();
    const events = (await unsent()).length;
    const [one, two] = [
      repaymentBlockButton(first)!,
      repaymentBlockButton(second)!,
    ];

    const writes = holdWrites();
    await fireEvent.press(one);
    await fireEvent.press(two);
    await writes.release();
    await settle();

    await waitFor(() => expect(repaymentBlock()).toEqual([]));
    expect(await unsent()).toHaveLength(events + 1);
    expect(await amounts()).toEqual([6000]);
  },
);

test('[LEDGER-386.1] disables Use Mine in an archived group, where it saves nothing, and Keep Current still settles it', async () => {
  await overriddenRepayment();
  await goBackFrom('Brisbane');
  await archiveGroup('Brisbane');
  await openArchivedGroups();
  await openArchivedGroup('Brisbane');
  await openRepayment('Brisbane', ROW, 'Settings');
  await waitFor(() => expect(repaymentBlock('Settings')).toContain(MARK));
  const events = (await unsent()).length;

  expect(isDisabled(repaymentBlockButton(USE_MINE, 'Settings')!)).toBe(true);
  expect(isDisabled(repaymentBlockButton(KEEP_CURRENT, 'Settings')!)).toBe(
    false,
  );
  await pressInRepaymentBlock(USE_MINE, 'Settings');

  expect(await unsent()).toHaveLength(events);
  expect(await amounts()).toEqual([9000]);
  expect(repaymentBlock('Settings')).toContain(MARK);

  await pressInRepaymentBlock(KEEP_CURRENT, 'Settings');

  await waitFor(() => expect(repaymentBlock('Settings')).toEqual([]));
  expect(await unsent()).toHaveLength(events);
});

// The number of repayments to review on a group's screen

test("[GROUPS-197.1] counts the repayments to review in a button under your net balance and above the rows, with the mark's icon, that opens the repayment's details once", async () => {
  await overriddenRepayment();
  await showGroup('Brisbane');

  await waitFor(() => expect(repaymentReviewButton('Brisbane')).toBeDefined());
  const button = repaymentReviewButton('Brisbane')!;
  expect(nameOf(button)).toBe(repaymentsToReview(1));
  expect(button.props.accessibilityHint).toBe(REVIEW_HINT);
  expect(iconNames(button, 'ios')).toEqual([MARK_ICON.ios]);
  expect(linesIn(button)).toEqual([repaymentsToReview(1), '›']);
  expect(reviewButton('Brisbane')).toBeUndefined();
  expect(
    inTreeOrder(
      balanceButtons('Brisbane')[0],
      button,
      repaymentRowOn('Brisbane', ROW),
    ),
  ).toBe(true);

  await fireEvent.press(button);
  await fireEvent.press(button);
  await settle();

  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await waitFor(() => expect(repaymentBlock()).toEqual(BLOCK_90_60));
});

test('[GROUPS-197.1] [GROUPS-155.6] [SYNC-424.2] shows no button, no mark and no block for a repayment that needed review once the ledger is a read-only copy', async () => {
  const { brisbane } = await overriddenRepayment();
  await expectRepaymentsToReview('Brisbane', [ROW]);
  await goBackFrom('Brisbane');

  await act(async () => {
    await makeReadOnlyCopy(appDatabase(), brisbane, 'not-a-member');
  });
  await settle();
  await showGroup('Brisbane');

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(repaymentReviewButton('Brisbane')).toBeUndefined();
  expect(markedRepayments('Brisbane')).toEqual([]);
  await openRepayment('Brisbane', ROW);
  expect(repaymentBlock()).toEqual([]);
  expect(repaymentBlockButton('Keep Current')).toBeUndefined();
  expect(repaymentBlockButton('Use Mine')).toBeUndefined();
});

test('[GROUPS-197.1] [GROUPS-177.2] counts two repayments by themselves, under the expenses to review and above the changes that were not applied, and opens the first of them in Newest First', async () => {
  const brisbane = await startWithDinner();
  const first = await recordTaylors();
  await recordRepayment('Brisbane', {
    from: 'Blake',
    to: 'Casey',
    amount: '20.00',
    date: '2026-10-29',
  });
  const second = (await storedIn('Brisbane')).at(-1)!;
  const { Blake } = await members('Brisbane');
  await changeTo60();
  await goBackFrom(REPAYMENT);
  await editRepayment('Brisbane', 'Blake paid Casey', { amount: '25.00' });
  await goBackFrom(REPAYMENT);
  const dinner = await expenseTitled('Dinner');
  await editExpense(dinner.id, { amount: '120.00' });

  // The older one is replaced first.
  await receive(
    brisbane,
    await ninety(second.id, at(T120), stamped(2), {
      amountMinor: 8000,
      payer: Blake,
    }),
    await ninety(first.id, at(T120, 1)),
    // Dinner needs review too, and one change of this phone was not applied.
    changed(
      'expense',
      dinner.id,
      at(T120, 2),
      { money: await moneyOf(9000) },
      { money: stamped(0) },
    ),
  );
  await receiveEvents(brisbane, uploadedHere(null));

  await expectRepaymentsToReview('Brisbane', [ROW, 'Blake paid Casey']);
  const button = repaymentReviewButton('Brisbane')!;
  expect(nameOf(button)).toBe(repaymentsToReview(2));
  await waitFor(() => expect(notAppliedButton('Brisbane')).toBeDefined());
  expect(nameOf(reviewButton('Brisbane')!)).toBe(needsReview(1));
  expect(
    inTreeOrder(
      reviewButton('Brisbane')!,
      button,
      notAppliedButton('Brisbane')!,
    ),
  ).toBe(true);
  await fireEvent.press(button);
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await waitFor(() =>
    expect(repaymentSides()).toEqual({
      current: ['$90.00', ROW],
      yours: ['$60.00', ROW],
    }),
  );
});

test('[GROUPS-197.1] opens the first repayment to review by Newest First when the screen is sorted Oldest First: the one of 2026-10-30, not of 2026-10-29', async () => {
  const brisbane = await startWithDinner();
  const first = await recordTaylors();
  await recordRepayment('Brisbane', {
    from: 'Blake',
    to: 'Casey',
    amount: '20.00',
    date: '2026-10-29',
  });
  const second = (await storedIn('Brisbane')).at(-1)!;
  const { Blake } = await members('Brisbane');
  await changeTo60();
  await goBackFrom(REPAYMENT);
  await editRepayment('Brisbane', 'Blake paid Casey', { amount: '25.00' });
  await goBackFrom(REPAYMENT);
  await receive(
    brisbane,
    await ninety(second.id, at(T120), stamped(2), {
      amountMinor: 8000,
      payer: Blake,
    }),
    await ninety(first.id, at(T120, 1)),
  );
  await showGroup('Brisbane');

  await chooseSort(screenOf('Brisbane'), 'Oldest First');

  // The screen lists the one of 2026-10-29 first now.
  await waitFor(() =>
    expect(markedRepayments('Brisbane')).toEqual(['Blake paid Casey', ROW]),
  );
  const button = repaymentReviewButton('Brisbane')!;
  expect(nameOf(button)).toBe(repaymentsToReview(2));
  await fireEvent.press(button);
  await waitFor(() => expect(repaymentBars('Groups')).toHaveLength(1));
  await waitFor(() =>
    expect(repaymentSides()).toEqual({
      current: ['$90.00', ROW],
      yours: ['$60.00', ROW],
    }),
  );
});
