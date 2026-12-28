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
import { iconNames } from './shell-actions-app';
import { setShortcut } from './ledger-list-period-app';
import { receiveLink } from './sharing-invite-link-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { settle } from './shell-appearance-app';
import { navigationBars, titleOfBar } from './shell-tabs-app';

// The setting for recording payments (SHELL-120.3 to SHELL-129.1, SHELL-150.1 to SHELL-157.1): the row
// on Settings, the recording screen behind it, and the Shortcuts app. The phone's switch is
// payment-notifications-app's, and what it keeps of the steps that are done recording-marks-stand-in's.
// Shortcuts is a stand-in for React Native's Linking.openURL, which notes what the app opens; it
// opens the app again as Shortcuts does, with the links that the app gave it.

export const TITLE = 'Record Payments Automatically';
/**
 * What the row can have on its right while the switch of an iPhone is on, whether a payment has come in
 * or not (SHELL-152.1), in both languages: for tests that are about neither.
 */
export const TURNED_ON = ['On', 'Not Finished', '開啟', '未完成'];
export const GET = '1. Get the Shortcut';
export const GET_DONE = '1. Get the Shortcut, Done';
export const RUN = '2. Run It Once';
export const RUN_DONE = '2. Run It Once, Done';
export const PAY = '3. Make a Payment';
export const PAY_DONE = '3. Make a Payment, Done';
export const NOT_YET =
  'Not finished yet. Once the first two steps are done, the next payment you make with Apple Pay shows up in Expenses.';
export const LOOK_AT =
  "If it does not: in the Shortcuts app, open the shortcut that you added, tap “Edit”, then the arrow at the end of the sentence with “Wallet”, and check that “Automation” is on. Also, in your iPhone's Settings, tap “Apps”, “Wallet”, then “Notifications”, and check that “Allow Notifications” is on.";
export const ADD_BANK = "Add Your Bank's App";
export const NOTE =
  'Adds a payment to your expenses as pending when its notification arrives, such as one from Wallet. The notification itself is not shared with anyone.';
const GET_NOTE =
  'In Shortcuts, tap “Set Up Shortcut”, turn on “Automation”, and tap “Add Shortcut”.';
const RUN_NOTE =
  'Wait a few seconds. If iOS asks at the top of the screen, tap “Allow”.';
/** What does not need to be done, with the text below it. */
const BANK = [
  ADD_BANK,
  "Wallet can miss payments, such as ones made without Apple Pay or on a national card network like eftpos. To record those too, turn on payment notifications in your bank's app. Then, in the shortcut, tap “Edit”, tap + next to “Wallet”, and choose your bank's app.",
];
/** What stands below the switch while it is on, with nothing done yet. */
export const STEPS = [GET, GET_NOTE, RUN, RUN_NOTE, PAY, NOT_YET, ...BANK];
/** The same after a run that ended well. */
export const STEPS_RUN = [...STEPS.slice(0, 6), LOOK_AT, ...BANK];
/** The same once a payment has come in. */
export const STEPS_DONE = [GET, GET_NOTE, RUN, RUN_NOTE, PAY, ...BANK];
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

type RowValue = string | readonly string[];

/** The row on Settings, by what it says, or by one of several; null when there is none. */
export const recordingRow = (value: RowValue, title = TITLE, comma = ', ') =>
  [value]
    .flat()
    .map((one) =>
      screen.queryByRole('button', { name: `${title}${comma}${one}` }),
    )
    .find((row) => row !== null) ?? null;

/** Whether Settings has anything of the setting. */
export const hasRecordingRow = (settings = 'Settings') =>
  /Record Payments|自動記帳/.test(linesIn(screenOf(settings)).join('\n'));

async function press(button: NonNullable<ReturnType<typeof recordingRow>>) {
  await userEvent.press(button);
  await settle();
}

/** Opens the recording screen from the row on Settings, which has `value` on its right. */
export async function openRecording(
  value: RowValue,
  title = TITLE,
  comma?: string,
) {
  await waitFor(() => expect(recordingRow(value, title, comma)).toBeTruthy());
  await press(recordingRow(value, title, comma)!);
  await expectOpen(title);
}

export const leaveRecording = (title = TITLE) => goBackFrom(title);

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

/** Whether something on the recording screen that is no button has this accessibility label. */
export const hasLabel = (name: string, title = TITLE) =>
  within(screenOf(title)).queryAllByLabelText(name).length > 0 &&
  !steps(title).includes(name);

/** The steps of an iPhone that are done, by the names that a screen reader reads. */
export const whatIsDone = () => [
  ...steps().filter((name) => [GET_DONE, RUN_DONE].includes(name)),
  ...(hasLabel(PAY_DONE) ? [PAY_DONE] : []),
];
export const ALL_DONE = [GET_DONE, RUN_DONE, PAY_DONE];

/** How many checkmarks are to be seen on the recording screen, whatever a screen reader reads. */
export const checkmarks = (system: 'ios' | 'android' = 'ios') =>
  iconNames(screenOf(TITLE), system).filter((name) => name?.startsWith('check'))
    .length;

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
