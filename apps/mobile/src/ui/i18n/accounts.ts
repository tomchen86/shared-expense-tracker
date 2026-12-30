import { label, phrase } from './contract';

export const accounts = {
  'accounts.title': label('Account', '帳號'),
  'accounts.signedOut': label('Not Signed In', '未登入'),
  'accounts.row': phrase(
    { value: 'text' },
    ({ value }) => `Account, ${value}`,
    ({ value }) => `帳號，${value}`,
  ),
  'accounts.signInWithApple': label('Sign in with Apple', '使用 Apple 登入'),
  'accounts.signedInWithApple': label(
    'Signed in with Apple',
    '已使用 Apple 登入',
  ),
  'accounts.signOut': label('Sign Out', '登出'),
  'accounts.signOutTitle': label('Sign Out?', '要登出嗎？'),
  'accounts.signOutNote': label(
    'Your groups stay on this phone.',
    '你的群組會留在這支手機上。',
  ),
  'accounts.signInFailed': label('Unable to Sign In', '無法登入'),
  'accounts.signOutFailed': label('Unable to Sign Out', '無法登出'),
  'accounts.inUse': label(
    'This Apple Account is in use on another phone. Sign out there first.',
    '這個 Apple 帳號正在另一支手機上使用。請先在那支手機登出。',
  ),
};
