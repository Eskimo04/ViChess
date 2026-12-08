import { NativeTabs } from 'expo-router/native-tabs';
import { Platform } from 'react-native';

import { useAppTheme } from '@/theme';

/** Native tab bar: UITabBarController on iOS, Material bottom navigation on Android. */
export function AppTabs() {
  const { colors } = useAppTheme();
  const android = Platform.OS === 'android';
  return (
    <NativeTabs
      tintColor={colors.accent}
      backgroundColor={android ? colors.surface : undefined}
      iconColor={android ? { default: colors.textSecondary, selected: colors.accent } : undefined}
      labelStyle={
        android ? { default: { color: colors.textSecondary }, selected: { color: colors.text } } : undefined
      }
      indicatorColor={colors.accentSoft}
      rippleColor={colors.accentSoft}
      labelVisibilityMode="labeled"
    >
      <NativeTabs.Trigger name="(home)">
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="analyze">
        <NativeTabs.Trigger.Label>Analyze</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf="chart.xyaxis.line" md="monitoring" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="play">
        <NativeTabs.Trigger.Label>Play</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'crown', selected: 'crown.fill' }} md="chess" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="openings">
        <NativeTabs.Trigger.Label>Openings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book.closed', selected: 'book.closed.fill' }} md="menu_book" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="settings">
        <NativeTabs.Trigger.Label>Settings</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'gearshape', selected: 'gearshape.fill' }} md="settings" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
