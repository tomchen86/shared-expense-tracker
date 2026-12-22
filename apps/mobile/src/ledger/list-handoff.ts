import { handoff } from '../ui/handoff';
import type { ListFilter } from './list-filter';
import type { ListPeriod } from './list-period';

/** From a list's total to Insights: the period and the filter the total is of (INSIGHTS-60.1). */
export const listHandoff = handoff<{ list: ListPeriod; filter: ListFilter }>();

/** From a group match of a search to that group's screen: the search's text (LEDGER-441.1). */
export const searchHandoff = handoff<string>();
