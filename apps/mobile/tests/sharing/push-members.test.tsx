import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { router } from 'expo-router';
import {
  alertsShown,
  expectClosed,
  goBackFrom,
  groupNameField,
  isOpen,
  memberField,
  membersShown,
  openGroup,
  openMemberField,
  openMembers,
  openRenameGroup,
  pressAlertButton,
  pressOnBar,
  pressReturn,
  tapMember,
} from '../acceptance/group-details-app';
import {
  expectForm,
  fillForm,
  startExpenses,
  titleField,
} from '../acceptance/ledger-expense-app';
import {
  expensesRoot,
  holdReads,
  holdTransactions,
} from '../acceptance/ledger-expense-list-app';
import {
  addGroupExpense,
  groupAddButton,
} from '../acceptance/ledger-group-expense-app';
import { typeSearch } from '../acceptance/ledger-list-find-app';
import { chooseLanguage, tabTitles } from '../acceptance/language-row-app';
import { mistakes, removeWorld, resetWorld } from '../acceptance/sharing-app';
import {
  startDecisionApi,
  startWithInvite,
} from '../acceptance/sharing-decision-app';
import {
  expectInviteClosed,
  inviteBar,
  keepAnswersBack,
  pressInvite,
  startInviteApi,
} from '../acceptance/sharing-invite-app';
import { forgetLinks } from '../acceptance/sharing-invite-link-app';
import {
  CODE_B,
  TITLE as JOIN,
  TOKYO_LINK,
  WAITING,
  joinLines,
  openLink,
  send,
  tokyoInvites,
  typeName,
} from '../acceptance/sharing-join-app';
import { turn } from '../acceptance/sharing-notifications-app';
import {
  TAYLOR_TOKEN,
  apiTakesPushTokens,
  expectReports,
  handingTheToken,
  resetPush,
  tapsNotification,
} from '../acceptance/sharing-push-app';
import {
  comesToForeground,
  goesToBackground,
} from '../acceptance/sharing-refresh-app';
import {
  LEAVE,
  LEAVE_GROUP,
  LEAVING,
  REMOVE,
  REMOVE_FROM_GROUP,
  REMOVING,
  UNABLE_TO_LEAVE,
  UNABLE_TO_REMOVE,
  danaJoined,
  holdRemovals,
  releaseRemovals,
  startRemovalApi,
} from '../acceptance/sharing-removal-app';
import { settle } from '../acceptance/shell-appearance-app';
import {
  navigationBarTitles,
  selectedTab,
  tab,
  tapTab,
} from '../acceptance/shell-tabs-app';
import {
  YOU,
  eachTestGetsAPhone,
  groupId,
  groupNamed,
  showMembers,
} from '../acceptance/sync-app';
import { startEventApi, startSynced } from '../acceptance/sync-screens-app';
import { openNodeDatabase } from '../../src/storage/node';

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));

jest.mock('expo-localization', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    ...jest.requireActual<object>('expo-localization'),
    getLocales: () => phone().phoneLocales(),
    getCalendars: () => phone().phoneCalendars(),
    useLocales: () => phone().phoneLocales(),
    useCalendars: () => phone().phoneCalendars(),
  };
});

// The language selected for the app is the phone's, as in sharing-push-members.test.tsx.
jest.mock('../../src/ui/i18n/system-locales', () => {
  const phone = () =>
    jest.requireActual<typeof import('../acceptance/ledger-expense-app')>(
      '../acceptance/ledger-expense-app',
    );
  return {
    androidLocaleSettings: () => null,
    chosenAppLanguage: () => phone().appLanguage(),
    chooseAppLanguage: (language: string | null) =>
      phone().setAppLanguage(language),
  };
});

jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
  { virtual: true },
);

jest.mock(
  '../../src/sharing/push',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-push-app')>(
      '../acceptance/sharing-push-app',
    ).pushStandIn,
);

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('../acceptance/sync-screens-app')>(
        '../acceptance/sync-screens-app',
      )
      .builtApiUrl(),
}));

// The phone's files for the import below: the share sheet keeps a copy of the export, and
// the picker hands that copy over.
const mockFiles = {
  root: '',
  exported: '',
  directory: () => fs.mkdtempSync(path.join(mockFiles.root, 'files-')),
  copyOf(file: string) {
    const copy = path.join(mockFiles.directory(), 'export.sqlite');
    fs.copyFileSync(file, copy);
    return copy;
  },
  open: (file: string) => openNodeDatabase(file),
};
jest.mock('../../src/storage/expo-files', () => ({
  createTemporaryDirectory: async () => mockFiles.directory(),
  removeTemporaryFiles: async () => undefined,
  removePath: async () => undefined,
  openDatabaseFile: async (file: string) => mockFiles.open(file),
  shareFile: async (file: string) => {
    mockFiles.exported = mockFiles.copyOf(file);
  },
  pickFile: async () => mockFiles.copyOf(mockFiles.exported),
}));

