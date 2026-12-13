import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { act, waitFor } from '@testing-library/react-native';
import { writeExportFile } from '../../src/backup/export';
import { importData, readExportFile } from '../../src/backup/import';
import {
  addBackAlert,
  alertsShown,
  membersShown,
  pressAlertButton,
  removeMember,
  tapMember,
} from './group-details-app';
import { mistakes, received, removeWorld, resetWorld } from './sharing-app';
import {
  APPROVE,
  NEW_MEMBER,
  approvalOf,
  approvals,
  asks,
  startDecisionApi,
  startWithInvite,
  syncs,
} from './sharing-decision-app';
import { settle } from './shell-appearance-app';
import {
  appDatabase,
  eachTestGetsAPhone,
  groupId,
  members,
  showMembers,
} from './sync-app';
import { openedByThisPhone, startEventApi } from './sync-screens-app';

// As backup-stored-json.test.tsx, for what an approval reads of a stored record: the
// stamp of a former member's "removed" unit, which the event that adds him back is based
// on (SHARING-288.1, SHARING-196.2). Runs as sharing-decision.test.tsx does: the whole app, with Brisbane
// a shared ledger that syncs and holds an invite. Those tests give the app no file picker,
// so the export file is written, checked and imported through the backup capability's own
// functions, on the app's own connection: `readExportFile` resolves for a file that
// Import Data answers with "Replace All Data?", and `importData` is its Replace.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

jest.mock('../../src/storage/expo-files', () => ({
  openDatabaseFile: (file: string) =>
    jest
      .requireActual<typeof import('../../src/storage/node')>(
        '../../src/storage/node',
      )
      .openNodeDatabase(file),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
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

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

eachTestGetsAPhone('backup-stored-json-add-back-');

let outside = '';

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
  outside = fs.mkdtempSync(path.join(os.tmpdir(), 'stored-json-file-'));
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  fs.rmSync(outside, { recursive: true, force: true });
  expect(wrong).toEqual([]);
});

/**
 * Gives the member's record in the export file `file` a "removed" unit that writes its
 * stamp twice: first as the text `bad`, then as it is. The edit is read back from the
 * file: JSON.parse reads the record as it was, and SQLite's JSON functions read `bad`.
 * Gives the stamp as it is.
 */
function writeRemovedStampTwice(file: string, memberId: string): object {
  const database = new DatabaseSync(file);
  const WHICH = "WHERE type = 'member' AND id = ?";
  try {
    const [{ record }] = database
      .prepare(`SELECT record FROM sync_records ${WHICH}`)
      .all(memberId) as { record: string }[];
    const held = JSON.parse(record) as {
      units: { removed: { value: boolean; stamp: object } };
    };
    expect(held.units.removed.value).toBe(true);
    const stamp = `"stamp":${JSON.stringify(held.units.removed.stamp)}`;
    const removed = `"removed":{"value":true,`;
    expect(record.split(removed + stamp)).toHaveLength(2);
    database
      .prepare(`UPDATE sync_records SET record = ? ${WHICH}`)
      .run(
        record.replace(removed + stamp, `${removed}"stamp":"bad",${stamp}`),
        memberId,
      );
    const [read] = database
      .prepare(
        `SELECT record, record -> '$.units.removed.stamp' AS first FROM sync_records ${WHICH}`,
      )
      .all(memberId) as { record: string; first: string }[];
    expect(JSON.parse(read.record)).toEqual(held);
    expect(read.first).toBe('"bad"');
    return held.units.removed.stamp;
  } finally {
    database.close();
  }
}

test('[BACKUP-13.3] [SHARING-288.1] [SHARING-196.2] adds a former member back, in an event based on the stamp of his "removed" unit, after an import whose member record writes that stamp twice, the first no stamp', async () => {
  await startWithInvite();
  const { Blake } = await members('Brisbane');
  await showMembers('Brisbane');
  await removeMember('Blake');
  await syncs();
  const file = await writeExportFile(appDatabase(), outside);
  const removedAt = writeRemovedStampTwice(file, Blake);
  await expect(readExportFile(appDatabase(), file)).resolves.toMatchObject({
    groups: 1,
    memberOf: [],
  });
  await act(async () => {
    await importData(appDatabase(), file, (replace) =>
      appDatabase().transaction(replace),
    );
  });
  await settle();
  await asks({ name: 'Blake' });
  await syncs();
  const row = `Blake, ${NEW_MEMBER}`;
  await waitFor(() => expect(membersShown()[0]).toBe(row));
  const menu = await tapMember(row);
  const from = received().length;
  const shown = alertsShown().length;
  await menu!.choose(APPROVE);
  expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);

  await pressAlertButton('Add Back');
  await settle();

  expect(alertsShown().slice(shown)).toEqual([addBackAlert('Blake')]);
  await waitFor(() => expect(approvals(from)).toHaveLength(1));
  const brisbane = await groupId('Brisbane');
  const events = await Promise.all(
    approvalOf(approvals(from)[0]).events.map((event) =>
      openedByThisPhone(brisbane, 1, event),
    ),
  );
  expect(events.filter((event) => event?.type === 'member')).toMatchObject([
    { id: Blake, units: { removed: { value: false, base: removedAt } } },
  ]);
  await waitFor(() => expect(membersShown()).toContain('Blake, Joined'));
  expect((await members('Brisbane')).Blake).toBe(Blake);
});
