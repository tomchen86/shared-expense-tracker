import { edited } from './backup-app';
import { rowsIn } from './backup-stored-json-app';
import {
  OTHERS_NOT_APPLIED,
  UNSENT_EVENT,
  asACopy,
  hexOf,
  taylorsFile,
  textIn,
  withARowInEachTable,
  withText,
  writtenAfter,
} from './backup-stored-json-file-app';

// No text of an export file holds NUL, or the file is not imported (BACKUP-64.1): a phone
// reads a text only up to a NUL, and an import copies every byte the file
// stores. What backup-text-nul.test.tsx, which reads a file as a phone does, and
// backup-text-nul-android.test.tsx, which reads every byte of it, share:
// each case writes bytes into the export file of backup-stored-json-file-app, which has a
// row in each table, and reads them back from the file as SQLite's hex writes them.
//
// The same two files hold the cases of the event ID of an event this phone uploads, which is
// a lowercase version 4 UUID or the file is not imported (BACKUP-65.1).

/** A case: its name, and the file it makes of the export file with a row in each table. */
type Case = [name: string, file: (file: string) => string];

/** The export file, with a row in each table. */
export const theFile = async () => withARowInEachTable(await taylorsFile());

/** What follows a text: NUL with more text after it, NUL alone, and NUL more than once. */
const AFTER: [name: string, hex: string][] = [
  ['NUL and then x', '0078'],
  ['NUL', '00'],
  ['two NULs', '0000'],
];

/** The one text `column` of `table` holds in the row `where` picks. */
function held(file: string, table: string, column: string, where: string) {
  const rows = rowsIn<{ text: string }>(
    file,
    `SELECT "${column}" AS text FROM "${table}" WHERE ${where}`,
  );
  expect(rows).toHaveLength(1);
  return rows[0].text;
}

// The event ID of an event this phone uploads

/** A lowercase version 4 UUID, the event ID the API takes (SYNC-53.2). */
const UUID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** Taylor's event that changed Brunch's amount, which waits to upload. */
const WAITING = `id NOT IN (SELECT eventId FROM sync_uploaded_events) AND ${UNSENT_EVENT.where}`;

const WAITING_EVENT: Case[] = AFTER.map(([what, hex]) => [
  `the event ID of the event waiting to upload is followed by ${what}`,
  (file) => {
    const id = held(file, 'sync_outbox', 'id', WAITING);
    // The longest an event ID is: a lowercase version 4 UUID.
    expect(id).toMatch(UUID);
    return writtenAfter(file, 'sync_outbox', 'id', WAITING, id, hex);
  },
]);

const CONFIRMED_EVENT: Case = [
  'the event ID of the event the API has confirmed is followed by NUL and then x, where the event is stored and where its confirmation is recorded',
  (file) => {
    const [{ eventId }] = rowsIn<{ eventId: string }>(
      file,
      'SELECT eventId FROM sync_uploaded_events',
    );
    const written = edited(
      file,
      `UPDATE sync_outbox SET id = CAST(CAST(id AS BLOB) || X'0078' AS TEXT)
         WHERE id IN (SELECT eventId FROM sync_uploaded_events);
       UPDATE sync_uploaded_events
         SET eventId = CAST(CAST(eventId AS BLOB) || X'0078' AS TEXT)`,
    );
    // The two still match: no foreign key is broken, and the event is still a confirmed one.
    expect(rowsIn(written, 'PRAGMA foreign_key_check')).toEqual([]);
    expect(
      rowsIn(
        written,
        `SELECT hex(o.id) AS event, hex(u.eventId) AS confirmation
           FROM sync_uploaded_events u JOIN sync_outbox o ON o.id = u.eventId`,
      ),
    ).toEqual([
      {
        event: `${hexOf(eventId)}0078`,
        confirmation: `${hexOf(eventId)}0078`,
      },
    ]);
    return written;
  },
];

