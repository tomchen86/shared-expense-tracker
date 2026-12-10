import { waitFor } from '@testing-library/react-native';
import { showGroup } from './group-balances-app';
import { alertsShown } from './group-details-app';
import { openRepayment } from './ledger-repayment-app';
import { restart } from './ledger-expense-app';
import { appDatabase, eachTestGetsAPhone, unsent } from './sync-app';
import { MARK, USE_MINE } from './sync-conflict-app';
import {
  BLOCK_90_60,
  ROW,
  overriddenRepayment,
  pressInRepaymentBlock,
  repaymentBlock,
  storedWithTrashIn,
} from './sync-repayment-app';

// Runs on iOS. Brisbane is a shared ledger of Taylor, Casey and Blake with Dinner, phone-a
// is this phone (sync-app, sync-repayment-app). Taylor's repayment needs review: its amount
// was changed to 60.00 here and replaced by phone-b's 90.00. The tests press Use Mine while
// the details still show what they last read, after something changed underneath that the
// screen has not drawn yet, and read what the app saved (SYNC-441.1).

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

eachTestGetsAPhone('sync-repayment-use-mine-');

/** Writes to the phone's data under the open screens, which nothing tells to read again. */
type Write = (brisbane: string, id: string) => Promise<unknown>;

test.each<[string, Write, Write]>([
  [
    'its group became a read-only copy',
    (brisbane) =>
      appDatabase().run(
        "UPDATE sync_groups SET readOnly = 'not-a-member' WHERE groupId = ?",
        [brisbane],
      ),
    (brisbane) =>
      appDatabase().run(
        'UPDATE sync_groups SET readOnly = NULL WHERE groupId = ?',
        [brisbane],
      ),
  ],
  [
    'its group was archived',
    (brisbane) =>
      appDatabase().run('UPDATE groups SET archived = 1 WHERE id = ?', [
        brisbane,
      ]),
    (brisbane) =>
      appDatabase().run('UPDATE groups SET archived = 0 WHERE id = ?', [
        brisbane,
      ]),
  ],
  [
    'it was moved to the trash',
    (_brisbane, id) =>
      appDatabase().run('UPDATE repayments SET trashOrder = 1 WHERE id = ?', [
        id,
      ]),
    (_brisbane, id) =>
      appDatabase().run(
        'UPDATE repayments SET trashOrder = NULL WHERE id = ?',
        [id],
      ),
  ],
])(
  '[SYNC-441.1] saves nothing when Use Mine is pressed on a repayment after %s and before its details were drawn again, and forgets nothing: once that is undone it needs review again and Use Mine saves',
  async (_what, change, undo) => {
    const { app, brisbane, id } = await overriddenRepayment();
    await showGroup('Brisbane');
    await openRepayment('Brisbane', ROW);
    await waitFor(() => expect(repaymentBlock()).toContain(MARK));
    const events = await unsent();
    const shown = alertsShown().length;
    // Written under the open details, which nothing tells to read again: they still show
    // the block they last read, as in the moment before a change reaches the screen.
    await change(brisbane, id);

    await pressInRepaymentBlock(USE_MINE);

    expect(await unsent()).toEqual(events);
    expect(
      (await storedWithTrashIn('Brisbane')).map(
        ({ amountMinor }) => amountMinor,
      ),
    ).toEqual([9000]);
    expect(alertsShown()).toHaveLength(shown);

    // The phone's own money change and the mark are as they were: with the group or the
    // repayment as before, it needs review again, with the same two sides, and Use Mine saves.
    await undo(brisbane, id);
    await restart(app);
    await showGroup('Brisbane');
    await openRepayment('Brisbane', ROW);
    await waitFor(() => expect(repaymentBlock()).toEqual(BLOCK_90_60));
    await pressInRepaymentBlock(USE_MINE);
    await waitFor(async () =>
      expect(await unsent()).toHaveLength(events.length + 1),
    );
    expect(
      (await storedWithTrashIn('Brisbane')).map(
        ({ amountMinor }) => amountMinor,
      ),
    ).toEqual([6000]);
  },
);

test('[SYNC-441.1] [SYNC-425.1] still saves Use Mine when nothing changed underneath', async () => {
  await overriddenRepayment();
  await showGroup('Brisbane');
  await openRepayment('Brisbane', ROW);
  await waitFor(() => expect(repaymentBlock()).toContain(MARK));
  const events = (await unsent()).length;

  await pressInRepaymentBlock(USE_MINE);

  await waitFor(async () => expect(await unsent()).toHaveLength(events + 1));
  expect(
    (await storedWithTrashIn('Brisbane')).map(({ amountMinor }) => amountMinor),
  ).toEqual([6000]);
});
