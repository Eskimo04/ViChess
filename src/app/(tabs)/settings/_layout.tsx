import { Stack } from 'expo-router';

import { useTabStackOptions } from '@/components/navigation/stackOptions';

export const unstable_settings = {
  anchor: 'index',
};

export default function SettingsLayout() {
  const options = useTabStackOptions();
  const page = { headerLargeTitle: false };
  return (
    <Stack screenOptions={options}>
      <Stack.Screen name="index" options={{ title: 'Settings' }} />
      <Stack.Screen name="appearance" options={{ ...page, title: 'Theme & Colors' }} />
      <Stack.Screen name="board" options={{ ...page, title: 'Board & Pieces' }} />
      <Stack.Screen name="engine" options={{ ...page, title: 'Engine & Analysis' }} />
      <Stack.Screen name="account/[id]" options={{ ...page, title: 'Account' }} />
      <Stack.Screen name="data" options={{ ...page, title: 'Storage & Data' }} />
      <Stack.Screen name="about" options={{ ...page, title: 'About' }} />
    </Stack>
  );
}
