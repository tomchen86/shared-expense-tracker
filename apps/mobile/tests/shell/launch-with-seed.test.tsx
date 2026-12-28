import {
  newPhone,
  removePhones,
  resetPhones,
  startOn,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import { comesToRest, hints } from '../acceptance/scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';
import { isWelcomed } from '../acceptance/shell-welcome-app';
import { resetTips } from '../acceptance/tip-stand-in';

// What the seed of a flow does at the launch that brings it (ADR-0018): the screens of that launch
// show the data as the seed left it, as the flow finds it on a simulator. The app reads a seed once in
// its life, so this file has one launch.

// The build for the flows. The app asks for the variable when it loads the module that opens the
// data, which loads this one first.
jest.mock('../../src/ui/launch-seed', () => {
  process.env.EXPO_PUBLIC_E2E = '1';
  return { readLaunchSeed: async () => encodeURIComponent('{}') };
});

let mockIsPassed = false;

// A phone on which "Continue" was never tapped.
jest.mock('../../src/shell/welcome-mark', () => ({
  isWelcomePassed: async () => mockIsPassed,
  passWelcome: async () => {
    mockIsPassed = true;
  },
}));

jest.mock('../../src/ui/system-tip', () =>
  jest.requireActual('../acceptance/tip-stand-in'),
);

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/backup-app')>(
        '../acceptance/backup-app',
      )
      .openPhoneDatabase(),
}));

beforeEach(() => {
  resetPhones();
  resetPhone();
  resetTips();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(async () => {
  delete process.env.EXPO_PUBLIC_E2E;
  jest.restoreAllMocks();
  await removePhones();
});

test('a seed passes the welcome page, and keeps the first hints away unless it asks for them, from the launch that brings it on', async () => {
  await startOn(newPhone(), { url: '/' });
  expect(isWelcomed()).toBe(false);
  // Saved too, for the flow can launch the app again without a seed.
  expect(mockIsPassed).toBe(true);
  await comesToRest();
  expect(hints()).toEqual([]);
});
