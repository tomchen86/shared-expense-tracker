import { act, render, screen } from '@testing-library/react-native';
import { useEffect } from 'react';
import { Text } from 'react-native';
import {
  AccountProvider,
  useAccount,
} from '../../src/accounts/account-provider';
import { readCurrentNote } from '../../src/accounts/noted-sign-in';
import type { Database } from '../../src/storage';

// What the secure store said before the local data was replaced, which comes only after that: the
// acceptance tests' secure store answers in the order it was asked.

jest.mock('../../src/accounts/noted-sign-in');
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

function Shown() {
  const { signedIn, look } = useAccount();
  useEffect(() => void look(), [look]);
  return <Text>{String(signedIn)}</Text>;
}

/** As the app does it: what is inside starts again with the data, and the provider stays. */
const app = (starts: number) => (
  <AccountProvider database={database} starts={starts}>
    <Shown key={starts} />
  </AccountProvider>
);

test('shows nothing of the old data once it is replaced, nor what was read of it late', async () => {
  const answers: ((note: Note) => void)[] = [];
  jest
    .mocked(readCurrentNote)
    .mockImplementation(() => new Promise((resolve) => answers.push(resolve)));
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
