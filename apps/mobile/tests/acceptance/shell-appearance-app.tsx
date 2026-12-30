import { useRef, useSyncExternalStore } from 'react';
import {
  AccessibilityInfo,
  Appearance,
  Dimensions,
  PlatformColor,
  StyleSheet,
  Text,
  processColor,
  useColorScheme,
} from 'react-native';
import { act, fireEvent, screen, within } from '@testing-library/react-native';
import type { Database, SqlExecutor } from '../../src/storage';
import { openNodeDatabase } from '../../src/storage/node';
import { nativeViews, openApp, startApp, tab, tapTab } from './shell-tabs-app';

// The appearance tests stand in for what surrounds the app on the phone: light or
// dark mode and the app's own choice (React Native's Appearance and
// useColorScheme), iOS's Reduce Transparency setting (AccessibilityInfo), and the
// phone database, a file each test chooses (ADR-0006). They read what the app hands
// to the platform: colors, and native blur or glass views.

type Scheme = 'light' | 'dark';
type HostView = ReturnType<typeof nativeViews>[number];

// The phone

const phone = {
  mode: 'light' as Scheme,
  appChoice: undefined as Scheme | undefined,
};
const appearanceListeners = new Set<() => void>();
const notifyAppearance = () =>
  appearanceListeners.forEach((listener) => listener());
const subscribeToAppearance = (listener: () => void) => {
  appearanceListeners.add(listener);
  return () => {
    appearanceListeners.delete(listener);
  };
};

/** The app's appearance as the phone shows it: the app's own choice, else the phone's mode. */
export const appAppearance = (): Scheme => phone.appChoice ?? phone.mode;

/** Puts the phone in light or dark mode, before the app has chosen anything. */
export function fakePhoneAppearance(mode: Scheme) {
  phone.mode = mode;
  phone.appChoice = undefined;
  appearanceListeners.clear();
  jest.spyOn(Appearance, 'setColorScheme').mockImplementation((choice) => {
    phone.appChoice =
      choice === 'light' || choice === 'dark' ? choice : undefined;
    notifyAppearance();
  });
  jest.spyOn(Appearance, 'getColorScheme').mockImplementation(appAppearance);
  jest
    .spyOn(Appearance, 'addChangeListener')
    .mockImplementation((listener) => ({
      remove: subscribeToAppearance(() =>
        listener({ colorScheme: appAppearance() }),
      ),
    }));
  jest
    .mocked(useColorScheme)
    .mockImplementation(() =>
      useSyncExternalStore(subscribeToAppearance, appAppearance),
    );
}

/** The phone switches between light and dark mode, as from Control Center. */
export async function switchPhoneTo(mode: Scheme) {
  await act(() => {
    phone.mode = mode;
    notifyAppearance();
  });
}

/** The app's process ends, and with it the appearance the app chose for itself. */
export async function endAppProcess(app: { unmount: () => Promise<void> }) {
  await app.unmount();
  phone.appChoice = undefined;
}

// iOS's Reduce Transparency setting

const transparencyListeners = new Set<(enabled: boolean) => void>();
let answerLater: ((enabled: boolean) => void) | undefined;

/**
 * How iOS answers when the app asks whether Reduce Transparency is on: with the
 * setting, with an error, or not until `answerReduceTransparency`.
 */
export function fakeReduceTransparency(answer: boolean | 'error' | 'later') {
  transparencyListeners.clear();
  answerLater = undefined;
  jest
    .mocked(AccessibilityInfo.isReduceTransparencyEnabled)
    .mockImplementation(() => {
      if (answer === 'error')
        return Promise.reject(new Error('Reduce Transparency is unavailable'));
      if (answer === 'later')
        return new Promise<boolean>((resolve) => {
          answerLater = resolve;
        });
      return Promise.resolve(answer);
    });
  jest.mocked(AccessibilityInfo.addEventListener).mockImplementation(((
    event: string,
    handler: (enabled: boolean) => void,
  ) => {
    if (event === 'reduceTransparencyChanged')
      transparencyListeners.add(handler);
    return {
      remove: () => {
        transparencyListeners.delete(handler);
      },
    };
  }) as typeof AccessibilityInfo.addEventListener);
}

/** iOS answers the question it left for later. */
export const answerReduceTransparency = (enabled: boolean) =>
  act(async () => answerLater?.(enabled));

