import { fireEvent, waitFor, within } from '@testing-library/react-native';
import type { SyncStamp } from '@shared-expense/domain';
import { listRepayments } from '../../src/ledger';
import { readGroupRepayments } from '../../src/ledger/repayment-changes';
import { snapshotRecords } from '../../src/sync/records';
import { showGroup } from './group-balances-app';
import { goBackFrom, screenOf } from './group-details-app';
import { nameOf } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  REPAYMENT,
  editRepayment,
  recordRepayment,
  repaymentLines,
  repaymentRowsOn,
  repaymentScreen,
} from './ledger-repayment-app';
import type { ExpenseTab } from './ledger-trash-app';
import { settle } from './shell-appearance-app';
import {
  LATER,
  MINUTE,
  appDatabase,
  at,
  groupId,
  members,
  receive,
  stamped,
  startShared,
} from './sync-app';
import { KEEP_CURRENT, MARK, USE_MINE, addDinner } from './sync-conflict-app';

// The sync spec's repayment scenarios on a phone (SYNC-389.3, SYNC-420.1 to SYNC-427.3, SYNC-487.1):
// Brisbane is a shared ledger of Taylor, Casey and Blake, phone-a is this phone and the
// clock stands at T+60000 (sync-app). Dinner is 100.01 USD that Casey pays, split between
// Blake, Taylor and Casey, so with nothing else Taylor owes 33.34.

/** T+120000, T+150000 and T+180000 of the scenarios: LATER is T+60000. */
export const T120 = LATER + MINUTE;
export const T150 = LATER + 90_000;
export const T180 = LATER + 2 * MINUTE;

/** The ID of "別支手機的還款". */
export const PAYBACK = 'b0000000-0000-4000-8000-0000000000a1';
/** A member ID no member or former member of Brisbane has. */
export const STRANGER = 'c0000000-0000-4000-8000-0000000000c9';

/** The first line of the row of a repayment Taylor pays Casey. */
export const ROW = 'You paid Casey';
/** Your net on Brisbane's screen with Dinner alone, and with Dinner and 50.00 that Taylor paid Casey. */
export const OWE = ['You owe: $33.34'];
export const OWED = ["You're owed: $16.66"];

export const DINNER_BALANCES = [
  'Taylor (You)',
  'Owes $33.34',
  'Paid $0.00 · Share $33.34',
  'Casey',
  'Is Owed $66.68',
  'Paid $100.01 · Share $33.33',
  'Blake',
  'Owes $33.34',
  'Paid $0.00 · Share $33.34',
];

/** Balances with Dinner and 50.00 that Taylor paid Casey. */
export const REPAID_BALANCES = [
  'Taylor (You)',
  'Is Owed $16.66',
  'Paid $0.00 · Share $33.34',
  'Repaid $50.00 · Received $0.00',
  'Casey',
  'Is Owed $16.68',
  'Paid $100.01 · Share $33.33',
  'Repaid $0.00 · Received $50.00',
  'Blake',
  'Owes $33.34',
  'Paid $0.00 · Share $33.34',
];

/** A repayment's money: 5000 USD that Taylor pays Casey, unless `changes` says otherwise. */
export async function paid(changes: Record<string, unknown> = {}) {
  const ids = await members('Brisbane');
  return {
    amountMinor: 5000,
    currency: 'USD',
    payer: ids.Taylor,
    receiver: ids.Casey,
    ...changes,
  };
}

/** An event of a repayment that changes units, each with the base given for it, if any. */
export const repaymentEvent = (
  id: string,
  stamp: SyncStamp,
  values: Record<string, unknown>,
  bases: Record<string, SyncStamp> = {},
) => ({
  version: 1,
  stamp,
  type: 'repayment',
  id,
  units: Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      name in bases ? { value, base: bases[name] } : { value },
    ]),
  ),
});

/** The first event of phone-b's repayment: its three units, stamped T+120000/0/phone-b unless given. */
export const repaid = async (
  stamp = at(T120),
  money: Record<string, unknown> = {},
  id = PAYBACK,
  date = '2026-10-30',
) =>
  repaymentEvent(id, stamp, {
    date,
    money: await paid(money),
    trashed: false,
  });

