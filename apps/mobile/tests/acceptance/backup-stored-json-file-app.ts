import * as fs from 'node:fs';
import * as path from 'node:path';
import { listGroups, type Group } from '../../src/groups';
import { listExpenses, saveExpense } from '../../src/ledger/expenses';
import {
  readRepayment,
  saveRepayment,
  updateRepayment,
} from '../../src/ledger/repayments';
import type { LocalIdentity } from '../../src/shell';
import type { Database } from '../../src/storage';
import {
  applySyncEvents,
  listUnsentSyncEvents,
  shareGroup,
} from '../../src/sync';
import {
  CANNOT_USE_FILE,
  REPLACE,
  alertsShown,
  chooseFile,
  dataIn,
  edited,
  exportFrom,
  fileWith,
  newPhone,
  nextAlert,
  startOn,
  writeData,
  writeSamsData,
  type Phone,
} from './backup-app';
import { rowsIn, type Stored } from './backup-stored-json-app';
import { settle } from './shell-appearance-app';
import { MINUTE, PHONE, at, changed, created, relayed } from './sync-app';
import { HOUR } from './sync-unapplied-app';

// The export file the tests of a shared ledger's stored texts edit (BACKUP-58.1, BACKUP-59.1,
// BACKUP-61.1, BACKUP-62.1): a phone's data that holds each of those texts,
// exported by the app itself, with where each text is in the file, and what a test expects
// of Import Data once it has edited one. The test file puts backup-app in place of the
// phone's storage, as backup-stored-json-strict.test.tsx does. It is a helper of its own,
// beside backup-stored-json-app.ts, because tests that start no backup phone import that one.

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
export const T = Date.parse('2026-11-18T06:32:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

/** The ID the event of Casey's phone that is not applied names its record by, before NUL and x. */
export const LUNCH = 'b0000000-0000-4000-8000-000000000002';

// The export file

/** Does `work` on the phone's data while the app is closed, with the phone's clock at `ms`. */
async function onPhone<R>(
  on: Phone,
  ms: number,
  work: (database: Database, identity: LocalIdentity) => Promise<R>,
): Promise<R> {
  jest.useFakeTimers();
  jest.setSystemTime(ms);
  let result: R | undefined;
  await writeData(on, {}, async (database, identity) => {
    result = await work(database, identity);
  });
  return result as R;
}

export async function brisbaneIn(database: Database): Promise<Group> {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === 'Brisbane',
  );
  if (group === undefined) throw new Error('No group named Brisbane');
  return group;
}

export const memberOf = (group: Group, name: string) =>
  group.members.find((member) => member.name === name)!.id;

/** An amount in USD that Casey pays and Taylor and Casey share, as an expense's money unit. */
export function moneyOf(brisbane: Group, amountMinor: number) {
  const casey = memberOf(brisbane, 'Casey');
  const half = Math.floor(amountMinor / 2);
  return {
    amountMinor,
    currency: 'USD',
    payments: [{ participant: casey, amountMinor }],
    shares: [
      {
        participant: memberOf(brisbane, 'Taylor'),
        amountMinor: amountMinor - half,
      },
      { participant: casey, amountMinor: half },
    ],
  };
}

/** Saves the expense of Brisbane titled `title` with these changes, as its form does. */
async function saveOver(
  database: Database,
  identity: LocalIdentity,
  title: string,
  changes: { title?: string; amountMinor?: number },
) {
  const brisbane = await brisbaneIn(database);
  const original = (await listExpenses(database, brisbane.id)).find(
    (expense) => expense.title === title,
  )!;
  await saveExpense(
    database,
    identity,
    {
      title: original.title,
      amountMinor: original.amountMinor,
      currency: original.currency,
      date: original.date,
      note: original.note,
      categoryId: original.category.id,
      ...changes,
    },
    original,
    {
      groupId: brisbane.id,
      payerId: original.payments[0].participant,
      participants: original.shares.map((share) => share.participant),
    },
  );
}

let exported: { name: string; bytes: Buffer } | undefined;

/**
 * An export file of Taylor's phone, device `phone-a`, exported once for the whole test file;
 * each test gets a copy. Brisbane has Casey and Blake, Dinner of 100.01 USD on 2026-11-18,
 * Brunch of 60.00 USD the day before and a repayment of 20.00 USD from Taylor to Casey, and
 * is a shared ledger since T. A minute later Taylor changed Brunch to 80.00 and the
 * repayment to 30.00: two events waiting to upload. A minute after that the phone applied
 * what `phone-b` wrote: Brunch at 90.00 and the repayment at 40.00, each based on the amount
 * Taylor's change was based on, so both need review (LEDGER-152.5, LEDGER-385.2) and the
 * phone records its own money change for each; and an event that names an expense by LUNCH,
 * NUL and x, which is not applied for its structure (SYNC-451.1) and leaves a record
 * (SYNC-31.2). Then Taylor titled Dinner "Supper", and that event came back not applied
 * for its clock (SYNC-9.1): a change not applied (SYNC-350.1), taken back (SYNC-351.1).
 */
