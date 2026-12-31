import * as fs from 'node:fs';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import { screen } from '@testing-library/react-native';
import { listGroups, renameGroupMember } from '../../src/groups';
import type { Database } from '../../src/storage';
import { makeReadOnlyCopy, shareGroup } from '../../src/sync';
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
import { resetPhone } from './ledger-expense-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { MINUTE, PHONE } from './sync-app';

// Runs on iOS, on a development build, as backup-text.test.tsx does: each test starts the
// app on a phone of its own (backup-app), in Taipei at 2026-11-18 14:32. The export files
// come from the app's own export, and the ones that cannot be imported are copies of those,
// edited as the SQLite databases they are (ADR-0020). Each edit gives one member's record,
// the received result beside it, or one event the account a test names, and the test first
// reads the edit back from the file.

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

/** When Brisbane becomes a shared ledger: 2026-11-18 14:32 in Taipei, the backup tests' own time. */
const T = Date.parse('2026-11-18T06:32:00Z');
const iso = (ms: number) => new Date(ms).toISOString();

async function brisbaneIn(database: Database) {
  const group = (await listGroups(database)).find(
    (candidate) => candidate.name === 'Brisbane',
  );
  if (group === undefined) throw new Error('No group named Brisbane');
  return group.id;
}

const kept = new Map<boolean, { name: string; bytes: Buffer }>();

/**
 * An export file of a phone on which Brisbane, with Casey and Blake, is a shared ledger
 * since T, none of whose members has an account, and on which one event waits to upload:
 * Blake is now Dana. It is exported once for the whole test file, and each test gets a copy.
 * With `copy`, Brisbane became a read-only copy a minute later.
 */
async function ledgerFile({ copy = false } = {}): Promise<string> {
  let held = kept.get(copy);
  if (held === undefined) {
    const taylors = newPhone();
    jest.useFakeTimers();
    jest.setSystemTime(T);
    await writeData(
      taylors,
      {
        name: 'Taylor',
        groups: [{ name: 'Brisbane', members: ['Casey', 'Blake'] }],
      },
      async (database) => {
        await shareGroup(database, {
          groupId: await brisbaneIn(database),
          device: PHONE,
        });
        const [{ id, members }] = await listGroups(database);
        const blake = members.find(({ name }) => name === 'Blake')!;
        await renameGroupMember(database, id, blake.id, 'Dana');
      },
    );
    if (copy) {
      jest.setSystemTime(T + MINUTE);
      await writeData(taylors, {}, async (database) => {
        await makeReadOnlyCopy(database, await brisbaneIn(database), 'left');
      });
    }
    const { file } = await exportFrom(taylors, iso(T + 2 * MINUTE));
    held = { name: path.basename(file), bytes: fs.readFileSync(file) };
    kept.set(copy, held);
  }
  return fileWith(held.name, held.bytes);
}

/** What `sql` reads from the SQLite database `file`. */
function rowsIn(file: string, sql: string) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all() as Record<string, string>[];
  } finally {
    database.close();
  }
}

const CASEYS =
  "type = 'member' AND id = (SELECT member.id FROM group_members member WHERE member.name = 'Casey')";

/** An SQL value: the JSON of `value`. */
const asJson = (value: unknown) => `json('${JSON.stringify(value)}')`;

/** SQL that gives Casey's record the account `account`, with the stamp of Casey's name. */
const caseysAccount = (account: unknown) =>
  `UPDATE sync_records SET record = json_set(record, '$.units.account', json_object(
     'value', ${asJson(account)},
     'stamp', json_extract(record, '$.units.name.stamp')))
   WHERE ${CASEYS}`;

/** SQL that keeps a received result beside Casey's record (SYNC-351.1), with the account `account`. */
const receivedAccount = (account: unknown) =>
  `INSERT OR REPLACE INTO sync_received (groupId, type, id, state)
   SELECT groupId, type, id, json_object(
     'record', json_set(record, '$.units.account', json_object(
       'value', ${asJson(account)},
       'stamp', json_extract(record, '$.units.name.stamp'))),
     'created', json(created),
     'seeded', json(CASE seeded WHEN 1 THEN 'true' ELSE 'false' END))
   FROM sync_records WHERE ${CASEYS}`;

/** The ID of a member record that no member has. */
const EXTRA = 'd4a1b2c3-0e5f-4a6b-9c7d-8e9f0a1b2c3d';

/**
 * SQL that adds a copy of Casey's record under the ID EXTRA, with the account `account`.
 * `type` is the record kind its row gives beside the ID; its JSON keeps saying member.
 */
const extraRecord = (account: unknown, type = 'member') =>
  `INSERT INTO sync_records (groupId, type, id, created, record, seeded)
   SELECT groupId, '${type}', '${EXTRA}', created, json_set(record,
     '$.id', '${EXTRA}',
     '$.units.account', json_object(
       'value', ${asJson(account)},
       'stamp', json_extract(record, '$.units.name.stamp'))), seeded
   FROM sync_records WHERE ${CASEYS}`;

