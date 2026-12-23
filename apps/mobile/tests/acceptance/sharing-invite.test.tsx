import { act, fireEvent } from '@testing-library/react-native';
import { restart, setPhoneClock } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { addGroupExpense } from './ledger-group-expense-app';
import {
  addMember,
  alertsShown,
  itemsOfBar,
  expectClosed,
  isOpen,
  lastAlertButtonStyles,
  lastAlertButtons,
  membersButton,
  expectMembers,
  memberNameField,
  membersShown,
  openRenameMember,
  pressAlertButton,
  pressOnBar,
  removeMember,
  renameMember,
  screenOf,
} from './group-details-app';
import {
  API,
  T,
  addSecureStoreEntry,
  apiAnswersNext,
  apiIsAhead,
  apiLosesNextAnswer,
  apiRefusesNext,
  drewFromTheRandomSource,
  failSecureStoreWrites,
  fetchCalls,
  forbiddenDraws,
  fromHex,
  goOffline,
  goOnline,
  received,
  registrationsReceived,
  removeSecureStoreEntry,
  requestsReceived,
  secureStoreEntries,
  secureStoreWorks,
  utf8,
} from './sharing-app';
import {
  CANNOT_SHARE,
  CREATING,
  INVITE_EXISTS,
  LINK,
  NAMES_TOO_LONG,
  OFFLINE,
  TOO_MANY_MEMBERS,
  WEEK,
  WENT_WRONG,
  afterTheAnswerTo,
  apiRequests,
  asked,
  cardKeyOf,
  closeInvite,
  codeIn,
  eachTestGetsAnInvitingPhone,
  groupKeys,
  groupOnApi,
  holdTheApi,
  invite,
  inviteButton,
  inviteByAnotherPhone,
  inviteLines,
  inviteOnApi,
  inviteRequests,
  invited,
  isCreateGroup,
  isPutInvite,
  isRegistering,
  isRevoke,
  keepAnswersBack,
  localDataHolds,
  openedCard,
  partsOf,
  pressInInvite,
  pressInvite,
  inviteBar,
  inviteScreen,
  expectInviteOpen,
  expectInviteClosed,
  swipeInviteDown,
  requestLines,
  requestsHold,
  revokedByAnotherPhone,
  secondsPass,
  sentCard,
  shownLink,
  startAt,
  tryAgain,
  until,
} from './sharing-invite-app';
import { allowWrites, failWrites, settle } from './shell-appearance-app';
import { testInviteActions } from './sharing-invite-actions';
import { iconNames } from './shell-actions-app';
import { selectedTab } from './shell-tabs-app';
import {
  at,
  baseOf,
  categoryOf,
  changed,
  created,
  eventsOf,
  everything,
  expenseTitled,
  groupId,
  leaveMembers,
  members,
  receive,
  renameGroupTo,
  setClock,
  showMembers,
  unsent,
} from './sync-app';

// Runs on iOS. Each test starts the whole app with Taylor saved as your name and the
// groups it names, none of them a shared ledger, on a phone with no device identity, at
// 2026-11-18T06:32:00Z (sharing-invite-app). The API behind `fetch` registers devices,
// creates groups and keeps invites as the specs say the real one does, and the tests read
// what it received.

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () =>
    jest.requireActual<typeof import('./sync-app')>('./sync-app').openPhone(),
}));

// Not virtual, as in ledger-expense-form.test.tsx.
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

eachTestGetsAnInvitingPhone('sharing-invite-');

describe('Invite on iOS', () =>
  testInviteActions('ios', () => (inviteBar() ? inviteScreen() : undefined)));

const BRISBANE = { Brisbane: ['Casey', 'Blake'] };
const ALONE = { Brisbane: [] };
const TWO_GROUPS = { Brisbane: [], Tokyo: [] };

/** Another phone's invite: its code, its secret and the link they make. */
const CODE_B = 'AAECAwQFBgcICQoLDA0ODw';
const SECRET_B = 'AAECAwQFBgcICQoLDA0ODxAREhMUFRYXGBkaGxwdHh8';
const LINK_B = `${API}/i/${CODE_B}#${SECRET_B}`;

/** The first event of an invite another phone created. */
const inviteCreated = (
  code = CODE_B,
  expiresAtMs = T + WEEK,
  secret = SECRET_B,
  stamp = at(T + 1_000),
) => ({
  version: 1,
  stamp,
  type: 'invite',
  id: code,
  units: { link: { value: { secret, expiresAtMs } } },
});

/** The event with which another phone revokes an invite. */
const inviteRevoked = (code: string, stamp = at(T + 2_000)) => ({
  version: 1,
  stamp,
  type: 'invite',
  id: code,
  deleted: true,
});

/** This phone's device ID, as its requests name it. */
const deviceId = () => received()[0].deviceId!;

/** Closes Invite and Members, back on the Groups root. */
async function leaveInvite(group: string) {
  await closeInvite();
  await leaveMembers(group);
}

/** Invites to the group, and leaves for the Groups root; the link Invite showed. */
async function invitedAndLeft(group: string) {
  const link = await invited(group);
  await leaveInvite(group);
  return link;
}

/** What the last request that created an invite or replaced its card says, opened with `link`'s secret. */
const lastCard = (link: string) =>
  JSON.parse(openedCard(inviteRequests().at(-1)!, partsOf(link).secret)) as {
    name: string;
    members: { id: string; name: string; hasDevice: boolean }[];
  };

/** Renames your member, whose name is `from`, to `to` in the Members that is open. */
async function renameYouTo(to: string, from: string) {
  await openRenameMember(`${from} (You)`, from);
  await fireEvent.changeText(memberNameField(), to);
  await pressOnBar('Rename Member', 'Save');
  await expectClosed('Rename Member');
  await until(() => membersShown().includes(`${to} (You)`), 'the new name');
}

const waitForCards = (count: number) =>
  until(() => inviteRequests().length === count, `${count} cards to be sent`);

// Members

test('[GROUPS-106.4] shows Invite with Link above the member list of a group that is not archived, as an action without a chevron', async () => {
  await startAt(ALONE);

  await showMembers('Brisbane');

  expect(linesIn(screenOf('Members')).filter((line) => line !== '›')).toEqual([
    'Invite with Link',
    'Taylor (You)',
    'Add Member',
  ]);
  const action = membersButton('Invite with Link');
  expect(linesIn(action)).toEqual(['Invite with Link']);
  expect(iconNames(action, 'ios')).toEqual([]);
  // It is no row of the member list.
  expect(membersShown()).toEqual(['Taylor (You)', 'Add Member']);
});

test('[GROUPS-106.4] keeps Invite with Link on top in a shared ledger that has 20 members', async () => {
  const others = Array.from(
    { length: 19 },
    (_, index) => `Member ${index + 1}`,
  );
  await startAt({ Brisbane: others });
  await invited('Brisbane');
  await closeInvite();

  const lines = linesIn(screenOf('Members')).filter((line) => line !== '›');

  expect(lines).toContain('Notifications');
  expect(lines.slice(0, lines.indexOf('Notifications') + 1)).toEqual([
    'Invite with Link',
    'Taylor (You)',
    ...others,
    'A shared group can have up to 20 members.',
    'Notifications',
  ]);
  expect(membersButton('Invite with Link')).toBeOnTheScreen();
});

// A group that never invited

test('[SHARING-90.1] sends nothing and makes no identity or key for a group nobody was invited to', async () => {
  let app = await startAt(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '100.01',
    date: '2026-10-30',
    category: 'Food & Dining',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });
  await renameGroupTo('Brisbane', 'Brissie');
  await showMembers('Brissie');
  await leaveMembers('Brissie');

  app = await restart(app);

  expect(app).toBeDefined();
  expect(fetchCalls()).toBe(0);
  expect(secureStoreEntries()).toEqual([]);
  expect(await unsent()).toEqual([]);
  // The control that would connect it is there.
  await showMembers('Brissie');
  expect(membersButton('Invite with Link')).toBeOnTheScreen();
});

test('[SHARING-90.1] sends nothing for a second group while only the first is a shared ledger', async () => {
  await startAt(TWO_GROUPS);
  await invitedAndLeft('Brisbane');
  const sent = asked();

  await showMembers('Tokyo');
  await addMember('Casey');
  await leaveMembers('Tokyo');
  await renameGroupTo('Tokyo', 'Kyoto');

  expect(asked()).toBe(sent);
  const tokyo = await groupId('Kyoto');
  expect(received().filter(({ path }) => path.includes(tokyo))).toEqual([]);
  expect(groupKeys()).toHaveLength(1);
  expect(groupKeys()[0].key).toBe(`group-key.${await groupId('Brisbane')}.1`);
  expect((await unsent()).filter((event) => event.groupId === tokyo)).toEqual(
    [],
  );
});

