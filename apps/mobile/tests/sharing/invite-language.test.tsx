import { act } from '@testing-library/react-native';
import { chooseLanguage } from '../../src/ui/i18n/language-choice';
import { ShareInvite } from '../../src/ui/invite-action';
import { barItemsOn } from '../acceptance/group-details-app';
import { setPhoneClock } from '../acceptance/ledger-expense-app';
import { T, goOffline } from '../acceptance/sharing-app';
import {
  OFFLINE,
  eachTestGetsAnInvitingPhone,
  invite,
  inviteBar,
  inviteButton,
  inviteLines,
  inviteScreen,
  invited,
  shownLink,
  startAt,
} from '../acceptance/sharing-invite-app';
import { settle } from '../acceptance/shell-appearance-app';
import { componentsIn } from '../acceptance/shell-tabs-app';

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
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
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).randomSource,
);
jest.mock(
  'expo-secure-store',
  () =>
    jest.requireActual<typeof import('../acceptance/sharing-app')>(
      '../acceptance/sharing-app',
    ).secureStore,
);

eachTestGetsAnInvitingPhone('phone-invite-language-');

async function choose(language: 'en' | 'zh-Hant') {
  await act(async () => chooseLanguage(language));
  await settle();
}

/** The names in the header, with the items of its menu. */
const header = () =>
  (['Left', 'Right'] as const)
    .flatMap((side) => barItemsOn(inviteBar()!, side))
    .flatMap((item) => [
      item.accessibilityLabel,
      ...(item.menu?.items ?? []).map(({ title }) => title),
    ]);

/** The filled Share button is SwiftUI's own, so only its props can be read. */
const shareLabels = () =>
  componentsIn(inviteScreen(), (type) => type === ShareInvite).map(
    ({ props }) => props.label,
  );

test('the open Invite follows a language chosen in the app, and keeps its invite', async () => {
  await startAt({ Brisbane: [] });
  setPhoneClock('America/Los_Angeles', new Date(T).toISOString());
  const link = await invited('Brisbane');
  const english = [header(), inviteLines()];
  expect(header()).toEqual([
    'Close',
    'Invite actions',
    'Copy Link',
    'Save Image',
    'Share',
  ]);
  expect(inviteLines()).toContain('Expires Nov 24, 2026');

  await choose('zh-Hant');
  expect(header()).toEqual([
    '關閉',
    '邀請操作',
    '複製連結',
    '儲存影像',
    '分享',
  ]);
  const lines = inviteLines();
  expect(lines).toContain(
    '任何取得連結的人都能申請加入。每項申請都須經群組成員核准。',
  );
  expect(lines).toContain('2026年11月24日 到期');
  expect(lines.filter((line) => /[A-Za-z]/.test(line))).toEqual([]);
  expect(shareLabels()).toEqual(['分享']);
  for (const name of ['放大邀請連結的 QR 碼', '撤銷連結'])
    expect({ name, shown: !!inviteButton(name) }).toEqual({
      name,
      shown: true,
    });
  expect(shownLink()).toBe(link);

  await choose('en');
  expect([header(), inviteLines()]).toEqual(english);
});

test('the reason Invite has no link follows a language chosen in the app', async () => {
  await startAt({ Brisbane: [] });
  goOffline();
  await invite('Brisbane');
  expect(inviteLines()).toContain(OFFLINE);

  await choose('zh-Hant');
  expect(inviteLines().filter((line) => /[A-Za-z]/.test(line))).toEqual([]);
  expect(inviteButton('再試一次')).toBeDefined();
});
