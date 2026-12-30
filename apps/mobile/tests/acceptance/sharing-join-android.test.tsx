import { StyleSheet } from 'react-native';
import { screen, waitFor, within } from '@testing-library/react-native';
import {
  barAction,
  barTitled,
  expectOpen,
  pressOnBar,
  screenOf,
} from './group-details-app';
import {
  androidLook,
  headingNames,
  headingsDrawn,
  inLook,
  textsDrawn,
  themeColors,
} from './heading-look';
import { inTreeOrder, setAppLanguage } from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { received } from './sharing-app';
import {
  keepAnswersBack,
  revokedByAnotherPhone,
  until,
} from './sharing-invite-app';
import { receiveLink } from './sharing-invite-link-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { iconNames, touchSize } from './shell-actions-app';
import {
  ALREADY_JOINED,
  APPROVAL,
  BRISBANE_LINK,
  CODE_A,
  JOIN_AS,
  LOADING,
  NAME,
  NEW_MEMBER,
  SEND,
  SENDING,
  TITLE,
  WAITING,
  brisbaneInvites,
  chosen,
  eachTestGetsAJoiningPhone,
  hasNameField,
  isRead,
  isSending,
  joinButton,
  joinContent,
  joinHeader,
  joinLines,
  joinSettles,
  nameField,
  openLink,
  openRequest,
  pressInJoin,
  reads,
  send,
  sendings,
  startAs,
  typeName,
  waitingLines,
} from './sharing-join-app';
import {
  APPROVED,
  DECLINED,
  FINISH_FAILED,
  INVALID,
  closeJoin,
  comesBack,
  memberApproves,
  memberRejects,
  readBesidesTheLines,
  symbolsShown,
} from './sharing-outcome-app';
import { tapTab } from './shell-tabs-app';

// Runs on Android only (apps/mobile/jest.config.cjs), as sharing-join.test.tsx does on
// iOS: Dana's phone, with Brisbane's invite on the API behind `fetch`. It checks what
// Android draws differently in Join Group's form.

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

// Material Symbols drawn as images come from the symbol font on the phone. Here
// each image is named after its symbol instead, as in the tab bar's tests.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

eachTestGetsAJoiningPhone('sharing-join-android-');

test('[SHARING-125.4] marks the picked row with the Material check symbol on Android, and only that row', async () => {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  const marks = () =>
    [NEW_MEMBER, 'Casey', 'Blake'].map((row) =>
      iconNames(joinButton(row)!, 'android'),
    );

  expect(chosen()).toEqual([NEW_MEMBER]);
  expect(marks()).toEqual([['check'], [], []]);

  await pressInJoin('Casey');

  expect(chosen()).toEqual(['Casey']);
  expect(marks()).toEqual([[], ['check'], []]);
});

test('[SHARING-434.1] welcomes the recipient below the group name on Android', async () => {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);

  const welcome = 'Welcome! Ask to join this group to track expenses together.';
  expect(joinLines().slice(0, 3)).toEqual(['Brisbane', welcome, 'Join as']);
});

test('[SHARING-434.1] [SHELL-79.2] welcomes the recipient in Traditional Chinese after returning to the form on Android', async () => {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  await goesToBackground();
  setAppLanguage('zh-Hant');
  await comesToForeground();
  await expectOpen('加入群組');
  const form = within(screenOf('加入群組'));
  const name = form.getByDisplayValue('Dana');
  const greeting = form.queryAllByText('歡迎！申請加入群組，一起記錄支出吧。');
  expect(greeting).toHaveLength(1);
  expect(inTreeOrder(form.getByText('Brisbane'), greeting[0], name)).toBe(true);
  expect(
    form.queryByText(
      'Welcome! Ask to join this group to track expenses together.',
    ),
  ).toBeNull();
});

const FORM = [
  'Brisbane',
  'Welcome! Ask to join this group to track expenses together.',
  JOIN_AS,
  NEW_MEMBER,
  NAME,
  'Taylor',
  ALREADY_JOINED,
  'Casey',
  'Blake',
  APPROVAL,
];

test('[SHARING-125.4] [SHARING-535.1] has the name row under New Member while it is picked on Android, and what happens next below the members', async () => {
  brisbaneInvites();
  await startAs();

  await openLink(BRISBANE_LINK);

  expect(joinLines()).toEqual(FORM);
  expect(
    inTreeOrder(joinButton(NEW_MEMBER)!, nameField(), joinButton('Casey')!),
  ).toBe(true);
  await typeName('Dana K.');

  await pressInJoin('Casey');

  expect(joinLines()).toEqual(FORM.filter((line) => line !== NAME));
  expect(hasNameField()).toBe(false);

  await pressInJoin(NEW_MEMBER);

  expect(joinLines()).toEqual(FORM);
  expect(nameField().props.value).toBe('Dana K.');
});

test('[SHARING-125.4] [SHELL-160.2] [SHELL-162.1] draws Join as as a section heading on Android', async () => {
  const heading = await androidLook();
  brisbaneInvites();
  await startAs();

  await openLink(BRISBANE_LINK);

  expect(headingsDrawn(screenOf(TITLE), [JOIN_AS], heading)).toEqual(
    inLook([JOIN_AS], heading),
  );
});

/** Join Group's send button, which a screen reader calls Send Request. */
const sendInHeader = (title = TITLE, name = SEND) =>
  within(barTitled(title)!).getByRole('button', { name });

