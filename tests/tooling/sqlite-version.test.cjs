const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '../..');

// An import, and a move to a new phone, compare the file's `sqlite_master` text with the
// phone's own, letter for letter (BACKUP-24.1, `apps/mobile/src/backup/import.ts`). SQLite
// wrote that text when the migrations ran, and decides how it reads after `ALTER TABLE`.
// Two phones whose migrations ran on SQLite versions that write it differently would
// each refuse the other's sound export file as damaged. No Jest test can tell, because
// Jest does not run the SQLite the app ships, so a change of that SQLite stops here.
const CHECKED_SQLITE_VERSION = '3.53.3';

const CROSS_VERSION_CHECK = `
The SQLite that expo-sqlite builds into the app is no longer ${CHECKED_SQLITE_VERSION}.
Before this merges, check on iOS and on Android that export files still cross it (#188):

1. Install the build from before the upgrade on a device that never ran the app, so its
   migrations run on the old SQLite. Add a personal expense and a group, then Export Data.
2. Install the upgraded build on another device that never ran the app, so its
   migrations run on the new SQLite. Import Data with the file from step 1: it must
   show the summary, not "This file is damaged or was not exported by this app."
3. The other way round: Export Data on the upgraded build, and Import Data with that
   file on the build from before the upgrade.
4. Install the upgraded build over the one from step 1, keeping its data, and Import
   Data there with the file from step 3.

When all of them import, put the results in the PR's Verification and set
CHECKED_SQLITE_VERSION in tests/tooling/sqlite-version.test.cjs to the new version.
If one is refused, the comparison in apps/mobile/src/backup/import.ts must stop
depending on how SQLite writes the text before the upgrade merges.
`;

function builtSqliteVersions() {
  const vendor = path.join(
    path.dirname(
      require.resolve('expo-sqlite/package.json', {
        paths: [path.join(root, 'apps/mobile')],
      }),
    ),
    'vendor',
  );
  if (!fs.existsSync(vendor)) return [];
  return fs
    .readdirSync(vendor)
    .map((directory) => path.join(vendor, directory, 'sqlite3.h'))
    .filter((header) => fs.existsSync(header))
    .map(
      (header) =>
        /^#define SQLITE_VERSION\s+"([^"]+)"/m.exec(
          fs.readFileSync(header, 'utf8'),
        )?.[1],
    );
}

test('the SQLite that expo-sqlite builds is the one export files were checked across', () => {
  const versions = builtSqliteVersions();
  // The plain build and the SQLCipher one; no source found is a change to check too.
  if (
    versions.length === 0 ||
    versions.some((version) => version !== CHECKED_SQLITE_VERSION)
  ) {
    throw new Error(
      `Found SQLite ${JSON.stringify(versions)}.\n${CROSS_VERSION_CHECK}`,
    );
  }
});
