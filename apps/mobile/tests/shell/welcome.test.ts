import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readNotificationAccess } from '../../src/ledger/recorded-notifications';
import { ensureLocalIdentity } from '../../src/shell/identity';
import { appMigrations } from '../../src/shell/migrations';
import { prepareWelcome } from '../../src/shell/welcome';
import { initializeDatabase } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { holdMarks } from '../acceptance/recording-marks-stand-in';

// Which rows the welcome page has where the phone fails to say what it can do, or says late what is done
// of the setup for recording payments. That it does not wait for one that never says what it can do is
// in the acceptance tests.

jest.mock('../../src/shell/welcome-mark', () => ({
  isWelcomePassed: async () => false,
}));
jest.mock('../../src/ledger/recorded-payments', () => ({
  readRecordingSetting: async () => 'untouched',
}));
jest.mock('../../src/ledger/recorded-notifications', () => ({
  readNotificationAccess: jest.fn(),
}));

const unhandled = jest.fn();
beforeAll(() => void process.on('unhandledRejection', unhandled));
afterAll(() => void process.off('unhandledRejection', unhandled));

/** The rows for a new user, on a phone that has had time to answer. */
async function rows() {
  const directory = mkdtempSync(join(tmpdir(), 'welcome-'));
  const database = openNodeDatabase(join(directory, 'app.db'));
  try {
    const readWelcome = prepareWelcome();
    const identity = await initializeDatabase(
      database,
      appMigrations,
      false,
      ensureLocalIdentity,
    );
    // Node tells of a rejection that nobody caught only once nothing else is waiting.
    await new Promise((resolve) => setTimeout(resolve, 20));
    return await readWelcome(database, identity);
  } finally {
    await database.close();
    rmSync(directory, { recursive: true, force: true });
  }
}

test('a phone that cannot say whether the app may read notifications gets the page without that row', async () => {
  jest.mocked(readNotificationAccess).mockResolvedValue('missing');
  expect(await rows()).toEqual(['add', 'share', 'record']);

  jest.mocked(readNotificationAccess).mockRejectedValue(new Error('No answer'));
  expect(await rows()).toEqual(['add', 'share']);
  expect(unhandled).not.toHaveBeenCalled();
});

test('the page does not wait until the phone has said what is done of the setup for recording payments', async () => {
  jest.mocked(readNotificationAccess).mockResolvedValue(null);
  const say = holdMarks();
  expect(await rows()).toEqual(['add', 'share', 'record']);
  say();
});
