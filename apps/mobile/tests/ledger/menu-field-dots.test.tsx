import { render, screen } from '@testing-library/react-native';
import { MenuField } from '../../src/ui/menu-field';

// A system menu keeps an image's color, but ignores a symbol's (menu-field.ios.tsx).

jest.mock('expo-asset', () => ({
  useAssets: (image: { testUri: string }) => [
    [{ localUri: `file:///${image.testUri.split('/').pop()}` }],
  ],
}));

const images = () =>
  screen.container
    .queryAll((view) => typeof view.props.uiImage === 'string')
    .map((view) => view.props.uiImage);

async function showOptions(colors: (string | undefined)[]) {
  await render(
    <MenuField
      title="Category"
      label="Category"
      value="Food"
      options={colors.map((color, index) => ({
        id: String(index),
        name: `Option ${index}`,
        color,
      }))}
      selected={['0']}
      onSelect={() => {}}
    />,
  );
}

test('puts a dot image of its color before an option', async () => {
  await showOptions(['#D81B60', '#1E88E5']);

  expect(images()).toEqual(['file:///D81B60.png', 'file:///1E88E5.png']);
});

test('finds the image of a color in any case', async () => {
  await showOptions(['#d81b60']);

  expect(images()).toEqual(['file:///D81B60.png']);
});

// A system menu draws the second text of an item's label under the first, but not in a Picker's
// option: a menu with a second line is made of toggles, in a section so that the menu draws
// its divider after them (menu-field.ios.tsx).
const toggles = () =>
  screen.container.queryAll(
    (view) =>
      typeof view.props.isOn === 'boolean' &&
      typeof view.props.onIsOnChange === 'function' &&
      view.parent?.props.onIsOnChange !== view.props.onIsOnChange,
  );
const textsOf = (view: ReturnType<typeof toggles>[number]) =>
  view
    .queryAll((inner) => typeof inner.props.text === 'string')
    .map((inner) => inner.props.text);

/** The section a view of the menu is in, or null: a section holds what it shows in a slot named "content". */
function sectionOf(view: ReturnType<typeof toggles>[number]) {
  for (let above = view.parent; above; above = above.parent)
    if (above.props.name === 'content') return above.parent;
  return null;
}

async function showStores(selected: string[], onSelect = jest.fn()) {
  await render(
    <MenuField
      title="Store"
      label="Store"
      value="None"
      options={[
        { id: 'a', name: 'Starbucks', detail: 'No. 68, Xinyi Road' },
        { id: 'b', name: 'Starbucks', detail: 'No. 7, Zhongshan Road' },
        { id: 'c', name: 'Night market stall' },
      ]}
      selected={selected}
      onSelect={onSelect}
    />,
  );
  return onSelect;
}

test('gives an option with a second line two texts, and one without a single text', async () => {
  await showStores(['b']);

  expect(toggles().map(textsOf)).toEqual([
    ['Starbucks', 'No. 68, Xinyi Road'],
    ['Starbucks', 'No. 7, Zhongshan Road'],
    ['Night market stall'],
  ]);
  expect(toggles().map((view) => view.props.isOn)).toEqual([
    false,
    true,
    false,
  ]);
});

test('puts the options of a menu with second lines in one section, with its action after it', async () => {
  await render(
    <MenuField
      title="Store"
      label="Store"
      value="None"
      options={[
        { id: 'a', name: 'Starbucks', detail: 'No. 68, Xinyi Road' },
        { id: 'b', name: 'Starbucks', detail: 'No. 7, Zhongshan Road' },
      ]}
      selected={[]}
      onSelect={() => {}}
      action={{ label: 'Search Stores…', onPress: () => {} }}
    />,
  );

  const sections = new Set(toggles().map((view) => sectionOf(view)));
  expect(sections.size).toBe(1);
  const [section] = sections;
  expect(section).not.toBeNull();
  const action = screen.container.queryAll(
    (view) => view.props.label === 'Search Stores…',
  )[0];
  expect(action).toBeDefined();
  expect(sectionOf(action)).toBeNull();
});

test('chooses the option pressed in a menu with second lines, and nothing on the one already chosen', async () => {
  const onSelect = await showStores(['b']);
  const press = (index: number, isOn: boolean) =>
    toggles()[index].props.onIsOnChange({ nativeEvent: { isOn } });

  press(1, false);
  expect(onSelect).not.toHaveBeenCalled();

  press(0, true);
  expect(onSelect).toHaveBeenCalledTimes(1);
  expect(onSelect).toHaveBeenCalledWith('a');
});

test('keeps a menu with no second line a picker of single texts', async () => {
  await showOptions([undefined, undefined]);

  expect(toggles()).toEqual([]);
});

test('puts none before an option with no color, or one outside the palette', async () => {
  await showOptions([undefined, '#123456']);

  expect(images()).toEqual([]);
});
