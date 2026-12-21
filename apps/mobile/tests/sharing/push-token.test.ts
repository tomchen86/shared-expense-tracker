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
  type App,
} from '../acceptance/sharing-app';
import { keepAnswersBack } from '../acceptance/sharing-invite-app';
import {
  DANA_TOKEN,
  handingTheToken,
  pushStandIn,
  reportsHanded,
  resetPush,
  tokenCannotBeRead,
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
