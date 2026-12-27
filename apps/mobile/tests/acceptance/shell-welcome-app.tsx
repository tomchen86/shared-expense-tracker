import {
  BackHandler,
  DeviceEventEmitter,
  type AccessibilityRole,
} from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import type { Database } from '../../src/storage';
import {
  openPhoneDatabase as openBackupPhone,
  startOn,
  takePhone,
  type Phone,
} from './backup-app';
import { refusesSwipeDown } from './group-details-app';
import { linesIn } from './ledger-expense-list-app';
import { wait } from './ledger-trash-app';
import { launchAppFromLink } from './sharing-invite-link-app';
import { settle } from './shell-appearance-app';
import { nativeViews, openApp } from './shell-tabs-app';
import { swiftLabel } from './swift-menu-app';

// The welcome page (SHELL-140.1 to SHELL-147.1), on the phones of backup-app. Every other test starts
// on a phone that has passed the page (jest.setup.cjs). A test file of the page has each phone keep
// by itself whether it was passed, and its database open as slowly as a phone's, with
//
//   jest.mock('../../src/shell/welcome-mark', () =>
//     jest.requireActual('./shell-welcome-app').welcomeMark,
//   );
//   jest.mock('../../src/storage/expo', () => ({
//     openPhoneDatabase: () => jest.requireActual('./shell-welcome-app').openPhoneDatabase(),
//   }));
//
// The page is found by its title and its button, wherever the app draws it: in the place of its
// screens, over them, or as a screen of its own.

type HostView = ReturnType<typeof nativeViews>[number];

const NAMES = { en: ['Welcome', 'Continue'], 'zh-Hant': ['歡迎使用', '繼續'] };
export type Language = keyof typeof NAMES;

/** Each row's name and its text. */
export const ROWS = {
  en: {
    add: ['Add Expenses', 'No sign-up, and it works offline.'],
    share: [
      'Share Expenses',
      'Invite family and friends, and see who owes what.',
    ],
    scan: [
      'Scan Receipts',
      'Take a photo to fill in the store and the amount. Turn it on in Settings.',
    ],
    record: [
      'Record Payments Automatically',
      'Payment notifications become expenses once you confirm them. Turn it on in Settings.',
    ],
  },
  'zh-Hant': {
    add: ['記帳', '不用註冊，沒有網路也能記。'],
    share: ['一起分帳', '邀請家人朋友，自動算每個人應付、應收多少。'],
    scan: ['掃描收據', '拍一張，帶入金額和店家。在「設定」中打開。'],
    record: [
      '自動記帳',
      '收到付款通知就列進清單，等你確認。在「設定」中打開。',
    ],
  },
};
export type Row = keyof typeof ROWS.en;

/** All that the page has, top to bottom, with these rows. */
export function pageWith(rows: readonly Row[], language: Language = 'en') {
  const [title, button] = NAMES[language];
  return [title, ...rows.flatMap((row) => ROWS[language][row]), button];
}

// The phone

/** How long the local data takes to open, in which a phone can say what it can do. */
export const OPENING_MS = 300;

const mark = {
  held: undefined as Promise<void> | undefined,
  canBeRead: true,
  canBeSaved: true,
};

/** Before each test: the phone reads and saves whether the page was passed. */
export function resetWelcome() {
  mark.held = undefined;
  mark.canBeRead = true;
  mark.canBeSaved = true;
}

export function welcomeCanBeRead(can: boolean) {
  mark.canBeRead = can;
}
export function welcomeCanBeSaved(can: boolean) {
  mark.canBeSaved = can;
}

/** The phone does not say whether the page was passed until the returned function is called. */
export function holdWelcome() {
  let release = () => undefined as void;
  mark.held = new Promise<void>((resolve) => {
    release = resolve;
  });
  return async () => {
    mark.held = undefined;
    await act(async () => release());
    await settle();
  };
}

const kept = () =>
  jest.requireActual<typeof import('../../src/shell/welcome-mark')>(
    '../../src/shell/welcome-mark',
  );

/** Stands in for src/shell/welcome-mark: the app's own file, on a phone that can fail. */
export const welcomeMark: typeof import('../../src/shell/welcome-mark') = {
  async isWelcomePassed(database) {
    await mark.held;
    if (!mark.canBeRead) throw new Error('The file cannot be read');
    return kept().isWelcomePassed(database);
  },
  async passWelcome(database) {
    if (!mark.canBeSaved) throw new Error('disk full');
    return kept().passWelcome(database);
  },
};

