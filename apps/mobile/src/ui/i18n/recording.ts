import { label, phrase } from './contract';

export const recording = {
  'recording.setting': label('Record Payments Automatically', '自動記帳'),
  'recording.on': label('On', '開啟'),
  'recording.off': label('Off', '關閉'),
  'recording.notFinished': label('Not Finished', '未完成'),
  'recording.notAllowed': label('Not Allowed', '未允許'),
  'recording.notRecording': label('Not Recording', '未記錄'),
  'recording.row': phrase(
    { value: 'text' },
    ({ value }) => `Record Payments Automatically, ${value}`,
    ({ value }) => `自動記帳，${value}`,
  ),
  'recording.note': label(
    'Adds a payment to your expenses as pending when its notification arrives, such as one from Wallet. The notification itself is not shared with anyone.',
    '收到付款通知時，例如「錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。',
  ),
  'recording.noteOnAndroid': label(
    'Adds a payment to your expenses as pending when its notification arrives, such as one from Google Wallet. The notification itself is not shared with anyone.',
    '收到付款通知時，例如「Google 錢包」的通知，會先在支出清單列為待確認。通知本身不會分享給任何人。',
  ),
  'recording.get': label('1. Get the Shortcut', '1. 取得捷徑'),
  'recording.getNote': label(
    'In Shortcuts, tap “Set Up Shortcut”, turn on “Automation”, and tap “Add Shortcut”.',
    '在「捷徑」中點一下「設定捷徑」，打開「自動化操作」，再點一下「加入捷徑」。',
  ),
  'recording.run': label('2. Run It Once', '2. 執行一次'),
  'recording.runNote': label(
    'Wait a few seconds. If iOS asks at the top of the screen, tap “Allow”.',
    '等幾秒鐘。如果螢幕上方出現詢問，請點一下「允許」。',
  ),
  'recording.pay': label('3. Make a Payment', '3. 付款一次'),
  'recording.payNote': label(
    'Not finished yet. Once the first two steps are done, the next payment you make with Apple Pay shows up in Expenses.',
    '還沒設定完。做完前兩步後，下次用 Apple Pay 付款時，這筆付款會出現在「支出」中。',
  ),
  'recording.lookAt': label(
    "If it does not: in the Shortcuts app, open the shortcut that you added, tap “Edit”, then the arrow at the end of the sentence with “Wallet”, and check that “Automation” is on. Also, in your iPhone's Settings, tap “Apps”, “Wallet”, then “Notifications”, and check that “Allow Notifications” is on.",
    '如果沒有出現：請在「捷徑」App 打開你加入的捷徑，點一下「編輯」，再點一下「錢包」那一句最後面的箭頭，確認「自動化操作」已打開。也請到 iPhone 的「設定」，依序點一下「App」、「錢包」、「通知」，確認「允許通知」已打開。',
  ),
  'recording.stepDone': phrase(
    { step: 'text' },
    ({ step }) => `${step}, Done`,
    ({ step }) => `${step}，已完成`,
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
  'recording.access': label('Notification Access', '通知存取權'),
  'recording.accessRow': phrase(
    { value: 'text' },
    ({ value }) => `Notification Access, ${value}`,
    ({ value }) => `通知存取權，${value}`,
  ),
  'recording.allowed': label('Allowed', '已允許'),
  'recording.nothingYet': label(
    'Nothing is recorded until you allow it.',
    '允許後才會開始記錄。',
  ),
  'recording.notConnected': label(
    'Nothing is being recorded, although access is allowed. Restart your phone, then open this app again.',
    '已經允許，但目前沒有在記錄。請將手機重新開機，再打開這個 App。',
  ),
  'recording.payOnAndroid': label('Make a Payment', '付款一次'),
  'recording.payNoteOnAndroid': label(
    'Not finished yet. The next time you pay, the payment shows up in Expenses once its notification arrives.',
    '還沒設定完。下次付款時，只要收到付款通知，這筆付款就會出現在「支出」中。',
  ),
  'recording.lookAtOnAndroid': label(
    'If it does not, turn on payment notifications in your bank or wallet app.',
    '如果沒有出現，請在銀行或錢包 App 中打開付款通知。',
  ),
  'recording.from': label('Records Payments From', '會記錄這些 App 的付款'),
  'recording.notHere': label(
    "If your bank's app is not here, its payments are not recorded.",
    '如果這裡沒有你的銀行 App，它的付款不會記錄。',
  ),
  'recording.noApp': label(
    'No supported bank or wallet app is on this phone, so there is nothing to record.',
    '這部手機上沒有支援的銀行或錢包 App，所以沒有付款可以記錄。',
  ),
  'recording.ask': label('Read Payment Notifications?', '讀取付款通知？'),
  'recording.askHelp': label(
    "This app reads the notifications of supported bank and wallet apps only, to add your payments to your expenses, even when this app is closed. The notifications themselves are not shared with anyone. Android's description of this access covers more than this app uses.",
    '這個 App 只讀取支援的銀行和錢包 App 的通知，把付款加入你的支出，沒有打開這個 App 時也會讀取。通知本身不會分享給任何人。Android 對這項權限的說明，比這個 App 會用到的多。',
  ),
  'recording.agree': label('Agree', '同意'),
  'recording.noSettings': label('Unable to Open Settings', '無法打開設定'),
  'recording.noSettingsHelp': label(
    "In your phone's Settings, search for “notification access” and choose this app.",
    '請在手機的「設定」中搜尋「通知存取權」，再選擇這個 App。',
  ),
};
