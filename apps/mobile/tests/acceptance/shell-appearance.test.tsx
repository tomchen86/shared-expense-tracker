import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { Appearance } from 'react-native';
import { screen, within } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import { openApp, startApp, tab, tapTab } from './shell-tabs-app';
import {
  IOS_CARD,
  allowWrites,
  answerReduceTransparency,
  appAppearance,
  cardLook,
  changeReduceTransparency,
  fakePhoneAppearance,
  fakeReduceTransparency,
  inOrder,
  outline,
  reduceTransparencyQuestions,
  sectionsNotOpaque,
  settingsSections,
  settle,
  switchPhoneTo,
  testColorsFollowTheAppearance,
  testDatabase,
  translucentViews,
} from './shell-appearance-app';

// Runs on iOS. The iOS Appearance picker is a native segmented control, which
// these tests cannot operate (an E2E flow checks SHELL-39.1 and SHELL-40.1);
// choosing an option is tested on Android, where both platforms share the same
// code (ADR-0002).

let mockOpen: () => Promise<Database>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () => mockOpen(),
}));

let directory: string;

beforeEach(() => {
  jest.clearAllMocks();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'appearance-'));
  const file = path.join(directory, 'app.db');
  mockOpen = async () => testDatabase(file);
  allowWrites();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
});

afterEach(() => {
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

const showsOnlyTheLoadingIndicator = () => {
  expect(screen.getByLabelText('Restoring local data')).toBeOnTheScreen();
  expect(screen.queryByText('PROFILE')).toBeNull();
};

test('[SHELL-1.2] keeps only the loading indicator until iOS answers whether Reduce Transparency is on', async () => {
  fakeReduceTransparency('later');
  await openApp('/settings');
  // The test database opens within these turns; only iOS's answer is missing.
  for (let turn = 0; turn < 5; turn++) await settle();

  showsOnlyTheLoadingIndicator();

  await answerReduceTransparency(false);
  await settle();

  expect(screen.queryByLabelText('Restoring local data')).toBeNull();
  expect(screen.getByText('PROFILE')).toBeOnTheScreen();
});

test('[SHELL-26.1] puts the APPEARANCE section between PROFILE and APP', async () => {
  await startApp('/settings');

  expect(inOrder(['PROFILE', 'APPEARANCE', 'APP'])).toEqual([
    'PROFILE',
    'APPEARANCE',
    'APP',
  ]);
});

test('[SHELL-30.1] lets iOS switch the app between light and dark while the option is System', async () => {
  // Without this, iOS keeps an Expo app in light mode whatever the phone uses.
  const config = JSON.parse(
    fs.readFileSync(path.join(__dirname, '../../app.json'), 'utf8'),
  );
  expect(config.expo.userInterfaceStyle).toBe('automatic');

  await startApp('/settings');
  const chosen = jest
    .mocked(Appearance.setColorScheme)
    .mock.calls.filter(([choice]) => choice === 'light' || choice === 'dark');
  expect(chosen).toEqual([]);

  await switchPhoneTo('dark');
  expect(appAppearance()).toBe('dark');
  await switchPhoneTo('light');
  expect(appAppearance()).toBe('light');
});

testColorsFollowTheAppearance((open) => {
  mockOpen = open;
});

/** The + button's own glass on the Expenses root: none, or the glass it floats in. */
const addButtonGlass = () =>
  translucentViews(
    within(tab('Expenses')).getByRole('button', { name: 'Add expense' }),
  ).length;

test('[SHELL-36.1] adds no blur or glass of its own while Reduce Transparency is on', async () => {
  fakeReduceTransparency(true);
  await startApp('/');
  expect(translucentViews()).toHaveLength(0);

  await tapTab('Settings');

  expect(translucentViews()).toHaveLength(0);
  expect(sectionsNotOpaque()).toEqual([]);
});

test('[SHELL-36.1] takes the glass off the + button as soon as Reduce Transparency is turned on', async () => {
  await startApp('/');
  expect(addButtonGlass()).toBeGreaterThan(0);

  await changeReduceTransparency(true);

  expect(addButtonGlass()).toBe(0);
  expect(translucentViews()).toHaveLength(0);
});

test('[SHELL-36.1] brings the glass back to the + button as soon as Reduce Transparency is turned off', async () => {
  fakeReduceTransparency(true);
  await startApp('/');
  expect(addButtonGlass()).toBe(0);

  await changeReduceTransparency(false);

  expect(addButtonGlass()).toBeGreaterThan(0);
});

test('[SHELL-36.1] asks iOS about Reduce Transparency only once', async () => {
  await startApp('/');
  await changeReduceTransparency(true);
  await changeReduceTransparency(false);

  expect(addButtonGlass()).toBeGreaterThan(0);
  expect(reduceTransparencyQuestions()).toBe(1);
});

test('[SHELL-37.1] treats Reduce Transparency as on when iOS cannot answer', async () => {
  fakeReduceTransparency('error');
  await startApp('/');
  expect(addButtonGlass()).toBe(0);

  await tapTab('Settings');

  expect(screen.getByText('PROFILE')).toBeOnTheScreen();
  expect(translucentViews()).toHaveLength(0);
  expect(sectionsNotOpaque()).toEqual([]);
});

test('[SHELL-37.1] follows iOS once it reports Reduce Transparency is off', async () => {
  fakeReduceTransparency('error');
  await startApp('/');

  await changeReduceTransparency(false);

  expect(addButtonGlass()).toBeGreaterThan(0);
});

test.each([
  ['off', false],
  ['on', true],
])(
  '[SHELL-74.1] draws the PROFILE and APP sections opaque on the grouped page, with 26-pt continuous corners and no blur, glass or shadow, while Reduce Transparency is %s',
  async (_state, reduced) => {
    fakeReduceTransparency(reduced);
    await startApp('/settings');

    expect(
      settingsSections().map(({ name, marker, section }) => [
        name,
        outline(cardLook(marker, section)),
      ]),
    ).toEqual([
      ['PROFILE', IOS_CARD],
      ['APP', IOS_CARD],
    ]);
  },
);
