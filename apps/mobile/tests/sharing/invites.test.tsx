import { Alert, TextInput } from 'react-native';
import { act, fireEvent } from '@testing-library/react-native';
import { addGroupMember, renameGroup } from '../../src/groups';
import { SEED_OPTIONS } from '../../src/sharing/device-identity';
import {
  alertsShown,
  barItemsOn,
  memberField,
  membersButton,
  openMemberField,
  pressAlertButton,
  pressReturn,
} from '../acceptance/group-details-app';
import { setPhoneClock } from '../acceptance/ledger-expense-app';
import {
  T,
  apiAnswersNext,
  received,
  secureStore,
} from '../acceptance/sharing-app';
import {
  WENT_WRONG,
  TOO_MANY_MEMBERS,
  codeIn,
  closeInvite,
  eachTestGetsAnInvitingPhone,
  expectInviteClosed,
  inviteBar,
  inviteLines,
  inviteOnApi,
  inviteRequests,
  invited,
  isCreateGroup,
  isPutInvite,
  isRevoke,
  keepAnswersBack,
  openedCard,
  partsOf,
  pressInInvite,
  pressInvite,
  revokedByAnotherPhone,
  shownLink,
  startAt,
  tryAgain,
  until,
} from '../acceptance/sharing-invite-app';
import {
  appDatabase,
  at,
  groupId,
  receive,
  share,
  showMembers,
  unsent,
} from '../acceptance/sync-app';

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: () =>
    jest
      .requireActual<typeof import('../acceptance/sync-app')>(
        '../acceptance/sync-app',
      )
      .openPhone(),
}));
jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn() }));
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

eachTestGetsAnInvitingPhone('phone-invite-recovery-');

test('opening Invite blurs the member name field and preserves its draft', async () => {
  await startAt({ Brisbane: [] });
  await showMembers('Brisbane');
  await openMemberField();
  await fireEvent.changeText(memberField()!, 'Casey');
  const blur = jest.spyOn(TextInput.prototype, 'blur').mockClear();

  await pressInvite();
  expect(blur).toHaveBeenCalledTimes(1);
  expect(blur.mock.contexts[0]).toMatchObject({
    props: { accessibilityLabel: 'Member name' },
  });
  await closeInvite();
  expect(memberField()).toHaveProp('value', 'Casey');
  await pressReturn(memberField()!);
  expect(membersButton('Casey')).toBeOnTheScreen();
  expect(memberField()).toHaveProp('value', '');
});

test('a retained key can create and revoke an invite', async () => {
  await startAt({ Brisbane: [] });
  setPhoneClock('America/Los_Angeles', new Date(T).toISOString());
  const entry = `group-key.${await groupId('Brisbane')}.1`;
  const key = '37'.repeat(32);
  await secureStore.setItemAsync(entry, key, SEED_OPTIONS);
  const { code } = partsOf(await invited('Brisbane'));
  expect(await secureStore.getItemAsync(entry, SEED_OPTIONS)).toBe(key);
  expect(inviteLines()).toContain('Expires Nov 24, 2026');

  await pressInInvite('Revoke Link');
  expect(jest.mocked(Alert.alert).mock.lastCall?.[2]).toEqual([
    expect.objectContaining({ text: 'Cancel', style: 'cancel' }),
    expect.objectContaining({ text: 'Revoke', style: 'destructive' }),
  ]);
  await pressAlertButton('Revoke');
  await expectInviteClosed();
  expect(inviteOnApi(code)?.revoked).toBe(true);
});

test('a revoke still on its way holds back a second one in its own opening of Invite only', async () => {
  await startAt({ Brisbane: [] });
  const { code } = partsOf(await invited('Brisbane'));
  const before = alertsShown().length;
  const questions = () =>
    alertsShown()
      .slice(before)
      .map(([title]) => title);
  const revokes = () => received().filter(isRevoke).length;
  apiAnswersNext(isRevoke, 403, JSON.stringify({ error: 'not-a-member' }));
  const answerFirst = keepAnswersBack(isRevoke);
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await until(() => revokes() === 1, 'the first revoke');
  await pressInInvite('Revoke Link');
  expect(questions()).toEqual(['Revoke Link?']);

  await closeInvite();
  await pressInvite();
  const answerSecond = keepAnswersBack(isRevoke);
  await pressInInvite('Revoke Link');
  expect(questions()).toEqual(['Revoke Link?', 'Revoke Link?']);
  await pressAlertButton('Revoke');
  await until(() => revokes() === 2, 'the second revoke');

  // The first opening's failure neither shows here nor lets a third request go.
  await answerFirst();
  await pressInInvite('Revoke Link');
  expect(questions()).toEqual(['Revoke Link?', 'Revoke Link?']);
  expect(revokes()).toBe(2);

  await answerSecond();
  await expectInviteClosed();
  expect(inviteOnApi(code)?.revoked).toBe(true);
});