/** The user turns Reduce Transparency on or off in iOS Settings while the app runs. */
export async function changeReduceTransparency(enabled: boolean) {
  await act(() =>
    transparencyListeners.forEach((listener) => listener(enabled)),
  );
}

/** How many times the app has asked whether Reduce Transparency is on. */
export const reduceTransparencyQuestions = () =>
  jest.mocked(AccessibilityInfo.isReduceTransparencyEnabled).mock.calls.length;

// The phone's Reduce Motion setting

const motionListeners = new Set<(enabled: boolean) => void>();

/** Reduce Motion is `on` when the app asks, and the app hears when it is switched. Call it before the app starts. */
export function fakeReduceMotion(on: boolean) {
  motionListeners.clear();
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockImplementation(() => Promise.resolve(on));
  jest.mocked(AccessibilityInfo.addEventListener).mockImplementation(((
    event: string,
    handler: (enabled: boolean) => void,
  ) => {
    if (event === 'reduceMotionChanged') motionListeners.add(handler);
    return {
      remove: () => {
        motionListeners.delete(handler);
      },
    };
  }) as typeof AccessibilityInfo.addEventListener);
}

/** The user turns Reduce Motion on or off in the system's settings while the app runs. */
export async function changeReduceMotion(on: boolean) {
  jest
    .mocked(AccessibilityInfo.isReduceMotionEnabled)
    .mockImplementation(() => Promise.resolve(on));
  await act(() => motionListeners.forEach((listener) => listener(on)));
}

// The phone's text size

/** iOS's text sizes as React Native reports them: the default, the largest outside the accessibility sizes, and the smallest and largest of those. */
export const IOS_TEXT_SIZE = {
  default: 1,
  largest: 1.353,
  smallestAccessibility: 1.786,
  largestAccessibility: 3.571,
} as const;

// Jest's React Native reports 2: on iOS a size between its two smallest accessibility sizes,
// and Android's 200%. Both are already sizes at which group cards stack (GROUPS-104.1).
const jestTextSize = Dimensions.get('window').fontScale;

function reportTextSize(fontScale: number) {
  const window = Dimensions.get('window');
  const whole = Dimensions.get('screen');
  Dimensions.set({
    window: { ...window, fontScale },
    screen: { ...whole, fontScale },
  });
}

/** The user picks a text size in the phone's settings, as React Native reports it: 1.3 for Android's 130%. */
export const setTextSize = (fontScale: number) =>
  act(async () => reportTextSize(fontScale));

/**
 * Puts back the text size Jest starts with, for the tests after. It updates nothing on screen,
 * so it needs no act: call it from a top-level afterEach, which runs after Testing Library's
 * cleanup has unmounted the app. One inside a describe would run before that cleanup.
 */
export const resetTextSize = () => reportTextSize(jestTextSize);

// The phone database

let beforeWrite = (): Promise<void> => Promise.resolve();

/** The phone database in `file`, with every write, in a transaction or not, behind `beforeWrite`. */
export function testDatabase(file: string): Database {
  const database = openNodeDatabase(file);
  const gated =
    <A extends unknown[], R>(write: (...args: A) => Promise<R>) =>
    async (...args: A): Promise<R> => {
      await beforeWrite();
      return write(...args);
    };
  const gate = <T extends SqlExecutor>(executor: T): T => ({
    ...executor,
    exec: gated(executor.exec),
    run: gated(executor.run),
  });
  return {
    ...gate(database),
    transaction: <T,>(work: (transaction: SqlExecutor) => Promise<T>) =>
      database.transaction((transaction) => work(gate(transaction))),
  };
}

export function allowWrites() {
  beforeWrite = () => Promise.resolve();
}

export function failWrites() {
  beforeWrite = () => Promise.reject(new Error('disk full'));
}

/** Lets the next `count` writes through and fails every write after them, as a disk that fills up does. */
export function failWritesAfter(count: number) {
  let left = count;
  beforeWrite = () =>
    left-- > 0 ? Promise.resolve() : Promise.reject(new Error('disk full'));
}

/** Holds every write until the test lets the writes through or fails them. */
export function holdWrites() {
  let release!: () => void;
  let fail!: (error: Error) => void;
  const held = new Promise<void>((resolve, reject) => {
    release = resolve;
    fail = reject;
  });
  held.catch(() => undefined);
  beforeWrite = () => held;
  return {
    release: () => act(async () => release()),
    fail: () => act(async () => fail(new Error('disk full'))),
  };
}