eachTestGetsAPhone('push-group-screen-');

beforeEach(() => {
  mockFiles.root = fs.mkdtempSync(path.join(os.tmpdir(), 'push-files-'));
  mockFiles.exported = '';
  resetWorld();
  forgetLinks();
  startEventApi();
  startDecisionApi();
  resetPush({ permission: 'denied' });
  apiTakesPushTokens();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  fs.rmSync(mockFiles.root, { recursive: true, force: true });
  expect(wrong).toEqual([]);
});

const titles = (name = 'Groups') => navigationBarTitles(tab(name));

test.each(['background', 'launch'])(
  'a notification from %s shows the group title under Members and after closing it',
  async (source) => {
    const { app, brisbane } = await startWithInvite();
    if (source === 'launch') {
      await app.unmount();
      await settle();
    } else {
      await tapTab('Expenses');
      await goesToBackground();
    }
    await tapsNotification({ kind: 'join-request', groupId: brisbane });
    if (source === 'launch') await startExpenses();
    else await comesToForeground();

    await waitFor(() =>
      expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']),
    );
    await pressOnBar('Members', 'Close');
    await expectClosed('Members');
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
  },
);

test('an interrupted tap cannot open Members on a later visit', async () => {
  const { brisbane } = await startWithInvite();
  await tapTab('Expenses');
  const navigate = jest
    .spyOn(router, 'navigate')
    .mockImplementationOnce(() => {});
  try {
    await tapsNotification({ kind: 'join-request', groupId: brisbane });
    await waitFor(() => expect(navigate).toHaveBeenCalled());
  } finally {
    navigate.mockRestore();
  }
  await tapTab('Groups');
  await openGroup('Brisbane');
  await settle();
  expect(navigationBarTitles(tab('Groups'))).toEqual(['Groups', 'Brisbane']);
});

// The forms are open over the screen of the very group tapped. A tap that went back to that
// screen would close the form, which asks to discard what is typed in it.
test.each([
  {
    form: 'New Expense',
    async type() {
      await fireEvent.press(groupAddButton('Brisbane')!);
      await expectForm('New Expense');
      await fillForm({ title: 'Taxi' });
    },
    typed: () => titleField().props.value as string,
    text: 'Taxi',
  },
  {
    form: 'Rename Group',
    async type() {
      await openRenameGroup('Brisbane');
      await fireEvent.changeText(groupNameField(), 'Brisbane X');
    },
    typed: () => groupNameField().props.value as string,
    text: 'Brisbane X',
  },
])(
  "a tap for the group under $form opens the group's screen over it, and going back shows what was typed",
  async ({ form, type, typed, text }) => {
    const { brisbane } = await startWithInvite();
    await tapTab('Groups');
    await openGroup('Brisbane');
    await type();
    const before = navigationBarTitles();

    await tapsNotification({ kind: 'new-expense', groupId: brisbane });

    await waitFor(() =>
      expect(
        navigationBarTitles().filter((title) => title === 'Brisbane'),
      ).toHaveLength(2),
    );
    expect(isOpen(form)).toBe(true);
    expect(alertsShown()).toEqual([]);
    await act(async () => router.back());
    await settle();
    expect(navigationBarTitles()).toEqual(before);
    expect(typed()).toBe(text);
    expect(alertsShown()).toEqual([]);
  },
);

test('while Invite is open, a tap for a group that is no shared ledger leaves it open, and one for its own group closes it with Members', async () => {
  const { brisbane } = await startWithInvite({
    Brisbane: ['Casey', 'Blake'],
    Paris: ['Casey'],
  });
  await showMembers('Brisbane');
  await pressInvite();

  await tapsNotification({
    kind: 'new-expense',
    groupId: await groupId('Paris'),
  });

  await settle();
  expect(inviteBar()).toBeDefined();
  expect(isOpen('Paris')).toBe(false);
  await tapsNotification({ kind: 'new-expense', groupId: brisbane });
  await expectInviteClosed();
  await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
});

test('a switch turned on while a chosen language is being reported hands the token after it, in that language', async () => {
  const english = { token: TAYLOR_TOKEN };
  const chinese = { token: TAYLOR_TOKEN, language: 'zh-Hant' };
  resetPush({ permission: 'allowed', token: TAYLOR_TOKEN });
  await startWithInvite();
  await expectReports(english);
  await showMembers('Brisbane');
  await tapTab('Settings');
  const answer = keepAnswersBack(handingTheToken);
  await chooseLanguage('繁體中文');
  await expectReports(english, chinese);
  await tapTab(tabTitles()[0]);
  await waitFor(() => expect(isOpen('成員')).toBe(true));

  await turn('新支出', true);

  await expectReports(english, chinese);
  await answer();
  await expectReports(english, chinese, chinese);
});

