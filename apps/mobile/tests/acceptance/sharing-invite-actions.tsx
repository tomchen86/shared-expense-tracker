import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ActionSheetIOS, PlatformColor, Share, StyleSheet } from 'react-native';
import { fireEvent, within } from '@testing-library/react-native';
import {
  alertsShown,
  barItemsOn,
  lastAlertButtons,
  membersButton,
  pressAlertButton,
} from './group-details-app';
import { inTreeOrder, setAppLanguage } from './ledger-expense-app';
import { inOneRow, linesIn } from './ledger-expense-list-app';
import { API, T, goOffline, goOnline } from './sharing-app';
import {
  CREATING,
  INVITE_EXISTS,
  OFFLINE,
  EXPLANATION,
  WEEK,
  WENT_WRONG,
  codeIn,
  holdTheApi,
  inviteRequests,
  inviteBar,
  inviteByAnotherPhone,
  swipeInviteDown,
  inviteCodes,
  secondsPass,
  shared,
  startAt,
  tap,
  until,
} from './sharing-invite-app';
import { CODE_A, CODE_B, S, S2, TOKYO_LINK } from './sharing-join-app';
import { comesToForeground, goesToBackground } from './sharing-refresh-app';
import { iconNames } from './shell-actions-app';
import { settle } from './shell-appearance-app';
import { componentsIn, nativeViews } from './shell-tabs-app';
import {
  at,
  changed,
  created,
  groupId,
  receive,
  share,
  showMembers,
  unsent,
} from './sync-app';

type View = ReturnType<typeof nativeViews>[number];
const app = JSON.parse(readFileSync(join(__dirname, '../../app.json'), 'utf8'))
  .expo as { name: string; locales: Record<string, string> };
const appName = app.name;
const ENLARGE = 'Enlarge invite QR code';
const SHRINK = 'Shrink invite QR code';
const MENU = 'Invite actions';
const ACTIONS = ['Copy Link', 'Save Image', 'Share'];
const ZH_MENU = '邀請操作';
const ZH_ACTIONS = ['複製連結', '儲存影像', '分享'];
const denied = 'Allow access to add photos to save the QR code.';

// Stand in for the phone at the SDK boundary. A native view ref in
// test-renderer is the actual host view. Check what is sent for capture
// and where that file goes. The resulting photo and scans need real phones.
const { setStringAsync: copy } = jest.requireMock('expo-clipboard') as {
  setStringAsync: jest.Mock;
};
const { captureRef: capture } = jest.requireMock('react-native-view-shot') as {
  captureRef: jest.Mock;
};
const {
  requestPermissionsAsync: permission,
  Asset: { create: save },
} = jest.requireMock('expo-media-library') as {
  requestPermissionsAsync: jest.Mock;
  Asset: { create: jest.Mock };
};
const photo = 'file:///cache/qr.png';

const message = (group: string, link: string) =>
  `Welcome! Use ${appName} to track expenses with “${group}”. Tap the link to ask to join.\n${link}`;

const chineseShare = {
  message: `歡迎！一起用 ${appName} 記錄「Tokyo」的支出吧。點一下連結即可申請加入。\n${TOKYO_LINK}`,
};

const androidMenu = () =>
  jest.requireActual<typeof import('./android-dialog-app')>(
    './android-dialog-app',
  );

async function chooseIOS(action: string) {
  const bar = inviteBar()!;
  const menus = barItemsOn(bar, 'Right').filter((item) => item.type === 'menu');
  expect(menus).toHaveLength(1);
  const entry = menus[0].menu?.items?.find((item) => item.title === action);
  expect(entry).toBeDefined();
  expect(entry!.disabled).not.toBe(true);
  await fireEvent(bar, 'pressHeaderBarButtonMenuItem', {
    nativeEvent: { menuId: entry!.menuId },
  });
  await settle();
}

const style = (view: View) => StyleSheet.flatten(view.props.style) ?? {};