// renderRouter fakes the global timers; Node's own module keeps the real ones.
const { setImmediate: nextTurn } =
  jest.requireActual<typeof import('node:timers')>('node:timers');

/** The test database and the faked phone answer within one turn of the event loop. */
export const settle = () =>
  act(() => new Promise<void>((resolve) => nextTurn(resolve)));

// The screen

/** The given texts as the screen shows them, top to bottom. */
export function inOrder(texts: string[]) {
  const escaped = texts.map((text) =>
    text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
  );
  return screen
    .getAllByText(new RegExp(`^(${escaped.join('|')})$`))
    .map((element) => element.props.children);
}

/**
 * The Appearance radio group. Its options are what screen readers focus, so the
 * group is found by its label rather than as an accessibility element itself.
 * The heading above it reads the same, and may carry it as a label too.
 */
export function appearanceGroup(label = 'Appearance') {
  const groups = screen
    .getAllByLabelText(label)
    .filter(
      ({ props }) => (props.role ?? props.accessibilityRole) === 'radiogroup',
    );
  expect(groups).toHaveLength(1);
  return groups[0];
}

/** The Appearance options, in screen order. */
export const appearanceOptions = () =>
  within(appearanceGroup()).getAllByRole('radio');

export const appearanceOption = (name: string) =>
  within(appearanceGroup()).getByRole('radio', { name });

/** Taps an Appearance option and lets the app answer. */
export async function chooseAppearance(name: string) {
  await fireEvent.press(appearanceOption(name));
  await settle();
}

/** A test-only screen that shows the appearance the app had when it first appeared. */
export function AppearanceProbe() {
  const first = useRef(useColorScheme()).current;
  return <Text testID="appearance-probe">{first}</Text>;
}

export const nameField = () => screen.getByLabelText('Your name');
export const manageCategoriesRow = () =>
  screen.getByRole('button', { name: 'Manage Categories' });

// Colors

const COLOR_KEY = /colou?r$/i;

type ColorValue = { dynamic?: { light: unknown; dark: unknown } };

/**
 * A color the platform draws as it is in light and dark mode alike, as 0xAARRGGBB;
 * undefined for no color, a transparent one, or one the platform picks per
 * appearance (PlatformColor, or DynamicColorIOS with a color per appearance).
 */
function fixedColor(value: unknown): number | undefined {
  if (value == null) return undefined;
  if (typeof value === 'object') {
    const { dynamic } = value as ColorValue;
    const light = dynamic && fixedColor(dynamic.light);
    return dynamic && light === fixedColor(dynamic.dark) ? light : undefined;
  }
  const color = processColor(value as string | number);
  if (typeof color !== 'number') return undefined;
  return color >>> 24 === 0 ? undefined : color >>> 0;
}

const hex = (color: number) => `#${color.toString(16).padStart(8, '0')}`;

const isText = (view: HostView) =>
  ['Text', 'TextInput'].includes(String(view.type));

const textOf = (view: HostView): string =>
  view.children
    .map((child) => (typeof child === 'string' ? child : textOf(child)))
    .join('');

function describeView(view: HostView) {
  const shown = isText(view)
    ? (view.props.value ?? view.props.placeholder ?? textOf(view))
    : view.props.accessibilityLabel;
  return [view.type, shown && JSON.stringify(shown)].filter(Boolean).join(' ');
}

const hostViews = (root: HostView) =>
  root.queryAll((view) => typeof view.type === 'string', { includeSelf: true });

/** Whether `view` is in a swipe action, whose icon is white on red in both appearances (SHELL-70.1). */
function inSwipeAction(view: HostView) {
  for (let node: HostView | null = view; node; node = node.parent)
    if (/^(Delete|Archive|Remove)\b/.test(node.props.accessibilityLabel ?? ''))
      return true;
  return false;
}

/**
 * The fixed colors on screen, keyed by where they are used: the view, counted in
 * screen order among views of its kind, and the property.
 */
