import { useMessages } from '../../../src/ui/i18n/provider';
import { Stack } from 'expo-router';

export const unstable_settings = { anchor: 'index' };

export default function ExpensesLayout() {
  const t = useMessages();

  return (
    <Stack
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerBackTitle: t('common.back'),
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: t('ledger.expenses'), headerLargeTitleEnabled: true }}
      />
      <Stack.Screen
        name="expenses/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen
        name="insights"
        options={{
          title: t('insights.title'),
          fullScreenGestureEnabled: false,
        }}
      />
    </Stack>
  );
}
