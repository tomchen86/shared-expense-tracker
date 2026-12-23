import type { ReceiptSource } from '../../src/ledger/receipt-scanner';
import { scanReceipt, type ReceiptScan } from '../../src/ledger/scan-receipt';
import {
  hold,
  holdsACopy,
  letAllGo,
  onAndroid,
  resetScanner,
  scanner,
  userChooses,
  type StandInPage,
} from './receipt-scanner-stand-in';

// Ending a scan from the screen that started it (LEDGER-588.1), asked of the entry the expense
// form calls, with the system's camera, pickers and text recognition stood in for. That a scan
// which nobody ends gives its text is tested in ledger-scan-receipt.test.ts, and here at the end
// of the test of another scan.

jest.mock('../../src/ledger/receipt-scanner', () =>
  jest.requireActual('./receipt-scanner-stand-in'),
);

beforeEach(resetScanner);
afterEach(async () => {
  letAllGo();
  await moments();
});

const CANCELLED = { outcome: 'cancelled' };

/** A page with one line. */
const page = (text: string): StandInPage => ({
  print: [
    {
      text,
      topLeft: { x: 0.1, y: 0.9 },
      topRight: { x: 0.4, y: 0.9 },
      bottomRight: { x: 0.4, y: 0.87 },
      bottomLeft: { x: 0.1, y: 0.87 },
    },
  ],
});
const PAGES = [page('Soup 6.50'), page('Bread 4.00')];
/** What a scan of the first of them alone gives. */
const SOUP = {
  outcome: 'text',
  pages: [[expect.objectContaining({ text: 'Soup 6.50' })]],
};

const moments = (count = 5) =>
  new Promise((resolve) => setTimeout(resolve, count));

/** Waits until the app has taken `step`, and fails when it does not within half a second. */
async function reaches(step: string) {
  for (let left = 50; left > 0 && !scanner.calls.includes(step); left -= 1)
    await moments(10);
  expect(scanner.calls).toContain(step);
}

/** What `scan` came to, or that it came to nothing within that time, half a second by default. */
const soon = (scan: Promise<ReceiptScan>, within = 500) =>
  Promise.race([scan, moments(within).then(() => 'nothing yet' as const)]);

const steps = (name: string) =>
  scanner.calls.filter((call) => call.startsWith(name));

/** Starts a scan that `end` ends, and that says in `reading` when it reads. */
function start(source: ReceiptSource) {
  const ending = new AbortController();
  const reading = jest.fn();
  return {
    scan: scanReceipt(source, reading, ending.signal),
    end: () => ending.abort(),
    reading,
  };
}

test.each([
  ['open 0', 'goes on after all', undefined],
  ['open 0', 'then fails', new Error('There is no such page')],
  ['recognize 0', 'goes on after all', undefined],
  ['recognize 0', 'then fails', new Error('There is no such page')],
])(
  '[LEDGER-588.1] ends at once at the step "%s" of the first of ten pages, and reads nothing else, no other part of that page either, when that step %s',
  async (step, _, late) => {
    const firstPage = hold(step);
    userChooses(Array.from({ length: 10 }, () => PAGES[0]));
    const { scan, end, reading } = start('photos');
    await reaches(step);
    expect(reading).toHaveBeenCalledTimes(1);

    end();
    expect(await soon(scan)).toEqual(CANCELLED);
    expect(holdsACopy()).toBe(false);

    const before = scanner.calls.length;
    firstPage(late);
    await moments(20);
    expect(scanner.calls).toHaveLength(before);
    expect(steps('open')).toEqual(['open 0']);
  },
);

test.each(['ready', 'notDownloaded'] as const)(
  '[LEDGER-588.1] opens no camera and downloads none when it is ended before the phone says that its document camera is %s',
  async (documentCamera) => {
    onAndroid(documentCamera);
    const answer = hold('find camera');
    const { scan, end, reading } = start('camera');
    await reaches('find camera');

    end();
    userChooses([PAGES[0]]);
    const other = scanReceipt('photos');
    expect(await soon(scan)).toEqual(CANCELLED);
    expect(await soon(other)).toEqual(SOUP);

    answer();
    await moments(20);
    expect(steps('choose')).toEqual(['choose photos 10']);
    expect(steps('ask')).toEqual([]);
    expect(steps('download')).toEqual([]);
    expect(reading).not.toHaveBeenCalled();
  },
);