// A currency and a date

const DINNER = "title = 'Dinner'";

const MONEY_AND_DAYS: Case[] = (
  [
    ["Dinner's currency", 'expenses', 'currency', DINNER, 'USD'],
    ["Dinner's date", 'expenses', 'date', DINNER, '2026-11-18'],
    ["the repayment's currency", 'repayments', 'currency', '1', 'USD'],
    ["the repayment's date", 'repayments', 'date', '1', '2026-11-18'],
  ] as const
).flatMap(([name, table, column, where, text]) =>
  AFTER.map(([what, hex]): Case => [
    `${name} is ${text} followed by ${what}`,
    (file) => writtenAfter(file, table, column, where, text, hex),
  ]),
);

// NUL before the text, inside it, and as the whole text

const PLACES: Case[] = (
  [
    ['NUL and then Tokyo', `00${hexOf('Tokyo')}`],
    ['To, NUL and then kyo', `${hexOf('To')}00${hexOf('kyo')}`],
    ['only NUL and then x', '0078'],
    ['only NUL', '00'],
  ] as const
).map(([what, hex]) => [
  `the group name a join request stores is ${what}`,
  (file) => {
    const written = edited(
      file,
      `UPDATE join_requests SET groupName = CAST(X'${hex}' AS TEXT) WHERE groupName = 'Tokyo'`,
    );
    expect(
      rowsIn(
        written,
        `SELECT typeof(groupName) AS type FROM join_requests WHERE hex(groupName) = '${hex}'`,
      ),
    ).toEqual([{ type: 'text' }]);
    return written;
  },
]);

// Every text column

const EVERY_COLUMN: Case[] = withText.flatMap(([table, column]) =>
  AFTER.map(([what, hex]): Case => [
    `every text ${table} holds in ${column} is followed by ${what}`,
    (file) => {
      const written = edited(
        file,
        `UPDATE "${table}" SET "${column}" = CAST(CAST("${column}" AS BLOB) || X'${hex}' AS TEXT)
            WHERE "${column}" IS NOT NULL`,
      );
      // Every text of the column ends with those bytes, and is still a text.
      expect(
        rowsIn(
          written,
          `SELECT count(*) > 0 AND count(*) = sum(
                typeof("${column}") = 'text' AND hex("${column}") LIKE '%${hex}') AS edited
              FROM "${table}" WHERE "${column}" IS NOT NULL`,
        ),
      ).toEqual([{ edited: 1 }]);
      return written;
    },
  ]),
);

/** The files no phone imports: in each, a text holds NUL. */
export const WITH_NUL: Case[] = [
  ...WAITING_EVENT,
  CONFIRMED_EVENT,
  ...MONEY_AND_DAYS,
  ...PLACES,
  ...EVERY_COLUMN,
];

// Text that holds no NUL

/** How many texts of `file` hold NUL, over every text column. */
const textsWithNul = (file: string) =>
  withText.reduce(
    (count, [table, column]) =>
      count +
      rowsIn<{ texts: number }>(
        file,
        `SELECT count(*) AS texts FROM "${table}" WHERE instr("${column}", char(0)) > 0`,
      )[0].texts,
    0,
  );

/**
 * `file`, which the app wrote: no text of it holds NUL, and the record of the event of
 * Casey's phone that was not applied keeps the NUL of the record ID as the escape JSON has.
 */
function asTheAppWroteIt(file: string) {
  expect(textsWithNul(file)).toBe(0);
  expect(textIn(file, OTHERS_NOT_APPLIED)).toContain(
    '"b0000000-0000-4000-8000-000000000002\\u0000x"',
  );
  return file;
}

