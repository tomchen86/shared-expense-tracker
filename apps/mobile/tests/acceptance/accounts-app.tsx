import { Buffer } from 'node:buffer';
import { createHash } from 'node:crypto';
import * as fs from 'node:fs';
import * as path from 'node:path';
import { format } from 'node:util';
import {
  ACCOUNT_PATH,
  ACCOUNT_REFUSAL_STATUS,
  isSignInRequest,
  type AccountRefusal,
  type Provider,
  type SignInRequest,
} from '@shared-expense/domain/api';
import { boxPublicKey, deriveKey } from '@shared-expense/domain/crypto';
import { Alert } from 'react-native';
import { act, fireEvent, screen } from '@testing-library/react-native';
import { sendApiRequest } from '../../src/sharing';
import {
  APPLES_BUTTON,
  TAYLORS_APPLE,
  onNextSheet,
  resetApple,
  sheets,
  type Claims,
} from './accounts-apple-app';
import {
  alertsShown,
  close,
  exportFrom,
  newPhone,
  pressAlertButton,
  removePhones,
  resetPhones,
  startOn,
  writeSamsData,
  writeTaylorsData,
  type Phone,
} from './backup-app';
import {
  accessibleName,
  goBackFrom,
  isOpen,
  screenOf,
} from './group-details-app';
import { isDisabled } from './group-archive-app';
import { resetPhone } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import {
  API,
  T,
  apiAnswersNext,
  apiRoutes,
  apiTime,
  emptySecureStore,
  received,
  registeredKeyOf,
  mistakes,
  removeWorld,
  resetWorld,
  secureStoreEntries,
  seedBehind,
  toHex,
  type Received,
} from './sharing-app';
import { keepAnswersBack, secondsPass, tap, until } from './sharing-invite-app';
import { resetPush } from './sharing-push-app';
import { deviceOn, onPhone } from './sharing-transfer-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from './shell-appearance-app';
import { nativeViews, push, selectedTab, tabs, tapTab } from './shell-tabs-app';

// What the tests of signing in on the phone share (ACCOUNTS-35.1 to 48.1). The whole app
// runs, as in the backup tests. Apple is accounts-apple-app's stand-in, and the API is
// sharing-app's with the routes of /account here, which take and refuse a sign-in as
// ACCOUNTS-4.1 to 28.1 say; it checks no signature of Apple's, which the tests that run
// against the real API do (accounts-sign-in-api.test.tsx). What a sign-in has to say is
// worked out here from the words of the spec, not with the code the app uses.

export { T, API, TAYLORS_APPLE, secondsPass, until };
export const SECOND = 1_000;
export const DAY = 86_400_000;

// The words

export const PAGE = 'Account';
export const PAGE_ZH = '帳號';
const SIGNED_IN = 'Signed in with Apple';
const SIGNED_IN_ZH = '已使用 Apple 登入';
export const SIGN_OUT = 'Sign Out';
export const SIGN_OUT_ZH = '登出';
export const OFFLINE = 'Connect to the internet and try again.';
export const WENT_WRONG = 'Something went wrong. Try again.';
export const IN_USE =
  'This Apple Account is in use on another phone. Sign out there first.';
export const NO_SIGN_IN = 'Unable to Sign In';
export const NO_SIGN_OUT = 'Unable to Sign Out';

// The API's accounts

interface Linked {
  provider: Provider;
  subject: string;
  deviceId: string;
  signedInAtMs: number;
}

const holder = globalThis as { accountsInTheTests?: Linked[] };
const records = () => (holder.accountsInTheTests ??= []);

/** The account the API has for a phone, if it has one. */
export const linkedTo = (deviceId: string) =>
  records().find((one) => one.deviceId === deviceId);

/** From now on the API has `account` for the phone, whatever it had: none when it is null. */
export function accountIs(
  deviceId: string,
  account: Partial<Omit<Linked, 'deviceId'>> | null,
) {
  holder.accountsInTheTests = records().filter(
    (one) => one.deviceId !== deviceId,
  );
  if (account)
    records().push({
      provider: 'apple',
      subject: TAYLORS_APPLE,
      signedInAtMs: T,
      ...account,
      deviceId,
    });
}

