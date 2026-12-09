import { Stack } from 'expo-router';
import { formPresentation } from '../../../src/ui/form-presentation';
import { sheetScreenLayout } from '../../../src/ui/in-sheet';

export const unstable_settings = { anchor: 'index' };

export default function GroupsLayout() {
  return (
    <Stack
      screenLayout={sheetScreenLayout}
      screenOptions={{
        headerBackButtonDisplayMode: 'minimal',
        headerBackTitle: 'Back',
      }}
    >
      <Stack.Screen
        name="index"
        options={{ title: 'Groups', headerLargeTitleEnabled: true }}
      />
      <Stack.Screen name="expenses/[id]" options={{ title: 'Expense' }} />
      <Stack.Screen name="deleted" options={{ title: 'Deleted Expenses' }} />
      <Stack.Screen name="deleted/[id]" options={{ title: 'Expense' }} />
      <Stack.Screen name="repayments/[id]" options={{ title: 'Repayment' }} />
      <Stack.Screen
        name="deleted/repayments/[id]"
        options={{ title: 'Repayment' }}
      />
      <Stack.Screen
        name="insights"
        options={{ title: 'Insights', fullScreenGestureEnabled: false }}
      />
      <Stack.Screen
        name="new"
        options={{ ...formPresentation, title: 'New Group' }}
      />
      <Stack.Screen
        name="members"
        options={{ ...formPresentation, title: 'Members' }}
      />
      <Stack.Screen
        name="balances"
        options={{ ...formPresentation, title: 'Balances' }}
      />
      <Stack.Screen
        name="unapplied"
        options={{ ...formPresentation, title: 'Changes Not Applied' }}
      />
      <Stack.Screen
        name="rename-member"
        options={{ ...formPresentation, title: 'Rename Member' }}
      />
      <Stack.Screen
        name="rename"
        options={{ ...formPresentation, title: 'Rename Group' }}
      />
    </Stack>
  );
}