export async function taylorsFile(): Promise<string> {
  if (exported === undefined) {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    let brunch = '';
    let twenty = '';
    let seeded: ReturnType<typeof at> | undefined;
    let seededTwenty: ReturnType<typeof at> | undefined;
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
        expenses: [
          {
            title: 'Dinner',
            amount: '100.01',
            date: '2026-11-18',
            group: 'Brisbane',
          },
          {
            title: 'Brunch',
            amount: '60',
            date: '2026-11-17',
            group: 'Brisbane',
          },
        ],
      },
      async (database) => {
        const brisbane = await brisbaneIn(database);
        await saveRepayment(database, {
          spaceId: brisbane.id,
          date: '2026-11-18',
          amountMinor: 2000,
          currency: 'USD',
          payer: memberOf(brisbane, 'Taylor'),
          receiver: memberOf(brisbane, 'Casey'),
        });
        await shareGroup(database, { groupId: brisbane.id, device: PHONE });
        const stamped = async (type: string, id: string) => {
          const [{ record }] = await database.all<{ record: string }>(
            'SELECT record FROM sync_records WHERE type = ? AND id = ?',
            [type, id],
          );
          return (
            JSON.parse(record) as {
              units: { money: { stamp: ReturnType<typeof at> } };
            }
          ).units.money.stamp;
        };
        [{ id: twenty }] = await database.all<{ id: string }>(
          'SELECT id FROM repayments',
        );
        seededTwenty = await stamped('repayment', twenty);
        brunch = (await listExpenses(database, brisbane.id)).find(
          (expense) => expense.title === 'Brunch',
        )!.id;
        seeded = await stamped('expense', brunch);
      },
    );
    await onPhone(taylors, T + MINUTE, async (database, identity) => {
      await saveOver(database, identity, 'Brunch', { amountMinor: 8000 });
      const opened = (await readRepayment(database, twenty))!;
      await updateRepayment(
        database,
        twenty,
        { ...opened, amountMinor: 3000 },
        { values: opened, units: opened.units },
      );
    });
    const then = T + 2 * MINUTE;
    await onPhone(taylors, then, async (database) => {
      const brisbane = await brisbaneIn(database);
      const food = (await listExpenses(database, brisbane.id))[0].category;
      await applySyncEvents(
        database,
        brisbane.id,
        [
          changed(
            'expense',
            brunch,
            at(then),
            { money: moneyOf(brisbane, 9000) },
            { money: seeded! },
          ),
          changed(
            'repayment',
            twenty,
            at(then, 1),
            {
              money: {
                amountMinor: 4000,
                currency: 'USD',
                payer: memberOf(brisbane, 'Taylor'),
                receiver: memberOf(brisbane, 'Casey'),
              },
            },
            { money: seededTwenty! },
          ),
          created('expense', `${LUNCH}\u0000x`, at(then, 2), {
            title: 'Lunch',
            date: '2026-11-18',
            note: null,
            category: { id: food.id, name: food.name, color: food.color },
            money: moneyOf(brisbane, 10001),
            trashed: false,
          }),
        ].map((content) => relayed(content)),
      );
    });
    await onPhone(taylors, T + 3 * MINUTE, async (database, identity) => {
      await saveOver(database, identity, 'Dinner', { title: 'Supper' });
      const own = (await listUnsentSyncEvents(database)).filter(
        ({ content }) =>
          'units' in content &&
          (content.units as { title?: { value: unknown } }).title?.value ===
            'Supper',
      );
      expect(own).toHaveLength(1);
      const [{ id, groupId, content }] = own;
      await applySyncEvents(database, groupId, [
        relayed(content, {
          id,
          device: PHONE,
          receivedAtMs: content.stamp.ms - HOUR,
        }),
      ]);
    });
    const { file } = await exportFrom(taylors, iso(T + 5 * MINUTE));
    exported = { name: path.basename(file), bytes: fs.readFileSync(file) };
  }
  return fileWith(exported.name, exported.bytes);
}

/** That file with Brisbane a read-only copy, as the phone records one (SYNC-302.1). */
export const asACopy = (file: string) =>
  edited(file, "UPDATE sync_groups SET readOnly = 'left'");

/**
 * That file with Taylor's event that changed Brunch's amount confirmed by the API and still
 * kept (SYNC-161.1): no longer an event waiting to upload, and UNSENT_EVENT still picks it.
 */