/** The claims of a token, which is not checked. */
const claimsOf = (token: string) =>
  JSON.parse(
    Buffer.from(token.split('.')[1] ?? '', 'base64url').toString('utf8'),
  ) as Claims;

/** The sign-in nonce, as ACCOUNTS-1.1 words it. */
export const nonceOf = (
  deviceId: string,
  signingKey: string,
  boxKey: string,
  startedAtMs: number,
) =>
  createHash('sha256')
    .update(
      `["shared-expense/sign-in/v1","${deviceId}","${signingKey}","${boxKey}",${startedAtMs}]`,
      'utf8',
    )
    .digest('hex');

const parsed = (body: Uint8Array): unknown => {
  try {
    return JSON.parse(Buffer.from(body).toString('utf8'));
  } catch {
    return undefined;
  }
};

/** Whether the token proves this sign-in, as ACCOUNTS-11.1 to 16.1 say; its signature aside. */
function proves(
  { token, boxKey, startedAtMs }: SignInRequest,
  deviceId: string,
) {
  let claims: Claims;
  try {
    claims = claimsOf(token);
  } catch {
    return false;
  }
  const { iss, aud, exp, iat, sub, nonce } = claims;
  return (
    token.split('.').length === 3 &&
    iss === 'https://appleid.apple.com' &&
    aud === 'com.tomchen.sharedexpensetracker' &&
    Number.isSafeInteger(exp) &&
    apiTime() < Number(exp) * 1000 &&
    nonce ===
      nonceOf(deviceId, registeredKeyOf(deviceId)!, boxKey, startedAtMs) &&
    Number.isSafeInteger(iat) &&
    Math.abs(Number(iat) * 1000 - startedAtMs) <= DAY &&
    typeof sub === 'string' &&
    /^[\x21-\x7e]{1,255}$/.test(sub)
  );
}

const refusal = (error: AccountRefusal['error']) => ({
  status: ACCOUNT_REFUSAL_STATUS[error],
  body: JSON.stringify({ error }),
});

function accountAnswer({ method, path: asked, body, deviceId }: Received) {
  if (asked !== ACCOUNT_PATH && !asked.startsWith(`${ACCOUNT_PATH}?`))
    return undefined;
  const device = deviceId!;
  if (asked !== ACCOUNT_PATH) return refusal('request');
  const done = { status: 200, body: '{}' };
  if (method === 'GET') {
    const mine = linkedTo(device);
    const account = mine
      ? { provider: mine.provider, signedInAtMs: mine.signedInAtMs }
      : null;
    return { status: 200, body: JSON.stringify({ account }) };
  }
  if (method === 'DELETE') {
    if (body.length > 0) return refusal('request');
    accountIs(device, null);
    return done;
  }
  if (method !== 'PUT') return { status: 404, body: '' };
  const signIn = parsed(body);
  if (!isSignInRequest(signIn)) return refusal('request');
  // The app has no ID at Google (ACCOUNTS-12.1).
  if (signIn.provider !== 'apple' || !proves(signIn, device))
    return refusal('token');
  const { sub, iat } = claimsOf(signIn.token) as { sub: string; iat: number };
  const concerned = records().filter(
    (one) =>
      one.deviceId === device ||
      (one.provider === 'apple' && one.subject === sub),
  );
  if (concerned.some((one) => one.signedInAtMs > iat * 1000))
    return refusal('token');
  if (concerned.some((one) => one.deviceId !== device))
    return refusal('in-use');
  accountIs(device, { subject: sub, signedInAtMs: iat * 1000 });
  return done;
}

const isAccount = ({ path: asked }: { path: string }) =>
  asked.split('?')[0] === ACCOUNT_PATH;
const ofAccount =
  (method: string) => (request: Pick<Received, 'method' | 'path'>) =>
    isAccount(request) && request.method === method;
/** Which requests a test means: the question, a sign-in, a sign-out. */
export const question = ofAccount('GET');
export const signInRequest = ofAccount('PUT');
export const signOutRequest = ofAccount('DELETE');

/** A phone registering (SHARING-38.1). */
export const isDevices = (request: { path: string }) =>
  request.path === '/devices';

