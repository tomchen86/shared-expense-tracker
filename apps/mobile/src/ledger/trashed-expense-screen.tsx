import { ExpenseScreen } from './expense-screen';

/** A personal expense in the trash, from Trash (LEDGER-78.5). */
export function TrashedExpenseScreen() {
  return <ExpenseScreen trashed="trash" />;
}

/** A group expense in the trash, from its group's Deleted Expenses (LEDGER-242.1). */
export function DeletedExpenseScreen() {
  return <ExpenseScreen trashed="deleted" />;
}
