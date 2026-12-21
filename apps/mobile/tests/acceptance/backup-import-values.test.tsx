import { DatabaseSync } from 'node:sqlite';
import { Alert } from 'react-native';
import {
  CANNOT_USE_FILE,
  edited,
  importFile,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  taylorsExport,
  writeData,
  type Phone,
} from './backup-app';
import { rowsIn } from './backup-stored-json-app';
import {
  OTHERS_NOT_APPLIED,
  OWN_NOT_APPLIED,
  asACopy,
  expectCannotUse,
  hexOf,
  taylorsFile,
  withARowInEachTable,
} from './backup-stored-json-file-app';
import { resetPhone } from './ledger-expense-app';
import { mistakes, removeWorld, resetWorld } from './sharing-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from './shell-appearance-app';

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

// Replace can turn a shared ledger into a copy on a new phone.
// Its empty secure store returns null for every absent entry.
jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
});

afterEach(async () => {
  const wrong = mistakes();
  jest.useRealTimers();
  jest.restoreAllMocks();
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
});

// Start with a real export. In the shared ledger, also give the empty tables
// rows as in the UTF-8 and NUL tests. In particular, only the *second*
// request has a member and a copy. No personal expense needs a participant.
const shared = async () => withARowInEachTable(await taylorsFile());
const copy = async () => asACopy(await shared());
const personal = async () => (await taylorsExport()).file;
const archived = async () =>
  edited(
    await personal(),
    "UPDATE groups SET archived = 1 WHERE name = 'Brisbane'",
  );
const registered = async () =>
  edited(await shared(), 'UPDATE device_identity SET registered = 1');

type Change = [field: string, value: string | null, where?: string];

function expectStored(file: string, [field, value, where = '1']: Change) {
  const [table, column] = field.split('.');
  expect(
    rowsIn(
      file,
      `SELECT typeof(${column}) AS kind, hex(${column}) AS bytes
     FROM ${table} WHERE ${where}`,
    ),
  ).toEqual([
    value === null
      ? { kind: 'null', bytes: '' }
      : { kind: 'text', bytes: hexOf(value) },
  ]);
}

function changed(file: string, changes: Change[]) {
  const result = edited(
    file,
    changes
      .map(([field, value, where = '1']) => {
        const [table, column] = field.split('.');
        const sql =
          value === null ? 'NULL' : `CAST(X'${hexOf(value)}' AS TEXT)`;
        return `UPDATE ${table} SET ${column} = ${sql} WHERE ${where}`;
      })
      .join(';\n'),
  );
  for (const change of changes) expectStored(result, change);
  return result;
}

// edited() disables CHECK and foreign key enforcement. Reopen the file
// as Import Data does. With rowsIn's read-only connection even the
// filter CHECK counterexamples below report "ok" here.
function integrity(file: string) {
  const database = new DatabaseSync(file);
  try {
    return database.prepare('PRAGMA integrity_check').all();
  } finally {
    database.close();
  }
}

function expectIntact(file: string) {
  expect(integrity(file)).toEqual([{ integrity_check: 'ok' }]);
  expect(rowsIn(file, 'PRAGMA foreign_key_check')).toEqual([]);
}

async function refused(file: string, change: Change) {
  const result = changed(file, [change]);
  expectIntact(result);
  // Checks the one alert and compares every table with Sam's before Import Data.
  await expectCannotUse(phone, result);
  expect(jest.mocked(Alert.alert).mock.calls[0].slice(0, 2)).toEqual(
    CANNOT_USE_FILE,
  );
}

async function kept(file: string, ...changes: Change[]) {
  const result = changed(file, changes);
  expectIntact(result);
  await startOn(phone);
  await importFile(result);
  for (const change of changes) expectStored(phone.database, change);
}

const DINNER = "title = 'Dinner'";
const BRUNCH = "title = 'Brunch'";
const TRAVEL = "name = 'Travel' AND isArchived = 1";
const LUNCH = "title = 'Lunch' AND trashOrder IS NOT NULL";
const TOKYO = 'position = 1';
const OSAKA = 'position = 2';
const FORMER_MEMBER = "name = 'Blake' AND removed = 1";