/** The requests to /account the API received, in order. */
export const accountRequests = () => received().filter(isAccount);
export const questions = () => received().filter(question);
export const signOuts = () => received().filter(signOutRequest);
/** Each sign-in the API received: what it says, and which phone sent it. */
export const signIns = () =>
  received()
    .filter(signInRequest)
    .map(({ body, deviceId }) => ({
      ...(parsed(body) as SignInRequest),
      deviceId,
    }));

/** The methods of the requests to /account from now on, each time it is called. */
export function askedFromNow() {
  const before = received().length;
  return () =>
    received()
      .slice(before)
      .filter(isAccount)
      .map(({ method }) => method);
}

/** The API answers the next sign-in with this refusal. */
export const nextSignInIsRefused = (reason: AccountRefusal['error']) =>
  apiAnswersNext(
    signInRequest,
    ACCOUNT_REFUSAL_STATUS[reason],
    JSON.stringify({ error: reason }),
  );

/** The box public key of the phone that registered with this device ID, worked out from its seed. */
export function boxKeyOf(deviceId: string): string {
  const seed = seedBehind(registeredKeyOf(deviceId)!);
  if (!seed) throw new Error('No seed behind the registered key');
  return toHex(
    boxPublicKey(
      deriveKey({ secret: seed, purpose: 'shared-expense/device/box/v1' }),
    ),
  );
}

/**
 * From now on the requests `which` picks never reach the API and are never answered, as
 * those of an app that the system ends while it sends them. One that the app gives up
 * fails then.
 */
export function neverArrive(
  which: (request: { method: string; path: string }) => boolean,
) {
  const theApi = globalThis.fetch;
  globalThis.fetch = (async (...request: Parameters<typeof fetch>) => {
    const sent = new Request(...request);
    const { pathname, search } = new URL(sent.url);
    if (!which({ method: sent.method, path: pathname + search }))
      return theApi(...request);
    return new Promise<never>((_resolve, reject) => {
      const fail = () =>
        reject(Object.assign(new Error('Aborted'), { name: 'AbortError' }));
      if (sent.signal.aborted) fail();
      else sent.signal.addEventListener('abort', fail, { once: true });
    });
  }) as typeof fetch;
}

export { keepAnswersBack };

// Phones

/** Call from beforeEach, after resetWorld: an API without accounts, and an Apple whose clock is right, as the API's is. */
export function startAccounts() {
  holder.accountsInTheTests = [];
  // Before the invites' route, which takes every path nobody else has.
  apiRoutes(accountAnswer, { first: true });
  resetApple({ clock: apiTime });
}

const apiUrlBefore = process.env.EXPO_PUBLIC_API_URL;

/** Call from beforeEach: no phones, an API without accounts, and the clock at T. */
export function startAccountsWorld() {
  jest.clearAllMocks();
  jest.useFakeTimers({ now: T });
  jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  resetPhones();
  resetPhone();
  resetWorld();
  startAccounts();
  resetPush({ permission: 'denied' });
  process.env.EXPO_PUBLIC_API_URL = API;
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
}

/** Call from afterEach. */
export async function endAccountsWorld() {
  const wrong = mistakes();
  jest.restoreAllMocks();
  if (apiUrlBefore === undefined) delete process.env.EXPO_PUBLIC_API_URL;
  else process.env.EXPO_PUBLIC_API_URL = apiUrlBefore;
  await removePhones();
  await removeWorld();
  expect(wrong).toEqual([]);
}

/** Has the phone make a device identity and register it, while its app is closed. */
export const register = (phone: Phone) =>
  onPhone(phone, async (database) => {
    const sent = await sendApiRequest(database, {
      apiUrl: API,
      method: 'GET',
      path: '/registered-by-the-tests',
    });
    if (sent.outcome !== 'answered' || sent.status !== 200)
      throw new Error('The phone could not be registered');
  });

/** Taylor's phone with Taylor's data (backup's), whose app has never run; registered unless told otherwise. */
export async function taylorsPhone({ registered = true } = {}) {
  const phone = newPhone();
  await writeTaylorsData(phone);
  if (registered) await register(phone);
  return phone;
}

export const deviceIdOf = async (phone: Phone) => {
  const deviceId = await deviceOn(phone);
  if (deviceId === undefined) throw new Error('No device identity');
  return deviceId;
};

