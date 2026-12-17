import { label, phrase } from './contract';

const sendChanges = ({ count }: { count: number }) =>
  `${count} changes in your shared groups haven't been sent yet and will be lost. To send them first, tap Cancel, connect to the internet, and open the app again.`;

export const backup = {
  'backup.importError': label('Unable to Import Data', '無法匯入資料'),
  'backup.replaceTitle': label('Replace All Data?', '要取代所有資料嗎？'),
  'backup.replace': label('Replace', '取代'),
  'backup.newer': label(
    'This file was exported by a newer version of the app. Update the app, then try again. Your data was not changed.',
    '這個檔案是用較新版本的應用程式匯出的。請更新應用程式後再試一次。你的資料未變更。',
  ),
  'backup.damaged': label(
    'This file is damaged or was not exported by this app. Your data was not changed.',
    '這個檔案已損毀，或並非由此應用程式匯出。你的資料未變更。',
  ),
  'backup.leaveFirst': label('Leave Shared Groups First', '請先退出共用群組'),
  'backup.exportError': label('Unable to Export Data', '無法匯出資料'),
  'backup.exportFailed': label(
    'Your data could not be exported. Please try again.',
    '無法匯出資料，請再試一次。',
  ),
  'backup.importFailed': label(
    'Your data could not be imported. Your data was not changed.',
    '無法匯入資料。你的資料未變更。',
  ),
  'backup.export': label('Export Data', '匯出資料'),
  'backup.import': label('Import Data', '匯入資料'),
  'backup.explanation': label(
    'Export saves all the data on this phone to a file. The file is not encrypted, so anyone who has it can read it. Import replaces all the data on this phone with the data in a file. Move to a New Phone moves everything, including your place in shared groups, to another phone.',
    '匯出時會將這部手機上的所有資料儲存為一個檔案。這個檔案未加密，取得檔案的人都能讀取內容。匯入時會以檔案中的資料取代這部手機上的所有資料。「移轉到新手機」會將所有資料連同你在共用群組中的成員身分一起移至另一部手機。',
  ),
  'backup.when': phrase(
    { date: 'text', time: 'text' },
    ({ date, time }) => `${date} at ${time}`,
    ({ date, time }) => `${date} ${time}`,
  ),
  'backup.summary': phrase(
    { when: 'text', groups: 'count', expenses: 'count' },
    ({ when, groups, expenses }) =>
      `This file was exported on ${when} and has ${groups} ${groups === 1 ? 'group' : 'groups'} and ${expenses} ${expenses === 1 ? 'expense' : 'expenses'}. Importing it replaces all the data on this phone. This cannot be undone.`,
    ({ when, groups, expenses }) =>
      `這個檔案於 ${when} 匯出，包含 ${groups} 個群組和 ${expenses} 筆支出。匯入後將取代這部手機上的所有資料。此操作無法復原。`,
  ),
  'backup.lost.one': label(
    "1 change in your shared groups hasn't been sent yet and will be lost.",
    '你的共用群組中有 1 項變更尚未送出，匯入後將會遺失。',
  ),
  'backup.lost.other': phrase(
    { count: 'count' },
    ({ count }) =>
      `${count} changes in your shared groups haven't been sent yet and will be lost.`,
    ({ count }) => `你的共用群組中有 ${count} 項變更尚未送出，匯入後將會遺失。`,
  ),
  'backup.canSend.one': label(
    "1 change in your shared groups hasn't been sent yet and will be lost. To send it first, tap Cancel, connect to the internet, and open the app again.",
    '你的共用群組中有 1 項變更尚未送出，匯入後將會遺失。如要先送出這項變更，請點一下「取消」，連上網路後重新開啟應用程式。',
  ),
  'backup.canSend.other': phrase(
    { count: 'count' },
    sendChanges,
    ({ count }) =>
      `你的共用群組中有 ${count} 項變更尚未送出，匯入後將會遺失。如要先送出這些變更，請點一下「取消」，連上網路後重新開啟應用程式。`,
  ),
  'backup.canSend.mixed': phrase(
    { count: 'count' },
    sendChanges,
    ({ count }) =>
      `你的共用群組中有 ${count} 項變更尚未送出，匯入後將會遺失。如要先送出其中可以同步的變更，請點一下「取消」，連上網路後重新開啟應用程式。`,
  ),
  'backup.list': phrase(
    { others: 'text', last: 'text' },
    ({ others, last }) => `${others} and ${last}`,
    ({ others, last }) => `${others}和${last}`,
  ),
  'backup.leaveOne': phrase(
    { names: 'text' },
    ({ names }) =>
      `This phone is still a member of ${names}, and this file would remove that group from it. Leave the group first, then import the file again.`,
    ({ names }) =>
      `這部手機仍是「${names}」的成員。匯入這個檔案會從手機移除此群組。請先退出此群組，再重新匯入檔案。`,
  ),
  'backup.leaveMany': phrase(
    { names: 'text' },
    ({ names }) =>
      `This phone is still a member of ${names}, and this file would remove those groups from it. Leave them first, then import the file again.`,
    ({ names }) =>
      `這部手機仍是以下群組的成員：${names}。匯入這個檔案會從手機移除這些群組。請先退出這些群組，再重新匯入檔案。`,
  ),
};
