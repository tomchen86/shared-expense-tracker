import {
  currencyDecimals,
  formatAmount,
  parseAmount,
  splitEvenly,
  type Share,
} from '@shared-expense/domain';
import { normalizeAmount } from './list-filter';

/** A payer on the expense form, with the text of their amount field (LEDGER-249.1). */
export interface PayerDraft {
  id: string;
  paid: string;
}

/**
 * What a payer's amount field holds: nothing, an amount in minor units, which a zero written
 * as an amount is too, or text that is no amount (LEDGER-249.1). A sharer's amount field of
 * a split By amount holds the same (LEDGER-291.1).
 */
export function typedPaid(text: string, currency: string) {
  if (text === '') return 'empty';
  const typed = normalizeAmount(text);
  const amount = parseAmount(typed, currency);
  if (amount !== undefined) return amount;
  const zero = /^0(?:\.(0+))?$/.exec(typed.trim());
  return zero && (zero[1] ?? '').length <= currencyDecimals(currency)!
    ? 0
    : 'invalid';
}

/** Whether a payer's field holds text that is no amount. */
export const holdsNoAmount = (
  payers: readonly PayerDraft[],
  currency: string,
) => payers.some((payer) => typedPaid(payer.paid, currency) === 'invalid');

/**
 * What each payer pays of `amountMinor`, in the payers' order (LEDGER-250.1): the amount
 * typed for them, and for the others an even share of what the typed amounts leave, or 0
 * when they leave nothing. Nothing while the form has no amount or a field holds text
 * that is no amount.
 */
export function payerPayments(
  amountMinor: number | undefined,
  payers: readonly PayerDraft[],
  currency: string,
): Share<string>[] | undefined {
  if (amountMinor === undefined || holdsNoAmount(payers, currency))
    return undefined;
  if (payers.length === 1) return [{ participant: payers[0].id, amountMinor }];
  const typed = new Map<string, number>();
  const open: string[] = [];
  for (const { id, paid } of payers) {
    const amount = typedPaid(paid, currency);
    if (typeof amount === 'number') typed.set(id, amount);
    else open.push(id);
  }
  const typedSum = [...typed.values()].reduce((sum, paid) => sum + paid, 0);
  for (const share of splitEvenly(amountMinor - typedSum, open) ?? [])
    typed.set(share.participant, share.amountMinor);
  return payers.map(({ id }) => ({
    participant: id,
    amountMinor: typed.get(id) ?? 0,
  }));
}

/** The sum of what the payers pay. */
export const paidTotal = (payments: readonly Share<string>[]) =>
  payments.reduce((sum, payment) => sum + payment.amountMinor, 0);

/**
 * Whether `payments` can be stored as what the payers of `amountMinor` pay: each a
 * different person who pays more than 0, and together the whole amount (LEDGER-54.3).
 */
export const paysInFull = (
  payments: readonly Share<string>[],
  amountMinor: number,
) =>
  new Set(payments.map((payment) => payment.participant)).size ===
    payments.length &&
  payments.every(
    (payment) =>
      Number.isSafeInteger(payment.amountMinor) && payment.amountMinor > 0,
  ) &&
  paidTotal(payments) === amountMinor;

/**
 * The payers Edit Expense opens with (LEDGER-55.5): the people whose stored payment is not
 * 0, in the stored order. Their fields are empty when the stored payments are what empty
 * fields give, and hold the stored amounts otherwise.
 */
export function storedPayers(
  payments: readonly Share<string>[],
  amountMinor: number,
  currency: string,
): PayerDraft[] {
  const stored = payments.filter((payment) => payment.amountMinor !== 0);
  const ids = [...new Set(stored.map((payment) => payment.participant))];
  const paidBy = (id: string) =>
    paidTotal(stored.filter((payment) => payment.participant === id));
  const untyped = ids.map((id) => ({ id, paid: '' }));
  const isEven = payerPayments(amountMinor, untyped, currency)!.every(
    (payment) => payment.amountMinor === paidBy(payment.participant),
  );
  return ids.length < 2 || isEven
    ? untyped
    : ids.map((id) => ({ id, paid: formatAmount(paidBy(id), currency)! }));
}
