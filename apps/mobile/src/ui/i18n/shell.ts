import { label, phrase } from './contract';

export const shell = {
  'shell.loading': label('Restoring local data', '正在載入本機資料'),
  'shell.loadError': label('Unable to Load Local Data', '無法載入本機資料'),
  'shell.unchanged': label('Your data was not changed.', '你的資料未變更。'),
  'shell.nameHint': label('Please enter your name', '請輸入你的名稱'),
  'shell.profile': label('PROFILE', '個人資料'),
  'shell.yourName': label('Your Name', '你的名稱'),
  'shell.identify': label(
    'Used to identify you in shared expenses and balances.',
    '在共用支出與分帳餘額中用來辨識你的身分。',
  ),
  'shell.appearanceHeading': label('APPEARANCE', '外觀'),
  'shell.data': label('DATA', '資料'),
  'shell.appearance': label('Appearance', '外觀'),
  'shell.system': label('System', '依照系統'),
  'shell.light': label('Light', '淺色'),
  'shell.dark': label('Dark', '深色'),
  'shell.dismiss': label('Dismiss popover', '收起彈出式選單'),
  'shell.settings': label('Settings', '設定'),
  'shell.selection': phrase(
    { menu: 'text', option: 'text' },
    ({ menu, option }) => `${menu}, ${option} selected`,
    ({ menu, option }) => `${menu}，已選取${option}`,
  ),
  'shell.selected': phrase(
    { option: 'text' },
    ({ option }) => `${option}, selected`,
    ({ option }) => `${option}，已選取`,
  ),
  'shell.app': label('APP', '應用程式'),
  'shell.language': label('Language', '語言'),
};