// Invite

test('[SHARING-91.2] opens Invite rising from the bottom over Members, with the group name as title', async () => {
  await startAt(ALONE);

  await invite('Brisbane');

  expect(['formSheet', 'pageSheet', 'modal']).toContain(
    inviteScreen().props.stackPresentation,
  );
  expect(itemsOfBar(inviteBar()!).left).toEqual(['Close (plain)']);
  expect(inviteBar()!.props.title).toBe('Brisbane');
  expect(isOpen('Members')).toBe(true);
  expect(selectedTab()).toBe('Groups');
});

test('[SHARING-91.2] shows only Creating link… until the invite is ready, and can be closed meanwhile', async () => {
  await startAt(ALONE);
  const answer = holdTheApi();
  await showMembers('Brisbane');

  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();

  expect(inviteLines()).toEqual([CREATING]);
  expect(itemsOfBar(inviteBar()!)).toEqual({
    left: ['Close (plain)'],
    right: [],
  });
  expect(shownLink()).toBeUndefined();
  await closeInvite();
  expect(isOpen('Members')).toBe(true);
  // Let the request the app was waiting for end before the test does.
  await act(async () => answer());
});

test('[SHARING-91.2] prepares one invite when Invite with Link is pressed again before the first has a result', async () => {
  await startAt(ALONE);
  const answer = holdTheApi();
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();
  await closeInvite();

  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();
  expect(inviteLines()).toEqual([CREATING]);
  await act(async () => answer());
  await until(() => shownLink() !== undefined, 'the link');

  expect(registrationsReceived()).toHaveLength(1);
  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(1);
  expect(inviteRequests()).toHaveLength(1);
  expect(partsOf(shownLink()!).code).toBe(codeIn(inviteRequests()[0]));
  expect(await unsent()).toHaveLength(1);
});

test('[SHARING-91.2] closes Invite with Close or a swipe down, back on Members', async () => {
  await startAt(ALONE);
  await invite('Brisbane');

  await closeInvite();
  expect(isOpen('Members')).toBe(true);

  await pressInvite();
  await swipeInviteDown();
  await expectInviteClosed();
  expect(isOpen('Members')).toBe(true);
});

// The first invite

test("[SHARING-92.1] registers the device, creates the group under its own ID, then creates the invite, on a new phone's first invite", async () => {
  await startAt(ALONE);
  const id = await groupId('Brisbane');

  const link = await invited('Brisbane');

  expect(apiRequests().map(({ method, path }) => `${method} ${path}`)).toEqual([
    'POST /devices',
    `PUT /groups/${id}`,
    `PUT /groups/${id}/invites/${partsOf(link).code}`,
  ]);
  expect(new Set(received().map((request) => request.deviceId)).size).toBe(1);
  expect(requestsReceived()[0].body).toHaveLength(0);
});

test('[SHARING-92.1] writes an event for every change to the group from then on, stamped by this device from the time of the invite', async () => {
  await startAt(ALONE);
  await invitedAndLeft('Brisbane');

  setClock(T + 60_000);
  const [renamed] = await eventsOf(() => renameGroupTo('Brisbane', 'Brissie'));

  expect(renamed).toMatchObject({
    type: 'group',
    stamp: { ms: T + 60_000, device: deviceId() },
  });
  expect(baseOf(renamed, 'name')).toMatchObject({ ms: T, device: deviceId() });
});

test('[SHARING-92.1] writes no event for what the group already held, only for the invite', async () => {
  await startAt(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '100.01',
    date: '2026-10-30',
    category: 'Food & Dining',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });

  await invitedAndLeft('Brisbane');

  expect((await unsent()).map((event) => event.content.type)).toEqual([
    'invite',
  ]);
});

test('[SHARING-92.1] stamps with the corrected time when the API is ten minutes ahead', async () => {
  await startAt(ALONE);
  apiIsAhead(600_000);
  await invitedAndLeft('Brisbane');

  const [renamed] = await eventsOf(() => renameGroupTo('Brisbane', 'Brissie'));

  expect(baseOf(renamed, 'name')).toMatchObject({ ms: T + 600_000 });
});

test('[SHARING-92.1] does not make a group a shared ledger while the API has not answered that it is created', async () => {
  await startAt(ALONE);
  goOffline();
  await invite('Brisbane');
  await leaveInvite('Brisbane');

  const written = await eventsOf(() => renameGroupTo('Brisbane', 'Brissie'));

  expect(written).toEqual([]);
});

test('[SHARING-92.1] registers once: a second group asks only for its own group and invite', async () => {
  await startAt(TWO_GROUPS);
  await invitedAndLeft('Brisbane');
  const before = requestLines().length;
  const tokyo = await groupId('Tokyo');

  const link = await invited('Tokyo');

  expect(registrationsReceived()).toHaveLength(1);
  expect(requestLines().slice(before)).toEqual([
    `PUT /groups/${tokyo}`,
    `PUT /groups/${tokyo}/invites/${partsOf(link).code}`,
  ]);
});

test('[SHARING-92.1] does not ask for the group again once it is a shared ledger', async () => {
  await startAt(ALONE);
  await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();

  await pressInvite();

  expect(shownLink()).toMatch(LINK);
  expect(inviteRequests()).toHaveLength(2);
  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(1);
});

// The group key

test('[SHARING-93.1] keeps the group key in the secure store: 32 random bytes in an entry named after the group and epoch 1', async () => {
  await startAt(ALONE);

  await invited('Brisbane');

  expect(secureStoreEntries()).toHaveLength(2);
  const [entry] = groupKeys();
  expect(entry.key).toBe(`group-key.${await groupId('Brisbane')}.1`);
  expect(entry.value).toMatch(/^[0-9a-f]{64}$/);
  expect(drewFromTheRandomSource(fromHex(entry.value))).toBe(true);
  expect(forbiddenDraws()).toEqual([]);
  expect(entry.options).toEqual({ keychainAccessible: 1 });
});

test('[SHARING-93.1] puts the group key in no request and in no row of the local data', async () => {
  await startAt(ALONE);

  await invited('Brisbane');

  const key = fromHex(groupKeys()[0].value);
  expect(key).toHaveLength(32);
  expect(requestsHold(key)).toBe(false);
  expect(received().some(({ body }) => body.length > 0)).toBe(true);
  expect(localDataHolds(key)).toBe(false);
  // The same search finds what the local data does hold.
  expect(localDataHolds(utf8(deviceId()))).toBe(true);
});

test('[SHARING-93.1] gives each group a key of its own', async () => {
  await startAt(TWO_GROUPS);
  await invitedAndLeft('Brisbane');

  await invited('Tokyo');

  expect(groupKeys().map((entry) => entry.key)).toEqual([
    `group-key.${await groupId('Brisbane')}.1`,
    `group-key.${await groupId('Tokyo')}.1`,
  ]);
  expect(groupKeys()[0].value).not.toBe(groupKeys()[1].value);
});

test('[SHARING-93.1] keeps a key the secure store already has for the group', async () => {
  await startAt(ALONE);
  const entry = `group-key.${await groupId('Brisbane')}.1`;
  const key =
    '000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f';
  addSecureStoreEntry(entry, key);

  await invited('Brisbane');

  expect(groupKeys()).toHaveLength(1);
  expect(groupKeys()[0]).toMatchObject({ key: entry, value: key });
});

test.each([
  [
    'in capitals',
    '000102030405060708090A0B0C0D0E0F101112131415161718191A1B1C1D1E1F',
  ],
  ['a character short', '0'.repeat(63)],
  ['a character long', '0'.repeat(65)],
  ['not hexadecimal', 'g'.repeat(64)],
  ['empty', ''],
])(
  '[SHARING-93.1] replaces what the secure store has for the group when it is %s, with 32 random bytes',
  async (_, held) => {
    await startAt(ALONE);
    const entry = `group-key.${await groupId('Brisbane')}.1`;
    addSecureStoreEntry(entry, held);

    await invited('Brisbane');

    expect(groupKeys()).toHaveLength(1);
    const [{ key, value, options }] = groupKeys();
    expect(key).toBe(entry);
    expect(value).not.toBe(held);
    expect(value).toMatch(/^[0-9a-f]{64}$/);
    expect(drewFromTheRandomSource(fromHex(value))).toBe(true);
    expect(forbiddenDraws()).toEqual([]);
    expect(options).toEqual({ keychainAccessible: 1 });
  },
);

