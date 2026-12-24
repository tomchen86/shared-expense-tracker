import type { Translate } from '../ui/i18n';
import type { HeldAction } from '../ui/held-actions';
import type { ReceiptSource } from './receipt-scanner';

/** The ways to scan a receipt, the one with the camera first (LEDGER-576.1, LEDGER-577.1). */
export const waysToScan = (
  t: Translate,
  scan: (source: ReceiptSource) => void,
): HeldAction[] => [
  {
    label: t('scan.receipt'),
    icon: 'doc.viewfinder',
    onPress: () => scan('camera'),
  },
  {
    label: t('scan.photo'),
    icon: 'photo.on.rectangle',
    onPress: () => scan('photos'),
  },
  { label: t('scan.file'), icon: 'folder', onPress: () => scan('files') },
];

/**
 * The scan chosen on + that has not started yet, and the key of the New Expense it belongs to once
 * that has opened (LEDGER-642.1). It is for one form and one scan. The form's address cannot carry
 * it: a tap on + right after the choice replaces the address, and anyone can open it again. Nor can
 * a `handoff`, whose ID is in the address, and which gives its value to every screen with that ID.
 */
let chosen: { source: ReceiptSource; form?: string } | undefined;

/** For the next New Expense that opens. Of two choices the first counts (LEDGER-644.1). */
export function chooseScan(source: ReceiptSource) {
  if (!chosen || chosen.form) chosen = { source };
}

/**
 * Gives a choice that waits for its form to the New Expense that opened. It stays that form's: Try
 * Again shows a new one under the same key (SHELL-61.1), and no other has it (LEDGER-643.1).
 */
export function claimScan(form: string) {
  if (chosen) chosen.form ??= form;
}

/** The scan to start on this New Expense, which it gets once. */
export function takeScan(form: string) {
  if (chosen?.form !== form) return undefined;
  const { source } = chosen;
  chosen = undefined;
  return source;
}
