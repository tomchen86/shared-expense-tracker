import * as fs from 'node:fs';
import * as path from 'node:path';
import { Alert } from 'react-native';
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
  removePhones,
  resetPhones,
  startOn,
  writeData,
  writeSamsData,
  type Phone,
} from './backup-app';
import {
  inFirstNested,
  readings,
  rewriteStored,
  rowsIn,
  writeKeysTwice,
  writtenTwice,
  type Stored,
} from './backup-stored-json-app';
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { MINUTE, PHONE, at, changed, created, relayed } from './sync-app';
import { HOUR } from './sync-unapplied-app';

// The texts a shared ledger stores as JSON are JSON to JSON.parse, or the file is not
// imported (BACKUP-58.1): the SQLite the app ships also reads JSON5, and the phone reads
// these texts as JSON.parse does. And an event this phone uploads, waiting or confirmed and
// still kept, names its record by an ID and carries a stamp, and one recorded as a change
// not applied writes no other ID or stamp (BACKUP-59.1). Each test here edits one stored text of an export file the app made, reads
// the edit back from the file, picks the file with Import Data, and reads the alert.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('./backup-app')>('./backup-app')
      .openPhoneDatabase(),
}));

jest.mock(
  '../../src/storage/expo-files',
  () =>
    jest.requireActual<typeof import('./backup-app')>('./backup-app')
      .phoneFiles,
);

// Not virtual, as in the expense form tests.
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

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

/** The ID the event of Casey's phone that is not applied names its record by, before NUL and x. */
const LUNCH = 'b0000000-0000-4000-8000-000000000002';

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
});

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

async function brisbaneIn(database: Database): Promise<Group> {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === 'Brisbane',
  );
  if (group === undefined) throw new Error('No group named Brisbane');
  return group;
}

const memberOf = (group: Group, name: string) =>
  group.members.find((member) => member.name === name)!.id;

