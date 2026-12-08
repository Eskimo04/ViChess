import { Stack } from 'expo-router';

import { useTabStackOptions } from '@/components/navigation/stackOptions';

export const unstable_settings = {
  anchor: 'index',
};

export default function AnalyzeLayout() {
  const options = useTabStackOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: 'Analyze' }} />
    </Stack>
  );
}
