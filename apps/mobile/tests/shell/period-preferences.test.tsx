import { Alert, Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import {
  PeriodPreferencesProvider,
  usePeriodPreferences,
} from '../../src/shell/period-preferences';
import type { Database } from '../../src/storage';

/** What the phone's file holds; none before the first change. */
let mockText: string | undefined;
let mockWrites: (text: string) => void;
let mockFound = true;
jest.mock('../../src/storage/phone-preferences', () => ({
  phonePreferences: async () => {
    if (!mockFound) throw new Error('No file');
    return {
      read: () => mockText,
      write: (text: string) => mockWrites(text),
    };
  },
}));

let settings: ReturnType<typeof usePeriodPreferences>;
function Settings() {
  settings = usePeriodPreferences();
  return <Text>Settings</Text>;
}

async function start() {
  await render(
    <PeriodPreferencesProvider database={{} as Database}>
      <Settings />
    </PeriodPreferencesProvider>,
  );
  await act(async () => undefined);
}

const change = (update: Parameters<typeof settings.change>[0]) =>
  act(async () => settings.change(update));

const OFF = { quarter: false, fortnight: false };

beforeEach(() => {
  mockText = undefined;
  mockFound = true;
  mockWrites = (text) => {
    mockText = text;
  };
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => jest.restoreAllMocks());

test('keeps the periods that are on and Payday, also while Fortnight is off, for the next start', async () => {
  await start();
  expect(settings.preferences).toEqual(OFF);
  await change({ fortnight: true, payday: '2026-09-25' });
  await change({ quarter: true });
  await change({ fortnight: false });
  const last = { quarter: true, fortnight: false, payday: '2026-09-25' };
  expect(settings.preferences).toEqual(last);

  await screen.unmount();
  await start();
  expect(settings.preferences).toEqual(last);
  expect(Alert.alert).not.toHaveBeenCalled();
});

test.each([
  ['cut short', '{"quarter":tr'],
  ['not an object', 'null'],
  ['of another form', '{"quarter":1,"fortnight":false}'],
  [
    'with a Payday that is no date',
    '{"quarter":true,"fortnight":true,"payday":"2026-02-30"}',
  ],
  ['with Fortnight on and no Payday', '{"quarter":true,"fortnight":true}'],
])('has both off from a file %s, and writes over it', async (_, text) => {
  mockText = text;
  await start();
  expect(settings.preferences).toEqual(OFF);
  await change({ quarter: true });
  expect(JSON.parse(mockText)).toEqual({ quarter: true, fortnight: false });
});

test('says so and changes nothing when the file cannot be written or found', async () => {
  mockWrites = () => {
    throw new Error('The disk is full');
  };
  await start();
  await change({ quarter: true });
  expect(settings.preferences).toEqual(OFF);
  expect(Alert.alert).toHaveBeenCalledTimes(1);

  await screen.unmount();
  mockFound = false;
  await start();
  await change({ quarter: true });
  expect(settings.preferences).toEqual(OFF);
  expect(Alert.alert).toHaveBeenCalledTimes(2);
});