test.each<[string, string, string, typeof shared]>([
  ['categories.color', '#abc', TRAVEL, personal],
  ['categories.color', '123456', "name = 'Flights'", personal],
  ['categories.color', '#1234', "name = 'Flights'", archived],
  [
    'categories.color',
    '#01234g',
    'position = (SELECT max(position) FROM categories WHERE spaceId IN (SELECT groupId FROM sync_groups))',
    copy,
  ],
  [
    'categories.color',
    '#aabbccdd',
    'position = (SELECT min(position) FROM categories)',
    shared,
  ],
  ['expenses.categoryColor', '#012345\n', LUNCH, personal],
  ['expenses.categoryColor', '', DINNER, personal],
  ['expenses.categoryColor', '123456', DINNER, archived],
  ['expenses.categoryColor', ' #123456', BRUNCH, shared],
  ['expenses.categoryColor', '#12345g', DINNER, copy],
])(
  '[BACKUP-66.1] refuses %s holding %j where %s',
  async (field, value, where, source) => {
    await refused(await source(), [field, value, where]);
  },
);

test('[BACKUP-66.1] keeps mixed case, a color off the palette and the different color saved with Dinner', async () => {
  await kept(
    await personal(),
    ['categories.color', '#aBcDeF', "name = 'Flights'"],
    ['expenses.categoryColor', '#123ABC', DINNER],
    ['categories.color', '#000000', TRAVEL],
    ['expenses.categoryColor', '#ffffff', LUNCH],
  );
});

const UUID = '01234567-89ab-4cde-9f01-23456789abcd';
const UPPER = UUID.toUpperCase();
const VERSION = UUID.replace('-4cde', '-1cde');
const VARIANT = UUID.replace('-9f01', '-cf01');
const NON_HEX = UUID.slice(0, -1) + 'g';

// The existing BACKUP-51.1 cases also change the matching members and
// categories. Here the original projections stay valid independently.
test.each(['!~', 'user-taylor', '', UPPER, 'x' + UUID, VERSION, VARIANT])(
  '[BACKUP-51.1] refuses %j in the local user ID alone',
  async (value) => {
    await refused(await personal(), ['local_identity.userId', value]);
  },
);

test('[BACKUP-51.1] [BACKUP-53.2] refuses the local user ID alone stored as bytes', async () => {
  const file = edited(
    await personal(),
    'UPDATE local_identity SET userId = CAST(userId AS BLOB)',
  );
  expect(
    rowsIn(file, 'SELECT typeof(userId) AS kind FROM local_identity'),
  ).toEqual([{ kind: 'blob' }]);
  expectIntact(file);
  await expectCannotUse(phone, file);
});

test('[BACKUP-51.1] [BACKUP-66.1] keeps a different local user ID and both colors in an archived group', async () => {
  await kept(
    await archived(),
    ['local_identity.userId', UUID],
    ['categories.color', '#abcdef', "name = 'Flights'"],
    ['expenses.categoryColor', '#ABCDEF', DINNER],
  );
});

test.each<[string, string, string, typeof shared]>([
  ['categories.createdByUserId', UPPER, TRAVEL, personal],
  [
    'categories.createdByUserId',
    '',
    'position = (SELECT min(position) FROM categories)',
    shared,
  ],
  ['device_identity.deviceId', 'phone-a', 'registered = 0', shared],
  ['device_identity.deviceId', VERSION, 'registered = 1', registered],
  ['expense_list_orders.spaceId', 'space-1', '1', shared],
  ['expense_list_orders.spaceId', UUID + '\n', '1', shared],
  ['expense_list_orders.spaceId', '', '1', personalList],
  ['group_members.userId', VARIANT, FORMER_MEMBER, personal],
  [
    'group_members.userId',
    UPPER,
    "groupId = (SELECT id FROM groups WHERE name = 'Tokyo' AND archived = 1)",
    personal,
  ],
  ['group_members.userId', '', "name = 'Casey'", shared],
  ['local_identity.personalParticipantId', 'me', '1', shared],
  ['local_identity.personalParticipantId', UPPER, '1', shared],
  ['sync_groups.ownMemberId', UPPER, 'readOnly IS NULL', shared],
  ['sync_groups.ownMemberId', ' ' + UUID, 'readOnly IS NULL', shared],
  ['sync_groups.ownMemberId', '', "readOnly = 'left'", copy],
  ['join_requests.memberId', 'member-1', OSAKA, shared],
  ['join_requests.memberId', NON_HEX, OSAKA, shared],
  ['join_requests.memberId', '', TOKYO, shared],
  ['join_requests.copyGroupId', UPPER, OSAKA, shared],
  ['join_requests.copyGroupId', VERSION, TOKYO, shared],
])(
  '[BACKUP-67.1] refuses %s holding %j where %s',
  async (field, value, where, source) => {
    await refused(await source(), [field, value, where]);
  },
);

