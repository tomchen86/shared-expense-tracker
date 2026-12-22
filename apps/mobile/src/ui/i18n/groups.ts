import { label, phrase } from './contract';

export const groups = {
  'groups.missing': label('Group not found.', '找不到群組。'),
  'groups.noneArchived': label('No archived groups.', '沒有已封存的群組。'),
  'groups.archived': label('Archived group', '已封存的群組'),
  'groups.everyoneSettled': label('Everyone is settled up', '所有人都已結清'),
  'groups.partPaid': phrase(
    { amount: 'text' },
    ({ amount }) => `Paid ${amount}`,
    ({ amount }) => `已付 ${amount}`,
  ),
  'groups.partShare': phrase(
    { amount: 'text' },
    ({ amount }) => `Share ${amount}`,
    ({ amount }) => `分攤額 ${amount}`,
  ),
  'groups.partRepaid': phrase(
    { amount: 'text' },
    ({ amount }) => `Repaid ${amount}`,
    ({ amount }) => `已還 ${amount}`,
  ),
  'groups.partReceived': phrase(
    { amount: 'text' },
    ({ amount }) => `Received ${amount}`,
    ({ amount }) => `已收還款 ${amount}`,
  ),
  'groups.removed': label(
    "You're no longer a member of this group. This copy is read-only and won't update.",
    '你已不是此群組的成員。這份唯讀副本不會再更新。',
  ),
  'groups.left': label(
    "You left this group. This copy is read-only and won't update.",
    '你已退出此群組。這份唯讀副本不會再更新。',
  ),
  'groups.cannotSync': label(
    "This phone can't sync this group anymore. This copy is read-only and won't update.",
    '這部手機無法再同步此群組。這份唯讀副本不會再更新。',
  ),
  'groups.replaced': label(
    "Another phone took over your place in this group. This copy is read-only and won't update.",
    '另一部手機已接替你在此群組中的成員身分。這份唯讀副本不會再更新。',
  ),
  'groups.moved': label(
    "You moved this group to another phone. This copy is read-only and won't update.",
    '你已將此群組移轉到另一部手機。這份唯讀副本不會再更新。',
  ),
  'groups.deleteCopy': label('Delete Copy', '刪除副本'),
  'groups.settled': label('Settled up', '已結清'),
  'groups.receivable': phrase(
    { amount: 'text' },
    ({ amount }) => `Is Owed ${amount}`,
    ({ amount }) => `應收 ${amount}`,
  ),
  'groups.payable': phrase(
    { amount: 'text' },
    ({ amount }) => `Owes ${amount}`,
    ({ amount }) => `應付 ${amount}`,
  ),
  'groups.noSpending': label('No spending yet', '尚無支出'),
  'groups.copy': label('Read-only copy', '唯讀副本'),
  'groups.archive': label('Archive group', '封存群組'),
  'groups.titleHint': label(
    'Shows the full name. Long press renames the group.',
    '顯示完整名稱。長按即可重新命名群組。',
  ),
  'groups.duplicateMember': label(
    'A member with this name already exists.',
    '已有同名的成員。',
  ),
  'groups.renameMember': label('Rename Member', '重新命名成員'),
  'groups.rename': label('Rename Group', '重新命名群組'),
  'groups.name': label('Group name', '群組名稱'),
  'groups.memberName': label('Member name', '成員名稱'),
  'groups.enterMember': label('Enter member name', '輸入成員名稱'),
  'groups.deleteCopyTitle': label('Delete This Copy?', '要刪除這份副本嗎？'),
  'groups.deleteCopyError': label('Unable to Delete Copy', '無法刪除副本'),
  'groups.deleteCopyFailed': label(
    'The copy could not be deleted. Please try again.',
    '無法刪除副本，請再試一次。',
  ),
  'groups.members': label('Members', '成員'),
  'groups.details': label('Group Details', '群組詳細資訊'),
  'groups.actions': label('Group actions', '群組操作'),
  'groups.actionsWithDeleted': label(
    'Group actions, new deleted expenses',
    '群組操作，有新刪除的支出',
  ),
  'groups.empty': label(
    'No expenses in this group yet.',
    '這個群組還沒有支出。',
  ),
  'groups.archivedReadOnly': label(
    'Archived group. Expenses and allocations are read-only.',
    '群組已封存，無法變更支出及分攤方式。',
  ),
  'groups.restore': label('Restore Group', '還原群組'),
  'groups.openBalances': label('Opens Balances', '開啟分帳餘額'),
  'groups.archivedNotice': label(
    'Group archived · Find it in Settings',
    '群組已封存，可在「設定」中找到',
  ),
  'groups.none': label(
    'No groups yet. Tap + to create a group.',
    '還沒有群組。點一下 ＋ 即可建立群組。',
  ),
  'groups.add': label('Add group', '新增群組'),
  'groups.joined': label('Joined', '已加入'),
  'groups.syncedToday': label('Last synced today', '上次同步為今天'),
  'groups.addMemberError': label('Unable to Add Member', '無法新增成員'),
  'groups.removeMemberError': label('Unable to Remove Member', '無法移除成員'),
  'groups.removeMemberFailed': label(
    'The member could not be removed. Please try again.',
    '無法移除成員，請再試一次。',
  ),
  'groups.removing': label('Removing…', '正在移除…'),
  'groups.leaveWarning': label(
    "This phone keeps a read-only copy. You won't see new expenses or be able to change this group.",
    '這部手機會保留唯讀副本。你將看不到新支出，也無法變更此群組。',
  ),
  'groups.lastPhone': label(
    'No other phone has joined this group, so nobody else will have its expenses.',
    '沒有其他手機加入此群組，因此其他人都不會保有此群組的支出紀錄。',
  ),
  'groups.leaveAction': label('Leave', '退出'),
  'groups.leaving': label('Leaving…', '正在退出…'),
  'groups.leaveError': label('Unable to Leave Group', '無法退出群組'),
  'groups.removeHint': label(
    'If removed, their historical payments and shares will be retained.',
    '移除後仍會保留這位成員過去的付款與分攤紀錄。',
  ),
  'groups.leave': label('Leave Group', '退出群組'),
  'groups.remove': label('Remove from Group', '從群組移除'),
  'groups.addMember': label('Add Member', '新增成員'),
  'groups.invite': label('Invite', '邀請'),
  'groups.nameTooLong': label(
    'This name is too long to sync. Shorten it and try again.',
    '這個名稱太長，無法同步。請縮短後再試一次。',
  ),
  'groups.saveFailed': label(
    'Your group could not be saved. Please try again.',
    '無法儲存群組，請再試一次。',
  ),
  'groups.memberSaveFailed': label(
    'The member could not be saved. Please try again.',
    '無法儲存成員，請再試一次。',
  ),
  'groups.createError': label('Unable to Create Group', '無法建立群組'),
  'groups.create': label('Create', '建立'),
  'groups.createHint': label(
    'Members can be added after the group is created.',
    '建立群組後即可新增成員。',
  ),
  'groups.copyTitle': label('Read-only Copy', '唯讀副本'),
  'groups.member': label('Member', '成員'),
  'groups.archiveError': label('Unable to Archive Group', '無法封存群組'),
  'groups.restoreError': label('Unable to Restore Group', '無法還原群組'),
  'groups.archiveFailed': label(
    'The group could not be saved as archived. Please try again.',
    '無法封存群組，請再試一次。',
  ),
  'groups.restoreFailed': label(
    'The group could not be restored. Please try again.',
    '無法還原群組，請再試一次。',
  ),
  'groups.nameRequired': label('Username Required', '需要使用者名稱'),
  'groups.setName': label(
    'Please set your username in Settings before creating a group.',
    '請先在「設定」中設定使用者名稱，再建立群組。',
  ),
  'groups.goToSettings': label('Go to Settings', '前往設定'),
  'groups.you': label('You', '你'),
  'groups.singular': label('Group', '群組'),
  'groups.archivedTitle': label('Archived Group', '已封存的群組'),
  'groups.archivedAction': label('Archived groups', '已封存的群組'),
  'groups.archivedGroups': label('Archived Groups', '已封存的群組'),
  'groups.title': label('Groups', '群組'),
  'groups.new': label('New Group', '新增群組'),
  'groups.balances': label('Balances', '分帳餘額'),
  'groups.detailsHeading': label('GROUP DETAILS', '群組詳細資訊'),
  'groups.youSuffix': phrase(
    { name: 'text' },
    ({ name }) => `${name} (You)`,
    ({ name }) => `${name}（你）`,
  ),
  'groups.archivedName': phrase(
    { name: 'text' },
    ({ name }) => `${name} · Archived`,
    ({ name }) => `${name} · 已封存`,
  ),
  'groups.yourself': label('you', '你'),
  'groups.notSent.one': label(
    '1 change made on this phone was never sent to the group.',
    '這部手機上有 1 項變更從未送到群組。',
  ),
  'groups.notSent.other': phrase(
    { count: 'count' },
    ({ count }) =>
      `${count} changes made on this phone were never sent to the group.`,
    ({ count }) => `這部手機上有 ${count} 項變更從未送到群組。`,
  ),
  'groups.deleteWarning': label(
    "This copy and its expenses will be deleted from this phone. This can't be undone.",
    '這份副本及其中的支出將從這部手機上刪除。此操作無法復原。',
  ),
  'groups.deleteUnsent.one': label(
    "This copy and its expenses will be deleted from this phone, including 1 change that was never sent to the group. This can't be undone.",
    '這份副本及其中的支出將從這部手機上刪除，包括 1 項從未送到群組的變更。此操作無法復原。',
  ),
  'groups.deleteUnsent.other': phrase(
    { count: 'count' },
    ({ count }) =>
      `This copy and its expenses will be deleted from this phone, including ${count} changes that were never sent to the group. This can't be undone.`,
    ({ count }) =>
      `這份副本及其中的支出將從這部手機上刪除，包括 ${count} 項從未送到群組的變更。此操作無法復原。`,
  ),
  'groups.copyName': label(
    "This group is a read-only copy. Its name can't be changed.",
    '這個群組是唯讀副本，無法變更名稱。',
  ),
  'groups.copyMembers': label(
    "This group is a read-only copy. Its members can't be changed.",
    '這個群組是唯讀副本，無法變更成員。',
  ),
  'groups.copyCategories': label(
    "This group is a read-only copy. Its categories can't be changed.",
    '這個群組是唯讀副本，無法變更分類。',
  ),
  'groups.open': phrase(
    { name: 'text' },
    ({ name }) => `Open ${name}`,
    ({ name }) => `開啟「${name}」`,
  ),
  'groups.restoreName': phrase(
    { name: 'text' },
    ({ name }) => `Restore ${name}`,
    ({ name }) => `還原「${name}」`,
  ),
  'groups.owe': label('You owe', '你應付'),
  'groups.owed': label("You're owed", '你應收'),
  'groups.oweSpoken': phrase(
    { amount: 'text' },
    ({ amount }) => `You owe ${amount}`,
    ({ amount }) => `你應付 ${amount}`,
  ),
  'groups.owedSpoken': phrase(
    { amount: 'text' },
    ({ amount }) => `You're owed ${amount}`,
    ({ amount }) => `你應收 ${amount}`,
  ),
  'groups.youOwe': phrase(
    { amount: 'text' },
    ({ amount }) => `You owe: ${amount}`,
    ({ amount }) => `你應付：${amount}`,
  ),
  'groups.youAreOwed': phrase(
    { amount: 'text' },
    ({ amount }) => `You're owed: ${amount}`,
    ({ amount }) => `你應收：${amount}`,
  ),
  'groups.yourShare': phrase(
    { amount: 'text' },
    ({ amount }) => `Your share: ${amount}`,
    ({ amount }) => `你應分攤：${amount}`,
  ),
  'groups.archiveName': phrase(
    { name: 'text' },
    ({ name }) => `Archive ${name}`,
    ({ name }) => `封存「${name}」`,
  ),
  'groups.saveNameError': phrase(
    { action: 'text' },
    ({ action }) => `Unable to ${action}`,
    ({ action }) => `無法${action}`,
  ),
  'groups.synced': phrase(
    { date: 'text' },
    ({ date }) => `Last synced ${date}`,
    ({ date }) => `上次同步於 ${date}`,
  ),
  'groups.removeName': phrase(
    { name: 'text' },
    ({ name }) => `Remove ${name}?`,
    ({ name }) => `要移除「${name}」嗎？`,
  ),
  'groups.removeWarning': phrase(
    { name: 'text' },
    ({ name }) =>
      `${name}'s phone will lose access to this group right away. Their past payments and shares will be kept.`,
    ({ name }) =>
      `${name} 的手機將立即失去此群組的存取權。過去的付款與分攤紀錄會保留。`,
  ),
  'groups.leaveName': phrase(
    { name: 'text' },
    ({ name }) => `Leave ${name}?`,
    ({ name }) => `要退出「${name}」嗎？`,
  ),
  'groups.limit': phrase(
    { count: 'count' },
    ({ count }) =>
      `A shared group can have up to ${count} ${count === 1 ? 'member' : 'members'}.`,
    ({ count }) => `共用群組最多可有 ${count} 位成員。`,
  ),
  'groups.archivedCount': phrase(
    { count: 'count' },
    ({ count }) => `Archived groups, ${count}`,
    ({ count }) => `已封存的群組，${count} 個`,
  ),
  'groups.payers': phrase(
    { count: 'count' },
    ({ count }) => `Paid by ${count} ${count === 1 ? 'person' : 'people'}`,
    ({ count }) => `由 ${count} 人付款`,
  ),
  'groups.paidBy': phrase(
    { name: 'text' },
    ({ name }) => `Paid by ${name}`,
    ({ name }) => `由${name}付款`,
  ),
  'groups.paidByTwo': phrase(
    { first: 'text', second: 'text' },
    ({ first, second }) => `Paid by ${first} and ${second}`,
    ({ first, second }) => `由${first}和${second}付款`,
  ),
  'groups.people': phrase(
    { count: 'count' },
    ({ count }) => `${count} ${count === 1 ? 'person' : 'people'}`,
    ({ count }) => `${count} 人`,
  ),
  'groups.both': phrase(
    { first: 'text', second: 'text' },
    ({ first, second }) => `${first} and ${second}`,
    ({ first, second }) => `${first}和${second}`,
  ),

  'groups.membersCount.one': label('1 member', '1 位成員'),
  'groups.membersCount.other': phrase(
    { count: 'count' },
    ({ count }) => `${count} members`,
    ({ count }) => `${count} 位成員`,
  ),
  'groups.total': phrase(
    { period: 'text', amount: 'text' },
    ({ period, amount }) => `${period}: ${amount}`,
    ({ period, amount }) => `${period}：${amount}`,
  ),
  'groups.emptyTotal': phrase(
    { period: 'text' },
    ({ period }) => `${period}: nothing`,
    ({ period }) => `${period}：沒有支出`,
  ),
};