test('[SHARING-93.1] does not make the group a shared ledger when the key cannot be stored, and does once it can', async () => {
  await startAt(TWO_GROUPS);
  await invitedAndLeft('Tokyo');
  failSecureStoreWrites();

  await invite('Brisbane');

  expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  await leaveInvite('Brisbane');
  expect(await eventsOf(() => renameGroupTo('Brisbane', 'Brissie'))).toEqual(
    [],
  );

  secureStoreWorks();
  expect(await invited('Brissie')).toMatch(LINK);
});

// The code, the secret and the card

test('[SHARING-94.1] makes the link of the API address, a 16-byte code and a 32-byte secret, both from the random source', async () => {
  await startAt(ALONE);

  const link = await invited('Brisbane');

  expect(link).toMatch(LINK);
  const { code, codeBytes, secretBytes } = partsOf(link);
  expect(codeIn(inviteRequests()[0])).toBe(code);
  expect(codeBytes).toHaveLength(16);
  expect(secretBytes).toHaveLength(32);
  expect(drewFromTheRandomSource(codeBytes)).toBe(true);
  expect(drewFromTheRandomSource(secretBytes)).toBe(true);
  expect(forbiddenDraws()).toEqual([]);
});

test('[SHARING-94.1] gives every invite a code and a secret of its own', async () => {
  await startAt(TWO_GROUPS);
  const first = await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();
  await pressInvite();
  const second = shownLink()!;
  await leaveInvite('Brisbane');

  const third = await invited('Tokyo');

  const links = [first, second, third].map(partsOf);
  expect(new Set(links.map(({ code }) => code)).size).toBe(3);
  expect(new Set(links.map(({ secret }) => secret)).size).toBe(3);
});

test('[SHARING-95.2] sends the group name and the members, in order, as a card only the secret opens', async () => {
  await startAt(BRISBANE);
  const ids = await members('Brisbane');

  const link = await invited('Brisbane');

  const [request] = inviteRequests();
  expect(JSON.parse(Buffer.from(request.body).toString('utf8'))).toEqual({
    cursor: 0,
    card: expect.stringMatching(/^[0-9a-f]+$/),
  });
  expect(openedCard(request, partsOf(link).secret)).toBe(
    JSON.stringify({
      name: 'Brisbane',
      members: [
        { id: ids.Taylor, name: 'Taylor', hasDevice: true },
        { id: ids.Casey, name: 'Casey', hasDevice: false },
        { id: ids.Blake, name: 'Blake', hasDevice: false },
      ],
    }),
  );
  const { card } = sentCard(request);
  expect(card[0]).toBe(1);
  expect(drewFromTheRandomSource(card.slice(1, 25))).toBe(true);
});

test('[SHARING-95.2] [SHARING-109.3] sends a new card, which says that a member has a phone, when another phone comes to represent them under this phone’s own user ID', async () => {
  await startAt(BRISBANE);
  const ids = await members('Brisbane');
  const link = await invitedAndLeft('Brisbane');
  const { userId } = JSON.parse((everything().local_identity ?? [])[0]) as {
    userId: string;
  };

  // A phone restored from this phone's export file represents Casey (ADR-0039): Casey
  // stores no user ID here (SYNC-251.2), and has a phone all the same.
  await receive(
    await groupId('Brisbane'),
    created(
      'device' as never,
      'c0000000-0000-4000-8000-0000000000b0',
      at(T + 1_000),
      {
        member: {
          memberId: ids.Casey,
          userId,
          boxKey:
            'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75',
        },
      },
    ),
  );
  await waitForCards(2);

  expect(lastCard(link).members).toEqual([
    { id: ids.Taylor, name: 'Taylor', hasDevice: true },
    { id: ids.Casey, name: 'Casey', hasDevice: true },
    { id: ids.Blake, name: 'Blake', hasDevice: false },
  ]);
});

test('[SHARING-95.2] leaves a former member out of the card', async () => {
  await startAt(BRISBANE);
  await showMembers('Brisbane');
  await removeMember('Blake');

  await pressInvite();

  expect(lastCard(shownLink()!).members.map(({ name }) => name)).toEqual([
    'Taylor',
    'Casey',
  ]);
});

test('[SHARING-95.2] names you in the card as the group names you', async () => {
  await startAt(BRISBANE);
  await showMembers('Brisbane');
  await openRenameMember('Taylor (You)', 'Taylor');
  await fireEvent.changeText(memberNameField(), 'Tay');
  await pressOnBar('Rename Member', 'Save');
  await expectClosed('Rename Member');
  await expectMembers(['Tay (You)', 'Casey', 'Blake', 'Add Member']);

  await pressInvite();

  expect(lastCard(shownLink()!).members[0]).toMatchObject({
    name: 'Tay',
    hasDevice: true,
  });
});

test('[SHARING-96.1] puts neither the secret, the card key nor a name in any request', async () => {
  await startAt({ Brisbane: ['Casey'] });
  const link = await invitedAndLeft('Brisbane');
  await renameGroupTo('Brisbane', 'Brissie');
  await waitForCards(2);
  await showMembers('Brissie');
  await pressInvite();
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();

  const { secret, secretBytes } = partsOf(link);
  expect(requestsReceived().filter(isRevoke)).toHaveLength(1);
  expect(requestsHold(secretBytes)).toBe(false);
  expect(requestsHold(cardKeyOf(secret))).toBe(false);
  for (const name of ['Brisbane', 'Brissie', 'Casey', 'Taylor']) {
    expect(requestsHold(name)).toBe(false);
  }
  // The same search finds what the requests do hold.
  expect(requestsHold(partsOf(link).codeBytes)).toBe(true);
});

test("[SHARING-97.1] stores the invite and writes its first event once the API has created it, with the API's expiry", async () => {
  await startAt(ALONE);

  const link = await invited('Brisbane');

  const { code, secret } = partsOf(link);
  const events = await unsent();
  expect(events).toHaveLength(1);
  expect(events[0].groupId).toBe(await groupId('Brisbane'));
  expect(events[0].content).toEqual({
    version: 1,
    stamp: { ms: T, counter: expect.any(Number), device: deviceId() },
    type: 'invite',
    id: code,
    units: { link: { value: { secret, expiresAtMs: T + WEEK } } },
  });
  expect(inviteOnApi(code)?.expiresAtMs).toBe(T + WEEK);
});

test('[SHARING-97.1] writes no event while the API has not answered that the invite is created', async () => {
  await startAt(ALONE);
  apiLosesNextAnswer(isPutInvite);

  await invite('Brisbane');

  expect(shownLink()).toBeUndefined();
  expect(await unsent()).toEqual([]);
});

// What Invite shows

test("[SHARING-98.2] shows the expiry as a date in the phone's time zone", async () => {
  await startAt(ALONE);
  // After the app has started: starting it puts the phone in Taipei.
  setPhoneClock('America/Los_Angeles', new Date(T).toISOString());

  await invited('Brisbane');

  // 2026-11-25T06:32:00Z is still the 24th in Los Angeles.
  expect(inviteLines()).toContain('Expires Nov 24, 2026');
});

test('[SHARING-98.2] shows the date of the latest expiry an invite can hold', async () => {
  await startAt(ALONE);
  await invitedAndLeft('Brisbane');
  // SYNC-80.2's largest expiry time, about 11,600 years after September 13, 275760,
  // the last date a JavaScript Date holds.
  await receive(
    await groupId('Brisbane'),
    inviteCreated(CODE_B, 9_007_199_254_740_991),
  );

  expect(await invited('Brisbane')).toBe(LINK_B);
  expect(inviteLines()).toContain('Expires Oct 12, 287396');
});

test('[SHARING-100.1] shows the invite it has without asking the API, when Invite is opened again', async () => {
  await startAt(ALONE);
  const link = await invited('Brisbane');
  await closeInvite();
  const sent = asked();

  await pressInvite();

  expect(shownLink()).toBe(link);
  expect(asked()).toBe(sent);
});

test('[SHARING-100.1] shows the invite it has with no network, after the app is started again', async () => {
  let app = await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  goOffline();

  app = await restart(app);
  setClock(T);

  expect(app).toBeDefined();
  expect(await invited('Brisbane')).toBe(link);
});

test('[SHARING-100.1] shows the invite that expires last when it holds two that are active', async () => {
  await startAt(ALONE);
  await invitedAndLeft('Brisbane');
  await receive(
    await groupId('Brisbane'),
    inviteCreated(CODE_B, T + WEEK + 60_000),
  );

  expect(await invited('Brisbane')).toBe(LINK_B);
});