export function withConfirmed(file: string) {
  const confirmed = edited(
    file,
    `INSERT INTO sync_uploaded_events (eventId)
      SELECT id FROM sync_outbox WHERE ${UNSENT_EVENT.where}`,
  );
  expect(
    rowsIn(
      confirmed,
      `SELECT count(*) AS kept FROM sync_outbox
        WHERE id IN (SELECT eventId FROM sync_uploaded_events WHERE resendPosition IS NULL)
          AND ${UNSENT_EVENT.where}`,
    ),
  ).toEqual([{ kept: 1 }]);
  return confirmed;
}

// The stored texts, each the one text of the file its condition picks

export const DINNERS_RECORD: Stored = {
  table: 'sync_records',
  column: 'record',
  where:
    "type = 'expense' AND id = (SELECT id FROM expenses WHERE title = 'Dinner')",
};
/** Taylor's event waiting to upload that changed Brunch's amount to 80.00. */
export const UNSENT_EVENT: Stored = {
  table: 'sync_outbox',
  column: 'content',
  where: `content LIKE '%"type":"expense"%' AND content LIKE '%"amountMinor":8000%'`,
};
/** Taylor's event that titled Dinner "Supper", in the record it left as a change not applied. */
export const OWN_NOT_APPLIED: Stored = {
  table: 'sync_refusals',
  column: 'content',
  where: 'position IN (SELECT refusal FROM sync_unapplied)',
};
/** The event of Casey's phone, in the record it left: no change not applied of this phone. */
export const OTHERS_NOT_APPLIED: Stored = {
  table: 'sync_refusals',
  column: 'content',
  where: 'position NOT IN (SELECT refusal FROM sync_unapplied)',
};

/** Each text with its name; `flat` where none of its values is an object or a list. */
export const TEXTS: [name: string, stored: Stored, flat?: boolean][] = [
  ["the content of Dinner's record", DINNERS_RECORD],
  [
    "the received result beside Brunch's record",
    {
      table: 'sync_received',
      column: 'state',
      where:
        "type = 'expense' AND id = (SELECT id FROM expenses WHERE title = 'Brunch')",
    },
  ],
  [
    'the own money change recorded for Brunch',
    {
      table: 'sync_own_money',
      column: 'money',
      where: "expenseId = (SELECT id FROM expenses WHERE title = 'Brunch')",
    },
  ],
  [
    'the own money change recorded for the repayment',
    { table: 'repayments', column: 'ownMoney', where: 'ownMoney IS NOT NULL' },
    true,
  ],
  ['the content of an event waiting to upload', UNSENT_EVENT],
  ["the content of this phone's event not applied", OWN_NOT_APPLIED],
  ["the content of another phone's event not applied", OTHERS_NOT_APPLIED],
];

/** The stamp of the own money change recorded for Brunch, a text of its own (SYNC-129.1). */
export const OWN_STAMP: Stored = {
  table: 'sync_own_money',
  column: 'stamp',
  where: "expenseId = (SELECT id FROM expenses WHERE title = 'Brunch')",
};
/** The stamp of the own money change recorded for the repayment (SYNC-424.1). */
export const OWN_REPAYMENT_STAMP: Stored = {
  table: 'repayments',
  column: 'ownMoneyStamp',
  where: 'ownMoney IS NOT NULL',
};
/** The creation stamp recorded beside Dinner's record. */
export const DINNERS_CREATION: Stored = {
  ...DINNERS_RECORD,
  column: 'created',
};

/**
 * The two stamps of own money changes, each with its name and the text the app wrote: Taylor
 * changed Brunch and then the repayment in the same millisecond, a minute after T.
 */
export const OWN_STAMPS: [name: string, stored: Stored, written: string][] = [
  [
    'the stamp of the own money change recorded for Brunch',
    OWN_STAMP,
    `{"ms":${T + MINUTE},"counter":0,"device":"${PHONE}"}`,
  ],
  [
    'the stamp of the own money change recorded for the repayment',
    OWN_REPAYMENT_STAMP,
    `{"ms":${T + MINUTE},"counter":1,"device":"${PHONE}"}`,
  ],
];

export const textIn = (file: string, { table, column, where }: Stored) => {
  const rows = rowsIn<{ text: string }>(
    file,
    `SELECT ${column} AS text FROM ${table} WHERE ${where}`,
  );
  expect(rows).toHaveLength(1);
  return rows[0].text;
};

// The import

/** Picks `file` on `phone`, which has Sam's data, and expects the alert and the data as it was. */
export async function expectCannotUse(phone: Phone, file: string) {
  await writeSamsData(phone);
  await startOn(phone);
  const before = dataIn(phone.database);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
}

/** Picks `file` on `phone`, a new one, and expects the app to ask before it replaces the data. */
export async function expectReplace(phone: Phone, file: string) {
  await startOn(phone);

  await chooseFile(file);

  expect((await nextAlert(1))[0]).toBe(REPLACE);
}