test('[LEDGER-588.1] opens no picker when it is ended while it waits for the copies of the scan before it', async () => {
  const firstPage = hold('recognize 0');
  const gone = hold('give back');
  userChooses(PAGES);
  const before = scanReceipt('photos');
  await reaches('recognize 0');
  const { scan, end } = start('files');
  await reaches('give back');

  end();
  gone();
  expect(await soon(before)).toEqual(CANCELLED);
  expect(await soon(scan)).toEqual(CANCELLED);
  expect(steps('choose')).toEqual(['choose photos 10']);
  firstPage();
});

test('[LEDGER-588.1] does not stand in the way of a scan started right after it was ended while it waited for those copies', async () => {
  const firstPage = hold('recognize 0');
  const gone = hold('give back');
  userChooses(PAGES);
  const before = scanReceipt('photos');
  await reaches('recognize 0');
  const { scan, end } = start('files');
  await reaches('give back');

  end();
  userChooses([PAGES[0]]);
  const other = scanReceipt('photos');
  await moments(20);
  expect(steps('choose')).toEqual(['choose photos 10']);
  gone();
  expect(await soon(before)).toEqual(CANCELLED);
  expect(await soon(scan)).toEqual(CANCELLED);
  expect(await soon(other)).toEqual(SOUP);
  expect(steps('choose')).toEqual(['choose photos 10', 'choose photos 10']);
  firstPage();
});

test('[LEDGER-588.1] opens no camera when it is ended while the system asks for it, and the user then allows it', async () => {
  const answer = hold('ask');
  const { scan, end } = start('camera');
  await reaches('ask');

  end();
  expect(await soon(scan, 50)).toBe('nothing yet');

  answer();
  expect(await soon(scan)).toEqual(CANCELLED);
  expect(steps('choose')).toEqual([]);
});

// The app cannot tell a picker that is open from one that is closed while another app is still
// handing over what was chosen there, so `choose` stands for both.
test.each([
  ['chooses two photos', PAGES, undefined],
  ['chooses eleven', Array.from({ length: 11 }, () => PAGES[0]), undefined],
  ['closes it', null, undefined],
  [
    'chooses one that is not handed over',
    [PAGES[0]],
    new Error('The other app does not answer'),
  ],
])(
  '[LEDGER-588.1] leaves an open picker to the user, reads nothing when the user then %s, and only after that opens one for another scan',
  async (_, chosen, failure) => {
    userChooses(chosen);
    const picker = hold('choose');
    const { scan, end, reading } = start('photos');
    await reaches('choose photos 10');

    end();
    expect(await soon(scan, 50)).toBe('nothing yet');
    expect(await soon(scanReceipt('files'))).toEqual(CANCELLED);

    picker(failure);
    expect(await soon(scan)).toEqual(CANCELLED);
    expect(steps('open')).toEqual([]);
    expect(steps('choose')).toEqual(['choose photos 10']);
    expect(reading).not.toHaveBeenCalled();
    expect(holdsACopy()).toBe(false);

    userChooses([PAGES[0]]);
    expect(await soon(scanReceipt('photos'))).toEqual(SOUP);
  },
);

test('[LEDGER-588.1] gives no text when it is ended while the copies are being deleted, and only once they are gone', async () => {
  const gone = hold('give back');
  userChooses(PAGES);
  const { scan, end } = start('photos');
  await reaches('give back');
  expect(steps('recognize 1')).not.toEqual([]);

  end();
  expect(await soon(scan, 50)).toBe('nothing yet');

  gone();
  expect(await soon(scan)).toEqual(CANCELLED);
  expect(holdsACopy()).toBe(false);
});

test('[LEDGER-588.1] scans another receipt right after an ended one, and is not stopped by the end of one that has given its text', async () => {
  const firstPage = hold('recognize 0');
  userChooses([page('Mug 12.00'), page('Total 12.00')]);
  const first = start('files');
  await reaches('recognize 0');

  first.end();
  userChooses([PAGES[0]]);
  const second = start('photos');
  expect(await soon(first.scan)).toEqual(CANCELLED);
  expect(await soon(second.scan)).toEqual(SOUP);
  firstPage();

  // The first one's end, and the second's own, come too late for the third.
  userChooses([PAGES[1]]);
  const reading = hold('recognize 0');
  const third = start('photos');
  await moments(20);
  first.end();
  second.end();
  reading();
  expect(await soon(third.scan)).toEqual({
    outcome: 'text',
    pages: [[expect.objectContaining({ text: 'Bread 4.00' })]],
  });
});