/** The phone's secure store, taken out: the one that is left is another phone's, empty. */
export function takeSecureStore() {
  const entries = secureStoreEntries();
  emptySecureStore();
  return entries;
}

/** The name of the seed's entry, and those of everything else in the secure store. */
export function storeEntries(deviceId: string) {
  const all = secureStoreEntries();
  const seed = all.filter(({ key }) => key === `device-seed.${deviceId}`);
  return { seed, others: all.filter((entry) => !seed.includes(entry)) };
}

/** That the phone notes no sign-in: nothing lies in the secure store but its seed. */
export function expectOnlyTheSeed(deviceId: string) {
  const { seed, others } = storeEntries(deviceId);
  expect(seed).toHaveLength(1);
  expect(others.map(({ key }) => key)).toEqual([]);
}

// The screens

/** The row "Account" in Settings as the screen reader reads it; undefined without one. */
export const accountRow = (page = PAGE) =>
  screen
    .queryAllByRole('button')
    .map(accessibleName)
    .find(
      (name) =>
        name === page ||
        name.startsWith(`${page}, `) ||
        name.startsWith(`${page}，`),
    );

const buttonOn = (name: string, page: string) =>
  isOpen(page)
    ? screenOf(page)
        .queryAll((view) => view.props.accessibilityRole === 'button')
        .find((view) => accessibleName(view) === name)
    : undefined;

/** Apple's button on the account page. */
export const appleButton = (page = PAGE) => buttonOn(APPLES_BUTTON, page);
export const signOutButton = (page = PAGE) =>
  buttonOn(page === PAGE ? SIGN_OUT : SIGN_OUT_ZH, page);
/** The system's activity indicators on the account page. */
const indicators = (page = PAGE) =>
  isOpen(page) ? nativeViews(/ActivityIndicator/, screenOf(page)) : [];

/**
 * What the account page shows, as one word: `out`, with Apple's button, `in`, with the
 * words and "Sign Out", or `neither`; and whether its button can be tapped. What else
 * stands on the page is part of it, so a page with a word too many equals none of them.
 */
export function pageShows(page = PAGE) {
  if (!isOpen(page)) return 'The account page is not open';
  const root = screenOf(page);
  const apple = appleButton(page);
  const signOut = signOutButton(page);
  const lines = linesIn(root).filter((line) => line !== page);
  const buttons = root
    .queryAll((view) => view.props.accessibilityRole === 'button')
    .map(accessibleName)
    .filter((name) => name !== 'Back' && name !== '返回');
  const words =
    page === PAGE ? [SIGNED_IN, SIGN_OUT] : [SIGNED_IN_ZH, SIGN_OUT_ZH];
  const same = (a: string[], b: string[]) => a.join('\n') === b.join('\n');
  const busy =
    (apple ?? signOut) && isDisabled((apple ?? signOut)!) ? ', dimmed' : '';
  const turning = indicators(page).length > 0 ? ', busy' : '';
  if (apple && same(buttons, [APPLES_BUTTON]) && same(lines, []))
    return `out${busy}${turning}`;
  if (signOut && same(buttons, [words[1]]) && same(lines, words))
    return `in${busy}${turning}`;
  if (buttons.length === 0 && lines.length === 0) return `neither${turning}`;
  return `${[...lines, ...buttons].join(' | ')}${busy}${turning}`;
}

/** Lets the app work, without moving the clock, until it does nothing more. */
export async function rests() {
  for (let same = 0, seen = ''; same < 8;) {
    await settle();
    const now = `${received().length} ${sheets().length} ${alertsShown().length}`;
    same = now === seen ? same + 1 : 0;
    seen = now;
  }
}

/** Opens the account page on the Settings tab, as the row does. */
export async function openPage() {
  const settings = tabs()[2].props.title as string;
  if (selectedTab() !== settings) await tapTab(settings);
  await push('/settings/account');
  await rests();
}

export async function leavePage(page = PAGE) {
  await goBackFrom(page);
  await rests();
}

/** Taps Apple's button, and lets the app go on for as far as it gets. */
export async function tapApple(page = PAGE) {
  const button = appleButton(page);
  if (!button) throw new Error(`No Apple's button: ${pageShows(page)}`);
  await tap(button);
  await rests();
}