/** An amount in USD that Casey pays and Taylor and Casey share, as an expense's money unit. */
function moneyOf(brisbane: Group, amountMinor: number) {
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
async function taylorsFile(): Promise<string> {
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
const asACopy = (file: string) =>
  edited(file, "UPDATE sync_groups SET readOnly = 'left'");

/**
 * That file with Taylor's event that changed Brunch's amount confirmed by the API and still
 * kept (SYNC-161.1): no longer an event waiting to upload, and UNSENT_EVENT still picks it.
 */
function withConfirmed(file: string) {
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

const DINNERS_RECORD: Stored = {
  table: 'sync_records',
  column: 'record',
  where:
    "type = 'expense' AND id = (SELECT id FROM expenses WHERE title = 'Dinner')",
};
/** Taylor's event waiting to upload that changed Brunch's amount to 80.00. */
const UNSENT_EVENT: Stored = {
  table: 'sync_outbox',
  column: 'content',
  where: `content LIKE '%"type":"expense"%' AND content LIKE '%"amountMinor":8000%'`,
};
/** Taylor's event that titled Dinner "Supper", in the record it left as a change not applied. */
const OWN_NOT_APPLIED: Stored = {
  table: 'sync_refusals',
  column: 'content',
  where: 'position IN (SELECT refusal FROM sync_unapplied)',
};
/** The event of Casey's phone, in the record it left: no change not applied of this phone. */
const OTHERS_NOT_APPLIED: Stored = {
  table: 'sync_refusals',
  column: 'content',
  where: 'position NOT IN (SELECT refusal FROM sync_unapplied)',
};

/** Each text with its name; `flat` where none of its values is an object or a list. */
const TEXTS: [name: string, stored: Stored, flat?: boolean][] = [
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

const textIn = (file: string, { table, column, where }: Stored) => {
  const rows = rowsIn<{ text: string }>(
    file,
    `SELECT ${column} AS text FROM ${table} WHERE ${where}`,
  );
  expect(rows).toHaveLength(1);
  return rows[0].text;
};

// Text that is not JSON: what it is written as, and whether SQLite reads it, as JSON5

type Writing = [name: string, write: (text: string) => string, json5: boolean];

const NOT_JSON: Writing = ['the text not json', () => 'not json', false];
const EMPTY: Writing = ['empty text', () => '', false];
const BARE_KEY: Writing = [
  'written with no quotation marks around its first key',
  (text) => text.replace(/^\{"(\w+)":/, '{$1:'),
  true,
];
const NESTED_COMMA: Writing = [
  'written with a comma before the end of its first value that is an object or a list',
  (text) =>
    inFirstNested(text, (inner) => `${inner.slice(0, -1)},${inner.slice(-1)}`),
  true,
];

/** The milliseconds of the first stamp in Dinner's record, as the app wrote them. */
const MS = `"ms":${T}`;
const withMs = (written: string) => (text: string) =>
  text.replace(MS, `"ms":${written}`);

/** More ways to write the content of Dinner's record that JSON5 has and JSON has not. */
const JSON5_WRITINGS: Writing[] = [
  [
    'written with single quotation marks around its first key',
    (text) => text.replace(/^\{"(\w+)":/, "{'$1':"),
    true,
  ],
  [
    'written with a comma before its last }',
    (text) => `${text.slice(0, -1)},}`,
    true,
  ],
  [
    'written with a comment before its last }',
    (text) => `${text.slice(0, -1)}/*x*/}`,
    true,
  ],
  [
    "written with 'expense' in single quotation marks",
    (text) => text.replace('"expense"', "'expense'"),
    true,
  ],
  ['written with a + before a number', withMs(`+${T}`), true],
  ['written with a number in hexadecimal', withMs(`0x${T.toString(16)}`), true],
  ['written with nothing after a decimal point', withMs(`${T}.`), true],
  ['written with NaN for a number', withMs('NaN'), true],
  ['written with Infinity for a number', withMs('Infinity'), true],
  ['written after a no-break space', (text) => `\u00a0${text}`, true],
  ['written before a no-break space', (text) => `${text}\u00a0`, true],
  ['written after a byte order mark', (text) => `\ufeff${text}`, true],
  ['written after a vertical tab', (text) => `\u000b${text}`, true],
];

/**
 * iOS reads a text up to its first NUL, and so does SQLite's json_valid: both see only the
 * JSON. The whole text, which Android reads, is not JSON.
 */
const BEFORE_NUL: Writing = [
  'written before NUL and x',
  (text) => `${text}\u0000x`,
  true,
];

const NOT_JSON_CASES: [string, string, Stored, Writing][] = [
  ...TEXTS.flatMap(([name, stored, flat]) =>
    [
      NOT_JSON,
      EMPTY,
      BARE_KEY,
      ...(flat ? [] : [NESTED_COMMA]),
      BEFORE_NUL,
    ].map((writing): [string, string, Stored, Writing] => [
      name,
      writing[0],
      stored,
      writing,
    ]),
  ),
  ...JSON5_WRITINGS.map((writing): [string, string, Stored, Writing] => [
    TEXTS[0][0],
    writing[0],
    DINNERS_RECORD,
    writing,
  ]),
];

/** Writes the text as `writing` says, and expects JSON.parse and SQLite to read the edit as it says. */
function write(file: string, stored: Stored, [, edit, json5]: Writing) {
  const before = textIn(file, stored);
  expect(readings(before)).toEqual({ json: true, json5: true });
  const written = rewriteStored(file, stored, [], edit);
  expect(written).not.toBe(before);
  expect(readings(written)).toEqual({ json: false, json5 });
}

// The import

/** Picks `file` on a phone with Sam's data, and expects the alert and the data as it was. */
async function expectCannotUse(file: string) {
  await writeSamsData(phone);
  await startOn(phone);
  const before = dataIn(phone.database);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
}

/** Picks `file` on a new phone, and expects the app to ask before it replaces the data. */
async function expectReplace(file: string) {
  await startOn(phone);

  await chooseFile(file);

  expect((await nextAlert(1))[0]).toBe(REPLACE);
}

test.each(NOT_JSON_CASES)(
  '[BACKUP-58.1] writes nothing and says the file cannot be used when %s is %s',
  async (_text, _how, stored, writing) => {
    const file = await taylorsFile();
    write(file, stored, writing);

    await expectCannotUse(file);
  },
);

test('[BACKUP-58.1] writes nothing and says the file cannot be used when the content of a record of a read-only copy is the text not json', async () => {
  const file = asACopy(await taylorsFile());
  write(file, DINNERS_RECORD, NOT_JSON);

  await expectCannotUse(file);
});

test('[BACKUP-58.1] writes nothing and says the file cannot be used when the content of an event the API has confirmed and the phone still keeps is the text not json', async () => {
  const file = withConfirmed(await taylorsFile());
  write(file, UNSENT_EVENT, NOT_JSON);

  await expectCannotUse(file);
});

test('[BACKUP-58.1] [BACKUP-59.1] asks to replace for that file in which the API has confirmed an event of this phone and the phone still keeps it', async () => {
  await expectReplace(withConfirmed(await taylorsFile()));
});

test('[BACKUP-58.1] [BACKUP-59.1] asks to replace for the file as the app exported it, which holds each of the texts and an event another phone uploaded that names its record by an ID with NUL', async () => {
  const file = await taylorsFile();
  for (const [, stored] of TEXTS)
    expect(readings(textIn(file, stored)).json).toBe(true);
  expect(JSON.parse(textIn(file, OTHERS_NOT_APPLIED))).toMatchObject({
    id: `${LUNCH}\u0000x`,
    stamp: { device: 'phone-b' },
  });
  expect(JSON.parse(textIn(file, DINNERS_RECORD))).toMatchObject({
    type: 'expense',
    units: { title: { value: 'Dinner', stamp: { ms: T } } },
  });
  expect(textIn(file, DINNERS_RECORD)).toContain(MS);

  await expectReplace(file);
});

test('[BACKUP-58.1] [BACKUP-59.1] asks to replace for that file with Brisbane a read-only copy', async () => {
  const file = asACopy(await taylorsFile());
  expect(rowsIn(file, 'SELECT readOnly FROM sync_groups')).toEqual([
    { readOnly: 'left' },
  ]);

  await expectReplace(file);
});

test.each(TEXTS)(
  '[BACKUP-58.1] asks to replace when %s is the same JSON written over several lines, with spaces, a tab and a carriage return around it',
  async (_name, stored) => {
    const file = await taylorsFile();
    const before = textIn(file, stored);
    const written = rewriteStored(
      file,
      stored,
      [],
      (text) => ` \t\r\n${JSON.stringify(JSON.parse(text), null, 2)}\n`,
    );
    expect(written).not.toBe(before);
    expect(written).toMatch(/^ \t\r\n\{\n {2}"/);
    expect(JSON.parse(written)).toEqual(JSON.parse(before));

    await expectReplace(file);
  },
);

test.each<[string, Stored, string]>([
  [
    "the content of another phone's event not applied is null",
    OTHERS_NOT_APPLIED,
    'null',
  ],
  [
    "the content of Dinner's record is the JSON text units",
    DINNERS_RECORD,
    '"units"',
  ],
])(
  '[BACKUP-58.1] asks to replace when %s, which is JSON',
  async (_what, stored, text) => {
    const file = await taylorsFile();
    expect(rewriteStored(file, stored, [], () => text)).toBe(text);

    await expectReplace(file);
  },
);

// A stored list filter is no text of BACKUP-58.1: its table's CHECK already takes only JSON
// (BACKUP-16.7), and JSON of a form the app does not write reads as no filter (LEDGER-416.1).

/** SQL that stores, for Brisbane's list, the current filter and the saved filters given as SQL values. */
const listFilters = (current: string, saved: string) =>
  `INSERT INTO expense_list_orders (spaceId, sortOrder, currentFilter, savedFilters)
    VALUES ((SELECT id FROM groups), 'newest', ${current}, ${saved})`;
const NO_FILTER = `'{"categories":[],"ledgers":[],"payers":[],"paidByMe":false,"min":"","max":"","currency":""}'`;

test.each([
  [
    'the current filter of a list is written with no quotation marks around its keys',
    listFilters(
      `'{categories:[],ledgers:[],payers:[],paidByMe:false,min:"",max:"",currency:""}'`,
      "'[]'",
    ),
  ],
  [
    'the saved filters of a list are written with a comma after the last one',
    listFilters('NULL', "'[1,]'"),
  ],
])(
  '[BACKUP-16.7] writes nothing and says the file cannot be used when %s, as JSON5 allows',
  async (_what, sql) => {
    const file = edited(await taylorsFile(), sql);
    expect(
      rowsIn(
        file,
        `SELECT json_valid(coalesce(currentFilter, '{}')) AND json_valid(savedFilters) AS json,
            json_valid(coalesce(currentFilter, '{}'), 2) AND json_valid(savedFilters, 2) AS json5
          FROM expense_list_orders`,
      ),
    ).toEqual([{ json: 0, json5: 1 }]);

    await expectCannotUse(file);
  },
);

test('[BACKUP-16.7] asks to replace when the current filter of a list is the JSON the app writes for no filter', async () => {
  const file = edited(await taylorsFile(), listFilters(NO_FILTER, "'[]'"));
  expect(
    rowsIn(file, 'SELECT count(*) AS lists FROM expense_list_orders'),
  ).toEqual([{ lists: 1 }]);

  await expectReplace(file);
});

// The record ID and the stamp of an event this phone wrote (BACKUP-59.1)

interface Event {
  id: string;
  stamp: { ms: number; counter: number; device: string };
}

/** What an event's content writes in place of its record ID or its stamp. */
type Change = (event: Event) => Record<string, unknown>;

const idOf =
  (id: (own: string) => unknown): Change =>
  (event) => ({ ...event, id: id(event.id) });
const stampOf =
  (stamp: (own: Event['stamp']) => unknown): Change =>
  (event) => ({ ...event, stamp: stamp(event.stamp) });

const NOT_AN_ID: [string, Change][] = [
  ['its ID followed by NUL and x', idOf((own) => `${own}\u0000x`)],
  ['its ID followed by a space', idOf((own) => `${own} `)],
  ['empty text', idOf(() => '')],
  ['the number 5', idOf(() => 5)],
  ['true', idOf(() => true)],
  ['null', idOf(() => null)],
  ['a list of its ID', idOf((own) => [own])],
];
const NOT_A_STAMP: [string, Change][] = [
  ["text that holds the stamp's JSON", stampOf((own) => JSON.stringify(own))],
  ['the text bad', stampOf(() => 'bad')],
  ['null', stampOf(() => null)],
  [
    'a stamp whose milliseconds are the text soon',
    stampOf((own) => ({ ...own, ms: 'soon' })),
  ],
  [
    'a stamp whose device ID is phone a',
    stampOf((own) => ({ ...own, device: 'phone a' })),
  ],
];

/** The event's content without the key. */
const without =
  (key: keyof Event): Change =>
  (event) =>
    Object.fromEntries(Object.entries(event).filter(([name]) => name !== key));

/** Content that does not write both a record ID and a stamp. */
const NOT_BOTH: [string, (event: Event) => unknown][] = [
  ['writes no record ID', without('id')],
  ['writes no stamp', without('stamp')],
  ['is the object {}', () => ({})],
  ['is null', () => null],
  ['is the number 5', () => 5],
  ['is the text units', () => 'units'],
  ['is an empty list', () => []],
];

/** Writes the event as `change` makes it, as JSON, and expects the file to hold just that. */
function writeEvent(
  file: string,
  stored: Stored,
  change: (event: Event) => unknown,
) {
  const before = JSON.parse(textIn(file, stored)) as Event;
  expect(typeof before.id).toBe('string');
  expect(before.stamp).toEqual(expect.any(Object));
  const written = rewriteStored(file, stored, [], (text) =>
    JSON.stringify(change(JSON.parse(text) as Event)),
  );
  expect(JSON.parse(written)).toEqual(change(before));
  expect(JSON.parse(written)).not.toEqual(before);
}

type EventCase = [
  of: string,
  part: string,
  what: string,
  stored: Stored,
  change: Change,
];
const eventCases = (
  of: string,
  stored: Stored,
  part: string,
  rows: [string, Change][],
): EventCase[] =>
  rows.map(([what, change]) => [of, part, what, stored, change]);

test.each<EventCase>([
  ...eventCases(
    'an event waiting to upload',
    UNSENT_EVENT,
    'record ID',
    NOT_AN_ID,
  ),
  ...eventCases(
    'an event waiting to upload',
    UNSENT_EVENT,
    'stamp',
    NOT_A_STAMP,
  ),
  ...eventCases('a change not applied', OWN_NOT_APPLIED, 'record ID', [
    NOT_AN_ID[0],
    NOT_AN_ID[3],
  ]),
  ...eventCases('a change not applied', OWN_NOT_APPLIED, 'stamp', [
    NOT_A_STAMP[0],
  ]),
])(
  '[BACKUP-59.1] writes nothing and says the file cannot be used when the content of %s writes as its %s %s',
  async (_of, _part, _what, stored, change) => {
    const file = await taylorsFile();
    writeEvent(file, stored, change);

    await expectCannotUse(file);
  },
);

test.each(NOT_BOTH)(
  '[BACKUP-59.1] writes nothing and says the file cannot be used when the content of an event waiting to upload %s',
  async (_what, change) => {
    const file = await taylorsFile();
    writeEvent(file, UNSENT_EVENT, change);

    await expectCannotUse(file);
  },
);

test.each<[string, (event: Event) => unknown]>([
  ['writes as its record ID the number 5', NOT_AN_ID[3][1]],
  ['writes as its stamp the text bad', NOT_A_STAMP[1][1]],
  ...NOT_BOTH,
])(
  '[BACKUP-59.1] writes nothing and says the file cannot be used when the content of an event the API has confirmed and the phone still keeps %s',
  async (_what, change) => {
    const file = withConfirmed(await taylorsFile());
    writeEvent(file, UNSENT_EVENT, change);

    await expectCannotUse(file);
  },
);

test('[BACKUP-59.1] writes nothing and says the file cannot be used when the content of a change not applied that was dismissed writes as its record ID its ID followed by NUL and x', async () => {
  const file = edited(
    await taylorsFile(),
    'UPDATE sync_unapplied SET dismissed = 1',
  );
  expect(rowsIn(file, 'SELECT dismissed FROM sync_unapplied')).toEqual([
    { dismissed: 1 },
  ]);
  writeEvent(file, OWN_NOT_APPLIED, NOT_AN_ID[0][1]);

  await expectCannotUse(file);
});

test('[BACKUP-59.1] writes nothing and says the file cannot be used when, in a read-only copy, the content of an event waiting to upload writes as its record ID the number 5', async () => {
  const file = asACopy(await taylorsFile());
  writeEvent(file, UNSENT_EVENT, NOT_AN_ID[3][1]);

  await expectCannotUse(file);
});

test.each<[string, Stored, (event: Event) => unknown]>([
  [
    "the content of another phone's event not applied writes as its record ID the number 5",
    OTHERS_NOT_APPLIED,
    NOT_AN_ID[3][1],
  ],
  [
    "the content of another phone's event not applied writes as its stamp the text bad",
    OTHERS_NOT_APPLIED,
    NOT_A_STAMP[1][1],
  ],
  [
    'the content of a change not applied writes no record ID',
    OWN_NOT_APPLIED,
    without('id'),
  ],
  [
    'the content of a change not applied writes no stamp',
    OWN_NOT_APPLIED,
    without('stamp'),
  ],
])('[BACKUP-59.1] asks to replace when %s', async (_what, stored, change) => {
  const file = await taylorsFile();
  writeEvent(file, stored, change);

  await expectReplace(file);
});

test('[BACKUP-59.1] [BACKUP-60.1] asks to replace when the content of an event waiting to upload writes its record ID twice, first its ID followed by NUL and x and then its ID', async () => {
  const file = await taylorsFile();
  const { id } = JSON.parse(textIn(file, UNSENT_EVENT)) as Event;
  writeKeysTwice(file, UNSENT_EVENT, [], [[['id'], `${id}\u0000x`]]);

  await expectReplace(file);
});

test('[BACKUP-59.1] [BACKUP-60.1] writes nothing and says the file cannot be used when the content of an event waiting to upload writes its record ID twice, first its ID and then its ID followed by NUL and x', async () => {
  const file = await taylorsFile();
  const { id } = JSON.parse(textIn(file, UNSENT_EVENT)) as Event;
  const written = rewriteStored(file, UNSENT_EVENT, [], (text) =>
    writtenTwice({ ...(JSON.parse(text) as Event), id: `${id}\u0000x` }, [
      [['id'], id],
    ]),
  );
  // The edit did what it says: JSON.parse reads the last ID, SQLite's JSON functions the first.
  expect((JSON.parse(written) as Event).id).toBe(`${id}\u0000x`);
  expect(
    rowsIn(
      file,
      `SELECT content ->> '$.id' AS first FROM sync_outbox WHERE ${UNSENT_EVENT.where}`,
    ),
  ).toEqual([{ first: id }]);

  await expectCannotUse(file);
});