/**
 * Sample the visible QR format marks. Just below the top-left finder,
 * the first two modules are white for H (10 masked with 10). Check the
 * finder and the dark timing mark too, so blank space cannot pass.
 */
function expectHighCorrection(paper: View) {
  const ink = nativeViews(/^View$/, paper)
    .map(style)
    .filter((part) => part.backgroundColor === 'black');
  const top = Math.min(...ink.map((part) => part.top));
  const left = Math.min(...ink.map((part) => part.left));
  const cell = ink.find(
    (part) => part.top === top && part.left === left,
  )?.height;
  expect(cell).toBeGreaterThan(0);
  function dark(col: number, row: number) {
    const x = left + (col + 0.5) * cell;
    const y = top + (row + 0.5) * cell;
    return ink.some(
      (part) =>
        x >= part.left &&
        x < part.left + part.width &&
        y >= part.top &&
        y < part.top + part.height,
    );
  }
  expect([dark(0, 6), dark(0, 7), dark(6, 8)]).toEqual([true, false, true]);
  expect([dark(0, 8), dark(1, 8)]).toEqual([false, false]);
}

export function testInviteActions(
  os: 'ios' | 'android',
  findSheet: () => View | undefined,
) {
  const sheet = () => {
    const current = findSheet();
    if (!current) throw new Error('Invite closed');
    return current;
  };
  const code = () => {
    const codes = inviteCodes(sheet());
    expect(codes.length).toBe(1);
    return codes[0];
  };
  const button = (name: string | RegExp) => {
    const matches = within(sheet()).queryAllByRole('button', { name });
    expect(matches.length).toBe(1);
    expect(matches[0]).toBeEnabled();
    return matches[0];
  };
  const press = async (name: string | RegExp) => {
    await tap(button(name));
    await settle();
  };
  const choose = async (action: string) => {
    if (os === 'ios') return chooseIOS(action);
    await press(MENU);
    await androidMenu().pressInListDialog(action);
    await settle();
    expect(androidMenu().listDialog()).toBeUndefined();
  };

  // Two distinct groups with known links, applied as another phone's
  // events. No expected value is taken from a QR code or a Share call.
  async function open(group = 'Tokyo') {
    await startAt({ Brisbane: [], [group]: ['Casey'] });
    for (const [name, id, secret] of [
      ['Brisbane', CODE_A, S],
      [group, CODE_B, S2],
    ]) {
      await receive(
        await share(name),
        created('invite', id, at(T + 1000), {
          link: { secret, expiresAtMs: T + WEEK },
        }),
      );
    }
    await showMembers(group);
    await fireEvent.press(membersButton('Invite with Link'));
    await until(
      () => !!findSheet() && inviteCodes(sheet()).length > 0,
      'the stored invite',
    );
    await settle();
    expect(code().value).toBe(TOKYO_LINK);
  }

  async function switchToChinese() {
    await goesToBackground();
    setAppLanguage('zh-Hant');
    await comesToForeground();
    await settle();
  }

  function expectShareCaption(label: string) {
    const primary = button(label);
    const captions = linesIn(primary);
    if (os === 'android') {
      const { Text } = jest.requireActual<
        typeof import('@expo/ui/jetpack-compose')
      >('@expo/ui/jetpack-compose');
      for (const { props } of componentsIn(primary, (type) => type === Text))
        captions.push(props.children);
    }
    expect(captions).toContain(label);
    return primary;
  }

  function expectPrivateCode() {
    const labels = sheet()
      .queryAll(() => true)
      .flatMap(({ props }) => [
        props.accessibilityLabel,
        props.accessibilityHint,
        props.accessibilityValue?.text,
        props.value,
        props.text,
      ])
      .filter((part) => typeof part === 'string');
    const text = [...linesIn(sheet()), ...labels].join(' ');
    expect(text.includes('https:')).toBe(false);
    expect(text).not.toMatch(/Welcome|long.press|press and hold/i);
    expect(text).not.toContain(CODE_B);
    expect(text).not.toContain(S2);
  }

  const expectNoExports = () => {
    expect(copy).not.toHaveBeenCalled();
    expect(permission).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(shared()).toEqual([]);
  };

  beforeEach(() => {
    copy.mockReset().mockResolvedValue(true);
    capture.mockReset().mockResolvedValue(photo);
    permission
      .mockReset()
      .mockResolvedValue({ status: 'granted', granted: true });
    save.mockReset().mockResolvedValue({ id: 'photo' });
  });

  test('[SHARING-98.2] hides the URL and fragment from text and accessibility and shows no greeting or long-press hint', async () => {
    await open();
    expectPrivateCode();
  });

  test('[SHARING-98.2] puts Share under the code, followed by approval and the expiry row', async () => {
    await open();
    const root = sheet();
    const content = nativeViews(/^RCTScrollView$/, root)[0];
    // Native Android buttons need not expose their captions as React Native Text.
    const labels = ['Share', 'Revoke Link'];
    const shareButton = expectShareCaption('Share');
    const revoke = button('Revoke Link');
    expect(linesIn(content).filter((line) => !labels.includes(line))).toEqual([
      EXPLANATION,
      'Expires Nov 25, 2026',
    ]);
    const approval = within(content).getByText(EXPLANATION);
    const expires = within(content).getByText('Expires Nov 25, 2026');
    expect(
      inTreeOrder(code().view, shareButton, approval, expires, revoke),
    ).toBe(true);
    expect(inOneRow(expires, revoke)).toBe(true);
    expectNoExports();
  });

  test('[SHARING-98.2] has one filled Share action with a share symbol and one red Revoke Link beside the expiry', async () => {
    await open();
    const primary = button(/^Share( Link)?$/);
    const revoke = button('Revoke Link');
    expect(iconNames(primary, os)).toEqual([
      os === 'ios' ? 'square.and.arrow.up' : 'share',
    ]);
    expect(
      inOneRow(within(sheet()).getByText('Expires Nov 25, 2026'), revoke),
    ).toBe(true);
    if (os === 'ios') {
      expect(
        [primary, ...nativeViews(/^View$/, primary)].some((part) => {
          const fill = style(part).backgroundColor;
          return fill && fill !== 'transparent';
        }),
      ).toBe(true);
      expect(style(within(revoke).getByText('Revoke Link')).color).toEqual(
        PlatformColor('systemRedColor'),
      );
    } else {
      const { Button, TextButton } = jest.requireActual<
        typeof import('@expo/ui/jetpack-compose')
      >('@expo/ui/jetpack-compose');
      expect(componentsIn(primary, (t) => t === Button)).toHaveLength(1);
      const destructive = componentsIn(revoke, (t) => t === TextButton);
      expect(destructive).toHaveLength(1);
      const red = destructive[0].props.colors?.contentColor;
      expect(red).toMatch(/^#[0-9a-f]{6}$/i);
      const [r, g, b] = [1, 3, 5].map((i) => parseInt(red.slice(i, i + 2), 16));
      expect(r > g * 2 && r > b * 2).toBe(true);
    }
  });

  test('[SHARING-91.2] the group name is the title during preparation and after failure', async () => {
    await startAt({ Brisbane: [] });
    await showMembers('Brisbane');
    goOffline();
    const titleIsGroup = () =>
      os === 'ios'
        ? inviteBar()?.props.title === 'Brisbane'
        : within(sheet()).queryAllByRole('header', { name: 'Brisbane' })
            .length === 1;
    const release = holdTheApi();
    let creating;
    try {
      await fireEvent.press(membersButton('Invite with Link'));
      await until(() => !!findSheet(), 'Invite to open');
      expect(linesIn(sheet())).toContain(CREATING);
      creating = titleIsGroup();
    } finally {
      release();
    }
    await until(() => linesIn(sheet()).includes(OFFLINE), 'the offline error');
    expect([creating, titleIsGroup()]).toEqual([true, true]);
  });

  test('[SHARING-425.1] keeps the menu and exports out of preparation and failure, then offers them after retry', async () => {
    await startAt({ Brisbane: [] });
    await showMembers('Brisbane');
    goOffline();
    const release = holdTheApi();
    const unavailable = (line: string) => {
      expect(linesIn(sheet())).toContain(line);
      expect(inviteCodes(sheet()).length).toBe(0);
      if (os === 'ios') expect(barItemsOn(inviteBar()!, 'Right')).toEqual([]);
      expect(
        within(sheet()).queryAllByRole('button', {
          name: /Share|Revoke Link|Invite actions/,
        }).length,
      ).toBe(0);
      expectNoExports();
    };
    try {
      await fireEvent.press(membersButton('Invite with Link'));
      await until(() => !!findSheet(), 'Invite to open');
      unavailable(CREATING);
    } finally {
      release();
    }
    await until(() => linesIn(sheet()).includes(OFFLINE), 'the offline error');
    unavailable(OFFLINE);
    goOnline();
    await fireEvent.press(button('Try Again'));
    await until(() => inviteCodes(sheet()).length === 1, 'the new invite');
    const [{ content }] = await unsent();
    const { secret } = (
      content as { units: { link: { value: { secret: string } } } }
    ).units.link.value;
    const expected = `${API}/i/${codeIn(inviteRequests()[0])}#${secret}`;
    expect(code().value).toBe(expected);
    await choose('Copy Link');
    expect(copy.mock.calls.map(([text]) => text)).toEqual([expected]);
    await press('Share');
    expect(shared()).toEqual([{ message: message('Brisbane', expected) }]);
  });

  test('[SHARING-425.1] offers Copy Link, Save Image and Share in the upper-right menu', async () => {
    await open();
    if (os === 'ios') {
      const right = barItemsOn(inviteBar()!, 'Right');
      expect(right).toHaveLength(1);
      expect(right[0]).toMatchObject({
        type: 'menu',
        accessibilityLabel: MENU,
        icon: { type: 'sfSymbol', name: 'ellipsis.circle' },
      });
      expect(right[0].menu?.items?.map((item) => item.title)).toEqual(ACTIONS);
    } else {
      const menu = button(MENU);
      expect(iconNames(menu, os)).toEqual(['more_vert']);
      expect(
        inTreeOrder(within(sheet()).getByRole('header'), menu, code().view),
      ).toBe(true);
      await press(MENU);
      expect(androidMenu().listDialogTitle()).toBe(MENU);
      expect(androidMenu().listDialogButtons()).toEqual([...ACTIONS, 'Cancel']);
      await androidMenu().dismissListDialog();
      expect(androidMenu().listDialog()).toBeUndefined();
      expect(code().value).toBe(TOKYO_LINK);
    }
    expectNoExports();
  });

  test.each(['button', 'menu'])(
    '[SHARING-99.2] shares one welcome with the current group, display name and entire link via the %s',
    async (entry) => {
      const name = 'Taipei & 東京 “' + 'Trip '.repeat(24) + '2026”';
      await open(name);
      if (entry === 'menu') await choose('Share');
      // Also exercise the old button on an unchanged phone. Its new label is checked separately.
      else await press(/^Share( Link)?$/);

      expect(shared()).toEqual([{ message: message(name, TOKYO_LINK) }]);
      expect(copy).not.toHaveBeenCalled();
      expect(permission).not.toHaveBeenCalled();
      expect(capture).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
      expect(code().value).toBe(TOKYO_LINK);
    },
  );

  test('[SHARING-99.2] [SHARING-91.2] uses a rename received while Invite is open in the title and both Share actions', async () => {
    await open();
    const id = await groupId('Tokyo');
    await receive(
      id,
      changed('group', id, at(T + 2000), { name: 'River Trip' }),
    );

    expect(await groupId('River Trip')).toBe(id);
    if (os === 'ios') expect(inviteBar()?.props.title).toBe('River Trip');
    else
      expect(
        within(sheet()).queryAllByRole('header', { name: 'River Trip' }).length,
      ).toBe(1);
    await press('Share');
    await choose('Share');
    const expected = { message: message('River Trip', TOKYO_LINK) };
    expect(shared()).toEqual([expected, expected]);
    expect(code().value).toBe(TOKYO_LINK);
  });

  test('[SHARING-98.2] [SHARING-99.2] [SHELL-79.2] the button shares the exact Traditional Chinese message after a language change', async () => {
    await open();
    await switchToChinese();
    // Reach the share sheet on the old phone too, before checking the new label.
    await press(/^分享(連結)?$/u);
    expect(shared()).toEqual([chineseShare]);
    expectShareCaption('分享');
  });

  test('[SHARING-425.1] [SHARING-99.2] the menu and its Share action follow the app language change', async () => {
    await open();
    await switchToChinese();
    if (os === 'ios') {
      const menus = barItemsOn(inviteBar()!, 'Right');
      expect(menus).toHaveLength(1);
      expect(menus[0].accessibilityLabel).toBe(ZH_MENU);
      expect(menus[0].menu?.items?.map((item) => item.title)).toEqual(
        ZH_ACTIONS,
      );
      await chooseIOS('分享');
    } else {
      await press(ZH_MENU);
      expect(androidMenu().listDialogTitle()).toBe(ZH_MENU);
      const buttons = androidMenu().listDialogButtons();
      // The last button dismisses the dialog.
      expect(buttons.slice(0, -1)).toEqual(ZH_ACTIONS);
      await androidMenu().pressInListDialog('分享');
      await settle();
    }
    expect(shared()).toEqual([chineseShare]);
  });

  test('[SHARING-429.1] the Traditional Chinese QR action names track the displayed size', async () => {
    await open();
    await switchToChinese();
    const normal = style(code().view).width;
    await press('放大邀請連結的 QR 碼');
    expect(style(code().view).width).toBeGreaterThan(normal);
    await press('縮小邀請連結的 QR 碼');
    expect(style(code().view).width).toBe(normal);
    button('放大邀請連結的 QR 碼');
    expect(code().value).toBe(TOKYO_LINK);
  });

  test('[SHARING-106.4] explains in both languages that the other member’s QR code will appear after sync', async () => {
    await startAt({ Brisbane: [] });
    await showMembers('Brisbane');
    const id = await groupId('Brisbane');
    await fireEvent.press(membersButton('Invite with Link'));
    await until(
      () => !!findSheet() && inviteCodes(sheet()).length === 1,
      'an invite',
    );
    await press('Revoke Link');
    await pressAlertButton('Revoke');
    await until(() => !findSheet(), 'revocation');
    inviteByAnotherPhone(id, CODE_B);
    await fireEvent.press(membersButton('Invite with Link'));
    await until(
      () =>
        !!findSheet() &&
        within(sheet()).queryAllByRole('button', { name: 'Try Again' })
          .length === 1,
      'the refusal with Try Again',
    );
    expect(inviteCodes(sheet())).toHaveLength(0);
    const english = linesIn(sheet());
    await switchToChinese();
    expect(inviteCodes(sheet())).toHaveLength(0);
    const chinese = linesIn(sheet());
    const translated =
      '其他成員已建立邀請連結。這部手機同步後，這裡就會顯示邀請連結的 QR 碼。';
    expect([english, chinese]).toEqual([
      expect.arrayContaining([INVITE_EXISTS]),
      expect.arrayContaining([translated]),
    ]);
    expect(english).not.toContain(translated);
    expect(chinese).not.toContain(INVITE_EXISTS);
  });

  test('[SHARING-426.1] copies just the whole link as text, leaving the same invite open', async () => {
    await open();
    expectNoExports();
    await choose('Copy Link');
    expect(copy.mock.calls.map(([text]) => text)).toEqual([TOKYO_LINK]);
    expect(permission).not.toHaveBeenCalled();
    expect(capture).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
    expect(shared()).toEqual([]);
    expect(code().value).toBe(TOKYO_LINK);
  });

  test('[SHARING-427.1] saves just the QR image of this link once, leaving the same invite open', async () => {
    await open();
    expectNoExports();
    await choose('Save Image');
    if (os === 'ios') expect(permission.mock.calls).toEqual([[true]]);
    else expect(permission).not.toHaveBeenCalled();
    expect(capture).toHaveBeenCalledTimes(1);
    const [ref] = capture.mock.calls[0];
    const target: View = ref.current ?? ref;
    const image = code().view;
    expect(
      target === image || target.queryAll((v) => v === image).length === 1,
    ).toBe(true);
    expect(linesIn(target)).toEqual([]);
    expect(within(target).queryAllByRole('button').length).toBe(0);
    expect(save.mock.calls.map(([uri]) => uri)).toEqual([photo]);
    expect(copy).not.toHaveBeenCalled();
    expect(shared()).toEqual([]);
    expect(code().value).toBe(TOKYO_LINK);
  });

  if (os === 'ios') {
    test.each([
      ['en', 'Save the invite QR code to your photos.'],
      ['zh-Hant', '將邀請連結的 QR 碼儲存到你的照片中。'],
    ])(
      '[SHARING-427.1] supplies the iOS add-only explanation in %s',
      (locale, expected) => {
        const strings = JSON.parse(
          readFileSync(join(__dirname, '../..', app.locales[locale]), 'utf8'),
        );
        expect(strings.ios.NSPhotoLibraryAddUsageDescription).toBe(expected);
      },
    );

    test('[SHARING-427.1] [SHARING-428.1] explains a refused add-only request in Traditional Chinese', async () => {
      await open();
      await switchToChinese();
      expectNoExports();
      permission.mockResolvedValueOnce({ status: 'denied', granted: false });
      const before = alertsShown().length;
      await chooseIOS('儲存影像');
      expect(permission.mock.calls).toEqual([[true]]);
      expect(save).not.toHaveBeenCalled();
      const alerts = alertsShown().slice(before);
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toContain('若要儲存 QR 碼，請允許應用程式加入照片。');
      expect(code().value).toBe(TOKYO_LINK);
    });

    test('[SHARING-99.2] [SHARING-428.1] dismissing the iOS share sheet keeps the same invite without an error', async () => {
      await open();
      jest.mocked(Share.share).mockResolvedValueOnce({
        action: 'dismissedAction',
        activityType: undefined,
      });
      const alerts = alertsShown().length;
      await press(/^Share( Link)?$/);
      expect(alertsShown()).toHaveLength(alerts);
      expect(code().value).toBe(TOKYO_LINK);
      expect(shared()).toEqual([{ message: message('Tokyo', TOKYO_LINK) }]);
      expect(copy).not.toHaveBeenCalled();
      expect(save).not.toHaveBeenCalled();
    });
  }

  test.each([
    'Copy Link',
    'Save Image',
    ...(os === 'ios' ? ['permission denied'] : []),
    'Share',
    'Share from the menu',
  ])(
    '[SHARING-428.1] reports a failure of %s and leaves the same invite usable',
    async (action) => {
      await open();
      const error = new Error('unavailable');
      const before = alertsShown().length;
      if (action === 'permission denied')
        permission.mockResolvedValueOnce({ status: 'denied', granted: false });
      if (action === 'Save Image') save.mockRejectedValueOnce(error);
      if (action === 'Copy Link') copy.mockRejectedValueOnce(error);
      const sharing = action.startsWith('Share');
      if (sharing) {
        jest.mocked(Share.share).mockRejectedValueOnce(error);
        if (action === 'Share') await press(/^Share( Link)?$/);
        else await choose('Share');
      } else
        await choose(action === 'permission denied' ? 'Save Image' : action);
      if (action === 'permission denied')
        expect(permission.mock.calls).toEqual([[true]]);
      if (action === 'Copy Link')
        expect(copy.mock.calls.map(([text]) => text)).toEqual([TOKYO_LINK]);
      else expect(copy).not.toHaveBeenCalled();
      if (action === 'Save Image')
        expect(save.mock.calls.map(([uri]) => uri)).toEqual([photo]);
      else expect(save).not.toHaveBeenCalled();
      expect(shared()).toHaveLength(sharing ? 1 : 0);
      const alerts = alertsShown().slice(before);
      expect(alerts).toHaveLength(1);
      expect(alerts[0]).toContain(
        action === 'permission denied' ? denied : WENT_WRONG,
      );
      expect(lastAlertButtons()).toEqual(['OK']);
      await pressAlertButton('OK');
      expect(code().value).toBe(TOKYO_LINK);
      await press('Share');
      expect(shared().at(-1)).toEqual({
        message: message('Tokyo', TOKYO_LINK),
      });
    },
  );

  test('[SHARING-431.1] the rendered invite code carries the whole link at level H', async () => {
    await open();
    expectHighCorrection(code().view);
  });

  test('[SHARING-429.1] [SHARING-431.1] a tap enlarges the same complete code, a second tap restores its size', async () => {
    await open();
    const normal = style(code().view).width;
    expect(normal).toBeGreaterThan(0);
    const initial = code().view;
    expect(
      button(ENLARGE).queryAll((view) => view === initial, {
        includeSelf: true,
      }).length,
    ).toBe(1);
    await press(ENLARGE);
    const larger = code();
    expect(larger.value).toBe(TOKYO_LINK);
    expect(style(larger.view).width).toBeGreaterThan(normal);
    expect(style(larger.view).height).toBe(style(larger.view).width);
    expect(
      button(SHRINK).queryAll((view) => view === larger.view, {
        includeSelf: true,
      }).length,
    ).toBe(1);
    expectHighCorrection(larger.view);
    expectPrivateCode();
    button('Share');
    button('Revoke Link');
    await press(SHRINK);
    expect(style(code().view).width).toBe(normal);
    expect(code().value).toBe(TOKYO_LINK);
    button(ENLARGE);
    expectNoExports();
  });

  test('[SHARING-429.1] [SHARING-91.2] the usual dismissal returns to Members even with the larger code', async () => {
    await open();
    await press(ENLARGE);
    button(SHRINK);
    if (os === 'ios') await swipeInviteDown();
    else await fireEvent(sheet(), 'requestClose');
    await settle();
    expect(findSheet()).toBeUndefined();
    expect(membersButton('Invite with Link')).toBeOnTheScreen();
    expectNoExports();
  });

  test('[SHARING-429.1] [SHARING-430.1] holding then releasing at either size neither changes size nor opens a menu or exports', async () => {
    await open();
    const sheets = jest.mocked(ActionSheetIOS.showActionSheetWithOptions)?.mock
      ?.calls.length;
    const alerts = alertsShown().length;
    for (const label of [ENLARGE, SHRINK]) {
      if (label === SHRINK) await press(ENLARGE);
      const before = style(code().view).width;
      const target = button(label);
      await tap(target, async () => {
        await secondsPass(1);
        expect(style(code().view).width).toBe(before);
        expectNoExports();
        if (os === 'android')
          expect(androidMenu().listDialog()).toBeUndefined();
      });
      await settle();
      button(label);
      expect(style(code().view).width).toBe(before);
      expect(alertsShown()).toHaveLength(alerts);
      if (os === 'ios')
        expect(
          jest.mocked(ActionSheetIOS.showActionSheetWithOptions).mock.calls,
        ).toHaveLength(sheets!);
      else expect(androidMenu().listDialog()).toBeUndefined();
      expectNoExports();
    }
  });
}
