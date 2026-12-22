import { File } from 'expo-file-system';
import type { Database } from './database';

export interface PhonePreferences {
  /** What was written last; undefined before the first time. */
  read: () => string | undefined;
  write: (text: string) => void;
}

/**
 * The file of the settings that belong to this phone and not to its data: beside the database, so
 * neither an export, which is a copy of the database, nor Replace, which writes into it, has them
 * (SHELL-89.1).
 */
export async function phonePreferences(
  database: Database,
): Promise<PhonePreferences> {
  const [{ file: databaseFile }] = await database.all<{ file: string }>(
    "SELECT file FROM pragma_database_list WHERE name = 'main'",
  );
  if (!databaseFile) throw new Error('The database has no file');
  const path = databaseFile.split('/').map(encodeURIComponent).join('/');
  const file = new File(`file://${path}.periods.json`);
  return {
    read: () => (file.exists ? file.textSync() : undefined),
    write: (text) => {
      if (!file.exists) file.create({ intermediates: true });
      file.writeSync(text);
    },
  };
}
