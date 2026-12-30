import { render } from '@testing-library/react-native';
import { HeaderSearch } from '../../src/ui/header-search';
import { Switch } from '../../src/ui/switch';
import { colorsForScheme } from '../../src/ui/theme';
import {
  fakePhoneAppearance,
  switchPhoneTo,
} from '../acceptance/shell-appearance-app';
import { nativeViews } from '../acceptance/shell-tabs-app';

// Android's own controls keep the colors of the appearance they were first drawn in, unless the
// app gives them theirs. Only a device shows what they then draw.

let mockSearch: Record<string, unknown>;
jest.mock('expo-router', () => ({
  Stack: {
    SearchBar: (props: Record<string, unknown>) => {
      mockSearch = props;
      return null;
    },
  },
  useFocusEffect: () => undefined,
}));

const switchColors = () =>
  nativeViews(/^AndroidSwitch$/).map(({ props }) => [
    props.thumbTintColor,
    props.trackTintColor,
  ]);

test('gives each switch the colors of its state in the appearance the app has now', async () => {
  fakePhoneAppearance('light');
  await render(
    <>
      <Switch value={false} />
      <Switch value />
      <Switch value disabled />
    </>,
  );
  const light = switchColors();
  expect(light).toEqual([
    ['#f1f1f1', 'rgba(0, 0, 0, 0.3)'],
    ['#008577', 'rgba(0, 133, 119, 0.3)'],
    ['#bdbdbd', 'rgba(0, 0, 0, 0.1)'],
  ]);

  await switchPhoneTo('dark');
  expect(switchColors()).toEqual([
    ['#bdbdbd', 'rgba(255, 255, 255, 0.3)'],
    ['#80cbc4', 'rgba(128, 203, 196, 0.3)'],
    ['#616161', 'rgba(255, 255, 255, 0.1)'],
  ]);

  await switchPhoneTo('light');
  expect(switchColors()).toEqual(light);
});

test('gives the search in the header the colors of the appearance the app has now', async () => {
  fakePhoneAppearance('light');
  await render(<HeaderSearch placeholder="Search" onChangeText={jest.fn()} />);
  const colors = () => [
    mockSearch.headerIconColor,
    mockSearch.textColor,
    mockSearch.hintTextColor,
  ];
  const themes = (scheme: 'light' | 'dark') => {
    const { textMuted, text, placeholder } = colorsForScheme(scheme);
    return [textMuted, text, placeholder];
  };
  expect(colors()).toEqual(themes('light'));

  await switchPhoneTo('dark');
  expect(colors()).toEqual(themes('dark'));
});