test.each([false, true])(
  'a failed clipboard result belongs only to the opening that requested it (reopened: %s)',
  async (reopen) => {
    await startAt({ Brisbane: [] });
    const link = await invited('Brisbane');
    const before = alertsShown().length;
    const { setStringAsync } = jest.requireMock('expo-clipboard');
    let finish!: (copied: boolean) => void;
    setStringAsync.mockReturnValueOnce(
      new Promise<boolean>((resolve) => {
        finish = resolve;
      }),
    );
    const bar = inviteBar()!;
    const copy = barItemsOn(bar, 'Right')
      .flatMap((item) => item.menu?.items ?? [])
      .find((item) => item.title === 'Copy Link')!;
    await fireEvent(bar, 'pressHeaderBarButtonMenuItem', {
      nativeEvent: { menuId: copy.menuId },
    });
    expect(setStringAsync.mock.lastCall[0]).toBe(link);
    if (reopen) {
      await closeInvite();
      await pressInvite();
    }
    await act(async () => finish(false));
    expect(alertsShown().slice(before)).toEqual(
      reopen ? [] : [[WENT_WRONG, undefined]],
    );
    expect(shownLink()).toBe(link);
  },
);

test('a late creation reply cannot resurrect a link another member already revoked', async () => {
  await startAt({ Brisbane: [] });
  const id = await groupId('Brisbane');
  const release = keepAnswersBack(isPutInvite);
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await until(() => inviteRequests().length === 1, 'the first card');
  const code = codeIn(inviteRequests()[0]);
  revokedByAnotherPhone(code);
  await receive(id, {
    version: 1,
    type: 'invite',
    id: code,
    stamp: at(T),
    deleted: true,
  });
  await release();
  await until(() => inviteLines().includes(WENT_WRONG), 'the late answer');
  expect(await unsent()).toEqual([]);
  await tryAgain();
  const replacement = partsOf(shownLink()!).code;
  expect(replacement).not.toBe(code);
  expect(inviteRequests().map(codeIn)).toEqual([code, code, replacement]);
});

test('rechecks the roster before committing a delayed group creation', async () => {
  await startAt({ Brisbane: [] });
  const group = await groupId('Brisbane');
  const release = keepAnswersBack(isCreateGroup);
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await until(
    () => received().some(isCreateGroup),
    'the group creation request',
  );
  for (let i = 1; i <= 20; i++)
    await addGroupMember(appDatabase(), group, `Member ${i}`);
  await release();
  await until(
    () => inviteLines().includes(TOO_MANY_MEMBERS),
    'the updated roster check',
  );
  expect(await appDatabase().all('SELECT groupId FROM sync_groups')).toEqual(
    [],
  );
  expect(inviteRequests()).toHaveLength(0);
});

test('sends successive name changes at the same cursor in order when one card is delayed', async () => {
  await startAt({ Brisbane: [] });
  const { secret } = partsOf(await invited('Brisbane'));
  const id = await groupId('Brisbane');
  const release = keepAnswersBack(isPutInvite);
  await act(async () => {
    await renameGroup(appDatabase(), id, 'First');
  });
  await until(() => inviteRequests().length === 2, 'the first replacement');
  await act(async () => {
    await renameGroup(appDatabase(), id, 'Second');
    await renameGroup(appDatabase(), id, 'Third');
  });
  await release();
  await until(() => inviteRequests().length === 4, 'all four cards');
  expect(
    inviteRequests().map((r) => JSON.parse(openedCard(r, secret)).name),
  ).toEqual(['Brisbane', 'First', 'Second', 'Third']);
});

test('breaks an expiry tie by code and can display the date beyond the JavaScript Date limit', async () => {
  await startAt({ Brisbane: [] });
  const group = await share('Brisbane');
  const codes = ['AAAAAAAAAAAAAAAAAAAAAA', 'AAAAAAAAAAAAAAAAAAAAAg'];
  const secret = 'A'.repeat(43);
  // One full Gregorian cycle after September 13, 275760 (the last JS Date).
  const expiresAtMs = 8_640_000_000_000_000 + 146097 * 86_400_000;
  await receive(
    group,
    ...codes.map((id) => ({
      version: 1,
      stamp: at(T),
      type: 'invite',
      id,
      units: { link: { value: { secret, expiresAtMs } } },
    })),
  );
  expect(partsOf(await invited('Brisbane')).code).toBe(codes[1]);
  expect(inviteLines()).toContain('Expires Sep 13, 276160');
  expect(inviteRequests()).toHaveLength(0);
});
