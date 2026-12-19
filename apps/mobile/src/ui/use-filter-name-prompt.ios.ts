import { message as currentMessage } from './i18n/provider';
import { Alert } from 'react-native';

export function useFilterNamePrompt(onSave: (name: string) => void) {
  return {
    prompt: (suggested: string) =>
      Alert.prompt(
        currentMessage('filters.save'),
        currentMessage('filters.nameHint'),
        [
          { text: currentMessage('common.cancel'), style: 'cancel' },
          {
            text: currentMessage('common.save'),
            onPress: (name?: string) => onSave(name ?? ''),
          },
        ],
        'plain-text',
        suggested,
      ),
    dialog: null,
  };
}