async function personalList() {
  return edited(
    await personal(),
    `INSERT INTO expense_list_orders (spaceId, sortOrder)
    SELECT personalSpaceId, 'newest' FROM local_identity`,
  );
}

function withPersonalAllocations(file: string, participant: string) {
  const personalExpenses =
    'SELECT id FROM expenses WHERE spaceId = (SELECT personalSpaceId FROM local_identity)';
  const result = edited(
    file,
    `UPDATE expense_payments SET participant = '${participant}' WHERE expenseId IN (${personalExpenses});
    UPDATE expense_shares SET participant = '${participant}' WHERE expenseId IN (${personalExpenses})`,
  );
  for (const table of ['expense_payments', 'expense_shares']) {
    expect(
      rowsIn(
        result,
        `SELECT count(*) AS named FROM ${table} WHERE participant = ?`,
        participant,
      ),
    ).toEqual([{ named: 3 }]);
  }
  return result;
}

test('[BACKUP-67.1] refuses a personal participant outside the rules even when every personal payment and share agrees', async () => {
  await refused(withPersonalAllocations(await personal(), 'me'), [
    'local_identity.personalParticipantId',
    'me',
  ]);
});

test('[BACKUP-67.1] keeps a personal participant with matching payments and shares, a former user and an archived category creator', async () => {
  await kept(
    withPersonalAllocations(await personal(), UUID),
    ['local_identity.personalParticipantId', UUID],
    [
      'group_members.userId',
      'ffffffff-ffff-4fff-bfff-ffffffffffff',
      FORMER_MEMBER,
    ],
    [
      'categories.createdByUserId',
      '00000000-0000-4000-8000-000000000000',
      TRAVEL,
    ],
  );
});

/**
 * Taylor's personal file with the personal space ID `id`, and with every personal category,
 * expense, repayment and list order under it: a file edited by hand, consistent everywhere.
 */
async function withPersonalSpace(id: string) {
  const file = await personal();
  const [{ before }] = rowsIn<{ before: string }>(
    file,
    'SELECT personalSpaceId AS before FROM local_identity',
  );
  const to = `CAST(X'${hexOf(id)}' AS TEXT)`;
  const result = edited(
    file,
    [
      ...['categories', 'expenses', 'repayments', 'expense_list_orders'].map(
        (table) =>
          `UPDATE ${table} SET spaceId = ${to} WHERE spaceId = '${before}'`,
      ),
      `UPDATE local_identity SET personalSpaceId = ${to}`,
    ].join(';\n'),
  );
  expectStored(result, ['local_identity.personalSpaceId', id]);
  const under = (space: string) =>
    rowsIn<{ count: number }>(
      result,
      `SELECT count(*) AS count FROM (SELECT spaceId FROM categories UNION ALL SELECT spaceId FROM expenses)
        WHERE spaceId = ?`,
      space,
    )[0].count;
  expect(under(before)).toBe(0);
  expect(under(id)).toBeGreaterThan(0);
  // No list order under the ID, so BACKUP-67.1 alone could not refuse it.
  expect(
    rowsIn(
      result,
      'SELECT count(*) AS count FROM expense_list_orders WHERE spaceId = ?',
      id,
    ),
  ).toEqual([{ count: 0 }]);
  expectIntact(result);
  return { result, before };
}

test('[BACKUP-84.1] refuses the personal space ID space-1, with every personal category and expense under it', async () => {
  const { result } = await withPersonalSpace('space-1');

  await expectCannotUse(phone, result);
});

test('[BACKUP-84.1] refuses the personal space ID the file had, in uppercase, with every personal category and expense under it', async () => {
  const { before } = await withPersonalSpace(UUID);
  const { result } = await withPersonalSpace(before.toUpperCase());
  expect(before.toUpperCase()).not.toBe(before);

  await expectCannotUse(phone, result);
});

test('[BACKUP-84.1] keeps another lowercase version 4 UUID as the personal space ID, with every personal category and expense under it', async () => {
  const { result } = await withPersonalSpace(UUID);

  await startOn(phone);
  await importFile(result);

  expectStored(phone.database, ['local_identity.personalSpaceId', UUID]);
});

