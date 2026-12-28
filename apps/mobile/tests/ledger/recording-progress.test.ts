import {
  keepPaymentCameIn,
  keepShortcutRun,
  readRecordingProgress,
  subscribeToRecordingProgress,
} from '../../src/ledger/recording-progress';
import type { Database } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import {
  marksCanBeRead,
  marksCanBeSaved,
  recordingMarks,
  resetMarks,
} from '../acceptance/recording-marks-stand-in';
import { markCannotBeRead } from './slow-marks';

// What the screens are told of the setup for recording payments when the phone can keep only a part of
// it, and how often. What a screen then shows is in tests/shell/recording-setting.test.tsx.

let database: Database;
let told: jest.Mock;

beforeEach(() => {
  resetMarks();
  database = openNodeDatabase(':memory:');
  told = jest.fn();
});

afterEach(async () => {
  jest.restoreAllMocks();
  await database.close();
});

test('tells once of all that a payment shows, so that no screen has a part of it', async () => {
  subscribeToRecordingProgress(database, told);
  await keepPaymentCameIn(database);
  expect(told.mock.calls).toEqual([
    [{ shortcutRan: true, paymentCameIn: true }],
  ]);
});

test('tells only of what the phone could keep of a payment', async () => {
  subscribeToRecordingProgress(database, told);
  const { keepMark } = recordingMarks;
  jest
    .spyOn(recordingMarks, 'keepMark')
    .mockImplementation(async (on, mark, isSet) => {
      if (mark === 'shortcutRan') throw new Error('disk full');
      await keepMark(on, mark, isSet);
    });

  await keepPaymentCameIn(database);
  expect(told.mock.calls).toEqual([[{ paymentCameIn: true }]]);
  expect(await readRecordingProgress(database)).toEqual({
    shortcutRan: false,
    paymentCameIn: true,
  });
});

test('takes a run that failed as not done also when the phone cannot keep that', async () => {
  await keepShortcutRun(database, true);
  subscribeToRecordingProgress(database, told);
  marksCanBeSaved(false);

  await keepShortcutRun(database, false);
  expect(told.mock.calls).toEqual([[{ shortcutRan: false }]]);
});

test('takes what it cannot read as not done', async () => {
  await keepPaymentCameIn(database);
  marksCanBeRead(false);
  expect(await readRecordingProgress(database)).toEqual({
    shortcutRan: false,
    paymentCameIn: false,
  });
});

test.each([
  { unread: 'shortcutRan', kept: { shortcutRan: false, paymentCameIn: true } },
  {
    unread: 'paymentCameIn',
    kept: { shortcutRan: true, paymentCameIn: false },
  },
])(
  'takes only $unread as not done when that is all it cannot read',
  async ({ unread, kept }) => {
    await keepPaymentCameIn(database);
    markCannotBeRead(unread);
    expect(await readRecordingProgress(database)).toEqual(kept);
  },
);

test('tells nobody who has stopped listening, and nobody of another phone', async () => {
  const other = openNodeDatabase(':memory:');
  const stopListening = subscribeToRecordingProgress(database, told);
  await keepPaymentCameIn(other);
  stopListening();
  await keepPaymentCameIn(database);
  expect(told).not.toHaveBeenCalled();
  await other.close();
});
