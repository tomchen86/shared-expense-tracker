import {
  listWaitingRecords,
  onNotificationRecorded,
  openNotificationAccess,
  readListedApps,
  readNotificationAccess,
  readRecordingSwitch,
  removeWaitingRecord,
  turnRecordingSwitch,
} from '../../src/ledger/recorded-notifications';

// The real ledger/recorded-notifications on the app's own module, modules/payment-notifications,
// which no acceptance test sees: they stand in for that file. The names of the module, its
// functions and its event are the ones that ledger-payment-action.test.ts looks for in the Swift,
// and ledger-payment-listener.test.ts in the Kotlin, which alone has the last three functions.

const mockList = jest.fn();
const mockRemove = jest.fn();
const mockAddListener = jest.fn();
const mockRecording = jest.fn();
const mockSetRecording = jest.fn();
const mockAndroid: Record<string, jest.Mock> = {};

jest.mock('expo', () => ({
  requireOptionalNativeModule: (name: string) =>
    name === 'PaymentNotifications'
      ? {
          list: (...asked: unknown[]) => mockList(...asked),
          remove: (...asked: unknown[]) => mockRemove(...asked),
          addListener: (...asked: unknown[]) => mockAddListener(...asked),
          recording: (...asked: unknown[]) => mockRecording(...asked),
          setRecording: (...asked: unknown[]) => mockSetRecording(...asked),
          get access() {
            return mockAndroid.access;
          },
          get openAccess() {
            return mockAndroid.openAccess;
          },
          get listedApps() {
            return mockAndroid.listedApps;
          },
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

test('says how the access is and which listed apps are there as Android’s module does', async () => {
  mockAndroid.access = jest.fn();
  mockAndroid.listedApps = jest.fn().mockResolvedValue(['Example Bank']);

  for (const access of ['missing', 'given', 'notConnected']) {
    mockAndroid.access.mockResolvedValueOnce(access);
    await expect(readNotificationAccess()).resolves.toBe(access);
  }
  await expect(readListedApps()).resolves.toEqual(['Example Bank']);
});

test('opens the page for the access, and says so when the phone has none', async () => {
  mockAndroid.openAccess = jest.fn().mockResolvedValueOnce(undefined);
  await openNotificationAccess();
  expect(mockAndroid.openAccess).toHaveBeenCalledTimes(1);

  mockAndroid.openAccess.mockRejectedValueOnce(new Error('No such page'));
  await expect(openNotificationAccess()).rejects.toThrow('No such page');
});

test('knows no access and no listed apps on an iPhone, whose module has no such functions', async () => {
  for (const name of Object.keys(mockAndroid)) delete mockAndroid[name];

  await expect(readNotificationAccess()).resolves.toBeNull();
  await expect(openNotificationAccess()).resolves.toBeUndefined();
  await expect(readListedApps()).resolves.toEqual([]);
});

test('has nothing that waits, no switch and no access where the module is not built in', async () => {
  jest.resetModules();
  jest.doMock('expo', () => ({ requireOptionalNativeModule: () => null }));
  const without = jest.requireActual<
    typeof import('../../src/ledger/recorded-notifications')
  >('../../src/ledger/recorded-notifications');

  await expect(without.listWaitingRecords()).resolves.toEqual([]);
  await expect(without.removeWaitingRecord('a.json')).resolves.toBeUndefined();
  expect(without.onNotificationRecorded(jest.fn())).not.toThrow();
  await expect(without.readRecordingSwitch()).resolves.toBeNull();
  await expect(without.readNotificationAccess()).resolves.toBeNull();
  await expect(without.openNotificationAccess()).resolves.toBeUndefined();
  await expect(without.readListedApps()).resolves.toEqual([]);
});