/** phone-b changes the repayment's amount to 6000, at T+180000 and on top of its first event. */
export const raised = async (stamp = at(T180), id = PAYBACK) =>
  repaymentEvent(
    id,
    stamp,
    { money: await paid({ amountMinor: 6000 }) },
    { money: at(T120) },
  );

/** phone-b moves the repayment to the trash, at T+150000 and on top of `base`. */
export const binned = (stamp = at(T150), base = at(T120), id = PAYBACK) =>
  repaymentEvent(id, stamp, { trashed: true }, { trashed: base });

/** phone-b restores the repayment, at T+180000 and on top of `base`. */
export const unbinned = (stamp = at(T180), base = at(T150), id = PAYBACK) =>
  repaymentEvent(id, stamp, { trashed: false }, { trashed: base });

export const erased = (stamp = at(T180), id = PAYBACK) => ({
  version: 1,
  stamp,
  type: 'repayment',
  id,
  deleted: true,
});

/** The record with this ID in the snapshot the phone would make of the group now, if it has one. */
export const kept = async (group: string, id = PAYBACK) =>
  (await snapshotRecords(appDatabase(), await groupId(group))).find(
    (record) => record.id === id,
  );

/** The repayments the phone has stored for the group, in the order they were saved. */
export const storedIn = async (group: string) =>
  listRepayments(appDatabase(), await groupId(group));

/** The repayments the phone has stored for the group, those in the trash too, with whether each is. */
export const storedWithTrashIn = async (group: string) =>
  readGroupRepayments(appDatabase(), await groupId(group));

/** Starts with shared Brisbane and Dinner, whose event is T+60000/0/phone-a; gives Brisbane's ID. */
export async function startWithDinner() {
  await startShared();
  await addDinner();
  return groupId('Brisbane');
}

/**
 * "Taylor 的還款": records in Brisbane's New Repayment that you paid Casey 50.00, unless
 * `input` says otherwise. After Dinner its event is T+60000/1/phone-a. Gives the stored
 * repayment.
 */
export async function recordTaylors(
  input: Parameters<typeof recordRepayment>[1] = {},
) {
  await recordRepayment('Brisbane', { to: 'Casey', amount: '50.00', ...input });
  const last = (await storedIn('Brisbane')).at(-1);
  if (last === undefined) throw new Error('No repayment was stored');
  return last;
}

/** "把還款改成 60.00": Edit Repayment, the amount, Save. Ends on the details. */
export const changeTo60 = () =>
  editRepayment('Brisbane', ROW, { amount: '60.00' });

/**
 * "別支手機的 90.00": phone-b changes the money of the repayment `id` to 9000 USD that
 * Taylor pays Casey, at T+120000 and on top of the event that recorded it, so it has not
 * seen a change this phone made after that. `base` null writes it with no base.
 */
export const ninety = async (
  id: string,
  stamp = at(T120),
  base: SyncStamp | null = stamped(1),
  money: Record<string, unknown> = {},
) =>
  repaymentEvent(
    id,
    stamp,
    { money: await paid({ amountMinor: 9000, ...money }) },
    base ? { money: base } : {},
  );

// A repayment that needs review (SYNC-424.2, LEDGER-384.1 to LEDGER-386.1, GROUPS-197.1)

/** What the mark's block on a repayment's details says under its first line (LEDGER-385.2). */
export const REPAYMENT_MARK_TEXT =
  'This repayment was changed on another phone before your change reached it. Choose which version to keep.';

/** The mark's block of "Taylor 的還款" once it was changed to 60.00 and replaced by 90.00. */
export const BLOCK_90_60 = [
  MARK,
  REPAYMENT_MARK_TEXT,
  'CURRENT',
  '$90.00',
  ROW,
  'YOURS',
  '$60.00',
  ROW,
  KEEP_CURRENT,
  USE_MINE,
];

/** What the button in a group's notices says when `count` of its repayments need review (GROUPS-197.1). */
export const repaymentsToReview = (count: number) =>
  count === 1 ? '1 repayment needs review' : `${count} repayments need review`;

