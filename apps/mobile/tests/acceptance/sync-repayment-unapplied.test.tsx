import { waitFor } from '@testing-library/react-native';
import { balanceLines, showGroup } from './group-balances-app';
import { goBackFrom } from './group-details-app';
import { renameInGroup } from './ledger-group-expense-app';
import {
  REPAYMENT,
  REPAYMENT_NOT_FOUND,
  deleteRepayment,
  editRepayment,
  openRepayment,
  repaymentLines,
  repaymentRowTitles,
  restoreRepayment,
} from './ledger-repayment-app';
import {
  NO_DELETED,
  deletedLines,
  noticeShown,
  showDeletedExpenses,
} from './ledger-trash-app';
import {
  LATER,
  at,
  eachTestGetsAPhone,
  members,
  receive,
  receiveEvents,
  stamped,
  unsent,
} from './sync-app';
import {
  OWE,
  OWED,
  PAYBACK,
  ROW,
  STRANGER,
  T120,
  binned,
  changeTo60,
  erased,
  expectRepaymentsToReview,
  kept,
  ninety,
  paid,
  recordTaylors,
  repaid,
  repaymentEvent,
  startWithDinner,
  storedIn,
} from './sync-repayment-app';
import {
  CLOCK_TEXT,
  DISMISS,
  GROUP_CHANGE,
  HOUR,
  OTHER_TEXT,
  UNREADABLE_CHANGE,
  blocks,
  contentOf,
  expectBlocks,
  expectNotApplied,
  openSheet,
  pressDismiss,
  receiveOwn,
  refuseOwn,
  unapplied,
  uploadedHere,
} from './sync-unapplied-app';

// Runs on iOS. Brisbane is a shared ledger of Taylor, Casey and Blake with Dinner, phone-a
// is this phone and the clock stands at T+60000 (sync-app, sync-repayment-app). The tests
// record and change a repayment on its screens and hand the app the event that wrote, as
// a download brings it back when every phone refuses it (sync-unapplied-app).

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

eachTestGetsAPhone('sync-repayment-unapplied-');

/** The headings of a repayment's block (LEDGER-387.1). */
const NOT_ADDED = 'Repayment not added';
const REPAYMENT_CHANGE = 'Repayment change not applied';

/** A stamp of this phone an hour ahead of LATER: an event that holds it and is received at LATER is refused for its clock. */
const ahead = (counter = 0) => stamped(counter, LATER + HOUR);

/** Shows Brisbane's screen and opens Changes Not Applied from its button. */
async function showSheet() {
  await showGroup('Brisbane');
  await openSheet('Brisbane');
}

/** Dinner and Taylor's repayment, whose first event has come back and applied. */
async function startWithRepayment() {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  await receiveOwn(brisbane);
  return { brisbane, id };
}

// What the phone takes back

test('[SYNC-426.1] [LEDGER-387.1] [GROUPS-172.4] takes a recorded repayment back when its event is refused: nothing stored, no row, your net as before, and a block that says Repayment not added with what you entered', async () => {
  const brisbane = await startWithDinner();
  const { id } = await recordTaylors();
  expect(balanceLines('Brisbane')).toEqual(OWED);
  const dinnerOnly = (await unsent()).slice(0, -1);

  await refuseOwn(brisbane);

  expect((await unapplied()).map(({ reason }) => reason)).toEqual(['clock']);
  expect(await storedIn('Brisbane')).toEqual([]);
  expect(await kept('Brisbane', id)).toBeUndefined();
  expect(await unsent()).toEqual(dinnerOnly);
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([]));
  expect(balanceLines('Brisbane')).toEqual(OWE);

  await openSheet('Brisbane');

  await expectBlocks([
    [
      NOT_ADDED,
      CLOCK_TEXT,
      'YOU ENTERED',
      '$50.00',
      ROW,
      'Oct 30, 2026',
      DISMISS,
    ],
  ]);
  expect(blocks().flat()).not.toContain(GROUP_CHANGE);
});