test('[BACKUP-67.1] keeps IDs without matching members, users or spaces, including a copy and a request without an outcome', async () => {
  const file = await copy();
  expect(
    rowsIn(
      file,
      'SELECT id FROM groups WHERE id = ? UNION SELECT personalSpaceId FROM local_identity WHERE personalSpaceId = ?',
      UUID,
      UUID,
    ),
  ).toEqual([]);
  await kept(
    file,
    ['device_identity.deviceId', 'fedcba98-7654-4321-a987-6543210fedcb'],
    ['expense_list_orders.spaceId', UUID],
    ['sync_groups.ownMemberId', '00000000-0000-4000-8000-000000000000'],
    ['join_requests.memberId', UUID, TOKYO],
    [
      'join_requests.copyGroupId',
      'ffffffff-ffff-4fff-bfff-ffffffffffff',
      TOKYO,
    ],
  );
});

test('[BACKUP-67.1] keeps SQL NULL for an absent creator, user, own member and both choices on a request to choose again', async () => {
  await kept(
    await shared(),
    [
      'categories.createdByUserId',
      null,
      'position = (SELECT min(position) FROM categories)',
    ],
    ['group_members.userId', null, "name = 'Taylor'"],
    ['sync_groups.ownMemberId', null],
    ['join_requests.memberId', null, OSAKA],
    ['join_requests.copyGroupId', null, OSAKA],
  );
});

// A received row for a category, beside its actual record. The type is
// still present when the phone has no received state for that record.
const CATEGORY = "type = 'category'";
const EXPENSE =
  "type = 'expense' AND id = (SELECT id FROM expenses WHERE title = 'Brunch')";
async function receivedCategory(hasState: boolean) {
  const state = hasState
    ? `json_object('record', json(record), 'created', json(created),
        'seeded', json(CASE seeded WHEN 1 THEN 'true' ELSE 'false' END))`
    : 'NULL';
  const file = edited(
    await shared(),
    `INSERT INTO sync_received (groupId, type, id, state)
    SELECT groupId, type, id, ${state} FROM sync_records
    WHERE type = 'category' ORDER BY id LIMIT 1`,
  );
  expect(
    rowsIn(
      file,
      `SELECT state IS NOT NULL AS present FROM sync_received WHERE ${CATEGORY}`,
    ),
  ).toEqual([{ present: Number(hasState) }]);
  return file;
}

test.each([false, true])(
  '[BACKUP-68.1] refuses an invalid received category creator with a stored state present = %s',
  async (hasState) => {
    await refused(await receivedCategory(hasState), [
      'sync_received.categoryCreator',
      hasState ? UPPER : '',
      CATEGORY,
    ]);
  },
);

test.each([NON_HEX, VERSION, 'x' + UUID, UUID + '\n'])(
  '[BACKUP-68.1] refuses %j as the creator ID of a received category',
  async (value) => {
    await refused(await receivedCategory(false), [
      'sync_received.categoryCreator',
      value,
      CATEGORY,
    ]);
  },
);

test('[BACKUP-68.1] refuses a creator of the wrong variant on a received category of a copy', async () => {
  await refused(asACopy(await receivedCategory(false)), [
    'sync_received.categoryCreator',
    VARIANT,
    CATEGORY,
  ]);
});

test.each([false, true])(
  '[BACKUP-68.1] keeps a category creator or its absence and arbitrary text beside other types, with a stored category state present = %s',
  async (hasState) => {
    await kept(
      await receivedCategory(hasState),
      ['sync_received.categoryCreator', hasState ? null : UUID, CATEGORY],
      ['sync_received.categoryCreator', 'user-1', EXPENSE],
      ['sync_received.categoryCreator', '', "type = 'repayment'"],
    );
  },
);

test('[BACKUP-68.1] keeps free text beside an expense even with no received state in a copy', async () => {
  await kept(
    await copy(),
    ['sync_received.state', null, EXPENSE],
    ['sync_received.categoryCreator', ' café\n', EXPENSE],
  );
});

// Clear everything the database requires to go with the code. Both IDs
// start out absent. Each refusal puts back just one well-formed UUID.
async function ended(outcome: string) {
  return edited(
    await shared(),
    `UPDATE join_requests
    SET outcome = '${outcome}', code = NULL, secret = NULL, name = NULL,
        memberId = NULL, copyGroupId = NULL WHERE ${OSAKA}`,
  );
}

for (const outcome of ['declined', 'invalid']) {
  test.each(['memberId', 'copyGroupId'])(
    `[BACKUP-69.1] refuses a request with outcome ${outcome} that still has its %s`,
    async (column) => {
      await refused(await ended(outcome), [
        `join_requests.${column}`,
        UUID,
        OSAKA,
      ]);
    },
  );

  test(`[BACKUP-69.1] keeps the ${outcome} result with neither ID and no code or secret`, async () => {
    await kept(
      await ended(outcome),
      ['join_requests.outcome', outcome, OSAKA],
      ['join_requests.memberId', null, OSAKA],
      ['join_requests.copyGroupId', null, OSAKA],
      ['join_requests.code', null, OSAKA],
      ['join_requests.secret', null, OSAKA],
    );
  });
}