interface Told {
  type: string;
  units: { account?: { value: unknown } };
}

/** The kind of each record of the file with an account, by its row and by its JSON, and that account. */
const accountsIn = (file: string) =>
  rowsIn(file, 'SELECT type, id, record FROM sync_records ORDER BY type, id')
    .map(({ type, record }) => ({ type, told: JSON.parse(record) as Told }))
    .filter(({ told }) => told.units.account !== undefined)
    .map(({ type, told }) => [type, told.type, told.units.account!.value]);

// Importing it

/** Picks `file` on a phone that holds Sam's data, and expects the app to refuse it and change nothing. */
async function expectCannotUse(file: string) {
  await writeSamsData(phone);
  const app = await startOn(phone);
  const before = dataIn(phone.database);

  await chooseFile(file);

  expect(await nextAlert(1)).toEqual(CANNOT_USE_FILE);
  await settle();
  expect(alertsShown()).toEqual([CANNOT_USE_FILE]);
  expect(dataIn(phone.database)).toEqual(before);
  expect(app.getPathname()).toBe('/settings');
  expect(screen.getByLabelText('Your name')).toHaveDisplayValue('Sam');
}

/** Picks `file` on a new phone, and expects the app to ask before it replaces the data. */
async function expectReplace(file: string) {
  await startOn(phone);

  await chooseFile(file);

  expect((await nextAlert(1))[0]).toBe(REPLACE);
}

const CODE = '4f3fd2184dcfff6ca7742d3079536d8a4ec301c024ce25b5d5ce380ab0df608c';
const SIGNED_IN = 1_794_983_520_000;

test.each<[string, unknown]>([
  ['an empty object', {}],
  ['the number 7', 7],
  ['a code alone, as text', CODE],
  ['one without its time', { code: CODE }],
  [
    'one with a provider as well',
    { code: CODE, signedInAtMs: SIGNED_IN, provider: 'apple' },
  ],
  [
    'one whose code has 63 characters',
    { code: CODE.slice(1), signedInAtMs: SIGNED_IN },
  ],
  [
    'one whose code has capitals',
    { code: CODE.toUpperCase(), signedInAtMs: SIGNED_IN },
  ],
  ['one whose time is -1', { code: CODE, signedInAtMs: -1 }],
  ['one whose time is 1.5', { code: CODE, signedInAtMs: 1.5 }],
  [
    'one whose time is 9007199254740992',
    { code: CODE, signedInAtMs: 9_007_199_254_740_992 },
  ],
])(
  '[BACKUP-134.2] writes nothing and says the file cannot be used for a member’s record whose account is %s',
  async (_what, account) => {
    const file = edited(await ledgerFile(), caseysAccount(account));
    expect(accountsIn(file)).toEqual([['member', 'member', account]]);

    await expectCannotUse(file);
  },
);

/** SQL that takes `part`, the value or the stamp, out of the account in Casey's record. */
const withoutIts = (part: 'value' | 'stamp') =>
  `UPDATE sync_records SET record = json_remove(record, '$.units.account.${part}')
   WHERE ${CASEYS}`;

const RIGHT = { code: CODE, signedInAtMs: SIGNED_IN };

test.each<[string, string, unknown]>([
  [
    'has no value',
    `${caseysAccount(RIGHT)}; ${withoutIts('value')}`,
    { stamp: expect.objectContaining({ device: PHONE }) as unknown },
  ],
  [
    'has no stamp',
    `${caseysAccount(RIGHT)}; ${withoutIts('stamp')}`,
    { value: RIGHT },
  ],
  [
    'is null and has no stamp',
    `${caseysAccount(null)}; ${withoutIts('stamp')}`,
    { value: null },
  ],
  [
    'has a stamp of the device “phone a”',
    `${caseysAccount(RIGHT)}; UPDATE sync_records
     SET record = json_set(record, '$.units.account.stamp.device', 'phone a')
     WHERE ${CASEYS}`,
    {
      value: RIGHT,
      stamp: expect.objectContaining({ device: 'phone a' }) as unknown,
    },
  ],
  [
    'is a unit that is null',
    `UPDATE sync_records SET record = json_set(record, '$.units.account', json('null'))
     WHERE ${CASEYS}`,
    null,
  ],
])(
  '[BACKUP-134.2] writes nothing and says the file cannot be used for a member’s record whose account %s',
  async (_what, edit, unit) => {
    const file = edited(await ledgerFile(), edit);
    const [{ record }] = rowsIn(
      file,
      `SELECT record FROM sync_records WHERE ${CASEYS}`,
    );
    expect((JSON.parse(record) as Told).units.account).toEqual(unit);

    await expectCannotUse(file);
  },
);

