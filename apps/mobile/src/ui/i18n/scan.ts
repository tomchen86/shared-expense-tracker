import { label, phrase } from './contract';

export const scan = {
  'scan.setting': label('Scan Receipts', '掃描收據'),
  'scan.settingNote': label(
    'Adds a scan button to New Expense. Scans can be wrong, so check what was filled in. Receipts are read on this phone and are not uploaded.',
    '在「新增支出」加上掃描按鈕。掃描可能讀錯，請核對帶入的內容。收據在這部手機上讀取，不會上傳。',
  ),
  'scan.receipt': label('Scan Receipt', '掃描收據'),
  'scan.photo': label('Choose Photo', '選擇照片'),
  'scan.file': label('Choose File', '選擇檔案'),
  'scan.holdAdd': label(
    'Touch and hold to scan a receipt.',
    '長按即可掃描收據。',
  ),
  'scan.holdScan': label(
    'Touch and hold to choose a photo or a file.',
    '長按即可選擇照片或檔案。',
  ),
  'scan.reading': label('Reading Receipt…', '正在讀取收據…'),
  'scan.stop': label('Stop Reading', '停止讀取'),
  'scan.finished': label('Finished Reading', '讀取完成'),
  'scan.noTotal': label('Unable to Read Total', '無法讀取總額'),
  'scan.checkAmount': phrase(
    { currency: 'text' },
    ({ currency }) =>
      `No total in ${currency} could be read from the receipt. Check the amount.`,
    ({ currency }) => `無法從收據讀出 ${currency} 總額，請確認金額。`,
  ),
  'scan.notRead': label('Unable to Read Receipt', '無法讀取收據'),
  'scan.unreadable': label(
    'Try again, or enter the details yourself.',
    '請再試一次，或自行輸入。',
  ),
  'scan.tooLong': label(
    'A receipt can have up to 10 pages.',
    '一張收據最多可有 10 頁。',
  ),
  'scan.noCamera': label('Camera Access Needed', '需要相機使用權限'),
  'scan.allowCamera': label(
    'To scan, allow camera access for this app in the Settings app, or choose a photo or a file.',
    '如要掃描收據，請在「設定」中允許此應用程式使用相機，或改選照片或檔案。',
  ),
  'scan.unable': label('Unable to Scan', '無法掃描'),
  'scan.notDownloaded': label(
    "The scanner isn't downloaded yet. Connect to the internet and try again in a moment, or choose a photo or a file.",
    '掃描功能還沒下載好。請連上網路，過一會兒再試，或改選照片或檔案。',
  ),
  'scan.noScanner': label(
    "This phone can't scan with the camera. Choose a photo or a file instead.",
    '這部手機不能用相機掃描。請改選照片或檔案。',
  ),
};