/** Stands in for src/storage/expo. */
export async function openPhoneDatabase(): Promise<Database> {
  await new Promise((resolve) => setTimeout(resolve, OPENING_MS));
  return openBackupPhone();
}

// Launching the app

/** The local data has opened, whatever the loading indicator is called in the app's language. */
async function opens() {
  await wait(OPENING_MS);
  await settle();
}

/** Launches the app on `phone`, and waits until its local data has opened. */
export async function launch(phone: Phone) {
  const app = await startOn(phone, { url: '/' });
  await opens();
  return app;
}

/** Launches the app on `phone` without waiting for its local data. */
export async function beginLaunch(phone: Phone) {
  takePhone(phone);
  return openApp('/');
}

/** The system launches the app on `phone` with a link. */
export async function launchWithLink(phone: Phone, link: string) {
  takePhone(phone);
  const app = await launchAppFromLink(link);
  await opens();
  return app;
}

export const isLoading = () =>
  screen.queryByLabelText('Restoring local data') !== null;

/** Whether the app has drawn its tab bar, in front or not. */
export const hasTabBar = () => nativeViews(/^RNSTabsHost/).length > 0;

// The page

const isAbove = (outer: HostView, view: HostView) => {
  for (let node: HostView | null = view; node; node = node.parent)
    if (node === outer) return true;
  return false;
};

/** Each button named `name` in reach of the user: React Native's, SwiftUI's or Compose's. */
function buttonsNamed(name: string) {
  const own = screen
    .queryAllByRole('button' satisfies AccessibilityRole, { name })
    .map((view) => ({ view, press: () => fireEvent.press(view) }));
  // One of the app's own can have the system's inside it, which then takes no touch.
  if (own.length > 0) return own;
  return nativeViews(/ExpoUI/).flatMap((view) => {
    const words = nativeViews(/ExpoUI/, view).map(({ props }) => props.text);
    if (swiftLabel(view) !== name && !words.includes(name)) return [];
    if (view.props.onButtonPress)
      return [{ view, press: () => fireEvent(view, 'buttonPress') }];
    if (view.props.onButtonPressed)
      return [{ view, press: () => fireEvent(view, 'buttonPressed') }];
    return [];
  });
}

/** The page in `language`: the smallest view around its title and its button. */
function page(language: Language = 'en') {
  const [title, button] = NAMES[language];
  const [heading] = screen.queryAllByRole('header', { name: title });
  if (!heading) return undefined;
  for (const { view, press } of buttonsNamed(button))
    for (let outer = heading.parent; outer; outer = outer.parent)
      if (isAbove(outer, view)) return { root: outer, press };
  return undefined;
}

export const isWelcomed = (language?: Language) => page(language) !== undefined;

/** All that the page has, top to bottom: its texts, and its button last. Empty while it is not there. */
export function onThePage(language: Language = 'en') {
  const open = page(language);
  if (!open) return [];
  const [, button] = NAMES[language];
  return [...linesIn(open.root).filter((line) => line !== button), button];
}

/** Taps the page's button. */
export async function tapContinue(language?: Language) {
  const open = page(language);
  if (!open) throw new Error('The welcome page does not show');
  await open.press();
  await settle();
}

/** The user swipes down on the page: whatever lets the system close it that way is closed. */
export async function swipeDownOnThePage() {
  const open = page();
  if (!open) throw new Error('The welcome page does not show');
  for (let view: HostView | null = open.root; view; view = view.parent) {
    const { type, props } = view;
    // A sheet or a modal is an RNSModalScreen on iOS.
    const isSheet =
      /^RNS(Modal)?Screen$/.test(String(type)) &&
      ![undefined, 'push', 'fullScreenModal'].includes(props.stackPresentation);
    if (isSheet && !refusesSwipeDown(view))
      await fireEvent(view, 'dismissed', { nativeEvent: { dismissCount: 1 } });
    if (/Modal/.test(String(type)) && /Sheet$/.test(props.presentationStyle))
      await fireEvent(view, 'requestClose');
  }
  await settle();
}

/**
 * Presses Android's back button and gives how often the app was left. A Modal of React Native's takes
 * the button for itself.
 */
export async function pressBackOnThePage() {
  const exit = jest
    .spyOn(BackHandler, 'exitApp')
    .mockImplementation(() => undefined);
  const before = exit.mock.calls.length;
  const modals = nativeViews(/Modal/).filter(({ props }) => props.visible);
  if (modals.length > 0) await fireEvent(modals.at(-1)!, 'requestClose');
  else
    await act(async () => {
      DeviceEventEmitter.emit('hardwareBackPress');
    });
  await settle();
  return exit.mock.calls.length - before;
}
