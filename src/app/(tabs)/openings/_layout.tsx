import { Stack } from 'expo-router';

import { useTabStackOptions } from '@/components/navigation/stackOptions';

export const unstable_settings = {
  anchor: 'index',
};

export default function OpeningsLayout() {
  const options = useTabStackOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: 'Openings' }} />
      <Stack.Screen name="insights" options={{ title: 'Insights' }} />
    </Stack>
  );
}