test('[BACKUP-67.1] [BACKUP-69.1] keeps a registered device, both IDs on an approved request and neither on one still waiting', async () => {
  await kept(
    await registered(),
    ['device_identity.deviceId', UUID, 'registered = 1'],
    ['join_requests.outcome', 'approved', OSAKA],
    ['join_requests.memberId', UUID, OSAKA],
    [
      'join_requests.copyGroupId',
      '00000000-0000-4000-8000-000000000000',
      OSAKA,
    ],
    ['join_requests.memberId', null, TOKYO],
    ['join_requests.copyGroupId', null, TOKYO],
  );
});

// Fixed encodings with both URL-safe characters. Vary the final
// character independently of the decoded bytes and the length.
const CODE = '-_'.repeat(10) + 'x';
const SECRET = '_-'.repeat(21);
const HASH = '0123456789abcdef'.repeat(4);
const inviteFields = [
  ['group_invites.id', 'group_invites.secret', '1'],
  ['pending_invites.code', 'pending_invites.secret', '1'],
  ['join_requests.code', 'join_requests.secret', OSAKA],
];

for (const [code, secret, where] of inviteFields) {
  test.each([
    ['empty text', ''],
    ['21 characters', CODE],
    ['one more character', CODE + 'AA'],
    ['base64 padding', CODE + 'A=='],
    ['the standard base64 alphabet', '+' + CODE.slice(1) + 'A'],
    ['nonzero unused bits', '3q2-7wEjRWeJq83vEjRWeB'],
    ['a final C (unused bits 0010)', CODE + 'C'],
    ['a final E (unused bits 0100)', CODE + 'E'],
    ['a final G instead of g', CODE + 'G'],
    ['a final I (unused bits 1000)', CODE + 'I'],
    ['a final line feed', CODE + 'A\n'],
  ])(`[BACKUP-70.1] refuses ${code} with %s`, async (_what, value) => {
    await refused(await shared(), [code, value, where]);
  });

  test.each([
    ['empty text', ''],
    ['the short secret c2VjcmV0', 'c2VjcmV0'],
    ['42 characters', SECRET],
    ['one more character', SECRET + 'AA'],
    ['base64 padding', SECRET + 'A='],
    ['the standard base64 alphabet', '/' + SECRET.slice(1) + 'A'],
    ['nonzero unused bits', SECRET + 'B'],
    ['a final C instead of c (unused bits 10)', SECRET + 'C'],
    ['a final line feed', SECRET + 'A\n'],
  ])(
    `[BACKUP-71.1] refuses ${secret} with %s in ${where === OSAKA ? 'Osaka' : 'Brisbane'}`,
    async (_what, value) => {
      await refused(await shared(), [secret, value, where]);
    },
  );
}

test('[BACKUP-70.1] refuses nonzero unused bits in the code of the unsent Tokyo request', async () => {
  await refused(await shared(), [
    'join_requests.code',
    CODE + 'R',
    TOKYO + ' AND sent = 0 AND outcome IS NULL',
  ]);
});

test('[BACKUP-71.1] refuses the short secret c2VjcmV0 on the first request for Tokyo alone', async () => {
  await refused(await shared(), ['join_requests.secret', 'c2VjcmV0', TOKYO]);
});

test.each([
  ['BACKUP-70.1', 'join_requests.code', CODE + 'B'],
  ['BACKUP-71.1', 'join_requests.secret', SECRET + 'B'],
  ['BACKUP-67.1', 'join_requests.memberId', UPPER],
  ['BACKUP-67.1', 'join_requests.copyGroupId', 'group-1'],
])(
  '[%s] refuses a malformed %s on an approved request',
  async (_rule, field, value) => {
    const file = edited(
      await shared(),
      "UPDATE join_requests SET sent = 1, outcome = 'approved' WHERE position = 2",
    );
    await refused(file, [field, value, OSAKA]);
  },
);

