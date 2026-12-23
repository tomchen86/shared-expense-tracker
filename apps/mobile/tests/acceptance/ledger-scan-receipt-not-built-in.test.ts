import {
  canScanReceipts,
  downloadScanner,
  scanReceipt,
} from '../../src/ledger/scan-receipt';

// Jest has no native modules, as a build without the app's own has not: the entry answers with
// the real ledger/receipt-scanner behind it.

test.each(['camera', 'photos', 'files'] as const)(
  '[LEDGER-548.3] says that a scan from %s could not be read in a build that cannot scan',
  async (source) => {
    const reading = jest.fn();
    expect(await scanReceipt(source, reading)).toEqual({
      outcome: 'notRead',
      reason: 'unreadable',
    });
    expect(reading).not.toHaveBeenCalled();
  },
);

test('[LEDGER-560.1] tells a screen that receipts cannot be scanned in a build that cannot scan', async () => {
  await expect(canScanReceipts()).resolves.toBe(false);
});

test('[LEDGER-562.1] says nothing when a screen has the document camera downloaded in a build that cannot scan', async () => {
  await expect(downloadScanner()).resolves.toBeUndefined();
});
