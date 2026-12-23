import { requireOptionalNativeModule } from 'expo';
import { scanReceipt } from '../../src/ledger/scan-receipt';

// The real ledger/receipt-scanner on the app's own module as each system has it, which no
// acceptance test sees: they stand in for that file, or have no module at all.

jest.mock('expo', () => {
  const mockModule = {};
  return { requireOptionalNativeModule: () => mockModule };
});
const builtIn =
  requireOptionalNativeModule<Record<string, jest.Mock>>('ReceiptScanner')!;

const SOURCES = ['camera', 'photos', 'files'] as const;

/** The steps that both systems have. */
const both = () => ({
  askForCamera: jest.fn().mockResolvedValue(true),
  choose: jest.fn().mockResolvedValue(1),
  open: jest.fn().mockResolvedValue({ width: 1000, height: 700, ownText: [] }),
  recognize: jest.fn().mockResolvedValue([
    {
      text: 'Soup 6.50',
      topLeft: { x: 0.1, y: 0.9 },
      topRight: { x: 0.4, y: 0.9 },
      bottomRight: { x: 0.4, y: 0.87 },
      bottomLeft: { x: 0.1, y: 0.87 },
    },
  ]),
  giveBack: jest.fn().mockResolvedValue(undefined),
});

beforeEach(() => {
  for (const step of Object.keys(builtIn)) delete builtIn[step];
  Object.assign(builtIn, both());
});

test.each(SOURCES)(
  'an iPhone, whose module has none of the steps for Android, scans from %s',
  async (source) => {
    expect((await scanReceipt(source)).outcome).toBe('text');
    expect(builtIn.choose.mock.calls).toEqual([[source, 10]]);
  },
);

describe('an Android', () => {
  const onAndroid = (level: number, camera: string) =>
    Object.assign(builtIn, {
      androidLevel: jest.fn().mockResolvedValue(level),
      findDocumentCamera: jest.fn().mockResolvedValue(camera),
      downloadDocumentCamera: jest.fn().mockResolvedValue(undefined),
    });

  test('has its own level and its own document camera asked for', async () => {
    onAndroid(27, 'ready');
    expect(await scanReceipt('photos')).toEqual({
      outcome: 'notRead',
      reason: 'noScanner',
    });
    onAndroid(28, 'none');
    expect(await scanReceipt('camera')).toEqual({
      outcome: 'notRead',
      reason: 'noScanner',
    });
    onAndroid(28, 'ready');
    for (const source of SOURCES)
      expect((await scanReceipt(source)).outcome).toBe('text');
  });

  test('is asked to download the document camera', async () => {
    onAndroid(36, 'notDownloaded');
    expect(await scanReceipt('camera')).toEqual({
      outcome: 'notRead',
      reason: 'notDownloaded',
    });
    expect(builtIn.downloadDocumentCamera).toHaveBeenCalledTimes(1);
    expect(builtIn.choose).not.toHaveBeenCalled();
  });
});
