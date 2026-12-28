import type { Database } from '../../src/storage';

// Stands in for src/ledger/recording-marks on every phone of every test (jest.setup.cjs): the phone
// keeps by itself what is done of the setup for recording payments (SHELL-154.1). A phone is its
// database file, so what it keeps lasts over a relaunch, another phone has nothing of it, and a new one
// starts with nothing done. It keeps whatever marks the app asks for, by their names, and gives none of
// them a meaning. A test file that wants the app's own file instead says so with `jest.mock`, which
// comes after the setup and so holds.
//
// Nothing here may import @testing-library/react-native: it adds hooks as it loads, and this file can
// first be loaded while a test runs.

const phone = {
  marks: new Map<unknown, Set<string>>(),
  canBeRead: true,
  canBeSaved: true,
  held: undefined as Promise<void> | undefined,
};

/** Call from beforeEach in a test that has the marks fail or wait. */
export function resetMarks() {
  phone.canBeRead = true;
  phone.canBeSaved = true;
  phone.held = undefined;
}

export function marksCanBeRead(can: boolean) {
  phone.canBeRead = can;
}

/** Whether a mark can be set or taken away, as it cannot on a full disk. */
export function marksCanBeSaved(can: boolean) {
  phone.canBeSaved = can;
}

/** The phone says nothing of its marks until the returned function is called, inside `act`. */
export function holdMarks() {
  let release = () => undefined as void;
  phone.held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return () => {
    phone.held = undefined;
    release();
  };
}

/** The marks of the phone that `database` is on. One in memory, without a file, is a phone of its own. */
async function marksOf(database: Database): Promise<Set<string>> {
  const [main] = await database.all<{ file: string }>(
    "SELECT file FROM pragma_database_list WHERE name = 'main'",
  );
  const key = main?.file || database;
  const marks = phone.marks.get(key) ?? new Set();
  phone.marks.set(key, marks);
  return marks;
}

export const recordingMarks = {
  async isMarked(database: Database, mark: string) {
    await phone.held;
    if (!phone.canBeRead) throw new Error('The mark cannot be read');
    return (await marksOf(database)).has(mark);
  },
  async keepMark(database: Database, mark: string, isSet: boolean) {
    if (!phone.canBeSaved) throw new Error('disk full');
    const marks = await marksOf(database);
    if (isSet) marks.add(mark);
    else marks.delete(mark);
  },
} satisfies typeof import('../../src/ledger/recording-marks');