test('[BACKUP-134.2] writes nothing and says the file cannot be used for an account without a stamp in the received result beside a record', async () => {
  const file = edited(
    await ledgerFile(),
    `${caseysAccount(RIGHT)}; ${receivedAccount(RIGHT)}; UPDATE sync_received
     SET state = json_remove(state, '$.record.units.account.stamp') WHERE ${CASEYS}`,
  );
  const [{ state }] = rowsIn(
    file,
    `SELECT state FROM sync_received WHERE ${CASEYS}`,
  );
  expect((JSON.parse(state) as { record: Told }).record.units.account).toEqual({
    value: RIGHT,
  });

  await expectCannotUse(file);
});

test('[BACKUP-134.2] writes nothing and says the file cannot be used for such an account in the received result beside a record', async () => {
  const good = { code: CODE, signedInAtMs: SIGNED_IN };
  const file = edited(
    await ledgerFile(),
    `${caseysAccount(good)}; ${receivedAccount({})}`,
  );
  expect(accountsIn(file)).toEqual([['member', 'member', good]]);
  const [{ state }] = rowsIn(
    file,
    `SELECT state FROM sync_received WHERE ${CASEYS}`,
  );
  expect(
    (JSON.parse(state) as { record: Told }).record.units.account?.value,
  ).toEqual({});

  await expectCannotUse(file);
});

test('[BACKUP-134.2] writes nothing and says the file cannot be used for such an account in a record a read-only copy stores', async () => {
  const file = edited(await ledgerFile({ copy: true }), caseysAccount({}));
  expect(accountsIn(file)).toEqual([['member', 'member', {}]]);
  expect(rowsIn(file, 'SELECT readOnly FROM sync_groups')).toEqual([
    { readOnly: 'left' },
  ]);

  await expectCannotUse(file);
});

test.each([
  ['that no member matches', 'member'],
  ['whose row says category and whose JSON is a member’s', 'category'],
])(
  '[BACKUP-134.2] writes nothing and says the file cannot be used for such an account in a record %s',
  async (_which, type) => {
    const file = edited(await ledgerFile(), extraRecord({}, type));
    expect(accountsIn(file)).toEqual([[type, 'member', {}]]);

    await expectCannotUse(file);
  },
);

const SAID_AS_CATEGORY = `UPDATE sync_records
  SET record = json_set(record, '$.type', 'category') WHERE ${CASEYS}`;

test('[BACKUP-134.2] writes nothing and says the file cannot be used for such an account in a member’s record whose JSON says category', async () => {
  const file = edited(
    await ledgerFile(),
    `${caseysAccount({})}; ${SAID_AS_CATEGORY}`,
  );
  expect(accountsIn(file)).toEqual([['member', 'category', {}]]);

  await expectCannotUse(file);
});

test.each<[string, (account: unknown) => string, [string, string]]>([
  ['that no member matches', extraRecord, ['member', 'member']],
  [
    'whose row says category and whose JSON is a member’s',
    (account) => extraRecord(account, 'category'),
    ['category', 'member'],
  ],
  [
    'of a member whose JSON says category',
    (account) => `${caseysAccount(account)}; ${SAID_AS_CATEGORY}`,
    ['member', 'category'],
  ],
])(
  '[BACKUP-134.2] asks to replace for a file with a record %s, whose account follows the rules',
  async (_which, edit, kinds) => {
    const account = { code: CODE, signedInAtMs: SIGNED_IN };
    const file = edited(await ledgerFile(), edit(account));
    expect(accountsIn(file)).toEqual([[...kinds, account]]);

    await expectReplace(file);
  },
);

test.each<[string, unknown]>([
  ['the time 0', { code: CODE, signedInAtMs: 0 }],
  [
    'the time 9007199254740991',
    { code: CODE, signedInAtMs: Number.MAX_SAFE_INTEGER },
  ],
  ['null, of a member who has signed out', null],
])(
  '[BACKUP-134.2] asks to replace for a file whose member’s record has an account with %s',
  async (_what, account) => {
    const file = edited(await ledgerFile(), caseysAccount(account));
    expect(accountsIn(file)).toEqual([['member', 'member', account]]);

    await expectReplace(file);
  },
);

test.each<[string, unknown]>([
  [
    'the account of one who is signed in',
    { code: CODE, signedInAtMs: SIGNED_IN },
  ],
  ['null for one who has signed out', null],
])(
  '[BACKUP-134.2] asks to replace for a file with an event waiting to upload that carries nothing but %s',
  async (_what, account) => {
    const file = edited(
      await ledgerFile(),
      `UPDATE sync_outbox SET content = json_set(content, '$.units',
         json_object('account', json_object('value', ${asJson(account)})))`,
    );
    expect(
      rowsIn(file, 'SELECT content FROM sync_outbox')
        .map(({ content }) => JSON.parse(content) as Told)
        .map(({ type, units }) => [type, units]),
    ).toEqual([['member', { account: { value: account } }]]);

    await expectReplace(file);
  },
);
