import { useMessages } from '../../../src/ui/i18n/provider';
import { Stack } from 'expo-router';
import { formPresentation } from '../../../src/ui/form-presentation';
import { sheetScreenLayout } from '../../../src/ui/in-sheet';

export const unstable_settings = { anchor: 'index' };

export default function ExpensesLayout() {
  const t = useMessages();

  return (
    <Stack
      screenLayout={sheetScreenLayout}
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerBackTitle: t('common.back'),
        scrollEdgeEffects: { top: 'soft' },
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
      <Stack.Screen
        name="matched-group/[id]"
        options={{ title: t('groups.details') }}
      />
      <Stack.Screen
        name="matched-group/deleted"
        options={{ title: t('trash.deleted') }}
      />
      <Stack.Screen
        name="matched-group/deleted/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen
        name="matched-group/repayments/[id]"
        options={{ title: t('repayments.title') }}
      />
      <Stack.Screen
        name="matched-group/deleted/repayments/[id]"
        options={{ title: t('repayments.title') }}
      />
      <Stack.Screen
        name="matched-group/insights"
        options={{
          title: t('insights.title'),
          fullScreenGestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="matched-group/members"
        options={{ ...formPresentation, title: t('groups.members') }}
      />
      <Stack.Screen
        name="matched-group/balances"
        options={{ ...formPresentation, title: t('groups.balances') }}
      />
      <Stack.Screen
        name="matched-group/unapplied"
        options={{ ...formPresentation, title: t('sync.unapplied') }}
      />
      <Stack.Screen
        name="matched-group/rename-member"
        options={{ ...formPresentation, title: t('groups.renameMember') }}
      />
      <Stack.Screen
        name="matched-group/rename"
        options={{ ...formPresentation, title: t('groups.rename') }}
      />
    </Stack>
  );
}
