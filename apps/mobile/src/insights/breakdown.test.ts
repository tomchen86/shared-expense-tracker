import { CATEGORY_COLORS } from '@shared-expense/domain';
import type { ExpenseView } from '../ledger/use-expenses';
import { translate } from '../ui/i18n';
import { compareLabels } from '../ui/i18n/formats';
import { inRows, rowOf, type Breakdown } from './breakdown';

const members = [
  { id: 'm1', userId: 'you', name: 'Taylor' },
  { id: 'm2', userId: null, name: 'Casey' },
  { id: 'm3', userId: null, name: 'Avery' },
];

const expense = (view: object) =>
  ({
    spaceId: 'group',
    group: { name: 'Brisbane' },
    members,
    payments: [],
    categorySnapshot: { id: 'c', name: 'Other', color: '#000000' },
    ...view,
  }) as unknown as ExpenseView;

const row = (
  view: object,
  breakdown: Exclude<Breakdown, 'categories'>,
  tag = 'en-US',
) => rowOf(expense(view), breakdown, 'you', compareLabels(tag), translate(tag));

const paidBy = (...participants: string[]) => ({
  payments: participants.map((participant) => ({ participant })),
});

test('a missing store is a row of its own beside a store called No Store', () => {
  const missing = row({ store: undefined }, 'stores');
  const named = row({ store: { name: 'No Store' } }, 'stores');
  expect(missing.name).toBe('No Store');
  expect(named.name).toBe('No Store');
  expect(missing.id).not.toBe(named.id);
  expect(row({ store: { name: 'null' } }, 'stores').id).not.toBe(missing.id);
  expect(row({}, 'stores', 'zh-TW').name).toBe('未指定商店');
});

test('your own ledger has a name of its own, and each group is one row', () => {
  expect(row({ group: undefined, spaceId: 'you' }, 'ledgers')).toEqual({
    id: 'you',
    name: 'Personal',
  });
  expect(row({}, 'ledgers')).toEqual({ id: 'group', name: 'Brisbane' });
});

test('the same payers are one row whatever their order, you first and then by name', () => {
  const one = row(paidBy('m2', 'm1', 'm3'), 'payers');
  expect(one.name).toBe('You + Avery + Casey');
  expect(row(paidBy('m3', 'm2', 'm1'), 'payers')).toEqual(one);
  expect(row(paidBy('m2', 'm2'), 'payers').name).toBe('Casey');
  // One who is no member any more keeps an ID for a name.
  expect(row(paidBy('gone'), 'payers').name).toBe('gone');
});

test('gives each row a color by first appearance, and No Store the first in order', () => {
  const stores = ['Oak', undefined, 'Elm', 'Oak'].map((name) =>
    expense({ store: name === undefined ? undefined : { name } }),
  );
  const colors = inRows(stores, (view) =>
    rowOf(view, 'stores', 'you', compareLabels('en-US'), translate('en-US')),
  ).map(({ categorySnapshot }) => categorySnapshot.color);
  expect(colors[3]).toBe(colors[0]);
  expect(new Set(colors).size).toBe(3);
  expect(colors[1]).toBe([...CATEGORY_COLORS].sort()[0]);
  // More rows than colors start over, without the one of No Store.
  const many = inRows(
    Array.from({ length: CATEGORY_COLORS.length + 2 }, (_, index) =>
      expense({ spaceId: String(index) }),
    ),
    ({ spaceId: id }) => ({ id, name: id }),
  ).map(({ categorySnapshot }) => categorySnapshot.color);
  expect(many).not.toContain(colors[1]);
  expect(many[CATEGORY_COLORS.length - 1]).toBe(many[0]);
});
