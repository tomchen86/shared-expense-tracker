import { TEXTS_WITH_NUL } from '../../src/backup/import';
import { appMigrations } from '../../src/shell/migrations';
import { initializeDatabase, type Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';

// The import looks for NUL with one query made from the schema. The acceptance tests put a
// NUL in each text column that holds text in their file; these go through every column
// the schema declares TEXT, so a column left out of the query fails here.

interface Column {
  table: string;
  column: string;
  type: string;
}

let phone: Database;

beforeEach(async () => {
  phone = openNodeDatabase(':memory:');
  await initializeDatabase(phone, appMigrations, false, async () => undefined);
  // A row is written a table at a time, with a value of its type in each column.
  await phone.exec(
    'PRAGMA foreign_keys = OFF; PRAGMA ignore_check_constraints = ON',
  );
});

afterEach(async () => {
  await phone.close();
});

const columnsOf = (database: Database) =>
  database.all<Column>(
    `SELECT tables.name AS "table", columns.name AS "column", lower(columns.type) AS type
       FROM sqlite_master AS tables JOIN pragma_table_info(tables.name) AS columns
       WHERE tables.type = 'table' AND substr(tables.name, 1, 7) <> 'sqlite_'
       ORDER BY tables.name, columns.cid`,
  );

async function rowsWithNul(database: Database) {
  const [{ query }] = await database.all<{ query: string }>(TEXTS_WITH_NUL);
  return (await database.all(query)).length;
}

test('finds a NUL in each text column of each table, one at a time, and none in a row without one', async () => {
  const columns = await columnsOf(phone);
  const texts = columns.filter(({ type }) => type === 'text');
  // The schema has text columns in many tables, the recorded migrations among them.
  expect(texts.length).toBeGreaterThan(100);
  expect(texts.map(({ table }) => table)).toContain('_migrations');

  for (const held of texts) {
    const row = columns.filter(({ table }) => table === held.table);
    const insert = (text: string) =>
      phone.exec(
        `DELETE FROM "${held.table}";
         INSERT INTO "${held.table}" (${row.map(({ column }) => `"${column}"`).join(', ')})
           VALUES (${row
             .map((other) =>
               other.column === held.column
                 ? text
                 : other.type === 'text'
                   ? "'a'"
                   : '1',
             )
             .join(', ')})`,
      );

    await insert("'a'");
    expect([held, await rowsWithNul(phone)]).toEqual([held, 0]);
    for (const withNul of ['6100', '0061', '00']) {
      await insert(`CAST(X'${withNul}' AS TEXT)`);
      expect([held, withNul, await rowsWithNul(phone)]).toEqual([
        held,
        withNul,
        1,
      ]);
    }
    await phone.exec(`DELETE FROM "${held.table}"`);
  }
});

test('finds no NUL where a text column holds NULL, or the escape of one', async () => {
  await phone.exec(
    `INSERT INTO join_requests (code, secret, groupName, name)
       VALUES ('code', NULL, '\\u0000x', 'Taylor')`,
  );

  expect(
    await phone.all('SELECT secret, hex(groupName) AS name FROM join_requests'),
  ).toEqual([{ secret: null, name: '5C753030303078' }]);
  expect(await rowsWithNul(phone)).toBe(0);
});