export function fixedColors(root = screen.container) {
  const found = new Map<string, { color: number; where: string }>();
  const counts = new Map<unknown, number>();
  for (const view of hostViews(root)) {
    const count = counts.get(view.type) ?? 0;
    counts.set(view.type, count + 1);
    const style = StyleSheet.flatten(view.props.style) ?? {};
    for (const [key, value] of [
      ...Object.entries(style),
      ...Object.entries(view.props),
    ]) {
      if (!COLOR_KEY.test(key) || key === 'shadowColor') continue;
      const color = fixedColor(value);
      if (color === undefined) continue;
      if (
        key === 'tintColor' &&
        hex(color) === '#ffffffff' &&
        inSwipeAction(view)
      )
        continue;
      found.set(`${String(view.type)}#${count} ${key}`, {
        color,
        where: `${describeView(view)} ${key}`,
      });
    }
  }
  return found;
}

/** Places that use the same fixed color in light and dark mode. */
export const colorsInBoth = (
  light: ReturnType<typeof fixedColors>,
  dark: typeof light,
) =>
  [...light]
    .filter(([place, { color }]) => dark.get(place)?.color === color)
    .map(([, { color, where }]) => `${where} ${hex(color)}`);

function insideText(view: HostView) {
  for (let parent = view.parent; parent; parent = parent.parent)
    if (String(parent.type) === 'Text') return true;
  return false;
}

/** Texts left in the platform's default color, which is the same in light and dark mode. */
export const textsWithoutColor = (root = screen.container) =>
  hostViews(root)
    .filter((view) => isText(view) && !insideText(view))
    .filter((view) => StyleSheet.flatten(view.props.style)?.color == null)
    .map(describeView);

/** The first background color behind `view`, looking outward. */
export function backgroundBehind(view: HostView) {
  for (let behind: HostView | null = view; behind; behind = behind.parent) {
    if (typeof behind.type !== 'string') continue;
    const background = StyleSheet.flatten(behind.props.style)?.backgroundColor;
    if (background == null) continue;
    if (typeof background === 'object' || fixedColor(background) !== undefined)
      return background as unknown;
  }
  return undefined;
}

/** Whether a background hides what is behind it: a platform color, or one with no transparency. */
export function isOpaque(background: unknown) {
  if (background == null) return false;
  if (typeof background === 'object') return true;
  const color = fixedColor(background);
  return color !== undefined && color >>> 24 === 0xff;
}

// Blur and glass

/**
 * Blur and glass the app adds itself: native views such as expo-blur,
 * expo-glass-effect, or UIVisualEffectView. The glass that system components such
 * as the tab bar draw for themselves is not among them.
 */
export const translucentViews = (root = screen.container) =>
  nativeViews(/blur|glass|visualeffect/i, root);

function holds(outer: HostView, view: HostView) {
  for (let inner: HostView | null = view; inner; inner = inner.parent)
    if (inner === outer) return true;
  return false;
}

/** The largest part of the screen that holds `view` but not `other`: the section `view` is in. */
export function sectionOf(view: HostView, other: HostView) {
  let section = view;
  while (section.parent && !holds(section.parent, other))
    section = section.parent;
  return section;
}

/** The Profile and App sections of the Settings root. */
export function settingsSections() {
  const name = nameField();
  const row = manageCategoriesRow();
  return [
    { name: 'Profile', marker: name, section: sectionOf(name, row) },
    { name: 'App', marker: row, section: sectionOf(row, name) },
  ];
}

/** Sections whose content does not sit on an opaque background. */
export const sectionsNotOpaque = () =>
  settingsSections()
    .filter(({ marker }) => !isOpaque(backgroundBehind(marker)))
    .map(({ name }) => name);

// Cards and sections on iOS (SHELL-74.1)

const styleOf = (view: HostView) => StyleSheet.flatten(view.props.style) ?? {};

/** Whether `view` paints or clips what it holds: a fill that is not transparent, a background image, a border, or a clip. */
function fillsOrClips(view: HostView) {
  const style = styleOf(view);
  const fill = style.backgroundColor;
  return (
    (fill != null &&
      (typeof fill === 'object' || fixedColor(fill) !== undefined)) ||
    style.experimental_backgroundImage != null ||
    Number(style.borderWidth ?? 0) > 0 ||
    style.overflow === 'hidden'
  );
}

/** Whether `view` casts a shadow. */
function castsShadow(view: HostView) {
  const style = styleOf(view);
  const boxShadow = style.boxShadow;
  return (
    Number(style.shadowOpacity ?? 0) > 0 ||
    Number(style.elevation ?? 0) > 0 ||
    (Array.isArray(boxShadow) ? boxShadow.length > 0 : !!boxShadow)
  );
}

