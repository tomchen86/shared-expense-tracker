import type { Language } from '../../src/ui/i18n';
import {
  API,
  T,
  apiLosesNextAnswer,
  apiRoutes,
  mistakes,
  newPhone,
  removeWorld,
  resetWorld,
  secureStoreEntries,
  settled,
  startOn,
  uuidsDrawn,
  type App,
} from '../acceptance/sharing-app';
import { keepAnswersBack } from '../acceptance/sharing-invite-app';
import {
  DANA_TOKEN,
  TAYLOR_TOKEN,
  handingTheToken,
  handOvers,
  pushStandIn,
  reportsHanded,
  resetPush,
  systemSays,
  tokenCannotBeRead,
  tokenReads,
  userAnswers,
  userWillAnswer,
} from '../acceptance/sharing-push-app';

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
);
jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
);
const mockSystem = pushStandIn;
const mockUrl = API;
jest.mock('../../src/sharing/push', () => mockSystem);
jest.mock('../../src/sharing/api-address', () => ({ apiUrl: () => mockUrl }));

beforeEach(() => {
  jest.useFakeTimers({ now: T });
  resetWorld();
  resetPush({ permission: 'allowed' });
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  jest.useRealTimers();
  expect(wrong).toEqual([]);
});

const english = { token: DANA_TOKEN };
const chinese = { token: DANA_TOKEN, language: 'zh-Hant' };

async function waitingPhone() {
  const phone = newPhone();
  const app = await startOn(phone);
  await settled(
    app.sharing.sendApiRequest(app.database, {
      apiUrl: API,
      method: 'GET',
      path: '/example',
    }),
  );
  await app.database
    .run(`INSERT INTO join_requests (code, secret, groupName, name, sent)
    VALUES ('invite', 'link', 'Brisbane', 'Dana', 1)`);
  await app.close();
  return phone;
}

// startOn resets modules. Read the app's code anew on every launch.
async function open({ database, sharing }: App, language: Language) {
  const { refreshPushToken } = jest.requireActual<
    typeof import('../../src/sharing/push-token')
  >('../../src/sharing/push-token');
  refreshPushToken(database, {
    requests: sharing.listJoinRequests(database),
    language,
  });
  await jest.advanceTimersByTimeAsync(0);
}

test('a fresh process trusts only a confirmed report, even after switching back', async () => {
  const phone = await waitingPhone();
  const before = secureStoreEntries();
  const atDispatch: (typeof before)[] = [];
  apiRoutes((request) => {
    if (handingTheToken(request)) atDispatch.push(secureStoreEntries());
    return undefined;
  });

  async function launch(language: Language) {
    const app = await startOn(phone);
    await open(app, language);
    await app.close();
  }

  await launch('en');
  const confirmed = secureStoreEntries();
  expect(confirmed).not.toEqual(before);
  await launch('en');
  expect(reportsHanded()).toEqual([english]);

  apiLosesNextAnswer(handingTheToken);
  await launch('zh-Hant');
  expect(atDispatch).toEqual([before, before]);
  expect(secureStoreEntries()).toEqual(before);
  await launch('en');
  expect(secureStoreEntries()).toEqual(confirmed);
  await launch('en');
  expect(reportsHanded()).toEqual([english, chinese, english]);

  tokenCannotBeRead();
  await launch('en');
  expect(reportsHanded()).toEqual([english, chinese, english]);
  tokenCannotBeRead(false);
  await launch('en');
  expect(reportsHanded()).toEqual([english, chinese, english, english]);
});

test('a return to English waits for the unanswered language report to time out', async () => {
  const app = await startOn(await waitingPhone());
  await open(app, 'en');
  const confirmed = secureStoreEntries();
  const release = keepAnswersBack(handingTheToken);
  await open(app, 'zh-Hant');
  await open(app, 'en');
  await jest.advanceTimersByTimeAsync(59_999);
  expect(reportsHanded()).toEqual([english, chinese]);
  expect(secureStoreEntries()).not.toEqual(confirmed);
  await jest.advanceTimersByTimeAsync(1);
  expect(reportsHanded()).toEqual([english, chinese, english]);
  await release();
  expect(secureStoreEntries()).toEqual(confirmed);
  await open(app, 'en');
  expect(reportsHanded()).toEqual([english, chinese, english]);
});

function holdTokenRead() {
  const read = Promise.withResolvers<string>();
  jest.spyOn(mockSystem, 'readPushToken').mockReturnValueOnce(read.promise);
  return read;
}

afterEach(() => {
  jest.restoreAllMocks();
});