/** The files a phone asks to replace its data with, each from the app's own export file. */
export const WITHOUT_NUL: [name: string, file: () => Promise<string>][] = [
  [
    "the file is as Taylor's phone exported it",
    async () => asTheAppWroteIt(await taylorsFile()),
  ],
  [
    'the file has a row in each table and nothing else changed',
    async () => asTheAppWroteIt(await theFile()),
  ],
  [
    "Dinner's note is Soup, a line feed and x, whose bytes in hexadecimal have two zeros side by side",
    async () => {
      const written = edited(
        await theFile(),
        `UPDATE expenses SET note = CAST(X'536F75700A78' AS TEXT) WHERE ${DINNER}`,
      );
      expect(
        rowsIn(
          written,
          `SELECT note, hex(note) LIKE '%00%' AS zeros FROM expenses WHERE ${DINNER}`,
        ),
      ).toEqual([{ note: 'Soup\nx', zeros: 1 }]);
      expect(textsWithNul(written)).toBe(0);
      return written;
    },
  ],
];

// An event ID that is no lowercase version 4 UUID (BACKUP-65.1)

/** `id` with `character` as its character `at`. */
const withCharacter = (id: string, at: number, character: string) =>
  `${id.slice(0, at)}${character}${id.slice(at + 1)}`;

/**
 * `file` with the event ID of the event `where` picks, a lowercase version 4 UUID as the
 * app made it, written as `to` makes of it: still a text, with no NUL in it, and nothing
 * else changed. An event the API has confirmed keeps its confirmation.
 */
function withEventId(file: string, where: string, to: (id: string) => string) {
  const id = held(file, 'sync_outbox', 'id', where);
  const [{ position }] = rowsIn<{ position: number }>(
    file,
    `SELECT position FROM sync_outbox WHERE id = '${id}'`,
  );
  expect(id).toMatch(UUID);
  const next = to(id);
  expect(next).not.toBe(id);
  expect(next).not.toContain('\u0000');
  const written = edited(
    file,
    `UPDATE sync_uploaded_events SET eventId = CAST(X'${hexOf(next)}' AS TEXT)
       WHERE eventId = '${id}';
     UPDATE sync_outbox SET id = CAST(X'${hexOf(next)}' AS TEXT) WHERE id = '${id}'`,
  );
  expect(
    rowsIn(
      written,
      `SELECT hex(id) AS hex, typeof(id) AS type FROM sync_outbox WHERE position = ${position}`,
    ),
  ).toEqual([{ hex: hexOf(next), type: 'text' }]);
  expect(rowsIn(written, 'PRAGMA foreign_key_check')).toEqual([]);
  expect(textsWithNul(written)).toBe(0);
  return written;
}

/** The event the API has confirmed and the phone still keeps (SYNC-161.1). */
const CONFIRMED = 'id IN (SELECT eventId FROM sync_uploaded_events)';

/** The files no phone imports: in each, the event ID of one event is no lowercase version 4 UUID. */
export const NOT_A_UUID: Case[] = [
  ...(
    [
      ['event-1, an ID as SYNC-451.1 has them', () => 'event-1'],
      ['its UUID in uppercase', (id) => id.toUpperCase()],
      ['its UUID as version 1', (id) => withCharacter(id, 14, '1')],
      ['its UUID with the variant c', (id) => withCharacter(id, 19, 'c')],
      ['its UUID without hyphens', (id) => id.replaceAll('-', '')],
      ['its UUID and one more character', (id) => `${id}0`],
      ['its UUID and a line feed', (id) => `${id}\n`],
      ['its UUID in braces', (id) => `{${id}}`],
      ['its UUID after a space', (id) => ` ${id}`],
      ['its UUID with g as its last character', (id) => `${id.slice(0, -1)}g`],
      ['its UUID with F as its last character', (id) => `${id.slice(0, -1)}F`],
      ['its UUID one character too few', (id) => id.slice(0, -1)],
      ['empty text', () => ''],
    ] as [string, (id: string) => string][]
  ).map(([what, to]): Case => [
    `the event ID of the event waiting to upload is ${what}`,
    (file) => withEventId(file, WAITING, to),
  ]),
  [
    'the event ID of the event the API has confirmed is its UUID in uppercase, where the event is stored and where its confirmation is recorded',
    (file) => {
      const written = withEventId(file, CONFIRMED, (id) => id.toUpperCase());
      // The two still match: the event is still a confirmed one.
      expect(
        rowsIn(
          written,
          `SELECT count(*) AS confirmed FROM sync_uploaded_events u
             JOIN sync_outbox o ON o.id = u.eventId AND o.id = upper(o.id)`,
        ),
      ).toEqual([{ confirmed: 1 }]);
      return written;
    },
  ],
  [
    'the ledger is a read-only copy and the event ID of its event waiting to upload is event-1',
    (file) => {
      const copy = asACopy(file);
      expect(
        rowsIn(
          copy,
          `SELECT count(*) AS copies FROM sync_groups
             WHERE readOnly IS NOT NULL AND groupId = (SELECT groupId FROM sync_outbox WHERE ${WAITING})`,
        ),
      ).toEqual([{ copies: 1 }]);
      return withEventId(copy, WAITING, () => 'event-1');
    },
  ],
];