test.each([
  ['the short digest', 'abcd'],
  ['empty text', ''],
  ['63 digits', HASH.slice(1)],
  ['65 digits', HASH + '0'],
  ['one uppercase digit', HASH.slice(0, 63) + 'F'],
  ['a letter past f', HASH.slice(0, 63) + 'g'],
  ['a line feed', HASH + '\n'],
])(
  '[BACKUP-72.1] refuses group_invites.cardHash with %s',
  async (_what, value) => {
    await refused(await shared(), ['group_invites.cardHash', value]);
  },
);

const expired = async () =>
  edited(
    await copy(),
    'UPDATE group_invites SET expiresAtMs = 1, cardPending = 1',
  );

test.each([
  ['BACKUP-70.1', 'group_invites.id', CODE + 'B'],
  ['BACKUP-71.1', 'group_invites.secret', SECRET + 'B'],
  ['BACKUP-72.1', 'group_invites.cardHash', HASH.toUpperCase()],
])(
  '[%s] refuses a malformed %s even for an expired invite with a pending card in a copy',
  async (_rule, field, value) => {
    await refused(await expired(), [field, value]);
  },
);

test('[BACKUP-70.1] [BACKUP-71.1] [BACKUP-72.1] keeps all four code endings, both URL-safe characters and a pending digest unrelated to the card', async () => {
  await kept(
    await expired(),
    ['group_invites.id', CODE + 'A'],
    ['group_invites.secret', SECRET + 'A'],
    ['group_invites.cardHash', '0'.repeat(64)],
    ['pending_invites.code', CODE + 'Q'],
    ['pending_invites.secret', SECRET + '8'],
    ['join_requests.code', CODE + 'g', TOKYO],
    ['join_requests.secret', SECRET + 'w', TOKYO],
    ['join_requests.code', CODE + 'w', OSAKA],
    ['join_requests.secret', SECRET + '0', OSAKA],
  );
});

test('[BACKUP-72.1] keeps the exact digest of a current invite even when it differs from the card', async () => {
  await kept(await shared(), [
    'group_invites.cardHash',
    HASH,
    'cardPending = 0',
  ]);
});

test.each(['AEIM', 'QUYc', 'gkos', 'w048'])(
  '[BACKUP-71.1] keeps secrets ending in each of %s',
  async (last) => {
    await kept(
      await shared(),
      ['group_invites.secret', SECRET + last[0]],
      ['pending_invites.secret', SECRET + last[1]],
      ['join_requests.secret', SECRET + last[2], TOKYO],
      ['join_requests.secret', SECRET + last[3], OSAKA],
    );
  },
);

const STAMP = '{"ms":1,"counter":0,"device":"phone-a"}';
const LIMIT = 9007199254740991;
const stamp = (ms: unknown, counter: unknown, device: unknown) =>
  JSON.stringify({ ms, counter, device });

test.each([
  ['empty text', ''],
  ['invalid JSON', 'not json'],
  ['JSON5', '{ms:1,counter:0,device:"phone-a"}'],
  ['a second value', STAMP + ' 1'],
  ['JSON null', 'null'],
  ['a list', '[' + STAMP + ']'],
  ['a string holding a stamp', JSON.stringify(STAMP)],
  ['no milliseconds', '{"counter":0,"device":"phone-a"}'],
  ['no counter', '{"ms":1,"device":"phone-a"}'],
  ['no device', '{"ms":1,"counter":0}'],
  ['one extra key', '{"ms":1,"counter":0,"device":"phone-a","more":0}'],
  ['negative milliseconds', stamp(-1, 0, 'a')],
  ['fractional milliseconds', stamp(0.1, 0, 'a')],
  ['unsafe milliseconds', stamp(LIMIT + 1, 0, 'a')],
  ['a negative counter', stamp(1, -1, 'a')],
  ['a fractional counter', stamp(1, 0.5, 'a')],
  ['an unsafe counter', stamp(1, LIMIT + 1, 'a')],
  ['milliseconds as text', stamp('1', 0, 'a')],
  ['a boolean counter', stamp(1, false, 'a')],
  ['a numeric device', stamp(1, 0, 1)],
  ['an empty device', stamp(1, 0, '')],
  ['a space', stamp(1, 0, 'phone a')],
  ['DEL', stamp(1, 0, 'a\u007f')],
  ['an escaped NUL in the decoded device', stamp(1, 0, 'a\u0000b')],
  [
    'an invalid last device',
    '{"ms":1,"counter":0,"device":"phone-a","device":""}',
  ],
  [
    'an invalid last counter under an escaped key',
    '{"ms":1,"counter":0,"device":"a","\\u0063ounter":-1}',
  ],
])('[BACKUP-73.1] refuses a store stamp with %s', async (_what, value) => {
  await refused(await shared(), ['expenses.storeStamp', value, DINNER]);
});

