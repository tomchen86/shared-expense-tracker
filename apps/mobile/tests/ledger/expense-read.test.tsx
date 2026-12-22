import { Text } from 'react-native';
import { act, render, screen } from '@testing-library/react-native';
import { notifyExpensesChanged } from '../../src/ledger/expenses';
import { useExpenseRead } from '../../src/ledger/use-expenses';
import type { Database } from '../../src/storage';

const mockDatabase = {} as Database;
jest.mock('../../src/shell', () => ({
  useLocalDatabase: () => mockDatabase,
  useLocalIdentity: () => ({
    userId: 'you',
    personalSpaceId: 'personal',
    personalParticipantId: 'participant',
  }),
}));
jest.mock('expo-router/react-navigation', () => ({
  ...jest.requireActual<object>('expo-router/react-navigation'),
  useIsFocused: () => true,
}));

/** The reads asked for, in order, each of which the test answers or fails. */
let reads: PromiseWithResolvers<string>[];

function Shown() {
  const { data } = useExpenseRead('expenses', () => {
    const read = Promise.withResolvers<string>();
    reads.push(read);
    return read.promise;
  });
  return <Text>{data ?? 'Reading'}</Text>;
}

beforeEach(() => {
  reads = [];
});

test('a read that a later one replaced changes nothing, whether it fails or ends last', async () => {
  await render(<Shown />);
  await act(async () => notifyExpensesChanged(mockDatabase));
  await act(async () => notifyExpensesChanged(mockDatabase));
  expect(reads).toHaveLength(3);

  await act(async () => reads[0].reject(new Error('The first read failed')));
  expect(screen.getByText('Reading')).toBeTruthy();
  await act(async () => reads[2].resolve('Third'));
  await act(async () => reads[1].resolve('Second'));
  expect(screen.getByText('Third')).toBeTruthy();
});
