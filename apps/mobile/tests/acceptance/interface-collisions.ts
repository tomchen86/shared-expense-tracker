import { fireEvent, screen } from '@testing-library/react-native';
import { openCategories } from './categories-icon-app';
import {
  addCategory,
  addExpense,
  barControl,
  categoryNamed,
  presentedScreen,
  setAppLanguage,
  startExpenses,
} from './ledger-expense-app';
import { linesIn } from './ledger-expense-list-app';
import { leaveAndComeBack } from './ledger-list-period-app';
import { openInsights } from './insights-app';
import { navigationBars } from './shell-tabs-app';
import { settle } from './shell-appearance-app';

// Left to right: the label, the stored name and the only expense in its group.
const simple = [
  ['購物（預設）', 'Shopping', 'Coffee'],
  ['購物', '購物', 'Tea'],
];
const numbered = [
  ['購物（預設 3）', 'Shopping', 'Coffee'],
  ['購物', '購物', 'Tea'],
  ['購物（預設）', '購物（預設）', 'Bus'],
  ['購物（預設 2）', '購物（預設 2）', 'Lunch'],
];
const hole = [
  ['購物（預設 2）', 'Shopping', 'Coffee'],
  ['購物', '購物', 'Tea'],
  ['購物（預設）', '購物（預設）', 'Bus'],
  ['購物（預設 3）', '購物（預設 3）', 'Lunch'],
];

const examples = (rows: string[][], chinese = true) =>
  rows.map(([label, name, title]) => ({
    label,
    chinese,
    name,
    title,
    rows,
    labels: rows.map(([text]) => text),
  }));
export const pickerCases = [
  ...examples(simple),
  ...examples(numbered),
  examples(hole)[0],
];
export const rowCases = [
  ...examples(simple),
  ...examples(numbered),
  ...examples(
    [
      ['Shopping', 'Shopping', 'Coffee'],
      ['購物', '購物', 'Tea'],
    ],
    false,
  ),
];
type RowCase = (typeof rowCases)[number];
export const customNames = async (rows: string[][]) => {
  for (const [, name] of rows.slice(1)) await addCategory(name);
};
export const numberedRows = numbered;
export const extraFilters = examples(numbered);
export const gapInNumbers = hole;
const zh = () => leaveAndComeBack(() => setAppLanguage('zh-Hant'));

export async function editFromRow(
  { rows, label, name, labels, chinese }: RowCase,
  read: () => Promise<{ id: string; name: string }[]>,
) {
  await startExpenses();
  await customNames(rows);
  const id = (await categoryNamed(name)).id;
  const before = await read();
  expect(before.map((row) => row.id)).toContain(id);
  await openCategories();
  if (chinese) await zh();
  const buttons = screen
    .queryAllByRole('button')
    .filter((v) => /^(購物|Shopping)/u.test(v.props.accessibilityLabel ?? ''));
  const shown = buttons.map((v) => [v.props.accessibilityLabel, linesIn(v)]);
  const target = buttons.find((v) => v.props.accessibilityLabel === label);
  if (target) await fireEvent.press(target);
  await settle();
  const field = screen.queryByDisplayValue(/.+/);
  const initial = field?.props.value;
  if (field) await fireEvent.changeText(field, 'Books');
  await settle();
  // Still inspect which row a tap edits if only the action name is wrong.
  const action = chinese ? '儲存' : 'Save';
  const findAction = (text: string) =>
    screen.queryAllByRole('button', { name: text }).at(-1) ??
    navigationBars()
      .flatMap((bar) => barControl(bar, text) ?? [])
      .at(-1);
  const button = findAction(action);
  const save = button ?? findAction('Save');
  if (save) {
    if ('press' in save) await save.press();
    else await fireEvent.press(save);
  }
  await settle();
  const after = await read();
  expect({
    shown,
    count: buttons.length,
    labeled: !!button,
    initial,
    saved: after,
  }).toEqual({
    shown: expect.arrayContaining(
      labels.map((text) => [text, expect.arrayContaining([text])]),
    ),
    count: labels.length,
    labeled: true,
    initial: chinese && name === 'Shopping' ? '購物' : name,
    saved: before.map((row) =>
      row.id === id ? { ...row, name: 'Books' } : row,
    ),
  });
}

export async function inspectEqualRows({
  rows,
  label,
  name,
  title,
  labels,
  chinese,
}: RowCase) {
  const app = await startExpenses();
  await customNames(rows);
  for (const [, category, expense] of rows)
    await addExpense({ category, title: expense, amount: '2' });
  await openInsights();
  if (chinese) await zh();
  const buttons = screen.queryAllByRole('button').filter((v) => {
    const lines = linesIn(v);
    return (
      /購物|Shopping/u.test(lines[0] ?? '') &&
      lines.some((line) => line.includes('2.00'))
    );
  });
  const spoken = buttons.map((v) => String(v.props.accessibilityLabel ?? ''));
  const pairs = buttons.map((v) => [linesIn(v)[0], v.props.accessibilityLabel]);
  const target = buttons.find((v) => linesIn(v)[0] === label);
  if (target) await fireEvent.press(target);
  await settle();
  const key = app.getSearchParams().categoryKey;
  const bar = navigationBars()
    .filter((b) => /購物|Shopping/u.test(b.props.title ?? ''))
    .at(-1);
  const detail = bar && presentedScreen(bar);
  const cards = detail
    ? linesIn(detail).filter((t) => rows.some(([, , expense]) => expense === t))
    : [];
  expect({
    pairs,
    count: buttons.length,
    distinct: new Set(spoken).size,
    key: typeof key === 'string' ? decodeURIComponent(key) : key,
    cards,
  }).toEqual({
    pairs: expect.arrayContaining(
      labels.map((text) => [
        text,
        expect.stringMatching(new RegExp('^' + text + '(?!（).*2[.]00', 'u')),
      ]),
    ),
    count: labels.length,
    distinct: labels.length,
    key: name === 'Shopping' ? 'category:shopping' : 'category:' + name,
    cards: [title],
  });
}

const combined = [
  ['購物／Shopping（合併 3）', 'Shopping', ['Coffee', 'Tea']],
  ['購物／Shopping', '購物／Shopping', ['Bus']],
  ['購物／Shopping（合併）', '購物／Shopping（合併）', ['Lunch']],
  ['購物／Shopping（合併 2）', '購物／Shopping（合併 2）', ['Postage']],
] as const;
// Select each neighbor as well as the three possible combined labels.
// When only the bare label is taken, there is no reason to add a number.
const combinedControls = [
  ['購物／Shopping（合併）', 2],
  ['購物／Shopping（合併 2）', 3],
] as const;
export const mixedCases = [
  ...combined.map(([label, key, titles]) => ({
    label,
    key,
    titles,
    size: combined.length,
    choices: combined.map((row) => row[0]),
  })),
  ...combinedControls.map(([label, size]) => ({
    label,
    key: 'Shopping',
    titles: ['Coffee', 'Tea'],
    size,
    choices: [label, ...combined.slice(1, size).map((row) => row[0])],
  })),
];
export const mixedTitles = ['Coffee', 'Tea', 'Bus', 'Lunch', 'Postage'];
export async function addMatchingLabels(size: number) {
  for (const [, name, titles] of combined.slice(1, size)) {
    await addCategory(name);
    await addExpense({ category: name, title: titles[0], amount: '2' });
  }
}