test.each(['succeeds', 'fails'])(
  'a stalled token read releases the next opening even if the read later %s',
  async (result) => {
    const app = await startOn(await waitingPhone());
    await open(app, 'en');
    const read = holdTokenRead();
    await open(app, 'zh-Hant');
    await open(app, 'en');
    await jest.advanceTimersByTimeAsync(59_999);
    expect(reportsHanded()).toEqual([english]);
    await jest.advanceTimersByTimeAsync(1);
    // The failed read invalidated even the earlier English confirmation.
    expect(reportsHanded()).toEqual([english, english]);
    if (result === 'succeeds') read.resolve(TAYLOR_TOKEN);
    else read.reject(new Error('Expo unavailable'));
    await jest.advanceTimersByTimeAsync(60_000);
    await open(app, 'en');
    expect(reportsHanded()).toEqual([english, english]);
  },
);

test('a slow token read leaves the API its full minute to answer', async () => {
  const app = await startOn(await waitingPhone());
  const read = holdTokenRead();
  const release = keepAnswersBack(handingTheToken);
  await open(app, 'en');
  await open(app, 'zh-Hant');
  await jest.advanceTimersByTimeAsync(50_000);
  expect(reportsHanded()).toEqual([]);
  read.resolve(DANA_TOKEN);
  await jest.advanceTimersByTimeAsync(59_999);
  expect(reportsHanded()).toEqual([english]);
  await jest.advanceTimersByTimeAsync(1);
  expect(reportsHanded()).toEqual([english, chinese]);
  await release();
});

async function offer(app: App) {
  const { offerNotifications } = jest.requireActual<
    typeof import('../../src/sharing/push-token')
  >('../../src/sharing/push-token');
  offerNotifications(app.database);
  await jest.advanceTimersByTimeAsync(0);
}

async function phoneWithAnotherIdentity() {
  // Both devices are registered, and their seeds share this secure store.
  await waitingPhone();
  const [replacement] = uuidsDrawn();
  const app = await startOn(await waitingPhone());
  const replace = () =>
    app.database.transaction(async (tx) => {
      await tx.run('DELETE FROM join_requests');
      await tx.run('UPDATE device_identity SET deviceId = ?', [replacement]);
    });
  return { app, replacement, replace };
}

test.each(['opening', 'offer'])(
  'a queued %s cannot hand the token on behalf of a replacement device',
  async (moment) => {
    const { app, replacement, replace } = await phoneWithAnotherIdentity();
    const release = keepAnswersBack(handingTheToken);
    await open(app, 'en');
    const original = handOvers()[0].deviceId;
    expect(original).not.toBe(replacement);
    if (moment === 'opening') await open(app, 'zh-Hant');
    else await offer(app);
    await replace();
    await release();
    expect(handOvers().map((request) => request.deviceId)).toEqual([original]);
    expect(tokenReads()).toBe(1);
    await offer(app);
    expect(handOvers().map((request) => request.deviceId)).toEqual([
      original,
      replacement,
    ]);
  },
);

test('an offer belongs to the device that showed the prompt', async () => {
  const { app, replacement, replace } = await phoneWithAnotherIdentity();
  systemSays('undetermined');
  userWillAnswer('later');
  await offer(app);
  await replace();
  await userAnswers('Allow');
  await jest.advanceTimersByTimeAsync(0);
  expect(reportsHanded()).toEqual([]);
  expect(tokenReads()).toBe(0);
  await offer(app);
  expect(handOvers().map((request) => request.deviceId)).toEqual([replacement]);
});

test('turning off notifications while queued prevents even a token read', async () => {
  const app = await startOn(await waitingPhone());
  const release = keepAnswersBack(handingTheToken);
  await open(app, 'en');
  await open(app, 'zh-Hant');
  systemSays('denied');
  await release();
  expect(tokenReads()).toBe(1);
  expect(reportsHanded()).toEqual([english]);
  systemSays('allowed');
  await open(app, 'zh-Hant');
  expect(reportsHanded()).toEqual([english, chinese]);
});

test('a long permission prompt still hands the current language when allowed', async () => {
  const app = await startOn(await waitingPhone());
  systemSays('undetermined');
  userWillAnswer('later');
  await offer(app);
  await jest.advanceTimersByTimeAsync(90_000);
  expect(tokenReads()).toBe(0);
  const { setMessageLocale } = jest.requireActual<
    typeof import('../../src/ui/i18n/current')
  >('../../src/ui/i18n/current');
  setMessageLocale('zh-Hant-TW');
  await userAnswers('Allow');
  await jest.advanceTimersByTimeAsync(0);
  expect(reportsHanded()).toEqual([chinese]);
});

test('an import with no identity during a token read leaves the phone without one', async () => {
  const app = await startOn(await waitingPhone());
  const read = holdTokenRead();
  await open(app, 'en');
  await app.database.run('DELETE FROM device_identity');
  read.resolve(DANA_TOKEN);
  await jest.advanceTimersByTimeAsync(0);
  expect(reportsHanded()).toEqual([]);
  expect(await app.sharing.readDeviceIdentity(app.database)).toEqual({
    status: 'none',
  });
});
