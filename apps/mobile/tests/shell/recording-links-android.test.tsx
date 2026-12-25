import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Alert } from 'react-native';
import type { Database } from '../../src/storage';
import { WAYS_BACK } from '../../src/shell/recording-run';
import { readLink } from '../acceptance/recording-setting-app';
import {
  forgetLinks,
  receiveLink,
  startAppFromLink,
} from '../acceptance/sharing-invite-link-app';
import {
  allowWrites,
  fakePhoneAppearance,
  testDatabase,
} from '../acceptance/shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  startApp,
  tab,
} from '../acceptance/shell-tabs-app';

// Runs on Android, which has no setting for recording payments. Any website can open the links with
// which Shortcuts comes back to the app all the same. On iOS: shell-recording-setting.test.tsx.

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));
// The tab bar's symbols come from a font on the phone.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let directory: string;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'recording-links-'));
  mockOpen = async () => testDatabase(path.join(directory, 'app.db'));
  allowWrites();
  fakePhoneAppearance('light');
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  forgetLinks();
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const links = Object.values(readLink(`shortcuts://run?${WAYS_BACK}`).values);

test('opens no screen for the links back from Shortcuts while the app runs', async () => {
  expect(links).toHaveLength(3);
  await startApp('/settings');

  for (const link of links) {
    await receiveLink(`${link}?result=`);
    expect(selectedTab()).toBe('Settings');
    expect(navigationBarTitles(tab('Settings'))).toEqual(['Settings']);
  }
  expect(Alert.alert).not.toHaveBeenCalled();
});

test('opens as usual when one of them starts the app', async () => {
  await startAppFromLink(links[0]);

  expect(selectedTab()).toBe('Expenses');
  expect(navigationBarTitles(tab('Expenses'))).toEqual(['Expenses']);
  expect(Alert.alert).not.toHaveBeenCalled();
});
