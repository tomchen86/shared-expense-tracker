import { DeviceEventEmitter } from 'react-native';
import {
  at,
  eachTest,
  keyboardAt,
  revealed,
  setup,
} from './reveal-below-fixtures';

// Android tells of the keyboard only once it has moved.

jest.mock('expo-router/react-navigation', () => ({
  useHeaderHeight: () => 56,
}));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, right: 0, bottom: 34, left: 0 }),
}));
jest.mock('../../src/ui/form-presentation', () => ({ liquidGlass: false }));

eachTest();

test('reveals above the keyboard', async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(300, 50), at(640, 0), 'bottom', 200, () =>
    DeviceEventEmitter.emit('keyboardDidShow', keyboardAt(500)),
  );
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (640 - 500) });
});

test('measures against no keyboard once it has closed', async () => {
  const { scroll, scrollTo } = setup();
  await revealed(scroll, at(300, 50), at(800, 0), 'bottom', 200, () => {
    DeviceEventEmitter.emit('keyboardDidShow', keyboardAt(500));
    DeviceEventEmitter.emit('keyboardDidHide', keyboardAt(800));
  });
  expect(scrollTo).toHaveBeenCalledWith({ y: 200 + (800 - 766) });
});
