import { useMessages } from '../../../src/ui/i18n/provider';
import { Stack } from 'expo-router';
import { formPresentation } from '../../../src/ui/form-presentation';
import { sheetScreenLayout } from '../../../src/ui/in-sheet';

export const unstable_settings = { anchor: 'index' };

export default function GroupsLayout() {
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
        options={{ title: t('groups.title'), headerLargeTitleEnabled: true }}
      />
      <Stack.Screen
        name="expenses/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen name="deleted" options={{ title: t('trash.deleted') }} />
      <Stack.Screen
        name="deleted/[id]"
        options={{ title: t('ledger.expense') }}
      />
      <Stack.Screen
        name="repayments/[id]"
        options={{ title: t('repayments.title') }}
      />
      <Stack.Screen
        name="deleted/repayments/[id]"
        options={{ title: t('repayments.title') }}
      />
      <Stack.Screen
        name="insights"
        options={{
          title: t('insights.title'),
          fullScreenGestureEnabled: false,
        }}
      />
      <Stack.Screen
        name="new"
        options={{ ...formPresentation, title: t('groups.new') }}
      />
      <Stack.Screen
        name="members"
        options={{ ...formPresentation, title: t('groups.members') }}
      />
      <Stack.Screen
        name="balances"
        options={{ ...formPresentation, title: t('groups.balances') }}
      />
      <Stack.Screen
        name="unapplied"
        options={{ ...formPresentation, title: t('sync.unapplied') }}
      />
      <Stack.Screen
        name="rename-member"
        options={{ ...formPresentation, title: t('groups.renameMember') }}
      />
      <Stack.Screen
        name="rename"
        options={{ ...formPresentation, title: t('groups.rename') }}
      />
    </Stack>
  );
}
