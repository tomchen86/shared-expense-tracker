import { fireEvent, within } from '@testing-library/react-native';
import {
  alertsShown,
  lastAlertButtons,
  membersButton,
  pressAlertButton,
} from './group-details-app';
import { linesIn } from './ledger-expense-list-app';
import { goOffline, goOnline, requestsReceived } from './sharing-app';
import {
  CREATING,
  LINK,
  OFFLINE,
  codeIn,
  eachTestGetsAnInvitingPhone,
  androidInvite as inviteSheet,
  inviteCodes,
  inviteRequests,
  isRevoke,
  startAt,
  tap,
  until,
} from './sharing-invite-app';
import { testInviteActions } from './sharing-invite-actions';
import { iconNames } from './shell-actions-app';
import { settle } from './shell-appearance-app';
import { nativeViews } from './shell-tabs-app';
import { groupId, showMembers } from './sync-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sharing-invite.test.tsx does on
// iOS: Taylor's phone with Brisbane, not a shared ledger, and the API behind `fetch`.
// Both platforms share Invite (ADR-0002); this file checks that the actions Android
// draws in it are still buttons with the names the requirements give them.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in the iOS file.
jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('./ledger-expense-app')>(
      './ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sharing-app')>('./sharing-app')
      .randomSource,
  { virtual: true },
);

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

// jest-expo otherwise maps every PNG to the same number.
jest.mock('../../assets/android-foreground.png', () => ({
  uri: 'asset:/android-foreground.png',
}));

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }), {
  virtual: true,
});
jest.mock('react-native-view-shot', () => ({ captureRef: jest.fn() }), {
  virtual: true,
});
jest.mock(
  'expo-media-library',
  () => ({
    getPermissionsAsync: jest.fn(),
    requestPermissionsAsync: jest.fn(),
    Asset: { create: jest.fn() },
  }),
  { virtual: true },
);

eachTestGetsAnInvitingPhone('sharing-invite-android-');

describe('Invite on Android', () => testInviteActions('android', inviteSheet));

const ALONE = { Brisbane: [] };

const ACTIONS = ['Share', 'Revoke Link', 'Try Again'];

/**
 * The lines of text Invite shows under its title bar, without its actions' labels:
 * Android may draw those outside React Native's text, so the tests find the actions
 * as buttons (buttonsNamed).
 */
const inviteLines = () => {
  const sheet = inviteSheet();
  if (sheet === undefined) throw new Error('Invite is not open');
  return linesIn(nativeViews(/^RCTScrollView$/, sheet)[0]).filter(
    (line) => !ACTIONS.includes(line),
  );
};

/** What a screen reader finds in Invite as a button named `name`. */
const buttonsNamed = (name: string) =>
  within(inviteSheet()!).queryAllByRole('button', { name });

const hasResult = () =>
  inviteSheet() !== undefined &&
  inviteLines().length > 0 &&
  !inviteLines().includes(CREATING);

/** Opens Brisbane's Members, presses Invite with Link, and waits for Invite to show a result. */
async function invite() {
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await until(hasResult, 'Invite to show a link or a reason');
}

/** Presses the button a screen reader finds, through that view alone (tap). */
async function press(name: string) {
  await tap(buttonsNamed(name)[0]);
  await settle();
}

const shownLink = () => inviteCodes(inviteSheet()!)[0]?.value;

test('[GROUPS-106.4] Invite with Link is an action with no chevron on Android', async () => {
  await startAt(ALONE);
  await showMembers('Brisbane');
  const action = membersButton('Invite with Link');
  expect(linesIn(action)).toEqual(['Invite with Link']);
  expect(iconNames(action, 'android')).toEqual([]);
});

test('[SHARING-91.2] shows the group title in the Android sheet and Back closes it over Members', async () => {
  await startAt(ALONE);
  await invite();
  const sheet = inviteSheet()!;
  expect(sheet.props.animationType).toBe('slide');
  const titles = within(sheet).queryAllByRole('header', {
    name: 'Brisbane',
  }).length;
  expect(buttonsNamed('Close')).toHaveLength(1);
  await fireEvent(sheet, 'requestClose');
  await settle();
  expect(inviteSheet()).toBeUndefined();
  expect(membersButton('Invite with Link')).toBeOnTheScreen();
  expect(titles).toBe(1);
});

test('[SHARING-102.1] Android asks before revoking and closes only after confirmation', async () => {
  await startAt(ALONE);
  await invite();
  const id = await groupId('Brisbane');
  const code = codeIn(inviteRequests()[0]);
  const before = shownLink();
  expect(before).toMatch(LINK);
  await press('Revoke Link');
  expect(alertsShown().at(-1)).toEqual([
    'Revoke Link?',
    "People who haven't joined yet won't be able to use this link.",
  ]);
  expect(lastAlertButtons()).toEqual(['Cancel', 'Revoke']);
  await pressAlertButton('Cancel');
  expect(requestsReceived().filter(isRevoke)).toEqual([]);
  expect(shownLink()).toBe(before);
  await press('Revoke Link');
  expect(requestsReceived().filter(isRevoke)).toEqual([]);
  await pressAlertButton('Revoke');
  await until(() => !inviteSheet(), 'Invite to close');
  expect(
    requestsReceived()
      .filter(isRevoke)
      .map(({ path }) => path),
  ).toEqual([`/groups/${id}/invites/${code}`]);
  expect(membersButton('Invite with Link')).toBeOnTheScreen();
});

test('[SHARING-104.1] shows Try Again as one button on Android, which prepares the invite again', async () => {
  await startAt(ALONE);
  goOffline();

  await invite();

  expect(inviteLines()).toEqual([OFFLINE]);
  expect(buttonsNamed('Try Again')).toHaveLength(1);
  expect(buttonsNamed('Try Again')[0]).toBeEnabled();
  for (const label of ['Share', 'Revoke Link', 'Invite actions']) {
    expect(buttonsNamed(label)).toEqual([]);
  }
  expect(shownLink()).toBeUndefined();

  goOnline();
  await press('Try Again');
  await until(hasResult, 'Invite to show a link or a reason');

  expect(shownLink()).toMatch(LINK);
  expect(buttonsNamed('Try Again')).toEqual([]);
});
