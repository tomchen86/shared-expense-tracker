import { DatabaseSync } from 'node:sqlite';

// What the backup-stored-json tests share: an export file is a SQLite database
// (BACKUP-3.1), and these read one and write a key of a stored JSON text twice in it, with
// node:sqlite. JSON.parse reads the last value of a key written twice, as the backup import
// judges a stored record (BACKUP-48.3); SQLite's JSON functions read the first.

/** What `sql` reads from the SQLite database `file`. */
export function rowsIn<Row>(file: string, sql: string, ...values: string[]) {
  const database = new DatabaseSync(file, { readOnly: true });
  try {
    return database.prepare(sql).all(...values) as Row[];
  } finally {
    database.close();
  }
}

/** The ID of the one row of `table` in `file` that `where`, an SQL condition, picks. */
export function idIn(file: string, table: string, where: string): string {
  const rows = rowsIn<{ id: string }>(
    file,
    `SELECT id FROM ${table} WHERE ${where}`,
  );
  expect(rows).toHaveLength(1);
  return rows[0].id;
}

/** A key of a stored text, as the keys that lead to it, and the value it is first written with. */
export type Twice = [keys: string[], first: unknown];

/**
 * `value` as JSON, with each key of `twice` written twice: first with the value given for
 * it, then with the value it has.
 */
export function writtenTwice(value: unknown, twice: Twice[]): string {
  const held = value as Record<string, unknown>;
  for (const [[key]] of twice)
    if (!(key in held)) throw new Error(`Nothing is written under ${key}`);
  return `{${Object.entries(held)
    .map(([name, under]) => {
      const written = (of: unknown) =>
        `${JSON.stringify(name)}:${JSON.stringify(of)}`;
      const here = twice.filter(([[key]]) => key === name);
      if (here.length === 0) return written(under);
      const whole = here.find(([keys]) => keys.length === 1);
      return whole
        ? `${written(whole[1])},${written(under)}`
        : `${JSON.stringify(name)}:${writtenTwice(
            under,
            here.map(([[, ...rest], first]) => [rest, first]),
          )}`;
    })
    .join(',')}}`;
}

/** Where a stored text is: the column of the table, in the one row `where` picks. */
export interface Stored {
  table: string;
  column: string;
  where: string;
}

/**
 * Makes the stored text that `values` pick in the database `file` write each key of `twice`
 * twice: first with the value given for it, then with the value it has. The edit is read
 * back from the file: JSON.parse reads the text as it was, and SQLite's JSON functions read
 * the first value of each key.
 */
export function writeKeysTwice(
  file: string,
  { table, column, where }: Stored,
  values: string[],
  twice: Twice[],
) {
  const database = new DatabaseSync(file);
  try {
    const read = () =>
      database
        .prepare(`SELECT ${column} AS text FROM ${table} WHERE ${where}`)
        .all(...values) as { text: string }[];
    const stored = read();
    expect(stored).toHaveLength(1);
    const [{ text }] = stored;
    database
      .prepare(`UPDATE ${table} SET ${column} = ? WHERE ${where}`)
      .run(writtenTwice(JSON.parse(text), twice), ...values);
    const [after] = read();
    expect(after.text).not.toBe(text);
    expect(JSON.parse(after.text)).toEqual(JSON.parse(text));
    for (const [keys, first] of twice) {
      const [{ taken }] = database
        .prepare(`SELECT ? -> ? AS taken`)
        .all(after.text, `$.${keys.join('.')}`) as { taken: string }[];
      expect(JSON.parse(taken)).toEqual(first);
      expect(JSON.parse(taken)).not.toEqual(
        keys.reduce<unknown>(
          (under, key) => (under as Record<string, unknown>)[key],
          JSON.parse(text),
        ),
      );
    }
  } finally {
    database.close();
  }
}