test('[BACKUP-73.1] refuses a bad stamp without a store in the personal trash', async () => {
  await refused(await personal(), ['expenses.storeStamp', 'null', LUNCH]);
});

test('[BACKUP-73.1] refuses a bad stamp for a removed store in a copy', async () => {
  await refused(await copy(), ['expenses.storeStamp', 'null', BRUNCH]);
});

test('[BACKUP-73.1] keeps a store without a stamp and a stamp without a store, reading the last device', async () => {
  await kept(
    await shared(),
    ['expenses.storeStamp', null, DINNER],
    [
      'expenses.storeStamp',
      '{"ms":1,"counter":0,"device":"","device":"!~"}',
      BRUNCH,
    ],
  );
});

test('[BACKUP-73.1] keeps the largest counter, JSON whitespace, an escaped repeated key and another device verbatim', async () => {
  await kept(
    await copy(),
    ['expenses.storeStamp', ` \t${stamp(0, LIMIT, 'phone-other')}\n`, DINNER],
    [
      'expenses.storeStamp',
      '{"ms":0,"counter":-1,"device":"!","\\u0063ounter":0}',
      BRUNCH,
    ],
  );
});

test.each(['', 'phone a', 'a\n', '\u007f', 'é'])(
  '[BACKUP-74.2] refuses sync_clock.device holding %j',
  async (value) => {
    await refused(await shared(), ['sync_clock.device', value]);
  },
);

const clock = (ms: number) =>
  `INSERT INTO sync_clock (singleton, ms, counter, device) VALUES (1, ${ms}, 0, 'phone-a')`;

test('[BACKUP-74.2] refuses a bad clock device even without a shared ledger and with a later stamp on the receiving phone', async () => {
  await writeData(phone, {}, async (database) => {
    await database.run(clock(2));
  });
  await refused(edited(await personal(), clock(1)), ['sync_clock.device', ' ']);
});

test('[BACKUP-74.2] keeps a non-UUID clock device in a file with no shared ledger', async () => {
  await kept(edited(await personal(), clock(1)), ['sync_clock.device', '!~']);
});

test.each([
  ['milliseconds of 9,007,199,254,740,992', 'ms = 9007199254740992'],
  ['milliseconds of -1', 'ms = -1'],
  ['a counter of -1', 'counter = -1'],
  ['a counter of 9,007,199,254,740,992', 'counter = 9007199254740992'],
])('[BACKUP-74.2] refuses a latest stamp seen with %s', async (_what, set) => {
  const result = edited(await shared(), `UPDATE sync_clock SET ${set}`);
  // Integers, which BACKUP-53.2 lets in.
  expect(
    rowsIn(
      result,
      'SELECT typeof(ms) AS ms, typeof(counter) AS counter FROM sync_clock',
    ),
  ).toEqual([{ ms: 'integer', counter: 'integer' }]);
  expectIntact(result);
  await expectCannotUse(phone, result);
});

test.each(['', 'expense 1', 'a\n', 'a\u007f', 'é'])(
  '[BACKUP-75.1] refuses repayments.addedAfter holding %j',
  async (value) => {
    await refused(await shared(), ['repayments.addedAfter', value]);
  },
);

test('[BACKUP-75.1] refuses an invalid ordering ID in a read-only copy', async () => {
  await refused(await copy(), ['repayments.addedAfter', 'x ']);
});

test.each([null, '!~'])(
  '[BACKUP-75.1] keeps %j without a matching expense',
  async (value) => {
    await kept(await shared(), ['repayments.addedAfter', value]);
  },
);

async function localRepayment() {
  return edited(
    await personal(),
    `INSERT INTO repayments (id, spaceId, date, amountMinor, currency, payer, receiver, recordedAt)
    SELECT '${UUID}', id, '2026-11-18', 3000, 'USD',
      (SELECT id FROM group_members WHERE groupId = groups.id AND name = 'Taylor'),
      (SELECT id FROM group_members WHERE groupId = groups.id AND name = 'Casey'), 1
    FROM groups WHERE name = 'Brisbane'`,
  );
}

test('[BACKUP-75.1] keeps an ordering ID for a different space in a group that is not shared', async () => {
  const file = await localRepayment();
  const [{ id }] = rowsIn<{ id: string }>(
    file,
    "SELECT id FROM expenses WHERE title = 'Train'",
  );
  await kept(file, ['repayments.addedAfter', id]);
});

