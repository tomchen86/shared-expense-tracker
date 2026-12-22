import type { ListFilter } from '../ledger/list-filter';
import type { Period } from '../ledger/list-period';
import type { ExpenseView } from '../ledger/use-expenses';
import { handoff } from '../ui/handoff';
import type { Breakdown } from './breakdown';

/** From a row of Insights to its expenses: what the row is of (INSIGHTS-67.1). */
export const rowHandoff = handoff<{
  period: Period;
  filter: ListFilter;
  breakdown: Breakdown;
  /** One of the row's expenses, which names a store, a ledger or payers in the language in use. */
  example?: ExpenseView;
}>();
