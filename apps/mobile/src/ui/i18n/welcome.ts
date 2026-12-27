import { label } from './contract';

/** The rows that tell of a setting have its name (SHELL-141.1). */
export const welcome = {
  'welcome.title': label('Welcome', '歡迎使用'),
  'welcome.add': label('Add Expenses', '記帳'),
  'welcome.addText': label(
    'No sign-up, and it works offline.',
    '不用註冊，沒有網路也能記。',
  ),
  'welcome.share': label('Share Expenses', '一起分帳'),
  'welcome.shareText': label(
    'Invite family and friends, and see who owes what.',
    '邀請家人朋友，自動算每個人應付、應收多少。',
  ),
  'welcome.scanText': label(
    'Take a photo to fill in the store and the amount. Turn it on in Settings.',
    '拍一張，帶入金額和店家。在「設定」中打開。',
  ),
  'welcome.recordText': label(
    'Payment notifications become expenses once you confirm them. Turn it on in Settings.',
    '收到付款通知就列進清單，等你確認。在「設定」中打開。',
  ),
};