/** Every event ID `file` stores for an event this phone uploads. */
const eventIds = (file: string) =>
  rowsIn<{ id: string; confirmed: number }>(
    file,
    `SELECT id, id IN (SELECT eventId FROM sync_uploaded_events) AS confirmed
       FROM sync_outbox ORDER BY position`,
  );

/**
 * `file`, in which the app gave every event its ID: each is a lowercase version 4 UUID,
 * that of an event waiting to upload and that of one the API has confirmed among them.
 */
function withTheAppsEventIds(file: string) {
  const ids = eventIds(file);
  expect(ids.map(({ confirmed }) => confirmed).sort()).toEqual(
    expect.arrayContaining([0, 1]),
  );
  for (const { id } of ids) expect(id).toMatch(UUID);
  return file;
}

/** The record of the event of Casey's phone that was not applied (SYNC-31.2). */
const NOT_APPLIED = OTHERS_NOT_APPLIED.where;

/**
 * The files a phone asks to replace its data with: every event ID of an event this phone
 * uploads is one the app gives.
 */
export const EVENT_IDS_OF_THE_APP: [
  name: string,
  file: () => Promise<string>,
][] = [
  [
    'every event ID is as the app gave it, a lowercase version 4 UUID',
    async () => withTheAppsEventIds(await theFile()),
  ],
  // The app takes the variant from two random bits (storage/uuid.ts): each of the four.
  ...[
    '00000000-0000-4000-8000-000000000000',
    '01234567-89ab-4cde-9f01-23456789abcd',
    'fedcba98-7654-4321-a987-6543210fedcb',
    'ffffffff-ffff-4fff-bfff-ffffffffffff',
  ].map((uuid): [string, () => Promise<string>] => [
    `the event ID of the event waiting to upload is ${uuid}`,
    async () => {
      expect(uuid).toMatch(UUID);
      return withTheAppsEventIds(
        withEventId(await theFile(), WAITING, () => uuid),
      );
    },
  ]),
  [
    'the event ID in the record of an event not applied is event-1, which the phone does not upload, and every other event ID is as the app gave it',
    async () => {
      const file = await theFile();
      expect(held(file, 'sync_refusals', 'id', NOT_APPLIED)).toMatch(UUID);
      const written = edited(
        file,
        `UPDATE sync_refusals SET id = 'event-1' WHERE ${NOT_APPLIED}`,
      );
      expect(
        rowsIn(
          written,
          `SELECT id, typeof(id) AS type FROM sync_refusals WHERE ${NOT_APPLIED}`,
        ),
      ).toEqual([{ id: 'event-1', type: 'text' }]);
      expect(eventIds(written)).toEqual(eventIds(file));
      return withTheAppsEventIds(written);
    },
  ],
];
