import { label, phrase } from './contract';

export const trash = {
  'trash.deleted': label('Deleted Expenses', '已刪除的支出'),
  'trash.empty': label('No deleted expenses.', '沒有已刪除的支出。'),
  'trash.older': label('Older', '較早'),
  'trash.inTrash': label(
    'This expense is in the Trash.',
    '這筆支出在垃圾桶中。',
  ),
  'trash.inDeleted': label(
    'This expense is in Deleted Expenses.',
    '這筆支出在「已刪除的支出」中。',
  ),
  'trash.deleteTitle': label('Delete Expense?', '要刪除支出嗎？'),
  'trash.deleteWarning': label(
    'This permanently deletes the expense.',
    '這會永久刪除此筆支出。',
  ),
  'trash.permanently': label('Delete Permanently', '永久刪除'),
  'trash.updateError': label('Unable to Update Trash', '無法更新垃圾桶'),
  'trash.moved': label('Moved to Trash', '已移至垃圾桶'),
  'trash.undo': label('Undo', '復原'),
  'trash.emptyAction': label('Empty Trash', '清空垃圾桶'),
  'trash.emptyTitle': label('Empty Trash?', '要清空垃圾桶嗎？'),
  'trash.emptyWarning': label(
    'This permanently deletes the expenses in the Trash.',
    '這會永久刪除垃圾桶中的支出。',
  ),
  'trash.title': label('Trash', '垃圾桶'),
  'trash.deletedFrom': phrase(
    { group: 'text' },
    ({ group }) => `Deleted from ${group}`,
    ({ group }) => `已從「${group}」刪除`,
  ),
  'trash.spokenMoved': phrase(
    { title: 'text' },
    ({ title }) => `${title} moved to Trash. Undo available.`,
    ({ title }) => `「${title}」已移至垃圾桶。可復原。`,
  ),
  'trash.spokenDeleted': phrase(
    { title: 'text', group: 'text' },
    ({ title, group }) => `${title} deleted from ${group}. Undo available.`,
    ({ title, group }) => `已從「${group}」刪除「${title}」。可復原。`,
  ),
  'trash.repaymentDeleted': phrase(
    { group: 'text' },
    ({ group }) => `Repayment deleted from ${group}. Undo available.`,
    ({ group }) => `已從「${group}」刪除還款。可復原。`,
  ),
  'trash.undoNamed': phrase(
    { name: 'text' },
    ({ name }) => `Undo deletion of ${name}`,
    ({ name }) => `復原刪除「${name}」的操作`,
  ),
  'trash.count': phrase(
    { count: 'count' },
    ({ count }) => `Trash, ${count}`,
    ({ count }) => `垃圾桶，${count} 筆`,
  ),
  'trash.undoRepayment': label(
    'Undo deletion of repayment',
    '復原刪除還款的操作',
  ),
};
