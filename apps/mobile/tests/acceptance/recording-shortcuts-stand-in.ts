import type { RecordingShortcut } from '../../src/ledger/recording-shortcuts';

// Stands in for src/ledger/recording-shortcuts in a build that names both shortcuts. This file
// loads nothing of the app, because the app may read it as soon as it loads. Both are made up.
export const RECORDING_SHORTCUTS: Record<'en' | 'zh-Hant', RecordingShortcut> =
  {
    en: {
      link: 'https://www.icloud.com/shortcuts/0123456789abcdef0123456789abcdef',
      name: 'Coffee & Cards',
    },
    'zh-Hant': {
      link: 'https://www.icloud.com/shortcuts/fedcba9876543210fedcba9876543210',
      name: '咖啡 1',
    },
  };
