import { label, phrase } from './contract';

export const move = {
  'move.qrError': label('Unable to Show QR Code', '無法顯示 QR 碼'),
  'move.error': label('Unable to Move Data', '無法移轉資料'),
  'move.failed': label(
    'Something went wrong. Try again.',
    '發生錯誤，請再試一次。',
  ),
  'move.expired': label('QR Code Expired', 'QR 碼已過期'),
  'move.newQr': label(
    'Show a new QR code to try again.',
    '請顯示新的 QR 碼後再試一次。',
  ),
  'move.invalidData': label(
    "The data from your old phone can't be used. Show a new QR code and try again. Your data was not changed.",
    '無法使用舊手機上的資料。請顯示新的 QR 碼後再試一次。你的資料未變更。',
  ),
  'move.attempts': label(
    'The wrong code was entered too many times. Show a new QR code and try again. Your data was not changed.',
    '輸入錯誤驗證碼的次數過多。請顯示新的 QR 碼後再試一次。你的資料未變更。',
  ),
  'move.newer': label(
    'Your old phone has a newer version of the app. Update the app on this phone, then try again. Your data was not changed.',
    '舊手機上的應用程式版本較新。請更新這部手機上的應用程式後再試一次。你的資料未變更。',
  ),
  'move.stoppedOld': label(
    'The move was stopped on your old phone. Your data was not changed.',
    '舊手機已停止移轉。你的資料未變更。',
  ),
  'move.connectionLost': label(
    'The connection was lost. Your data was not changed. Show a new QR code and try again.',
    '連線中斷。你的資料未變更。請顯示新的 QR 碼後再試一次。',
  ),
  'move.unchanged': label(
    'Your data could not be moved. Your data was not changed.',
    '無法移轉資料。你的資料未變更。',
  ),
  'move.unsent': label(
    "Some changes in your shared groups haven't been sent yet. Try again later.",
    '共用群組中還有一些變更尚未送出，請稍後再試。',
  ),
  'move.tooLarge': label(
    'This phone has more data than can be moved this way.',
    '這部手機上的資料量太大，無法用這種方式移轉。',
  ),
  'move.unreachable': label(
    "This phone couldn't reach your new phone. Make sure it still shows the QR code, or show a new one, then try again.",
    '這部手機無法連上新手機。請確認新手機仍顯示 QR 碼，或顯示新的 QR 碼後再試一次。',
  ),
  'move.badQr': label(
    "This QR code can't be used. Show a new one on your new phone and try again.",
    '無法使用這個 QR 碼。請在新手機上顯示新的 QR 碼後再試一次。',
  ),
  'move.stoppedNew': label(
    'The move was stopped on your new phone. Nothing was moved from this phone.',
    '新手機已停止移轉。這部手機上的資料都未移轉。',
  ),
  'move.disconnected': label(
    'The connection to your new phone was lost. Nothing was moved from this phone. Show a new QR code on the new phone and try again.',
    '與新手機的連線中斷。這部手機上的資料都未移轉。請在新手機上顯示新的 QR 碼後再試一次。',
  ),
  'move.checkNew': label('Check Your New Phone', '請查看新手機'),
  'move.checkConnection': label(
    'The connection to your new phone was lost. Look at the new phone to see whether the move finished.',
    '與新手機的連線中斷。請在新手機上確認移轉是否已完成。',
  ),
  'move.wrongCode': label('Incorrect Code', '驗證碼錯誤'),
  'move.mismatch': label(
    "That code doesn't match the one on your new phone. Check it and try again.",
    '這個驗證碼與新手機上顯示的不同。請確認後再試一次。',
  ),
  'move.complete': label('Move Complete', '移轉完成'),
  'move.completeBody': label(
    'Your data is on your new phone. This phone keeps your personal expenses and a read-only copy of each shared group.',
    '資料已移轉到新手機。這部手機會保留你的個人支出及各共用群組的唯讀副本。',
  ),
  'move.scanner': label('QR code scanner', 'QR 碼掃描器'),
  'move.point': label(
    'Point the camera at the QR code on your new phone.',
    '將相機對準新手機上的 QR 碼。',
  ),
  'move.wrongQr': label(
    "This isn't a QR code from Move to a New Phone.",
    '這不是「移轉到新手機」的 QR 碼。',
  ),
  'move.preparing': label('Preparing…', '正在準備…'),
  'move.waitingOld': label('Waiting for your old phone…', '正在等候舊手機…'),
  'move.finishing': label('Finishing…', '即將完成…'),
  'move.starting': label('Starting…', '正在開始移轉…'),
  'move.waitingNew': label('Waiting for your new phone…', '正在等候新手機…'),
  'move.cameraTitle': label('Camera Access Needed', '需要相機使用權限'),
  'move.cameraHelp': label(
    'To scan, allow camera access for this app in the Settings app. You can also paste the code instead.',
    '如要掃描 QR 碼，請在「設定」中允許此應用程式使用相機。你也可以直接貼上配對碼。',
  ),
  'move.qr': label('Move QR code', '移轉用 QR 碼'),
  'move.scanHere': label(
    'On your old phone, go to Settings > Move to a New Phone and scan this code.',
    '請在舊手機上前往「設定」>「移轉到新手機」，掃描這個 QR 碼。',
  ),
  'move.share': label('Share Code', '分享配對碼'),
  'move.shareHint': label(
    "If the old phone can't scan, share the code to it and paste it there.",
    '如果舊手機無法掃描，請將配對碼分享給舊手機，再貼到舊手機上。',
  ),
  'move.enterOld': label(
    'Enter this code on your old phone.',
    '請在舊手機上輸入這個驗證碼。',
  ),
  'move.enterNew': label(
    'Enter the code shown on your new phone.',
    '請輸入新手機上顯示的驗證碼。',
  ),
  'move.verification': label('Verification Code', '驗證碼'),
  'move.move': label('Move to New Phone', '移轉到新手機'),
  'move.finishOffline': label(
    'Your data is on this phone. Connect to the internet to finish moving your shared groups.',
    '你的資料已在這部手機上。請連上網路以完成共用群組的移轉。',
  ),
  'move.sendWarning': label(
    'Move everything on this phone to a new phone, including your place in your shared groups. Afterward, this phone keeps your personal expenses and a read-only copy of each shared group.',
    '將這部手機上的所有資料連同你在共用群組中的成員身分移轉到新手機。移轉後，這部手機會保留你的個人支出及各共用群組的唯讀副本。',
  ),
  'move.instructions': label(
    'On the new phone, go to Settings > Move to a New Phone and tap Show QR Code. Then scan it here.',
    '請在新手機上前往「設定」>「移轉到新手機」，點一下「顯示 QR 碼」，再用這部手機掃描。',
  ),
  'move.scan': label('Scan QR Code', '掃描 QR 碼'),
  'move.cannotScan': label(
    "Can't scan? On the new phone, tap Share Code, send the code to this phone, and paste it here.",
    '無法掃描嗎？請在新手機上點一下「分享配對碼」，將配對碼傳送到這部手機後貼在這裡。',
  ),
  'move.code': label('Code from New Phone', '新手機的配對碼'),
  'move.paste': label('Paste code', '貼上配對碼'),
  'move.receive': label(
    'Move everything from your old phone to this one, including your place in your shared groups.',
    '將舊手機上的所有資料連同你在共用群組中的成員身分移轉到這部手機。',
  ),
  'move.receiveInstructions': label(
    'Tap Show QR Code. Then, on your old phone, go to Settings > Move to a New Phone and scan it.',
    '點一下「顯示 QR 碼」，再到舊手機上的「設定」>「移轉到新手機」掃描。',
  ),
  'move.show': label('Show QR Code', '顯示 QR 碼'),
  'move.personal': label(
    'This moves a phone that is in a shared group. To move only personal expenses, use Export Data on the old phone and Import Data on this one.',
    '這個功能適用於已加入共用群組的手機。如只需移轉個人支出，請在舊手機上使用「匯出資料」，再在這部手機上使用「匯入資料」。',
  ),
  'move.groupsFailed': label("Shared Groups Weren't Moved", '未能移轉共用群組'),
  'move.groupsFailedBody': label(
    "Your data is on this phone, but your shared groups couldn't be moved here. They are read-only copies on this phone, and your old phone still has access. To move them, show a new QR code on this phone and scan it with your old phone.",
    '你的資料已在這部手機上，但共用群組未能移轉。這部手機上只有唯讀副本，舊手機仍可存取這些群組。如要移轉，請在這部手機上顯示新的 QR 碼，再用舊手機掃描。',
  ),
  'move.title': label('Move to a New Phone', '移轉到新手機'),
  'move.leaveOne': phrase(
    { names: 'text' },
    ({ names }) =>
      `This phone is still a member of ${names}, and moving the data here would remove that group from it. Leave the group first, then try again.`,
    ({ names }) =>
      `這部手機仍是「${names}」的成員。將資料移轉到這裡會從手機移除此群組。請先退出此群組再試一次。`,
  ),
  'move.leaveMany': phrase(
    { names: 'text' },
    ({ names }) =>
      `This phone is still a member of ${names}, and moving the data here would remove those groups from it. Leave them first, then try again.`,
    ({ names }) =>
      `這部手機仍是以下群組的成員：${names}。將資料移轉到這裡會從手機移除這些群組。請先退出這些群組再試一次。`,
  ),
  'move.summary': phrase(
    { when: 'text', groups: 'count', expenses: 'count' },
    ({ when, groups, expenses }) =>
      `The data on your old phone is from ${when} and has ${groups} ${groups === 1 ? 'group' : 'groups'} and ${expenses} ${expenses === 1 ? 'expense' : 'expenses'}. Moving it here replaces all the data on this phone, and your old phone will lose access to your shared groups. This cannot be undone.`,
    ({ when, groups, expenses }) =>
      `舊手機上截至 ${when} 的資料包含 ${groups} 個群組和 ${expenses} 筆支出。移轉後將取代這部手機上的所有資料，舊手機將失去共用群組的存取權。此操作無法復原。`,
  ),
  'move.receiving': phrase(
    { percent: 'count' },
    ({ percent }) => `Receiving… ${percent}%`,
    ({ percent }) => `正在接收… ${percent}%`,
  ),
  'move.sending': phrase(
    { percent: 'count' },
    ({ percent }) => `Sending… ${percent}%`,
    ({ percent }) => `正在傳送… ${percent}%`,
  ),
};
