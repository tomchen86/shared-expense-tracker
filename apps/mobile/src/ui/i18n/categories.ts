import { label, phrase } from './contract';

export const categories = {
  'categories.uncategorized': label('Uncategorized', '未分類'),
  'categories.duplicate': label(
    'A category with this name already exists.',
    '已有同名的分類。',
  ),
  'categories.colorsFull': label(
    'All category colors are already in use.',
    '所有分類顏色都已使用。',
  ),
  'categories.saveError': label('Unable to Save Category', '無法儲存分類'),
  'categories.saveFailed': label(
    'Your category could not be saved. Please try again.',
    '無法儲存分類，請再試一次。',
  ),
  'categories.edit': label('Edit Category', '編輯分類'),
  'categories.new': label('New Category', '新增分類'),
  'categories.nameHeader': label('NAME', '名稱'),
  'categories.name': label('Category name', '分類名稱'),
  'categories.color': label('COLOR', '顏色'),
  'categories.icon': label('ICON', '圖示'),
  'categories.automaticIcon': label('Automatic icon', '自動圖示'),
  'categories.automatic': label('Automatic', '自動'),
  'categories.updateError': label('Unable to Update Category', '無法更新分類'),
  'categories.deleteTitle': label('Delete Category?', '要刪除分類嗎？'),
  'categories.deleteWarning': label(
    'This permanently removes the category.',
    '這會永久移除此分類。',
  ),
  'categories.move': label('Move Expenses…', '移動支出…'),
  'categories.group': label('Group Categories', '群組分類'),
  'categories.manage': label('Manage Categories', '管理分類'),
  'categories.add': label('Add category', '新增分類'),
  'categories.copy': label(
    'Read-only copy. Categories are read-only.',
    '這是唯讀副本，無法變更分類。',
  ),
  'categories.archivedGroup': label(
    'Archived group. Categories are read-only.',
    '群組已封存，無法變更分類。',
  ),
  'categories.section': label('CATEGORIES', '分類'),
  'categories.aboutAction': label('About categories', '關於分類'),
  'categories.about': label('About Categories', '關於分類'),
  'categories.description': label(
    'Tap a category to edit it. Swipe left to remove a category. Categories used by expenses can be archived or moved, so historical classifications stay intact. Uncategorized is reserved and cannot be renamed or removed.',
    '點一下分類即可編輯，向左滑動即可移除。已有支出的分類可以封存，或將支出移到其他分類，保留過去的分類紀錄。「未分類」是保留分類，無法重新命名或移除。',
  ),
  'categories.archived': label('ARCHIVED', '已封存'),
  'categories.archiveHint': label(
    'Archived categories remain on historical expenses and in Insights.',
    '已封存的分類仍會顯示在過去的支出及統計中。',
  ),
  'categories.title': label('Categories', '分類'),
  'categories.singular': label('Category', '分類'),
  'categories.addNew': label('+ Add New Category', '＋ 新增分類'),
  'categories.food': label('Food & Dining', '餐飲'),
  'categories.transport': label('Transportation', '交通'),
  'categories.shopping': label('Shopping', '購物'),
  'categories.entertainment': label('Entertainment', '娛樂'),
  'categories.bills': label('Bills & Utilities', '帳單與公用事業費'),
  'categories.health': label('Health', '健康'),
  'categories.travel': label('Travel', '旅遊'),
  'categories.other': label('Other', '其他'),
  'categories.restore': label('Restore', '取消封存'),
  'categories.default': phrase(
    { name: 'text' },
    ({ name }) => `${name} (Default)`,
    ({ name }) => `${name}（預設）`,
  ),
  'categories.defaultNumber': phrase(
    { name: 'text', number: 'count' },
    ({ name, number }) => `${name} (Default ${number})`,
    ({ name, number }) => `${name}（預設 ${number}）`,
  ),
  'categories.combined': phrase(
    { name: 'text' },
    ({ name }) => `${name} (Combined)`,
    ({ name }) => `${name}（合併）`,
  ),
  'categories.combinedNumber': phrase(
    { name: 'text', number: 'count' },
    ({ name, number }) => `${name} (Combined ${number})`,
    ({ name, number }) => `${name}（合併 ${number}）`,
  ),
  'categories.mixed': phrase(
    { translated: 'text', literal: 'text' },
    ({ translated, literal }) => `${translated} / ${literal}`,
    ({ translated, literal }) => `${translated}／${literal}`,
  ),
  'categories.colorInUse': phrase(
    { color: 'text' },
    ({ color }) => `Color ${color} already in use`,
    ({ color }) => `顏色 ${color} 已在使用中`,
  ),
  'categories.selectColor': phrase(
    { color: 'text' },
    ({ color }) => `Select color ${color}`,
    ({ color }) => `選取顏色 ${color}`,
  ),
  'categories.restoreName': phrase(
    { name: 'text' },
    ({ name }) => `Restore ${name}`,
    ({ name }) => `取消封存「${name}」`,
  ),
  'categories.selectIcon': phrase(
    { icon: 'text' },
    ({ icon }) => `Select icon ${icon}`,
    ({ icon }) => `選取圖示 ${icon}`,
  ),
  'categories.archive': phrase(
    { name: 'text' },
    ({ name }) => `Archive “${name}”?`,
    ({ name }) => `要封存「${name}」嗎？`,
  ),
  'categories.archiveWarning.one': label(
    'This category is used by 1 expense. Existing expenses will keep their category, but it will no longer appear for new expenses.',
    '有 1 筆支出使用此分類。現有支出會保留此分類，但新增支出時將無法選取。',
  ),
  'categories.archiveWarning.other': phrase(
    { count: 'count' },
    ({ count }) =>
      `This category is used by ${count} expenses. Existing expenses will keep their category, but it will no longer appear for new expenses.`,
    ({ count }) =>
      `有 ${count} 筆支出使用此分類。現有支出會保留此分類，但新增支出時將無法選取。`,
  ),
  'categories.moveTitle': phrase(
    { name: 'text' },
    ({ name }) => `Move ${name} Expenses`,
    ({ name }) => `移動「${name}」的支出`,
  ),
  'categories.archivedName': phrase(
    { name: 'text' },
    ({ name }) => `${name} (Archived)`,
    ({ name }) => `${name}（已封存）`,
  ),
  'categories.suggested': phrase(
    { name: 'text' },
    ({ name }) => `Category set to ${name}`,
    ({ name }) => `分類已改為${name}`,
  ),
  'categories.spoken': phrase(
    { name: 'text' },
    ({ name }) => `Category, ${name}`,
    ({ name }) => `分類，${name}`,
  ),
};
