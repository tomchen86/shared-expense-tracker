import {
  close,
  newPhone,
  removePhones,
  resetPhones,
  startOn,
} from '../acceptance/backup-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  FIRST_EXPENSE_HINT,
  comesToRest,
  hints,
} from '../acceptance/scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
} from '../acceptance/shell-appearance-app';
import { resetTips } from '../acceptance/tip-stand-in';

// What the seed of a flow does at the launch that brings it (ADR-0018): the screens of that launch
// show the data as the seed left it, as the flow finds it on a simulator.

let mockSeed: string | undefined;

// The build for the flows. The app asks for the variable when it loads the module that opens the
// data, which loads this one first.
jest.mock('../../src/ui/launch-seed', () => {
  process.env.EXPO_PUBLIC_E2E = '1';
  return { readLaunchSeed: async () => mockSeed };
});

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

test('a seed that does not ask for the first hints keeps them away from the launch that brings it on', async () => {
  mockSeed = encodeURIComponent('{}');
  const app = await startOn(newPhone(), { url: '/' });
  await comesToRest();
  expect(hints()).toEqual([]);
  await close(app);

  // Without a seed the app starts as a new user's.
  mockSeed = undefined;
  await startOn(newPhone(), { url: '/' });
  await comesToRest();
  expect(hints()).toEqual([FIRST_EXPENSE_HINT]);
});