describe('a tap for a group that waits while Members cannot be closed', () => {
  const expenseTap = (id: string) => ({ kind: 'new-expense', groupId: id });

  /** Opens Brisbane's Members, with Dana in it, whom her own phone represents. Tokyo is a shared ledger too. */
  async function inMembers(open = () => showMembers('Brisbane')) {
    startRemovalApi();
    await startSynced({ Brisbane: ['Casey', 'Blake'], Tokyo: ['Casey'] }, [
      'Brisbane',
      'Tokyo',
    ]);
    const brisbane = await danaJoined();
    await open();
    return { brisbane, tokyo: await groupId('Tokyo') };
  }

  /** Removes Dana or leaves, whose request the API keeps unanswered. */
  async function locks(
    [row, action, confirm, line]: readonly string[],
    kind: 'rotation' | 'leave',
  ) {
    const menu = await tapMember(row);
    await menu!.choose(action);
    holdRemovals(kind);
    await pressAlertButton(confirm);
    await waitFor(() => expect(membersShown()).toContain(line));
  }
  const removesDana = () =>
    locks(
      ['Dana, Joined', REMOVE_FROM_GROUP, REMOVE, `Dana, ${REMOVING}`],
      'rotation',
    );
  const leaves = () =>
    locks([YOU, LEAVE_GROUP, LEAVE, `${YOU}, ${LEAVING}`], 'leave');

  test('of two taps, the first leaves no screen behind on a tab where nothing of the group was open', async () => {
    const { brisbane, tokyo } = await inMembers(async () => {
      await addGroupExpense({
        group: 'Brisbane',
        payer: 'Casey',
        sharers: ['Casey'],
        title: 'Taxi',
        amount: '9',
      });
      await typeSearch('Expenses', 'taxi');
      await fireEvent.press(
        within(expensesRoot()).getByRole('button', {
          name: 'Brisbane, 1 expense',
        }),
      );
      await settle();
      await openMembers('Brisbane');
    });
    await removesDana();

    await tapsNotification(expenseTap(tokyo));
    await tapsNotification(expenseTap(brisbane));

    expect(titles()).toEqual(['Groups']);
    expect(titles('Expenses')).toEqual(['Expenses', 'Brisbane', 'Members']);
    await releaseRemovals();
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
    await settle();
    expect(titles()).toEqual(['Groups', 'Brisbane']);
    expect(titles('Expenses')).toEqual(['Expenses', 'Brisbane']);
    expect(selectedTab()).toBe('Groups');
  });

  test.each([
    ['a request to join', 'join-request', ['Tokyo', 'Members']],
    ['something this app does not know', 'new-comment', []],
  ])(
    'a later tap for %s takes its place',
    async (_, kind, opened: string[]) => {
      const { brisbane, tokyo } = await inMembers();
      await removesDana();

      await tapsNotification(expenseTap(brisbane));
      await tapsNotification({ kind, groupId: tokyo });

      const shown = ['Groups', 'Brisbane', 'Members', ...opened];
      await waitFor(() => expect(titles()).toEqual(shown));
      await releaseRemovals();
      await settle();
      expect(titles()).toEqual(shown);
    },
  );

  test('a later tap on the answer to a request to join takes its place', async () => {
    const { brisbane } = await inMembers(async () => {
      startInviteApi();
      tokyoInvites();
      await openLink(TOKYO_LINK);
      // The card has a Taylor already.
      await typeName('Quinn');
      await send();
      await pressOnBar(JOIN, 'Close');
      await expectClosed(JOIN);
      await showMembers('Brisbane');
    });
    await removesDana();
    await tapsNotification(expenseTap(brisbane));

    await tapsNotification({ kind: 'join-declined', code: CODE_B });

    await waitFor(() => expect(isOpen(JOIN)).toBe(true));
    await releaseRemovals();
    await settle();
    expect(joinLines()).toContain(WAITING);
    expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
  });

  test('once the user has left, the screen of the copy stays under that of the group tapped', async () => {
    const { tokyo } = await inMembers();
    await leaves();

    await tapsNotification(expenseTap(tokyo));

    await releaseRemovals();
    await waitFor(() => expect(titles().at(-1)).toBe('Tokyo'));
    await settle();
    expect(titles()).toEqual(['Groups', 'Brisbane', 'Tokyo']);
  });

  test('a request to join another group opens over Members, and stays as it is when the leave ends under it', async () => {
    const { tokyo } = await inMembers();
    await leaves();

    await tapsNotification({ kind: 'join-request', groupId: tokyo });

    const shown = ['Groups', 'Brisbane', 'Members', 'Tokyo', 'Members'];
    await waitFor(() => expect(titles()).toEqual(shown));
    await releaseRemovals();
    await settle();
    expect(titles()).toEqual(shown);
    await pressOnBar('Members', 'Close');
    await waitFor(() => expect(titles()).toEqual(shown.slice(0, -1)));
    await goBackFrom('Tokyo');
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
  });

  test('a Members on a tab that does not show is waited for and closed too', async () => {
    const { brisbane } = await inMembers();
    await removesDana();
    await tapTab('Expenses');

    await tapsNotification(expenseTap(brisbane));

    expect(selectedTab()).toBe('Expenses');
    expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
    await releaseRemovals();
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
    expect(selectedTab()).toBe('Groups');
  });

  test('goes on when a leave ends under a screen that a link has opened over Members', async () => {
    const { brisbane, tokyo } = await inMembers();
    await leaves();
    await tapsNotification(expenseTap(tokyo));
    await act(async () => router.push(`/groups/${brisbane}`));
    await settle();

    await releaseRemovals();

    await waitFor(() =>
      expect(titles()).toEqual([
        'Groups',
        'Brisbane',
        'Members',
        'Brisbane',
        'Tokyo',
      ]),
    );
  });

  test('acts too when the user has gone to another tab meanwhile', async () => {
    const { brisbane } = await inMembers();
    await removesDana();
    await tapsNotification(expenseTap(brisbane));
    await tapTab('Expenses');
    expect(selectedTab()).toBe('Expenses');

    await releaseRemovals();

    await waitFor(() => expect(selectedTab()).toBe('Groups'));
    expect(titles()).toEqual(['Groups', 'Brisbane']);
  });

  test.each([
    ['removal', removesDana, UNABLE_TO_REMOVE],
    ['leave', leaves, UNABLE_TO_LEAVE],
  ])(
    'acts once a %s has had no answer for 60 seconds',
    async (_, lock, title) => {
      const { brisbane } = await inMembers();
      await lock();
      await tapsNotification(expenseTap(brisbane));
      const secondsPass = (seconds: number) =>
        act(async () => {
          await jest.advanceTimersByTimeAsync(seconds * 1_000);
        });
      const alerts = alertsShown().length;
      await secondsPass(55);
      expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);

      await secondsPass(10);
      await settle();

      await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
      expect(alertsShown().slice(alerts)).toEqual([
        [title, 'Connect to the internet and try again.'],
      ]);
    },
  );

  test('is forgotten once an import has replaced the data, and a later tap acts', async () => {
    const { brisbane } = await inMembers();
    await tapTab('Settings');
    const press = async (name: string) => {
      await fireEvent.press(screen.getByRole('button', { name }));
      await settle();
    };
    await press('Export Data');
    await waitFor(() => expect(mockFiles.exported).not.toBe(''));
    await tapTab('Groups');
    await removesDana();
    await tapsNotification(expenseTap(brisbane));
    await tapTab('Settings');

    await press('Import Data');
    await waitFor(() =>
      expect(alertsShown().at(-1)?.[0]).toBe('Replace All Data?'),
    );
    await pressAlertButton('Replace');
    await waitFor(() => expect(selectedTab()).toBe('Expenses'));
    await releaseRemovals();
    await settle();

    expect(selectedTab()).toBe('Expenses');
    expect(titles()).toEqual(['Groups']);
    await tapsNotification(expenseTap(brisbane));
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
    expect(selectedTab()).toBe('Groups');
  });

  test("a member's name that is being saved is waited for as well", async () => {
    const { brisbane } = await inMembers();
    await openMemberField();
    await fireEvent.changeText(memberField()!, 'Erin');
    // Held before it starts: the tap can still read the group, and so does not wait for that.
    const save = holdTransactions();
    await pressReturn(memberField()!);

    await tapsNotification(expenseTap(brisbane));

    expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
    await save.release();
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
    const { members } = await groupNamed('Brisbane');
    expect(members.map(({ name }) => name)).toContain('Erin');
  });

  test('a removal that begins while the tap still reads the group is waited for', async () => {
    const { brisbane } = await inMembers();
    const reads = holdReads();
    await tapsNotification(expenseTap(brisbane));
    await removesDana();

    await reads.release();
    await settle();

    expect(titles()).toEqual(['Groups', 'Brisbane', 'Members']);
    await releaseRemovals();
    await waitFor(() => expect(titles()).toEqual(['Groups', 'Brisbane']));
  });
});
