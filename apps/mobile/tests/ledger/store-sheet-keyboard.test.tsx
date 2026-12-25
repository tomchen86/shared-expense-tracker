import { act, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { TextInput } from 'react-native';
import { StoreSheet } from '../../src/ledger/store-field';

// iOS shows the keyboard as the Store sheet opens with its field focused: the app asks for nothing.

jest.mock('../../src/ledger/map-search', () => ({}));

jest.mock('../../src/ui/sheet', () => ({
  Sheet: ({ children }: { children: ReactNode }) => children,
}));

beforeEach(() => jest.useFakeTimers());

afterEach(() => {
  jest.useRealTimers();
  jest.restoreAllMocks();
});

test('leaves the focus of the field alone after the sheet has opened', async () => {
  const blur = jest.spyOn(TextInput.prototype, 'blur').mockClear();
  const focus = jest.spyOn(TextInput.prototype, 'focus').mockClear();
  await render(
    <StoreSheet
      text=""
      recent={{ stores: [], center: undefined }}
      onPick={jest.fn()}
      onCancel={jest.fn()}
    />,
  );
  await act(async () => {
    jest.advanceTimersByTime(60_000);
  });

  expect(screen.getByLabelText('Search stores').props.autoFocus).toBe(true);
  expect(blur).not.toHaveBeenCalled();
  expect(focus).not.toHaveBeenCalled();
});