test('[SYNC-426.1] shows Repayment not found on the open details of a repayment whose first event is refused', async () => {
  const brisbane = await startWithDinner();
  await recordTaylors();
  await showGroup('Brisbane');
  await openRepayment('Brisbane', ROW);

  await refuseOwn(brisbane);

  await waitFor(() =>
    expect(repaymentLines('Groups')).toEqual([REPAYMENT_NOT_FOUND]),
  );
});

test("[SYNC-426.1] [LEDGER-387.1] puts the amount back when its change is refused, forgets it as the phone's own change, and shows it under the repayment it was made to", async () => {
  const { brisbane, id } = await startWithRepayment();
  await changeTo60();
  await goBackFrom(REPAYMENT);

  await refuseOwn(brisbane);

  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, amountMinor: 5000 }),
  ]);
  await showGroup('Brisbane');
  await waitFor(() => expect(balanceLines('Brisbane')).toEqual(OWED));
  await openSheet('Brisbane');
  await expectBlocks([
    [
      REPAYMENT_CHANGE,
      CLOCK_TEXT,
      'REPAYMENT',
      ROW,
      'YOU ENTERED',
      '$60.00',
      ROW,
      DISMISS,
    ],
  ]);

  // Another phone's change that had not seen the 60.00 replaces nothing of this phone's now.
  await receive(brisbane, await ninety(id));

  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ id, amountMinor: 9000 }),
  ]);
  await expectRepaymentsToReview('Brisbane', []);
});

test('[SYNC-426.1] puts a repayment back on the group’s screen when its deletion is refused, with no Undo notice left', async () => {
  const { brisbane } = await startWithRepayment();
  await deleteRepayment('Brisbane', ROW);
  expect(noticeShown()).toBe(true);

  await refuseOwn(brisbane);

  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([ROW]));
  expect(noticeShown()).toBe(false);
  expect(balanceLines('Brisbane')).toEqual(OWED);
  await showDeletedExpenses('Brisbane');
  await waitFor(() => expect(deletedLines()).toEqual([NO_DELETED]));
});

test('[SYNC-426.1] [SYNC-352.1] dismisses the change of a repayment: none is left, and the same event arriving again changes nothing', async () => {
  const brisbane = await startWithDinner();
  await recordTaylors();
  const handed = await refuseOwn(brisbane);
  await showSheet();

  await pressDismiss();

  expect(await unapplied()).toEqual([]);
  await receiveEvents(brisbane, handed);
  expect(await unapplied()).toEqual([]);
  expect(await storedIn('Brisbane')).toEqual([]);
  await expectNotApplied('Brisbane', 0);
});

// Blocks of repayment changes

test('[LEDGER-387.1] [LEDGER-389.1] names by the ID someone who is no member or former member of the group, under REPAYMENT and under YOU ENTERED', async () => {
  const brisbane = await startWithDinner();
  await receiveOwn(brisbane);
  // phone-b's repayment: 50.00 to Casey from an ID Brisbane has no member for.
  await receive(brisbane, await repaid(at(T120), { payer: STRANGER }));
  const row = `${STRANGER} paid Casey`;
  await showGroup('Brisbane');
  await waitFor(() => expect(repaymentRowTitles('Brisbane')).toEqual([row]));
  // The amount alone is changed: the payer the save keeps is still that ID.
  await editRepayment('Brisbane', row, { amount: '60.00' });
  await goBackFrom(REPAYMENT);

  await refuseOwn(brisbane);

  expect(await storedIn('Brisbane')).toEqual([
    expect.objectContaining({ amountMinor: 5000, payer: STRANGER }),
  ]);
  await showSheet();
  await expectBlocks([
    [
      REPAYMENT_CHANGE,
      CLOCK_TEXT,
      'REPAYMENT',
      row,
      'YOU ENTERED',
      '$60.00',
      row,
      DISMISS,
    ],
  ]);
});

