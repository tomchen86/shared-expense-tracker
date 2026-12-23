import { label, phrase } from './contract';

export const repayments = {
  'repayments.record': label('Record Repayment', '記錄還款'),
  'repayments.openNew': label('Opens New Repayment', '開啟新增還款'),
  'repayments.title': label('Repayment', '還款'),
  'repayments.missing': label('Repayment not found.', '找不到還款。'),
  'repayments.cannotRecord': label(
    "This group is a read-only copy. Repayments can't be recorded.",
    '這個群組是唯讀副本，無法記錄還款。',
  ),
  'repayments.restoreToRecord': label(
    'Restore this group before recording a repayment.',
    '請先還原此群組再記錄還款。',
  ),
  'repayments.cannotChange': label(
    "This group is a read-only copy. Repayments can't be changed.",
    '這個群組是唯讀副本，無法變更還款。',
  ),
  'repayments.restoreToEdit': label(
    'Restore this group before editing this repayment.',
    '請先還原此群組再編輯這筆還款。',
  ),
  'repayments.saveError': label('Unable to Save Repayment', '無法儲存還款'),
  'repayments.saveFailed': label(
    'Your repayment could not be saved. Please try again.',
    '無法儲存還款，請再試一次。',
  ),
  'repayments.actions': label('Repayment actions', '還款操作'),
  'repayments.deleted': label(
    'This repayment is in Deleted Expenses.',
    '這筆還款在「已刪除的支出」中。',
  ),
  'repayments.new': label('New Repayment', '新增還款'),
  'repayments.edit': label('Edit Repayment', '編輯還款'),
  'repayments.from': label('From', '還款人'),
  'repayments.to': label('To', '收款人'),
  'repayments.youPaid': phrase(
    { receiver: 'text' },
    ({ receiver }) => `You paid ${receiver}`,
    ({ receiver }) => `你已還款給 ${receiver}`,
  ),
  'repayments.paidYou': phrase(
    { payer: 'text' },
    ({ payer }) => `${payer} paid you`,
    ({ payer }) => `${payer} 已還款給你`,
  ),
  'repayments.paid': phrase(
    { payer: 'text', receiver: 'text' },
    ({ payer, receiver }) => `${payer} paid ${receiver}`,
    ({ payer, receiver }) => `${payer} 已還款給 ${receiver}`,
  ),
};
