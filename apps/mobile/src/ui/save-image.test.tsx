import { createRef, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';
import { fireEvent, render, renderHook } from '@testing-library/react-native';
import { QrCode, useInvitePaper } from './qr-code';
import { saveImage } from './save-image';

jest.mock('expo-media-library', () => ({
  getPermissionsAsync: jest.fn(),
  requestPermissionsAsync: jest.fn(),
  Asset: { create: jest.fn() },
}));
jest.mock('react-native-view-shot', () => ({
  captureRef: jest.fn(),
  releaseCapture: jest.fn(),
}));

const {
  Asset: { create },
  getPermissionsAsync: preflight,
  requestPermissionsAsync: request,
} = jest.requireMock('expo-media-library');
const { captureRef, releaseCapture } = jest.requireMock(
  'react-native-view-shot',
);
const uri = 'file:///cache/code.png';
const file = Platform.OS === 'ios' ? '/cache/code.png' : uri;

async function mountPaper() {
  const ref = createRef<ComponentRef<typeof View>>();
  const { unmount } = await render(<View ref={ref} collapsable={false} />);
  const paper = ref.current!;
  return {
    paper,
    unmount,
    save: () => saveImage(paper, () => ref.current === paper),
  };
}

beforeEach(() => {
  jest.clearAllMocks();
  preflight.mockResolvedValue({ granted: true });
  captureRef.mockResolvedValue(file);
});

test.each(['load', 'error', 'unmount'])(
  'the logo load settles on %s',
  async (event) => {
    const { result } = await renderHook(useInvitePaper);
    const paper = result.current;
    const { root, unmount } = await render(
      <QrCode value="sample" invite={{ paper, enlarged: false }} />,
    );
    expect(root).toHaveProp('collapsable', false);
    const [logo] = root!.queryAll((node) => node.type === 'Image');
    await fireEvent(logo, 'loadStart');
    const pending = paper.logo.current;
    if (event === 'unmount') await unmount();
    else await fireEvent(logo, event);
    await expect(pending).resolves.toBe(event === 'load');
  },
);

// iOS subscribes to the image request before it reports loadStart, so a request that is already
// complete reports its result first. "resize" is a tap on the code, which loads a new size there.
test.each<[string, string[], boolean | 'waiting']>([
  ['a finished first load', ['load', 'loadStart'], true],
  [
    'a finished load after a resize',
    ['load', 'loadStart', 'resize', 'load', 'loadStart'],
    true,
  ],
  [
    'a slow load after a resize',
    ['load', 'loadStart', 'resize', 'loadStart'],
    true,
  ],
  [
    'a slow load after a resize in the usual order',
    ['loadStart', 'load', 'resize', 'loadStart'],
    true,
  ],
  ['a failed first load', ['error', 'loadStart'], false],
  [
    'a load that works after a failed one',
    ['error', 'loadStart', 'resize', 'load', 'loadStart'],
    true,
  ],
  [
    'a resize that fails after a load',
    ['load', 'loadStart', 'resize', 'error', 'loadStart'],
    false,
  ],
  ['a first load in flight', ['loadStart'], 'waiting'],
  [
    'a resize while the first load is in flight',
    ['loadStart', 'resize', 'loadStart'],
    'waiting',
  ],
])('a save after %s', async (_, steps, expected) => {
  const { result } = await renderHook(useInvitePaper);
  const paper = result.current;
  const code = (enlarged: boolean) => (
    <QrCode value="sample" invite={{ paper, enlarged }} />
  );
  const { root, rerender } = await render(code(false));
  const [logo] = root!.queryAll((node) => node.type === 'Image');
  for (const step of steps) {
    if (step === 'resize') await rerender(code(true));
    else await fireEvent(logo, step);
  }
  await expect(
    Promise.race([paper.logo.current, Promise.resolve('waiting')]),
  ).resolves.toBe(expected);
});

test('a save that waits for the first load gets the logo after a resize', async () => {
  const { result } = await renderHook(useInvitePaper);
  const paper = result.current;
  const { root, rerender } = await render(
    <QrCode value="sample" invite={{ paper, enlarged: false }} />,
  );
  const [logo] = root!.queryAll((node) => node.type === 'Image');
  await fireEvent(logo, 'loadStart');
  const pending = paper.logo.current;
  await rerender(<QrCode value="sample" invite={{ paper, enlarged: true }} />);
  await fireEvent(logo, 'load');
  await fireEvent(logo, 'loadStart');
  await expect(pending).resolves.toBe(true);
});

test('a new opening waits for its own logo', async () => {
  const { result } = await renderHook(useInvitePaper);
  const paper = result.current;
  const code = <QrCode value="sample" invite={{ paper, enlarged: false }} />;
  const first = await render(code);
  const [shown] = first.root!.queryAll((node) => node.type === 'Image');
  await fireEvent(shown, 'load');
  await fireEvent(shown, 'loadStart');
  await first.unmount();
  expect(paper.logo.current).toBeNull();

  const second = await render(code);
  const [logo] = second.root!.queryAll((node) => node.type === 'Image');
  await fireEvent(logo, 'loadStart');
  const pending = paper.logo.current;
  await expect(
    Promise.race([pending, Promise.resolve('waiting')]),
  ).resolves.toBe('waiting');
  await fireEvent(logo, 'load');
  await expect(pending).resolves.toBe(true);
});

test('saves one PNG from the mounted view and releases the original file after the write', async () => {
  const { paper, save } = await mountPaper();
  create.mockImplementationOnce(async () => {
    expect(releaseCapture).not.toHaveBeenCalled();
  });
  await save();
  expect(request).not.toHaveBeenCalled();
  expect(captureRef).toHaveBeenCalledWith(
    paper,
    expect.objectContaining({
      format: 'png',
      result: 'tmpfile',
    }),
  );
  expect(create.mock.calls).toEqual([[uri]]);
  expect(releaseCapture.mock.calls).toEqual([[file]]);
});

test('dismissal during capture discards the file without adding a photo', async () => {
  const { unmount, save } = await mountPaper();
  captureRef.mockImplementationOnce(async () => {
    await unmount();
    return file;
  });
  await save();
  expect(create).not.toHaveBeenCalled();
  expect(releaseCapture.mock.calls).toEqual([[file]]);
});

test('a failed photo write also releases the file', async () => {
  const { save } = await mountPaper();
  create.mockRejectedValueOnce(new Error('write failed'));
  await expect(save()).rejects.toThrow('write failed');
  expect(releaseCapture.mock.calls).toEqual([[file]]);
});

test('a cleanup error does not invite a duplicate write', async () => {
  const { save } = await mountPaper();
  releaseCapture.mockImplementationOnce(() => {
    throw new Error('cleanup failed');
  });
  await save();
  expect(create.mock.calls).toEqual([[uri]]);
});

if (Platform.OS === 'ios') {
  test('a final refusal needs neither another prompt nor a capture', async () => {
    const { save } = await mountPaper();
    preflight.mockResolvedValueOnce({ granted: false, canAskAgain: false });
    await expect(save()).resolves.toBe('denied');
    expect(request).not.toHaveBeenCalled();
    expect(captureRef).not.toHaveBeenCalled();
    expect(create).not.toHaveBeenCalled();
  });

  test('dismissal while checking permission prevents the prompt', async () => {
    const { unmount, save } = await mountPaper();
    preflight.mockImplementationOnce(async () => {
      await unmount();
      return { granted: false, canAskAgain: true };
    });
    await save();
    expect(request).not.toHaveBeenCalled();
    expect(captureRef).not.toHaveBeenCalled();
  });
}