test('[SHARING-101.1] shows the invite it has until a millisecond before it expires', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  const sent = asked();

  setClock(T + WEEK - 1);

  expect(await invited('Brisbane')).toBe(link);
  expect(asked()).toBe(sent);
});

test('[SHARING-101.1] creates a new invite once the one it has expired', async () => {
  await startAt(ALONE);
  const old = await invitedAndLeft('Brisbane');

  setClock(T + WEEK);
  const link = await invited('Brisbane');

  expect(partsOf(link).code).not.toBe(partsOf(old).code);
  expect(partsOf(link).secret).not.toBe(partsOf(old).secret);
  expect(inviteRequests().map(codeIn)).toEqual([
    partsOf(old).code,
    partsOf(link).code,
  ]);
  expect(inviteLines()).toContain('Expires Dec 2, 2026');
  expect((await unsent()).map(({ content }) => content.id)).toEqual([
    partsOf(old).code,
    partsOf(link).code,
  ]);
});

// Revoking

test('[SHARING-102.1] asks before revoking, then revokes on the API, deletes the invite with an event, and closes Invite', async () => {
  await startAt(ALONE);
  const { code } = partsOf(await invited('Brisbane'));
  const id = await groupId('Brisbane');

  await pressInInvite('Revoke Link');

  expect(alertsShown()).toEqual([
    [
      'Revoke Link?',
      "People who haven't joined yet won't be able to use this link.",
    ],
  ]);
  expect(lastAlertButtons()).toEqual(['Cancel', 'Revoke']);
  expect(lastAlertButtonStyles()[1]).toEqual(['Revoke', 'destructive']);
  expect(requestsReceived().filter(isRevoke)).toEqual([]);

  await pressAlertButton('Revoke');
  await expectInviteClosed();

  expect(isOpen('Members')).toBe(true);
  const [revocation] = requestsReceived().filter(isRevoke);
  expect(`${revocation.method} ${revocation.path}`).toBe(
    `DELETE /groups/${id}/invites/${code}`,
  );
  expect(revocation.body).toHaveLength(0);
  expect(inviteOnApi(code)?.revoked).toBe(true);
  expect((await unsent()).at(-1)?.content).toEqual({
    version: 1,
    stamp: { ms: T, counter: expect.any(Number), device: deviceId() },
    type: 'invite',
    id: code,
    deleted: true,
  });
});

test('[SHARING-102.1] creates a new invite when Invite with Link is pressed after a revocation', async () => {
  await startAt(ALONE);
  const old = await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();

  await pressInvite();

  const link = shownLink()!;
  expect(partsOf(link).code).not.toBe(partsOf(old).code);
  expect(inviteOnApi(partsOf(link).code)?.revoked).toBe(false);
});

test('[SHARING-102.1] does nothing when the question is answered with Cancel', async () => {
  await startAt(ALONE);
  const link = await invited('Brisbane');
  await pressInInvite('Revoke Link');

  await pressAlertButton('Cancel');

  expect(requestsReceived().filter(isRevoke)).toEqual([]);
  expect(shownLink()).toBe(link);
  expect(await unsent()).toHaveLength(1);
});

test('[SHARING-103.1] keeps the invite and says to connect when a revocation gets no answer', async () => {
  await startAt(ALONE);
  const link = await invited('Brisbane');
  goOffline();
  await pressInInvite('Revoke Link');

  await pressAlertButton('Revoke');
  await until(() => alertsShown().length === 2, 'the alert');

  expect(alertsShown().at(-1)).toEqual([
    'Unable to Revoke Link',
    'Connect to the internet and try again.',
  ]);
  expect(shownLink()).toBe(link);
  expect(await unsent()).toHaveLength(1);
});

test('[SHARING-103.1] keeps the invite and says something went wrong when the API refuses a revocation', async () => {
  await startAt(ALONE);
  const link = await invited('Brisbane');
  apiAnswersNext(isRevoke, 403, JSON.stringify({ error: 'not-a-member' }));
  await pressInInvite('Revoke Link');

  await pressAlertButton('Revoke');
  await until(() => alertsShown().length === 2, 'the alert');

  expect(alertsShown().at(-1)).toEqual(['Unable to Revoke Link', WENT_WRONG]);
  expect(shownLink()).toBe(link);
  expect(await unsent()).toHaveLength(1);
});

test('[SHARING-103.1] keeps the invite when the API revoked it and the phone could not store that, and can revoke again', async () => {
  await startAt(ALONE);
  const link = await invited('Brisbane');
  afterTheAnswerTo(isRevoke, failWrites);
  await pressInInvite('Revoke Link');

  await pressAlertButton('Revoke');
  await until(() => alertsShown().length === 2, 'the alert');

  expect(alertsShown().at(-1)).toEqual(['Unable to Revoke Link', WENT_WRONG]);
  expect(shownLink()).toBe(link);
  expect(await unsent()).toHaveLength(1);

  allowWrites();
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();

  expect(requestsReceived().filter(isRevoke)).toHaveLength(2);
  expect((await unsent()).at(-1)?.content).toMatchObject({
    type: 'invite',
    id: partsOf(link).code,
    deleted: true,
  });
});

// No answer

test('[SHARING-104.1] says to connect, with Try Again and no link, when there is no network, and recording goes on', async () => {
  await startAt(BRISBANE);
  goOffline();

  await invite('Brisbane');

  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  expect(itemsOfBar(inviteBar()!)).toEqual({
    left: ['Close (plain)'],
    right: [],
  });
  expect(shownLink()).toBeUndefined();
  expect(inviteButton('Try Again')).toBeOnTheScreen();
  await leaveInvite('Brisbane');
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '100.01',
    date: '2026-10-30',
    category: 'Food & Dining',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });
  expect(await unsent()).toEqual([]);

  goOnline();
  expect(await invited('Brisbane')).toMatch(LINK);
});

test('[SHARING-104.1] asks for the group again after an answer that was lost, and goes on to the invite', async () => {
  await startAt(ALONE);
  const id = await groupId('Brisbane');
  apiLosesNextAnswer(isCreateGroup);

  await invite('Brisbane');

  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  expect(groupOnApi(id)).toBe(true);
  expect(await unsent()).toEqual([]);

  await tryAgain();

  expect(shownLink()).toMatch(LINK);
  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(2);
});

test('[SHARING-104.1] keeps the group a shared ledger when only the answer about the invite was lost', async () => {
  await startAt(ALONE);
  apiLosesNextAnswer(isPutInvite);
  await invite('Brisbane');
  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  await leaveInvite('Brisbane');

  const written = await eventsOf(() => renameGroupTo('Brisbane', 'Brissie'));

  expect(written.map((event) => event.type)).toEqual(['group']);
});

test('[SHARING-104.1] says to connect, and sends nothing, when the app was built without the address of the API', async () => {
  delete process.env.EXPO_PUBLIC_API_URL;
  await startAt(ALONE);

  await invite('Brisbane');

  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  expect(fetchCalls()).toBe(0);
});

test('[SHARING-105.1] sends the same code again after a request for an invite got no answer', async () => {
  await startAt(ALONE);
  apiLosesNextAnswer(isPutInvite);
  await invite('Brisbane');

  await tryAgain();

  const [first, second] = inviteRequests();
  expect(second.path).toBe(first.path);
  expect(partsOf(shownLink()!).code).toBe(codeIn(first));
  expect(openedCard(first, partsOf(shownLink()!).secret)).toContain('Brisbane');
});

test('[SHARING-105.1] sends the same code again after the app was started again', async () => {
  let app = await startAt(ALONE);
  apiLosesNextAnswer(isPutInvite);
  await invite('Brisbane');
  await leaveInvite('Brisbane');

  app = await restart(app);
  setClock(T);
  const link = await invited('Brisbane');

  expect(app).toBeDefined();
  const [first, second] = inviteRequests();
  expect(second.path).toBe(first.path);
  expect(partsOf(link).code).toBe(codeIn(first));
});

