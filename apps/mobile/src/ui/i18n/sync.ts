import { label, phrase } from './contract';

export const sync = {
  'sync.openFirst': label('Opens the first one', '開啟第一筆'),
  'sync.openList': label('Opens the list', '開啟清單'),
  'sync.openMembers': label('Opens Members', '開啟成員列表'),
  'sync.clockAhead': label(
    "This phone's clock was too far ahead when you made this change, so the other phones in this group didn't accept it. It was undone on this phone. Check the date and time, then make the change again.",
    '你做出這項變更時，這部手機的時間快了太多，群組中的其他手機無法接受變更。這部手機已復原這項變更。請確認日期和時間後再變更一次。',
  ),
  'sync.refused': label(
    "The other phones in this group couldn't accept this change, so it was undone on this phone. Make the change again if you still need it.",
    '群組中的其他手機無法接受這項變更，因此這部手機已復原變更。如有需要，請再變更一次。',
  ),
  'sync.notApplied': label('Change not applied', '未套用變更'),
  'sync.repayment': label('REPAYMENT', '還款'),
  'sync.deleted': label('Deleted', '已刪除'),
  'sync.restored': label('Restored', '已還原'),
  'sync.repaymentFailed': label('Repayment not added', '未新增還款'),
  'sync.repaymentChangeFailed': label(
    'Repayment change not applied',
    '未套用還款變更',
  ),
  'sync.notDuplicate': label('Not a Duplicate', '沒有重複'),
  'sync.memberRemoval': label('Member removal', '移除成員'),
  'sync.approval': label('Join approval', '核准加入'),
  'sync.groupFailed': label('Group change not applied', '未套用群組變更'),
  'sync.expense': label('EXPENSE', '支出'),
  'sync.noStore': label('No store', '沒有商店'),
  'sync.noNote': label('No note', '沒有備註'),
  'sync.expenseFailed': label('Expense not added', '未新增支出'),
  'sync.expenseChangeFailed': label(
    'Expense change not applied',
    '未套用支出變更',
  ),
  'sync.dismissError': label('Unable to Dismiss', '無法清除通知'),
  'sync.dismiss': label('Dismiss', '清除此通知'),
  'sync.unsent': label('Not sent yet', '尚未送出'),
  'sync.repaymentChanged': label(
    'This repayment was changed on another phone before your change reached it. Choose which version to keep.',
    '你的變更送達另一部手機之前，該手機已變更這筆還款。請選擇要保留的版本。',
  ),
  'sync.current': label('CURRENT', '目前版本'),
  'sync.yours': label('YOURS', '你的版本'),
  'sync.keep': label('Keep Current', '保留目前版本'),
  'sync.mine': label('Use Mine', '採用我的版本'),
  'sync.splitOnly': label(
    'Only the details of the split differ.',
    '只有分攤細節不同。',
  ),
  'sync.expenseChanged': label(
    'This expense was changed on another phone before your change reached it. Choose which version to keep.',
    '你的變更送達另一部手機之前，該手機已變更這筆支出。請選擇要保留的版本。',
  ),
  'sync.duplicateExplanation': label(
    'Another expense in this group has the same amount and date. If they are the same expense, delete one of them.',
    '此群組中另有一筆金額和日期相同的支出。如果是同一筆支出，請刪除其中一筆。',
  ),
  'sync.other': label('View Other Expense', '查看另一筆支出'),
  'sync.delete': label('Delete This Expense', '刪除這筆支出'),
  'sync.replaced': label('Your change was replaced', '你的變更已被取代'),
  'sync.duplicate': label('Possible duplicate', '可能重複記帳'),
  'sync.newer': label(
    'This group has changes from a newer version of the app. Update the app to see them.',
    '此群組含有較新版本應用程式所做的變更。請更新應用程式以查看變更。',
  ),
  'sync.storage': label(
    'This group has reached its storage limit. New changes stay on this phone until there is room.',
    '此群組的儲存空間已滿。釋出空間前，新變更會先保留在這部手機上。',
  ),
  'sync.behind': label(
    'This group is out of date. It will catch up after another member opens the app.',
    '這個群組的資料尚未更新。其他成員開啟應用程式後會補齊。',
  ),
  'sync.offline': label(
    'Connect to the internet to sync this group. New changes stay on this phone until then.',
    '請連上網路以同步此群組。連線前，新變更會先保留在這部手機上。',
  ),
  'sync.unapplied': label('Changes Not Applied', '未套用的變更'),
  'sync.reviewExpenses.one': label(
    '1 expense needs review',
    '有 1 筆支出需要檢查',
  ),
  'sync.reviewExpenses.other': phrase(
    { count: 'count' },
    ({ count }) => `${count} expenses need review`,
    ({ count }) => `有 ${count} 筆支出需要檢查`,
  ),
  'sync.reviewRepayments.one': label(
    '1 repayment needs review',
    '有 1 筆還款需要檢查',
  ),
  'sync.reviewRepayments.other': phrase(
    { count: 'count' },
    ({ count }) => `${count} repayments need review`,
    ({ count }) => `有 ${count} 筆還款需要檢查`,
  ),
  'sync.rejected.one': label("1 change wasn't applied", '有 1 項變更未套用'),
  'sync.rejected.other': phrase(
    { count: 'count' },
    ({ count }) => `${count} changes weren't applied`,
    ({ count }) => `有 ${count} 項變更未套用`,
  ),
  'sync.entered': label('YOU ENTERED', '你輸入的內容'),
  'sync.otherHeading': label('OTHER EXPENSE', '另一筆支出'),
  'sync.groupName': phrase(
    { name: 'text' },
    ({ name }) => `Group name: ${name}`,
    ({ name }) => `群組名稱：${name}`,
  ),
  'sync.last': phrase(
    { date: 'text' },
    ({ date }) => `Last synced ${date}. Pull down to sync.`,
    ({ date }) => `上次同步於 ${date}。下拉即可同步。`,
  ),
  'sync.changedBy': phrase(
    { name: 'text' },
    ({ name }) => `Changed by ${name}`,
    ({ name }) => `由${name}變更`,
  ),
  'sync.categoryName': phrase(
    { name: 'text' },
    ({ name }) => `Category: ${name}`,
    ({ name }) => `分類：${name}`,
  ),
  'sync.memberName': phrase(
    { name: 'text' },
    ({ name }) => `Member: ${name}`,
    ({ name }) => `成員：${name}`,
  ),
};
