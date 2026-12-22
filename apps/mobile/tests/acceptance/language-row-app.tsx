import {
  act,
  fireEvent,
  screen,
  waitFor,
  within,
} from '@testing-library/react-native';
import { asRead } from './ledger-expense-list-app';
import { nameOf } from './ledger-expense-app';
import { settle } from './shell-appearance-app';
import { componentsIn, nativeViews, tab, tabs } from './shell-tabs-app';
import type { MenuFieldProps } from '../../src/ui/menu-field';

// The Language row of Settings (SHELL-92.1), in either interface language. As the rows of Filters
// (ledger-list-filter-app), it is read and pressed on iOS through the props of the ui/ MenuField,
// since only an E2E flow can open a system menu, and on Android through the row's button and the
// sheet it opens.

const onAndroid = () =>
  /-android\.test\./.test(expect.getState().testPath ?? '');

/** The titles of the tabs, left to right, in the language the app shows. */
export const tabTitles = () => tabs().map((each) => String(each.props.title));

/** Everything the Settings tab shows, whatever the language. */
const settings = () => tab(tabTitles()[2]);

const LABELS = ['Language', '語言'];

/** The row's menu, on iOS. */
function rowMenu(): MenuFieldProps {
  const found = componentsIn(
    settings(),
    (type) => typeof type === 'function' && type.name === 'MenuField',
  )
    .map(({ props }) => props as MenuFieldProps)
    .filter(({ label }) => LABELS.includes(label));
  expect({ languageRowsInSettings: found.length }).toEqual({
    languageRowsInSettings: 1,
  });
  return found[0];
}

/** The row's button, on Android. */
function rowButton() {
  const found = within(settings())
    .queryAllByRole('button')
    .filter((button) =>
      LABELS.some((label) => new RegExp(`^${label}[,，]`).test(nameOf(button))),
    );
  expect({ languageRowsInSettings: found.length }).toEqual({
    languageRowsInSettings: 1,
  });
  return found[0];
}

/** What a screen reader reads for the row, such as Language, System. */
export function languageRow(): string {
  if (onAndroid()) return asRead(nameOf(rowButton()));
  const { label, value } = rowMenu();
  const spoken = nativeViews(/./, settings())
    .map(({ props }) => props.accessibilityLabel)
    .concat(
      componentsIn(
        settings(),
        (type) => typeof type === 'function' && type.name === 'MenuOverlay',
      ).map(({ props }) => props.accessibilityLabel),
    )
    .filter((name): name is string => typeof name === 'string')
    .find((name) => name.startsWith(label) && name.endsWith(value));
  return asRead(spoken ?? `${label} is not read aloud with ${value}`);
}

/** The open list on Android: the sheet around the header titled Language, in either language. */
export function languageSheet() {
  const header = LABELS.flatMap((name) =>
    screen.queryAllByRole('header', { name }),
  ).at(-1);
  for (let outer = header?.parent; outer; outer = outer.parent)
    if (String(outer.type) === 'Modal') return outer;
  return undefined;
}

/** Presses the row on Android and waits for its sheet. */
export async function openLanguageSheet() {
  await fireEvent.press(rowButton());
  await waitFor(() => expect(languageSheet()).toBeDefined());
  await settle();
  return languageSheet()!;
}

/** Presses the button named `name` in the open sheet, on Android, which closes it. */
export async function pressInLanguageSheet(name: string) {
  await fireEvent.press(within(languageSheet()!).getByRole('button', { name }));
  await settle();
  await waitFor(() => expect(languageSheet()).toBeUndefined());
}

const isSelected = (view: ReturnType<typeof rowButton>) =>
  view.props.accessibilityState?.selected === true ||
  view.props['aria-selected'] === true;

/** What the row's list holds, top to bottom, as [name, marked as selected]. On Android this opens the sheet and closes it again. */
export async function languageOptions(): Promise<[string, boolean][]> {
  if (!onAndroid()) {
    const { options, selected } = rowMenu();
    return options.map(({ id, name }) => [name, selected.includes(id)]);
  }
  const sheet = await openLanguageSheet();
  const buttons = within(sheet).queryAllByRole('button');
  const closing = buttons
    .map(nameOf)
    .find((name) => /^(Cancel|取消)$/.test(name));
  if (closing === undefined) throw new Error('The sheet has no Cancel');
  const options = buttons
    .filter((button) => nameOf(button) !== closing)
    .map((button): [string, boolean] => [
      asRead(nameOf(button)),
      isSelected(button),
    ]);
  await pressInLanguageSheet(closing);
  return options;
}

/** Chooses the option named `name` in the row's list, as the user does on Settings, and lets what it starts finish. */
export async function chooseLanguage(name: string) {
  if (onAndroid()) {
    await openLanguageSheet();
    await pressInLanguageSheet(name);
    return;
  }
  const { options, onSelect } = rowMenu();
  const option = options.find((candidate) => candidate.name === name);
  if (option === undefined) throw new Error(`The Language row has no ${name}`);
  await act(async () => onSelect(option.id));
  await settle();
}