test('[SHARING-105.1] keeps the code when the next attempt is refused for too many requests, and sends it again after that', async () => {
  await startAt(ALONE);
  apiLosesNextAnswer(isPutInvite);
  await invite('Brisbane');
  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  const [first] = inviteRequests();
  expect(inviteOnApi(codeIn(first))?.revoked).toBe(false);
  for (let times = 0; times < 2; times += 1) {
    apiRefusesNext(isPutInvite, {
      error: 'too-many-requests',
      retryAfterMs: 1_000,
    });
  }

  await pressInInvite('Try Again');
  await until(() => inviteRequests().length === 2, 'the second request');
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });
  await until(
    () => inviteLines().includes(WENT_WRONG),
    'the refusal to be shown',
  );

  expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  expect(inviteRequests()).toHaveLength(3);
  expect(await unsent()).toEqual([]);

  await tryAgain();

  expect(inviteRequests()).toHaveLength(4);
  expect(inviteRequests().map((request) => request.path)).toEqual(
    Array.from({ length: 4 }, () => first.path),
  );
  expect(partsOf(shownLink()!).code).toBe(codeIn(first));
  expect(openedCard(first, partsOf(shownLink()!).secret)).toContain('Brisbane');
});

test('[SHARING-105.1] sends the same code again when the API created the invite and the phone could not store it', async () => {
  await startAt(ALONE);
  afterTheAnswerTo(isPutInvite, failWrites);

  await invite('Brisbane');

  expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  expect(inviteRequests()).toHaveLength(1);
  expect(inviteOnApi(codeIn(inviteRequests()[0]))?.revoked).toBe(false);
  expect(await unsent()).toEqual([]);

  allowWrites();
  await tryAgain();

  const [first, second] = inviteRequests();
  expect(second.path).toBe(first.path);
  expect(partsOf(shownLink()!).code).toBe(codeIn(first));
  expect(openedCard(first, partsOf(shownLink()!).secret)).toContain('Brisbane');
  expect((await unsent()).map(({ content }) => content.id)).toEqual([
    codeIn(first),
  ]);
});

// An answer that does not come

test('[SHARING-111.1] gives up a registration that has had no answer for 60 seconds, and registers again on Try Again', async () => {
  await startAt(ALONE);
  const answer = keepAnswersBack(isRegistering);
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();
  await until(() => registrationsReceived().length === 1, 'the registration');

  await secondsPass(50);

  expect(inviteLines()).toEqual([CREATING]);

  await secondsPass(15);
  await until(() => !inviteLines().includes(CREATING), 'a result');

  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  expect(requestsReceived()).toEqual([]);
  expect(groupKeys()).toEqual([]);

  await answer();
  await tryAgain();

  expect(registrationsReceived()).toHaveLength(2);
  expect(shownLink()).toMatch(LINK);
});

test('[SHARING-111.1] does not use the answer about an invite that comes after it gave the request up, and sends the same code on Try Again', async () => {
  await startAt(ALONE);
  const answer = keepAnswersBack(isPutInvite);
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();
  await until(() => inviteRequests().length === 1, 'the request for an invite');

  await secondsPass(65);
  await until(() => !inviteLines().includes(CREATING), 'a result');

  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);

  await answer();
  await settle();

  expect(inviteLines()).toEqual([OFFLINE, 'Try Again']);
  expect(await unsent()).toEqual([]);

  await tryAgain();

  const [first, second] = inviteRequests();
  expect(inviteRequests()).toHaveLength(2);
  expect(second.path).toBe(first.path);
  expect(partsOf(shownLink()!).code).toBe(codeIn(first));
  expect((await unsent()).map(({ content }) => content.id)).toEqual([
    codeIn(first),
  ]);
});

test('[SHARING-111.1] gives up a revocation that has had no answer for 60 seconds, says to connect and keeps the invite', async () => {
  await startAt(ALONE);
  const link = await invited('Brisbane');
  const answer = keepAnswersBack(isRevoke);
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await until(
    () => requestsReceived().filter(isRevoke).length === 1,
    'the revocation',
  );

  await secondsPass(50);

  expect(alertsShown()).toHaveLength(1);

  await secondsPass(15);
  await until(() => alertsShown().length === 2, 'the alert');

  expect(alertsShown().at(-1)).toEqual([
    'Unable to Revoke Link',
    'Connect to the internet and try again.',
  ]);
  expect(shownLink()).toBe(link);
  expect(await unsent()).toHaveLength(1);
  await answer();
});

test('[SHARING-111.1] gives up a new card that has had no answer for 60 seconds, without a word, and sends the next one', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  const answer = keepAnswersBack(isPutInvite);
  await renameGroupTo('Brisbane', 'Brissie');
  await waitForCards(2);

  await secondsPass(65);
  // The first card still has no answer: the next one does not wait for it.
  await renameGroupTo('Brissie', 'Bris');
  await waitForCards(3);

  const [first, , third] = inviteRequests();
  expect(third.path).toBe(first.path);
  expect(lastCard(link).name).toBe('Bris');
  expect(alertsShown()).toEqual([]);
  await answer();
});

test('[SHARING-111.1] gives each request 60 seconds of its own: a registration and a group that each take 50 seconds end in a link', async () => {
  await startAt(ALONE);
  const registered = keepAnswersBack(isRegistering);
  const created = keepAnswersBack(isCreateGroup);
  await showMembers('Brisbane');
  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();
  await until(() => registrationsReceived().length === 1, 'the registration');

  await secondsPass(50);
  await registered();
  await until(
    () => requestsReceived().filter(isCreateGroup).length === 1,
    'the request for the group',
  );
  await secondsPass(50);

  expect(inviteLines()).toEqual([CREATING]);

  await created();
  await until(() => !inviteLines().includes(CREATING), 'a result');

  expect(shownLink()).toMatch(LINK);
  expect(registrationsReceived()).toHaveLength(1);
  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(1);
});

// Other answers

test('[SHARING-106.4] says the group cannot be shared from this phone when its ID is already a group of another phone', async () => {
  await startAt(ALONE);
  apiAnswersNext(isCreateGroup, 403, JSON.stringify({ error: 'not-a-member' }));

  await invite('Brisbane');

  expect(inviteLines()).toEqual([CANNOT_SHARE]);
  await leaveInvite('Brisbane');
  expect(await eventsOf(() => renameGroupTo('Brisbane', 'Brissie'))).toEqual(
    [],
  );
});

test('[SHARING-106.4] says the group cannot be shared from this phone, and sends nothing, when its authorization is lost', async () => {
  await startAt(TWO_GROUPS);
  await invitedAndLeft('Tokyo');
  const seed = secureStoreEntries().find(({ key }) =>
    key.includes(deviceId()),
  )!;
  removeSecureStoreEntry(seed.key);
  const sent = asked();

  await invite('Brisbane');

  expect(inviteLines()).toEqual([CANNOT_SHARE]);
  expect(asked()).toBe(sent);
});

test('[SHARING-106.4] says another member has an invite when the API has one this phone does not hold, then shows it once its event is applied', async () => {
  await startAt(ALONE);
  await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();
  const id = await groupId('Brisbane');
  inviteByAnotherPhone(id, CODE_B);
  const events = (await unsent()).length;

  await pressInvite();

  const explanation = inviteLines();
  expect(shownLink()).toBeUndefined();
  expect(await unsent()).toHaveLength(events);
  const cards = inviteRequests().length;

  await receive(id, inviteCreated());
  await tryAgain();

  expect(shownLink()).toBe(LINK_B);
  expect(inviteRequests()).toHaveLength(cards);
  expect(explanation).toEqual([INVITE_EXISTS, 'Try Again']);
});

test('[SHARING-106.4] takes a new code when the API says the one it sent names no invite', async () => {
  await startAt(ALONE);
  apiAnswersNext(isPutInvite, 404, JSON.stringify({ error: 'no-invite' }));

  const link = await invited('Brisbane');

  const [first, second] = inviteRequests().map(codeIn);
  expect(second).not.toBe(first);
  expect(partsOf(link).code).toBe(second);
  expect(await unsent()).toHaveLength(1);
});

test.each<[string, () => void]>([
  [
    'refuses the registration',
    () => apiRefusesNext('registration', { error: 'too-many-registrations' }),
  ],
  [
    'fails on the request for the invite',
    () => apiAnswersNext(isPutInvite, 500, 'Internal Server Error'),
  ],
  [
    'answers the request for the invite with something else',
    () => apiAnswersNext(isPutInvite, 200, '{}'),
  ],
  [
    'refuses a second code as well',
    () => {
      apiAnswersNext(isPutInvite, 404, JSON.stringify({ error: 'no-invite' }));
      apiAnswersNext(isPutInvite, 404, JSON.stringify({ error: 'no-invite' }));
    },
  ],
])(
  '[SHARING-106.4] says something went wrong, with Try Again, when the API %s',
  async (_case, tellTheApi) => {
    await startAt(ALONE);
    tellTheApi();

    await invite('Brisbane');

    expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
    expect(await unsent()).toEqual([]);

    await tryAgain();
    expect(shownLink()).toMatch(LINK);
  },
);