/** The first lines of the repayment rows on the group's screen that show the mark, top to bottom. */
export const markedRepayments = (group: string) =>
  repaymentRowsOn(group)
    .filter((row) => linesIn(row).includes(MARK))
    .map((row) => linesIn(row)[0]);

/** The button on the group's screen that counts its repayments to review, if it shows one. */
export const repaymentReviewButton = (group: string) =>
  within(screenOf(group))
    .queryAllByRole('button')
    .find((button) => /^\d+ repayments? needs? review$/.test(nameOf(button)));

/**
 * Shows the group's screen and waits until it says that exactly the repayments whose rows
 * start with `titles` need review: the mark on their rows, top to bottom, and their number
 * in the group's notices, or no such button when there are none.
 */
export async function expectRepaymentsToReview(
  group: string,
  titles: string[],
) {
  await showGroup(group);
  await waitFor(() => expect(markedRepayments(group)).toEqual(titles));
  const button = repaymentReviewButton(group);
  expect(button === undefined ? undefined : nameOf(button)).toBe(
    titles.length === 0 ? undefined : repaymentsToReview(titles.length),
  );
}

/** The lines the details open on the tab show above "<payer> paid <receiver>" and the amount: the mark's block, or none. */
export function repaymentBlock(on: ExpenseTab = 'Groups') {
  const lines = repaymentLines(on);
  const end = lines.lastIndexOf(USE_MINE);
  return end < 0 ? [] : lines.slice(0, end + 1);
}

/** The two lines the block shows under CURRENT and under YOURS. */
export function repaymentSides(on: ExpenseTab = 'Groups') {
  const lines = repaymentBlock(on);
  const side = (heading: string) => {
    const from = lines.indexOf(heading);
    return from < 0 ? undefined : lines.slice(from + 1, from + 3);
  };
  return { current: side('CURRENT'), yours: side('YOURS') };
}

/** The button named `name` of the mark's block on the details open on the tab. */
export const repaymentBlockButton = (name: string, on: ExpenseTab = 'Groups') =>
  within(repaymentScreen(on))
    .queryAllByRole('button')
    .find((button) => nameOf(button) === name);

/** Presses that button and lets the save, if any, finish. Fails while the block does not show it. */
export async function pressInRepaymentBlock(
  name: string,
  on: ExpenseTab = 'Groups',
) {
  await waitFor(() => expect(repaymentBlockButton(name, on)).toBeDefined());
  await fireEvent.press(repaymentBlockButton(name, on)!);
  await settle();
}

/**
 * "需要確認的還款": Dinner, Taylor's repayment, changed to 60.00, and phone-b's 90.00 that
 * has not seen that change. Ends on Brisbane's screen; gives Brisbane's ID, the
 * repayment's ID and the app.
 */
export async function overriddenRepayment() {
  const app = await startShared();
  await addDinner();
  const brisbane = await groupId('Brisbane');
  const { id } = await recordTaylors();
  await changeTo60();
  await goBackFrom(REPAYMENT);
  await receive(brisbane, await ninety(id));
  return { app, brisbane, id };
}

/**
 * Leaves the repayment as a build from before repayments synced kept it: stored for its
 * group, with no record and no event to send (SYNC-427.3).
 */
export async function asRecordedBeforeSync(id: string) {
  await appDatabase().transaction(async (transaction) => {
    await transaction.run(
      `DELETE FROM sync_outbox WHERE json_extract(content, '$.type') = 'repayment'
         AND json_extract(content, '$.id') = ?`,
      [id],
    );
    await transaction.run(
      "DELETE FROM sync_records WHERE type = 'repayment' AND id = ?",
      [id],
    );
  });
}

/**
 * Leaves the group as a build from before repayments synced kept what it received: the
 * records of its repayments, and no stored repayment (SYNC-487.1).
 */
export const asReceivedBeforeSync = async (group: string) =>
  appDatabase().run('DELETE FROM repayments WHERE spaceId = ?', [
    await groupId(group),
  ]);