/** How opaque `view` is drawn, through every view out to its screen. */
function opacityOf(view: ReturnType<typeof sendInHeader>) {
  let opacity = 1;
  for (let outer: typeof view | null = view; outer; outer = outer.parent)
    opacity *= Number(StyleSheet.flatten(outer.props.style)?.opacity ?? 1);
  return opacity;
}

test('[SHARING-536.1] has the word Send at the right of the header on Android, in the accent color and large enough to touch, which a screen reader calls Send Request', async () => {
  const { accent, text } = await themeColors();
  brisbaneInvites();
  await startAs();

  await openLink(BRISBANE_LINK);

  expect(joinHeader()).toEqual(['Close', SEND]);
  const title = within(barTitled(TITLE)!).getByText(TITLE);
  expect(inTreeOrder(title, sendInHeader())).toBe(true);
  expect(linesIn(sendInHeader())).toEqual(['Send']);
  expect(iconNames(sendInHeader(), 'android')).toEqual([]);
  expect(textsDrawn(sendInHeader(), 'Send', { accent, text })).toMatchObject([
    { words: 'Send', color: 'accent' },
  ]);
  const { width, height } = touchSize(sendInHeader());
  expect({ wide: width >= 48, tall: height >= 48 }).toEqual({
    wide: true,
    tall: true,
  });
  expect(joinButton(SEND)).toBeUndefined();
  expect(joinLines()).not.toContain('Send');
});

test('[SHARING-536.1] [SHARING-127.2] keeps the word in the header on Android, faded, while it cannot be pressed', async () => {
  brisbaneInvites();
  await startAs(null);
  await openLink(BRISBANE_LINK);

  expect(joinHeader()).toEqual(['Close', SEND]);
  expect(barAction(TITLE, SEND).disabled).toBe(true);
  expect(opacityOf(within(sendInHeader()).getByText('Send'))).toBeCloseTo(0.38);
  await pressOnBar(TITLE, SEND);
  expect(received()).toHaveLength(1);

  await typeName('Dana');

  expect(barAction(TITLE, SEND).disabled).toBe(false);
  expect(opacityOf(within(sendInHeader()).getByText('Send'))).toBe(1);
});

test('[SHARING-536.1] has only Close in the header on Android while the invite loads, while the request is sent and while it waits', async () => {
  brisbaneInvites();
  await startAs();
  const card = keepAnswersBack(isRead);
  await receiveLink(BRISBANE_LINK);
  await until(() => reads().length === 1, 'the read');
  expect(joinLines()).toEqual([LOADING]);
  expect(joinHeader()).toEqual(['Close']);

  await card();
  await joinSettles();
  expect(joinHeader()).toEqual(['Close', SEND]);

  const answer = keepAnswersBack(isSending);
  await pressInJoin(SEND);
  await until(() => sendings().length === 1, 'the request');
  expect(joinLines()).toEqual([SENDING]);
  expect(joinHeader()).toEqual(['Close']);

  await answer();
  await joinSettles();
  expect(joinLines()[0]).toBe(WAITING);
  expect(joinHeader()).toEqual(['Close']);
});

test('[SHARING-536.1] [SHELL-79.2] draws 送出 in the header on Android in Traditional Chinese, which a screen reader calls 送出申請', async () => {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  await goesToBackground();
  setAppLanguage('zh-Hant');
  await comesToForeground();
  await expectOpen('加入群組');

  expect(joinHeader('加入群組')).toEqual(['關閉', '送出申請']);
  expect(linesIn(sendInHeader('加入群組', '送出申請'))).toEqual(['送出']);
  expect(screen.queryByText('Send')).toBeNull();
});

/** Dana's phone has sent its request for Brisbane, and Join Group is closed. */
async function waits() {
  brisbaneInvites();
  await startAs();
  await openLink(BRISBANE_LINK);
  await send();
  await closeJoin();
}

test.each<[string, string, string[], () => unknown]>([
  [
    'waits for approval',
    'hourglass',
    waitingLines('Brisbane'),
    () => undefined,
  ],
  [
    'is approved and has not finished',
    'check_circle',
    [APPROVED, FINISH_FAILED, 'Try Again'],
    () => memberApproves({ snapshot: false }),
  ],
  ['is declined', 'cancel', DECLINED, () => memberRejects()],
  [
    'has an invite that is no longer valid',
    'cancel',
    INVALID,
    () => revokedByAnotherPhone(CODE_A),
  ],
])(
  '[SHARING-537.1] shows on Android, when the request %s, its symbol, the title as a heading and the sentence, the symbol and the sentence in the secondary text color',
  async (_state, symbol, lines, answer) => {
    const { text, textMuted } = await themeColors();
    await waits();
    answer();
    await comesBack();
    await tapTab('Groups');

    await openRequest('Brisbane');

    const [title, sentence, button] = lines;
    // The words of a Material button are no text of React Native's, so no line here.
    await waitFor(() =>
      expect(joinLines().filter((line) => line !== button)).toEqual([
        title,
        sentence,
      ]),
    );
    expect(joinButton(button)).toBeOnTheScreen();
    const [shown, ...others] = symbolsShown('android', textMuted);
    expect(others).toEqual([]);
    expect(shown).toMatchObject({ name: symbol, isSecondary: true });
    expect(
      inTreeOrder(shown.view, within(screenOf(TITLE)).getByText(title)),
    ).toBe(true);
    expect(headingNames(joinContent()[0])).toEqual([title]);
    expect(
      textsDrawn(screenOf(TITLE), sentence, { text, secondary: textMuted }),
    ).toMatchObject([{ words: sentence, color: 'secondary' }]);
    expect(readBesidesTheLines()).toEqual([]);
  },
);