test('[SHARING-106.4] takes a 404 that gives no reason for an answer it cannot read, not for a used code', async () => {
  await startAt(ALONE);
  apiAnswersNext(isPutInvite, 404, '404 Not Found');

  await invite('Brisbane');

  expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  expect(inviteRequests()).toHaveLength(1);
});

test('[SHARING-106.4] says something went wrong when the API still refuses for too many requests after the wait', async () => {
  await startAt(ALONE);
  for (let times = 0; times < 2; times += 1) {
    apiRefusesNext(isCreateGroup, {
      error: 'too-many-requests',
      retryAfterMs: 1_000,
    });
  }
  await showMembers('Brisbane');

  await fireEvent.press(membersButton('Invite with Link'));
  await expectInviteOpen();
  await until(
    () => requestsReceived().filter(isCreateGroup).length === 1,
    'the first request',
  );
  await act(async () => {
    await jest.advanceTimersByTimeAsync(1_000);
  });
  await until(() => !inviteLines().includes(CREATING), 'a result');

  expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(2);
});

const TOO_MANY_GROUPS =
  'This phone can share up to 5 groups in 24 hours. Try again later.';

/** The phone's local data without its device ID, its mark of registration and its clock offset (SHARING-20.1). */
const localDataBesideIdentity = () =>
  Object.fromEntries(
    Object.entries(everything()).filter(
      ([table]) => table !== 'device_identity',
    ),
  );

/** Brisbane with Casey and Blake and the expense Dinner, which Taylor paid. */
async function brisbaneWithDinner() {
  await startAt(BRISBANE);
  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '100.01',
    date: '2026-10-30',
    category: 'Food & Dining',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });
}

test('[SHARING-106.4] says how many groups the phone can share in 24 hours, without Try Again, and keeps the group as it was', async () => {
  await brisbaneWithDinner();
  const id = await groupId('Brisbane');
  const before = localDataBesideIdentity();
  apiAnswersNext(
    isCreateGroup,
    429,
    JSON.stringify({ error: 'too-many-groups', retryAfterMs: 86_390_000 }),
  );

  await invite('Brisbane');

  expect(inviteLines()).toEqual([TOO_MANY_GROUPS]);
  expect(inviteButton('Try Again')).toBeUndefined();
  expect(shownLink()).toBeUndefined();
  // The app sent the registration and the request to create the group, and nothing else.
  expect(registrationsReceived()).toHaveLength(1);
  expect(requestsReceived()).toHaveLength(1);
  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(1);
  expect(groupOnApi(id)).toBe(false);
  // Brisbane is no shared ledger, and the phone has all it had.
  expect(localDataBesideIdentity()).toEqual(before);
  expect(groupKeys()).toEqual([]);
  expect(Object.keys(await members('Brisbane'))).toEqual(
    expect.arrayContaining(['Casey', 'Blake']),
  );
  expect((await expenseTitled('Dinner')).title).toBe('Dinner');
  await leaveInvite('Brisbane');
  expect(
    await eventsOf(() =>
      addGroupExpense({
        group: 'Brisbane',
        title: 'Taxi',
        amount: '20.00',
        date: '2026-10-30',
        category: 'Food & Dining',
        payer: 'Casey',
        sharers: ['Blake', 'Taylor (You)', 'Casey'],
      }),
    ),
  ).toEqual([]);
  expect((await expenseTitled('Taxi')).title).toBe('Taxi');
});

test('[SHARING-106.4] does not send the request again by itself after a refusal for too many groups', async () => {
  await startAt(ALONE);
  apiAnswersNext(
    isCreateGroup,
    429,
    JSON.stringify({ error: 'too-many-groups', retryAfterMs: 1_000 }),
  );

  await invite('Brisbane');
  expect(inviteLines()).toEqual([TOO_MANY_GROUPS]);
  await secondsPass(5);

  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(1);
  expect(inviteLines()).toEqual([TOO_MANY_GROUPS]);
});

test('[SHARING-106.4] asks for the same group again the next time Invite with Link is pressed, and shares it', async () => {
  await brisbaneWithDinner();
  const id = await groupId('Brisbane');
  apiAnswersNext(
    isCreateGroup,
    429,
    JSON.stringify({ error: 'too-many-groups', retryAfterMs: 86_390_000 }),
  );
  await invite('Brisbane');
  expect(inviteLines()).toEqual([TOO_MANY_GROUPS]);
  await closeInvite();

  await pressInvite();

  expect(shownLink()).toMatch(LINK);
  const [first, second] = requestsReceived().filter(isCreateGroup);
  expect(second?.path).toBe(first?.path);
  expect(first?.path).toBe(`/groups/${id}`);
  expect(registrationsReceived()).toHaveLength(1);
  expect(groupOnApi(id)).toBe(true);
  expect(Object.keys(await members('Brisbane'))).toEqual(
    expect.arrayContaining(['Casey', 'Blake']),
  );
  expect((await expenseTitled('Dinner')).title).toBe('Dinner');
});

test.each<[string, string]>([
  [
    'waits 0 milliseconds',
    JSON.stringify({ error: 'too-many-groups', retryAfterMs: 0 }),
  ],
  ['gives no wait', JSON.stringify({ error: 'too-many-groups' })],
])(
  '[SHARING-106.4] takes a refusal for too many groups that %s for an answer it cannot read',
  async (_case, body) => {
    await startAt(ALONE);
    apiAnswersNext(isCreateGroup, 429, body);

    await invite('Brisbane');

    expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  },
);

const NO_NEW_GROUPS = "New groups can't be shared right now. Try again later.";

test('[SHARING-106.4] says new groups cannot be shared right now when the API creates no new group, without Try Again, and keeps the group as it was', async () => {
  await brisbaneWithDinner();
  const id = await groupId('Brisbane');
  const before = localDataBesideIdentity();
  apiAnswersNext(
    isCreateGroup,
    507,
    JSON.stringify({ error: 'no-new-groups' }),
  );

  await invite('Brisbane');

  expect(inviteLines()).toEqual([NO_NEW_GROUPS]);
  expect(inviteButton('Try Again')).toBeUndefined();
  expect(shownLink()).toBeUndefined();
  expect(registrationsReceived()).toHaveLength(1);
  expect(requestsReceived()).toHaveLength(1);
  expect(groupOnApi(id)).toBe(false);
  expect(localDataBesideIdentity()).toEqual(before);
  expect(groupKeys()).toEqual([]);
  expect((await expenseTitled('Dinner')).title).toBe('Dinner');
  await leaveInvite('Brisbane');
  expect(
    await eventsOf(() =>
      addGroupExpense({
        group: 'Brisbane',
        title: 'Taxi',
        amount: '20.00',
        date: '2026-10-30',
        category: 'Food & Dining',
        payer: 'Casey',
        sharers: ['Blake', 'Taylor (You)', 'Casey'],
      }),
    ),
  ).toEqual([]);
  expect((await expenseTitled('Taxi')).title).toBe('Taxi');
});

test('[SHARING-106.4] does not send the request again by itself after a refusal to create a new group', async () => {
  await startAt(ALONE);
  apiAnswersNext(
    isCreateGroup,
    507,
    JSON.stringify({ error: 'no-new-groups' }),
  );

  await invite('Brisbane');
  expect(inviteLines()).toEqual([NO_NEW_GROUPS]);
  await secondsPass(5);

  expect(requestsReceived().filter(isCreateGroup)).toHaveLength(1);
  expect(inviteLines()).toEqual([NO_NEW_GROUPS]);
});

test('[SHARING-106.4] asks for the same group again after a refusal to create a new group, the next time Invite with Link is pressed', async () => {
  await brisbaneWithDinner();
  const id = await groupId('Brisbane');
  apiAnswersNext(
    isCreateGroup,
    507,
    JSON.stringify({ error: 'no-new-groups' }),
  );
  await invite('Brisbane');
  expect(inviteLines()).toEqual([NO_NEW_GROUPS]);
  await closeInvite();

  await pressInvite();

  expect(shownLink()).toMatch(LINK);
  const [first, second] = requestsReceived().filter(isCreateGroup);
  expect(second?.path).toBe(first?.path);
  expect(first?.path).toBe(`/groups/${id}`);
  expect(groupOnApi(id)).toBe(true);
});

