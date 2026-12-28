import { label } from './contract';

/** What each hint beside a button says, by its name. */
export const hints = {
  'hints.firstExpense': label(
    'Tap + to add your first expense.',
    '點一下 ＋，記第一筆支出。',
  ),
  'hints.firstScan': label(
    'Take a photo of a receipt to fill in the store and the amount.',
    '拍下收據，會自動帶入金額和店家。',
  ),
  'hints.invite': label(
    'To invite someone, open this menu, then tap Members.',
    '想邀請別人一起記，打開這個選單，再點「成員」。',
  ),
  'hints.insights': label(
    'Tap the total to see your spending by category.',
    '點一下總額，看錢花在哪些分類。',
  ),
  'hints.add': label('Touch and hold to scan a receipt.', '長按即可掃描收據。'),
  'hints.scan': label(
    'Touch and hold to choose a photo or a file.',
    '長按即可選擇照片或檔案。',
  ),
};
