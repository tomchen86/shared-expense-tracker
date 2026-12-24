import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { AccessibilityInfo, Alert, AppState } from 'react-native';
import { useRoute } from 'expo-router/react-navigation';
import {
  currencyDecimals,
  formatAmount,
  readReceipt,
  tidyStoreName,
  type ReceiptLine,
  type ReceiptReading,
} from '@shared-expense/domain';
import { useScanSetting } from '../shell';
import { message as currentMessage, useMessages } from '../ui/i18n/provider';
import { takeScan, waysToScan } from './chosen-scan';
import { today } from './list-period';
import type { ReceiptSource } from './receipt-scanner';
import { canScanReceipts, scanReceipt, type ReceiptScan } from './scan-receipt';
import { usedStore, type ScannedStore } from './scanned-store';
import { ITEM_LIMIT } from './split';
import { hasDiscount, type ExpenseFormEditor } from './use-expense-form';
import { useHoldHint } from './use-hold-hint';

/**
 * Whether a receipt can be scanned for an expense in `currency`: once the phone has said that it
 * can scan (LEDGER-560.1), and in a currency that a receipt is ever read in (LEDGER-501.1).
 */
export function useCanScan(currency: string) {
  const [phoneCan, setPhoneCan] = useState(false);
  useEffect(() => {
    void canScanReceipts().then(setPhoneCan);
  }, []);
  return phoneCan && currencyDecimals(currency) === 2;
}

/**
 * The keys of the New Expense routes that have finished opening. The navigator keeps them: a form
 * whose read failed is a new one after Try Again (SHELL-61.1), and the system says only once that
 * its route has opened, maybe while the error shows. All of them, for iOS does not say it again of
 * a form when a second one over it closes.
 */
export const OpenedNewExpenses = createContext<readonly string[]>([]);

/**
 * Scanning a receipt on New Expense: the header's button, and what a scan does to the form. The
 * button works once the form has opened, for iOS may refuse a picker before that (LEDGER-578.1).
 */
export function useReceiptScan(editor: ExpenseFormEditor) {
  const t = useMessages();
  const { key } = useRoute();
  const atRest = useContext(OpenedNewExpenses).includes(key);
  const canScan = useCanScan(editor.currency);
  const isOffered = useScanSetting() && canScan && !editor.isEdit;
  const { saving } = editor;
  // A scan ends long after the render that started it, and goes by the form as it is then.
  const latest = useRef(editor);
  useLayoutEffect(() => {
    latest.current = editor;
  });
  /** Ends the scan that has not ended yet, if there is one. */
  const running = useRef<AbortController>(undefined);
  const [stage, setStage] = useState<'choosing' | 'reading'>();

  const end = useCallback(() => {
    running.current?.abort();
    running.current = undefined;
    setStage(undefined);
  }, []);
  // As the expense begins to be saved, and as the form closes (LEDGER-587.1).
  useEffect(() => end, [end, saving]);

  async function start(source: ReceiptSource) {
    // A second tap can come before the button is disabled.
    if (running.current) return;
    const scan = new AbortController();
    running.current = scan;
    setStage('choosing');
    const result = await scanReceipt(
      source,
      () => {
        setStage('reading');
        announce(currentMessage('scan.reading'));
      },
      scan.signal,
      editor.currency,
    );
    const receipt =
      result.outcome === 'text' ? await readPages(result.pages) : undefined;
    await untilInFront(scan.signal);
    if (scan.signal.aborted) return;
    end();
    if (receipt) take(receipt.reading, true, receipt.scannedStore);
    else if (result.outcome === 'invoice') take(result.reading, false);
    else if (result.outcome === 'notRead') alertNotRead(result.reason);
  }

  /** Reads the text of a receipt, and finds what the phone knows of its store. */
  async function readPages(pages: ReceiptLine[][]) {
    const reading = readReceipt(pages, editor.currency);
    const { store: printed } = reading;
    if (printed === undefined) return { reading };
    const { recentStores, categoryOfStore } = latest.current;
    const used = usedStore(recentStores.stores, printed, pages);
    // Last, for what the user does until the answer is there comes first (LEDGER-664.1).
    const categoryId = await categoryOfStore(printed);
    return { reading, scannedStore: { printed, used, categoryId } };
  }

  function take(
    reading: ReceiptReading,
    isReceipt: boolean,
    scannedStore?: ScannedStore,
  ) {
    fillIn(latest.current, reading, isReceipt, scannedStore);
    if (reading.totalMinor !== undefined)
      announce(currentMessage('scan.finished'));
    else
      Alert.alert(
        currentMessage('scan.noTotal'),
        currentMessage('scan.checkAmount', { currency: editor.currency }),
        [{ text: currentMessage('common.ok') }],
      );
  }

  function alertNotRead(reason: NotRead) {
    const [title, text] = NOT_READ[reason];
    Alert.alert(
      currentMessage(title),
      currentMessage(text),
      reason === 'unreadable' || reason === 'tooLong'
        ? [{ text: currentMessage('common.ok') }]
        : [
            { text: currentMessage('common.cancel'), style: 'cancel' },
            {
              text: currentMessage('scan.photo'),
              onPress: () => void start('photos'),
            },
            {
              text: currentMessage('scan.file'),
              onPress: () => void start('files'),
            },
          ],
    );
  }

  const disabled = !atRest || saving || stage !== undefined;
  // What comes first once the button can be used: the scan chosen on + (LEDGER-642.1), or else the
  // hint, which this form never shows after such a scan (LEDGER-671.1).
  const [first, setFirst] = useState<'scan' | 'hint'>();
  const startChosen = useEffectEvent(
    (source: ReceiptSource) => void start(source),
  );
  useEffect(() => {
    if (!isOffered || disabled) return;
    const source = takeScan(key);
    setFirst((decided) => decided ?? (source ? 'scan' : 'hint'));
    if (source) startChosen(source);
  }, [isOffered, disabled, key]);
  const hint = useHoldHint(
    'scan',
    t('scan.holdScan'),
    isOffered && !disabled && first === 'hint',
  );

  const [camera, ...held] = waysToScan(t, (source) => void start(source));
  return {
    /** The header's scan button, where New Expense has one (LEDGER-575.1). */
    button: isOffered ? { ...camera, disabled, held, hint } : undefined,
    reading: stage === 'reading',
    stop: end,
  };
}