test.each<[string, number, string]>([
  [
    'carries a wait',
    507,
    JSON.stringify({ error: 'no-new-groups', retryAfterMs: 1_000 }),
  ],
  ['has no body', 507, ''],
  ['comes as 503', 503, JSON.stringify({ error: 'no-new-groups' })],
])(
  '[SHARING-106.4] takes a refusal to create a new group that %s for an answer it cannot read',
  async (_case, status, body) => {
    await startAt(ALONE);
    apiAnswersNext(isCreateGroup, status, body);

    await invite('Brisbane');

    expect(inviteLines()).toEqual([WENT_WRONG, 'Try Again']);
  },
);

// Limits

const names = (count: number) =>
  Array.from({ length: count }, (_, index) => `Member ${index + 1}`);

test('[SHARING-107.1] does not make a group of 21 members a shared ledger, and does once it has 20', async () => {
  await startAt({ Brisbane: names(20) });

  await invite('Brisbane');

  expect(inviteLines()).toEqual([TOO_MANY_MEMBERS]);
  expect(fetchCalls()).toBe(0);
  await closeInvite();
  expect(await unsent()).toEqual([]);

  await removeMember('Member 20');
  await pressInvite();

  const link = shownLink()!;
  expect(link).toMatch(LINK);
  expect(lastCard(link).members).toHaveLength(20);
});

/** A group name that makes the card of a group with only Taylor exactly `size` bytes. */
function nameForCardOf(size: number) {
  const fixed = JSON.stringify({
    name: '',
    members: [
      {
        id: '00000000-0000-4000-8000-000000000000',
        name: 'Taylor',
        hasDevice: true,
      },
    ],
  }).length;
  return 'b'.repeat(size - 41 - fixed);
}

test('[SHARING-108.1] invites to a group whose card is exactly 65,536 bytes', async () => {
  const name = nameForCardOf(65_536);
  await startAt({ [name]: [] });

  const link = await invited(name);

  expect(sentCard(inviteRequests()[0]).card).toHaveLength(65_536);
  expect(lastCard(link).name).toBe(name);
});

test('[SHARING-108.1] sends nothing and says the names are too long when the card would be a byte larger', async () => {
  const name = nameForCardOf(65_537);
  await startAt({ [name]: [] });

  await invite(name);

  expect(inviteLines()).toEqual([NAMES_TOO_LONG]);
  expect(fetchCalls()).toBe(0);
  expect(await unsent()).toEqual([]);
});

test('[SHARING-108.1] still shows the invite it has when the names have grown past what a card holds', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  const group = 'g'.repeat(40_000);
  await renameGroupTo('Brisbane', group);
  await waitForCards(2);
  await showMembers(group);
  await renameYouTo('m'.repeat(40_000), 'Taylor');
  const sent = asked();

  await pressInvite();

  expect(shownLink()).toBe(link);
  expect(inviteLines()).not.toContain(NAMES_TOO_LONG);
  expect(asked()).toBe(sent);
});

// Keeping the card up to date

test('[SHARING-109.3] sends a new card for the same invite when the group is renamed, without a word', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');

  await renameGroupTo('Brisbane', 'Brissie');
  await waitForCards(2);

  const [first, second] = inviteRequests();
  expect(second.path).toBe(first.path);
  expect(lastCard(link).name).toBe('Brissie');
  expect(sentCard(second).card.slice(1, 25)).not.toEqual(
    sentCard(first).card.slice(1, 25),
  );
  expect(alertsShown()).toEqual([]);
});

test('[SHARING-109.3] sends a new card when a member is added, renamed or removed', async () => {
  await startAt(BRISBANE);
  const link = await invited('Brisbane');
  await closeInvite();

  await addMember('Dana');
  await waitForCards(2);
  await renameMember('Casey', 'Casey Lee');
  await waitForCards(3);
  await removeMember('Blake');
  await waitForCards(4);

  expect(lastCard(link).members.map(({ name }) => name)).toEqual([
    'Taylor',
    'Casey Lee',
    'Dana',
  ]);
});

test("[SHARING-109.3] sends a new card when another phone's event adds a member", async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  const evan = 'c0000000-0000-4000-8000-000000000001';

  await receive(
    await groupId('Brisbane'),
    created('member', evan, at(T + 1_000), { name: 'Evan', removed: false }),
  );
  await waitForCards(2);

  expect(lastCard(link).members.at(-1)).toEqual({
    id: evan,
    name: 'Evan',
    hasDevice: false,
  });
});

test('[SHARING-109.3] sends the card of a change made with no network the next time the invite is prepared', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  goOffline();
  await renameGroupTo('Brisbane', 'Bris');
  expect(alertsShown()).toEqual([]);
  expect(inviteRequests()).toHaveLength(1);

  goOnline();
  expect(await invited('Bris')).toBe(link);
  await waitForCards(2);

  expect(lastCard(link).name).toBe('Bris');
});

test('[SHARING-109.3] sends the same card once more when a phone leaves whose member has another, and keeps the invite the API still has', async () => {
  await startAt(BRISBANE);
  const ids = await members('Brisbane');
  const link = await invitedAndLeft('Brisbane');
  const id = await groupId('Brisbane');
  const phoneB = 'c0000000-0000-4000-8000-0000000000b0';
  const phoneC = 'c0000000-0000-4000-8000-0000000000c0';
  const casey = {
    memberId: ids.Casey,
    userId: 'c0000000-0000-4000-8000-0000000000ca',
    boxKey: 'bc908a559c76aef30842db38b5e1844f63847c087cf94b793fe477da10d44e75',
  };
  for (const [counter, phone] of [phoneB, phoneC].entries())
    await receive(
      id,
      created('device' as never, phone, at(T - 3_000, counter), {
        member: casey,
      }),
    );
  await waitForCards(2);
  const before = openedCard(inviteRequests()[1], partsOf(link).secret);

  // Stamped before the invite, so SHARING-284.1 leaves the invite alone.
  await receive(
    id,
    changed(
      'device' as never,
      phoneC,
      at(T - 1_000),
      { member: null },
      { member: at(T - 3_000, 1) },
    ),
  );
  await waitForCards(3);

  expect(codeIn(inviteRequests()[2])).toBe(partsOf(link).code);
  expect(openedCard(inviteRequests()[2], partsOf(link).secret)).toBe(before);
  expect(lastCard(link).members[1]).toMatchObject({ hasDevice: true });
  const food = await categoryOf('Brisbane', 'Food & Dining');
  await receive(
    id,
    created('expense', 'e0000000-0000-4000-8000-0000000000e1', at(T - 500), {
      title: 'Dinner',
      date: '2026-10-30',
      note: null,
      category: { id: food.id, name: food.name, color: food.color },
      money: {
        amountMinor: 10_001,
        currency: 'USD',
        payments: [{ participant: ids.Casey, amountMinor: 10_001 }],
        shares: [{ participant: ids.Casey, amountMinor: 10_001 }],
      },
      trashed: false,
    }),
  );
  for (let turn = 0; turn < 20; turn += 1) await settle();
  expect(await expenseTitled('Dinner')).toMatchObject({ amountMinor: 10_001 });
  expect(inviteRequests()).toHaveLength(3);
  expect((await unsent()).map(({ content }) => content.type)).toEqual([
    'invite',
  ]);
  expect(alertsShown()).toEqual([]);
  expect(await invited('Brisbane')).toBe(link);
});

test('[SHARING-109.3] sends no card when neither the name nor the members changed', async () => {
  await startAt(BRISBANE);
  await invitedAndLeft('Brisbane');
  const sent = asked();

  await addGroupExpense({
    group: 'Brisbane',
    title: 'Dinner',
    amount: '100.01',
    date: '2026-10-30',
    category: 'Food & Dining',
    payer: 'Casey',
    sharers: ['Blake', 'Taylor (You)', 'Casey'],
  });
  await invite('Brisbane');
  await closeInvite();
  await pressInvite();

  expect(asked()).toBe(sent);
});

test('[SHARING-109.3] sends no card for a group whose invite was revoked, or has expired', async () => {
  await startAt(TWO_GROUPS);
  await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();
  await leaveMembers('Brisbane');
  await invitedAndLeft('Tokyo');
  setClock(T + WEEK);
  const sent = asked();

  await renameGroupTo('Brisbane', 'Brissie');
  await renameGroupTo('Tokyo', 'Kyoto');

  expect((await unsent()).map(({ content }) => content.type).slice(-2)).toEqual(
    ['group', 'group'],
  );
  expect(asked()).toBe(sent);
});

