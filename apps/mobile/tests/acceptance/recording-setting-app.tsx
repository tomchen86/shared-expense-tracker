import { Linking } from 'react-native';
import {
  screen,
  userEvent,
  waitFor,
  within,
} from '@testing-library/react-native';
import {
  accessibleName,
  expectOpen,
  goBackFrom,
  isOpen,
  screenOf,
} from './group-details-app';
import { linesIn } from './ledger-expense-list-app';
import { setShortcut } from './ledger-list-period-app';
import { receiveLink } from './sharing-invite-link-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import { navigationBars, titleOfBar } from './shell-tabs-app';

// The setting for recording payments (SHELL-120.1 to SHELL-129.1): the row on Settings, the
// recording screen behind it, and the Shortcuts app. The phone's switch is payment-notifications-app's.
// Shortcuts is a stand-in for React Native's Linking.openURL, which notes what the app opens; it
// opens the app again as Shortcuts does, with the links that the app gave it.

export const TITLE = 'Record Payments Automatically';
export const GET = '1. Get the Shortcut';
export const RUN = '2. Run It Once';
export const RUN_DONE = '2. Run It Once, Done';
export const ADD_BANK = "Add Your Bank's App";
export const NOTE =
  'Adds a payment to your expenses as pending when its notification arrives, such as one from Wallet. The notification itself is not shared with anyone.';
/** The three steps, each with the text below it. */
export const STEPS = [
  GET,
  'In Shortcuts, tap “Set Up Shortcut”, turn on “Automation”, and tap “Add Shortcut”.',
  RUN,
  'Wait a few seconds. If iOS asks at the top of the screen, tap “Allow”.',
  ADD_BANK,
  "Wallet can miss payments, such as ones made without Apple Pay or on a national card network like eftpos. To record those too, turn on payment notifications in your bank's app. Then, in the shortcut, tap “Edit”, tap + next to “Wallet”, and choose your bank's app.",
];
export const HIDDEN =
  'Payments that were recorded before are hidden, not deleted.';
export const STILL_THERE =
  'If you added the shortcut, it is still in the Shortcuts app but records nothing. To delete it, touch and hold it there, then tap “Delete”.';
export const NOT_RUN = [
  'Unable to Run Shortcut',
  'If iOS asked, run it again and tap “Allow”. If it did not, get the shortcut first.',
];
export const NOT_OPENED = [
  'Unable to Open Shortcuts',
  'The Shortcuts app may not be on this phone. You can get it from the App Store.',
];

// The two screens

/** The row on Settings, by what it says; null when there is none. */
export const recordingRow = (value: string, title = TITLE, comma = ', ') =>
  screen.queryByRole('button', { name: `${title}${comma}${value}` });

/** Whether Settings has anything of the setting. */
export const hasRecordingRow = (settings = 'Settings') =>
  /Record Payments|自動記帳/.test(linesIn(screenOf(settings)).join('\n'));

async function press(button: NonNullable<ReturnType<typeof recordingRow>>) {
  await userEvent.press(button);
  await settle();
}

/** Opens the recording screen from the row on Settings, which has `value` on its right. */
export async function openRecording(
  value: string,
  title = TITLE,
  comma?: string,
) {
  await waitFor(() => expect(recordingRow(value, title, comma)).toBeTruthy());
  await press(recordingRow(value, title, comma)!);
  await expectOpen(title);
}

export const leaveRecording = () => goBackFrom(TITLE);

/** Turns the switch on the recording screen, and is sure that it turned. */
export const turnRecording = (on: boolean) => setShortcut(TITLE, on);

/** How many recording screens are open, one over the other. */
export const recordingScreens = () =>
  navigationBars().filter((bar) => titleOfBar(bar) === TITLE).length;

/**
 * What the recording screen says from top to bottom, without the spaces and without what is no
 * word, such as a chevron: how the texts are divided is not the spec's.
 */
export const said = (title = TITLE) =>
  plain(linesIn(screenOf(title)).filter((line) => /[\p{L}\p{N}]/u.test(line)));

/** Whether `text` stands on the recording screen as a text of its own. */
export const hasText = (text: string, title = TITLE) =>
  linesIn(screenOf(title)).includes(text);

export const plain = (texts: readonly string[]) =>
  texts.join('').replace(/\s/g, '');

/** The buttons of the recording screen, by their names, from top to bottom. */
export const steps = (title = TITLE) =>
  within(screenOf(title)).queryAllByRole('button').map(accessibleName);

export async function tapStep(name: string, title = TITLE) {
  const step = within(screenOf(title)).queryByRole('button', { name });
  expect(step).toBeTruthy();
  await press(step!);
}

export { isOpen };

// Shortcuts

/** Call from beforeEach: everything that the app opens can be opened. */
export const shortcutsCanBeOpened = () =>
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);

/**
 * The Shortcuts app is not on the phone. React Native then rejects its own links, as it does each
 * link that nothing opens. The browser still opens a shortcut's iCloud link.
 */
export const shortcutsCannotBeOpened = () =>
  jest.spyOn(Linking, 'openURL').mockImplementation(async (url) => {
    if (url.startsWith('shortcuts://'))
      throw new Error(`Unable to open URL: ${url}`);
  });

/** What the app has opened, in order. */
export const opened = () =>
  jest.mocked(Linking.openURL).mock.calls.map(([url]) => url);

/** A link's address and what stands behind it, as Shortcuts reads it: `+` is no space there. */
export function readLink(url: string) {
  const at = url.indexOf('?');
  const [address, query] =
    at < 0 ? [url, ''] : [url.slice(0, at), url.slice(at + 1)];
  const values: Record<string, string> = {};
  for (const part of query.split('&').filter(Boolean)) {
    const equals = part.indexOf('=');
    values[part.slice(0, equals)] = decodeURIComponent(part.slice(equals + 1));
  }
  return { address, values };
}

export type WayBack = 'x-success' | 'x-cancel' | 'x-error';

/** What Shortcuts puts behind the link back (Apple's Shortcuts User Guide, x-callback-url). */
const BEHIND = {
  'x-success': 'result=',
  'x-cancel': '',
  'x-error': 'errorMessage=The%20shortcut%20could%20not%20be%20found.',
};

/** The link with which Shortcuts would open the app after the last run, however it ended. */
export function linkBack(way: WayBack) {
  const run = opened().findLast((url) => url.includes('run-shortcut'));
  const link = run && readLink(run).values[way];
  if (!link) throw new Error(`The app gave Shortcuts no ${way}`);
  return BEHIND[way]
    ? `${link}${link.includes('?') ? '&' : '?'}${BEHIND[way]}`
    : link;
}

/**
 * Shortcuts opens the app, which still runs, after the last run. The app was in the background
 * meanwhile: Shortcuts comes to the front for each run.
 */
export async function comesBackWith(way: WayBack) {
  await goesToBackground();
  await receiveLink(linkBack(way));
  await comesToForeground();
}
