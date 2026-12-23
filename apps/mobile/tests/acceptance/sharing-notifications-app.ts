import { Buffer } from 'node:buffer';
import { act, fireEvent, within } from '@testing-library/react-native';
import { isEnabled, isOpen, screenOf, textsOn } from './group-details-app';
import { nameOf } from './ledger-expense-app';
import { received, type Received } from './sharing-app';
import { settle } from './shell-appearance-app';

// The notification section of a shared ledger's Members (GROUPS-215.1): what it shows, the
// switches a test turns as a finger does, and the requests they cause. The API behind
// `fetch` is sharing-app's, which keeps each group's settings, and the system's side is
// sharing-push-app's.

type HostView = ReturnType<typeof screenOf>;

export const TITLE = 'Notifications';
export const NAMES = ['Join Requests', 'New Expenses', 'Repayments'];
export const SAVING = 'Saving…';
export const OFF_NOTE = 'Notifications are turned off in system settings.';
export const OPEN_SETTINGS = 'Open System Settings';
export const NEVER_ASKED = "Notifications aren't turned on yet.";
export const TURN_ON = 'Turn On Notifications';
export const TRY_AGAIN = 'Try Again';
export const UNABLE_TO_SAVE = 'Unable to Save Settings';
export const OFFLINE = 'Connect to the internet and try again.';
export const WENT_WRONG = 'Something went wrong. Try again later.';

/** What the section shows of a phone that changed no setting, once the API has answered. */
export const UNCHANGED = [
  TITLE,
  'Join Requests: on',
  'New Expenses: off',
  'Repayments: on',
];

// The requests

export const notificationsPath = (group: string) =>
  `/groups/${group}/notifications`;

type Sent = Pick<Received, 'method' | 'path'>;

const isAboutSettings = ({ path }: Sent) =>
  /^\/groups\/[^/]+\/notifications/.test(path);

/** Picks a request that reads the settings, for `keepAnswersBack` and the like. */
export const reading = (request: Sent) =>
  isAboutSettings(request) && request.method === 'GET';

/** Picks a request that changes the settings. */
export const changing = (request: Sent) =>
  isAboutSettings(request) && request.method !== 'GET';

/** The requests about notification settings the API received since `from`: each one's method, path and body, if it has one. */
export const settingsRequests = (from = 0) =>
  received()
    .slice(from)
    .filter(isAboutSettings)
    .map(({ method, path, body }) =>
      body.length > 0
        ? [
            method,
            path,
            JSON.parse(Buffer.from(body).toString('utf8')) as unknown,
          ]
        : [method, path],
    );

// The section

/** Members, which its title bar names in the app's language (SHARING-470.1). */
const members = () => (isOpen('成員') ? '成員' : 'Members');

const isOn = ({ props }: HostView) =>
  props.value === true ||
  props.on === true ||
  props.accessibilityState?.checked === true ||
  props['aria-checked'] === true;

/** Whether a switch can be turned. Android's native switch says so in `enabled`. */
const canBeTurned = (view: HostView) =>
  isEnabled(view) &&
  view.props.disabled !== true &&
  view.props.enabled !== false;

/** Every switch in Members, or in `root`, found as splitSwitch of ledger-group-expense-app finds the form's. */
export const switches = (root = screenOf(members())) =>
  root.queryAll(
    (view) =>
      typeof view.type === 'string' &&
      (view.props.accessibilityRole === 'switch' ||
        view.props.role === 'switch'),
  );

/** The switches in `root`, such as a tab whose Members is not the only one, as `section` writes them. */
export const switchesIn = (root: HostView) =>
  switches(root).map((view) => `${nameOf(view)}: ${isOn(view) ? 'on' : 'off'}`);

/**
 * What the section shows, top to bottom: its texts, a row that has a switch as `<name>: on`
 * or `<name>: off`, with `, disabled` when it cannot be turned, and a button in square
 * brackets. Empty when Members has no such title. Fails when a switch has no name or one
 * that is no row's.
 */
export function section() {
  const texts = textsOn(members());
  const start = texts.lastIndexOf(members() === 'Members' ? TITLE : '通知');
  const found = switches();
  const buttons = screenOf(members())
    .queryAll(
      (view) =>
        view.props.accessibilityRole === 'button' ||
        view.props.role === 'button',
    )
    .map(nameOf);
  const lines = start < 0 ? [] : texts.slice(start);
  const shown = lines.map((line) => {
    const index = found.findIndex((view) => nameOf(view) === line);
    if (index < 0) return buttons.includes(line) ? `[${line}]` : line;
    const [view] = found.splice(index, 1);
    return `${line}: ${isOn(view) ? 'on' : 'off'}${canBeTurned(view) ? '' : ', disabled'}`;
  });
  if (found.length > 0) {
    throw new Error(`A switch of no row: ${found.map(nameOf).join(' / ')}`);
  }
  return shown;
}

function switchNamed(name: string) {
  const found = switches().filter((view) => nameOf(view) === name);
  if (found.length !== 1) {
    throw new Error(`Expected one ${name} switch, found ${found.length}`);
  }
  return found[0];
}

/**
 * Turns switches of Members in one moment, before the app has drawn what the first one
 * changes, as fingers on a busy phone do. The native switch reports a change, and none
 * while it is disabled.
 */
export async function turnTogether(...turns: [name: string, on: boolean][]) {
  const reported = turns
    .map(([name, on]) => ({ view: switchNamed(name), on }))
    .filter(({ view }) => canBeTurned(view));
  await act(async () => {
    for (const { view, on } of reported) {
      if (typeof view.props.onChange === 'function') {
        void fireEvent(view, 'change', { nativeEvent: { value: on } });
      } else void fireEvent.press(view);
    }
  });
  await settle();
}

/** Turns one switch of Members on or off. */
export const turn = (name: string, on: boolean) => turnTogether([name, on]);

/** Presses a button of the section, such as Open System Settings. */
export async function pressInSection(name: string) {
  const [button] = within(screenOf(members())).queryAllByRole('button', {
    name,
  });
  if (button === undefined) throw new Error(`No ${name} in Members`);
  await fireEvent.press(button);
  await settle();
}