test('[BACKUP-75.1] refuses an invalid ordering ID in a group that is not shared', async () => {
  await refused(await localRepayment(), ['repayments.addedAfter', ' ']);
});

const CASEY = OTHERS_NOT_APPLIED.where;
const TAYLOR = OWN_NOT_APPLIED.where;

test.each([
  ['', CASEY],
  ['Clock', CASEY],
  ['unknown', CASEY],
  ['clock ', TAYLOR],
  ['epoch\n', TAYLOR],
])(
  '[BACKUP-76.1] refuses sync_refusals.reason holding %j where %s',
  async (value, where) => {
    await refused(await shared(), ['sync_refusals.reason', value, where]);
  },
);

test('[BACKUP-76.1] refuses an unknown reason in a read-only copy', async () => {
  await refused(await copy(), ['sync_refusals.reason', 'later', CASEY]);
});

test.each(['structure', 'device', 'clock', 'currency', 'sum', 'epoch'])(
  '[BACKUP-76.1] keeps the recorded reason %s without judging the event again',
  async (value) => {
    await kept(await shared(), ['sync_refusals.reason', value, CASEY]);
  },
);

test('[BACKUP-76.1] keeps the epoch refusal with no decrypted event and no notice', async () => {
  await kept(
    await copy(),
    ['sync_refusals.reason', 'epoch', CASEY],
    ['sync_refusals.content', 'null', CASEY],
  );
});

test('[BACKUP-77.1] [BACKUP-65.1] keeps an empty group name and event-1 and phone-b on a refusal while upload IDs are unchanged', async () => {
  await kept(
    await shared(),
    ['join_requests.groupName', '', TOKYO],
    ['sync_refusals.id', 'event-1', CASEY],
    ['sync_refusals.device', 'phone-b', CASEY],
  );
});

test.each(['', ' ', ' café\n\t'])(
  '[BACKUP-77.1] keeps %j as the name from the card and both IDs kept for an event not applied',
  async (value) => {
    await kept(
      await copy(),
      ['join_requests.groupName', value, OSAKA],
      ['sync_refusals.id', value, TAYLOR],
      ['sync_refusals.device', value, TAYLOR],
    );
  },
);

const CONDITIONS =
  '"ledgers":[],"payers":[],"paidByMe":false,"min":"","max":"","currency":""';
const FIRST_ARRAY = `{"categories":[],"categories":7,${CONDITIONS}}`;
const LAST_ARRAY = `{"categories":7,"categories":[],${CONDITIONS}}`;
const CURRENT = 'expense_list_orders.currentFilter';
const SAVED = 'expense_list_orders.savedFilters';

// SQLite checks the first categories. The screen reading the last one
// can ignore the filter without rewriting it (LEDGER-416.3).
test('[BACKUP-78.1] keeps a repeated key, an unusable saved entry and a JSON escape for NUL verbatim', async () => {
  await kept(
    await shared(),
    [CURRENT, FIRST_ARRAY],
    [SAVED, '[7,{"name":"Pine\\u0000Oak"}]'],
  );
});

test('[BACKUP-78.1] keeps SQL NULL and the whole array, including same-name filters and a name with a decoded control character', async () => {
  const named = (name: string, min: string) =>
    `{"name":"${name}","filter":{"categories":[],${CONDITIONS.replace('"min":""', `"min":"${min}"`)}}}`;
  await kept(
    await personalList(),
    [CURRENT, null],
    [
      SAVED,
      `[ ${named('Small', '7')}, 7, ${named('Pine\\u0000Oak', '5')}, ${named('Small', '8')} ]`,
    ],
  );
});

test.each([
  [CURRENT, LAST_ARRAY, "json_type(currentFilter, '$.categories')", 'integer'],
  [CURRENT, 'null', 'json_type(currentFilter)', 'null'],
  [SAVED, '{}', 'json_type(savedFilters)', 'object'],
  [SAVED, 'null', 'json_type(savedFilters)', 'null'],
])(
  '[BACKUP-16.8] refuses %s holding %s because the table CHECK fails',
  async (field, value, read, kind) => {
    const file = changed(await shared(), [[field, value]]);
    expect(
      rowsIn(file, `SELECT ${read} AS kind FROM expense_list_orders`),
    ).toEqual([{ kind }]);
    expect(integrity(file)).toEqual([
      { integrity_check: 'CHECK constraint failed in expense_list_orders' },
    ]);
    await expectCannotUse(phone, file);
  },
);
