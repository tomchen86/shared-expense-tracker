import { label, phrase } from './contract';

export const recording = {
  'recording.setting': label('Record Payments Automatically', '自動記帳'),
  'recording.on': label('On', '開啟'),
  'recording.off': label('Off', '關閉'),
  'recording.row': phrase(
    { value: 'text' },
    ({ value }) => `Record Payments Automatically, ${value}`,
    ({ value }) => `自動記帳，${value}`,
  ),
  'recording.note': label(
    'Adds a payment to your expenses as pending when its notification arrives, such as one from Wallet. The notification itself is not shared with anyone.',
    '收到付款通知時，例如「錢包」的通知，會先在支出清單列為待處理。通知本身不會分享給任何人。',
  ),
  'recording.get': label('1. Get the Shortcut', '1. 取得捷徑'),
  'recording.getNote': label(
    'In Shortcuts, tap “Set Up Shortcut”, turn on “Automation”, and tap “Add Shortcut”.',
    '在「捷徑」中點一下「設定捷徑」，打開「自動化操作」，再點一下「加入捷徑」。',
  ),
  'recording.run': label('2. Run It Once', '2. 執行一次'),
  'recording.runDone': label('2. Run It Once, Done', '2. 執行一次，已完成'),
  'recording.runNote': label(
    'Wait a few seconds. If iOS asks at the top of the screen, tap “Allow”.',
    '等幾秒鐘。如果螢幕上方出現詢問，請點一下「允許」。',
  ),
  'recording.addBank': label("Add Your Bank's App", '加入銀行 App'),
  'recording.addBankNote': label(
    "Wallet can miss payments, such as ones made without Apple Pay or on a national card network like eftpos. To record those too, turn on payment notifications in your bank's app. Then, in the shortcut, tap “Edit”, tap + next to “Wallet”, and choose your bank's app.",
    '「錢包」可能漏掉一些付款，例如沒有用 Apple Pay，或走 eftpos 這類國內刷卡網路的付款。如要一併記錄，請先在銀行 App 打開付款通知，再到捷徑點一下「編輯」，點一下「錢包」旁邊的 ＋，選擇銀行 App。',
  ),
  'recording.hidden': label(
    'Payments that were recorded before are hidden, not deleted.',
    '之前記下的付款只是隱藏，沒有刪除。',
  ),
  'recording.stillThere': label(
    'If you added the shortcut, it is still in the Shortcuts app but records nothing. To delete it, touch and hold it there, then tap “Delete”.',
    '如果加入過捷徑，它還在「捷徑」App 中，但不會記錄任何付款。如要刪除，請在那裡長按它，再點一下「刪除」。',
  ),
  'recording.notRun': label('Unable to Run Shortcut', '無法執行捷徑'),
  'recording.notRunHelp': label(
    'If iOS asked, run it again and tap “Allow”. If it did not, get the shortcut first.',
    '如果剛才出現詢問，請再執行一次，點一下「允許」。如果沒有，請先取得捷徑。',
  ),
  'recording.notOpened': label('Unable to Open Shortcuts', '無法打開「捷徑」'),
  'recording.notOpenedHelp': label(
    'The Shortcuts app may not be on this phone. You can get it from the App Store.',
    '這部手機可能沒有「捷徑」App。你可以從 App Store 下載。',
  ),
};