/** Taps a button twice before the screen can have changed. */
export async function tapTwice(
  button: NonNullable<ReturnType<typeof appleButton>>,
) {
  await act(async () => {
    const [first, second] = [fireEvent.press(button), fireEvent.press(button)];
    await first;
    await second;
  });
  await rests();
}

/** Taps "Sign Out", which asks. */
export async function askToSignOut(page = PAGE) {
  const button = signOutButton(page);
  if (!button) throw new Error(`No "Sign Out": ${pageShows(page)}`);
  await tap(button);
  await rests();
}

/** Signs out: "Sign Out", and "Sign Out" in the alert. */
export async function signOut(page = PAGE) {
  await askToSignOut(page);
  await pressAlertButton(page === PAGE ? SIGN_OUT : SIGN_OUT_ZH);
  await rests();
}

/** Opens the page and signs in to Taylor's account, or as the plan for the sheet says. */
export async function signIn() {
  await openPage();
  await tapApple();
  expect(pageShows()).toBe('in');
}

/** The device ID of Casey's phone, where no app of Casey's runs. */
export const CASEYS_PHONE = '7c9e6679-7425-40de-944b-e07fc1f90ae7';

/**
 * An export file of Casey's phone, a registered one with data of its own, and its device
 * ID. `before` is what Casey does on the phone before the export, with the app open on
 * Settings. The secure store is Casey's own, and another phone's afterwards.
 */
export async function caseysFile(before?: () => Promise<unknown>) {
  const phone = newPhone();
  await writeSamsData(phone);
  await register(phone);
  if (before) {
    const app = await startOn(phone);
    await before();
    await close(app);
  }
  const { file } = await exportFrom(phone);
  const deviceId = await deviceIdOf(phone);
  emptySecureStore();
  return { file, deviceId };
}

export interface Started {
  phone: Phone;
  deviceId: string;
  app: Awaited<ReturnType<typeof startOn>>;
}

/** Taylor's phone, registered, with its app open on Settings. */
export async function started(): Promise<Started> {
  const phone = await taylorsPhone();
  const app = await startOn(phone);
  return { phone, deviceId: await deviceIdOf(phone), app };
}

/** Taylor's phone, which has signed in on the account page and is back in Settings. */
export async function signedIn(): Promise<Started> {
  const it = await started();
  await signIn();
  await leavePage();
  return it;
}

/**
 * Ends the app and launches it again on the same phone, on Settings. The app ends as in the
 * other tests of the whole app, by being unmounted: what a module keeps in its own memory
 * outlives that, as nothing does on a phone, so what is under way belongs in React's state.
 */
export async function relaunch(it: Started, now?: string) {
  await close(it.app);
  it.app = await startOn(it.phone, { now });
  await rests();
}

/** The sign-ins the user begins from now on reach Apple's sheet, which gives `claims` in place of the right ones. */
export const nextTokenSays = (claims: Claims) =>
  onNextSheet((sheet) => sheet.signIn({ claims }));

// What must not be found

/** Everything the app wrote to the console, whatever the method. */
export function watchTheConsole() {
  const written: string[] = [];
  for (const method of ['log', 'info', 'warn', 'error', 'debug'] as const)
    jest.spyOn(console, method).mockImplementation((...said: unknown[]) => {
      written.push(format(...said));
    });
  return written;
}

/** Every file of the phone's local data and its temporary files, each as its bytes. */
export function filesOf(phone: Phone): Buffer[] {
  const directory = path.dirname(phone.database);
  return fs
    .readdirSync(directory, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => fs.readFileSync(path.join(entry.parentPath, entry.name)));
}

/** What of a sign-in could give it away: the token, its three parts, what they say, the `sub` and the nonce. */
export function secretsOf(token: string, nonce: string) {
  const parts = token.split('.');
  return {
    token,
    header: parts[0],
    claims: parts[1],
    signature: parts[2],
    'the claims as they read': Buffer.from(parts[1], 'base64url').toString(),
    nonce,
  };
}

/** The alerts' words, all of them. */
export const everyAlert = () =>
  JSON.stringify(jest.mocked(Alert.alert).mock.calls);