test('[LEDGER-387.1] lists only what the event changed: the date alone, Deleted, and Restored, each under the repayment', async () => {
  const { brisbane, id } = await startWithRepayment();
  await editRepayment('Brisbane', ROW, { date: '2026-10-29' });
  await goBackFrom(REPAYMENT);
  await refuseOwn(brisbane);
  await deleteRepayment('Brisbane', ROW);
  await refuseOwn(brisbane);
  // Another phone deletes it, and this phone's restore is refused.
  await receive(brisbane, binned(at(T120), stamped(1), id));
  await restoreRepayment('Brisbane', ROW);
  await refuseOwn(brisbane);

  await showSheet();

  await waitFor(() =>
    expect(blocks().map(contentOf)).toEqual([
      ['REPAYMENT', ROW, 'YOU ENTERED', 'Oct 29, 2026'],
      ['REPAYMENT', ROW, 'YOU ENTERED', 'Deleted'],
      ['REPAYMENT', ROW, 'YOU ENTERED', 'Restored'],
    ]),
  );
});

test('[LEDGER-387.1] leaves REPAYMENT out for a repayment the phone does not have', async () => {
  const brisbane = await startWithDinner();

  await receiveEvents(
    brisbane,
    uploadedHere(
      repaymentEvent(PAYBACK, ahead(), {
        money: await paid({ amountMinor: 6000 }),
      }),
      LATER,
    ),
  );

  await showSheet();

  await expectBlocks([
    [REPAYMENT_CHANGE, CLOCK_TEXT, 'YOU ENTERED', '$60.00', ROW, DISMISS],
  ]);
});

test('[LEDGER-387.1] leaves the amount and who paid whom out when the currency is not supported', async () => {
  const brisbane = await startWithDinner();

  await receiveEvents(
    brisbane,
    uploadedHere(await repaid(stamped(1), { currency: 'XYZ' })),
  );
  expect((await unapplied()).map(({ reason }) => reason)).toEqual(['currency']);

  await showSheet();

  await expectBlocks([
    [NOT_ADDED, OTHER_TEXT, 'YOU ENTERED', 'Oct 30, 2026', DISMISS],
  ]);
});

test('[LEDGER-387.1] shows a refused permanent deletion with the repayment alone, and the repayment stays', async () => {
  const { brisbane, id } = await startWithRepayment();

  await receiveEvents(brisbane, uploadedHere(erased(ahead(), id), LATER));

  await showSheet();

  await expectBlocks([
    [REPAYMENT_CHANGE, CLOCK_TEXT, 'REPAYMENT', ROW, DISMISS],
  ]);
  expect(await storedIn('Brisbane')).toHaveLength(1);
});

test('[LEDGER-387.1] names who paid whom as they are called now', async () => {
  const brisbane = await startWithDinner();
  await recordTaylors();
  await refuseOwn(brisbane);
  await goBackFrom('Brisbane');
  await renameInGroup('Brisbane', 'Casey', 'Cass');

  await showSheet();

  await waitFor(() =>
    expect(blocks().map(contentOf)).toEqual([
      ['YOU ENTERED', '$50.00', 'You paid Cass', 'Oct 30, 2026'],
    ]),
  );
});

test('[GROUPS-172.4] shows a repayment event refused for its structure with a heading, the sentence and Dismiss alone', async () => {
  const brisbane = await startWithDinner();
  const { Taylor } = await members('Brisbane');

  await receiveEvents(
    brisbane,
    uploadedHere(await repaid(stamped(1), { receiver: Taylor })),
  );
  expect((await unapplied()).map(({ reason }) => reason)).toEqual([
    'structure',
  ]);

  await showSheet();

  await expectBlocks([[UNREADABLE_CHANGE, OTHER_TEXT, DISMISS]]);
});
