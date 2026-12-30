import { fireEvent, waitFor, within } from '@testing-library/react-native';
import { androidInvite, inviteCodes } from './sharing-invite-app';
import { BRISBANE_LINK } from './sharing-join-app';
import {
  alertsShown,
  expectMembers,
  membersButton,
  menuAfterPressing,
  tapMember,
  screenOf,
} from './group-details-app';
import { mistakes, received, removeWorld, resetWorld } from './sharing-app';
import {
  APPROVE,
  CANCEL,
  D,
  DECLINE,
  requestHash,
  requestsOn,
  MAY_SEE,
  NEW_MEMBER,
  approvals,
  asks,
  rejections,
  startDecisionApi,
  startWithInvite,
  syncs,
} from './sharing-decision-app';
import { androidLook, headingsDrawn, inLook } from './heading-look';
import { YOU, eachTestGetsAPhone, showMembers } from './sync-app';
import { startEventApi } from './sync-screens-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sharing-decision.test.tsx does on
// iOS: Brisbane is a shared ledger with an invite, and Dana has asked to join. It checks
// the menu of a request, which Android shows as a dialog.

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

jest.mock('../../src/sharing/api-address', () => ({
  apiUrl: () =>
    jest
      .requireActual<typeof import('./sync-screens-app')>('./sync-screens-app')
      .builtApiUrl(),
}));

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAPhone('sharing-decision-android-');

beforeEach(() => {
  resetWorld();
  startEventApi();
  startDecisionApi();
});

afterEach(async () => {
  const wrong = mistakes();
  await removeWorld();
  expect(wrong).toEqual([]);
});

const DANA_ROW = `Dana, ${NEW_MEMBER}`;

async function inMembersWithDana() {
  const { brisbane } = await startWithInvite();
  await asks();
  await syncs();
  await showMembers('Brisbane');
  await expectMembers([DANA_ROW, YOU, 'Casey', 'Blake', 'Add Member']);
  return brisbane;
}

test("[GROUPS-132.2] opens a dialog titled with the applicant's name on Android, with Approve, Decline and Cancel", async () => {
  await inMembersWithDana();

  const menu = await tapMember(DANA_ROW);

  expect(menu).toMatchObject({
    title: 'Dana',
    message: MAY_SEE,
    items: [APPROVE, DECLINE, CANCEL],
    cancel: CANCEL,
    cancelable: true,
  });
  // The dialog is an alert, and so was the menu that opened Members.
  expect(alertsShown().at(-1)).toEqual(['Dana', MAY_SEE]);
});

test('[GROUPS-132.2] does nothing when the dialog is closed with Back or a tap outside it on Android', async () => {
  await inMembersWithDana();

  const menu = await tapMember(DANA_ROW);
  await menu!.dismiss();

  expect(approvals()).toEqual([]);
  expect(rejections()).toEqual([]);
  expect(await tapMember(DANA_ROW)).toBeDefined();
});

test('[SHARING-432.1] [SHARING-433.1] Android Back dismisses just the request dialog, Decline removes just that request from Invite', async () => {
  const brisbane = await inMembersWithDana();
  const shown = requestHash(brisbane);
  const from = received().length;
  await fireEvent.press(membersButton('Invite with Link'));
  const link = () => inviteCodes(androidInvite()!).map(({ value }) => value);
  await waitFor(() => expect(link()).toEqual([BRISBANE_LINK]));
  const rows = () =>
    within(androidInvite()!).queryAllByRole('button', { name: DANA_ROW });
  expect(rows().length).toBe(1);
  const menu = await menuAfterPressing(rows()[0]);
  expect(menu).toMatchObject({
    title: 'Dana',
    message: MAY_SEE,
    items: [APPROVE, DECLINE, CANCEL],
    cancel: CANCEL,
    cancelable: true,
  });
  await menu!.dismiss();
  expect(rejections(from)).toEqual([]);
  expect(link()).toEqual([BRISBANE_LINK]);
  expect(rows().length).toBe(1);
  const again = await menuAfterPressing(rows()[0]);
  await again!.choose(DECLINE);
  await waitFor(() => expect(rows().length).toBe(0));
  expect(within(androidInvite()!).queryByText('Requests')).toBeNull();
  expect(rejections(from).map(({ path }) => path)).toEqual([
    `/groups/${brisbane}/requests/${D}?request=${shown}`,
  ]);
  expect(approvals(from)).toEqual([]);
  expect(requestsOn(brisbane)).toEqual([]);
  expect(link()).toEqual([BRISBANE_LINK]);
});

test('[SHELL-160.1] [SHELL-162.1] draws Requests and Notifications on Members, and Requests on Invite, as section headings', async () => {
  const look = await androidLook();
  await inMembersWithDana();
  const onMembers = headingsDrawn(
    screenOf('Members'),
    ['Requests', 'Notifications'],
    look,
  );

  await fireEvent.press(membersButton('Invite with Link'));
  await waitFor(() => expect(androidInvite()).toBeDefined());
  await waitFor(() => expect(inviteCodes(androidInvite()!)).toHaveLength(1));

  expect({
    onMembers,
    onInvite: headingsDrawn(androidInvite()!, ['Requests'], look),
  }).toEqual({
    onMembers: inLook(['Requests', 'Notifications'], look),
    onInvite: inLook(['Requests'], look),
  });
});
