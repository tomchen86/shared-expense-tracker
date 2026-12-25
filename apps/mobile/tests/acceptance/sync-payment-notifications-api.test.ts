import { Buffer } from 'node:buffer';
import { A_PAYMENT } from './payment-notifications-app';
import { addExpense, mark, sent, sync, twoPhones } from './sync-loop-app';
import {
  contentFor,
  endSnapshotWorld,
  sentSnapshot,
  startSnapshotWorld,
  uploadedChunks,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app): what a phone that has a
// recorded payment (LEDGER-694.1) puts in the snapshot of a shared ledger. What its events and
// its other requests hold is in sync-payment-notifications.test.tsx.

jest.mock(
  'expo-secure-store',
  () =>
    jest
      .requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .secureStoreOfStartingPhone(),
  { virtual: true },
);

jest.mock(
  'expo-crypto',
  () =>
    jest.requireActual<typeof import('./sync-loop-app')>('./sync-loop-app')
      .randomSource,
  { virtual: true },
);

jest.mock('../../src/storage/expo', () => ({}));
jest.mock('../../src/storage/expo-files', () => ({}));

beforeEach(startSnapshotWorld);
afterEach(endSnapshotWorld);

/** The words of `A_PAYMENT` that nothing else on the phones has. */
const WORDS = [
  'com.example.bank',
  'Everyday Card',
  'Bean Bar',
  'You paid',
  '4.50',
];

test('[SYNC-576.2] puts nothing of a recorded payment in a snapshot', async () => {
  const { a, b, key } = await twoPhones();
  await a.database.exec(A_PAYMENT);
  await addExpense(a, { title: 'Dinner' });
  const from = mark();
  await sync(a);

  await sentSnapshot(a, b);

  expect(uploadedChunks(from).length).toBeGreaterThan(0);
  const content = JSON.stringify(await contentFor(b, key));
  // The texts are looked for where the expense is found, and in the requests as they are.
  expect(content).toContain('Dinner');
  const requests = sent()
    .slice(from)
    .map(
      ({ body, ...request }) =>
        `${JSON.stringify(request)}\n${Buffer.from(body ?? '').toString('utf8')}`,
    );
  expect(requests.length).toBeGreaterThan(1);
  const everything = [content, ...requests].join('\n');
  expect(WORDS.filter((word) => everything.includes(word))).toEqual([]);
});
