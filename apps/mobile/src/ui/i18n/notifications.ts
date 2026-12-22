import { label } from './contract';

// The notification section of Members, and Android's categories, which are named as its
// switches are (SHARING-468.1, SHARING-470.1).
export const notifications = {
  'notifications.title': label('Notifications', '通知'),
  'notifications.joinRequests': label('Join Requests', '加入申請'),
  'notifications.newExpenses': label('New Expenses', '新支出'),
  'notifications.repayments': label('Repayments', '還款'),
  'notifications.saving': label('Saving…', '正在儲存…'),
  'notifications.off': label(
    'Notifications are turned off in system settings.',
    '通知已在系統設定中關閉。',
  ),
  'notifications.openSettings': label('Open System Settings', '前往系統設定'),
  'notifications.notAsked': label(
    "Notifications aren't turned on yet.",
    '尚未開啟通知。',
  ),
  'notifications.turnOn': label('Turn On Notifications', '開啟通知'),
};
