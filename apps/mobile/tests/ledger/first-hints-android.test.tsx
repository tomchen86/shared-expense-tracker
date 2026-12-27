import { StyleSheet } from 'react-native';
import { within } from '@testing-library/react-native';
import { Stack } from 'expo-router';
import { renderRouter } from 'expo-router/testing-library';
import { HeaderActions } from '../../src/ui/header-actions.android';
import type { Seed } from '../../src/shell/e2e-seed';
import {
  newPhone,
  removePhones,
  resetPhones,
  startOn,
  takePhone,
  writeData,
  type Phone,
} from '../acceptance/backup-app';
import {
  GROUP_ACTIONS,
  barTitled,
  openGroup,
} from '../acceptance/group-details-app';
import { resetPhone } from '../acceptance/ledger-expense-app';
import {
  allowReads,
  phoneDatabaseWithReads,
} from '../acceptance/ledger-expense-list-app';
import { letAllGo, resetScanner } from '../acceptance/receipt-scanner-stand-in';
import { INVITE_HINT, comesToRest, hints } from '../acceptance/scan-hint-app';
import {
  fakePhoneAppearance,
  fakeReduceTransparency,
  settle,
} from '../acceptance/shell-appearance-app';
import { nativeViews } from '../acceptance/shell-tabs-app';

// What the acceptance tests of the hints that say what can be done leave open on Android: where the
// tooltip at "Group actions" stands, which decides whether a narrow screen has room for it. On phones on which no hint has shown, on 2026-11-18.

let mockOpen: () => ReturnType<typeof phoneDatabaseWithReads>;

jest.mock('../../src/storage/expo', () => ({
  openPhoneDatabase: async () => mockOpen(),
}));

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('../acceptance/receipt-scanner-stand-in'),
);

// Not virtual, as in the expense form's acceptance tests.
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

// The symbol font is not there to draw the icons with.
jest.mock('expo-symbols', () => ({
  ...jest.requireActual('expo-symbols'),
  unstable_getMaterialSymbolSourceAsync: async (symbol: string) => ({
    uri: `material-symbol:${symbol}`,
  }),
}));

let phone: Phone;

beforeEach(() => {
  jest.clearAllMocks();
  resetPhones();
  resetPhone();
  resetScanner();
  allowReads();
  fakePhoneAppearance('light');
  fakeReduceTransparency(false);
  phone = newPhone();
  mockOpen = () => phoneDatabaseWithReads(phone.database);
});

afterEach(async () => {
  letAllGo();
  await settle();
  jest.restoreAllMocks();
  await removePhones();
});

const BRISBANE: Seed = { name: 'Taylor', groups: [{ name: 'Brisbane' }] };

async function start(seed: Seed, url = '/') {
  takePhone(phone);
  await writeData(phone, { ...seed, firstHints: true });
  await startOn(phone, { url });
}

/** The right edge of the place of the one tooltip in the bar, against that of the row it lies in. */
function rightOfThePlace(bar: string) {
  const tooltips = nativeViews(/ExpoUI/, barTitled(bar)).filter(
    ({ props }) => 'tooltipShown' in props,
  );
  expect(tooltips).toHaveLength(1);
  let cover = tooltips[0];
  while (cover.props.pointerEvents !== 'none') cover = cover.parent!;
  const buttons = within(cover.parent!).getAllByRole('button');
  expect(buttons.at(-1)!.props.accessibilityLabel).toMatch(GROUP_ACTIONS);
  return StyleSheet.flatten(cover.props.style).right;
}

// The button of the search is 48 dp wide. Without it in the tooltip's place, 320 dp would run off a screen
// of 360 dp; and where a bar has none, the place would itself run off the screen.
test('the place of the hint at Group actions reaches over the button of the search', async () => {
  await start(BRISBANE, '/groups');
  await openGroup('Brisbane');
  await comesToRest();
  expect(hints()).toEqual([INVITE_HINT]);
  expect(rightOfThePlace('Brisbane')).toBe(-48);
});

test('the place of a hint at a menu ends with the row where the bar has no search', async () => {
  const hint = { text: 'Open me.', shows: true, onShow() {}, onEnd() {} };
  const menu = { label: 'Group actions', actions: [], hint };
  await renderRouter({
    _layout: () => <Stack screenOptions={{ title: 'Trip' }} />,
    index: () => <HeaderActions menu={menu} />,
  });
  await settle();
  expect(hints()).toEqual(['Open me.']);
  expect(rightOfThePlace('Trip')).toBe(0);
});
