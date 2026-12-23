import { act, waitFor } from '@testing-library/react-native';
import type { PushPermission, PushPresentation } from '../../src/sharing/push';
import { apiAnswers, requestsReceived, type Received } from './sharing-app';
import { secondsPass } from './sharing-invite-app';
import { settle } from './shell-appearance-app';

// The push tests stand in for the one file through which the app reaches the system's
// notifications (src/sharing/push.ts, ADR-0059): a test file mocks that file with
// `pushStandIn`. The stand-in is the system: it holds what the user allowed, shows the
// prompt, hands out the installation's push token, and tells the app of a push and of a
// tap. What it holds outlives a restart of the app, as the system's does.

export const DANA_TOKEN = 'ExponentPushToken[DanaDanaDanaDanaDanaDa]';
export const TAYLOR_TOKEN = 'ExponentPushToken[TaylorTaylorTaylorTayl]';

/** Android's notification categories, by the ID a push names (SHARING-468.1). */
export type PushCategory = 'join-requests' | 'new-expenses' | 'repayments';

/** How the user answers the system's prompt; `later` leaves it showing. */
export type PromptAnswer = 'Allow' | "Don't Allow" | 'later';

const system = {
  permission: 'undetermined' as PushPermission,
  answer: 'Allow' as PromptAnswer,
  /** Whether the system shows its prompt again after a refusal, as Android does. */
  promptsAgain: false,
  /** The prompts shown so far. */
  prompts: 0,
  /** Ends the prompt that is showing, when one is. */
  showing: undefined as ((answer: PushPermission) => void) | undefined,
  token: DANA_TOKEN,
  tokenFails: false,
  tokenReads: 0,
  tapListeners: new Set<(data: unknown) => void>(),
  /** Taps no listener has been told of yet: the one that launches the app. */
  waitingTaps: [] as unknown[],
  deciders: new Set<(data: unknown) => PushPresentation>(),
  /** The categories Android keeps for the app, by ID, each with its name. */
  categories: {} as Partial<Record<PushCategory, string>>,
  /** The categories the user has turned off in Android's settings. */
  categoriesOff: [] as PushCategory[],
  /** How many times the app has opened its page of the system's settings. */
  settingsOpened: 0,
};

/**
 * Before a test: the system has not asked the user yet, the user will answer "Allow",
 * and the installation's push token is `token`. With `permission` the system already
 * has an answer.
 */
export function resetPush({
  permission = 'undetermined' as PushPermission,
  token = DANA_TOKEN,
} = {}) {
  // A prompt the test before left showing ends with that test's app: nobody allowed.
  system.showing?.('denied');
  system.permission = permission;
  system.answer = 'Allow';
  system.promptsAgain = false;
  system.prompts = 0;
  system.showing = undefined;
  system.token = token;
  system.tokenFails = false;
  system.tokenReads = 0;
  system.tapListeners.clear();
  system.waitingTaps = [];
  system.deciders.clear();
  system.categories = {};
  system.categoriesOff = [];
  system.settingsOpened = 0;
}

/**
 * From now on the API behind `fetch` takes a push token: it answers `PUT /push-token`
 * with 200 and `{}` once the request has passed its checks (SHARING-397.2). For a test's
 * world, after `resetWorld`.
 */
export function apiTakesPushTokens() {
  apiAnswers('PUT', '/push-token', 200, '{}');
}

/** What a test file gives `jest.mock('../../src/sharing/push', …)`. */
export const pushStandIn = {
  readPushPermission: async (): Promise<PushPermission> => system.permission,
  askPushPermission: (): Promise<PushPermission> => {
    // The system shows its prompt once: afterwards it only says what it has. Android
    // shows it again when asked after a refusal.
    if (
      system.permission === 'allowed' ||
      (system.permission === 'denied' && !system.promptsAgain)
    ) {
      return Promise.resolve(system.permission);
    }
    system.prompts += 1;
    if (system.answer !== 'later') {
      system.permission = system.answer === 'Allow' ? 'allowed' : 'denied';
      return Promise.resolve(system.permission);
    }
    return new Promise<PushPermission>((resolve) => {
      system.showing = (answer) => {
        system.showing = undefined;
        system.permission = answer;
        resolve(answer);
      };
    });
  },
  readPushToken: async (): Promise<string> => {
    system.tokenReads += 1;
    if (system.tokenFails) throw new Error('Expo could not be reached');
    return system.token;
  },
  onPushTap: (listener: (data: unknown) => void): (() => void) => {
    system.tapListeners.add(listener);
    for (const data of system.waitingTaps.splice(0)) listener(data);
    return () => {
      system.tapListeners.delete(listener);
    };
  },
  presentPushesAs: (
    decide: (data: unknown) => PushPresentation,
  ): (() => void) => {
    system.deciders.add(decide);
    return () => {
      system.deciders.delete(decide);
    };
  },
  /** Has Android keep these notification categories under these names. iOS has none: there the app's function does nothing. */
  namePushCategories: async (
    names: Record<PushCategory, string>,
  ): Promise<void> => {
    system.categories = { ...system.categories, ...names };
  },
  /** The categories the user has turned off in Android's settings; none on iOS. */
  readPushCategoriesOff: async (): Promise<PushCategory[]> => [
    ...system.categoriesOff,
  ],
  /** Opens this app's notification settings in the system's settings. */
  openPushSettings: async (): Promise<void> => {
    system.settingsOpened += 1;
  },
};

