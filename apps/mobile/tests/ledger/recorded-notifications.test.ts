import {
  listWaitingRecords,
  onNotificationRecorded,
  readRecordingSwitch,
  removeWaitingRecord,
  turnRecordingSwitch,
} from '../../src/ledger/recorded-notifications';

// The real ledger/recorded-notifications on the app's own module, modules/payment-notifications,
// which no acceptance test sees: they stand in for that file. The names of the module, its
// functions and its event are the ones that ledger-payment-action.test.ts looks for in the Swift.

const mockList = jest.fn();
const mockRemove = jest.fn();
const mockAddListener = jest.fn();
const mockRecording = jest.fn();
const mockSetRecording = jest.fn();

jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'PaymentNotifications'
      ? {
          list: (...asked: unknown[]) => mockList(...asked),
          remove: (...asked: unknown[]) => mockRemove(...asked),
          addListener: (...asked: unknown[]) => mockAddListener(...asked),
          recording: (...asked: unknown[]) => mockRecording(...asked),
          setRecording: (...asked: unknown[]) => mockSetRecording(...asked),
        }
      : null,
}));

test('hands over every file that waits as the module gives it, also one that it cannot read', async () => {
  const waiting = [
    { name: 'a.json', text: '{"version":1}' },
    { name: 'b.json', text: null },
  ];
  mockList.mockResolvedValue(waiting);

  await expect(listWaitingRecords()).resolves.toEqual(waiting);
});

test('deletes a file by its name, and says so when the module cannot', async () => {
  mockRemove.mockResolvedValueOnce(undefined);
  await removeWaitingRecord('a.json');
  expect(mockRemove.mock.calls).toEqual([['a.json']]);

  mockRemove.mockRejectedValueOnce(new Error('The file cannot be deleted'));
  await expect(removeWaitingRecord('b.json')).rejects.toThrow(
    'The file cannot be deleted',
  );
});

test('passes on the word that a file was written until nobody listens any more', () => {
  const remove = jest.fn();
  mockAddListener.mockReturnValue({ remove });
  const listener = jest.fn();

  const end = onNotificationRecorded(listener);
  const [[event, hear]] = mockAddListener.mock.calls as [[string, () => void]];
  expect(event).toBe('onRecorded');
  hear();
  expect(listener).toHaveBeenCalledTimes(1);
  expect(remove).not.toHaveBeenCalled();

  end();
  expect(remove).toHaveBeenCalledTimes(1);
});

test('says how the recording switch is as the module does, null included', async () => {
  for (const recording of ['untouched', 'on', 'off', null]) {
    mockRecording.mockResolvedValueOnce(recording);
    await expect(readRecordingSwitch()).resolves.toBe(recording);
  }
});

test('turns the recording switch, and says so when the module cannot', async () => {
  mockSetRecording.mockResolvedValueOnce(undefined);
  await turnRecordingSwitch(true);
  expect(mockSetRecording.mock.calls).toEqual([[true]]);

  mockSetRecording.mockRejectedValueOnce(new Error('No space'));
  await expect(turnRecordingSwitch(false)).rejects.toThrow('No space');
});

test('has nothing that waits, and no switch, where the module is not built in, as on Android', async () => {
  jest.resetModules();
  jest.doMock('expo', () => ({ requireOptionalNativeModule: () => null }));
  const without = jest.requireActual<
    typeof import('../../src/ledger/recorded-notifications')
  >('../../src/ledger/recorded-notifications');

  await expect(without.listWaitingRecords()).resolves.toEqual([]);
  await expect(without.removeWaitingRecord('a.json')).resolves.toBeUndefined();
  expect(without.onNotificationRecorded(jest.fn())).not.toThrow();
  await expect(without.readRecordingSwitch()).resolves.toBeNull();
});
