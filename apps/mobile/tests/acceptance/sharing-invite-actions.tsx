import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ActionSheetIOS,
  Dimensions,
  PermissionsAndroid,
  PixelRatio,
  PlatformColor,
  Share,
  StyleSheet,
} from 'react-native';
import { fireEvent, within } from '@testing-library/react-native';
import { prepareZXingModule, readBarcodes } from 'zxing-wasm/reader';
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

// Stand in for the phone at the SDK boundary. Check what is sent for capture
// and where that file goes. The resulting photo and scans need real phones.
const { setStringAsync: copy } = jest.requireMock('expo-clipboard') as {
  setStringAsync: jest.Mock;
};
const { captureRef: capture } = jest.requireMock('react-native-view-shot') as {
  captureRef: jest.Mock;
};
const {
  getPermissionsAsync: preflight,
  requestPermissionsAsync: permission,
  Asset: { create: save },
} = jest.requireMock('expo-media-library') as {
  getPermissionsAsync: jest.Mock;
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

// Without its own file, the decoder downloads one.
prepareZXingModule({
  overrides: {
    wasmBinary: readFileSync(
      require.resolve('zxing-wasm/reader/zxing_reader.wasm'),
    ),
  },
});

/**
 * The code in the phone's pixels, each view over the ones before it and cut off at the paper's
 * edge. The artwork is not drawn: its whole box is white, so it hides more than on a phone.
 */
function draw(paper: View) {
  const pixels = (length: number) => Math.round(length * PixelRatio.get());
  const columns = pixels(style(paper).width);
  const rows = pixels(style(paper).height);
  const data = new Uint8ClampedArray(columns * rows * 4);
  for (const part of nativeViews(/^(View|Image)$/, paper)) {
    const { left = 0, top = 0, width, height, backgroundColor } = style(part);
    const color = part.type === 'Image' ? 'white' : backgroundColor;
    if (!color) continue;
    expect(['black', 'white']).toContain(color);
    const [x, y, right, bottom] = [left, top, left + width, top + height].map(
      (length) => Math.max(0, pixels(length)),
    );
    expect([x, y, right, bottom]).not.toContainEqual(NaN);
    for (let row = y; row < Math.min(bottom, rows); row++)
      data.fill(
        color === 'white' ? 255 : 0,
        (row * columns + Math.min(x, columns)) * 4,
        (row * columns + Math.min(right, columns)) * 4,
      );
  }
  return { data, width: columns, height: rows } as ImageData;
}

async function expectWholeLink(picture: ImageData) {
  // White on black does not count: a scanner may not read it (ADR-0054).
  const codes = await readBarcodes(picture, {
    formats: ['QRCode'],
    tryInvert: false,
  });
  expect(codes.map(({ text, ecLevel }) => [text, ecLevel])).toEqual([
    [TOKYO_LINK, 'H'],
  ]);
}

// The image and any overlay around it must share the paper's centre.
// Accept absolute offsets or a centred child of a flex container. A test that also draws
// the paper accepts only offsets, as `left` and `top` from the paper's corner: `draw`
// places every view by those two alone.
function expectLogo(paper: View, target = paper) {
  const images = nativeViews(/^Image$/, target);
  expect(images).toHaveLength(1);
  const [logo] = images;
  expect(nativeViews(/^Image$/, paper).includes(logo)).toBe(true);
  expect(logo.props.source).toEqual({ uri: 'asset:/android-foreground.png' });
  expect(logo).toBeVisible();
  const side = style(logo).width;
  expect(side).toBeGreaterThan(0);
  expect(side).toBeLessThan(style(paper).width);
  expect(style(logo).height).toBe(side);
  for (let child = logo; child !== paper;) {
    const parent = child.parent!;
    const box = style(child);
    const frame = style(parent);
    expect(box.transform ?? []).toEqual([]);
    for (const key of Object.keys(box))
      if (key.startsWith('margin')) expect(box[key]).toBe(0);
    for (const [size, start, end] of [
      ['width', 'left', 'right'],
      ['height', 'top', 'bottom'],
    ]) {
      const span = frame[size] ?? style(paper)[size];
      const length = box[size] ?? span - box[start] - box[end];
      expect(length).toBeGreaterThanOrEqual(side);
      expect(length).toBeLessThanOrEqual(span);
      const gap = (span - length) / 2;
      if (
        box.position === 'absolute' &&
        (box[start] != null || box[end] != null)
      ) {
        expect(Math.abs((box[start] ?? box[end]) - gap)).toBeLessThanOrEqual(
          0.5,
        );
      } else {
        const horizontal = frame.flexDirection === 'row';
        const align =
          (size === 'width') === horizontal
            ? frame.justifyContent
            : (box.alignSelf ?? frame.alignItems);
        expect(align).toBe('center');
        expect(box[start] ?? box[end] ?? 0).toBe(0);
      }
    }
    child = parent;
  }
}

// At the top level, so that it runs once Testing Library has unmounted the app.
const jestSizes = {
  window: Dimensions.get('window'),
  screen: Dimensions.get('screen'),
};
afterEach(() => Dimensions.set(jestSizes));

const granted = { status: 'granted', granted: true, canAskAgain: true };
const needed = { status: 'undetermined', granted: false, canAskAgain: true };

function expectWriteOnly(mock: jest.Mock) {
  for (const args of mock.mock.calls)
    expect([[true], [true, []]]).toContainEqual(args);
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
  function swiftButtons(name: string | RegExp) {
    if (
      os !== 'ios' ||
      (typeof name === 'string' && !['Share', '分享'].includes(name))
    )
      return [];
    const { Button } =
      jest.requireActual<typeof import('@expo/ui/swift-ui')>(
        '@expo/ui/swift-ui',
      );
    return componentsIn(sheet(), (type) => type === Button).filter(
      ({ props }) =>
        typeof name === 'string'
          ? props.label === name
          : name.test(props.label),
    );
  }
  const button = (name: string | RegExp) => {
    const matches = within(sheet()).queryAllByRole('button', { name });
    const native = swiftButtons(name);
    expect(matches.length + native.length).toBe(1);
    if (native.length) {
      const { view, props } = native[0];
      const { disabled, labelStyle, buttonStyle } = jest.requireActual<
        typeof import('@expo/ui/swift-ui/modifiers')
      >('@expo/ui/swift-ui/modifiers');
      expect(props.modifiers).toContainEqual(buttonStyle('borderedProminent'));
      expect(props.modifiers).not.toContainEqual(disabled(true));
      expect(props.modifiers).not.toContainEqual(labelStyle('iconOnly'));
      expect(props.modifiers).not.toContainEqual(labelStyle('titleOnly'));
      for (const modifier of props.modifiers)
        if (modifier.$type === 'accessibilityLabel')
          expect(modifier.label).toBe(props.label);
      expect(props.systemImage).toBe('square.and.arrow.up');
      expect(view.props.onButtonPress).toEqual(expect.any(Function));
      return view;
    }
    expect(matches[0]).toBeEnabled();
    return matches[0];
  };
  const press = async (name: string | RegExp) => {
    const target = button(name);
    if (target.props.onButtonPress) await fireEvent(target, 'buttonPress');
    else await tap(target);
    await settle();
  };
  const choose = async (action: string, menu = MENU) => {
    if (os === 'ios') return chooseIOS(action);
    await press(menu);
    expect(permission).not.toHaveBeenCalled();
    expect(save).not.toHaveBeenCalled();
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
    if (primary.props.onButtonPress) return primary;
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

  // React Native caches the Android constants. Its Jest preset supplies
  // no API level. Set the device value before opening Invite and restore it.
  const device =
    os === 'android'
      ? jest.requireActual<{
          default: { constants: { Version?: number }; Version: number };
        }>('react-native/Libraries/Utilities/Platform').default
      : undefined;
  const originalLevel = device?.constants.Version;
  function androidApi(level: number) {
    device!.constants.Version = level;
    expect(device!.Version).toBe(level);
    preflight.mockResolvedValue(level >= 33 ? granted : needed);
  }

  beforeEach(() => {
    copy.mockReset().mockResolvedValue(true);
    capture.mockReset().mockResolvedValue(photo);
    preflight.mockReset().mockResolvedValue(needed);
    permission.mockReset().mockResolvedValue(granted);
    save.mockReset().mockResolvedValue({ id: 'photo' });
    if (device) {
      androidApi(34);
      jest.spyOn(PermissionsAndroid, 'request').mockResolvedValue('denied');
      jest
        .spyOn(PermissionsAndroid, 'requestMultiple')
        .mockRejectedValue(new Error('Unexpected Android permission request'));
    }
  });

  afterEach(() => {
    if (!device) return;
    if (originalLevel === undefined) delete device.constants.Version;
    else device.constants.Version = originalLevel;
    const extra = [
      ...jest.mocked(PermissionsAndroid.request).mock.calls,
      ...jest.mocked(PermissionsAndroid.requestMultiple).mock.calls,
    ];
    jest.mocked(PermissionsAndroid.request).mockRestore();
    jest.mocked(PermissionsAndroid.requestMultiple).mockRestore();
    expect(extra).toEqual([]);
  });

  // Keep the prompt unanswered for a turn even when the press handler
  // awaits it. Record writes before resolving, outside the app's catch.
  function answerPrompt(allow: boolean) {
    const writesWhileWaiting: number[] = [];
    const { setImmediate: nextTurn } =
      jest.requireActual<typeof import('node:timers')>('node:timers');
    permission.mockImplementationOnce(async () => {
      await new Promise<void>((resolve) => nextTurn(resolve));
      writesWhileWaiting.push(save.mock.calls.length);
      const answer = allow
        ? granted
        : { status: 'denied', granted: false, canAskAgain: false };
      preflight.mockResolvedValue(answer);
      return answer;
    });
    return () => {
      expectWriteOnly(preflight);
      expectWriteOnly(permission);
      expect(permission).toHaveBeenCalledTimes(1);
      expect(writesWhileWaiting).toEqual([0]);
    };
  }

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
    if (!primary.props.onButtonPress)
      expect(iconNames(primary, os)).toEqual([
        os === 'ios' ? 'square.and.arrow.up' : 'share',
      ]);
    expect(
      inOneRow(within(sheet()).getByText('Expires Nov 25, 2026'), revoke),
    ).toBe(true);
    if (os === 'ios') {
      if (!primary.props.onButtonPress)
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
      expect(swiftButtons(/Share/)).toHaveLength(0);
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
      expect(buttons).toEqual([...ZH_ACTIONS, '取消']);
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

  const promptPhones: (number | 'iOS')[] = os === 'ios' ? ['iOS'] : [24, 29];
  const savePhones = os === 'ios' ? promptPhones : [...promptPhones, 30, 34];
  test.each(savePhones)(
    '[SHARING-427.1] asks only when required and waits before writing one photo on %s',
    async (level) => {
      if (typeof level === 'number') androidApi(level);
      const needsPrompt = level === 'iOS' || level < 30;
      const checkPrompt = needsPrompt ? answerPrompt(true) : undefined;
      await open();
      expectNoExports();
      const before = alertsShown().length;
      await choose('Save Image');
      await settle();
      if (checkPrompt) checkPrompt();
      else {
        expectWriteOnly(preflight);
        expect(permission).not.toHaveBeenCalled();
      }
      expect(save.mock.calls.map(([uri]) => uri)).toEqual([photo]);
      expect(alertsShown()).toHaveLength(before);
      expect(code().value).toBe(TOKYO_LINK);
    },
  );

  test.each(['normal', 'enlarged'])(
    '[SHARING-427.1] [SHARING-431.1] [SHARING-435.1] saves just the complete level H code with its centred logo from the %s view',
    async (size) => {
      await open();
      if (size === 'enlarged') await press(ENLARGE);
      expectNoExports();
      // Inspect the actual target at capture time, before a later render
      // could replace its contents. Report a mismatch outside the app.
      let captureError: unknown;
      let picture: ImageData;
      capture.mockImplementationOnce(async (ref: unknown) => {
        try {
          const instance =
            ref && typeof ref === 'object' && 'current' in ref
              ? ref.current
              : ref;
          if (instance == null) throw new Error('Missing capture target');
          // The RN Jest preset wraps each View host in a mock instance.
          // Both identities survive rerenders, so search the live sheet.
          const matches = sheet().queryAll(
            (host) =>
              host === instance ||
              (host.type === 'View' &&
                host.unstable_fiber?.return?.stateNode === instance),
            { includeSelf: true },
          );
          expect(matches.length).toBe(1);
          const [target] = matches;
          const { view: image, value } = code();
          expect(value).toBe(TOKYO_LINK);
          expect(
            target === image ||
              target.queryAll((v) => v === image).length === 1,
          ).toBe(true);
          expect(linesIn(target)).toEqual([]);
          expect(within(target).queryAllByRole('button').length).toBe(0);
          expectLogo(image, target);
          picture = draw(image);
        } catch (error) {
          captureError = error;
        }
        return photo;
      });
      await choose('Save Image');
      expectWriteOnly(preflight);
      expectWriteOnly(permission);
      expect(permission).toHaveBeenCalledTimes(os === 'ios' ? 1 : 0);
      expect(capture).toHaveBeenCalledTimes(1);
      if (captureError) throw captureError;
      await expectWholeLink(picture!);
      expect(save.mock.calls.map(([uri]) => uri)).toEqual([photo]);
      expect(copy).not.toHaveBeenCalled();
      expect(shared()).toEqual([]);
      expect(code().value).toBe(TOKYO_LINK);
    },
  );

  for (const result of ['load', 'error']) {
    const orders: [string, string[], string[]][] = [
      ['before the save', ['loadStart', result], []],
      ['after the save', ['loadStart'], [result]],
      // Neither platform loads the logo again at the larger size.
      ['before the code is enlarged', ['loadStart', result, ENLARGE], []],
      [
        'after the save and the enlarging tap',
        ['loadStart'],
        [ENLARGE, result],
      ],
    ];
    // iOS reports loadStart last when the image was ready before its view.
    if (os === 'ios')
      orders.push(['before its view mounts', [result, 'loadStart'], []]);
    test.each(orders)(
      result === 'load'
        ? '[SHARING-427.1] [SHARING-435.1] saves one photo when the logo loads %s'
        : '[SHARING-427.1] [SHARING-428.1] saves nothing and shows one alert when the logo fails %s',
      async (_, before, after) => {
        await open();
        const alerts = alertsShown().length;
        async function report(steps: string[]) {
          for (const step of steps) {
            if (step === ENLARGE) {
              await press(step);
              continue;
            }
            const [logo] = nativeViews(/^Image$/, code().view);
            await fireEvent(logo, step);
            // Android sends no loadEnd after an error.
            if (step === 'load' || (step === 'error' && os === 'ios'))
              await fireEvent(logo, 'loadEnd');
          }
        }
        await report(before);
        expect(alertsShown()).toHaveLength(alerts);
        await choose('Save Image');
        if (after.length) {
          expect(capture).not.toHaveBeenCalled();
          expect(alertsShown()).toHaveLength(alerts);
          await report(after);
          await settle();
        }
        const loaded = result === 'load';
        expect(save.mock.calls.map(([uri]) => uri)).toEqual(
          loaded ? [photo] : [],
        );
        expect(alertsShown().slice(alerts)).toEqual(
          loaded ? [] : [[WENT_WRONG, undefined]],
        );
        if (!loaded) {
          expect(lastAlertButtons()).toEqual(['OK']);
          await pressAlertButton('OK');
        }
        expect(code().value).toBe(TOKYO_LINK);
      },
    );
  }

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

  for (const locale of ['en', 'zh-Hant']) {
    const zh = locale === 'zh-Hant';
    const menu = zh ? ZH_MENU : MENU;
    const [copyLabel, saveLabel, shareLabel] = zh ? ZH_ACTIONS : ACTIONS;
    const ok = zh ? '好' : 'OK';
    const expected = zh
      ? chineseShare
      : { message: message('Tokyo', TOKYO_LINK) };
    async function dismissError(before: number, title: string) {
      expect(alertsShown().slice(before)).toEqual([[title, undefined]]);
      expect(lastAlertButtons()).toEqual([ok]);
      await pressAlertButton(ok);
      expect(code().value).toBe(TOKYO_LINK);
      const count = shared().length;
      await press(shareLabel);
      expect(shared()).toHaveLength(count + 1);
      expect(shared().at(-1)).toEqual(expected);
      expect(alertsShown()).toHaveLength(before + 1);
    }

    test.each(promptPhones)(
      `[SHARING-427.1] [SHARING-428.1] refuses the save on %s with only the permission sentence in ${locale}`,
      async (level) => {
        if (typeof level === 'number') androidApi(level);
        const checkPrompt = answerPrompt(false);
        await open();
        if (zh) await switchToChinese();
        expectNoExports();
        const before = alertsShown().length;
        await choose(saveLabel, menu);
        await settle();
        checkPrompt();
        expect(save).not.toHaveBeenCalled();
        expect(copy).not.toHaveBeenCalled();
        expect(shared()).toEqual([]);
        await dismissError(
          before,
          zh ? '若要儲存 QR 碼，請允許應用程式加入照片。' : denied,
        );
        expect(save).not.toHaveBeenCalled();
      },
    );

    test.each([
      'Copy Link',
      'QR capture',
      'photo write',
      'Share',
      'Share from the menu',
    ])(
      `[SHARING-428.1] reports a failure of %s in ${locale} and leaves the same invite usable`,
      async (action) => {
        await open();
        if (zh) await switchToChinese();
        expectNoExports();
        const error = new Error('unavailable');
        const before = alertsShown().length;
        if (action === 'photo write') save.mockRejectedValueOnce(error);
        if (action === 'QR capture') capture.mockRejectedValueOnce(error);
        if (action === 'Copy Link') copy.mockRejectedValueOnce(error);
        const sharing = action.startsWith('Share');
        if (sharing) {
          jest.mocked(Share.share).mockRejectedValueOnce(error);
          if (action === 'Share')
            await press(zh ? /^分享(連結)?$/u : /^Share( Link)?$/);
          else await choose(shareLabel, menu);
        } else
          await choose(action === 'Copy Link' ? copyLabel : saveLabel, menu);
        if (action === 'Copy Link')
          expect(copy.mock.calls.map(([text]) => text)).toEqual([TOKYO_LINK]);
        else expect(copy).not.toHaveBeenCalled();
        expect(capture).toHaveBeenCalledTimes(
          action === 'QR capture' || action === 'photo write' ? 1 : 0,
        );
        if (action === 'photo write')
          expect(save.mock.calls.map(([uri]) => uri)).toEqual([photo]);
        else expect(save).not.toHaveBeenCalled();
        expectWriteOnly(preflight);
        expectWriteOnly(permission);
        if (os === 'android' || sharing || action === 'Copy Link')
          expect(permission).not.toHaveBeenCalled();
        expect(shared()).toHaveLength(sharing ? 1 : 0);
        await dismissError(before, zh ? '發生錯誤，請稍後再試。' : WENT_WRONG);
      },
    );
  }

  test.each(['normal', 'enlarged'])(
    '[SHARING-435.1] shows one centred app logo in the %s invite QR code',
    async (size) => {
      await open();
      if (size === 'enlarged') await press(ENLARGE);
      expectLogo(code().view);
    },
  );

  test('[SHARING-431.1] the rendered invite code carries the whole link at level H', async () => {
    await open();
    await expectWholeLink(draw(code().view));
  });

  // Jest's own window, then a small phone's: iPhone SE (3rd generation), and the size this
  // repo's Android checks use.
  test.each([[750, 1334], os === 'ios' ? [375, 667] : [360, 640]])(
    '[SHARING-429.1] [SHARING-431.1] a tap enlarges the same complete code, a second tap restores its size, in a window of %i by %i',
    async (width, height) => {
      Dimensions.set({
        window: { ...jestSizes.window, width, height },
        screen: { ...jestSizes.screen, width, height },
      });
      await open();
      const normal = style(code().view).width;
      expect(normal).toBeGreaterThan(0);
      expect(normal).toBeLessThanOrEqual(Dimensions.get('window').width);
      const initial = code().view;
      await expectWholeLink(draw(initial));
      expect(
        button(ENLARGE).queryAll((view) => view === initial, {
          includeSelf: true,
        }).length,
      ).toBe(1);
      await press(ENLARGE);
      const larger = code();
      expect(larger.value).toBe(TOKYO_LINK);
      expect(style(larger.view).width).toBeGreaterThan(normal);
      expect(style(larger.view).width).toBeLessThanOrEqual(
        Dimensions.get('window').width,
      );
      expect(style(larger.view).height).toBe(style(larger.view).width);
      expect(
        button(SHRINK).queryAll((view) => view === larger.view, {
          includeSelf: true,
        }).length,
      ).toBe(1);
      await expectWholeLink(draw(larger.view));
      expectPrivateCode();
      button('Share');
      button('Revoke Link');
      await press(SHRINK);
      expect(style(code().view).width).toBe(normal);
      expect(code().value).toBe(TOKYO_LINK);
      button(ENLARGE);
      expectNoExports();
    },
  );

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