/** The categories Android keeps for the app, each with its name. */
export const pushCategories = () => ({ ...system.categories });

/** The user has turned these categories, and no other, off in Android's settings. */
export function categoriesAreOff(...categories: PushCategory[]) {
  system.categoriesOff = categories;
}

/** How many times the app has opened its page of the system's settings. */
export const settingsOpened = () => system.settingsOpened;

/** From now on the user answers the system's prompt so. */
export function userWillAnswer(answer: PromptAnswer) {
  system.answer = answer;
}

/**
 * From now on the system shows its prompt each time the app asks while notifications are
 * not allowed, as Android does after one "Don't Allow", where iOS shows none.
 */
export function systemPromptsAgain() {
  system.promptsAgain = true;
}

/** The user answers the prompt that is showing. */
export async function userAnswers(answer: 'Allow' | "Don't Allow") {
  const { showing } = system;
  if (!showing) throw new Error('No prompt is showing');
  await act(async () => {
    showing(answer === 'Allow' ? 'allowed' : 'denied');
  });
  await settle();
}

/** The user changes the answer in the system's settings, or the system has one of its own. */
export function systemSays(permission: PushPermission) {
  system.permission = permission;
}

/** How many times the system's prompt has been shown. */
export const promptsShown = () => system.prompts;

/** Whether the system's prompt is showing, unanswered. */
export const promptIsShowing = () => system.showing !== undefined;

/** How many times the app has read the push token. */
export const tokenReads = () => system.tokenReads;

/** From now on the installation's push token is `token`. */
export function tokenBecomes(token: string) {
  system.token = token;
}

/** From now on the push token cannot be read, or can again. */
export function tokenCannotBeRead(fails = true) {
  system.tokenFails = fails;
}

/**
 * The user taps a notification whose data is `data`. While the app is not running, or
 * listens for no tap yet, the tap waits for it, as the one that launches the app does.
 */
export async function tapsNotification(data: unknown) {
  if (system.tapListeners.size === 0) {
    system.waitingTaps.push(data);
    return;
  }
  await act(async () => {
    for (const listener of [...system.tapListeners]) listener(data);
  });
  await settle();
}

/**
 * A push with `data` arrives while the app is open. Resolves with what the app tells the
 * system to do with it: `shown`, as the system does by itself, when the app says nothing.
 */
export function pushArrives(data: unknown): PushPresentation {
  const decisions = [...system.deciders].map((decide) => decide(data));
  if (decisions.length === 0) return 'shown';
  return decisions.every((decision) => decision === 'hidden')
    ? 'hidden'
    : 'shown';
}

// What the API received

const isHandOver = ({ method, path }: { method: string; path: string }) =>
  method === 'PUT' && path === '/push-token';

/** A function for `keepAnswersBack` and the like: the requests that hand the push token. */
export const handingTheToken = isHandOver;

/** The requests that hand the push token which the API has received, in order. */
export const handOvers = (): Received[] =>
  requestsReceived().filter(isHandOver);

/** The push tokens the app has handed the API, in order. */
export const tokensHanded = () =>
  handOvers().map(({ body }) => Buffer.from(body).toString('utf8'));

/** The whole report, independent of JSON field order. */
export const reportsHanded = () =>
  tokensHanded().map((body): unknown => JSON.parse(body));

/** Let delayed work run on the phone's clock before checking for extra reports. */
export async function handOversAtRest() {
  await settle();
  await secondsPass(1);
  await settle();
  return handOvers().length;
}

/** Wait for the expected reports, then check the entire sequence again at rest. */
export async function expectReports(
  ...reports: { token: string; language?: string }[]
) {
  await waitFor(() => expect(reportsHanded()).toEqual(reports));
  await handOversAtRest();
  expect(reportsHanded()).toEqual(reports);
}

/** The body of the request that hands `token`. */
export const handOverOf = (token: string) => JSON.stringify({ token });