test('[SHARING-505.1] deletes the invite without a word when the API says that there is no such invite: Invite closes, and the next one has a new code', async () => {
  await startAt(ALONE);
  const { code } = partsOf(await invited('Brisbane'));
  const id = await groupId('Brisbane');
  // The API revoked it as a phone left the group (SHARING-500.1).
  revokedByAnotherPhone(code);

  await receive(id, changed('group', id, at(T + 1_000), { name: 'Brissie' }));

  await expectInviteClosed();
  expect(isOpen('Members')).toBe(true);
  expect(alertsShown()).toEqual([]);
  expect((await unsent()).map(({ content }) => content)).toEqual([
    expect.objectContaining({ type: 'invite', id: code }),
    {
      version: 1,
      stamp: expect.anything(),
      type: 'invite',
      id: code,
      deleted: true,
    },
  ]);
  await pressInvite();
  const { code: next } = partsOf(shownLink()!);
  expect(next).not.toBe(code);
  expect(inviteRequests().map(codeIn)).toEqual([code, code, next]);
});

test('[SHARING-505.1] [SHARING-109.3] deletes the invite, which it shows at first, when the card that got no answer goes out as Invite opens and there is no such invite', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  goOffline();
  await renameGroupTo('Brisbane', 'Bris');
  revokedByAnotherPhone(partsOf(link).code);
  goOnline();
  const release = keepAnswersBack(isPutInvite);

  await showMembers('Bris');
  await pressInvite();
  expect(shownLink()).toBe(link);
  await release();

  await expectInviteClosed();
  expect(alertsShown()).toEqual([]);
  await pressInvite();
  expect(partsOf(shownLink()!).code).not.toBe(partsOf(link).code);
});

test('[SHARING-505.1] deletes only the invite whose card was refused when another phone’s invite arrives before that answer', async () => {
  await startAt(ALONE);
  const { code } = partsOf(await invitedAndLeft('Brisbane'));
  const id = await groupId('Brisbane');
  revokedByAnotherPhone(code);
  inviteByAnotherPhone(id, CODE_B);
  const release = keepAnswersBack(isPutInvite);
  await renameGroupTo('Brisbane', 'Brissie');
  await waitForCards(2);

  await receive(
    id,
    created('invite', CODE_B, at(T + 1_000), {
      link: { secret: SECRET_B, expiresAtMs: T + WEEK + 1_000 },
    }),
  );
  await release();
  for (let turn = 0; turn < 20; turn += 1) await settle();

  const deletions = (await unsent())
    .map(({ content }) => content)
    .filter((content) => 'deleted' in content);
  expect(deletions.map(({ id: gone }) => gone)).toEqual([code]);
  expect(alertsShown()).toEqual([]);
  expect(await invited('Brissie')).toBe(LINK_B);
});

test('[SHARING-505.1] writes nothing when another phone’s revocation of the invite arrives before the answer that says there is no such invite', async () => {
  await startAt(ALONE);
  const { code } = partsOf(await invitedAndLeft('Brisbane'));
  const id = await groupId('Brisbane');
  revokedByAnotherPhone(code);
  const release = keepAnswersBack(isPutInvite);
  await renameGroupTo('Brisbane', 'Brissie');
  await waitForCards(2);

  await receive(id, inviteRevoked(code));
  await release();
  for (let turn = 0; turn < 20; turn += 1) await settle();

  expect(
    (await unsent()).filter(({ content }) => 'deleted' in content),
  ).toEqual([]);
  expect(alertsShown()).toEqual([]);
  expect(partsOf(await invited('Brissie')).code).not.toBe(code);
});

test.each([
  { how: 'answers the new card with 500', status: 500, body: '{}' },
  {
    how: 'refuses the new card, as from a phone that is no member',
    status: 403,
    body: JSON.stringify({ error: 'not-a-member' }),
  },
])(
  '[SHARING-109.3] says nothing and keeps the invite when the API $how, and sends the card of the next change',
  async ({ status, body }) => {
    await startAt(ALONE);
    const link = await invitedAndLeft('Brisbane');
    apiAnswersNext(isPutInvite, status, body);

    await renameGroupTo('Brisbane', 'Brissie');
    await waitForCards(2);
    await renameGroupTo('Brissie', 'Bris');
    await waitForCards(3);

    expect(alertsShown()).toEqual([]);
    expect((await unsent()).map(({ content }) => content.type)).toEqual([
      'invite',
      'group',
      'group',
    ]);
    expect(inviteRequests().map(codeIn)).toEqual(
      Array(3).fill(partsOf(link).code),
    );
    expect(lastCard(link).name).toBe('Bris');
    expect(await invited('Bris')).toBe(link);
  },
);

test('[SHARING-109.3] sends no card that would be past the limit, and sends one again once it fits', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  const group = 'g'.repeat(40_000);
  const member = 'm'.repeat(40_000);
  await renameGroupTo('Brisbane', group);
  await waitForCards(2);
  await showMembers(group);

  await renameYouTo(member, 'Taylor');
  for (let turn = 0; turn < 20; turn += 1) await settle();

  expect(inviteRequests()).toHaveLength(2);
  expect(alertsShown()).toEqual([]);

  await renameYouTo('Tay', member);
  await waitForCards(3);

  expect(lastCard(link)).toMatchObject({
    name: group,
    members: [{ name: 'Tay', hasDevice: true }],
  });
});

// Invites from other phones

test('[SYNC-81.1] stores an invite another phone created: Invite encodes its link without asking the API, also after a restart', async () => {
  let app = await startAt(ALONE);
  await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();
  const id = await groupId('Brisbane');
  const cards = inviteRequests().length;

  await receive(id, inviteCreated());
  await pressInvite();

  expect(shownLink()).toBe(LINK_B);
  expect(inviteLines()).toContain('Expires Nov 25, 2026');
  expect(inviteRequests()).toHaveLength(cards);

  await leaveInvite('Brisbane');
  app = await restart(app);
  setClock(T);
  expect(app).toBeDefined();
  expect(await invited('Brisbane')).toBe(LINK_B);
});

test('[SYNC-81.1] forgets an invite another phone revoked: the next Invite with Link creates a new one', async () => {
  await startAt(ALONE);
  const old = await invitedAndLeft('Brisbane');
  const { code } = partsOf(old);

  revokedByAnotherPhone(code);
  await receive(await groupId('Brisbane'), inviteRevoked(code));
  const link = await invited('Brisbane');

  expect(partsOf(link).code).not.toBe(code);
  expect(inviteRequests().map(codeIn)).toEqual([code, partsOf(link).code]);
});

test('[SYNC-81.1] closes Invite when the invite it shows is revoked by another phone', async () => {
  await startAt(ALONE);
  const { code } = partsOf(await invited('Brisbane'));
  const sent = asked();

  await receive(await groupId('Brisbane'), inviteRevoked(code));

  await expectInviteClosed();
  expect(isOpen('Members')).toBe(true);
  expect(asked()).toBe(sent);
});

test('[SYNC-81.1] changes nothing when an invite event arrives twice, or is one this phone wrote', async () => {
  await startAt(ALONE);
  const link = await invitedAndLeft('Brisbane');
  const id = await groupId('Brisbane');
  const [own] = await unsent();
  const sent = asked();

  await receive(id, own.content, own.content);

  expect(await invited('Brisbane')).toBe(link);
  expect(await unsent()).toEqual([own]);
  expect(asked()).toBe(sent);
});

test("[SYNC-81.1] leaves another shared ledger's invite alone when an event names its code, and stores nothing of it", async () => {
  await startAt(TWO_GROUPS);
  const tokyos = await invitedAndLeft('Tokyo');
  await invited('Brisbane');
  await pressInInvite('Revoke Link');
  await pressAlertButton('Revoke');
  await expectInviteClosed();
  await leaveMembers('Brisbane');
  const { code } = partsOf(tokyos);
  const brisbane = await groupId('Brisbane');
  const cards = inviteRequests().length;

  // Tokyo's code with another secret, expiring later than Tokyo's own invite.
  await receive(brisbane, inviteCreated(code, T + WEEK + 60_000));

  // Brisbane did not take it for an invite of its own: it makes a new one.
  const link = await invitedAndLeft('Brisbane');
  expect(partsOf(link).code).not.toBe(code);
  expect(inviteRequests()).toHaveLength(cards + 1);
  expect(await invitedAndLeft('Tokyo')).toBe(tokyos);

  await receive(brisbane, inviteRevoked(code));

  expect(await invitedAndLeft('Tokyo')).toBe(tokyos);
  expect(await invitedAndLeft('Brisbane')).toBe(link);
  expect(inviteRequests()).toHaveLength(cards + 1);
});
