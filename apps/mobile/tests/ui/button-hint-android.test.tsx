import type { ReactNode, Ref } from 'react';
import { act, render } from '@testing-library/react-native';
import { HintTooltip } from '../../src/ui/button-hint.android';

// Compose shows no tooltip before it has drawn its box, and says so by failing. The acceptance tests'
// stand-in for the box is always there at once.

const mockShow = jest.fn<Promise<void>, []>();
const mockDismiss = jest.fn<Promise<void>, []>();

jest.mock('@expo/ui/jetpack-compose', () => {
  const { useImperativeHandle } =
    jest.requireActual<typeof import('react')>('react');
  const Part = ({ children }: { children?: ReactNode }) => children ?? null;
  const RichTooltip = Object.assign(Part.bind(null), {
    Text: Part,
    Action: Part,
  });
  const TooltipBox = ({ ref }: { ref: Ref<unknown> }) => {
    useImperativeHandle(ref, () => ({ show: mockShow, dismiss: mockDismiss }));
    return null;
  };
  return {
    Box: Part,
    Text: Part,
    TextButton: Part,
    TooltipBox: Object.assign(TooltipBox, { RichTooltip }),
  };
});
jest.mock('@expo/ui/jetpack-compose/modifiers', () => ({
  fillMaxSize: () => ({}),
}));
jest.mock('../../src/ui/material.android', () => ({
  MaterialHost: ({ children }: { children: ReactNode }) => children,
}));

const onShow = jest.fn();
const onEnd = jest.fn();
const tooltip = (shows: boolean) => (
  <HintTooltip hint={{ text: 'Hold me.', shows, onShow, onEnd }} />
);
const nextFrame = () =>
  act(
    () =>
      new Promise<void>((resolve) => requestAnimationFrame(() => resolve())),
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockDismiss.mockResolvedValue(undefined);
});

test('a tooltip that Compose has not drawn yet shows as soon as it has, and has not ended before that', async () => {
  let close!: () => void;
  mockShow
    .mockRejectedValueOnce(new Error('No handler registered'))
    .mockRejectedValueOnce(new Error('No handler registered'))
    .mockReturnValue(new Promise((resolve) => (close = resolve)));
  await render(tooltip(true));
  await nextFrame();
  await nextFrame();
  await nextFrame();
  expect(mockShow).toHaveBeenCalledTimes(3);
  expect(onShow).toHaveBeenCalledTimes(1);
  expect(onEnd).not.toHaveBeenCalled();

  await act(async () => close());
  expect(onEnd).toHaveBeenCalledTimes(1);
});

test('a tooltip that was taken away before it was drawn is not tried again', async () => {
  mockShow.mockRejectedValue(new Error('No handler registered'));
  const { rerender } = await render(tooltip(true));
  await rerender(tooltip(false));
  const tries = mockShow.mock.calls.length;
  await nextFrame();
  await nextFrame();
  expect(mockShow).toHaveBeenCalledTimes(tries);
  expect(mockDismiss).toHaveBeenCalled();
  expect(onEnd).not.toHaveBeenCalled();
});
