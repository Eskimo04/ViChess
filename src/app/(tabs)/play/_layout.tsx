import { Stack } from 'expo-router';

import { useTabStackOptions } from '@/components/navigation/stackOptions';

export const unstable_settings = {
  anchor: 'index',
};

export default function PlayLayout() {
  const options = useTabStackOptions();
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: 'Play' }} />
    </Stack>
  );
}
