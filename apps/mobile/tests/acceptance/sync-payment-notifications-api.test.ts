import { Buffer } from 'node:buffer';
import { A_PAYMENT } from './payment-notifications-app';
import { addExpense, mark, sent, sync, twoPhones } from './sync-loop-app';
import {
  contentFor,
  endSnapshotWorld,
  recordWith,
  sentSnapshot,
  startSnapshotWorld,
  uploadedChunks,
} from './sync-snapshot-app';

// Runs in Node against the real API (sync-loop-app, sync-snapshot-app): what a phone that has a
// recorded payment (LEDGER-694.1) puts in the snapshot of a shared ledger. What its events and
// its other requests hold is in sync-payment-notifications.test.tsx, and in
// sync-entered-payment.test.tsx for a payment that was entered or dismissed. No screen runs here,
// so what became of a payment is written with SQL.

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

test('[SYNC-578.1] [SYNC-576.2] has an expense that entered a payment in a snapshot as one typed in by hand, and nothing of what became of a payment', async () => {
  const { a, b, key } = await twoPhones();
  const DISMISSED = '5b2f3c8e-1d47-4a60-9c3b-000000000002';
  const ENTERED = '5b2f3c8e-1d47-4a60-9c3b-000000000003';
  // Two notifications of Wallet, whose title and place no expense has.
  for (const [id, shop, amount] of [
    [DISMISSED, 'Corner Books, Newtown', '$7.00'],
    [ENTERED, 'Bean Bar, Newtown', '$4.50'],
  ])
    await a.database.run(
      `INSERT INTO recorded_payments (id, arrivedAt, utcOffsetMinutes, regionCurrency, system, app,
          title, subtitle, body)
        VALUES (?, 1795329120250, 660, 'USD', 'ios', 'Wallet', 'Everyday Card', ?, ?)`,
      [id, shop, amount],
    );
  const store = {
    name: 'Bean Bar',
    address: null,
    latitude: null,
    longitude: null,
  };
  for (const date of ['2026-11-17', '2026-11-18'])
    await addExpense(a, { title: 'Bean Bar', amountMinor: 450, date, store });
  await a.database.run(
    'INSERT INTO dismissed_payments (recordedPaymentId) VALUES (?)',
    [DISMISSED],
  );
  await a.database.run(
    `INSERT INTO entered_payments (recordedPaymentId, expenseId)
      SELECT ?, id FROM expenses WHERE date = '2026-11-18'`,
    [ENTERED],
  );
  const marks = await a.database.all<{ expenseId: string }>(
    'SELECT expenseId FROM entered_payments',
  );
  expect(marks).toHaveLength(1);
  const from = mark();
  await sync(a);

  await sentSnapshot(a, b);

  expect(uploadedChunks(from).length).toBeGreaterThan(0);
  const snapshot = await contentFor(b, key);
  const withoutDay = (date: string) => {
    const record = recordWith(snapshot, 'expense', 'date', date)!;
    return {
      ...record,
      id: '',
      created: '',
      units: Object.fromEntries(
        Object.entries(record.units)
          .filter(([unit]) => unit !== 'date')
          .map(([unit, held]) => [unit, { ...held, stamp: '' }]),
      ),
    };
  };
  expect(recordWith(snapshot, 'expense', 'date', '2026-11-18')!.id).toBe(
    marks[0].expenseId,
  );
  expect(withoutDay('2026-11-18')).toEqual(withoutDay('2026-11-17'));
  expect(withoutDay('2026-11-18').units).toMatchObject({
    title: { value: 'Bean Bar' },
    store: { value: store },
    money: { value: { amountMinor: 450, currency: 'USD' } },
  });
  const everything = [
    JSON.stringify(snapshot),
    ...sent()
      .slice(from)
      .map(
        ({ body, ...request }) =>
          `${JSON.stringify(request)}\n${Buffer.from(body ?? '').toString('utf8')}`,
      ),
  ].join('\n');
  const words = [DISMISSED, ENTERED, 'Everyday Card', 'Newtown', 'Corner'];
  expect(words.filter((word) => everything.includes(word))).toEqual([]);
});