/**
 * Until the user has come back to the app, or `signal` is aborted: Android never shows an alert that
 * comes while the app is in the background.
 */
const untilInFront = (signal: AbortSignal) =>
  new Promise<void>((resolve) => {
    if (signal.aborted || AppState.currentState !== 'background')
      return resolve();
    const goOn = () => {
      listener.remove();
      resolve();
    };
    const listener = AppState.addEventListener('change', (state) => {
      if (state === 'active') goOn();
    });
    signal.addEventListener('abort', goOn);
  });

type NotRead = Extract<ReceiptScan, { outcome: 'notRead' }>['reason'];

/** The title and the message for each reason (LEDGER-583.2). */
const NOT_READ = {
  unreadable: ['scan.notRead', 'scan.unreadable'],
  tooLong: ['scan.notRead', 'scan.tooLong'],
  camera: ['scan.noCamera', 'scan.allowCamera'],
  notDownloaded: ['scan.unable', 'scan.notDownloaded'],
  noScanner: ['scan.unable', 'scan.noScanner'],
} as const;

/** After what the screen reader is saying, such as the category that the title brought. */
const announce = (text: string) =>
  AccessibilityInfo.announceForAccessibilityWithOptions(text, { queue: true });

/**
 * Puts what was read of a receipt, or of an invoice, on the form (LEDGER-580.2, LEDGER-615.2), in the
 * place of what an earlier one gave it and the user left alone (LEDGER-581.2, LEDGER-616.1).
 */
function fillIn(
  {
    latestForm,
    initial,
    currency,
    change,
    takeScannedStore,
    takeScannedItems,
  }: ExpenseFormEditor,
  { totalMinor, store, date, items, adjustments }: ReceiptReading,
  isReceipt: boolean,
  scannedStore: ScannedStore | undefined,
) {
  const read = {
    title: store === undefined ? undefined : tidyStoreName(store),
    amount:
      totalMinor === undefined ? undefined : formatAmount(totalMinor, currency),
    date: date !== undefined && date <= today() ? date : undefined,
  };
  const fields = ['title', 'amount', 'date'] as const;
  const hasItems = items.length > 0;
  if (!hasItems && fields.every((field) => read[field] === undefined)) return;
  for (const field of fields) {
    const { givenBy, [field]: held } = latestForm.current;
    const isFree =
      givenBy[field] === 'scan' ||
      (field === 'date' ? !givenBy.date : !held.trim());
    const value =
      read[field] ?? (givenBy[field] === 'scan' ? initial[field] : undefined);
    if (isFree && value !== undefined) change(field, value, 'scan');
  }
  takeScannedStore(scannedStore);
  const { givenBy, items: held, discount } = latestForm.current;
  const isEmpty = [
    hasDiscount(latestForm.current) ? discount : '',
    ...held.flatMap(({ name, amount }) => [name, amount]),
  ].every((text) => !text.trim());
  if (givenBy.items !== 'scan' && !(hasItems && isEmpty)) return;
  const off = adjustments.reduce(
    (sum, { amountMinor }) => sum + Math.max(0, -amountMinor),
    0,
  );
  takeScannedItems({
    items: items.slice(0, ITEM_LIMIT).map(({ name = '', amountMinor }) => ({
      name,
      amount:
        amountMinor === undefined ? '' : formatAmount(amountMinor, currency)!,
      isScanned: true,
      isUnnamed: isReceipt && !name,
    })),
    // Money off with nothing to take it off is none.
    discount: hasItems && off > 0 ? formatAmount(off, currency)! : '',
    charges: adjustments
      .map(({ amountMinor }) => amountMinor)
      .filter((amountMinor) => amountMinor > 0),
  });
}