/** A side's length from a style: the side's own value, then its axis's, then the one for all sides. */
function side(style: ReturnType<typeof styleOf>, kind: string, which: Side) {
  const axis =
    which === 'Top' || which === 'Bottom' ? 'Vertical' : 'Horizontal';
  const record = style as Record<string, unknown>;
  return Number(
    record[`${kind}${which}`] ?? record[`${kind}${axis}`] ?? record[kind] ?? 0,
  );
}

type Side = 'Top' | 'Bottom' | 'Left' | 'Right';
const SIDES: Side[] = ['Top', 'Bottom', 'Left', 'Right'];

/**
 * How far in from the inner edge of `around` the view `inside` starts, on each side: the margins
 * and offsets of `inside` and of the views between, and the padding and border of those views and
 * of `around`. Jest lays nothing out, so this reads the styles that place it.
 */
function insetOf(inside: HostView, around: HostView) {
  return SIDES.map((which) => {
    let inset = 0;
    for (let view: HostView | null = inside; view; view = view.parent) {
      // A component passes its style on to the host view it draws: count that view's only.
      if (typeof view.type !== 'string') continue;
      const style = styleOf(view);
      if (view !== inside)
        inset +=
          side(style, 'padding', which) +
          Number(style[`border${which}Width`] ?? style.borderWidth ?? 0);
      if (view === around) break;
      inset += side(style, 'margin', which);
      if (style.position === 'absolute')
        inset += Number(style[which.toLowerCase() as 'top'] ?? 0);
    }
    return inset;
  });
}

/**
 * How the card or section that holds `marker` is drawn. `outer` is the largest part of the
 * screen that holds it and no other card or section (`sectionOf`). `layers` are the views from
 * `marker` out to `outer` that paint or clip, inside out, by their corners, with whether each
 * supplies the card's fill and how far it sits inside the next layer out; `frame` is the
 * outermost of them, the card's outline. `opacity` is the product of the opacities from `marker`
 * out to `outer`, and `imagesOnFill` the views that draw a background image, such as a gradient,
 * as the fill or over it: the views from `marker` out to the one that supplies the fill, and the
 * views inside that one laid over all of it, as a blur once was. A view inside a masked view is
 * left out, so an edge drawn as a gradient masked to a thin ring counts as the edge it is.
 */
export function cardLook(marker: HostView, outer: HostView) {
  const views: HostView[] = [];
  for (let view: HostView | null = marker; view; view = view.parent) {
    if (typeof view.type === 'string') views.push(view);
    if (view === outer) break;
  }
  const fill = backgroundBehind(marker);
  const fillView = views.find(
    (view) => styleOf(view).backgroundColor === fill && fill !== undefined,
  );
  const painting = views.filter(fillsOrClips);
  const layers = painting.map((view, at) => {
    const style = styleOf(view);
    const next = painting[at + 1];
    return {
      radius: style.borderRadius,
      curve: style.borderCurve,
      fill: view === fillView,
      inset: next === undefined ? undefined : insetOf(view, next),
    };
  });
  const toFill =
    fillView === undefined
      ? views
      : views.slice(0, views.indexOf(fillView) + 1);
  return {
    fill,
    page: outer.parent ? backgroundBehind(outer.parent) : undefined,
    frame: layers.at(-1) && {
      radius: layers.at(-1)?.radius,
      curve: layers.at(-1)?.curve,
    },
    layers,
    opacity: views.reduce(
      (product, view) => product * Number(styleOf(view).opacity ?? 1),
      1,
    ),
    imagesOnFill: [
      ...toFill,
      ...(fillView === undefined
        ? []
        : hostViews(fillView).filter((view) => {
            const style = styleOf(view);
            let masked = false;
            for (let up = view.parent; up && up !== fillView; up = up.parent)
              if (String(up.type) === 'RNCMaskedView') masked = true;
            return (
              view !== fillView &&
              !masked &&
              style.position === 'absolute' &&
              (['top', 'left', 'right', 'bottom'] as const).every(
                (side) => (style[side] ?? style.inset) === 0,
              )
            );
          })),
    ]
      .filter((view) => styleOf(view).experimental_backgroundImage != null)
      .map(describeView),
    translucent: translucentViews(outer).length,
    shadows: hostViews(outer).filter(castsShadow).map(describeView),
  };
}

