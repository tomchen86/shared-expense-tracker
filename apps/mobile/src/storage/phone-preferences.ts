import { File } from 'expo-file-system';
import type { Database } from './database';

export interface PhonePreferences {
  /** What was written last; undefined before the first time. */
  read: () => string | undefined;
  write: (text: string) => void;
}

/**
 * A file of what belongs to this phone and not to its data: beside the database and named after it, so
 * neither an export, which is a copy of the database, nor Replace, which writes into it, has it.
 */
async function fileBeside(database: Database, ending: string): Promise<File> {
  const [{ file: databaseFile }] = await database.all<{ file: string }>(
    "SELECT file FROM pragma_database_list WHERE name = 'main'",
  );
  if (!databaseFile) throw new Error('The database has no file');
  const path = databaseFile.split('/').map(encodeURIComponent).join('/');
  return new File(`file://${path}.${ending}`);
}

/** The file of the phone's own settings (SHELL-89.1). */
export async function phonePreferences(
  database: Database,
): Promise<PhonePreferences> {
  const file = await fileBeside(database, 'periods.json');
  return {
    read: () => (file.exists ? file.textSync() : undefined),
    write: (text) => {
      if (!file.exists) file.create({ intermediates: true });
      file.writeSync(text);
    },
  };
}

/**
 * That something was done on this phone: an empty file, `name`, which is there or is not, and never half
 * of it.
 */
export async function phoneMark(database: Database, name: string) {
  const file = await fileBeside(database, name);
  return {
    isSet: () => file.exists,
    set: () => {
      if (!file.exists) file.create({ intermediates: true });
    },
    takeAway: () => {
      if (file.exists) file.delete();
    },
  };
}
