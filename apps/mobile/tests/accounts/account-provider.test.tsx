import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Alert, Text } from 'react-native';
import {
  AccountProvider,
  useAccount,
} from '../../src/accounts/account-provider';
import { readCurrentNote } from '../../src/accounts/noted-sign-in';
import { signOut } from '../../src/accounts/sign-in';
import type { Database } from '../../src/storage';

// What the secure store said before the local data was replaced, which comes only after that: the
// acceptance tests' secure store answers in the order it was asked. And whom "Sign Out" signs out,
// whatever a later look says before the user has answered.

jest.mock('../../src/accounts/noted-sign-in');
jest.mock('../../src/accounts/sign-in');
jest.mock('../../src/accounts/apple', () => ({}));

type Note = Awaited<ReturnType<typeof readCurrentNote>>;

const NOTE: Note = {
  provider: 'apple',
  subject: 'sub',
  signedInAtMs: 0,
  taken: true,
  deviceId: 'one',
};

const database = {} as Database;

let account: ReturnType<typeof useAccount>;

function Shown() {
  account = useAccount();
  const { signedIn, look } = account;
  useEffect(() => void look(), [look]);
  return <Text>{String(signedIn)}</Text>;
}

beforeEach(() => {
  jest.clearAllMocks();
  jest.mocked(signOut).mockResolvedValue(undefined);
});

/** As the app does it: what is inside starts again with the data, and the provider stays. */
const app = (starts: number) => (
  <AccountProvider database={database} starts={starts}>
    <Shown key={starts} />
  </AccountProvider>
);

/** From now on each look is answered when, and with what, the test says. */
function holdLooks() {
  const answers: ((note: Note | Promise<Note>) => void)[] = [];
  jest
    .mocked(readCurrentNote)
    .mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
  return answers;
}

test('shows nothing of the old data once it is replaced, nor what was read of it late', async () => {
  const answers = holdLooks();
  await render(app(0));
  await act(async () => answers[0](NOTE));
  expect(screen.getByText('true')).toBeTruthy();

  await screen.rerender(app(1));

  expect(screen.getByText('undefined')).toBeTruthy();
  await screen.rerender(app(2));
  await act(async () => answers[2](null));
  await act(async () => answers[1](NOTE));
  expect(screen.getByText('false')).toBeTruthy();
});

const OTHER: Note = { ...NOTE, deviceId: 'another' };

/** "Sign Out" is tapped on the page as it is now. Resolves with what answers the alert with it. */
async function asksToSignOut() {
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
  await act(async () => account.signOut());
  const button = alert.mock.calls[0][2]!.find(
    ({ text }) => text === 'Sign Out',
  );
  return () => act(async () => button!.onPress!());
}

test.each<[string, () => Note | Promise<Note>]>([
  ['has found another device ID', () => OTHER],
  ['has found nobody signed in', () => null],
  ['has failed', () => Promise.reject(new Error('Cannot read'))],
])(
  'signs out the one that was shown at the tap when a look %s before the answer',
  async (_, found) => {
    const answers = holdLooks();
    await render(app(0));
    await act(async () => answers[0](NOTE));
    const confirm = await asksToSignOut();
    await act(async () => void account.look());
    await act(async () => answers[1](found()));

    await confirm();

    expect(jest.mocked(signOut).mock.calls).toEqual([[database, 'one']]);
  },
);

test('signs out the one that the later of two looks has found, whichever ends first', async () => {
  const answers = holdLooks();
  await render(app(0));
  await act(async () => void account.look());
  await act(async () => answers[1](OTHER));
  await act(async () => answers[0](NOTE));

  await (
    await asksToSignOut()
  )();

  expect(jest.mocked(signOut).mock.calls).toEqual([[database, 'another']]);
});