/**
 * What SHELL-74.1 asks of a card or section: an opaque system fill with no gradient on the system
 * page, 26-pt continuous corners, no blur, glass or shadow.
 */
export const IOS_CARD = {
  fill: PlatformColor('secondarySystemGroupedBackgroundColor'),
  page: PlatformColor('systemGroupedBackgroundColor'),
  frame: { radius: 26, curve: 'continuous' },
  opacity: 1,
  imagesOnFill: [],
  translucent: 0,
  shadows: [],
};

/** The parts of `cardLook` that IOS_CARD names. */
export const outline = ({
  fill,
  page,
  frame,
  opacity,
  imagesOnFill,
  translucent,
  shadows,
}: ReturnType<typeof cardLook>) => ({
  fill,
  page,
  frame,
  opacity,
  imagesOnFill,
  translucent,
  shadows,
});

/**
 * The layers of a card whose corners are not the card's: 26 pt on a continuous curve, or 25 pt
 * for the layer that supplies the fill when it sits 1 pt inside a 26-pt layer, inside the card's
 * 1-pt edge. A layer that moves or clips the card as it swipes is 26 pt.
 */
export const cornersUnlikeTheCard = (look: ReturnType<typeof cardLook>) =>
  look.layers.filter((layer, at) => {
    if (layer.curve !== 'continuous') return true;
    if (layer.radius === 26) return false;
    const around = look.layers[at + 1];
    return !(
      layer.radius === 25 &&
      layer.fill &&
      around?.radius === 26 &&
      layer.inset?.every((inset) => inset === 1)
    );
  });

// Tests that run on both platforms

const TAB_ROOTS = ['Groups', 'Expenses', 'Settings'];

/** The fixed colors and uncolored texts on screen, with every tab root shown once. */
function tabRootColors() {
  return {
    colors: fixedColors(),
    uncolored: TAB_ROOTS.flatMap((name) => textsWithoutColor(tab(name))),
  };
}

/** The local data screen, in light and then in dark mode, with the database `open` gives. */
async function localDataScreens(
  open: () => Promise<Database>,
  setOpen: (open: () => Promise<Database>) => void,
  find: () => Promise<HostView>,
) {
  const shown = [];
  for (const mode of ['light', 'dark'] as const) {
    fakePhoneAppearance(mode);
    setOpen(open);
    const app = await openApp('/');
    const view = await find();
    shown.push({
      colors: fixedColors(),
      uncolored: textsWithoutColor(),
      background: backgroundBehind(view),
    });
    await endAppProcess(app);
  }
  return shown;
}

/**
 * The SHELL-34.1 tests, which each platform's file runs. `setOpen` replaces how
 * that file's mock opens the phone database.
 */
export function testColorsFollowTheAppearance(
  setOpen: (open: () => Promise<Database>) => void,
) {
  test('[SHELL-34.1] uses colors that follow the appearance on the tab roots and their title bars', async () => {
    await startApp('/settings');
    for (const name of TAB_ROOTS) await tapTab(name);
    const light = tabRootColors();
    await switchPhoneTo('dark');
    const dark = tabRootColors();

    expect(colorsInBoth(light.colors, dark.colors)).toEqual([]);
    expect([...light.uncolored, ...dark.uncolored]).toEqual([]);
  });

  test('[SHELL-34.1] gives the loading screen a background that follows the phone', async () => {
    const [light, dark] = await localDataScreens(
      () => new Promise<Database>(() => undefined),
      setOpen,
      () => screen.findByLabelText('Restoring local data'),
    );

    expect(light.background).toBeDefined();
    expect(dark.background).toBeDefined();
    expect(colorsInBoth(light.colors, dark.colors)).toEqual([]);
  });

  test('[SHELL-34.1] colors the error screen and its two lines for the phone', async () => {
    const [light, dark] = await localDataScreens(
      () => Promise.reject(new Error('cannot open the database')),
      setOpen,
      () => screen.findByText('Unable to Load Local Data'),
    );

    expect(light.background).toBeDefined();
    expect(dark.background).toBeDefined();
    expect(colorsInBoth(light.colors, dark.colors)).toEqual([]);
    expect([...light.uncolored, ...dark.uncolored]).toEqual([]);
  });
}
